import shippedTokens from '../../../data/tokens.json';
import shippedItems from '../../../data/items.json';
import authoredEffects from '../../../data/effects.json';
import shippedPerks from '../../../data/skillPerks.json';
import { KEYWORD, KEYWORDS, makeStatement } from '../../systems/effects/statements.js';
import { renderStatement, upkeepLine, rulesLinesOf } from '../../systems/effects/statementText.js';
import { TRIGGER_EVENTS } from '../../config/registries/triggerRegistry.js';
import { MODIFIER_PALETTE } from '../../config/registries/modifierPalette.js';
import { REACHES } from '../../config/registries/reachRegistry.js';
import { ROLES } from '../../config/registries/roleRegistry.js';
import { FILTER_KINDS } from '../../config/registries/filterRegistry.js';
import { MAGNITUDE_STATS } from '../../config/registries/magnitudeRegistry.js';
import { PLACEMENTS } from '../../config/registries/placementRegistry.js';
import { RESTRICTION_KINDS } from '../../config/registries/restrictionPalette.js';
import { getAllTokenTypes } from '../../config/registries/tokenRegistry.js';
import { registerStatusFixtures, VENOM, BURN } from './statusEffects.js';
import { registerEffects } from '../../config/registries/effectRegistry.js';
import { expandBearer } from '../../systems/effects/effectLibrary.js';
import { toolNamer } from '../../systems/effects/toolNames.js';
import { admitStatements } from '../../systems/effects/effectMigration.js';

/**
 * The shipped library as the game loads it (`effectRegistry`): a retired effect type read as the one
 * it became, a rule of a type cut from the game dropped.
 */
const shippedEffects = Object.fromEntries(Object.entries(authoredEffects).map(([id, entry]) => [id, admitStatements(entry)]));

/**
 * ⭐ **Every rules sentence the game can print, as a list of cases** (Rules Line
 * P1).
 *
 * Shared by two tests that ask two different questions of the same corpus:
 *
 * * `RenderGolden` — is the TEXT byte-identical to the renderer before P1?
 * * `RenderSegments` — does every clickable word point at a slot the editor
 *   actually has?
 *
 * One list, so the two can never be protecting different sentences.
 *
 * Only 17 authored statements ship, and seventeen sentences cannot protect a
 * twenty-function renderer. So the corpus walks the **registries themselves** —
 * every palette axis at every bucket and sign, every moment with and without its
 * parameter, every reach against every target mode, every filter plain and
 * negated, every role, magnitude, placement, restriction and status — plus
 * everything shipped and every fixture. A new axis or moment joins the day it is
 * added.
 *
 * ⚠️ **Case keys are load-bearing.** The committed golden is keyed by them, so
 * renaming one is indistinguishable from a sentence disappearing.
 *
 * @returns {Array<{key: string, render: () => string, statement?: object, names?: object}>}
 *   `statement` is present for every case that renders ONE statement, which is
 *   what the segment test walks. Whole-Token and upkeep cases carry only `render`.
 */

/** Names from the shipped content, so sentences read the way the game reads. */
export const shippedNames = {
    token: (id) => shippedTokens[id]?.name || getAllTokenTypes?.()?.[id]?.name || id,
    item: (id) => shippedItems[id]?.name || id,
    effect: (id) => shippedEffects[id]?.name || id
};

/** The player's names: the shipped ones plus tool requirements in words ("an Iron Pickaxe or better"), never a tier. */
export const playerNames = {
    ...shippedNames,
    tool: toolNamer(Object.fromEntries(
        Object.entries(shippedTokens).map(([id, def]) => [id, expandBearer(def, shippedEffects)])
    ))
};

/** Something stable to name a Token, an item and an effect by in synthetic cases. */
const FIX = { token: 'fixture_producer', item: 'fixture_oak_wood', item2: 'item_raw_shrimp', effect: 'fixture_effect_thorns' };

export function buildCorpus() {
    const cases = [];
    /** A case with no single statement behind it — a whole Token, an upkeep line. */
    const add = (key, render) => cases.push({ key, render });
    /** A case rendering exactly one statement. */
    const addS = (key, statement, names) =>
        cases.push({ key, statement, names, render: () => renderStatement(statement, names) });
    const S = (kw, extra = {}) => ({ ...makeStatement(kw), ...extra });

    // A library effect the Applies/Removes cases can name, and the two statuses.
    registerEffects({
        [FIX.effect]: { id: FIX.effect, name: 'Thorns', statements: [{ ...makeStatement(KEYWORD.DEALS), id: 'stm_golden_thorns', payload: { amount: 1 } }] }
    });
    registerStatusFixtures();
    const statusNames = { effect: (id) => ({ [VENOM]: 'Venom', [BURN]: 'Burn', [FIX.effect]: 'Thorns' })[id] || id };

    // ---- 1. Everything that ships ----------------------------------------
    for (const [id, entry] of Object.entries(shippedEffects)) {
        (entry.statements || []).forEach((st, i) => {
            addS(`shipped:effect:${id}:${i}`, st, shippedNames);
            addS(`shipped:effect:${id}:${i}:bare-names`, st);
            add(`shipped:effect:${id}:${i}:upkeep`, () => upkeepLine(st, shippedNames));
        });
    }
    for (const id of Object.keys(shippedTokens).sort()) {
        add(`shipped:token:${id}:rules`, () => JSON.stringify(rulesLinesOf(shippedTokens[id], shippedNames)));
    }
    for (const id of Object.keys(shippedItems).sort()) {
        add(`shipped:item:${id}:rules`, () => JSON.stringify(rulesLinesOf(shippedItems[id], shippedNames)));
    }

    // ---- 2. Every fixture Token -----------------------------------------
    const fixtures = getAllTokenTypes();
    for (const id of Object.keys(fixtures).filter(k => k.startsWith('fixture_')).sort()) {
        add(`fixture:token:${id}:rules`, () => JSON.stringify(rulesLinesOf(fixtures[id], shippedNames)));
    }

    // ---- 3. Every palette axis, every bucket, every sign ------------------
    for (const entry of MODIFIER_PALETTE) {
        for (const bucket of ['flat', 'percentage', 'multiplier', undefined]) {
            for (const value of [5, -5, 0.25, -0.25, 0, 1.5]) {
                const payload = { type: entry.type, bucket, value };
                addS(`axis:${entry.type}:${bucket}:${value}`, S(KEYWORD.PROVIDES, { payload }));
            }
        }
        addS(`axis:${entry.type}:flat-one`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 1 } }));
        addS(`axis:${entry.type}:flat-minus-one`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: -1 } }));
        addS(`axis:${entry.type}:category`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 2, category: 'mining' } }));
        addS(`axis:${entry.type}:category-unknown`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 2, category: 'not_a_skill' } }));
        addS(`axis:${entry.type}:item`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 25, itemId: FIX.item2, quantity: 3 } }), shippedNames);
    }
    // A combat style narrowing (Damage, Swing Time, Accuracy), one case a style.
    for (const entry of MODIFIER_PALETTE.filter(e => e.categories === 'combatStyle')) {
        for (const style of ['melee', 'ranged', 'magic', 'stealth']) {
            addS(`axis:${entry.type}:style:${style}`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'percentage', value: 0.1, category: style } }));
        }
    }
    // A dose kind narrowing (Long-lasting Brews, Strong Drink), one case a kind, as a percentage and a flat.
    for (const entry of MODIFIER_PALETTE.filter(e => e.categories === 'doseKind')) {
        for (const kind of ['drink', 'potion', 'elixir']) {
            addS(`axis:${entry.type}:dose:${kind}`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'percentage', value: 0.1, category: kind } }));
            addS(`axis:${entry.type}:dose:${kind}:flat-one`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 1, category: kind } }));
        }
    }
    // A building's combat rule on each side, as the palette's first bucket, up and down; and a few
    // reaches, a style, a status and a type. Regen and the eat point from a building, here and on the mat.
    for (const entry of MODIFIER_PALETTE.filter(e => e.heroOnly)) {
        const bucket = entry.buckets?.[0] || 'flat';
        for (const side of ['hero', 'enemy']) {
            for (const value of [5, -5, 0]) {
                addS(`side:${entry.type}:${side}:${value}`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket, value: bucket === 'percentage' ? value / 100 : value, side } }));
            }
        }
    }
    addS('side:DAMAGE:hero:melee', S(KEYWORD.PROVIDES, { payload: { type: 'DAMAGE', bucket: 'percentage', value: 0.05, category: 'melee', side: 'hero' } }));
    addS('side:DAMAGE:hero:flat', S(KEYWORD.PROVIDES, { payload: { type: 'DAMAGE', bucket: 'flat', value: 2, side: 'hero' } }));
    addS('side:DAMAGE:hero:not-a-side', S(KEYWORD.PROVIDES, { payload: { type: 'DAMAGE', bucket: 'percentage', value: 0.05, side: 'both' } }));
    addS('side:TYPE_RESIST:enemy:fire', S(KEYWORD.PROVIDES, { payload: { type: 'TYPE_RESIST', bucket: 'flat', value: -25, category: 'fire', side: 'enemy' } }));
    addS('side:TYPE_DAMAGE:hero:fire', S(KEYWORD.PROVIDES, { payload: { type: 'TYPE_DAMAGE', bucket: 'flat', value: 10, category: 'fire', side: 'hero' } }));
    addS(`side:STATUS_IMMUNITY:enemy:${VENOM}`, S(KEYWORD.PROVIDES, { payload: { type: 'STATUS_IMMUNITY', bucket: 'flat', value: 1, category: VENOM, side: 'enemy' } }), statusNames);
    addS(`side:STATUS_MAX_STACKS:hero:${VENOM}`, S(KEYWORD.PROVIDES, { payload: { type: 'STATUS_MAX_STACKS', bucket: 'flat', value: -1, category: VENOM, side: 'hero' } }), statusNames);
    for (const reach of ['self', 'board', 'self_and_nearby']) {
        addS(`side:DAMAGE:hero:reach:${reach}`, S(KEYWORD.PROVIDES, { payload: { type: 'DAMAGE', bucket: 'percentage', value: 0.05, side: 'hero' }, reach }));
        addS(`lent:HP_REGEN:reach:${reach}`, S(KEYWORD.PROVIDES, { payload: { type: 'HP_REGEN', bucket: 'percentage', value: 0.1 }, reach }));
        addS(`lent:EAT_THRESHOLD:reach:${reach}`, S(KEYWORD.PROVIDES, { payload: { type: 'EAT_THRESHOLD', bucket: 'flat', value: 5 }, reach }));
    }
    addS('axis:unknown-type', S(KEYWORD.PROVIDES, { payload: { type: 'NOT_AN_AXIS', value: 3 } }));
    addS('axis:no-payload', S(KEYWORD.PROVIDES, { payload: undefined }));
    // A status is a library effect with a status block, named by its effect id.
    for (const status of [VENOM, BURN, 'not_a_status']) {
        addS(`axis:STATUS_IMMUNITY:${status}`, S(KEYWORD.PROVIDES, { payload: { type: 'STATUS_IMMUNITY', bucket: 'flat', value: 1, category: status } }), statusNames);
        for (const value of [-1, -3, 2]) {
            addS(`axis:STATUS_MAX_STACKS:${status}:${value}`, S(KEYWORD.PROVIDES, { payload: { type: 'STATUS_MAX_STACKS', bucket: 'flat', value, category: status } }), statusNames);
        }
    }

    // ---- 4. Every reach against every target mode, for every filtered keyword
    const modes = [
        undefined, { mode: 'all' }, { mode: 'tag', value: 'Coast' }, { mode: 'tag', value: '' },
        { mode: 'id', value: FIX.token }, { mode: 'id', value: '' },
        { mode: 'tokenType', value: 'resource' }, { mode: 'tokenType', value: '' },
        { mode: 'wharrgarbl', value: 'x' }
    ];
    const reachIds = [undefined, ...REACHES.map(r => r.id)];
    const filtered = {
        provides: () => S(KEYWORD.PROVIDES, { payload: { type: 'YIELD', bucket: 'percentage', value: 0.25 } }),
        providesReads: () => S(KEYWORD.PROVIDES, { payload: { type: 'WORK_TIME', bucket: 'percentage', value: -0.2 } }),
        grants: () => S(KEYWORD.GRANTS, { payload: { itemId: FIX.item, quantity: 2, chance: 40 } }),
        appliesEffect: () => S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, chance: 50 } }),
        converts: () => S(KEYWORD.CONVERTS, { payload: { consumes: [{ itemId: FIX.item, quantity: 2 }], produces: [{ itemId: FIX.item2, quantity: 1 }] } }),
        cannot: () => S(KEYWORD.CANNOT, { payload: { kind: RESTRICTION_KINDS[0]?.id, max: 2 } })
    };
    for (const [name, make] of Object.entries(filtered)) {
        for (const reach of reachIds) {
            for (const to of modes) {
                addS(`target:${name}:${reach}:${JSON.stringify(to)}`, { ...make(), reach, to }, shippedNames);
            }
        }
        for (const kind of FILTER_KINDS) {
            for (const not of [false, true]) {
                const value = kind.id === 'charges_below' ? 3 : kind.id === 'tagged' ? 'Wet' : FIX.effect;
                addS(`filter:${name}:${kind.id}:${not}`, { ...make(), to: { mode: 'tag', value: 'Coast', filters: [{ kind: kind.id, value, not }] } }, shippedNames);
            }
        }
        addS(`filter:${name}:stacked`, { ...make(), reach: 'board', to: { mode: 'all', filters: [{ kind: 'tagged', value: 'Wet' }, { kind: 'worked', not: true }] } }, shippedNames);
    }

    // ---- 5. Every moment, with and without its parameter and a cooldown ----
    for (const t of TRIGGER_EVENTS) {
        for (const scope of t.scopes) {
            for (const extra of [{}, { cooldownMs: 5000 }, { watchItemId: FIX.item, threshold: 7 }, { watchItemId: '', threshold: 0 }]) {
                const when = { event: t.id, scope, ...extra };
                addS(`moment:${t.id}:${scope}:${JSON.stringify(extra)}`, S(KEYWORD.DEALS, { payload: { amount: 1 }, when }), shippedNames);
                addS(`moment:${t.id}:${scope}:${JSON.stringify(extra)}:grants`, S(KEYWORD.GRANTS, { payload: { itemId: FIX.item, quantity: 1 }, when }), shippedNames);
            }
        }
    }
    addS('moment:unknown-event', S(KEYWORD.DEALS, { payload: { amount: 1 }, when: { event: 'NOT_A_MOMENT', scope: 'self' } }));
    addS('moment:cooldown-odd', S(KEYWORD.DEALS, { payload: { amount: 1 }, when: { event: 'SELF_CYCLE_COMPLETE', scope: 'self', cooldownMs: 12345 } }));

    // ---- 6. Roles, magnitudes, and the action verbs ------------------------
    for (const role of [undefined, 'nonsense', ...ROLES.map(r => r.id)]) {
        const target = role === undefined ? undefined : { role };
        addS(`role:deals:${role}`, S(KEYWORD.DEALS, { payload: { amount: 3 }, target }));
        addS(`role:deals-pierce:${role}`, S(KEYWORD.DEALS, { payload: { amount: 3, ignoresArmor: true }, target }));
        addS(`role:heals:${role}`, S(KEYWORD.HEALS, { payload: { amount: 4 }, target }));
        addS(`role:restores:${role}`, S(KEYWORD.RESTORES, { payload: { amount: 1 }, target }));
        addS(`role:restores-many:${role}`, S(KEYWORD.RESTORES, { payload: { amount: 3 }, target }));
        addS(`role:removes:${role}`, S(KEYWORD.REMOVES, { payload: { effectId: FIX.effect }, target }), { effect: () => 'Thorns' });
        addS(`role:removes-all:${role}`, S(KEYWORD.REMOVES, { payload: {}, target }));
        // V10a: `Applies` with an optional role target, on a moment that supplies the enemy.
        const fight = { event: 'COMBAT_ENGAGED', scope: 'nearby' };
        addS(`role:applies:${role}`, S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect }, target, when: fight }), { effect: () => 'Thorns' });
        addS(`role:applies-status:${role}`, S(KEYWORD.APPLIES, { payload: { statusId: 'poison', stacks: 2 }, target, when: fight }));
    }
    for (const amount of [0, -2, 2.5, 'x', undefined]) {
        addS(`deals:amount:${amount}`, S(KEYWORD.DEALS, { payload: { amount } }));
        addS(`heals:amount:${amount}`, S(KEYWORD.HEALS, { payload: { amount } }));
    }
    for (const stat of [...MAGNITUDE_STATS.map(s => s.id), 'not_a_stat', undefined]) {
        addS(`magnitude:stat:${stat}:deals`, S(KEYWORD.DEALS, { payload: { amount: 10, magnitude: 'stat', stat } }));
        addS(`magnitude:stat:${stat}:heals`, S(KEYWORD.HEALS, { payload: { amount: 10, magnitude: 'stat', stat } }));
    }
    for (const counted of [undefined, { mode: 'all' }, { mode: 'all', reach: 'board' }, { mode: 'all', reach: 'self' },
        { mode: 'tag', value: 'Coast' }, { mode: 'tag', value: '' }, { mode: 'id', value: FIX.token }, { mode: 'id', value: '' },
        { mode: 'tag', value: 'Coast', filters: [{ kind: 'worked', not: true }] }]) {
        addS(`magnitude:count:${JSON.stringify(counted)}`, S(KEYWORD.DEALS, { payload: { amount: 2, magnitude: 'count' }, counted }), shippedNames);
    }
    addS('magnitude:flat-explicit', S(KEYWORD.DEALS, { payload: { amount: 7, magnitude: 'flat' } }));

    for (const placement of [undefined, 'nonsense', ...PLACEMENTS.map(p => p.id)]) {
        addS(`spawns:${placement}`, S(KEYWORD.SPAWNS, { payload: { typeId: FIX.token, placement } }), shippedNames);
    }
    addS('spawns:blank', S(KEYWORD.SPAWNS, { payload: {} }));
    // An ambush: the chance is said first, when it is not "always".
    for (const chance of [5, 0.5, 50, 100]) {
        addS(`spawns:chance:${chance}`, S(KEYWORD.SPAWNS, { payload: { typeId: FIX.token, placement: 'nearest_free', chance } }), shippedNames);
    }
    addS('spawns:chance:no-moment', S(KEYWORD.SPAWNS, { payload: { typeId: FIX.token, placement: 'nearest_free', chance: 5 }, when: null }), shippedNames);
    addS('transforms', S(KEYWORD.TRANSFORMS, { payload: { typeId: FIX.token } }), shippedNames);
    addS('transforms:blank', S(KEYWORD.TRANSFORMS, { payload: {} }));

    // ---- 7. Applies, in every shape it has ---------------------------------
    // A retired status id (the old status engine's) and an unknown one: both read as an effect to pick.
    for (const statusId of ['poison', 'not_a_status']) {
        for (const stacks of [1, 3]) {
            // V10b: the retired `target: 'enemy' | 'hero'` flag has no sentence of
            // its own any more (the enemy is the role, covered in section 6), so
            // its cases are gone. The `undefined` stays in the key so every
            // surviving case keeps the name its golden line was captured under.
            for (const chance of [100, 25]) {
                const st = S(KEYWORD.APPLIES, { payload: { statusId, stacks, chance } });
                addS(`applies:status:${statusId}:${stacks}:undefined:${chance}`, st);
                addS(`applies:status:${statusId}:${stacks}:undefined:${chance}:triggered`,
                    { ...st, when: { event: 'CYCLE_COMPLETE', scope: 'nearby' } });
            }
        }
    }
    // A time kept on a rule from before timed effects were retired is read by nothing, and not said.
    for (const durationMs of [0, 1500, 30000, undefined]) {
        for (const chance of [100, 40, undefined]) {
            addS(`applies:effect:${durationMs}:${chance}`, S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, scale: 2, durationMs, chance } }), { effect: () => 'Thorns' });
        }
    }
    addS('applies:effect:no-names', S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect } }));
    // "For the swing" outranks "for the fight"; a time left from before timed effects were retired says nothing.
    for (const [life, extra] of [['swing', { forSwing: true }], ['swing+fight', { forSwing: true, forFight: true }],
        ['fight+duration', { forFight: true, durationMs: 3000 }], ['status', {}]]) {
        const effectId = life === 'status' ? VENOM : FIX.effect;
        addS(`applies:lifetime:${life}`, S(KEYWORD.APPLIES, { payload: { effectId, chance: 100, ...extra },
            when: { event: 'FIGHT_SWING', scope: 'self' }, target: { role: 'opponent' } }), statusNames);
    }
    // "For the cycle" on the carried work moment, for any skill or one (brief 230 S6b); "for the fight"
    // outranks it.
    for (const skill of [undefined, 'forestry', 'not_a_skill']) {
        addS(`applies:lifetime:cycle:${skill}`, S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, chance: 100, forCycle: true },
            when: { event: 'WORK_START', scope: 'self', ...(skill ? { skill } : {}) }, target: { role: 'actor' } }), statusNames);
    }
    addS('applies:lifetime:fight+cycle', S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, chance: 100, forFight: true, forCycle: true },
        when: { event: 'COMBAT_ENGAGED', scope: 'nearby' }, target: { role: 'actor' } }), statusNames);
    addS('applies:lifetime:cycle:neighbour-start', S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, chance: 25, forCycle: true },
        when: { event: 'CYCLE_START', scope: 'nearby' } }), statusNames);
    addS('applies:role:actor', S(KEYWORD.APPLIES, { payload: { effectId: BURN, chance: 30 },
        when: { event: 'FIGHT_HIT', scope: 'self' }, target: { role: 'actor' } }), statusNames);

    // ---- 7b. The fight moments, with their counts and shares ----------------
    for (const event of ['FIGHT_SWING', 'FIGHT_HIT']) {
        for (const every of [undefined, 1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 0, -3, 'x']) {
            addS(`fight:${event}:every:${every}`, S(KEYWORD.APPLIES, { payload: { effectId: BURN, chance: 100 },
                when: { event, scope: 'self', every }, target: { role: 'actor' } }), statusNames);
        }
        addS(`fight:${event}:cooldown-not-said`, S(KEYWORD.DEALS, { payload: { amount: 2 },
            when: { event, scope: 'self', every: 4, cooldownMs: 5000 }, target: { role: 'actor' } }));
    }
    for (const belowPct of [undefined, 50, 30, 1, 99, 0, 150, 'x', 33.4]) {
        addS(`fight:FIGHT_HP_BELOW:${belowPct}`, S(KEYWORD.HEALS, { payload: { amount: 10 },
            when: { event: 'FIGHT_HP_BELOW', scope: 'self', belowPct }, target: { role: 'self' } }));
    }
    // When Struck has no count, so a stray one (or a cooldown) is not said.
    addS('fight:FIGHT_STRUCK:count-not-said', S(KEYWORD.DEALS, { payload: { amount: 1 },
        when: { event: 'FIGHT_STRUCK', scope: 'self', every: 3, cooldownMs: 5000 }, target: { role: 'actor' } }));
    // A Deals chance says itself last; left out or at 100 it always fires and says nothing.
    for (const chance of [10, 50, 100, undefined]) {
        addS(`deals:chance:${chance}`, S(KEYWORD.DEALS, { payload: { amount: 1, chance }, target: { role: 'actor' } }));
        addS(`fight:FIGHT_STRUCK:deals-chance:${chance}`, S(KEYWORD.DEALS, { payload: { amount: 1, chance },
            when: { event: 'FIGHT_STRUCK', scope: 'self' }, target: { role: 'actor' } }));
    }
    addS('deals:chance:stat', S(KEYWORD.DEALS, { payload: { magnitude: 'stat', amount: 10, stat: 'actor_max_hp', chance: 25 },
        target: { role: 'actor' } }));
    addS('fight:boss:heavy', S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, forSwing: true, chance: 100 },
        when: { event: 'FIGHT_SWING', scope: 'self', every: 4 }, target: { role: 'opponent' } }), statusNames);
    addS('fight:boss:enrage', S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, forFight: true, chance: 100 },
        when: { event: 'FIGHT_HP_BELOW', scope: 'self', belowPct: 30 }, target: { role: 'opponent' } }), statusNames);

    // ---- 7c. A status effect's own line ------------------------------------
    for (const status of [{ stacks: 3, ticks: 0 }, { stacks: 1, ticks: 3 }, { stacks: 1, ticks: 1 }, { stacks: 9 }, {}, null]) {
        add(`status-line:${JSON.stringify(status)}`, () => JSON.stringify(rulesLinesOf({ status, statements: [] })));
    }

    // ---- 8. The station-shaped keywords, filled and blank ------------------
    addS('station', S(KEYWORD.STATION, { payload: { skill: 'cooking' } }));
    addS('station:unknown-skill', S(KEYWORD.STATION, { payload: { skill: 'not_a_skill' } }));
    addS('station:blank', S(KEYWORD.STATION, { payload: {} }));
    // Promotes (Promotes rule P1): a job with a parent, an unknown one, a blank.
    addS('promotes', S(KEYWORD.PROMOTES, { payload: { jobId: 'knight' } }));
    addS('promotes:base', S(KEYWORD.PROMOTES, { payload: { jobId: 'rogue' } }));
    addS('promotes:unknown-job', S(KEYWORD.PROMOTES, { payload: { jobId: 'not_a_job' } }));
    addS('promotes:blank', S(KEYWORD.PROMOTES, { payload: {} }));
    addS('acts-as', S(KEYWORD.ACTS_AS, { payload: { tag: 'net', tier: 2 } }));
    addS('acts-as:no-tier', S(KEYWORD.ACTS_AS, { payload: { tag: 'net' } }));
    addS('acts-as:blank', S(KEYWORD.ACTS_AS, { payload: {} }));
    addS('requires:tokens', S(KEYWORD.REQUIRES, { payload: { tokenIds: [FIX.token, 'fixture_seafood_producer'] } }), shippedNames);
    addS('requires:tag', S(KEYWORD.REQUIRES, { payload: { tag: 'net', minTier: 3 } }));
    addS('requires:tag-no-tier', S(KEYWORD.REQUIRES, { payload: { tag: 'net' } }));
    addS('requires:blank', S(KEYWORD.REQUIRES, { payload: {} }));
    // The same tool sentences as the player reads them.
    addS('acts-as:player', S(KEYWORD.ACTS_AS, { payload: { tag: 'pickaxe', tier: 2 } }), playerNames);
    addS('acts-as:player:vowel', S(KEYWORD.ACTS_AS, { payload: { tag: 'anvil' } }), playerNames);
    addS('acts-as:player:blank', S(KEYWORD.ACTS_AS, { payload: {} }), playerNames);
    for (const minTier of [1, 2, 3, 4, 5, 9]) {
        addS(`requires:tag:player:${minTier}`, S(KEYWORD.REQUIRES, { payload: { tag: 'pickaxe', minTier } }), playerNames);
    }
    addS('requires:tag:player:unknown-tool', S(KEYWORD.REQUIRES, { payload: { tag: 'fishing_net', minTier: 2 } }), playerNames);
    addS('requires:blank:player', S(KEYWORD.REQUIRES, { payload: {} }), playerNames);
    addS('converts:blank', S(KEYWORD.CONVERTS, { payload: {} }));
    addS('converts:multi', S(KEYWORD.CONVERTS, { payload: {
        consumes: [{ itemId: FIX.item, quantity: 2 }, { itemId: FIX.item2 }],
        produces: [{ itemId: FIX.item2, quantity: 0 }]
    } }), shippedNames);
    for (const kind of [...RESTRICTION_KINDS.map(k => k.id), 'not_a_kind']) {
        for (const max of [0, 1, 4]) {
            addS(`cannot:${kind}:${max}`, S(KEYWORD.CANNOT, { payload: { kind, max }, to: { mode: 'tag', value: 'Coast' } }));
        }
    }
    for (const kw of KEYWORDS.map(k => k.id)) {
        addS(`keyword:${kw}:made-blank`, makeStatement(kw));
    }
    addS('keyword:unknown', { keyword: 'not_a_keyword', payload: {} });
    addS('keyword:missing', {});

    // ---- 9. Upkeep, as its own line ---------------------------------------
    for (const upkeep of [undefined, { items: [] }, { items: [{ itemId: FIX.item, quantity: 1 }], cadenceMs: 30000 },
        { items: [{ itemId: FIX.item }, { itemId: FIX.item2, quantity: 3 }], cadenceMs: 12345 },
        { items: [{ itemId: FIX.item, quantity: 2 }] }]) {
        add(`upkeep:${JSON.stringify(upkeep)}`, () => upkeepLine(S(KEYWORD.PROVIDES, { upkeep }), shippedNames));
    }

    // ---- 10. A whole Token with statements and upkeep --------
    add('rules:composite', () => JSON.stringify(rulesLinesOf({
        statements: [
            { ...S(KEYWORD.PROVIDES, { payload: { type: 'YIELD', bucket: 'percentage', value: 0.1 } }), upkeep: { items: [{ itemId: FIX.item, quantity: 1 }], cadenceMs: 30000 } },
            S(KEYWORD.DEALS, { payload: { amount: 2 }, when: { event: 'CYCLE_COMPLETE', scope: 'nearby', cooldownMs: 4000 } })
        ]
    }, shippedNames)));

    // ---- 11. A rule a hero carries: an item's, a perk's ---------------------
    const carried = { ...shippedNames, carried: true };
    for (const [id, item] of Object.entries(shippedItems).sort()) {
        for (const { effectId } of item.effects || []) {
            (shippedEffects[effectId]?.statements || []).forEach((st, i) => {
                addS(`carried:item:${id}:${effectId}:${i}`, st, carried);
            });
        }
    }
    for (const [skill, record] of Object.entries(shippedPerks).sort()) {
        for (const { level, effectId } of record.perks || []) {
            (shippedEffects[effectId]?.statements || []).forEach((st, i) => {
                addS(`carried:perk:${skill}:${level}:${effectId}:${i}`, st, carried);
            });
        }
    }
    for (const entry of MODIFIER_PALETTE) {
        for (const value of [5, -5, 0.25, -0.25, 0]) {
            addS(`carried:axis:${entry.type}:${value}`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'percentage', value } }), carried);
        }
        addS(`carried:axis:${entry.type}:mining`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 2, category: 'mining' } }), carried);
        if (entry.categories === 'combatStyle') {
            addS(`carried:axis:${entry.type}:melee`, S(KEYWORD.PROVIDES, { payload: { type: entry.type, bucket: 'flat', value: 2, category: 'melee' } }), carried);
        }
    }
    for (const t of TRIGGER_EVENTS) {
        const when = { event: t.id, scope: t.scopes[0] };
        addS(`carried:moment:${t.id}:applies`, S(KEYWORD.APPLIES, { payload: { effectId: FIX.effect, chance: 100 }, when }), carried);
        addS(`carried:moment:${t.id}:grants`, S(KEYWORD.GRANTS, { payload: { itemId: FIX.item, quantity: 1 }, when }), carried);
        addS(`carried:moment:${t.id}:deals`, S(KEYWORD.DEALS, { payload: { amount: 1 }, when, target: { role: 'opponent' } }), carried);
    }
    addS('carried:grants:standing', S(KEYWORD.GRANTS, { payload: { itemId: FIX.item, quantity: 1, chance: 5 } }), carried);

    return cases;
}
