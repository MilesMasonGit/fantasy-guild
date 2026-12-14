/**
 * The crash log: an uncaught error or unhandled rejection in the page, a surface's render error,
 * or a panic in the desktop shell leaves a crash file behind, and the next launch says so.
 *
 * - **Desktop build**: a `crash-<time>-<kind>.json` file in the saves folder, written by the app
 *   (`src-tauri/src/crashes.rs`), which keeps the latest ten. A shell panic is
 *   written by the app itself and the page, while it still runs, adds its recent events to it.
 * - **Browser and dev builds**: the latest `MAX_BROWSER_CRASHES` records under one localStorage
 *   key, `CRASH_STORAGE_KEY`.
 *
 * ⚠️ Nothing here is sent anywhere. A record holds no personal data: no names of the player or
 * the machine, the home folder cut out of every path (`stripHome`), and only the names of the
 * latest engine events, never what they carried (`EventBus.recentEvents`).
 */
import { EventBus } from './EventBus.js';
import { GAME_VERSION } from '../../state/StateSchema.js';

export const CRASH_STORAGE_KEY = 'tabletop_guild_crashes';
/** The newest crash the player has been told about at launch (its `time`). */
export const CRASH_SEEN_KEY = 'tabletop_guild_crash_seen';
export const MAX_BROWSER_CRASHES = 5;
/** Sent to the page by the app after a shell panic (`crashes.rs`). */
export const SHELL_PANIC_EVENT = 'fg-shell-panic';
/** At most this many crash records per launch: an error that repeats every frame writes one. */
const MAX_PER_SESSION = 3;
const MAX_TEXT = 4000;

export const CRASH_KIND = Object.freeze({
    PAGE_ERROR: 'page-error',
    UNHANDLED_REJECTION: 'unhandled-rejection',
    RENDER_ERROR: 'render-error',
    SHELL_PANIC: 'shell-panic'
});

/**
 * Browser noise that is no crash: a ResizeObserver that could not deliver in one frame, and the
 * empty "Script error." a cross-origin script reports.
 */
const IGNORED = [/^ResizeObserver loop/i, /^Script error\.?$/i];

/**
 * `text` with the home folder cut out of every path: `C:\Users\<name>\…`, `/Users/<name>/…` and
 * `/home/<name>/…` become `~\…` and `~/…`, in a file URL too. A user name may hold spaces, so
 * only a separator, a line end or a quote ends it.
 */
export function stripHome(text) {
    if (typeof text !== 'string') return text;
    return text
        .replace(/(?:[A-Za-z]:)?([\\/]+)users\1[^\\/\r\n:)'"]+/gi, '~')
        .replace(/\/home\/[^/\r\n:)'"]+/g, '~');
}

function clip(text) {
    if (typeof text !== 'string') return '';
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : text;
}

/** What was thrown, as a message and a stack. */
function describe(error) {
    if (error instanceof Error) {
        return { message: String(error.message || error.name), stack: error.stack ? String(error.stack) : '' };
    }
    if (error && typeof error === 'object' && 'message' in error) {
        return { message: String(error.message), stack: error.stack ? String(error.stack) : '' };
    }
    try {
        return { message: typeof error === 'string' ? error : JSON.stringify(error) ?? String(error), stack: '' };
    } catch {
        return { message: String(error), stack: '' };
    }
}

/**
 * The crash record for `error`: what happened, the game version, the time and the latest engine
 * events. Pure but for the defaults.
 * @param {string} kind a `CRASH_KIND`
 * @param {unknown} error what was thrown or rejected
 * @param {{ where?: string, now?: number, events?: {name: string, msAgo: number}[] }} [options]
 */
export function buildRecord(kind, error, { where = '', now = Date.now(), events = EventBus.recentEvents() } = {}) {
    const { message, stack } = describe(error);
    const record = {
        kind,
        message: clip(stripHome(message)),
        stack: clip(stripHome(stack)),
        gameVersion: GAME_VERSION,
        time: new Date(now).toISOString(),
        events
    };
    if (where) record.where = clip(stripHome(where));
    return record;
}

/** The app's `invoke`, in the desktop build only (as `SaveFiles.detectBackend`). */
export function detectInvoke(win = globalThis.window, env = import.meta.env) {
    if (env?.DEV) return null;
    const invoke = win?.__TAURI__?.core?.invoke;
    return typeof invoke === 'function' ? invoke : null;
}

let invoke = detectInvoke();
let storage = globalThis.localStorage ?? null;
let written = 0;
const messagesSeen = new Set();
let lastCrash = null;
const listeners = new Set();
let installedOn = null;

/** Swap the app's invoke and the storage (tests); `undefined` keeps the current one. */
export function useBackend({ invoke: nextInvoke, storage: nextStorage } = {}) {
    if (nextInvoke !== undefined) invoke = nextInvoke;
    if (nextStorage !== undefined) storage = nextStorage;
    written = 0;
    messagesSeen.clear();
    lastCrash = null;
}

/** Whether crashes are files (the desktop build). */
export function writesFiles() {
    return invoke !== null;
}

/** The crash recorded in this launch, or null: `{ record, file }`. */
export function sessionCrash() {
    return lastCrash;
}

/** Called with `{ record, file }` after each crash recorded in this launch. */
export function onCrash(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

function told(entry) {
    lastCrash = entry;
    for (const fn of listeners) {
        try {
            fn(entry);
        } catch {
            // A listener that fails must not hide the crash from the others.
        }
    }
}

function readStored() {
    try {
        const list = JSON.parse(storage?.getItem(CRASH_STORAGE_KEY) ?? '[]');
        return Array.isArray(list) ? list : [];
    } catch {
        return [];
    }
}

async function store(record) {
    if (invoke) {
        // The app names the file, adds its own version and keeps the latest few.
        return invoke('crash_write', new TextEncoder().encode(JSON.stringify(record)));
    }
    if (!storage) return null;
    const list = readStored();
    list.push(record);
    storage.setItem(CRASH_STORAGE_KEY, JSON.stringify(list.slice(-MAX_BROWSER_CRASHES)));
    return null;
}

/**
 * Record a crash. Never throws: a crash log that fails only says so in the console.
 * @returns {Promise<{ record: object, file: string|null }|null>} null when skipped
 */
export async function recordCrash(kind, error, options = {}) {
    try {
        const record = buildRecord(kind, error, options);
        if (IGNORED.some(re => re.test(record.message))) return null;
        const key = `${kind}:${record.message}`;
        if (written >= MAX_PER_SESSION || messagesSeen.has(key)) return null;
        written++;
        messagesSeen.add(key);
        let file = null;
        try {
            file = (await store(record)) ?? null;
        } catch (err) {
            console.error('[CrashLog] The crash could not be written:', err);
        }
        const entry = { record, file };
        told(entry);
        return entry;
    } catch (err) {
        console.error('[CrashLog] The crash could not be recorded:', err);
        return null;
    }
}

/** The app wrote a shell panic's file: add this page's recent events, then tell the listeners. */
async function shellPanicked(detail) {
    const file = typeof detail?.file === 'string' ? detail.file : null;
    const events = EventBus.recentEvents();
    if (file && invoke) {
        try {
            await invoke('crash_attach_events', { name: file, events, gameVersion: GAME_VERSION });
        } catch (err) {
            console.error('[CrashLog] Could not add the events to the crash file:', err);
        }
    }
    const record = {
        kind: CRASH_KIND.SHELL_PANIC,
        message: stripHome(String(detail?.message ?? '')),
        gameVersion: GAME_VERSION,
        time: new Date().toISOString(),
        events
    };
    told({ record, file });
}

/** Listen for uncaught errors, unhandled rejections and the app's shell panics. Once per window. */
export function installCrashLog(win = globalThis.window) {
    if (!win || installedOn === win) return;
    installedOn = win;
    win.addEventListener('error', (e) => {
        // A failed <img> or <script> load also arrives here, with no error: not a crash.
        if (!e || (e.error === undefined && !e.message)) return;
        const where = e.filename ? `${e.filename}:${e.lineno ?? 0}:${e.colno ?? 0}` : '';
        recordCrash(CRASH_KIND.PAGE_ERROR, e.error ?? e.message, { where });
    });
    win.addEventListener('unhandledrejection', (e) => {
        recordCrash(CRASH_KIND.UNHANDLED_REJECTION, e?.reason);
    });
    win.addEventListener(SHELL_PANIC_EVENT, (e) => { shellPanicked(e?.detail); });
}

/**
 * The crashes recorded since the player was last told, for the note at launch: how many, the
 * newest one's name (a file, or its time in the browser) and where they are kept. Null when there
 * are none. Never rejects.
 * @returns {Promise<{ count: number, newest: string, inFolder: boolean }|null>}
 */
export async function unseenCrashes() {
    try {
        const seen = storage?.getItem(CRASH_SEEN_KEY) ?? '';
        let names;
        if (invoke) {
            const list = await invoke('crash_list');
            names = Array.isArray(list) ? list.map(String) : [];
        } else {
            names = readStored().map(r => String(r?.time ?? ''));
        }
        // File names and ISO times both sort as their dates do.
        const unseen = names.filter(n => n && n > seen).sort();
        if (!unseen.length) return null;
        return { count: unseen.length, newest: unseen[unseen.length - 1], inFolder: !!invoke };
    } catch (err) {
        console.error('[CrashLog] Could not read the crash log:', err);
        return null;
    }
}

/** The player has been told about every crash up to `newest`. */
export function markSeen(newest) {
    try {
        storage?.setItem(CRASH_SEEN_KEY, newest);
    } catch {
        // Told again at the next launch: harmless.
    }
}
