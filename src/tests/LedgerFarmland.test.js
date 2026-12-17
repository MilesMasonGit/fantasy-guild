import { describe, it, expect } from 'vitest';

import {
    farmlandContent, FARMLAND, FIELD, BUSH, PATCH, ORCHARD, TREE, CAMP, SHED, PLANT_FIELD, PLANT_BUSH, PLANT_PATCH, PLANT_ORCHARD, PLANT_GROVE, BUILD_SHED,
    WHEAT, WHEAT_SEED, BERRY_SEED, APPLE_SEED, ACORN, PLANK, BERRY
} from './fixtures/farmland.js';
import { buildLedger, HOW, hubsOf } from '../systems/progression/ledger/engine.js';
import { buildRateBook, LIFECYCLE, LIMIT } from '../../cms/src/engine/ledger/rates.js';
import { buildPace, PROFILE } from '../../cms/src/engine/ledger/pace.js';
import { paceContent, paceWorkspace } from './fixtures/paceWorld.js';
import { ledgerReadout, readoutText } from '../../cms/src/engine/ledgerReadout.js';
import { adaptCorpus } from '../../cms/src/engine/sim/fieldAdapter.js';

/**
 * The ledger prices Farmland's three kinds (`Planting.js`): a planting takes no hero time, its seeds
 * go in and it grows its growing time. A Field (a Token that turns back into Farmland after its last
 * harvest) gives one planting's harvests a planting, then needs seeds and growing again: never an
 * endless source. A Bush or an Orchard is planted once, then worked as it is in the wild.
 */

const HOUR = 3_600_000;
const near = (a, b, digits = 6) => expect(a).toBeCloseTo(b, digits);

/** The fixture's Farmland records as the rate book takes them, the Shop's coins left off the Farmland. */
function content(edit = (c) => c) {
    const c = farmlandContent();
    delete c.tokens[FARMLAND].shop.coins;
    return edit({ items: c.items, tokens: c.tokens, recipePools: c.recipePools, effects: {} });
}

describe('a Field planted on Farmland, by hand', () => {
    const book = buildRateBook(content());
    const FIELD_WORK = { token: FIELD, recipe: PLANT_FIELD };

    it('one planting: 3 harvests of 1 s, then 30 s growing, held back by the growing', () => {
        const r = book.rateOf(FIELD_WORK, {});
        expect(r.ok).toBe(true);
        expect(r.target).toEqual({ token: FIELD, recipe: PLANT_FIELD });
        expect(r.cycleMs).toBe(1000);
        expect(r.lifecycle).toMatchObject({ kind: LIFECYCLE.PLANTED, cycles: 3, restMs: 30_000, members: 1, planting: PLANT_FIELD });
        // Hand: a planting is 3 x 1 s of harvesting and 30 s of growing, 33 s, giving 3 harvests.
        // Harvests an hour: 3 600 000 x 3 / 33 000 = 327.27...; the hero alone could do 3 600.
        const perHour = HOUR * 3 / (3 * 1000 + 30_000);
        near(perHour, 327.2727272727, 6);
        near(r.supplyCyclesPerHour, perHour);
        near(r.heroCyclesPerHour, 3600);
        near(r.cyclesPerHour, perHour);
        expect(r.limitedBy).toBe(LIMIT.GROWING);
        // One wheat a harvest; 2 seeds a planting, so 2 / 3 a harvest; 1 XP a harvest, and none for planting.
        near(r.items[WHEAT], perHour);
        near(r.inputs[WHEAT_SEED], perHour * 2 / 3);
        near(r.xp.farming, perHour);
        expect(r.assumptions.map(a => a.what)).toContain('replanting');
    });

    it('Grow Time reaching the Farmland shortens the growing; a Farming one reaches only a Farming planting', () => {
        // The Well: -50 % on the Farmland, 15 s growing: 3 600 000 x 3 / 18 000 = 600.
        const well = book.rateOf(FIELD_WORK, { supports: ['fl_well'] });
        expect(well.lifecycle.restMs).toBe(15_000);
        near(well.cyclesPerHour, 600);
        expect(well.factors.find(f => f.id === 'support:fl_well').axes).toContain('GROW_TIME');
        // The Greenhouse: -25 % narrowed to Farming, 22.5 s: 10 800 000 / 25 500.
        near(book.rateOf(FIELD_WORK, { supports: ['fl_greenhouse'] }).cyclesPerHour, HOUR * 3 / 25_500);
        // The same Field planted by Forestry: the Greenhouse does not reach it.
        const forestry = buildRateBook(content((c) => {
            c.recipePools.forestry.push({ ...c.recipePools.farming[0], id: 'fl_plant_field_forestry', skill: 'forestry' });
            return c;
        }));
        near(forestry.rateOf({ token: FIELD, recipe: 'fl_plant_field_forestry' }, { supports: ['fl_greenhouse'] }).cyclesPerHour, HOUR * 3 / 33_000);
    });

    it('Abundance in reach gives a planting more harvests and spreads its seeds over them', () => {
        // The Composter: +2 charges, 5 harvests: 3 600 000 x 5 / (5 000 + 30 000) = 514.29; seeds 2 / 5 a harvest.
        const r = book.rateOf(FIELD_WORK, { supports: ['fl_composter'] });
        expect(r.lifecycle.cycles).toBe(5);
        near(r.cyclesPerHour, HOUR * 5 / 35_000);
        near(r.inputs[WHEAT_SEED], HOUR * 5 / 35_000 * 2 / 5);
    });

    it('a camp hands one hero several Fields in turn, until the hero harvesting holds it back', () => {
        const three = book.rateOf(FIELD_WORK, { camp: { id: CAMP, members: 3 } });
        near(three.cyclesPerHour, 3 * HOUR * 3 / 33_000);
        expect(three.limitedBy).toBe(LIMIT.GROWING);
        // Twelve Fields offer 3 927 harvests an hour, more than one hero's 3 600.
        const twelve = book.rateOf(FIELD_WORK, { camp: { id: CAMP, members: 12 } });
        near(twelve.cyclesPerHour, 3600);
        expect(twelve.limitedBy).toBe(LIMIT.HERO);
    });

    it('a Herb Patch with no Respawns block of its own turns back the same way', () => {
        const r = book.rateOf({ token: PATCH, recipe: PLANT_PATCH }, {});
        expect(r.lifecycle).toMatchObject({ kind: LIFECYCLE.PLANTED, cycles: 2, restMs: 10_000 });
        near(r.cyclesPerHour, HOUR * 2 / 12_000);
        near(r.items[BERRY], HOUR * 2 / 12_000);
    });

    it('worked where it is found, the same Field is its own Respawns block: no planting in it', () => {
        const wild = book.rateOf({ token: FIELD }, {});
        expect(wild.lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 3, restMs: 30_000 });
        expect(wild.inputs[WHEAT_SEED]).toBeUndefined();
        expect(wild.limitedBy).toBe(LIMIT.SUPPLY);
    });
});

describe('a Bush and an Orchard: planted once, then worked as found', () => {
    const book = buildRateBook(content());

    it('their planting is not a work of its own, and their work is the wild one', () => {
        expect(book.rateOf({ token: BUSH, recipe: PLANT_BUSH }, {})).toMatchObject({ ok: false, reason: 'planted once, then worked as it is found: rate the Token alone' });
        const bush = book.rateOf({ token: BUSH }, {});
        expect(bush.lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 2, restMs: 20_000 });
        near(bush.cyclesPerHour, HOUR * 2 / 22_000);
        // The Orchard's trees are its spawner's family, as a wild Orchard's.
        const tree = book.rateOf({ token: TREE }, { supports: [ORCHARD] });
        expect(tree.lifecycle).toMatchObject({ kind: LIFECYCLE.REFILL, cycles: 2, restMs: 15_000 });
    });

    it('the work list has the Field and the Herb Patch planted, and no planting as a build on the Farmland', () => {
        const targets = book.workTargets();
        expect(targets).toContainEqual({ token: FIELD, recipe: PLANT_FIELD });
        expect(targets).toContainEqual({ token: PATCH, recipe: PLANT_PATCH });
        expect(targets.filter(t => t.recipe === PLANT_BUSH || t.recipe === PLANT_ORCHARD || t.recipe === PLANT_GROVE)).toEqual([]);
        expect(targets.filter(t => t.token === FARMLAND)).toEqual([{ token: FARMLAND, recipe: BUILD_SHED }]);
        expect(book.rateOf({ token: FARMLAND, recipe: PLANT_FIELD }, {})).toMatchObject({ ok: false, reason: 'a planting: rate the Token it grows' });
        expect(book.plantedOn(PLANT_FIELD)).toEqual([FARMLAND]);
        expect(book.plantedOn(BUILD_SHED)).toEqual([]);
    });
});

describe('the reach: a planting is planted on its Farmland, with no hero and no tool', () => {
    const c = content();
    const recipes = Object.values(c.recipePools).flat();
    const ledger = buildLedger({ items: c.items, tokens: c.tokens, recipes, effects: {}, starterCamp: { tokens: [], bank: {} } });
    const rule = (id) => ledger.world.rules.find(r => r.id === id);

    it('a plant rule per Farmland, gated by the recipe\'s own level, the Field\'s marked as replanted', () => {
        expect(rule(`plant:${PLANT_FIELD}:${FARMLAND}`)).toMatchObject({
            how: HOW.PLANT, via: `token:${FARMLAND}`, needs: [`token:${FARMLAND}`, `item:${WHEAT_SEED}`], tool: null,
            gates: [{ skill: 'farming', level: 2 }], gives: [{ key: `recipe:${PLANT_FIELD}`, chance: 1 }], replants: true
        });
        expect(rule(`plant:${PLANT_BUSH}:${FARMLAND}`)).toMatchObject({ replants: false, needs: [`token:${FARMLAND}`, `item:${BERRY_SEED}`] });
        expect(rule(`plant:${PLANT_ORCHARD}:${FARMLAND}`).gates).toEqual([{ skill: 'farming', level: 3 }]);
        expect(rule(`plant:${PLANT_GROVE}:${FARMLAND}`)).toMatchObject({ gates: [{ skill: 'forestry', level: 1 }], needs: [`token:${FARMLAND}`, `item:${ACORN}`] });
        expect(rule(`craft:${PLANT_FIELD}`).gives).toEqual([expect.objectContaining({ key: `token:${FIELD}` })]);
        // No planting is a build; Construction's own recipe still is.
        expect(ledger.world.rules.filter(r => r.how === HOW.BUILD).map(r => r.id)).toEqual([`build:${BUILD_SHED}:${FARMLAND}`]);
        // A planting spends its seeds: they count towards a hub, under the recipe.
        expect(hubsOf(ledger.world).find(h => h.id === WHEAT_SEED).consumers).toEqual([`recipe:${PLANT_PATCH}`, `recipe:${PLANT_FIELD}`]);
        expect(hubsOf(ledger.world).find(h => h.id === APPLE_SEED).consumers).toEqual([`recipe:${PLANT_ORCHARD}`]);
    });
});

/**
 * The pace world with Farmland: a Seed Shed in the Starter Camp gives the seeds and planks; the
 * Farmland is bought at the Shop for 2 planks; a Farming hero plants.
 */
function farmlandWorld({ wildField = false } = {}) {
    const base = paceContent();
    const fl = content();
    const out = (itemId) => ({ itemId, chance: 100, minQty: 1, maxQty: 1 });
    Object.assign(base.items, ...Object.values(fl.items).map(i => ({ [i.id]: { ...i, plan: { tier: 0 } } })));
    Object.assign(base.tokens, fl.tokens);
    base.tokens.fl_seed_shed = {
        id: 'fl_seed_shed', name: 'Seed Shed', uses: null,
        config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 2000, xp: 1, inputs: [], outputs: [WHEAT_SEED, BERRY_SEED, APPLE_SEED, ACORN, PLANK].map(out) }
    };
    base.starterCamp.tokens.push({ typeId: 'fl_seed_shed', x: 9, y: 0 });
    if (wildField) base.starterCamp.tokens.push({ typeId: FIELD, x: 10, y: 0 });
    base.recipes.push(...Object.values(fl.recipePools).flat());
    return base;
}

describe('the pace: a Field is worked planted, and never as an endless wild source it is not', () => {
    it('the planted Field makes wheat at its planted rate; the wild Field has no way in', () => {
        const world = farmlandWorld();
        const ledger = buildLedger(world);
        const pace = buildPace(world, ledger);
        const planted = pace.workOf({ token: FIELD, recipe: PLANT_FIELD });
        const wild = pace.workOf({ token: FIELD });
        expect(Number.isInteger(planted.tier)).toBe(true);
        expect(Number.isInteger(ledger.reach.get(`token:${FIELD}`).tier)).toBe(true);
        expect(ledger.reach.get(`token:${FIELD}`).rule.id).toBe(`craft:${PLANT_FIELD}`);
        // Found nowhere: its wild work never opens, though planting reaches the Token.
        expect(wild.tier).toBeNull();
        const supply = pace.supplyOf(WHEAT, PROFILE.BARE);
        expect(supply.work.target).toEqual({ token: FIELD, recipe: PLANT_FIELD });
        near(supply.perHour, HOUR * 3 / 33_000, 3);
        expect(pace.workName(planted)).toBe(`FL Wheat Field planted (${PLANT_FIELD})`);
    });

    it('found in the wild as well, the wild work stands at the wild way in, the Starter Camp', () => {
        const world = farmlandWorld({ wildField: true });
        const pace = buildPace(world, buildLedger(world));
        expect(pace.workOf({ token: FIELD }).tier).toBe(0);
    });

    it('the boosts a profile may stand by a planted Field: those reaching its Farmland, its own, and a farm camp', () => {
        const world = farmlandWorld();
        const pace = buildPace(world, buildLedger(world));
        const ctx = pace.profiles.contextOf({ token: FIELD, recipe: PLANT_FIELD });
        expect(ctx.supports).toEqual(expect.arrayContaining(['fl_well', 'fl_greenhouse', 'fl_composter']));
        expect(ctx.camps).toEqual([CAMP]);
        expect(ctx.required).toEqual([]);
    });

    it('the planting\'s first Field waits for its seeds, then its growing; no hero time builds it', () => {
        const world = farmlandWorld();
        const ledger = buildLedger(world);
        const pace = buildPace(world, ledger);
        const field = pace.arrivalOf(`token:${FIELD}`, PROFILE.TYPICAL);
        const land = pace.arrivalOf(`token:${FARMLAND}`, PROFILE.TYPICAL);
        expect(Number.isFinite(field.hours)).toBe(true);
        // At least the Farmland, then 30 s of growing after the seeds.
        expect(field.hours).toBeGreaterThanOrEqual(land.hours + 30_000 / HOUR - 1e-9);
    });
});

describe('the read-out shows a planted Field\'s real limit', () => {
    it('its harvests and the hero\'s minutes on them against the growing, and the note and line only then', () => {
        const world = farmlandWorld();
        const recipePools = {};
        for (const r of world.recipes) (recipePools[r.skill] ||= []).push(r);
        const state = { items: world.items, tokens: world.tokens, effects: world.effects, recipePools, starterCamp: world.starterCamp, skillPerks: null };
        const out = ledgerReadout(state, { layouts: false });
        const field = out.rows.find(r => r.key === `token:${FIELD}`);
        // Hand: 3 harvests of 1 s are 0.05 min against 0.5 min growing; 327.27 harvests an hour are 109.09 plantings.
        expect(field.planted).toEqual({
            planting: PLANT_FIELD, harvests: 3, members: 1, harvestMinutes: 0.05, growMinutes: 0.5, limit: 'growing', plantingsPerHour: 109.091
        });
        expect(field.makes).toEqual([{ id: WHEAT, name: 'FL Wheat', count: 1 }]);
        expect(out.rows.find(r => r.key === `recipe:${PLANT_FIELD}`).planted).toEqual(field.planted);
        expect(out.rows.find(r => r.key === `token:${BUSH}`)?.planted).toBeUndefined();
        expect(out.notes.some(n => n.startsWith('planted (per row'))).toBe(true);
        const text = readoutText(out);
        expect(text).toContain('FL Wheat Field: 3 harvests in 0.05 min against 0.5 min growing, held back by the growing, 109.091 plantings an hour');

        const plain = ledgerReadout(paceWorkspace(), { layouts: false });
        expect(plain.notes.some(n => n.startsWith('planted (per row'))).toBe(false);
        expect(readoutText(plain).some(l => l.startsWith('Planted Fields'))).toBe(false);
    });
});

describe('the simulator prices a Field\'s seeds into its harvests, and nothing else', () => {
    it('a Field grown by a planting pays its seeds over its charges; a Bush and a wild-only Token pay none', () => {
        const c = content();
        const entities = adaptCorpus({ tokens: c.tokens, recipes: Object.values(c.recipePools).flat(), items: c.items });
        const of = (id) => entities.find(e => e.id === id);
        expect(of(FIELD).inputs).toEqual([expect.objectContaining({ itemId: WHEAT_SEED, quantity: 2 / 3 })]);
        expect(of(PATCH).inputs).toEqual([expect.objectContaining({ itemId: WHEAT_SEED, quantity: 1 / 2 })]);
        expect(of(BUSH).inputs).toEqual([]);
        expect(of(TREE).inputs).toEqual([]);
        // Without a planting the Field is as it was.
        const bare = adaptCorpus({ tokens: c.tokens, recipes: [], items: c.items });
        expect(bare.find(e => e.id === FIELD).inputs).toEqual([]);
        expect(bare.find(e => e.id === SHED)).toBeTruthy();
    });
});
