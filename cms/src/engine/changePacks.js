/**
 * Change packs: an agent's proposed content edits, reviewed and applied inside the CMS.
 * The format is written down for agents in `cms/incoming/README.md`; this module is the one
 * definition of it (the server's inbox, the review page and the agents' helper script all use it).
 * Pure: no store, no fetch, no fs.
 */

import { normaliseStarterCamp, isEmptyStarterCamp } from '../../../src/config/starterCampShape.js';
import { PLAN_STATUSES, PLAN_RINGS, statusOrNull, tierOrNull, ringOrNull, wedgeOrNull } from '../../../src/systems/progression/ledger/plan.js';
import { mergePlanFile } from './planFile.js';
import { intentErrors } from './packIntent.js';
import { isSkillId } from '../../../src/config/registries/skillRegistry.js';
import { isPerkLevel } from '../../../src/systems/hero/perkTable.js';
import { MAX_SCALE } from '../../../src/systems/effects/effectLibrary.js';
import { workspaceSkyFrom } from './hallSky.js';
import { workspaceWorldFrom, usableTables } from './worldTables.js';
import { workspaceEventsFrom } from './events.js';
import { workspaceMasteryFrom, MASTERY_LADDER_ID } from './masteryLadder.js';
import { isMasteryLevel, isXpPerStudy } from '../../../src/config/registries/mastery.js';
import { eventProblems } from '../../../src/config/eventTable.js';
import { FIRST_STAR_RING, opensRingOf } from '../../../src/config/hallStars.js';
import { getPaletteEntry } from '../../../src/config/registries/modifierPalette.js';
import { drinkScrollFindings } from '../../../src/systems/core/scrollRule.js';
import { chestFindings } from '../../../src/config/registries/chestTables.js';
import { pendingRowsIn, pendingMessage } from '../../../src/systems/core/specialsRule.js';
import { statementsOf } from '../../../src/systems/effects/statements.js';
import { expandBearer } from '../../../src/systems/effects/effectLibrary.js';
import { CUT_EFFECT_TYPES, cutTypesIn } from '../../../src/systems/effects/effectMigration.js';
import { plantingFaults, returnsHomeFault } from '../../../src/systems/core/lifecycleAudit.js';

export const PACK_FORMAT = 'fantasy-guild-change-pack';
export const PACK_VERSION = 1;
const OPS = Object.freeze(['create', 'edit', 'delete']);
export const KINDS = Object.freeze(['item', 'token', 'recipe', 'effect', 'starterCamp', 'skillPerks', 'hallStar', 'hallConstellation', 'world', 'event', 'masteryLadder']);

/**
 * The Starter Camp is one record, not a collection: its entry's id is always this, its value the
 * Starter Camp page's shape (`src/config/starterCampShape.js`), never with an `id` of its own.
 */
const STARTER_CAMP_ID = 'starterCamp';

/** The world tables are one record too (`worldTables.js`): their entry's id is always this. */
export const WORLD_ID = 'world';

/** So is the Mastery Ladder (`masteryLadder.js`): its entry's id is always this. */
export { MASTERY_LADDER_ID };

const PACK_ID = /^[a-z0-9][a-z0-9_-]{0,79}$/i;
const FINGERPRINT = /^fp:[0-9a-f]{16}$/;

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** JSON with every object's keys sorted, so two equal values always print the same. */
export function canonicalJson(value) {
    if (Array.isArray(value)) return '[' + value.map((v) => (v === undefined ? 'null' : canonicalJson(v))).join(',') + ']';
    if (isPlainObject(value)) {
        const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
        return '{' + keys.map((k) => JSON.stringify(k) + ':' + canonicalJson(value[k])).join(',') + '}';
    }
    return JSON.stringify(value ?? null);
}

function fnv1a(text, seed) {
    let h = seed >>> 0;
    for (let i = 0; i < text.length; i++) {
        h ^= text.charCodeAt(i);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}

/**
 * A short fingerprint of one entry's value as it stood: what an edit or delete was made against.
 * Absent (`null` / `undefined`) has its own fingerprint, so "it was not there" is comparable too.
 */
export function fingerprint(value) {
    const text = canonicalJson(value);
    return 'fp:' + fnv1a(text, 0x811c9dc5) + fnv1a(text, 0x01234567);
}

/** The workspace collection an entry's kind lives in. */
export function collectionOf(kind) {
    if (kind === 'item') return 'items';
    if (kind === 'token') return 'tokens';
    if (kind === 'effect') return 'effects';
    if (kind === 'recipe') return 'recipePools';
    if (kind === 'starterCamp') return 'starterCamp';
    if (kind === 'skillPerks') return 'skillPerks';
    if (kind === 'hallStar') return 'hallStars';
    if (kind === 'hallConstellation') return 'hallConstellations';
    if (kind === 'world') return 'world';
    if (kind === 'event') return 'events';
    if (kind === 'masteryLadder') return 'masteryLadder';
    return null;
}

/**
 * What is wrong with a Guild Hall star's record (`src/config/hallStars.js`), as sentences: a
 * constellation and links named, and every rank a list with a price list, rules and lines, none of
 * them on an axis a star cannot carry (Sunder: `neverOnGuild` in the palette).
 */
function hallStarErrors(value, label) {
    const out = [];
    if (typeof value.constellation !== 'string' || !value.constellation.trim()) out.push(`${label}: a star's "value.constellation" must name its constellation.`);
    if (!Array.isArray(value.links) || !value.links.length) out.push(`${label}: a star's "value.links" must name the Hall ("hall") or another star.`);
    if (value.opensRing !== undefined && opensRingOf(value.opensRing) !== value.opensRing) {
        out.push(`${label}: a star's "value.opensRing" must be a whole ring number from ${FIRST_STAR_RING} (ring 1 is always open).`);
    }
    if (!Array.isArray(value.ranks) || !value.ranks.length) {
        out.push(`${label}: a star's "value.ranks" must be a list of at least one rank: { "tier", "price", "rules", "lines" }.`);
        return out;
    }
    value.ranks.forEach((rank, i) => {
        const at = `${label}: rank ${i + 1}`;
        if (!isPlainObject(rank)) {
            out.push(`${at} must be an object: { "tier", "price", "rules", "lines" }.`);
            return;
        }
        for (const key of ['price', 'rules', 'lines']) {
            if (rank[key] !== undefined && !Array.isArray(rank[key])) out.push(`${at}: "${key}" must be a list.`);
        }
        if (rank.tier !== undefined && tierOrNull(rank.tier) !== rank.tier) out.push(`${at}: "tier" must be a whole number from 0.`);
        for (const rule of Array.isArray(rank.rules) ? rank.rules : []) {
            const entry = getPaletteEntry(rule?.payload?.type);
            if (entry?.neverOnGuild) out.push(`${at} carries a ${entry.label} rule, which a star cannot carry: ${entry.guildWhy}. Leave it out.`);
        }
    });
    return out;
}

/**
 * What is wrong with a skill's perk table (`value.perks`), as sentences: each row a whole level from
 * 2 to 99, a library effect's id and an optional scale of 1 to 5.
 */
function perkTableErrors(value, label) {
    if (!Array.isArray(value.perks)) return [`${label}: a perk table's "value.perks" must be a list of { "level", "effectId", "scale" }.`];
    const out = [];
    value.perks.forEach((row, i) => {
        const at = `${label}: perk ${i + 1}`;
        if (!isPlainObject(row)) {
            out.push(`${at} must be an object: { "level", "effectId", "scale" }.`);
            return;
        }
        if (!isPerkLevel(row.level)) out.push(`${at}: "level" must be a whole level from 2 to 99.`);
        if (typeof row.effectId !== 'string' || !row.effectId.trim()) out.push(`${at}: "effectId" must name a library effect.`);
        if (row.scale !== undefined && !(Number.isInteger(row.scale) && row.scale >= 1 && row.scale <= MAX_SCALE)) {
            out.push(`${at}: "scale" must be a whole number from 1 to ${MAX_SCALE}.`);
        }
    });
    return out;
}

/**
 * What is wrong with a record's `plan` block (`src/systems/progression/ledger/plan.js`), as sentences.
 * ⚠️ A status the ledger does not know would read as Live and reach the game, so a misspelt "planned" is refused here rather than synced.
 */
function planErrors(plan, label, kind) {
    if (plan === undefined) return [];
    if (kind === 'effect') return [`${label}: only items, Tokens and recipes carry a "plan".`];
    if (!isPlainObject(plan)) return [`${label}: "value.plan" must be an object: { "status", "tier", "note" }.`];
    const out = [];
    if (plan.status !== undefined && !statusOrNull(plan.status)) {
        out.push(`${label}: "value.plan.status" must be one of ${PLAN_STATUSES.join(', ')}.`);
    }
    if (plan.tier !== undefined && tierOrNull(plan.tier) !== plan.tier) out.push(`${label}: "value.plan.tier" must be a whole number from 0 (0 is the Starter Camp).`);
    if (plan.note !== undefined && typeof plan.note !== 'string') out.push(`${label}: "value.plan.note" must be text.`);
    if (plan.wedge !== undefined && wedgeOrNull(plan.wedge) !== plan.wedge) out.push(`${label}: "value.plan.wedge" must be a line's id as text (ores, trees, ...).`);
    if (plan.ring !== undefined && ringOrNull(plan.ring) !== plan.ring) out.push(`${label}: "value.plan.ring" must be one of the strict rings, ${PLAN_RINGS.join(', ')}.`);
    return out;
}

/** What is wrong with a Mastery Ladder entry's value (`{ curve: { firstLevelXp, stepPct, xpPerStudy }, ladder: [{ level, effectId, scale }] }`). */
function masteryLadderErrors(value, label) {
    const errors = [];
    if (value.id !== undefined) errors.push(`${label}: the Mastery Ladder carries no "value.id".`);
    if (value.plan !== undefined) errors.push(`${label}: only items, Tokens and recipes carry a "plan".`);
    if (!Array.isArray(value.ladder)) errors.push(`${label}: "value.ladder" must be a list of steps ({ level, effectId, scale }).`);
    for (const [i, row] of (Array.isArray(value.ladder) ? value.ladder : []).entries()) {
        const at = `${label}, step ${i + 1}`;
        if (!isPlainObject(row)) { errors.push(`${at} must be an object.`); continue; }
        if (!isMasteryLevel(Number(row.level))) errors.push(`${at}: "level" must be a whole mastery level from 1 to 99.`);
        if (typeof row.effectId !== 'string' || !row.effectId.trim()) errors.push(`${at}: "effectId" must name a library effect.`);
        if (row.scale !== undefined && !(Number.isInteger(row.scale) && row.scale >= 1 && row.scale <= MAX_SCALE)) errors.push(`${at}: "scale" must be a whole number from 1 to ${MAX_SCALE}.`);
    }
    if (value.curve !== undefined) {
        if (!isPlainObject(value.curve)) errors.push(`${label}: "value.curve" must be { firstLevelXp, stepPct, xpPerStudy }.`);
        else {
            if (value.curve.firstLevelXp !== undefined && !(Number(value.curve.firstLevelXp) > 0)) errors.push(`${label}: "curve.firstLevelXp" must be a number above 0.`);
            if (value.curve.stepPct !== undefined && !(Number(value.curve.stepPct) >= 0)) errors.push(`${label}: "curve.stepPct" must be a number from 0.`);
            if (value.curve.xpPerStudy !== undefined && !isXpPerStudy(value.curve.xpPerStudy)) errors.push(`${label}: "curve.xpPerStudy" must be a whole number from 1.`);
        }
    }
    return errors;
}

/**
 * A Token record's retired lifecycle fields, as sentences: a pack writes the new field instead. The
 * shipped data may still hold them (the game reads them as a bridge); only a pack is refused.
 */
function retiredTokenFieldErrors(value, label) {
    const out = [];
    if (value.endChance !== undefined) {
        out.push(`${label}: "value.endChance" is retired; a node that comes back holds Charges: write "value.uses", a whole number of 1 or more, and leave the chance out.`);
    }
    if (isPlainObject(value.spot)) {
        for (const field of ['leaveChance', 'unworkedMinutes']) {
            if (value.spot[field] !== undefined) out.push(`${label}: "value.spot.${field}" is retired; a fishing spot stays a set time, worked or not: write "value.spot.stayMinutes" and leave it out.`);
        }
    }
    if (isPlainObject(value.grows) && value.grows.needsNearby !== undefined) {
        out.push(`${label}: "value.grows.needsNearby" is retired; a Stump's Forest is worked out from what plants its tree: leave the list out.`);
    }
    return out;
}

/** A recipe's retired crop fields, as sentences: a crop holds harvests, a whole count. */
function retiredCropFieldErrors(value, label) {
    const crop = isPlainObject(value.crop) ? value.crop : null;
    if (!crop) return [];
    return ['load', 'endChance']
        .filter((field) => crop[field] !== undefined)
        .map((field) => `${label}: "value.crop.${field}" is retired; a crop holds harvests: write "value.crop.harvests", a whole number of 1 or more, and leave the ${field === 'load' ? 'load' : 'chance'} out.`);
}

/**
 * A planting a pack writes that cannot grow, as sentences, by the game's own rules
 * (`lifecycleAudit.plantingFaults`): a growing time, one Token it becomes, its seeds. A growing time
 * on a recipe that builds on no Foundation is refused too: nothing would read it.
 */
function plantingErrors(value, label) {
    return plantingFaults(value).map((fault) => `${label} ${fault.text}`);
}

/** A Token a pack marks to turn back into Farmland that never could (`lifecycleAudit.returnsHomeFault`), as sentences. */
function returnsHomeErrors(value, label) {
    const fault = returnsHomeFault(value);
    return fault ? [`${label} ${fault.text}`] : [];
}

/**
 * The pack's own drinks and scrolls that break the one-of-each rule (`scrollRule.js`), by item id:
 * a scroll giving what a drink gives, a scroll giving XP. Read from the items and effects the pack
 * itself carries; the agent gate holds them against the whole workspace (the ledger's game rules).
 */
function packDrinkScrollErrors(entries) {
    const items = {};
    const effects = {};
    for (const entry of entries) {
        if (!isPlainObject(entry) || (entry.op !== 'create' && entry.op !== 'edit') || !isPlainObject(entry.value) || typeof entry.id !== 'string') continue;
        if (entry.kind === 'item') items[entry.id] = { ...entry.value, id: entry.id };
        if (entry.kind === 'effect') effects[entry.id] = { ...entry.value, id: entry.id };
    }
    const byItem = new Map();
    for (const f of drinkScrollFindings({ items, effects })) {
        if (!byItem.has(f.entityId)) byItem.set(f.entityId, []);
        byItem.get(f.entityId).push(f.message);
    }
    return byItem;
}

/**
 * The pack's own Treasure Chests that cannot work (`chestTables.js`), by item id: one with no table
 * or naming no skill, a second chest for one skill. The items a table names are held against the
 * whole workspace by the agent gate (the ledger's game rules), not here.
 */
function packChestErrors(entries) {
    const items = {};
    for (const entry of entries) {
        if (!isPlainObject(entry) || (entry.op !== 'create' && entry.op !== 'edit') || entry.kind !== 'item' || !isPlainObject(entry.value) || typeof entry.id !== 'string') continue;
        items[entry.id] = { ...entry.value, id: entry.id };
    }
    const byItem = new Map();
    for (const f of chestFindings({ items, isSkill: isSkillId, checkItems: false })) {
        if (!byItem.has(f.entityId)) byItem.set(f.entityId, []);
        byItem.get(f.entityId).push(f.message);
    }
    return byItem;
}

/**
 * The pack's own entries whose rules give a special the game does not read yet (a `pending` palette
 * row, `specialsRule.js`), by `kind:id`: an effect, an item or Token through the effects the pack
 * brings, a Guild Hall star's ranks. The agent gate holds them against the whole workspace too.
 */
function packPendingErrors(entries) {
    const writes = entries.filter((entry) => isPlainObject(entry) && (entry.op === 'create' || entry.op === 'edit') && isPlainObject(entry.value) && typeof entry.id === 'string');
    const effects = {};
    for (const entry of writes) if (entry.kind === 'effect') effects[entry.id] = { ...entry.value, id: entry.id };
    const byEntry = new Map();
    for (const entry of writes) {
        let statements = null;
        if (entry.kind === 'hallStar') statements = (Array.isArray(entry.value.ranks) ? entry.value.ranks : []).flatMap((rank) => (Array.isArray(rank?.rules) ? rank.rules : []));
        else if (entry.kind === 'effect') statements = statementsOf(entry.value);
        else if (entry.kind === 'item' || entry.kind === 'token') statements = statementsOf(expandBearer(entry.value, effects));
        const rows = statements ? pendingRowsIn(statements, effects) : [];
        if (rows.length) byEntry.set(`${entry.kind}:${entry.id}`, pendingMessage(rows));
    }
    return byEntry;
}

/**
 * The rules an entry writes of an effect type cut from the game (`CUT_EFFECT_TYPES`), as sentences:
 * an effect's, an item's or Token's own, a Guild Hall star's ranks'. The shipped data may still hold
 * one until its own pack lands (the game drops it at load); a pack never writes one.
 */
function cutTypeErrors(kind, value, label) {
    const statements = kind === 'hallStar'
        ? (Array.isArray(value.ranks) ? value.ranks : []).flatMap((rank) => (Array.isArray(rank?.rules) ? rank.rules : []))
        : statementsOf(value);
    return cutTypesIn({ statements }).map((type) => `${label} carries a ${CUT_EFFECT_TYPES[type]} rule, an effect cut from the game: leave it out.`);
}

/**
 * Check a parsed pack. Returns `{ ok: true }` or `{ ok: false, errors: [...] }`, each error a
 * sentence an agent can act on. `fileName`, when given, must be `<pack id>.json`.
 */
export function validatePack(pack, { fileName } = {}) {
    const errors = [];
    if (!isPlainObject(pack)) return { ok: false, errors: ['The file must hold one JSON object (the pack).'] };

    if (pack.format !== PACK_FORMAT) errors.push(`"format" must be "${PACK_FORMAT}".`);
    if (pack.version !== PACK_VERSION) errors.push(`"version" must be ${PACK_VERSION}.`);
    if (typeof pack.id !== 'string' || !PACK_ID.test(pack.id)) {
        errors.push('"id" must be letters, digits, "-" or "_" (up to 80), starting with a letter or digit.');
    } else if (fileName && fileName !== pack.id + '.json') {
        errors.push(`The file must be named after the pack id: "${pack.id}.json", not "${fileName}".`);
    }
    if (typeof pack.createdAt !== 'string' || Number.isNaN(Date.parse(pack.createdAt))) {
        errors.push('"createdAt" must be a date-time string, like "2026-10-20T15:00:00Z".');
    }
    if (typeof pack.asked !== 'string' || !pack.asked.trim()) errors.push('"asked" must say what the owner asked for.');
    errors.push(...intentErrors(pack.intent));
    if (!Array.isArray(pack.entries) || pack.entries.length === 0) {
        errors.push('"entries" must be a list with at least one entry.');
        return { ok: false, errors };
    }

    const seen = new Map();
    const drinkScroll = packDrinkScrollErrors(pack.entries);
    const chests = packChestErrors(pack.entries);
    const pending = packPendingErrors(pack.entries);
    pack.entries.forEach((entry, i) => {
        const at = `Entry ${i + 1}`;
        if (!isPlainObject(entry)) {
            errors.push(`${at} must be an object.`);
            return;
        }
        const { op, kind, id, value, note } = entry;
        const label = typeof id === 'string' && id ? `${at} (${id})` : at;
        if (!OPS.includes(op)) errors.push(`${label}: "op" must be one of ${OPS.join(', ')}.`);
        if (!KINDS.includes(kind)) errors.push(`${label}: "kind" must be one of ${KINDS.join(', ')}.`);
        if (typeof id !== 'string' || !id.trim()) errors.push(`${at}: "id" must be the entity's id.`);
        if (typeof note !== 'string' || !note.trim()) errors.push(`${label}: "note" must say why this entry is here.`);
        if (entry.placeholderArt !== undefined && typeof entry.placeholderArt !== 'boolean') {
            errors.push(`${label}: "placeholderArt" must be true or false.`);
        }

        if (op === 'create' || op === 'edit') {
            if (!isPlainObject(value)) {
                errors.push(`${label}: a ${op} needs "value", the entity's full new record.`);
            } else if (kind === 'world') {
                if (value.id !== undefined) errors.push(`${label}: the world tables carry no "value.id".`);
                if (value.plan !== undefined) errors.push(`${label}: only items, Tokens and recipes carry a "plan".`);
                if (!usableTables(value)) errors.push(`${label}: these world tables cannot be generated from: they need six lines with distinct ids (src/config/worldTablesShape.js).`);
            } else if (kind === 'masteryLadder') {
                errors.push(...masteryLadderErrors(value, label));
            } else if (kind === 'starterCamp') {
                if (value.id !== undefined) errors.push(`${label}: the Starter Camp carries no "value.id".`);
                else if (isEmptyStarterCamp(normaliseStarterCamp(value))) {
                    errors.push(`${label}: this camp has no Tokens and an empty Bank; the Starter Camp page's Clear does that.`);
                }
            } else {
                if (value.id !== undefined && value.id !== id) errors.push(`${label}: "value.id" is "${value.id}" but the entry's "id" is "${id}".`);
                if (kind === 'recipe' && (typeof value.skill !== 'string' || !value.skill)) errors.push(`${label}: a recipe's "value.skill" must name its skill pool.`);
                if (kind === 'skillPerks') {
                    errors.push(...perkTableErrors(value, label));
                    if (value.plan !== undefined) errors.push(`${label}: only items, Tokens and recipes carry a "plan".`);
                } else if (kind === 'hallStar' || kind === 'hallConstellation') {
                    if (kind === 'hallStar') errors.push(...hallStarErrors(value, label));
                    if (value.plan !== undefined) errors.push(`${label}: only items, Tokens and recipes carry a "plan".`);
                } else if (kind === 'event') {
                    // The game's own checks (src/config/eventTable.js), the Token's existence aside: a pack may bring it too.
                    for (const p of eventProblems({ [id]: { ...value, id: value.id ?? id } })) errors.push(`${label}: ${p.message}`);
                    if (value.plan !== undefined) errors.push(`${label}: only items, Tokens and recipes carry a "plan".`);
                } else {
                    errors.push(...planErrors(value.plan, label, kind));
                }
                if (kind === 'token') errors.push(...retiredTokenFieldErrors(value, label), ...returnsHomeErrors(value, label));
                if (kind === 'recipe') errors.push(...retiredCropFieldErrors(value, label), ...plantingErrors(value, label));
                if (kind === 'item') errors.push(...(drinkScroll.get(id) || []).map((message) => `${label} ${message}`));
                if (kind === 'item') errors.push(...(chests.get(id) || []).map((message) => `${label} ${message}`));
                if (pending.has(`${kind}:${id}`)) errors.push(`${label} ${pending.get(`${kind}:${id}`)}.`);
                if (['effect', 'item', 'token', 'hallStar'].includes(kind)) errors.push(...cutTypeErrors(kind, value, label));
            }
        }
        if (kind === 'skillPerks' && typeof id === 'string' && id && !isSkillId(id)) {
            errors.push(`${label}: a perk table's "id" must be a skill's id, and "${id}" is not one.`);
        }
        if (kind === 'starterCamp') {
            if (id !== STARTER_CAMP_ID) errors.push(`${label}: a Starter Camp entry's "id" must be "${STARTER_CAMP_ID}".`);
            if (op === 'delete') errors.push(`${label}: the Starter Camp cannot be deleted by a pack; edit it instead.`);
        }
        if (kind === 'world') {
            if (id !== WORLD_ID) errors.push(`${label}: a world tables entry's "id" must be "${WORLD_ID}".`);
            if (op === 'delete') errors.push(`${label}: the world tables cannot be deleted by a pack; edit them instead.`);
        }
        if (kind === 'masteryLadder') {
            if (id !== MASTERY_LADDER_ID) errors.push(`${label}: a Mastery Ladder entry's "id" must be "${MASTERY_LADDER_ID}".`);
            if (op === 'delete') errors.push(`${label}: the Mastery Ladder cannot be deleted by a pack; edit it instead.`);
        }
        if (op === 'delete' && value !== undefined) errors.push(`${label}: a delete carries no "value".`);
        if (op === 'edit' || op === 'delete') {
            if (typeof entry.fingerprint !== 'string' || !FINGERPRINT.test(entry.fingerprint)) {
                errors.push(`${label}: ${op === 'edit' ? 'an' : 'a'} ${op} needs "fingerprint" ("fp:" and 16 hex digits) of the value it was made against; run "node cms/changePackTool.mjs stamp <file>".`);
            }
        }
        if (op === 'create' && entry.fingerprint !== undefined) errors.push(`${label}: a create carries no "fingerprint".`);

        const key = `${collectionOf(kind)}:${id}`;
        if (collectionOf(kind) && typeof id === 'string') {
            if (seen.has(key)) errors.push(`${label}: the same entity is already entry ${seen.get(key) + 1}; one entry per entity.`);
            else seen.set(key, i);
        }
    });

    return errors.length ? { ok: false, errors } : { ok: true };
}

/** Where a recipe with this id sits in the pools, or null. */
function findRecipe(pools, id) {
    for (const [skill, pool] of Object.entries(pools || {})) {
        const index = (pool || []).findIndex((r) => r?.id === id);
        if (index !== -1) return { skill, index, recipe: pool[index] };
    }
    return null;
}

/** The workspace's current value for one entity, or null when it has none. */
export function currentValue(workspace, kind, id) {
    // In its one shape, so a fingerprint taken from a raw `data/starterCamp.json` matches the store's.
    if (kind === 'starterCamp') return normaliseStarterCamp(workspace?.starterCamp);
    if (kind === 'world') return workspaceWorldFrom(workspace?.world);
    if (kind === 'masteryLadder') return workspaceMasteryFrom(workspace?.masteryLadder);
    if (kind === 'recipe') return findRecipe(workspace?.recipePools, id)?.recipe ?? null;
    const key = collectionOf(kind);
    return (key && workspace?.[key]?.[id]) ?? null;
}

/**
 * Set (or with `null`, remove) one entity in a workspace. Returns the changed collections only,
 * as a patch for the store. An edited entity keeps its place in its list; a new one goes last.
 */
export function setValue(workspace, kind, id, value) {
    if (kind === 'starterCamp') return { starterCamp: value ? normaliseStarterCamp(value) : null };
    if (kind === 'world') return { world: workspaceWorldFrom(value) };
    if (kind === 'masteryLadder') return { masteryLadder: workspaceMasteryFrom(value) };
    if (kind === 'recipe') {
        const pools = { ...(workspace?.recipePools || {}) };
        const found = findRecipe(pools, id);
        const next = value ? { ...value, id } : null;
        if (found && next && (next.skill || found.skill) === found.skill) {
            pools[found.skill] = pools[found.skill].map((r, i) => (i === found.index ? next : r));
            return { recipePools: pools };
        }
        if (found) pools[found.skill] = pools[found.skill].filter((_, i) => i !== found.index);
        if (next) pools[next.skill] = [...(pools[next.skill] || []), next];
        return { recipePools: pools };
    }
    const key = collectionOf(kind);
    const collection = { ...(workspace?.[key] || {}) };
    if (value) collection[id] = { ...value, id };
    else delete collection[id];
    return { [key]: collection };
}

/** The value an entry asks for: the pack's value (with its id), or null for a delete. */
export function proposedValue(entry) {
    if (entry.op === 'delete') return null;
    if (entry.kind === 'starterCamp') return normaliseStarterCamp(entry.value);
    if (entry.kind === 'world') return workspaceWorldFrom(entry.value);
    if (entry.kind === 'masteryLadder') return workspaceMasteryFrom(entry.value);
    return { ...entry.value, id: entry.id };
}

/**
 * Whether one entry can be applied to the workspace as it is now. A conflict is never applied
 * silently: the review page shows the reason and the owner decides.
 * @returns {{ conflict: false } | { conflict: true, reason: string }}
 */
export function entryConflict(workspace, entry) {
    const current = currentValue(workspace, entry.kind, entry.id);
    if (entry.op === 'create') {
        return current ? { conflict: true, reason: 'Something with this id already exists in the workspace.' } : { conflict: false };
    }
    if (!current) return { conflict: true, reason: 'This is no longer in the workspace.' };
    if (fingerprint(current) !== entry.fingerprint) {
        return { conflict: true, reason: 'It has changed since the pack was made.' };
    }
    return { conflict: false };
}

/** The top-level fields whose values differ between two records, for the review page's before / after. */
export function changedFields(before, after) {
    const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
    return [...keys].filter((k) => canonicalJson(before?.[k]) !== canonicalJson(after?.[k])).sort();
}

/** Build the workspace a pack was made against from the game's `data/` files (as `/api/load-game-data` and the store's load do), the plan laid back on (`planFile.js`). */
export function workspaceFromDataFiles({ items = {}, tokens = {}, effects = {}, tokenRecipes = [], starterCamp = null, skillPerks = null, hallStars = null, world = null, events = null, masteryLadder = null, plan = null }) {
    const recipePools = {};
    for (const recipe of tokenRecipes || []) (recipePools[recipe.skill || 'general'] ||= []).push(recipe);
    return mergePlanFile({ items, tokens, effects, recipePools, starterCamp: normaliseStarterCamp(starterCamp), skillPerks, ...workspaceSkyFrom({ hallSky: hallStars }), world: workspaceWorldFrom(world), events: workspaceEventsFrom(events), masteryLadder: workspaceMasteryFrom(masteryLadder) }, plan);
}
