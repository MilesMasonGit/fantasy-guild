// Science: a Laboratory's block, the shared mastery ladder and its curve, and which kind a Token is (a leaf module)
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY (through `cms/src/utils/constants.js`),
// for the Laboratory block, the Mastery Ladder page and the audit. Pure: it imports only the effect
// library's shape helpers and the Token vocabulary, never a registry that loads `data/`.

import { normaliseScale } from '../../systems/effects/effectLibrary.js';
import { fieldOf } from './tokenConstants.js';

/** The station kind a Laboratory works as: Science's building, which studies a kind of node or enemy instead of running recipes. */
export const LABORATORY_KIND = 'laboratory';

/** Mastery XP one study cycle gives the kind it studies, until the ladder file's curve writes its own (`xpPerStudy`). */
export const MASTERY_XP_PER_STUDY = 1;

/** Every kind's mastery runs from level 1 to this. */
export const MAX_MASTERY_LEVEL = 99;

/**
 * The major mastery levels: only a step reached at one of these is told by the gold banner and in the
 * time-away news. Every other step is told by the study's popup alone.
 */
export const MAJOR_MASTERY_LEVELS = Object.freeze([25, 50, 75, MAX_MASTERY_LEVEL]);

/** Whether `level` is a major mastery level ({@link MAJOR_MASTERY_LEVELS}). */
export function isMajorMasteryLevel(level) {
    return MAJOR_MASTERY_LEVELS.includes(Number(level));
}

/** The file the CMS writes the ladder and its curve to, in `data/`. */
export const MASTERY_LADDER_FILE = 'masteryLadder.json';

/**
 * ⭐ The mastery XP curve until the balancer's pack: level 2 takes `firstLevelXp`, and each level
 * after it `stepPct` % more than the one before, as the pace curve climbs a skill. At one XP a
 * study: level 25 in about 450 studies, 50 in about 2,000, 75 in about 7,200, 99 in about 23,500.
 * `xpPerStudy`: the mastery XP each study gives.
 */
export const DEFAULT_MASTERY_CURVE = Object.freeze({ firstLevelXp: 10, stepPct: 5, xpPerStudy: MASTERY_XP_PER_STUDY });

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : '');

const NO_LAB = Object.freeze({ maxLevel: null });
const labMemo = new WeakMap();

/**
 * A Laboratory Token's terms, `laboratory: { maxLevel }`: the highest level of a kind it can study,
 * a node's gathering level or an enemy's level (a variant reaches higher kinds). `maxLevel` null
 * when unwritten: it studies a kind of any level, its hero's Science level still deciding.
 */
export function laboratoryOf(def) {
    const block = isPlainObject(def?.laboratory) ? def.laboratory : null;
    if (!block) return NO_LAB;
    let terms = labMemo.get(block);
    if (!terms || terms.src !== block.maxLevel) {
        const n = Math.floor(Number(block.maxLevel));
        terms = { src: block.maxLevel, value: Object.freeze({ maxLevel: block.maxLevel != null && Number.isFinite(n) && n >= 1 ? n : null }) };
        labMemo.set(block, terms);
    }
    return terms.value;
}

// --- The curve --------------------------------------------------------------------------------

/** Whether `raw` is a usable mastery XP a study: a whole number from 1. */
export function isXpPerStudy(raw) {
    const n = Number(raw);
    return raw !== null && raw !== '' && Number.isInteger(n) && n >= 1;
}

/**
 * A curve as the game reads it, `{ firstLevelXp, stepPct, xpPerStudy }`: `firstLevelXp` above 0,
 * `stepPct` from 0 and `xpPerStudy` a whole number from 1, each falling back to
 * {@link DEFAULT_MASTERY_CURVE}'s when unwritten or unusable.
 */
export function masteryCurveOf(raw) {
    const first = Number(raw?.firstLevelXp);
    const step = Number(raw?.stepPct);
    return Object.freeze({
        firstLevelXp: Number.isFinite(first) && first > 0 ? first : DEFAULT_MASTERY_CURVE.firstLevelXp,
        stepPct: Number.isFinite(step) && step >= 0 ? step : DEFAULT_MASTERY_CURVE.stepPct,
        xpPerStudy: isXpPerStudy(raw?.xpPerStudy) ? Number(raw.xpPerStudy) : DEFAULT_MASTERY_CURVE.xpPerStudy
    });
}

const tables = new Map();

/** `table[L]`: the total XP that reaches level L, for L = 1..99 (`table[100]` repeats 99's). Kept per curve. */
function tableOf(curve) {
    const { firstLevelXp, stepPct } = masteryCurveOf(curve);
    const key = `${firstLevelXp}|${stepPct}`;
    let table = tables.get(key);
    if (!table) {
        table = [0, 0];
        for (let level = 1; level < MAX_MASTERY_LEVEL; level++) {
            const toNext = Math.max(1, Math.round(firstLevelXp * (1 + stepPct / 100) ** (level - 1)));
            table[level + 1] = table[level] + toNext;
        }
        table[MAX_MASTERY_LEVEL + 1] = table[MAX_MASTERY_LEVEL];
        tables.set(key, table);
    }
    return table;
}

/** The total mastery XP that reaches `level` (1 to 99) on `curve`. */
export function xpForMasteryLevel(level, curve) {
    const l = Math.max(1, Math.min(MAX_MASTERY_LEVEL, Math.floor(Number(level)) || 1));
    return tableOf(curve)[l];
}

/** The mastery level `xp` reaches on `curve`: 1 with none, at most 99. */
export function masteryLevelAt(xp, curve) {
    const p = Number(xp) || 0;
    if (p <= 0) return 1;
    const table = tableOf(curve);
    let lo = 1;
    let hi = MAX_MASTERY_LEVEL;
    while (lo < hi) {
        const mid = Math.ceil((lo + hi) / 2);
        if (table[mid] <= p) lo = mid;
        else hi = mid - 1;
    }
    return lo;
}

/**
 * Where `xp` stands on `curve`: `{ level, intoLevel, levelXp, toNext, progress }`, `levelXp` the XP
 * from this level to the next, `progress` 0 to 1 (1 at 99, where `toNext` is 0).
 */
export function masteryProgressAt(xp, curve) {
    const p = Math.max(0, Number(xp) || 0);
    const level = masteryLevelAt(p, curve);
    if (level >= MAX_MASTERY_LEVEL) return { level, intoLevel: 0, levelXp: 0, toNext: 0, progress: 1 };
    const table = tableOf(curve);
    const levelXp = table[level + 1] - table[level];
    const intoLevel = p - table[level];
    return { level, intoLevel, levelXp, toNext: Math.max(0, levelXp - intoLevel), progress: Math.max(0, Math.min(1, intoLevel / levelXp)) };
}

// --- The ladder ---------------------------------------------------------------------------------

const NO_STEPS = Object.freeze([]);
const ladderMemo = new WeakMap();

/** Whether `level` is a whole level a kind can reach, 1 to 99. */
export function isMasteryLevel(level) {
    const n = Number(level);
    return Number.isInteger(n) && n >= 1 && n <= MAX_MASTERY_LEVEL;
}

/**
 * The **mastery ladder**, one for every kind, from the ladder file
 * (`{ curve, ladder: [{ level, effectId, scale }] }`): each step is reached at its mastery level and
 * gives its library effect, at its scale (1 to 5), to every Token of a kind at that level or above.
 * Steps are read in level order; two steps may share a level. A row with no effect or a level
 * outside 1 to 99 is a blank row, dropped (the audit names a bad one).
 *
 * @returns {ReadonlyArray<{ level: number, effectId: string, scale: number }>}
 */
export function masteryLadderOf(raw) {
    const rows = Array.isArray(raw?.ladder) ? raw.ladder : null;
    if (!rows) return NO_STEPS;
    let steps = ladderMemo.get(rows);
    if (!steps) {
        const out = [];
        for (const row of rows) {
            const effectId = text(row?.effectId);
            const level = Number(row?.level);
            if (!effectId || !isMasteryLevel(level)) continue;
            out.push(Object.freeze({ level, effectId, scale: normaliseScale(row.scale ?? 1) }));
        }
        out.sort((a, b) => a.level - b.level);
        steps = out.length ? Object.freeze(out) : NO_STEPS;
        ladderMemo.set(rows, steps);
    }
    return steps;
}

/** The ladder file as the game reads it: `{ curve, ladder }` (none authored: the placeholder curve and no step). */
export function normaliseMasteryLadder(raw) {
    return Object.freeze({ curve: masteryCurveOf(raw?.curve), ladder: masteryLadderOf(raw) });
}

/** The steps a kind at `level` holds, in level order. */
export function stepsHeldAt(ladder, level) {
    const l = Number(level) || 0;
    return (ladder || NO_STEPS).filter(step => step.level <= l);
}

/** The steps above `from` up to `to`, in level order: what a climb from one to the other reaches. */
export function stepsReachedBetween(ladder, from, to) {
    return (ladder || NO_STEPS).filter(step => step.level > from && step.level <= to);
}

/** The first step above `level`, or null at the ladder's top. Two steps at that level: the first. */
export function nextStepAbove(ladder, level) {
    const l = Number(level) || 0;
    return (ladder || NO_STEPS).find(step => step.level > l) || null;
}

// --- Kinds ----------------------------------------------------------------------------------------

/** How many `grows` steps a kind is followed through, against a chain that loops. */
const MAX_GROW_STEPS = 8;

/**
 * The kind a Token type counts as: itself, or, for a stage that grows into something (a Stump, a
 * Sprout, a Sapling), the type at the end of its `grows` chain, so an Oak Stump is Oak mastery.
 * `lookup(typeId)` is the Token registry's. An unknown type is its own kind.
 */
export function kindOfType(typeId, lookup) {
    let kind = typeId || null;
    let def = kind ? lookup(kind) : null;
    for (let step = 0; step < MAX_GROW_STEPS && def; step++) {
        const into = text(def.grows?.into);
        if (!into || into === kind) break;
        const next = lookup(into);
        if (!next) break;
        kind = into;
        def = next;
    }
    return kind;
}

/**
 * The kind a Token on the mat counts as now: a Field's is the crop in its ground (its recipe id; a
 * wild Field never touched holds the crop it starts with), none while it is empty; any other
 * Token's is its type's ({@link kindOfType}).
 */
export function kindOfToken(instance, def, lookup) {
    if (!instance?.typeId) return null;
    if (fieldOf(def)) {
        const state = instance.field;
        if (isPlainObject(state)) return text(state.cropId) || null;
        return state === undefined ? (fieldOf(def).startsWith || null) : null;
    }
    return kindOfType(instance.typeId, lookup);
}

/**
 * Whether Token type `def` (id `id`) is a kind with mastery: every enemy, and every gathering node
 * with work of its own (a vein, a tree, a bush, a Fishing Spot) that is its own kind (a Stump counts
 * as its tree). Buildings, stations, camps, spawners and markets have none, nor does a Field (its
 * kind is its crop, {@link isMasteryCrop}). An event Token has none either: the caller, which knows
 * the event table, rules it out.
 */
export function isMasteryKindDef(def, id, lookup) {
    if (!def || !id) return false;
    if (def.enemy?.level != null) return true;
    if (def.tokenType !== 'resource' || !text(def.config?.skill) || fieldOf(def)) return false;
    return kindOfType(id, lookup) === id;
}

/** Whether a recipe is a crop a Field grows, and so a kind with mastery. */
export function isMasteryCrop(recipe) {
    return isPlainObject(recipe?.crop);
}
