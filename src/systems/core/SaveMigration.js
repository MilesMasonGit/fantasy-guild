import { INITIAL_STATE, GAME_VERSION } from '../../state/StateSchema.js';
import { logger } from '../../utils/Logger.js';
import { currentSpriteName } from '../../utils/AssetManager.js';
import { followRenames } from './followRenames.js';
import { fieldsToFarmland } from './fieldsToFarmland.js';
import { widenToShippedMat } from '../atlas/MatWidening.js';
import { REFUSE_OTHER_VERSIONS, SAVE_STEPS } from './SaveSteps.js';

/** Thrown for a save this game will not open: another version while the switch is on, or one no steps reach. */
export class IncompatibleSaveError extends Error {
    constructor(savedVersion) {
        super(`Save version ${savedVersion} is incompatible with game version ${GAME_VERSION}`);
        this.name = 'IncompatibleSaveError';
        this.savedVersion = savedVersion;
    }
}

/**
 * The version steps that take a save of `version` to GAME_VERSION, in the order they run: empty for
 * this version, null when they do not reach it (a version no step starts from, or one newer than
 * the game).
 */
export function stepsFrom(version, { steps = SAVE_STEPS } = {}) {
    const chain = [];
    let at = version;
    while (at !== GAME_VERSION) {
        const next = steps.find(s => s.from === at);
        if (!next || chain.includes(next)) return null;
        chain.push(next);
        at = next.to;
    }
    return chain;
}

/**
 * Whether a save of `version` loads: one of this version always; another only with the owner's
 * switch off (`SaveSteps.js`) and steps that reach this version. The slot screen asks the same.
 */
export function opensVersion(version, { refuse = REFUSE_OTHER_VERSIONS, steps = SAVE_STEPS } = {}) {
    if (version === GAME_VERSION) return true;
    return !refuse && stepsFrom(version, { steps }) !== null;
}

/**
 * A saved state of `version` carried through the version steps to this version's shape, each step
 * stamping its version on `meta.version`. The same object for a save of this version: no step runs.
 * @throws {IncompatibleSaveError} when the steps do not reach this version
 */
export function carryForward(state, version, { steps = SAVE_STEPS } = {}) {
    const chain = stepsFrom(version, { steps });
    if (!chain) throw new IncompatibleSaveError(version);
    if (!chain.length) return state;
    // Each step may change what it is handed; the state parsed from the slot is left as it was read.
    let out = structuredClone(state);
    for (const step of chain) {
        out = step.carry(out) ?? out;
        if (isPlainObject(out?.meta)) out.meta = { ...out.meta, version: step.to };
    }
    return out;
}

/**
 * What is wrong with a list of version steps, in words; empty when they are sound: every step
 * reaches GAME_VERSION, no version has two steps, and none starts at GAME_VERSION (a step added
 * without moving GAME_VERSION to its `to`).
 */
export function stepProblems(steps = SAVE_STEPS) {
    const problems = [];
    const seen = new Set();
    for (const step of steps) {
        const name = `the step from ${step?.from} to ${step?.to}`;
        if (typeof step?.from !== 'string' || typeof step?.to !== 'string' || typeof step?.carry !== 'function') {
            problems.push(`${name} needs a from and a to version and a carry function`);
            continue;
        }
        if (seen.has(step.from)) problems.push(`two steps start at ${step.from}`);
        seen.add(step.from);
        if (step.from === GAME_VERSION) problems.push(`${name} starts at this game's version: move GAME_VERSION to ${step.to}`);
        else if (stepsFrom(step.from, { steps }) === null) problems.push(`${name} does not lead on to this game's version, ${GAME_VERSION}`);
    }
    return problems;
}

/**
 * A loaded state with its missing fields filled from INITIAL_STATE and old names and shapes
 * followed; a save of an older version is first carried to this version by the version steps.
 * @param {{ refuse?: boolean, steps?: Array }} [rig] the owner's switch and the steps; a test's own,
 *        else the game's (`SaveSteps.js`)
 * @throws {IncompatibleSaveError} for a save of another version while the switch is on, or one the
 *         steps do not reach
 */
export function migrateState(state, savedVersion, { refuse = REFUSE_OTHER_VERSIONS, steps = SAVE_STEPS } = {}) {
    // Everything below reads this version's shape only: a save of another version is refused, or
    // with the switch off carried to it by the steps first. So a field no build has written since
    // GAME_VERSION was set can be in no save that reaches here, and needs no clean-up below.
    if (!opensVersion(savedVersion, { refuse, steps })) {
        throw new IncompatibleSaveError(savedVersion);
    }

    let migrated = { ...carryForward(state, savedVersion, { steps }) };
    // ⚠️ Before the backfill, which would otherwise stamp a save made on the narrower mat as made on
    // this one, and it would never be widened.
    migrated = widenToShippedMat(migrated);
    // ⚠️ Before the backfill, which would otherwise give a renamed field an empty value under its
    // new name and leave the save's counts under the old one.
    migrated = withRenamedFields(migrated);

    // Backfill missing keys from INITIAL_STATE, two levels deep: the top-level
    // sections, and each section's own fields.
    //
    // ⚠️ It stops at two levels on purpose. Going deeper would reach inside
    // things like `inventory.groupDefs` and resurrect entries a save has
    // deliberately dropped. Existing values are never overwritten — only keys
    // that are `undefined` are filled, so a field a save stores as null or 0
    // keeps that value.
    for (const key of Object.keys(INITIAL_STATE)) {
        const template = INITIAL_STATE[key];

        if (migrated[key] === undefined) {
            logger.debug('SaveManager', `Adding missing property: ${key}`);
            migrated[key] = structuredClone(template);
            continue;
        }

        if (!isPlainObject(template) || !isPlainObject(migrated[key])) continue;

        let section = migrated[key];
        for (const field of Object.keys(template)) {
            if (section[field] !== undefined) continue;
            if (section === migrated[key]) section = { ...migrated[key] };
            logger.debug('SaveManager', `Adding missing property: ${key}.${field}`);
            section[field] = structuredClone(template[field]);
        }
        migrated[key] = section;
    }

    // Retired arrival fight: a held mat lets go, its enemies stay as ones tied to no camp.
    migrated = withoutHeldMats(migrated);

    // Renamed art: a hero's portrait (`spriteId`) and dock icon (`icon`) are sprite names. A
    // Summoned worker's are its kind's art name from content (`summonLook`), which may still be a
    // name from before the art was renamed.
    if (Array.isArray(migrated.heroes) && migrated.heroes.some(hasOldSpriteName)) {
        migrated.heroes = migrated.heroes.map(h => {
            if (!hasOldSpriteName(h)) return h;
            const renamed = { ...h };
            if (typeof h.spriteId === 'string') renamed.spriteId = currentSpriteName(h.spriteId);
            if (typeof h.icon === 'string') renamed.icon = currentSpriteName(h.icon);
            return renamed;
        });
    }

    // Content renamed in the CMS since the save was written: the old ids it holds take the new ones.
    migrated = followRenames(migrated);

    // A Field that grew its own crop, saved before the content made it Farmland's work.
    migrated = fieldsToFarmland(migrated);

    return migrated;
}

/** A board with no arrival record and no Token marked as an arrival enemy, or the same board. */
export function boardWithoutHeldMat(board) {
    if (!isPlainObject(board)) return board;
    const tokens = board.tokens;
    const marked = isPlainObject(tokens) && Object.values(tokens).some(t => isPlainObject(t) && 'arrival' in t);
    if (!('arrival' in board) && !marked) return board;
    const { arrival: _dropped, ...rest } = board;
    if (!marked) return rest;
    const kept = {};
    for (const [id, t] of Object.entries(tokens)) kept[id] = withoutKey(t, 'arrival');
    return { ...rest, tokens: kept };
}

/**
 * A saved state with no held mat (the retired arrival fight): every board's arrival record goes,
 * and so does each world cell's list of the enemies it would have arrived with.
 */
export function withoutHeldMats(state) {
    let out = onEveryBoard(state, boardWithoutHeldMat);
    const cells = out.world?.cells;
    const stale = (c) => isPlainObject(c) && 'arrival' in c;
    if (Array.isArray(cells) && cells.some(stale)) {
        out = { ...out, world: { ...out.world, cells: cells.map(c => withoutKey(c, 'arrival')) } };
    }
    return out;
}

/** `state` with `edit` applied to the live board and every Region's, sharing what it leaves alone. */
function onEveryBoard(state, edit) {
    let out = state;
    const board = edit(state.board);
    if (board !== state.board) out = { ...out, board };
    const regions = state.atlas?.regions;
    if (isPlainObject(regions)) {
        let changed = false;
        const next = {};
        for (const [id, r] of Object.entries(regions)) {
            const b = isPlainObject(r?.board) ? edit(r.board) : r?.board;
            if (b !== r?.board) { changed = true; next[id] = { ...r, board: b }; } else next[id] = r;
        }
        if (changed) out = { ...out, atlas: { ...state.atlas, regions: next } };
    }
    return out;
}

/** A hero whose portrait or icon is a sprite name from before the art was renamed. */
function hasOldSpriteName(hero) {
    return isPlainObject(hero) && (currentSpriteName(hero.spriteId) !== hero.spriteId || currentSpriteName(hero.icon) !== hero.icon);
}

/**
 * Fields an older save holds under an old name, by section: the completed cycles per Token type
 * were named for the cards. A value under the new name, when the save holds both, wins.
 */
export const RENAMED_FIELDS = Object.freeze({
    collection: Object.freeze({ cardUseCounts: 'cyclesByTokenType' })
});

/** A state whose fields are under their current names ({@link RENAMED_FIELDS}). */
export function withRenamedFields(state) {
    let out = state;
    for (const [key, renames] of Object.entries(RENAMED_FIELDS)) {
        const section = out?.[key];
        if (!isPlainObject(section) || !Object.keys(renames).some(old => old in section)) continue;
        const kept = { ...section };
        for (const [old, name] of Object.entries(renames)) {
            if (!(old in kept)) continue;
            kept[name] = kept[name] ?? kept[old];
            delete kept[old];
        }
        out = { ...out, [key]: kept };
    }
    return out;
}

/** `obj` without `key`, or the same object when it has none. */
function withoutKey(obj, key) {
    if (!isPlainObject(obj) || !(key in obj)) return obj;
    const { [key]: _dropped, ...rest } = obj;
    return rest;
}

/** An object we can merge field-by-field — not an array, not null. */
function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
