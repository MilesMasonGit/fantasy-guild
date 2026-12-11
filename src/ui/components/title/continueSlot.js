// Which save the title's Continue opens (pure: no React).

const opens = (info) => !!info && !info.damaged && !info.outdated;

/**
 * The slot Continue opens, from the slot screen's infos (`SaveManager.getAllSlotInfos`): the one
 * marked last played (the game marks a slot as it is loaded or begun), else the save written most
 * recently; a damaged save or one of another version is never chosen, since it cannot be opened.
 * Null when no slot can be opened: Continue is then not shown.
 * @param {Array<object|null>} slots
 * @returns {number|null}
 */
export function continueSlot(slots) {
    const open = (slots || []).filter(opens);
    const last = open.find(info => info.isLastActive);
    if (last) return last.slotIndex;
    if (!open.length) return null;
    return open.reduce((best, info) => ((info.lastSavedAt || 0) > (best.lastSavedAt || 0) ? info : best)).slotIndex;
}

/** The first slot with nothing in it (New game's slot), or null when all hold a save. */
export function firstEmptySlot(slots) {
    const i = (slots || []).findIndex(info => !info);
    return i === -1 ? null : i;
}
