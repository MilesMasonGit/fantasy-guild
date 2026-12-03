import { buildLedger, parseKey, itemKey, tokenKey, recipeKey, starKey, HOW } from '../../../src/systems/progression/ledger/engine.js';
import { runChecks, SEVERITY } from './ledger/checks.js';
import { isPlanned } from '../../../src/systems/progression/ledger/plan.js';
import { buildPace } from './ledger/pace.js';
import { settingsOf } from './ledger/settings.js';
import { calibrationFindings } from './calibrationStatus.js';
import { workspaceOriginFindings, baseWorldTables } from './ledgerWorld.js';
import { plannedTables } from './ledger/world.js';
import { economyFindings } from './ledger/economy.js';
import { SKILLS, expandBearer, auditLifecycleBlocks, findUnknownRefs, toolFindings, fightReachFindings, drinkScrollFindings, chestFindings, specialsFindings } from '../utils/constants';

/**
 * The ledger's engines over the CMS workspace (`src/systems/progression/ledger/engine.js`): every entry's
 * reach and any item's tree. Planned stubs are in the workspace, so they come back marked Planned.
 *
 * Effort runs at the records' own cycle times, which every Recalculate writes from the simulator;
 * hand it a `recalculateEconomy` result as `sim` to use that run's times for anything edited since.
 * ⚠️ A workspace that never loaded a Starter Camp (`starterCamp: null`) has nothing placed at the
 * start, so almost everything reads "never" until Backups → Restore from Game brings the camp in.
 */

/** The work whose cycle the simulator times: a Token's own work, water, a recipe. */
const TIMED = new Set([HOW.WORK, HOW.CATCH, HOW.CRAFT]);

/**
 * The workspace as the ledger's engines take it. The world tables are the World plan's: the
 * workspace's own when usable, else the placeholder, with the plan's wedges and rings laid on.
 */
export const contentOf = (state) => ({
    items: state.items,
    tokens: state.tokens,
    recipePools: state.recipePools,
    effects: state.effects,
    starterCamp: state.starterCamp,
    skillPerks: state.skillPerks,
    hallSky: { constellations: state.hallConstellations || {}, stars: state.hallStars || {} },
    worldTables: plannedTables(baseWorldTables(state), state.tokens || {}).tables,
    // The events that land a fishing spot are a way in to it.
    events: state.events ?? null,
});

export function workspaceLedger(state = {}, { sim = null } = {}) {
    const cycleTimes = sim?.sim?.cycleTimes ?? sim?.cycleTimes ?? null;
    const cycleTimeOf = cycleTimes
        ? (rule) => (TIMED.has(rule.how) && rule.via ? cycleTimes.get(parseKey(rule.via).id) ?? null : null)
        : null;
    const settings = settingsOf(state.planSettings);
    return buildLedger(contentOf(state), { cycleTimeOf, steadyPerDay: settings.steadyFindsPerDay, tierLevels: settings.tierLevels });
}

const ENTITY_KEY = { Token: tokenKey, Item: itemKey, Recipe: recipeKey };

/** Where a specials finding on a library effect or a Guild Hall star is filed: no ledger entry is either. */
const SPECIALS_KEY = { ...ENTITY_KEY, Effect: (id) => `effect:${id}`, 'Hall star': starKey };

/**
 * The game's own content rules (the same ones the Economy Audit and the game's boot audit run: a
 * lifecycle block the game refuses, a skill or job it does not have, a tool no hero can hold, a map
 * naming a missing Token, a building's combat rule that reaches no fight) as ledger findings on the
 * entry they name. Planned stubs are left out: they are unfinished on purpose.
 */
export function gameRuleFindings(state = {}) {
    const library = state.effects || {};
    const items = {};
    const tokens = {};
    for (const [id, def] of Object.entries(state.items || {})) if (def && !isPlanned(def)) items[id] = def;
    for (const [id, def] of Object.entries(state.tokens || {})) if (def && !isPlanned(def)) tokens[id] = expandBearer(def, library);
    const recipes = [];
    for (const [skill, pool] of Object.entries(state.recipePools || {})) {
        for (const recipe of Array.isArray(pool) ? pool : []) {
            if (recipe && !isPlanned(recipe)) recipes.push(recipe.skill ? recipe : { ...recipe, skill });
        }
    }
    const out = [];
    const push = (f, severity) => {
        const keyOf = ENTITY_KEY[f.entityType];
        if (!keyOf || !f.entityId) return;
        const text = String(f.message || '');
        out.push({ check: 'game-rule', key: keyOf(f.entityId), severity, message: text.charAt(0).toUpperCase() + text.slice(1) });
    };
    // ⚠️ The lifecycle checker's warnings are notes on allowed choices (a spawner with no upkeep), so they are Info here.
    for (const f of auditLifecycleBlocks({ tokens, items, recipes, skills: SKILLS })) push(f, f.severity === 'warning' ? SEVERITY.INFO : SEVERITY.BLOCK);
    for (const f of findUnknownRefs({ tokens, items, recipes })) push(f, SEVERITY.BLOCK);
    for (const f of toolFindings({ items, tokens, recipes })) push(f, SEVERITY.WARN);
    // A building's combat rule that reaches no fight blocks a pack; a side an item carries, ignored there, warns.
    for (const f of fightReachFindings({ tokens, items, effects: library })) push(f, f.severity === 'warning' ? SEVERITY.WARN : SEVERITY.BLOCK);
    // A drink and a scroll giving the same effect, or a drink giving XP: blocks a pack that adds one (the shipped XP drinks are already there, so they block nothing).
    for (const f of drinkScrollFindings({ items, effects: library })) push(f, SEVERITY.BLOCK);
    // A Treasure Chest with no table, naming no skill or an item that does not exist, or a second chest for a skill.
    for (const f of chestFindings({ items, isSkill: (id) => SKILLS.some((s) => s.id === id) })) push(f, SEVERITY.BLOCK);
    // A rule giving a special the game does not read yet, or a loot link that cannot work, blocks a pack; a doubtful link is a note.
    const sky = { constellations: state.hallConstellations || {}, stars: state.hallStars || {} };
    for (const f of specialsFindings({ tokens, items, effects: library, recipes, sky })) {
        const text = String(f.message || '');
        out.push({
            check: 'game-rule', key: SPECIALS_KEY[f.entityType](f.entityId), name: f.entityName,
            severity: f.severity === 'warning' ? SEVERITY.INFO : SEVERITY.BLOCK, message: text.charAt(0).toUpperCase() + text.slice(1)
        });
    }
    return out;
}

/**
 * The simulator's refusals from the last Recalculate (`useSimulationStore.simRows`) as ledger
 * findings: what it could not price. A row naming nothing the workspace has is filed under no entry
 * and dropped.
 */
export function pricingFindings(simRows = [], state = {}) {
    const out = [];
    for (const row of simRows || []) {
        if (!row || (row.severity !== 'critical' && row.severity !== 'warning')) continue;
        const id = row.itemId || row.entityId;
        const key = state.items?.[id] ? itemKey(id) : state.tokens?.[id] ? tokenKey(id) : null;
        if (!key) continue;
        out.push({ check: 'pricing', key, severity: row.severity === 'critical' ? SEVERITY.WARN : SEVERITY.INFO, message: `${row.message}${row.code ? ` [${row.code}]` : ''}` });
    }
    return out;
}

/**
 * The pace alone over the workspace, its Guild Hall stars included: what the Guild Hall page reads
 * for each rank's payback and proposed price.
 */
export function workspacePace(state = {}) {
    return buildPace(contentOf(state), workspaceLedger(state), state.planSettings);
}

/**
 * The ledger, its pace (the rate calculator at each profile, `pace.js`) and every check over the
 * workspace, the pacing group, the economy group, the calibration's state and the world map's
 * seed-free check (wild origins no wedge places) included: `{ ledger, pace, findings }`.
 * @param {{ simRows?: object[], pace?: boolean }} options  the last Recalculate's rows, for the pricing
 *   findings; `pace: false` leaves the pace out (it is most of the time)
 */
export function workspaceReport(state = {}, { simRows = [], pace: withPace = true } = {}) {
    const content = contentOf(state);
    const ledger = workspaceLedger(state);
    const pace = withPace ? buildPace(content, ledger, state.planSettings) : null;
    const extra = [
        ...gameRuleFindings(state), ...pricingFindings(simRows, state),
        ...(pace ? pace.findings() : []), ...calibrationFindings(),
        ...workspaceOriginFindings(state, ledger), ...economyFindings(ledger, content, { book: pace?.book }),
    ];
    const findings = runChecks(ledger, content, { extra });
    return { ledger, pace, findings };
}
