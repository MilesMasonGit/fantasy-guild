// the specials' open choices, each set to its recommended answer until the owner rules: the one place to change

/**
 * Refine: raw loot lands as what its recipe makes, at the recipe's own rate (2 Copper Ore as 1
 * Copper Ingot), its other items (the Coal) not taken and its skill given no XP: the hero saves the
 * trip and the Coal without making metal from nothing. `says` is the rule in the author's words.
 */
export const REFINE_CHOICE = Object.freeze({
    takesOtherInputs: false,
    givesXp: false,
    says: 'The recipe\'s other items (the Coal) are not taken, and its skill gets no XP.'
});

/** Which of a cycle's loot Golden Touch may sell. */
export const GOLDEN_TOUCH_SELLS = Object.freeze({ SURE: 'sure', ALL_BUT_RARE: 'all-but-rare', ALL: 'all' });

/**
 * Golden Touch sells a cycle's sure loot only (its lines at 100 %): seeds, side finds and Rare Loot
 * stay items, so a Field never runs out of seed because of it.
 */
export const GOLDEN_TOUCH_CHOICE = Object.freeze({
    sells: GOLDEN_TOUCH_SELLS.SURE,
    says: 'Only the sure loot is sold (lines at 100%): seeds, side finds and Rare Loot stay items.'
});

/** Whether Golden Touch sells one of a cycle's loot lines; `rare` says it is the Rare Loot find. */
export function goldenTouchSells(output, { rare = false } = {}) {
    if (GOLDEN_TOUCH_CHOICE.sells === GOLDEN_TOUCH_SELLS.ALL) return true;
    if (rare) return false;
    return GOLDEN_TOUCH_CHOICE.sells === GOLDEN_TOUCH_SELLS.ALL_BUT_RARE || (output?.chance ?? 100) >= 100;
}

/** Which damage Berserk doubles. */
export const BERSERK_DOUBLES = Object.freeze({ HITS: 'hits', ALL_TAKEN: 'all-taken' });

/**
 * Berserk doubles hits only, both ways: the hits the hero lands and the hits landing on them.
 * Statuses, Thorns and rules hurt as before: one rule for both halves.
 */
export const BERSERK_CHOICE = Object.freeze({
    doubles: BERSERK_DOUBLES.HITS,
    says: 'Hits only, both ways: statuses, Thorns and rules hurt as before.'
});
