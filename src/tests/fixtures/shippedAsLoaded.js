import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'node:url';
import { STANDARD_REACH_U } from '../../config/registries/reachRegistry.js';
import { workspaceWorldFrom } from '../../../cms/src/engine/worldTables.js';
import { RETIRED_RECIPE_FIELDS, RETIRED_ITEM_FIELDS, stripRetiredTokenFields } from '../../../cms/src/engine/sim/writeBack.js';
import { composeTokenDescription } from '../../../cms/src/engine/descriptionDictionary.js';
import { expandBearer, migrateStatementsIn } from '../../../cms/src/utils/constants.js';

/**
 * A `data/` file's text as the CMS holds it once loaded and synced, so a sync differs from
 * `data/` by exactly these and nothing else: a camp's description naming the reach its block
 * once carried, as the next Recalculate rewrites it (every camp works the one standard reach);
 * a recipe's, an item's and a Token's retired fields (`stationChargeCost`; `stackable`, `maxStack`,
 * `restoreType`, `regen`; `acceptedTokens`, a fishing spot's and a catch pool's `water`), which
 * every Recalculate deletes;
 * and the world tables with the biome table the CMS seeds a record without one with (today's values),
 * its kits' retired Stone and its retired `arrival` block dropped; every statement in today's shape
 * (`migrateStatementsIn`: a retired effect type read as the one it was folded into, Can't Run Out as
 * Refresh), as every load path of the CMS brings it; and every Token's description as Recalculate
 * derives it from its rules, so a change to the rules' wording reads as the next Sync's and nothing
 * else.
 *
 * Byte-identical to the file whenever there is nothing to change, which is the case once
 * the owner's next Sync has written them into `data/`.
 */

/** A camp's description with its old authored reach, as the next Recalculate rewrites it to the standard reach. */
const CAMP_CLAUSE = /^(A camp: heroes sent here work the .+ Tokens within )(\d+)( u, one hero each\.)$/;
function describeStandardReach(tokens) {
    let changed = false;
    const out = {};
    for (const [id, def] of Object.entries(tokens || {})) {
        const m = def?.camp && typeof def.description === 'string' ? CAMP_CLAUSE.exec(def.description) : null;
        const text = m && Number(m[2]) !== STANDARD_REACH_U ? `${m[1]}${STANDARD_REACH_U}${m[3]}` : null;
        out[id] = text ? { ...def, description: text } : def;
        if (text) changed = true;
    }
    return changed ? out : tokens;
}

const DATA = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../data');
const readData = (file) => JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));

/** Each Token's description as `recalculateWorkspace` composes it; the same object when none changes. */
function describedByRules(tokens) {
    if (!tokens || typeof tokens !== 'object') return tokens;
    const library = migrateStatementsIn(readData('effects.json'));
    const items = readData('items.json');
    const recipePools = {};
    for (const recipe of readData('tokenRecipes.json')) (recipePools[recipe.skill || 'general'] ||= []).push(recipe);
    const expanded = Object.fromEntries(Object.entries(tokens).map(([id, def]) => [id, expandBearer(def, library)]));
    let changed = false;
    const out = {};
    for (const [id, def] of Object.entries(tokens)) {
        // A record with no description is no Sync's output (a fixture's own), so it is left alone.
        if (typeof def?.description !== 'string') { out[id] = def; continue; }
        const description = composeTokenDescription(expanded[id], items, recipePools, expanded);
        out[id] = description === def.description ? def : { ...def, description };
        if (out[id] !== def) changed = true;
    }
    return changed ? out : tokens;
}

const carriesAny = (fields) => (r) => !!r && typeof r === 'object' && fields.some(f => f in r);
const withoutFields = (fields) => (r) => Object.fromEntries(Object.entries(r).filter(([k]) => !fields.includes(k)));

/** Recipes without the fields every Recalculate deletes; the same list when none carries one. */
function withoutRetiredRecipeFields(recipes) {
    const carries = carriesAny(RETIRED_RECIPE_FIELDS);
    if (!Array.isArray(recipes) || !recipes.some(carries)) return recipes;
    return recipes.map(r => (carries(r) ? withoutFields(RETIRED_RECIPE_FIELDS)(r) : r));
}

/** Records keyed by id without `fields`, which every Recalculate deletes; the same object when none carries one. */
function withoutRetired(fields) {
    const carries = carriesAny(fields);
    return (records) => {
        if (!records || typeof records !== 'object' || !Object.values(records).some(carries)) return records;
        return Object.fromEntries(Object.entries(records).map(([id, r]) => [id, carries(r) ? withoutFields(fields)(r) : r]));
    };
}

/** Tokens without their retired fields as the write-back strips them; the same object when none carries one. */
function withoutRetiredTokenFields(tokens) {
    if (!tokens || typeof tokens !== 'object') return tokens;
    let changed = false;
    const out = {};
    for (const [id, def] of Object.entries(tokens)) {
        out[id] = stripRetiredTokenFields(def);
        if (out[id] !== def) changed = true;
    }
    return changed ? out : tokens;
}

const MIGRATIONS = {
    'items.json': (items) => migrateStatementsIn(withoutRetired(RETIRED_ITEM_FIELDS)(items)),
    'tokens.json': (tokens) => describedByRules(describeStandardReach(withoutRetiredTokenFields(migrateStatementsIn(tokens)))),
    'tokenRecipes.json': withoutRetiredRecipeFields,
    'effects.json': migrateStatementsIn,
    'world.json': workspaceWorldFrom
};

export function asLoaded(file, text) {
    const migrate = MIGRATIONS[file];
    if (!migrate) return text;
    const parsed = JSON.parse(text);
    const migrated = migrate(parsed);
    // The file's own last line kept: `data/` ends without a newline.
    return migrated === parsed ? text : `${JSON.stringify(migrated, null, 2)}${text.endsWith('\n') ? '\n' : ''}`;
}
