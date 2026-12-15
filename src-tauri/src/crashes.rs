//! Crash files: a panic in the shell, or a crash the page reports (`src/systems/core/CrashLog.js`),
//! leaves a `crash-<time>-<kind>.json` file in the saves folder. The latest `MAX_CRASH_FILES` are
//! kept. ⚠️ Nothing is sent anywhere, and a file holds no personal data: no user or machine name,
//! and the home folder is cut out of every path (`strip_home`).

use std::fs;
use std::io;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};

use serde_json::{json, Map, Value};
use tauri::ipc::{InvokeBody, Request};
use tauri::{AppHandle, Manager, Runtime, Wry};

use crate::saves::write_whole;

/// How many crash files the saves folder keeps; the oldest go first.
pub const MAX_CRASH_FILES: usize = 10;

/// A crash file the page sends is refused past this size.
const MAX_PAGE_RECORD: usize = 256 * 1024;

/// The longest message or place a panic writes.
const MAX_TEXT: usize = 4000;

/// Sent to the page after a shell panic (`CrashLog.js` `SHELL_PANIC_EVENT`).
const SHELL_PANIC_EVENT: &str = "fg-shell-panic";

/// Where crash files go, found at start-up: a panic cannot ask the app for it.
static CRASH_DIR: OnceLock<PathBuf> = OnceLock::new();
static APP: OnceLock<AppHandle<Wry>> = OnceLock::new();

/// The shell's own version, as the installer shows it.
fn app_version() -> &'static str {
  env!("CARGO_PKG_VERSION")
}

/// `C:\Users\<name>\…`, `/Users/<name>/…` and `/home/<name>/…` lose the folder up to the name:
/// `~\…`, `~/…`.
pub fn strip_home(text: &str) -> String {
  let mut out = String::with_capacity(text.len());
  let bytes = text.as_bytes();
  let lower = text.to_ascii_lowercase();
  let mut i = 0;
  while i < bytes.len() {
    let rest = &lower[i..];
    let prefix = ["\\users\\", "/users/", "/home/"]
      .iter()
      .find(|p| rest.starts_with(**p))
      .map(|p| p.len());
    if let Some(len) = prefix {
      // A drive letter just before (`C:`) goes too.
      if out.len() >= 2 && out.ends_with(':') {
        let drive = out.as_bytes()[out.len() - 2];
        if drive.is_ascii_alphabetic() {
          out.truncate(out.len() - 2);
        }
      }
      let mut end = i + len;
      // A user name may hold spaces: only a separator, a line end or a quote ends it.
      while end < bytes.len() && !matches!(bytes[end], b'\\' | b'/' | b':' | b')' | b'\'' | b'"' | b'\n' | b'\r') {
        end += 1;
      }
      out.push('~');
      i = end;
    } else {
      let ch = text[i..].chars().next().unwrap_or('\u{fffd}');
      out.push(ch);
      i += ch.len_utf8().max(1);
    }
  }
  out
}

fn clip(text: &str) -> String {
  if text.len() <= MAX_TEXT {
    return text.to_string();
  }
  let mut end = MAX_TEXT;
  while !text.is_char_boundary(end) {
    end -= 1;
  }
  format!("{}…", &text[..end])
}

/// Days since 1970-01-01 as a (year, month, day), by Howard Hinnant's `civil_from_days`.
fn civil_from_days(days: i64) -> (i64, u32, u32) {
  let z = days + 719_468;
  let era = z.div_euclid(146_097);
  let doe = z.rem_euclid(146_097);
  let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  let mp = (5 * doy + 2) / 153;
  let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
  let m = (if mp < 10 { mp + 3 } else { mp - 9 }) as u32;
  let y = yoe + era * 400 + i64::from(m <= 2);
  (y, m, d)
}

/// (ISO time, file-name stamp) for `ms` since 1970: `2026-12-14T21:05:03.123Z`, `20261214-210503-123`.
pub fn stamps(ms: u128) -> (String, String) {
  let ms = ms as i64;
  let secs = ms.div_euclid(1000);
  let milli = ms.rem_euclid(1000);
  let (y, mo, d) = civil_from_days(secs.div_euclid(86_400));
  let sod = secs.rem_euclid(86_400);
  let (h, mi, s) = (sod / 3600, (sod % 3600) / 60, sod % 60);
  (
    format!("{y:04}-{mo:02}-{d:02}T{h:02}:{mi:02}:{s:02}.{milli:03}Z"),
    format!("{y:04}{mo:02}{d:02}-{h:02}{mi:02}{s:02}-{milli:03}"),
  )
}

fn now_ms() -> u128 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis())
    .unwrap_or(0)
}

/// Whether `name` is one of the crash files, and only a file name.
pub fn is_crash_file(name: &str) -> bool {
  name.starts_with("crash-")
    && name.ends_with(".json")
    && !name.contains(['/', '\\', ':'])
    && !name.contains("..")
}

/// The crash files in `dir`, oldest first (the names sort as their times do).
pub fn list(dir: &Path) -> io::Result<Vec<String>> {
  let mut names = Vec::new();
  match fs::read_dir(dir) {
    Ok(entries) => {
      for entry in entries.flatten() {
        if let Some(name) = entry.file_name().to_str() {
          if is_crash_file(name) {
            names.push(name.to_string());
          }
        }
      }
    }
    Err(e) if e.kind() == io::ErrorKind::NotFound => {}
    Err(e) => return Err(e),
  }
  names.sort();
  Ok(names)
}

/// Remove all but the newest `keep` crash files.
pub fn prune(dir: &Path, keep: usize) -> io::Result<()> {
  let names = list(dir)?;
  let extra = names.len().saturating_sub(keep);
  for name in &names[..extra] {
    let _ = fs::remove_file(dir.join(name));
  }
  Ok(())
}

/// Write `record` as a new crash file of `kind` in `dir`, keep the newest few, and return its name.
pub fn write_record(dir: &Path, kind: &str, mut record: Map<String, Value>, ms: u128) -> io::Result<String> {
  fs::create_dir_all(dir)?;
  let (iso, stamp) = stamps(ms);
  let kind: String = kind
    .chars()
    .filter(|c| c.is_ascii_alphanumeric() || *c == '-')
    .take(24)
    .collect();
  let kind = if kind.is_empty() { String::from("crash") } else { kind };
  record.insert(String::from("appVersion"), json!(app_version()));
  record.entry(String::from("time")).or_insert_with(|| json!(iso));
  let mut name = format!("crash-{stamp}-{kind}.json");
  let mut n = 2;
  while dir.join(&name).exists() {
    name = format!("crash-{stamp}-{kind}-{n}.json");
    n += 1;
  }
  let bytes = serde_json::to_vec_pretty(&Value::Object(record)).map_err(io::Error::other)?;
  write_whole(&dir.join(&name), &bytes)?;
  prune(dir, MAX_CRASH_FILES)?;
  Ok(name)
}

/// Add the page's recent engine events (and its version) to crash file `name`.
pub fn attach_events(dir: &Path, name: &str, events: Value, game_version: &str) -> io::Result<()> {
  if !is_crash_file(name) {
    return Err(io::Error::new(io::ErrorKind::InvalidInput, "not a crash file"));
  }
  let path = dir.join(name);
  let mut record: Map<String, Value> = serde_json::from_slice(&fs::read(&path)?).map_err(io::Error::other)?;
  record.insert(String::from("events"), events);
  record.insert(String::from("gameVersion"), json!(clip(game_version)));
  let bytes = serde_json::to_vec_pretty(&Value::Object(record)).map_err(io::Error::other)?;
  write_whole(&path, &bytes)
}

/// The record a panic writes: what it said, where, on which thread, and when.
pub fn panic_record(message: &str, location: &str, thread: &str) -> Map<String, Value> {
  let mut record = Map::new();
  record.insert(String::from("kind"), json!("shell-panic"));
  record.insert(String::from("message"), json!(clip(&strip_home(message))));
  record.insert(String::from("where"), json!(clip(&strip_home(location))));
  record.insert(String::from("thread"), json!(clip(thread)));
  record.insert(String::from("events"), json!([]));
  record
}

/// Find the crash folder and write a crash file on every panic, before the usual panic report.
pub fn install(app: &AppHandle<Wry>) {
  if let Ok(dir) = crate::saves::saves_dir(app) {
    let _ = CRASH_DIR.set(dir);
  }
  let _ = APP.set(app.clone());
  let previous = std::panic::take_hook();
  // `PanicHookInfo` is Rust 1.81's, hence the crate's `rust-version`.
  std::panic::set_hook(Box::new(move |info: &std::panic::PanicHookInfo<'_>| {
    // ⚠️ Nothing in here may panic again: a panic inside the hook aborts at once.
    let payload = info.payload();
    let message = payload
      .downcast_ref::<&str>()
      .map(|s| (*s).to_string())
      .or_else(|| payload.downcast_ref::<String>().cloned())
      .unwrap_or_else(|| String::from("(a panic with no message)"));
    let location = info
      .location()
      .map(|l| format!("{}:{}:{}", l.file(), l.line(), l.column()))
      .unwrap_or_default();
    let thread = std::thread::current().name().unwrap_or("unnamed").to_string();
    if let Some(dir) = CRASH_DIR.get() {
      let record = panic_record(&message, &location, &thread);
      if let Ok(name) = write_record(dir, "shell", record, now_ms()) {
        tell_page(name, strip_home(&message));
      }
    }
    previous(info);
  }));
}

/// Tell the page, if it still runs, so it adds its events and offers to save. From a thread of
/// its own: the panicking thread may hold a lock the window needs.
fn tell_page(file: String, message: String) {
  let Some(app) = APP.get().cloned() else {
    return;
  };
  let _ = std::thread::Builder::new().spawn(move || {
    if let Some(webview) = app.get_webview_window("main") {
      let detail = json!({ "file": file, "message": clip(&message) });
      let _ = webview.eval(format!(
        "window.dispatchEvent(new CustomEvent('{SHELL_PANIC_EVENT}', {{ detail: {detail} }}))"
      ));
    }
  });
}

fn crash_dir<R: Runtime>(app: &AppHandle<R>) -> Result<PathBuf, String> {
  crate::saves::saves_dir(app)
}

/// A crash the page recorded: the request's raw body is the record (JSON). Returns the file's name.
#[tauri::command(async)]
pub fn crash_write<R: Runtime>(app: AppHandle<R>, request: Request<'_>) -> Result<String, String> {
  let dir = crash_dir(&app)?;
  let InvokeBody::Raw(bytes) = request.body() else {
    return Err(String::from("the crash must be sent as bytes"));
  };
  if bytes.len() > MAX_PAGE_RECORD {
    return Err(String::from("the crash record is too large"));
  }
  let record: Map<String, Value> = serde_json::from_slice(bytes).map_err(|e| e.to_string())?;
  let kind = record
    .get("kind")
    .and_then(Value::as_str)
    .unwrap_or("page")
    .to_string();
  write_record(&dir, &kind, record, now_ms()).map_err(|e| e.to_string())
}

/// After a shell panic: the page adds its recent engine events to the panic's crash file.
#[tauri::command(async)]
pub fn crash_attach_events<R: Runtime>(
  app: AppHandle<R>,
  name: String,
  events: Value,
  game_version: String,
) -> Result<(), String> {
  let dir = crash_dir(&app)?;
  attach_events(&dir, &name, events, &game_version).map_err(|e| e.to_string())
}

/// The crash files in the saves folder, oldest first.
#[tauri::command(async)]
pub fn crash_list<R: Runtime>(app: AppHandle<R>) -> Result<Vec<String>, String> {
  list(&crash_dir(&app)?).map_err(|e| e.to_string())
}

/// For the QA panel of a test build: a panic on a thread of its own, so the window lives on and
/// the page can offer to save. ⚠️ Not in a ship build (the `ship` feature), which has no QA panel.
#[cfg(not(feature = "ship"))]
#[tauri::command]
pub fn crash_test_panic() {
  let _ = std::thread::Builder::new()
    .name(String::from("crash-test"))
    .spawn(|| panic!("A test panic, forced from the QA panel"));
}

#[cfg(test)]
mod tests {
  use super::*;
  use std::sync::atomic::{AtomicUsize, Ordering};

  static NEXT: AtomicUsize = AtomicUsize::new(0);

  fn folder() -> PathBuf {
    let dir = std::env::temp_dir().join(format!(
      "fg_crash_test_{}_{}",
      std::process::id(),
      NEXT.fetch_add(1, Ordering::SeqCst)
    ));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
  }

  #[test]
  fn the_home_folder_is_cut_out_of_paths() {
    assert_eq!(strip_home(r"C:\Users\someone\.cargo\registry\x.rs:4:2"), r"~\.cargo\registry\x.rs:4:2");
    assert_eq!(strip_home("at /home/someone/game/x.rs"), "at ~/game/x.rs");
    assert_eq!(strip_home("/Users/someone/x"), "~/x");
    assert_eq!(strip_home("file:///c:/users/Some One/x"), "file:///~/x");
    assert_eq!(strip_home("C:\\Users\\a b\nnext line"), "~\nnext line");
    assert_eq!(strip_home(r"src\saves.rs:12:5"), r"src\saves.rs:12:5");
    assert_eq!(strip_home("ünïcode stays"), "ünïcode stays");
  }

  #[test]
  fn times_and_stamps_read_as_the_date() {
    assert_eq!(stamps(0).0, "1970-01-01T00:00:00.000Z");
    // 2026-12-14 21:05:03.123 UTC
    let ms = 1_797_282_303_123u128;
    let (iso, stamp) = stamps(ms);
    assert_eq!(iso, "2026-12-14T21:05:03.123Z");
    assert_eq!(stamp, "20261214-210503-123");
    assert_eq!(stamps(951_782_400_000).0, "2000-02-29T00:00:00.000Z");
  }

  #[test]
  fn only_plain_crash_file_names_are_taken() {
    assert!(is_crash_file("crash-20261214-210503-123-shell.json"));
    assert!(!is_crash_file("slot1.json"));
    assert!(!is_crash_file("crash-../slot1.json"));
    assert!(!is_crash_file(r"crash-x\..\slot1.json"));
    assert!(!is_crash_file("crash-x.json.tmp"));
  }

  #[test]
  fn a_crash_file_holds_the_record_the_version_and_the_time() {
    let dir = folder();
    let record = panic_record(r"boom at C:\Users\someone\x", r"C:\Users\someone\src\lib.rs:1:1", "main");
    let name = write_record(&dir, "shell", record, 1_797_282_303_123).unwrap();
    assert_eq!(name, "crash-20261214-210503-123-shell.json");
    let back: Value = serde_json::from_slice(&fs::read(dir.join(&name)).unwrap()).unwrap();
    assert_eq!(back["kind"], "shell-panic");
    assert_eq!(back["message"], r"boom at ~\x");
    assert_eq!(back["where"], r"~\src\lib.rs:1:1");
    assert_eq!(back["thread"], "main");
    assert_eq!(back["appVersion"], app_version());
    assert_eq!(back["time"], "2026-12-14T21:05:03.123Z");
    assert_eq!(back["events"], json!([]));
    assert!(!dir.join(format!("{name}.tmp")).exists());
  }

  #[test]
  fn two_crashes_in_the_same_millisecond_get_two_files() {
    let dir = folder();
    let a = write_record(&dir, "page-x", Map::new(), 5).unwrap();
    let b = write_record(&dir, "page-x", Map::new(), 5).unwrap();
    assert_ne!(a, b);
    assert_eq!(list(&dir).unwrap().len(), 2);
  }

  #[test]
  fn only_the_newest_ten_are_kept_and_saves_are_never_touched() {
    let dir = folder();
    fs::write(dir.join("slot1.json"), b"{}").unwrap();
    for i in 0..13u128 {
      write_record(&dir, "page-error", Map::new(), 1_000_000 + i * 1000).unwrap();
    }
    let names = list(&dir).unwrap();
    assert_eq!(names.len(), MAX_CRASH_FILES);
    assert_eq!(names[0], format!("crash-{}-page-error.json", stamps(1_000_000 + 3 * 1000).1));
    assert!(dir.join("slot1.json").exists());
  }

  #[test]
  fn the_page_adds_its_events_to_a_panics_file() {
    let dir = folder();
    let name = write_record(&dir, "shell", panic_record("boom", "x.rs:1:1", "t"), 7).unwrap();
    attach_events(&dir, &name, json!([{ "name": "tick", "msAgo": 3 }]), "0.8.2").unwrap();
    let back: Value = serde_json::from_slice(&fs::read(dir.join(&name)).unwrap()).unwrap();
    assert_eq!(back["events"][0]["name"], "tick");
    assert_eq!(back["gameVersion"], "0.8.2");
    assert_eq!(back["message"], "boom");
    assert!(attach_events(&dir, "slot1.json", json!([]), "0.8.2").is_err());
  }

  #[test]
  fn an_odd_kind_makes_a_plain_name() {
    let dir = folder();
    let name = write_record(&dir, "../evil kind", Map::new(), 9).unwrap();
    assert!(is_crash_file(&name));
    assert!(name.ends_with("-evilkind.json"));
  }
}
