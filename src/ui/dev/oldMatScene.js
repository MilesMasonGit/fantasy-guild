// the eye-check scene for the wider mat: a guild saved on the 12-step mat, opened in an empty slot, so the owner sees it widened
// ⚠️ QA BUILDS ONLY, and temporary: wired to a QA panel button for the owner's look, then deleted with its test and its save.

import { SaveManager } from '../../systems/core/SaveManager.js';
import { SLOT_COUNT } from '../../systems/core/SaveSlotHelper.js';

/**
 * A real save made in the running game on the 12-step mat (a copy of the migration tests' fixture,
 * `tests/fixtures/saveOn12Steps.json`): the guild at a coast it settled, heroes working and
 * fighting, loot on the floor, an event landed; the Starter Camp and four places written by the map.
 * Written into the first empty slot and opened there, as "Load as I left it" opens a slot
 * (`SaveManager.restoreAndReload`: no time away played): it loads widened, once. No game is
 * overwritten.
 *
 * @param {{read?: () => Promise<object>}} [options] `read` for tests: the save to write
 * @returns {Promise<{ok: boolean, error?: string, slot?: number}>}
 */
export async function openOldMatGuild({ read = readOldMatSave } = {}) {
    let slot = -1;
    for (let i = 0; i < SLOT_COUNT; i++) {
        if (!SaveManager.hasSlot(i)) {
            slot = i;
            break;
        }
    }
    if (slot < 0) return { ok: false, error: 'Every slot holds a game: delete one on the slot screen first' };
    const save = await read();
    // The game being played is kept as it stands: the page reloads into the other slot.
    if (SaveManager.getCurrentSlot() !== null && !(await SaveManager.saveAndConfirm())) {
        return { ok: false, error: 'This game could not be saved first' };
    }
    const written = await SaveManager.restoreAndReload(slot, JSON.stringify(save));
    return written ? { ok: true, slot } : { ok: false, error: 'The save could not be written' };
}

async function readOldMatSave() {
    return (await import('./oldMatSave.json')).default;
}
