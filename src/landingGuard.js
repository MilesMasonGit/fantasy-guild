// Imported first by the title's live mat page (`landing.jsx`), before any module that could write.

/**
 * The live mat's page shares this origin's storage with the game: every write to it is refused
 * and counted here, so nothing the throwaway game does can reach a save, a setting or a tuning.
 * Reads still work: the page reads the player's settings (the font, the mat's look) as the game does.
 * The desktop app's bridge is taken away too, so no save file can be written from this page.
 */
export const refusedWrites = { count: 0, keys: [] };

function refuse(name) {
    return function refused(key) {
        refusedWrites.count++;
        if (refusedWrites.keys.length < 20) refusedWrites.keys.push(`${name}:${key ?? ''}`);
    };
}

if (typeof Storage !== 'undefined') {
    Storage.prototype.setItem = refuse('setItem');
    Storage.prototype.removeItem = refuse('removeItem');
    Storage.prototype.clear = refuse('clear');
}

if (typeof window !== 'undefined') {
    for (const key of ['__TAURI__', '__TAURI_INTERNALS__', '__TAURI_IPC__']) {
        try {
            delete window[key];
        } catch {
            window[key] = undefined;
        }
    }
}
