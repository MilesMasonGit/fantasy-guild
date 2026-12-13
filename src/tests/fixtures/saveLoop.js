// Tests: stop what a loaded or new game leaves running, for `afterEach(stopSaveLoop)`.
import { SaveManager } from '../../systems/core/SaveManager.js';
import { GameLoop } from '../../systems/core/GameLoop.js';

/** Forget the save slot, stop the auto-save timer and the game loop, and clear stored saves. */
export function stopSaveLoop() {
    SaveManager.currentSlot = null;
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    GameLoop.stop();
    localStorage.clear();
}
