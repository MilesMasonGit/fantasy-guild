import { INITIAL_STATE, GAME_VERSION } from '../../state/StateSchema.js';
import { logger } from '../../utils/Logger.js';
import { currentSpriteName } from '../../utils/AssetManager.js';
import { followRenames } from './followRenames.js';
import { widenToShippedMat } from '../atlas/MatWidening.js';

/**
 * Thrown when a save was created under an incompatible schema version. Reworks
 * intentionally break save compatibility: older saves are refused, not migrated.
 */
export class IncompatibleSaveError extends Error {
    constructor(savedVersion) {
        super(`Save version ${savedVersion} is incompatible with game version ${GAME_VERSION}`);
        this.name = 'IncompatibleSaveError';
        this.savedVersion = savedVersion;
    }
}

/**
 * Migrate state to fill in missing properties from INITIAL_STATE
 * @param {Object} state - The loaded state
 * @param {string} savedVersion - The version of the loaded state
 * @returns {Object} Migrated state
 * @throws {IncompatibleSaveError} If the save predates the current schema version
 */
export function migrateState(state, savedVersion) {
    // Saves from any other version (e.g. the pre-rework '1.0.0' schema) use
    // structures the current code no longer reads — refuse to load them
    // rather than attempting a structural merge over stale nested shapes.
    // So a field removed before GAME_VERSION was set can be in no save that
    // loads, and needs no step below.
    if (savedVersion !== GAME_VERSION) {
        throw new IncompatibleSaveError(savedVersion);
    }

    let migrated = { ...state };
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

    // Renamed art: a hero's portrait (`spriteId`) and dock icon (`icon`) are sprite names, and an
    // older save holds the names from before the rename.
    if (Array.isArray(migrated.heroes) && migrated.heroes.some(hasOldSpriteName)) {
        migrated.heroes = migrated.heroes.map(h => {
            if (!hasOldSpriteName(h)) return h;
            const renamed = { ...h };
            if (typeof h.spriteId === 'string') renamed.spriteId = currentSpriteName(h.spriteId);
            if (typeof h.icon === 'string') renamed.icon = currentSpriteName(h.icon);
            return renamed;
        });
    }

    // Retired timed effects: an older save's leave its heroes quietly, and what lasts for a fight or
    // a cycle loses the clock fields it carried beside that.
    if (Array.isArray(migrated.heroes) && migrated.heroes.some(hasRetiredClock)) {
        migrated.heroes = migrated.heroes.map(h => (hasRetiredClock(h) ? withoutRetiredClock(h) : h));
    }

    // Content renamed in the CMS since the save was written: the old ids it holds take the new ones.
    migrated = followRenames(migrated);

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

/**
 * What the retired effect clock wrote on an instance: the game time a timed one had left, the while
 * one carried for the fight also had, the wall-clock ends before those, and the never-by-time mark.
 */
const RETIRED_CLOCK_FIELDS = Object.freeze(['remainingMs', 'whileLeftMs', 'whileUntil', 'expiresAt']);

/** An instance whose only lifetime was the clock: it lasts for no fight and no cycle. */
function isTimedOnly(instance) {
    return isPlainObject(instance) && !instance.forFight && !instance.forCycle;
}

function hasClockFields(instance) {
    return isPlainObject(instance) && RETIRED_CLOCK_FIELDS.some(field => field in instance);
}

function hasRetiredClock(hero) {
    return isPlainObject(hero) && Array.isArray(hero.effects)
        && hero.effects.some(e => isTimedOnly(e) || hasClockFields(e));
}

/** A hero with its timed effects dropped and the clock's fields off the rest. Nothing is said. */
function withoutRetiredClock(hero) {
    const effects = hero.effects.filter(e => !isTimedOnly(e)).map((e) => {
        if (!hasClockFields(e)) return e;
        const kept = { ...e };
        for (const field of RETIRED_CLOCK_FIELDS) delete kept[field];
        return kept;
    });
    return { ...hero, effects };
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
