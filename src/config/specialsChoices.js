// the specials' choices the owner rules on (Golden Touch and Refine ruled; Berserk as recommended until ruled): the one place to change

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
 * Golden Touch sells every line of a cycle's loot but Rare Loot (owner): seeds and side finds turn to
 * coins too, so a Field worked under it may run out of seed; the Rare Loot find stays an item.
 */
export const GOLDEN_TOUCH_CHOICE = Object.freeze({
    sells: GOLDEN_TOUCH_SELLS.ALL_BUT_RARE,
    says: 'Every line is sold, seeds and side finds too; Rare Loot stays an item.'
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
