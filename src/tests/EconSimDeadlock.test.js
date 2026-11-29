// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';

import { runSim } from '../../cms/src/engine/sim/simRunner.js';
import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { workspaceDials } from '../../cms/src/engine/sim/dials.js';
import { applyItemResults, migrateLegacyIntent } from '../../cms/src/engine/sim/writeBack.js';
import { recalculateWorkspace } from '../../cms/src/engine/recalculate';
import { itemUseSourceId } from '../config/registries/itemUse.js';
import shippedItems from '../../data/items.json';
import shippedTokens from '../../data/tokens.json';
import shippedRecipes from '../../data/tokenRecipes.json';

/**
 * ⭐ Recalculate never elects, keeps or offers an anchor that deadlocks the price walk. The walk
 * prices a source once its ingredients are priced and once every item it also yields, but does not
 * price itself, has been priced by that item's own source. So a source X's candidate C may not
 * anchor X when C waits, through its ingredients and the items they wait on, any number of steps,
 * on a source that also yields X: that source waits on C for X, and neither is ever priced.
 *
 * The fixture is the shape the shipped Apple Seed has: a level-6 Tree gives Fruit, a Seed three
 * times in ten and a Nest three times in a hundred; a level-1 Oak gives Wood and the odd Nest too;
 * using a Nest gives the Seed three times in ten and 1 to 2 Grain Seeds every time. The Nest is
 * first had at level 1 (the Oak), so its Use ranks at level 1 and out-ranks the Tree for the Seed.
 *
 * ⚠️ No real workspace: every run is on fixture records or a copy of `data/`, never the CMS's.
 */

const DIALS = workspaceDials();
const NEST = 'item_nest';
const SEED = 'item_seed';
const USE = itemUseSourceId(NEST);

const out = (itemId, over = {}) => ({ itemId, chance: 100, minQty: 1, maxQty: 1, ...over });
const token = (id, { level = 1, outputs, inputs = [], purpose = 'gph' } = {}) => ({
    id, name: id, rarity: 'common', tokenType: 'resource', uses: 10, tags: [], requiresHero: true,
    config: { skill: 'forestry', skillRequired: level, cycleTimeMs: 8000, xp: 1, inputs, outputs },
    sim: { tempo: 'fast', purpose }
});
const recipe = (id, { level = 1, inputs = [], outputs, purpose = 'gph' } = {}) => ({
    id, name: id, skill: 'crafting', levelRequirement: level, durationMs: 8000, inputs, outputs, sim: { tempo: 'fast', purpose }
});
const item = (id, extra = {}) => ({ id, name: id, description: '', type: 'material', sprite: '', stackable: true, restoreAmount: 0, equipSlot: '', autoSyncId: false, tags: [], ...extra });

const NEST_USE = { drops: [{ itemId: SEED, chance: 30, minQty: 1, maxQty: 1 }, { itemId: 'item_grain_seed', chance: 100, minQty: 1, maxQty: 2 }] };
const ITEM_IDS = [NEST, SEED, 'item_fruit', 'item_wood', 'item_grain_seed'];
const items = (stored = {}, extra = []) => {
    const all = Object.fromEntries([...ITEM_IDS, ...extra].map(id => [id, item(id, id === NEST ? { use: structuredClone(NEST_USE) } : {})]));
    for (const [id, valueSource] of Object.entries(stored)) all[id].valueSource = valueSource;
    return all;
};
const TREE = token('token_tree', { level: 6, outputs: [out('item_fruit', { minQty: 1, maxQty: 2 }), out(SEED, { chance: 30 }), out(NEST, { chance: 3 })] });
const OAK = token('token_oak', { level: 1, outputs: [out('item_wood', { minQty: 1, maxQty: 2 }), out(NEST, { chance: 3 })] });
const TOKENS = { token_tree: TREE, token_oak: OAK };

const solve = ({ stored = {}, tokens = TOKENS, recipes = {}, extra = [] } = {}) => runSim({ items: items(stored, extra), tokens, recipes }, DIALS);

const cardsOf = (sim) => sim.rows.filter(r => r.code === 'anchor-candidate-changed');
const cardFor = (sim, itemId) => cardsOf(sim).find(r => r.itemId === itemId) ?? null;
const deadlockRow = (sim, itemId) => sim.rows.find(r => r.code === 'anchor-would-deadlock' && r.itemId === itemId) ?? null;
const stuck = (sim) => sim.rows.filter(r => r.code === 'blocked-chain' || r.code === 'recipe-cycle');
const unpriced = (sim, ids) => ids.filter(id => !sim.values.has(id));

/** Accept a card as the CMS's Re-elect does: write the stored election (its item's and any it moves together) and run the whole line again. */
const accept = (stored, card) => ({
    ...stored,
    ...Object.fromEntries([card.itemId, ...(card.detail.together ?? [])].map(id => [id, card.detail.wouldElect])),
});

describe('⭐ the card: a source that would deadlock the walk is never offered', () => {
    const STORED = { [SEED]: 'token_tree', [NEST]: 'token_tree', item_fruit: 'token_tree', item_wood: 'token_oak', item_grain_seed: USE };

    it('the Nest\'s Use out-ranks the Tree for the Seed, but needs the Nest the Tree prices, and the Tree also yields the Seed: no card, a row says why', () => {
        const sim = solve({ stored: STORED });
        expect(unpriced(sim, ITEM_IDS)).toEqual([]);
        expect(cardFor(sim, SEED)).toBeNull();
        const row = deadlockRow(sim, SEED);
        expect(row).toMatchObject({ severity: 'info', entityId: USE, detail: { passedOver: USE, elected: 'token_tree', stored: false } });
        // The way round: the Use needs the Nest, priced by the Tree, and the Tree also yields the Seed.
        expect(row.detail.path).toEqual([{ from: USE, to: 'token_tree', itemId: NEST, kind: 'needs' }]);
        expect(row.detail.closes).toEqual({ at: 'token_tree', kind: 'yields', itemId: SEED });
        expect(row.message).toMatch(/needs item_nest/);
        expect(sim.elections.get(SEED)).toMatchObject({ sourceId: 'token_tree', sticky: true });
    });

    it('the guard: accepting that card anyway, as the CMS did, now falls straight back to the Tree, and every value is the one it had', () => {
        const kept = solve({ stored: STORED });
        const sim = solve({ stored: { ...STORED, [SEED]: USE } });
        expect(unpriced(sim, ITEM_IDS)).toEqual([]);
        expect(stuck(sim)).toEqual([]);
        expect(sim.elections.get(SEED)).toMatchObject({ sourceId: 'token_tree', sticky: false });
        expect(deadlockRow(sim, SEED)).toMatchObject({ severity: 'info', entityId: USE, detail: { passedOver: USE, elected: 'token_tree', stored: true } });
        expect(deadlockRow(sim, SEED).message).toMatch(/stored anchor/);
        for (const id of ITEM_IDS) expect(sim.values.get(id), id).toBe(kept.values.get(id));
    });

    it('the Oak out-ranks the Tree for the Nest and deadlocks nothing: its card is still offered, and accepting it prices everything', () => {
        const sim = solve({ stored: STORED });
        const card = cardFor(sim, NEST);
        expect(card?.detail).toMatchObject({ kept: 'token_tree', wouldElect: 'token_oak' });
        const after = solve({ stored: accept(STORED, card) });
        expect(after.elections.get(NEST)).toMatchObject({ sourceId: 'token_oak', sticky: true });
        expect(unpriced(after, ITEM_IDS)).toEqual([]);
        expect(stuck(after)).toEqual([]);
    });
});

describe('⭐ no over-blocking: a better source that deadlocks nothing is offered and accepted', () => {
    it('once the Nest is priced from the Oak, the Use no longer waits on anything that yields the Seed: its card is offered, and accepting it prices everything from the Use', () => {
        const stored = { [SEED]: 'token_tree', [NEST]: 'token_oak', item_fruit: 'token_tree', item_wood: 'token_oak', item_grain_seed: USE };
        const sim = solve({ stored });
        expect(deadlockRow(sim, SEED)).toBeNull();
        const card = cardFor(sim, SEED);
        expect(card?.detail).toMatchObject({ kept: 'token_tree', wouldElect: USE });
        const after = solve({ stored: accept(stored, card) });
        expect(after.elections.get(SEED)).toMatchObject({ sourceId: USE, sticky: true });
        expect(after.details.get(SEED)).toMatchObject({ sourceId: USE, use: true });
        expect(unpriced(after, ITEM_IDS)).toEqual([]);
        expect(stuck(after)).toEqual([]);
        expect(after.rows.filter(r => r.code === 'anchor-would-deadlock')).toEqual([]);
    });

    it('a level-5 recipe stored for the Grain Seed: the Use out-ranks it, waits only on the Tree, which never yields Grain Seed, and is offered', () => {
        const grain = recipe('recipe_grain_seed', { level: 5, inputs: [{ itemId: 'item_wood', quantity: 1 }], outputs: [out('item_grain_seed')] });
        const stored = { [SEED]: 'token_tree', [NEST]: 'token_tree', item_fruit: 'token_tree', item_wood: 'token_oak', item_grain_seed: 'recipe_grain_seed' };
        const sim = solve({ stored, recipes: { recipe_grain_seed: grain } });
        const card = cardFor(sim, 'item_grain_seed');
        expect(card?.detail).toMatchObject({ kept: 'recipe_grain_seed', wouldElect: USE });
        const after = solve({ stored: accept(stored, card), recipes: { recipe_grain_seed: grain } });
        expect(after.elections.get('item_grain_seed')).toMatchObject({ sourceId: USE, sticky: true });
        expect(unpriced(after, ITEM_IDS)).toEqual([]);
        expect(stuck(after)).toEqual([]);
    });

    it('with nothing deadlocked, the election, the values and the rows are what they were: no row names a deadlock', () => {
        const sim = solve();
        expect(sim.rows.filter(r => r.code === 'anchor-would-deadlock')).toEqual([]);
        // The Oak prices the Nest, so the Use takes the Seed from the start.
        expect(sim.elections.get(SEED).sourceId).toBe(USE);
        expect(unpriced(sim, ITEM_IDS)).toEqual([]);
    });
});

describe('⭐ down the chain: the wait may run through any number of steps', () => {
    // A level-1 Sift makes the Seed out of Chaff, and a level-1 Thresh makes Chaff out of a Nest; the Nest comes only from the Tree, which also yields the Seed.
    const thresh = recipe('recipe_thresh', { inputs: [{ itemId: NEST, quantity: 1 }], outputs: [out('item_chaff', { minQty: 2, maxQty: 2 })] });
    const sift = (anchor = false) => recipe('recipe_sift', { inputs: [{ itemId: 'item_chaff', quantity: 1 }], outputs: [out(SEED, anchor ? { anchor: true } : {})] });
    const run = (stored = {}, flag = false) => runSim({
        items: { ...items(stored, ['item_chaff']), [NEST]: item(NEST) },
        tokens: { token_tree: TREE },
        recipes: { recipe_thresh: thresh, recipe_sift: sift(flag) },
    }, DIALS);
    const ALL = [NEST, SEED, 'item_fruit', 'item_chaff'];

    it('a new item\'s first-ranked source that waits two steps round to the Tree is passed over for the Tree, and the row names each step', () => {
        const sim = run();
        expect(sim.elections.get(SEED)).toMatchObject({ sourceId: 'token_tree', sticky: false });
        expect(unpriced(sim, ALL)).toEqual([]);
        expect(stuck(sim)).toEqual([]);
        const row = deadlockRow(sim, SEED);
        expect(row.detail).toMatchObject({ passedOver: 'recipe_sift', elected: 'token_tree', stored: false });
        expect(row.detail.path).toEqual([
            { from: 'recipe_sift', to: 'recipe_thresh', itemId: 'item_chaff', kind: 'needs' },
            { from: 'recipe_thresh', to: 'token_tree', itemId: NEST, kind: 'needs' },
        ]);
        expect(row.detail.closes).toEqual({ at: 'token_tree', kind: 'yields', itemId: SEED });
    });

    it('a stored or flagged source that deadlocks is not kept either: the walk falls back to the Tree and says so', () => {
        for (const sim of [run({ [SEED]: 'recipe_sift' }), run({}, true)]) {
            expect(sim.elections.get(SEED).sourceId).toBe('token_tree');
            expect(unpriced(sim, ALL)).toEqual([]);
            expect(deadlockRow(sim, SEED)?.detail).toMatchObject({ passedOver: 'recipe_sift', elected: 'token_tree' });
        }
        expect(deadlockRow(run({ [SEED]: 'recipe_sift' }), SEED).detail.stored).toBe(true);
        expect(deadlockRow(run({}, true), SEED).message).toMatch(/flag/);
    });

    it('the guard: when the Tree gives no Seed nothing waits round to it, and the Sift keeps the Seed', () => {
        const lone = runSim({
            items: { ...items({}, ['item_chaff']), [NEST]: item(NEST) },
            tokens: { token_tree: token('token_tree', { level: 6, outputs: [out('item_fruit'), out(NEST, { chance: 3 })] }) },
            recipes: { recipe_thresh: thresh, recipe_sift: sift() },
        }, DIALS);
        // Without a Seed of its own the Tree waits on nothing: the Sift is the Seed's only source and nothing deadlocks.
        expect(unpriced(lone, ALL)).toEqual([]);
        expect(lone.elections.get(SEED).sourceId).toBe('recipe_sift');
    });
});

describe('⭐ two sources that yield the same items never split their anchors', () => {
    // Search a Nest (level 5) needs a Nest and yields the Nest's drops; the Nest's Use yields the same drops and ranks at level 1.
    const search = recipe('recipe_search_nest', { level: 5, inputs: [{ itemId: NEST, quantity: 1 }], outputs: NEST_USE.drops.map(d => ({ ...d })), purpose: 'iph' });
    const DROPS = [SEED, 'item_grain_seed'];
    const run = (stored) => solve({ stored: { [NEST]: 'token_oak', item_fruit: 'token_tree', item_wood: 'token_oak', ...stored }, recipes: { recipe_search_nest: search } });

    it('the drops stored on Search: each card moves both drops to the Use together, and accepting one prices everything from the Use', () => {
        const stored = { [SEED]: 'recipe_search_nest', item_grain_seed: 'recipe_search_nest' };
        const sim = run(stored);
        for (const id of DROPS) {
            const card = cardFor(sim, id);
            expect(card?.detail, id).toMatchObject({ kept: 'recipe_search_nest', wouldElect: USE, together: DROPS.filter(d => d !== id) });
            expect(card.message).toMatch(/together with/);
        }
        const after = run(accept(stored, cardFor(sim, SEED)));
        for (const id of DROPS) expect(after.elections.get(id), id).toMatchObject({ sourceId: USE, sticky: true });
        expect(unpriced(after, ITEM_IDS)).toEqual([]);
        expect(stuck(after)).toEqual([]);
        expect(cardsOf(after).filter(r => DROPS.includes(r.itemId))).toEqual([]);
    });

    it('the guard: one drop stored on the Use alone, as a single card left it, has the Use and Search each waiting on the other; the first stored election that waits round gives way to its best source that deadlocks nothing', () => {
        const sim = run({ [SEED]: USE, item_grain_seed: 'recipe_search_nest' });
        // Both stored elections wait round; Grain Seed comes first, and the Use is its best source that deadlocks nothing.
        expect(sim.elections.get('item_grain_seed')).toMatchObject({ sourceId: USE, sticky: false });
        expect(sim.elections.get(SEED)).toMatchObject({ sourceId: USE, sticky: true });
        expect(deadlockRow(sim, 'item_grain_seed')?.detail).toMatchObject({
            passedOver: 'recipe_search_nest', elected: USE, stored: true,
            path: [{ from: 'recipe_search_nest', to: USE, itemId: SEED, kind: 'yields' }],
        });
        expect(unpriced(sim, ITEM_IDS)).toEqual([]);
        expect(stuck(sim)).toEqual([]);
    });

    it('an election the rule chose gives way before a stored one: the stored Tree keeps the Nest, and the Wood a Bush would take goes to the Tree', () => {
        // A level-12 Tree and a level-3 Bush both give Wood and Nests; the Nest is stored on the Tree, the Wood never was.
        const tree = token('token_tree', { level: 12, outputs: [out('item_wood'), out(NEST, { chance: 5 })] });
        const bush = token('token_bush', { level: 3, outputs: [out('item_wood'), out(NEST, { chance: 5 })] });
        const sim = runSim({ items: { [NEST]: item(NEST, { valueSource: 'token_tree' }), item_wood: item('item_wood') }, tokens: { token_tree: tree, token_bush: bush } }, DIALS);
        expect(sim.elections.get(NEST)).toMatchObject({ sourceId: 'token_tree', sticky: true });
        expect(sim.elections.get('item_wood').sourceId).toBe('token_tree');
        expect(deadlockRow(sim, 'item_wood')?.detail).toMatchObject({ passedOver: 'token_bush', elected: 'token_tree', stored: false });
        expect(unpriced(sim, [NEST, 'item_wood'])).toEqual([]);
        // The Bush out-ranks the Tree for both, and takes both together.
        expect(cardFor(sim, NEST)?.detail).toMatchObject({ wouldElect: 'token_bush', together: ['item_wood'] });
    });
});

describe('⭐ the CMS\'s Re-elect moves a card\'s drops together', () => {
    const search = recipe('recipe_search_nest', { level: 5, inputs: [{ itemId: NEST, quantity: 1 }], outputs: NEST_USE.drops.map(d => ({ ...d })), purpose: 'iph' });
    const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    let storedBefore;
    beforeAll(() => {
        storedBefore = globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null;
        useEntityStore.persist.setOptions({ storage: noStorage });
    });
    afterEach(() => {
        useSimulationStore.getState().clearResults();
        expect(globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null).toBe(storedBefore);
    });

    it('accepting the Seed\'s card writes the Use as the source of both drops, prices them and leaves no card', () => {
        useEntityStore.setState({
            items: items({ [NEST]: 'token_oak', item_fruit: 'token_tree', item_wood: 'token_oak', [SEED]: 'recipe_search_nest', item_grain_seed: 'recipe_search_nest' }),
            tokens: TOKENS,
            recipePools: { crafting: [search] },
            effects: {},
            activeEntityId: null,
            activeEntityType: null,
        });
        useEntityStore.getState().recalculateEconomy({});
        const card = useSimulationStore.getState().simRows.find(r => r.code === 'anchor-candidate-changed' && r.itemId === SEED);
        expect(card.detail.together).toEqual(['item_grain_seed']);
        const churn = useEntityStore.getState().reElectAnchor(card.itemId, card.detail.wouldElect, {}, card.detail.together);
        const after = useEntityStore.getState().items;
        expect(after[SEED]).toMatchObject({ valueSource: USE });
        expect(after.item_grain_seed).toMatchObject({ valueSource: USE });
        for (const id of ITEM_IDS) expect(after[id].value, id).toBeGreaterThan(0);
        expect(churn).toBeTruthy();
        expect(useSimulationStore.getState().simRows.filter(r => r.code === 'anchor-candidate-changed' && [SEED, 'item_grain_seed'].includes(r.itemId))).toEqual([]);
    });
});

describe('⭐ an ingredient loop: never offered, but one the content has is left as it is', () => {
    // Bait from Fish (level 1) needs a Fish; the Pond gives Fish and needs Bait. Bait from Worm (level 5) needs a Worm the Dig gives.
    const tokens = {
        token_dig: token('token_dig', { outputs: [out('item_worm')] }),
        token_pond: token('token_pond', { inputs: [{ itemId: 'item_bait', quantity: 1 }], outputs: [out('item_fish')] }),
    };
    const recipes = {
        recipe_bait_from_fish: recipe('recipe_bait_from_fish', { inputs: [{ itemId: 'item_fish', quantity: 1 }], outputs: [out('item_bait', { minQty: 2, maxQty: 2 })] }),
        recipe_bait_from_worm: recipe('recipe_bait_from_worm', { level: 5, inputs: [{ itemId: 'item_worm', quantity: 1 }], outputs: [out('item_bait', { minQty: 2, maxQty: 2 })] }),
    };
    const IDS = ['item_bait', 'item_fish', 'item_worm'];
    const run = (stored = {}) => runSim({ items: Object.fromEntries(IDS.map(id => [id, item(id, stored[id] ? { valueSource: stored[id] } : {})])), tokens, recipes }, DIALS);

    it('Bait stored on Worm: Bait from Fish out-ranks it, but the Pond it waits on needs Bait, so it is not offered', () => {
        const sim = run({ item_bait: 'recipe_bait_from_worm', item_fish: 'token_pond', item_worm: 'token_dig' });
        expect(unpriced(sim, IDS)).toEqual([]);
        expect(cardFor(sim, 'item_bait')).toBeNull();
        const row = deadlockRow(sim, 'item_bait');
        expect(row.detail).toMatchObject({ passedOver: 'recipe_bait_from_fish', elected: 'recipe_bait_from_worm', closes: { at: 'token_pond', kind: 'needs' } });
    });

    it('a recipe that makes Bait out of Bait would wait on itself: not offered over the stored one', () => {
        const again = recipe('recipe_bait_from_bait', { inputs: [{ itemId: 'item_bait', quantity: 1 }], outputs: [out('item_bait', { minQty: 3, maxQty: 3 })] });
        const sim = runSim({
            items: Object.fromEntries(IDS.map(id => [id, item(id, { valueSource: { item_bait: 'recipe_bait_from_worm', item_fish: 'token_pond', item_worm: 'token_dig' }[id] })])),
            tokens,
            recipes: { recipe_bait_from_worm: recipes.recipe_bait_from_worm, recipe_bait_from_bait: again },
        }, DIALS);
        expect(cardFor(sim, 'item_bait')).toBeNull();
        const row = deadlockRow(sim, 'item_bait');
        expect(row.detail).toMatchObject({ passedOver: 'recipe_bait_from_bait', path: [], closes: { at: 'recipe_bait_from_bait', kind: 'needs' } });
        expect(row.message).toMatch(/wait on itself/);
        expect(unpriced(sim, IDS)).toEqual([]);
    });

    it('with no stored election, Bait from Fish is elected as before and the recipe-cycle refusal names the loop: nothing re-elects an ingredient loop', () => {
        const sim = run();
        expect(sim.elections.get('item_bait').sourceId).toBe('recipe_bait_from_fish');
        expect(sim.rows.some(r => r.code === 'recipe-cycle')).toBe(true);
        expect(unpriced(sim, IDS)).toEqual(['item_bait', 'item_fish']);
        expect(deadlockRow(sim, 'item_bait')).toBeNull();
    });
});

describe('⭐ Recalculate writes the fallback, and the next Recalculate keeps it', () => {
    const workspace = (stored) => ({ items: items(stored), tokens: TOKENS, recipePools: {}, effects: {} });

    it('a deadlocking stored anchor is written back as the source it fell back to; a second run changes nothing and drops nothing', () => {
        const first = recalculateWorkspace(workspace({ [SEED]: USE, [NEST]: 'token_tree' }), DIALS, { now: () => 1 }).report;
        expect(first.items[SEED]).toMatchObject({ valueSource: 'token_tree' });
        expect(first.items[SEED].value).toBeGreaterThan(0);
        expect(first.auditIssues.some(i => /\[anchor-would-deadlock\]/.test(i.details) && /stored anchor/.test(i.details))).toBe(true);
        const second = recalculateWorkspace({ ...workspace({}), items: first.items }, DIALS, { now: () => 1 }).report;
        expect(JSON.stringify(second.items)).toBe(JSON.stringify(first.items));
        expect(deadlockRow(second.sim, SEED)?.detail.stored).toBe(false);
        expect(cardFor(second.sim, SEED)).toBeNull();
    });

    it('two runs over identical input are byte-identical', () => {
        const a = solve({ stored: { [SEED]: USE, [NEST]: 'token_tree' } });
        const b = solve({ stored: { [SEED]: USE, [NEST]: 'token_tree' } });
        expect(JSON.stringify(a.rows)).toBe(JSON.stringify(b.rows));
        expect(JSON.stringify([...a.values])).toBe(JSON.stringify([...b.values]));
    });
});

describe('⭐ the shipped corpus', () => {
    const solveShipped = (stored = shippedItems) => {
        const recipePools = {};
        for (const r of shippedRecipes) (recipePools[r.skill] ||= []).push(r);
        const migrated = migrateLegacyIntent({ tokens: shippedTokens, recipePools });
        const recipes = Object.fromEntries(Object.values(migrated.recipePools).flat().map(r => [r.id, r]));
        const sim = runSim({ items: stored, tokens: migrated.tokens, recipes }, DIALS);
        return { sim, items: applyItemResults(stored, sim) };
    };
    const APPLE_SEED = 'item_apple_seed';
    const BIRD_NEST_USE = itemUseSourceId('item_bird_nest');
    // The shape the ticket found: the Apple Tree prices the Bird Nest and the Apple Seed, and the Nest's Use also drops the Seed.
    const shaped = shippedItems[APPLE_SEED]?.valueSource === 'token_apple_tree'
        && shippedItems.item_bird_nest?.valueSource === 'token_apple_tree'
        && (shippedItems.item_bird_nest?.use?.drops ?? []).some(d => d.itemId === APPLE_SEED);

    it.skipIf(!shaped)('no card offers the Bird Nest\'s Use for the Apple Seed, a row says why, and every value and source is the shipped one', () => {
        const { sim, items: solved } = solveShipped();
        expect(cardFor(sim, APPLE_SEED)).toBeNull();
        expect(deadlockRow(sim, APPLE_SEED)?.detail).toMatchObject({ passedOver: BIRD_NEST_USE, elected: 'token_apple_tree' });
        for (const [id, def] of Object.entries(shippedItems)) {
            expect(solved[id].value, id).toBe(def.value);
            expect(solved[id].valueSource, id).toBe(def.valueSource);
        }
    });

    it.skipIf(!shaped)('the Apple Seed stored on the Use, as accepting the card left it, falls back to the Apple Tree and every shipped value comes back', () => {
        const today = solveShipped();
        const { sim, items: solved } = solveShipped({ ...shippedItems, [APPLE_SEED]: { ...shippedItems[APPLE_SEED], valueSource: BIRD_NEST_USE } });
        expect(deadlockRow(sim, APPLE_SEED)?.detail).toMatchObject({ passedOver: BIRD_NEST_USE, elected: 'token_apple_tree', stored: true });
        for (const [id, def] of Object.entries(shippedItems)) {
            expect(solved[id].value, id).toBe(def.value);
            expect(solved[id].valueSource, id).toBe(def.valueSource);
        }
        const keys = (s) => s.rows.filter(r => r.code === 'blocked-chain').map(r => `${r.itemId}|${r.entityId}`).sort();
        expect(keys(sim)).toEqual(keys(today.sim));
    });
});
