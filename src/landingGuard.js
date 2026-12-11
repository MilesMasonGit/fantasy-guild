// Imported first by the title's live mat page (`landing.jsx`), before any module that could write.
// ⚠️ The build must run it first too: an entry's shared chunks run before its own code, so it has a
// chunk of its own, and the build fails if anything of the game runs before it (`vite.config.js`).

/**
 * The live mat's page shares this origin's storage with the game: every write to it is refused
 * and counted here, so nothing the throwaway game does can reach a save, a setting or a tuning.
 * Reads still work: the page reads the player's settings (the font, the mat's look) as the game does.
 * No save file can be written from this page either: the door the game's saves use to the desktop
 * app (`window.__TAURI__`, `SaveFiles.js`) is taken away, the page's policy (`landing.html`,
 * `connect-src 'self'`) refuses the connection the app's calls travel by, and the app's message
 * channel takes nothing. What that policy refused is counted here too.
 */
export const refusedWrites = { count: 0, keys: [] };

function note(name, key) {
    refusedWrites.count++;
    if (refusedWrites.keys.length < 20) refusedWrites.keys.push(`${name}:${String(key ?? '').slice(0, 80)}`);
}

function refuse(name) {
    return function refused(key) {
        note(name, key);
    };
}

if (typeof Storage !== 'undefined') {
    Storage.prototype.setItem = refuse('setItem');
    Storage.prototype.removeItem = refuse('removeItem');
    Storage.prototype.clear = refuse('clear');
}

if (typeof window !== 'undefined') {
    // ⚠️ On Windows the desktop app's start-up scripts run in this frame as well (WebView2 adds them
    // to every frame), and Tauri makes `__TAURI_INTERNALS__` so it can never be removed: deleting or
    // overwriting it throws here, and a throw stops the page before the mat starts. What can go
    // goes; the ways out the rest would use are closed below and by the page's connection policy.
    for (const key of ['__TAURI__', '__TAURI_INTERNALS__', '__TAURI_IIFE__', '__TAURI_IPC__']) {
        if (!(key in window)) continue;
        try {
            delete window[key];
        } catch {
            try {
                window[key] = undefined;
            } catch {
                // Fixed for good.
            }
        }
    }
    // Tauri's second way to the app, when its connection is refused: WebView2's message channel.
    const channel = window.chrome?.webview;
    if (channel) {
        try {
            Object.defineProperty(channel, 'postMessage', { value: refuse('postMessage'), configurable: true });
        } catch {
            // A channel that cannot be changed stays as it is.
        }
    }
    document.addEventListener('securitypolicyviolation', (e) => note(e.effectiveDirective || e.violatedDirective, e.blockedURI));
}
