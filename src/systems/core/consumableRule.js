// Food, drinks and potions act only through their moment and their dose.

import { getCategoryDef, CATEGORY_KINDS } from '../../config/registries/equipmentCategories.js';
import { ELIXIR_FIGHTS, DRINK_CYCLES, WORK_POTION_CYCLES, SCROLL_CYCLES, SCROLL_FIGHTS } from '../../config/loopConstants.js';
import { roundByChance, WHOLE_EPSILON } from '../../utils/RNG.js';

/**
 * The one rule behind how a carried food, drink or potion works, shared by the engine
 * (`HeroEffects`, `ConsumptionSystem`, `LoadoutMoments`), the CMS Item editor and the statement
 * editor, so all of them say the same thing.
 *
 * The rules:
 * * **An elixir** (a Consumable with a rule on the fight-start moment) is drunk as a fight starts and
 *   lasts `ELIXIR_FIGHTS` fights.
 * * **A drink** (the Drink category, with a rule on a work moment) is drunk as a work cycle starts and
 *   lasts `DRINK_CYCLES` work cycles.
 * * **A fight drink** (the Drink category, with a rule on the fight-start moment) is drunk as a fight
 *   starts and lasts `ELIXIR_FIGHTS` fights, counted as an elixir's are; the drink stars move it as a
 *   drink. A drink with both rules is both, each dose drunk and counted on its own moment, as a
 *   Consumable with both is an elixir and a work potion.
 * * **A work potion** (a Consumable with a rule on a work moment) is drunk only when a cycle of its
 *   own skill starts and lasts `WORK_POTION_CYCLES` cycles of that skill.
 * * **Nothing acts by sitting in the Bank**: an always-on rule (no moment) on a food, drink or
 *   potion does nothing. A shared item acts only through its moment and its dose.
 * * **A poison** (a Consumable whose fight-start rule applies its
 *   effect "for N attacks") is taken like an elixir as a fight starts, but only by a hero holding a
 *   Stealth weapon, and lasts N of its hero's attacks, hit or miss; what is left carries into later
 *   fights, and a fresh one is taken only as a fight starts.
 * * **One drink at a time**: drinks, work potions and elixirs are all drinks, and
 *   a hero carries one of them ({@link isDrinkLike}, checked as an item is equipped). Poisons, bait,
 *   arrows and Motes give no buff and are not limited.
 * * **One scroll at a time**: a scroll (the Scroll category) is read from the
 *   Bank's stack as a work cycle starts and lasts `SCROLL_CYCLES` work cycles, counted as a drink's
 *   are; a combat scroll (a rule on the fight-start moment) is read as a fight starts and lasts
 *   `SCROLL_FIGHTS` fights, counted as an elixir's are. A scroll is never a drink.
 *
 * ⚠️ Kept free of the item and effect registries: the CMS imports it, and hands in the statements.
 */

/** The moment a carried rule waits on for its own hero starting a work cycle: "On Work Start". */
export const WORK_START = 'WORK_START';

/** The moment an elixir's rules wait on: a fight starting (each enemy engaged is one). */
export const FIGHT_START = 'COMBAT_ENGAGED';

/**
 * The moments a carried rule may wait on for its hero starting a work cycle: On Work Start, and the
 * older `CYCLE_START`, which a carried rule has always heard as its own hero's cycle starting.
 */
const WORK_MOMENTS = new Set([WORK_START, 'CYCLE_START']);

/** Whether a moment is a carried rule's work start. */
export function isWorkMoment(eventId) {
    return WORK_MOMENTS.has(eventId);
}

/**
 * Whether items of a category are spent from a shared Bank stack: food, drinks and potions. Gear,
 * weapons and tools are worn, and their always-on rules work while they are held.
 */
export function isSpentCategory(categoryId) {
    const kind = getCategoryDef(categoryId)?.kind;
    return kind === CATEGORY_KINDS.SUSTENANCE || kind === CATEGORY_KINDS.CONSUMABLE || kind === CATEGORY_KINDS.SCROLL;
}

/** Whether a statement is always on: it names no moment. */
export function isAlwaysOn(statement) {
    return !!statement && !statement.when?.event;
}

/** The skill a carried work rule narrows to, or '' for any. */
export function workSkillOf(when) {
    return typeof when?.skill === 'string' ? when.skill : '';
}

/** Whether a carried rule on a work moment fires for a cycle of `skill`. No skill named is any. */
export function workSkillMatches(when, skill) {
    const named = workSkillOf(when);
    return !named || named === skill;
}

/** How a spent item is used. */
export const DOSE = Object.freeze({
    ELIXIR: 'elixir', DRINK: 'drink', FIGHT_DRINK: 'fight_drink', POTION: 'potion', POISON: 'poison',
    SCROLL: 'scroll', FIGHT_SCROLL: 'fight_scroll'
});

/**
 * The kinds of dose the guild's drink stars (Long-lasting Brews, Strong Drink) may name: a drink's, a
 * work potion's, an elixir's. A scroll is no drink, so its length and strength stay its own.
 */
export const BREW_DOSES = Object.freeze([DOSE.DRINK, DOSE.POTION, DOSE.ELIXIR]);

/**
 * The kind a drink star reads dose `dose` as ({@link BREW_DOSES}), or null when no star moves it. A
 * fight drink is a drink there: a star on drinks moves it, one on elixirs does not.
 */
export function brewKindOf(dose) {
    if (dose === DOSE.FIGHT_DRINK) return DOSE.DRINK;
    return BREW_DOSES.includes(dose) ? dose : null;
}

/** Whether the guild's drink stars may move a dose of this kind. */
export function isBrewDose(dose) {
    return brewKindOf(dose) !== null;
}

/** Whether a dose is counted in fights (an elixir's, a fight drink's, a combat scroll's), not work cycles. */
export function isFightDose(dose) {
    return dose === DOSE.ELIXIR || dose === DOSE.FIGHT_DRINK || dose === DOSE.FIGHT_SCROLL;
}

/**
 * How many attacks a poison's dose lasts, from its fight-start rules: the most any of them names as
 * "for N attacks" (`payload.forAttacks`), or 0 when none does (not a poison).
 */
export function poisonAttacksOf(statements) {
    let most = 0;
    for (const s of Array.isArray(statements) ? statements : []) {
        if (s?.when?.event !== FIGHT_START) continue;
        const n = Math.floor(Number(s?.payload?.forAttacks));
        if (Number.isFinite(n) && n > most) most = n;
    }
    return most;
}

/** How many of its moments one dose lasts. */
export const DOSE_LENGTH = Object.freeze({
    [DOSE.ELIXIR]: ELIXIR_FIGHTS,
    [DOSE.DRINK]: DRINK_CYCLES,
    [DOSE.FIGHT_DRINK]: ELIXIR_FIGHTS,
    [DOSE.POTION]: WORK_POTION_CYCLES,
    [DOSE.SCROLL]: SCROLL_CYCLES,
    [DOSE.FIGHT_SCROLL]: SCROLL_FIGHTS
});

/**
 * How many moments a dose lasts on average once Long-lasting Brews has moved its length from `base`
 * to `resolved`: unrounded, never below one. Not a number: `base` unmoved. Draws nothing; what the
 * game shows.
 */
export function exactDoseLength(base, resolved) {
    const n = Number(resolved);
    if (!Number.isFinite(n)) return base;
    return Math.max(1, n);
}

/**
 * How many moments a fresh dose lasts: the exact length ({@link exactDoseLength}) made whole by
 * chance as the dose starts (3.6 is 4 three times in five, 3 two times in five), never below one.
 *
 * ⚠️ Draws one `random()` only when the length has a fraction, so with no star moving it the
 * random stream stays as it was.
 */
export function lastingDoseLength(base, resolved, random = Math.random) {
    return Math.max(1, roundByChance(exactDoseLength(base, resolved), random));
}

/**
 * The whole numbers a dose of exact length `exact` can last: `[low, high]`, the same twice when it
 * is whole (float error aside). Draws nothing.
 */
export function doseLengthSpan(exact) {
    const low = Math.max(1, Math.floor(exact + WHOLE_EPSILON));
    return exact - low < WHOLE_EPSILON ? [low, low] : [low, low + 1];
}

/**
 * How an item of `categoryId` carrying `statements` is used: an elixir or poison, a drink or fight
 * drink, a work potion, a scroll.
 * Several when a Consumable or a Drink waits on both a fight and a work cycle; none for food, gear,
 * or a Consumable with no moment rule (bait).
 *
 * @param {string} categoryId the item's `equipSlot`
 * @param {object[]} statements the item's statements, expanded from its effect references
 * @returns {string[]} `DOSE` values
 */
export function doseKindsOf(categoryId, statements) {
    const list = Array.isArray(statements) ? statements : [];
    const kind = getCategoryDef(categoryId)?.kind;
    const onFight = list.some(s => s?.when?.event === FIGHT_START);
    const onWork = list.some(s => isWorkMoment(s?.when?.event));
    const kinds = [];
    if (kind === CATEGORY_KINDS.CONSUMABLE && onFight) kinds.push(poisonAttacksOf(list) > 0 ? DOSE.POISON : DOSE.ELIXIR);
    if (categoryId === 'drink' && onWork) kinds.push(DOSE.DRINK);
    if (categoryId === 'drink' && onFight) kinds.push(DOSE.FIGHT_DRINK);
    if (kind === CATEGORY_KINDS.CONSUMABLE && onWork) kinds.push(DOSE.POTION);
    if (kind === CATEGORY_KINDS.SCROLL && onWork) kinds.push(DOSE.SCROLL);
    if (kind === CATEGORY_KINDS.SCROLL && onFight) kinds.push(DOSE.FIGHT_SCROLL);
    return kinds;
}

/**
 * Whether an item counts as its hero's one drink: anything in the Drink
 * category, and a Consumable drunk as a work potion or a fight elixir, whatever its category reads.
 * A poison, bait, an arrow or a Mote gives no buff and is not one.
 *
 * @param {string} categoryId the item's `equipSlot`
 * @param {object[]} statements the item's statements, expanded from its effect references
 */
export function isDrinkLike(categoryId, statements) {
    if (categoryId === 'drink') return true;
    return doseKindsOf(categoryId, statements).some(k => isBrewDose(k));
}

/** Whether an item of `categoryId` is a scroll: the one a hero carries in the Scroll slot. */
export function isScroll(categoryId) {
    return getCategoryDef(categoryId)?.kind === CATEGORY_KINDS.SCROLL;
}

/** What the CMS says about a scroll. */
export const ONE_SCROLL_WHY = 'A scroll: a hero carries one scroll at a time beside their one drink, and a second is refused until the first comes off. Drinks and scrolls never give the same effect, and a scroll never gives XP.';

/** What the CMS says about an item that counts as the one drink a hero carries. */
export const ONE_DRINK_WHY = 'Counts as the hero\'s one drink: a hero carries one drink, work potion or elixir at a time, and a second is refused until the first comes off.';

/** What the CMS says about each way of being used. */
export const DOSE_WHY = Object.freeze({
    [DOSE.ELIXIR]: `An elixir: one is drunk from the Bank as a fight starts and lasts ${ELIXIR_FIGHTS} fights (one number for every elixir). Its fight-start rules work from that dose.`,
    [DOSE.DRINK]: `A drink: one is drunk from the Bank as a work cycle starts and lasts ${DRINK_CYCLES} work cycles (one number for every drink). Its On Work Start rules work from that dose; a rule naming a skill counts only that skill's cycles. A fight never drinks it.`,
    [DOSE.FIGHT_DRINK]: `A drink for fights: one is drunk from the Bank as a fight starts and lasts ${ELIXIR_FIGHTS} fights, as an elixir does. Its fight-start rules work from that dose, and the drink stars move it as a drink. Work never drinks it.`,
    [DOSE.POTION]: `A work potion: one is drunk from the Bank as a work cycle of its skill starts and lasts ${WORK_POTION_CYCLES} cycles of that skill (one number for every work potion). The hero keeps it while doing other work.`,
    [DOSE.POISON]: 'A poison: one is taken from the Bank as a fight starts, only by a hero holding a Stealth weapon, and lasts the attacks its rule names (for N attacks), hit or miss. What is left carries into later fights; a fresh one is taken only as a fight starts.',
    [DOSE.SCROLL]: `A scroll: one is read from the Bank as a work cycle starts and lasts ${SCROLL_CYCLES} work cycles (one number for every scroll). Its On Work Start rules work from it; a rule naming a skill counts only that skill's cycles. The drink stars (Long-lasting Brews, Strong Drink) do not touch it.`,
    [DOSE.FIGHT_SCROLL]: `A combat scroll: one is read from the Bank as a fight starts and lasts ${SCROLL_FIGHTS} fights (one number for every scroll). Its fight-start rules work from it. The drink stars do not touch it.`
});

/** What the CMS says about a food, drink or Consumable that no moment drinks. */
export function noDoseWhy(categoryId) {
    if (categoryId === 'food') return 'Food: eaten from the Bank when its hero drops below a quarter of their health. Its rules work only on a moment.';
    if (categoryId === 'drink') return 'A drink with no On Work Start or fight-start rule does nothing: give it one ("On Work Start: applies Coffee to the hero for the cycle", or "When this hero\'s fight starts: applies Melee Draught to the hero for the fight").';
    if (isScroll(categoryId)) return 'A scroll with no On Work Start or fight-start rule is never read: give it one ("On Work Start: applies Studious to the hero for the cycle").';
    return 'A Consumable with no fight-start or On Work Start rule is never drunk: bait for fishing, an arrow for a bow, or not finished yet.';
}

/** What the CMS says about an always-on rule on a food, drink or potion. */
export const ALWAYS_ON_IDLE_WHY = 'Food, drinks and potions act only through a moment (On Work Start, or a fight starting): this always-on rule does nothing on one.';
