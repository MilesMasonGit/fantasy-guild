import { GameState } from '../../state/GameState.js';
import { validateSaveData } from '../../state/StateSchema.js';
import { SaveManager } from './SaveManager.js';

export const CRASH_SAVE = Object.freeze({
    SAVED: 'saved',
    /** The game as it stands failed the save check: nothing was written. */
    REFUSED: 'refused',
    FAILED: 'failed',
    NO_GAME: 'noGame'
});

/** Whether a game is open to save. */
export function hasGameToSave() {
    return SaveManager.currentSlot !== null && GameState.getIsInitialized();
}

/**
 * The crash notice's Save: the usual save (`SaveManager.saveAndConfirm`), but only once the game
 * as it stands passes the same check a load makes. ⚠️ After a crash the state may be half-changed;
 * a save that fails the check would overwrite the last good one with a game that no longer loads.
 * @returns {Promise<string>} a `CRASH_SAVE`
 */
export async function saveAfterCrash() {
    if (!hasGameToSave()) return CRASH_SAVE.NO_GAME;
    try {
        const validation = validateSaveData(JSON.parse(GameState.serializeJson()));
        if (!validation.valid) {
            console.error('[CrashSave] The game failed the save check; not saved:', validation.errors);
            return CRASH_SAVE.REFUSED;
        }
    } catch (err) {
        console.error('[CrashSave] The game could not be read for the save check; not saved:', err);
        return CRASH_SAVE.REFUSED;
    }
    // `saveAndConfirm` takes the game before its first await: the game it writes is the one checked.
    try {
        return (await SaveManager.saveAndConfirm()) ? CRASH_SAVE.SAVED : CRASH_SAVE.FAILED;
    } catch (err) {
        console.error('[CrashSave] The save failed:', err);
        return CRASH_SAVE.FAILED;
    }
}
