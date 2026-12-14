import { cleanGuildName } from './GuildName.js';
import * as SaveFiles from './SaveFiles.js';
import { guildHeroes } from '../hero/summoned.js';
import { opensVersion } from './SaveMigration.js';

const SLOT_KEY_PREFIX = 'tabletop_guild_slot_';
const LAST_SLOT_KEY = 'tabletop_guild_last_slot';

/** How many save slots the title screen offers. */
export const SLOT_COUNT = 3;

export function getSlotKey(slotIndex) {
    return `${SLOT_KEY_PREFIX}${slotIndex}`;
}

/**
 * Key holding the previous save for a slot — the rolling backup written
 * before each overwrite. One generation deep: enough to survive a
 * corrupt/truncated write, cheap enough to keep in localStorage.
 */
export function getBackupKey(slotIndex) {
    return `${SLOT_KEY_PREFIX}${slotIndex}_backup`;
}

export function hasSlot(slotIndex) {
    if (SaveFiles.isActive()) return SaveFiles.hasSave(slotIndex);
    return !!localStorage.getItem(getSlotKey(slotIndex));
}

/**
 * A slot as the slot screen shows it: null for an empty slot, and
 * `{ slotIndex, damaged: true }` for one whose save can't be read at all, so the
 * slot screen shows it as damaged rather than empty (it can still be deleted).
 * `outdated` is true for a save this game refuses to load (`SaveMigration.opensVersion`: another
 * version while the owner's switch is on, or one the version steps do not reach), so the slot
 * screen offers no Load for it, only Delete.
 */
export function getSlotInfo(slotIndex) {
    try {
        const json = SaveFiles.isActive() ? SaveFiles.savedText(slotIndex) : localStorage.getItem(getSlotKey(slotIndex));
        if (!json) return null;

        const data = JSON.parse(json);
        const state = data.state || data;

        const version = data.version || state.meta?.version || '0.0.0';
        return {
            slotIndex,
            guildName: cleanGuildName(state.meta?.guildName),
            heroCount: guildHeroes(state.heroes).length,
            playtime: state.meta?.totalPlaytime || 0,
            lastSavedAt: data.savedAt || state.meta?.lastSavedAt || null,
            version,
            outdated: !opensVersion(version),
            isLastActive: parseInt(localStorage.getItem(LAST_SLOT_KEY)) === slotIndex
        };
    } catch (e) {
        console.error(`[SaveManager] Failed to read slot ${slotIndex}: `, e);
        return { slotIndex, damaged: true, isLastActive: parseInt(localStorage.getItem(LAST_SLOT_KEY)) === slotIndex };
    }
}

export function getAllSlotInfos(maxSlots) {
    const infos = [];
    for (let i = 0; i < maxSlots; i++) {
        infos.push(getSlotInfo(i));
    }
    return infos;
}
