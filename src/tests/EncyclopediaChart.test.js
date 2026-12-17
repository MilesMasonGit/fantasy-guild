import { describe, it, expect } from 'vitest';
import { buildEncyclopedia, encyclopedia, KIND } from '../ui/components/encyclopedia/encyclopediaModel.js';
import {
    waysIn, waysOut, madeBy, chartOf, nodesOf, findNode, needText,
    requirementOf, wayInRequirement, wayOutRequirement, entryOfKey, isGrowingStage, oneOffWays, within,
    wayInWord, wayOutWord, SHOWN_AT_FIRST, ROOT, STATIONS
} from '../ui/components/encyclopedia/encyclopediaChart.js';
import {
    layoutChart, grownBox, keepInSight, centreOn, clampPan, CHART_METRICS,
    pathIds, litLinks, litLabels, litWords, tabWidth, wordWidth, markWidth, chartMetrics
} from '../ui/components/encyclopedia/encyclopediaLayout.js';
import { lengthText } from '../utils/Formatters.js';
import { HOW, COMBAT, itemKey, tokenKey, recipeKey } from '../systems/progression/ledger/engine.js';
import { ledgerContent, withIronCache } from './fixtures/ledgerWorld.js';
import en from '../i18n/en.json';

/**
 * ⭐ The Encyclopedia's flowchart (brief 300 E3, as the owner chose its display on 1 November):
 * every box is something the player acts on; a sapling, a sprout or a stump folds into a grow mark
 * on the line; a crafted thing's way in is its ingredients and the station that makes it (that
 * station itself, or a type of just the stations that make it); what a step asks of a hero sits on
 * its line; a box's far side opens in place, the line it already had running through; boxes never
 * overlap.
 */

const I = itemKey;
const T = tokenKey;
const R = recipeKey;

/** The fixture with a Fire Elemental that also drops Iron Ore, sometimes: three ways to Iron Ore. */
function threeWaysToIronOre() {
    const ws = withIronCache();
    ws.tokens.token_fire_elemental.config.outputs.push({ itemId: 'item_iron_ore', chance: 40, minQty: 1, maxQty: 1 });
    return ws;
}

/** ...with no Grove planting the Oak Trees: the Starter Camp's trees belong to no one. */
function withoutGrove(ws) {
    delete ws.tokens.token_oak_grove;
    ws.starterCamp.tokens = ws.starterCamp.tokens.filter(t => t.typeId !== 'token_oak_grove');
    return ws;
}

/** ...with a second furnace and a second Foundation: recipes made at more than one station. */
function twoOfEach() {
    const ws = threeWaysToIronOre();
    ws.tokens.token_big_furnace = { ...structuredClone(ws.tokens.token_furnace), id: 'token_big_furnace', name: 'Big Furnace' };
    ws.tokens.token_stone_foundation = { ...structuredClone(ws.tokens.token_wood_foundation), id: 'token_stone_foundation', name: 'Stone Foundation' };
    return ws;
}

/**
 * ...with an Oak Forest that plants Oak Saplings. They grow into Oaks, which regrow, so the Forest
 * owns them and their Stumps (`tokenConstants.groveTieOf`): it plants for free, whatever upkeep it
 * authors, and a Stump grows back only beside it, for free.
 */
function withForest() {
    const ws = threeWaysToIronOre();
    ws.tokens.token_oak_forest = {
        id: 'token_oak_forest', name: 'Oak Forest',
        spawner: { spawns: [{ typeId: 'token_oak_sapling', weight: 1 }], allowance: 3, intervalMs: 30000, upkeep: [{ itemId: 'item_seed', quantity: 1 }] }
    };
    return ws;
}

/**
 * ...with Farmland that grows a Wheat Patch from a Wheat Seed: a planting, any skill's, on every
 * Foundation of its kind (`Planting.js`). `twoPlots` adds a second Foundation of the kind.
 */
function withFarmland({ twoPlots = false } = {}) {
    const ws = threeWaysToIronOre();
    const plot = (id, name) => ({ id, name, foundation: { kind: 'farmland', skill: 'construction' }, shop: { price: [{ itemId: 'item_oak_wood', quantity: 10 }], section: 'farming' } });
    ws.tokens.token_farmland = plot('token_farmland', 'Farmland');
    if (twoPlots) ws.tokens.token_rich_farmland = plot('token_rich_farmland', 'Rich Farmland');
    ws.tokens.token_wheat_patch = {
        id: 'token_wheat_patch', name: 'Wheat Patch', uses: 4, returnsToFoundation: true,
        config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 5000, xp: 1, inputs: [], outputs: [{ itemId: 'item_wheat', chance: 100, minQty: 1, maxQty: 2 }] }
    };
    ws.recipePools.farming.push({
        id: 'recipe_plant_wheat_patch', name: 'Wheat Patch', skill: 'farming', levelRequirement: 1, durationMs: 0, xp: 0,
        foundationKinds: ['farmland'], plant: { growMs: 60000 },
        inputs: [{ itemId: 'item_wheat_seed', quantity: 1 }], outputs: [{ tokenId: 'token_wheat_patch', chance: 100, minQty: 1, maxQty: 1 }]
    });
    return ws;
}

describe('⭐ a planting: what grows on Farmland is planted on it', () => {
    const word = (w) => (w ? [w.word, w.tip] : null);

    it('the grown Token and its planting come in from the Farmland, planted on it', () => {
        const book = buildEncyclopedia(withFarmland());
        const way = waysIn(book, T('token_wheat_patch')).find(w => w.recipe === R('recipe_plant_wheat_patch'));
        expect(way).toMatchObject({ from: T('token_farmland') });
        expect(way.inputs.map(i => i.key)).toEqual([I('item_wheat_seed')]);
        expect(word(wayInWord(book, way))).toEqual(['plantedOn', 'plantedOn']);
        expect(waysIn(book, R('recipe_plant_wheat_patch'))[0].from).toBe(T('token_farmland'));
    });

    it('the Farmland goes into what it plants, which it plants', () => {
        const book = buildEncyclopedia(withFarmland());
        const out = waysOut(book, T('token_farmland')).find(w => w.to === T('token_wheat_patch'));
        expect(out).toMatchObject({ recipe: R('recipe_plant_wheat_patch'), gives: true });
        expect(word(wayOutWord(book, T('token_farmland'), out))).toEqual(['plants', 'plantedOn']);
    });

    it('planted on several Foundations: a "Foundation" type of just those, whatever the planting\'s skill', () => {
        const book = buildEncyclopedia(withFarmland({ twoPlots: true }));
        const type = entryOfKey(book, waysIn(book, T('token_wheat_patch'))[0].from);
        expect(type).toMatchObject({ kind: STATIONS, name: 'Foundation' });
        expect([...type.members].sort()).toEqual([T('token_farmland'), T('token_rich_farmland')]);
        expect(waysOut(book, type.key).map(w => w.to)).toContain(T('token_wheat_patch'));
    });

    it('its words are in the strings file', () => {
        for (const key of ['plantedOn', 'plants']) expect(typeof en.encyclopedia.line[key], key).toBe('string');
        expect(typeof en.encyclopedia.lineTip.plantedOn).toBe('string');
    });
});

describe('ways in: one per recipe, stacked "or" branches, the most usual first', () => {
    const book = buildEncyclopedia(threeWaysToIronOre());

    it('a smelted ingot: the station that makes it and its ingredients, one way for the recipe', () => {
        const ways = waysIn(book, I('item_iron_ingot'));
        expect(ways).toHaveLength(1);
        const [craft] = ways;
        expect(craft).toMatchObject({ how: HOW.CRAFT, recipe: R('recipe_iron_ingot'), from: T('token_furnace') });
        expect(craft.inputs).toEqual([{ key: I('item_iron_ore'), quantity: 2 }, { key: I('item_coal'), quantity: 2 }]);
    });

    it('an ore: the vein first, then the drop, then the one-off cache', () => {
        const ways = waysIn(book, I('item_iron_ore'));
        expect(ways.map(w => [w.how, w.from])).toEqual([
            [HOW.WORK, T('token_iron_vein')],
            [HOW.DROP, T('token_fire_elemental')],
            [HOW.WORK, T('token_iron_cache')]
        ]);
        expect(ways[1].chance).toBeCloseTo(0.4);
    });

    it('equally likely drops: the first-reached enemy first, then by name', () => {
        const ways = waysIn(book, I('item_bones'));
        expect(ways.every(w => w.how === HOW.DROP)).toBe(true);
        expect(ways.map(w => w.from)).toEqual([T('token_goblin'), T('token_fire_elemental'), T('token_goblin_chief')]);
    });

    it('one-off starts leave the chart (the opening Bank, the Starter Camp); the Shop names itself over its price', () => {
        expect(waysIn(book, I('item_worm')).some(w => w.how === HOW.STARTER_BANK)).toBe(false);
        expect(waysIn(book, T('token_oak_tree')).some(w => w.how === HOW.STARTER_CAMP)).toBe(false);
        expect(oneOffWays(book, I('item_worm'))).toEqual(['starterBank']);
        expect(oneOffWays(book, T('token_oak_tree'))).toEqual(['starterCamp']);
        const [shop] = waysIn(book, T('token_wood_foundation'));
        expect(shop).toMatchObject({ how: HOW.SHOP, caption: 'shop', from: null, inputs: [{ key: I('item_oak_wood'), quantity: 15 }] });
    });

    it('a recipe entry: its station and inputs; a building: the Foundation that builds it', () => {
        expect(waysIn(book, R('recipe_iron_ingot'))).toEqual([expect.objectContaining({ from: T('token_furnace'), recipe: R('recipe_iron_ingot'), inputs: [{ key: I('item_iron_ore'), quantity: 2 }, { key: I('item_coal'), quantity: 2 }] })]);
        expect(waysIn(book, R('recipe_build_smithy'))[0].from).toBe(T('token_wood_foundation'));
    });
});

describe('stations: only the ones that make it', () => {
    it('one station makes it: that station is the way in (the Smithy, never the Idle Anvil that offers nothing)', () => {
        const book = buildEncyclopedia(threeWaysToIronOre());
        expect(waysIn(book, I('item_iron_ingot'))[0].from).toBe(T('token_furnace'));
        expect(waysIn(book, I('item_iron_pickaxe'))[0].from).toBe(T('token_smithy'));
        expect(waysIn(book, R('recipe_build_smithy'))[0].from).toBe(T('token_wood_foundation'));
    });

    it('several: a station type of just those, named for its skill, whose ways in are those stations', () => {
        const book = buildEncyclopedia(twoOfEach());
        const key = waysIn(book, I('item_iron_ingot'))[0].from;
        const type = entryOfKey(book, key);
        expect(type).toMatchObject({ kind: STATIONS, name: 'Smithing Station' });
        expect([...type.members].sort()).toEqual([T('token_big_furnace'), T('token_furnace')]);
        expect(waysIn(book, key).map(w => w.from).sort()).toEqual([T('token_big_furnace'), T('token_furnace')]);
        // The Smithy smiths too, but makes no ingot: the pickaxe's station is the Smithy alone.
        expect(waysIn(book, I('item_iron_pickaxe'))[0].from).toBe(T('token_smithy'));
    });

    it('a building made on several Foundations reads "Foundation"', () => {
        const book = buildEncyclopedia(twoOfEach());
        const type = entryOfKey(book, waysIn(book, R('recipe_build_smithy'))[0].from);
        expect(type).toMatchObject({ kind: STATIONS, name: 'Foundation' });
        expect([...type.members].sort()).toEqual([T('token_stone_foundation'), T('token_wood_foundation')]);
    });

    it('a station type goes into what its stations make', () => {
        const book = buildEncyclopedia(twoOfEach());
        const key = waysIn(book, I('item_iron_ingot'))[0].from;
        expect(waysOut(book, key).map(w => w.to)).toEqual(expect.arrayContaining([I('item_iron_ingot'), I('item_copper_ingot')]));
        expect(waysOut(book, key).map(w => w.to)).not.toContain(I('item_iron_pickaxe'));
    });
});

describe('growing stages fold into the line', () => {
    const book = buildEncyclopedia(withForest());

    it('only a Token nobody works that grows into another is a stage', () => {
        expect([T('token_oak_sapling'), T('token_oak_stump')].map(k => isGrowingStage(book, k))).toEqual([true, true]);
        expect([T('token_oak_tree'), T('token_oak_forest'), I('item_seed')].map(k => isGrowingStage(book, k))).toEqual([false, false, false]);
    });

    it('a tree comes from the forest that plants its saplings: through the sapling, for free (it owns them)', () => {
        const ways = waysIn(book, T('token_oak_tree'));
        expect(ways.some(w => w.from === T('token_oak_sapling') || w.from === T('token_oak_stump'))).toBe(false);
        const forest = ways.find(w => w.from === T('token_oak_forest'));
        expect(forest).toMatchObject({ through: [T('token_oak_sapling')], inputs: [] });
    });

    it('a chopped tree\'s stump grows back beside its forest, for free: marked as regrowing', () => {
        const regrow = waysIn(book, T('token_oak_tree')).find(w => w.regrow);
        expect(regrow).toMatchObject({ from: null, through: [T('token_oak_stump'), T('token_oak_sapling')], inputs: [] });
    });

    it('uses skip the stages too: the forest goes into Oak Trees, through the stump it regrows; no Seed is asked', () => {
        expect(waysOut(book, T('token_oak_forest')).map(w => [w.to, w.through])).toEqual([[T('token_oak_tree'), [T('token_oak_stump'), T('token_oak_sapling')]]]);
        expect(waysOut(book, I('item_seed'))).toEqual([]);
        expect(waysOut(book, T('token_oak_tree')).map(w => w.to)).not.toContain(T('token_oak_stump'));
    });

    it('a tree no forest plants never grows back: its only way in is the world', () => {
        const lone = buildEncyclopedia(withoutGrove(threeWaysToIronOre()));
        expect(waysIn(lone, T('token_oak_tree')).map(w => w.how)).toEqual([HOW.WORLD]);
        // The fixture's Grove plants them, so they regrow beside it.
        expect(waysIn(buildEncyclopedia(threeWaysToIronOre()), T('token_oak_tree')).map(w => w.how)).toEqual([HOW.SPAWN, HOW.REGROW, HOW.WORLD]);
    });

    it('a worked Token keeps its box: Oak Wood comes from the Oak Tree', () => {
        expect(waysIn(book, I('item_oak_wood'))[0].from).toBe(T('token_oak_tree'));
    });
});

describe('what a step asks of a hero, on its line', () => {
    const book = buildEncyclopedia(threeWaysToIronOre());

    it('a crafted thing: its recipe\'s skill and level, with the stations that make it', () => {
        expect(requirementOf(book, I('item_iron_ingot'))).toEqual({ skill: 'smithing', level: 15, recipe: R('recipe_iron_ingot'), stations: [T('token_furnace')] });
        expect(requirementOf(book, I('item_iron_pickaxe'), R('recipe_iron_pickaxe'))).toMatchObject({ skill: 'smithing', level: 16 });
        expect(requirementOf(book, I('item_iron_ore'))).toBeNull();
    });

    it('a vein or a cache: the skill to work it; an enemy: Combat at its level; a station: nothing', () => {
        expect(requirementOf(book, T('token_iron_vein'))).toEqual({ skill: 'mining', level: 15 });
        expect(requirementOf(book, T('token_iron_cache'))).toEqual({ skill: 'crafting', level: 1 });
        expect(requirementOf(book, T('token_goblin'))).toEqual({ skill: COMBAT, level: 5 });
        expect(requirementOf(book, T('token_furnace'))).toBeNull();
    });

    it('each way in carries its own: the smelt Smithing 15, the vein Mining 15, the fight Combat 17', () => {
        const [smelt] = waysIn(book, I('item_iron_ingot'));
        expect(wayInRequirement(book, smelt)).toMatchObject({ skill: 'smithing', level: 15 });
        const [vein, drop, chest] = waysIn(book, I('item_iron_ore'));
        expect(wayInRequirement(book, vein)).toEqual({ skill: 'mining', level: 15 });
        expect(wayInRequirement(book, drop)).toEqual({ skill: COMBAT, level: 17 });
        expect(wayInRequirement(book, chest)).toEqual({ skill: 'crafting', level: 1 });
        // A map writes, a spawner spawns, the Shop sells: no hero asked.
        expect(waysIn(book, T('token_goblin')).map(w => wayInRequirement(book, w))).toEqual([null]);
    });

    it('each use too: the pickaxe\'s recipe; an enemy\'s drops its level; a tool the vein it works', () => {
        const [pick] = waysOut(book, I('item_iron_ingot'));
        expect(wayOutRequirement(book, I('item_iron_ingot'), pick)).toMatchObject({ skill: 'smithing', level: 16 });
        const banner = waysOut(book, T('token_goblin_chief')).find(w => w.to === I('item_chief_banner'));
        expect(wayOutRequirement(book, T('token_goblin_chief'), banner)).toEqual({ skill: COMBAT, level: 20 });
        const vein = waysOut(book, I('item_copper_pickaxe')).find(w => w.to === T('token_copper_vein'));
        expect(wayOutRequirement(book, I('item_copper_pickaxe'), vein)).toEqual({ skill: 'mining', level: 1 });
    });

    it('a Token worked with a fighting style asks Combat, not the style', () => {
        const ws = threeWaysToIronOre();
        ws.tokens.token_dummy = { id: 'token_dummy', name: 'Dummy', config: { skill: 'melee', skillRequired: 4, cycleTimeMs: 1000, inputs: [], outputs: [{ itemId: 'item_bones', chance: 100, minQty: 1, maxQty: 1 }] } };
        expect(requirementOf(buildEncyclopedia(ws), T('token_dummy'))).toEqual({ skill: COMBAT, level: 4 });
    });
});

describe('ways out: uses and what it gives', () => {
    const book = buildEncyclopedia(threeWaysToIronOre());

    it('an ingot goes into what its recipe makes, taking so many', () => {
        const [use] = waysOut(book, I('item_iron_ingot'));
        expect(use).toMatchObject({ how: HOW.CRAFT, to: I('item_iron_pickaxe'), recipe: R('recipe_iron_pickaxe'), takes: 3 });
    });

    it('a vein gives its ore, likelier first, before the rare spawn; an enemy its drops with their odds', () => {
        expect(waysOut(book, T('token_iron_vein')).map(w => w.to)).toEqual([I('item_iron_ore'), T('token_fire_elemental')]);
        expect(waysOut(book, T('token_goblin')).find(w => w.to === I('item_honey'))).toMatchObject({ chance: 0.03 });
    });

    it('a station gives what its recipes make; a recipe that makes several stays the recipe', () => {
        expect(waysOut(book, T('token_furnace')).map(w => w.to).sort()).toEqual([I('item_copper_ingot'), I('item_iron_ingot')].sort());
        expect(madeBy(book, R('recipe_wheat'))).toBe(R('recipe_wheat'));
        expect(waysOut(book, R('recipe_wheat')).map(w => w.to).sort()).toEqual([I('item_wheat'), I('item_wheat_seed')].sort());
    });

    it('a tool is a use of the Tokens that need it', () => {
        expect(waysOut(book, I('item_copper_pickaxe')).some(w => w.how === HOW.HOLD && w.to === T('token_copper_vein'))).toBe(true);
    });
});

describe('the chart grows a step at a time, and counts what is not on it', () => {
    const book = buildEncyclopedia(threeWaysToIronOre());

    it('starts with one step each side: the station and ingredients in, the uses out', () => {
        const chart = chartOf(book, I('item_iron_ingot'));
        expect(chart.id).toBe(ROOT);
        expect(chart.ins).toHaveLength(1);
        expect(chart.ins[0].from.key).toBe(T('token_furnace'));
        expect(chart.ins[0].inputs.map(n => n.key)).toEqual([I('item_iron_ore'), I('item_coal')]);
        expect(chart.outs.map(u => u.node.key)).toEqual([I('item_iron_pickaxe')]);
        expect(nodesOf(chart).filter(n => n.ins || n.outs).map(n => n.id)).toEqual([ROOT]);
    });

    it('each line carries what its step asks: the smelt on the branch, the pickaxe\'s recipe on its use', () => {
        const chart = chartOf(book, I('item_iron_ingot'));
        expect(chart.ins[0].req).toMatchObject({ skill: 'smithing', level: 15 });
        expect(chart.outs[0].req).toMatchObject({ skill: 'smithing', level: 16 });
    });

    it('each side of a box counts its lines not on screen', () => {
        const chart = chartOf(book, I('item_iron_ingot'));
        expect([chart.hiddenIn, chart.hiddenOut]).toEqual([0, 0]);
        // The pickaxe, a use: Iron Ingot is drawn into it; its Smithy and Oak Wood are not;
        // it is a tool for three veins, none drawn.
        const pick = chart.outs[0].node;
        expect([pick.hiddenIn, pick.hiddenOut]).toEqual([2, 3]);
        // Iron Ore, closed: its three ways are not drawn; its use, the ingot, is.
        const ore = chart.ins[0].inputs[0];
        expect([ore.hiddenIn, ore.hiddenOut]).toEqual([3, 0]);
        const grown = findNode(chartOf(book, I('item_iron_ingot'), { grown: new Set([ore.id]) }), ore.id);
        expect(grown.hiddenIn).toBe(0);
    });

    it('a clicked ingredient grows where it comes from; amounts per step, needs per one of the start', () => {
        const start = chartOf(book, I('item_iron_pickaxe'));
        const ingot = start.ins[0].inputs.find(n => n.key === I('item_iron_ingot'));
        expect([ingot.amount, ingot.need]).toEqual([3, 3]);
        const chart = chartOf(book, I('item_iron_pickaxe'), { grown: new Set([ingot.id]) });
        const ore = findNode(chart, ingot.id).ins[0].inputs.find(n => n.key === I('item_iron_ore'));
        expect([ore.amount, ore.need]).toEqual([2, 6]);
        const deeper = chartOf(book, I('item_iron_pickaxe'), { grown: new Set([ingot.id, ore.id]) });
        expect(findNode(deeper, ore.id).ins[0].from.key).toBe(T('token_iron_vein'));
    });

    it('a drop\'s odds sit on the dropping box', () => {
        const ore = chartOf(book, I('item_iron_ore'));
        const elemental = ore.ins.map(b => b.from).find(n => n.key === T('token_fire_elemental'));
        expect(elemental.chance).toBeCloseTo(0.4);
        const goblin = chartOf(book, T('token_goblin'));
        expect(goblin.outs.find(u => u.node.key === I('item_honey')).node.chance).toBeCloseTo(0.03);
    });

    it('a station type grows to its stations', () => {
        const two = buildEncyclopedia(twoOfEach());
        const chart = chartOf(two, I('item_iron_ingot'));
        const type = chart.ins[0].from;
        const grown = findNode(chartOf(two, I('item_iron_ingot'), { grown: new Set([type.id]) }), type.id);
        expect(grown.ins.map(b => b.from.key).sort()).toEqual([T('token_big_furnace'), T('token_furnace')]);
    });

    it('a use grows what it goes into next, further right', () => {
        const chart = chartOf(book, I('item_iron_ore'));
        const ingot = chart.outs.find(u => u.node.key === I('item_iron_ingot')).node;
        const grown = chartOf(book, I('item_iron_ore'), { grown: new Set([ingot.id]) });
        expect(findNode(grown, ingot.id).outs.map(u => u.node.key)).toEqual([I('item_iron_pickaxe')]);
        expect(findNode(grown, ingot.id).ins).toBeNull();
    });

    it('an entry already on its own path never grows (seeds that make seeds)', () => {
        const chart = chartOf(book, I('item_wheat_seed'));
        const seed = chart.ins.flatMap(b => b.inputs).find(n => n.key === I('item_wheat_seed'));
        expect(seed.repeat).toBe(true);
        expect(seed.canGrow).toBe(false);
        expect(findNode(chartOf(book, I('item_wheat_seed'), { grown: new Set([seed.id]) }), seed.id).ins).toBeNull();
    });

    it('a long list shows the first few and counts the rest on its side until opened', () => {
        const shipped = encyclopedia();
        const ingot = I('item_iron_ingot');
        const all = waysOut(shipped, ingot).length;
        expect(all).toBeGreaterThan(SHOWN_AT_FIRST);
        const chart = chartOf(shipped, ingot);
        expect(chart.outs).toHaveLength(SHOWN_AT_FIRST);
        expect(chart.hiddenOut).toBe(all - SHOWN_AT_FIRST);
        const opened = chartOf(shipped, ingot, { opened: new Set([`${ROOT}>`]) });
        expect([opened.outs.length, opened.hiddenOut]).toEqual([all, 0]);
    });

    it('knows what a box grew', () => {
        expect([within('s<0.1<0f', 's<0.1'), within('s<0.1', 's<0.1'), within('s<0.10', 's<0.1')]).toEqual([true, true, false]);
    });

    it('shows a need in whole units, rounded up', () => {
        expect([needText(0.1), needText(2), needText(2.0000000001), needText(2.5), needText(null)]).toEqual([1, 2, 2, 3, null]);
    });
});

describe('a box\'s far side opens in place', () => {
    const book = buildEncyclopedia(threeWaysToIronOre());
    const pickOf = (chart) => chart.outs.find(u => u.node.key === I('item_iron_pickaxe')).node;

    it('a use opens its other ways in to its left: the start runs through, its other things are boxes', () => {
        const pick = pickOf(chartOf(book, I('item_iron_ingot')));
        expect(pick.canFar).toBe(true);
        const open = findNode(chartOf(book, I('item_iron_ingot'), { far: new Set([pick.id]) }), pick.id);
        expect(open.farOpen).toBe(true);
        expect(open.outs).toBeNull();
        expect(open.ins).toHaveLength(1);
        const [b] = open.ins;
        expect(b.from.key).toBe(T('token_smithy'));
        expect(b.inputs.map(n => [n.key, n.pass === true])).toEqual([[I('item_iron_ingot'), true], [I('item_oak_wood'), false]]);
        expect(b.req).toMatchObject({ skill: 'smithing', level: 16 });
        // Its things count for one of it: one Oak Wood for one pickaxe.
        expect(b.inputs[1].need).toBe(1);
        expect(open.hiddenIn).toBe(0);
        // A pass is a line, not an entry.
        expect(nodesOf(open).some(n => n.pass)).toBe(false);
    });

    it('an ingredient opens its other uses to its right, the start among them as the line', () => {
        const ore = chartOf(book, I('item_iron_pickaxe'));
        const ingot = ore.ins[0].inputs.find(n => n.key === I('item_iron_ingot'));
        expect(ingot.canFar).toBe(false);
        const coal = chartOf(book, I('item_iron_ingot')).ins[0].inputs.find(n => n.key === I('item_coal'));
        expect(coal.canFar).toBe(true);
        const open = findNode(chartOf(book, I('item_iron_ingot'), { far: new Set([coal.id]) }), coal.id);
        expect(open.outs.map(u => [u.node.key, u.node.pass === true]))
            .toEqual(expect.arrayContaining([[I('item_iron_ingot'), true], [I('item_copper_ingot'), false]]));
        expect(open.ins).toBeNull();
    });

    it('a link that is no way in still reaches its box: a tool\'s vein opens its sources, the tool\'s line above them', () => {
        const start = chartOf(book, I('item_copper_pickaxe'));
        const vein = start.outs.find(u => u.node.key === T('token_copper_vein')).node;
        expect(vein.canFar).toBe(true);
        const open = findNode(chartOf(book, I('item_copper_pickaxe'), { far: new Set([vein.id]) }), vein.id);
        expect(open.ins.length).toBeGreaterThan(0);
        expect(open.ins.flatMap(b => [b.from, ...b.inputs]).some(n => n?.pass)).toBe(false);
        expect(open.passBand).toMatchObject({ side: 'in', key: I('item_copper_pickaxe') });
    });

    it('opens nothing on a box whose far side holds only its neighbour', () => {
        const start = chartOf(book, I('item_iron_ingot'));
        const furnace = start.ins[0].from;
        // The Furnace also makes Copper Ingot: something to open. Iron Ore goes only into the ingot.
        expect(furnace.canFar).toBe(true);
        const ore = start.ins[0].inputs[0];
        expect(ore.canFar).toBe(false);
        expect(findNode(chartOf(book, I('item_iron_ingot'), { far: new Set([ore.id]) }), ore.id).outs).toBeNull();
    });
});

describe('where the boxes sit', () => {
    const book = buildEncyclopedia(threeWaysToIronOre());
    const m = CHART_METRICS;
    const pitch = m.nodeW + m.gapX;
    const half = m.nodeW / 2;
    const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

    /** Iron Ingot with its ore (three ways), its coal, the ore's vein and a use grown. */
    function bigChart() {
        let chart = chartOf(book, I('item_iron_ingot'));
        const ore = chart.ins[0].inputs[0].id;
        const coal = chart.ins[0].inputs[1].id;
        chart = chartOf(book, I('item_iron_ingot'), { grown: new Set([ore, coal]) });
        const vein = findNode(chart, ore).ins[0].from.id;
        const pick = chart.outs[0].node.id;
        return { chart: chartOf(book, I('item_iron_ingot'), { grown: new Set([ore, coal, vein, pick]) }), ore, coal, vein, pick };
    }

    /** Every far side open as well: the pickaxe's ways in, the coal's other uses, the Furnace's. */
    function everythingOpen() {
        const { ore, coal, vein, pick } = bigChart();
        const furnace = chartOf(book, I('item_iron_ingot')).ins[0].from.id;
        const grown = new Set([ore, coal, vein, pick]);
        const far = new Set([pick, coal, furnace]);
        let chart = chartOf(book, I('item_iron_ingot'), { grown, far });
        // ...and, in the pickaxe's ways in, its Oak Wood grown too: three columns between ingot and pickaxe.
        const wood = findNode(chart, pick).ins[0].inputs.find(n => n.key === I('item_oak_wood'));
        grown.add(wood.id);
        chart = chartOf(book, I('item_iron_ingot'), { grown, far });
        return { chart, pick, coal, wood: wood.id, furnace };
    }

    const noOverlaps = (lay) => {
        const boxes = [...lay.nodes, ...lay.stems, ...lay.labels, ...lay.words, ...lay.captions.filter(c => !c.label)];
        for (let i = 0; i < boxes.length; i++) {
            for (let j = i + 1; j < boxes.length; j++) {
                expect(overlap(boxes[i], boxes[j]), `${boxes[i].id} / ${boxes[j].id}`).toBe(false);
            }
        }
    };

    it('the start sits at the middle; ways in to its left, uses to its right, a column per step', () => {
        const { chart, ore, vein } = bigChart();
        const lay = layoutChart(chart);
        const at = (id) => lay.nodes.find(n => n.id === id);
        expect(at(ROOT).x).toBe(-half);
        expect(at(ROOT).y).toBe(-m.nodeH / 2);
        expect(at(ore).x).toBe(-pitch - half);
        expect(at(vein).x).toBe(-2 * pitch - half);
        for (const u of chart.outs) expect(at(u.node.id).x).toBe(pitch - half);
    });

    it('no two boxes overlap: entries, stem counts, the marks on the lines, words', () => {
        const lay = layoutChart(bigChart().chart);
        expect(lay.stems.length).toBeGreaterThan(0);
        expect(lay.labels.length).toBeGreaterThan(0);
        noOverlaps(lay);
    });

    it('stacked ways each sit on their own faint band, top to bottom in order; no "or" words', () => {
        const { chart, ore } = bigChart();
        const lay = layoutChart(chart);
        const branches = findNode(chart, ore).ins;
        expect(branches).toHaveLength(3);
        const ys = branches.map(b => lay.nodes.find(n => n.id === b.from.id).y);
        expect([...ys].sort((a, b) => a - b)).toEqual(ys);
        expect(lay.ors).toBeUndefined();
        const oreBox = lay.nodes.find(n => n.id === ore);
        const bands = branches.map(b => lay.bands.find(x => x.id === `${b.id}#`));
        bands.forEach((band, i) => {
            const box = lay.nodes.find(n => n.id === branches[i].from.id);
            expect([band.x, band.y, band.w, band.h].every(Number.isInteger)).toBe(true);
            expect(band.x).toBeLessThan(box.x);
            expect(band.y).toBeLessThan(box.y);
            expect(band.y + band.h).toBeGreaterThan(box.y + box.h);
            // It reaches its mark on the line, and stops short of the trunk the ways share.
            const mark = lay.labels.find(l => l.id === `${branches[i].id}@`);
            expect(band.x + band.w).toBeGreaterThanOrEqual(mark.x + mark.w);
            expect(band.x + band.w).toBeLessThanOrEqual(oreBox.x - m.reach);
        });
        for (let i = 1; i < bands.length; i++) expect(bands[i].y).toBeGreaterThan(bands[i - 1].y + bands[i - 1].h);
        // One way in: nothing to tell apart, no band.
        expect(lay.bands.some(b => b.id === `${chart.ins[0].id}#`)).toBe(false);
    });

    it('resting on a box lights its lines up to the start, and no others', () => {
        const { chart, ore, vein, coal } = bigChart();
        const lay = layoutChart(chart);
        expect(pathIds(vein)).toEqual([vein, ore, ROOT]);
        expect(pathIds(ROOT)).toEqual([ROOT]);
        const veinWay = findNode(chart, ore).ins[0];
        expect(litLinks(lay, vein)).toEqual(new Set([`${vein}>`, `${veinWay.id}>`, `${ore}>`, `${chart.ins[0].id}>`]));
        expect(litLinks(lay, vein).has(`${coal}>`)).toBe(false);
        expect(litLabels(lay, vein)).toEqual(new Set([`${veinWay.id}@`, `${chart.ins[0].id}@`]));
        expect(litLinks(lay, ROOT).size).toBe(0);
    });

    it('every line ends on the middle of a box\'s side, or on its branch\'s join', () => {
        const { chart } = bigChart();
        const lay = layoutChart(chart);
        for (const link of lay.links) {
            const [x, y] = link.points[link.points.length - 1];
            const target = lay.nodes.find(n => n.id === link.into);
            if (!target) continue;
            expect(x).toBe(target.x);
            expect(y).toBe(target.y + target.h / 2);
        }
        expect(lay.links.some(l => !lay.nodes.some(n => n.id === l.into))).toBe(true);
    });

    it('a mark sits on its own line: a branch\'s between its join and the box, a use\'s past the trunk', () => {
        const { chart } = bigChart();
        const lay = layoutChart(chart);
        const branch = lay.labels.find(l => l.id === `${chart.ins[0].id}@`);
        expect(branch.req).toMatchObject({ skill: 'smithing', level: 15 });
        expect(branch.x).toBeGreaterThan(-pitch + half + m.reach);
        expect(branch.x + branch.w).toBeLessThan(-half - m.reach);
        const use = lay.labels.find(l => l.id === `${chart.outs[0].id}@`);
        expect(use.x).toBeGreaterThan(half + m.reach);
        expect(use.x + use.w).toBeLessThan(pitch - half - tabWidth(99, m));
    });

    it('the widest mark, a grow mark and its time, still fits between its join and the trunk', () => {
        const forest = buildEncyclopedia(withForest());
        const lay = layoutChart(chartOf(forest, T('token_oak_tree')), m, () => '2:30');
        const grows = lay.labels.filter(l => l.through);
        expect(grows.length).toBe(2);
        for (const l of grows) {
            expect(l.x).toBeGreaterThan(-pitch + half + m.reach);
            expect(l.x + l.w).toBeLessThan(-half - m.reach);
        }
        expect(lay.labels.find(l => l.regrow)).toBeTruthy();
    });

    it('a stem count sits on its side of its box; the grown box holds what it grew', () => {
        const { chart, ore } = bigChart();
        const lay = layoutChart(chart);
        for (const stem of lay.stems) {
            const box = lay.nodes.find(n => n.id === stem.node.id);
            if (stem.side === 'in') expect(stem.x + stem.w).toBe(box.x);
            else expect(stem.x).toBe(box.x + box.w);
        }
        const grown = grownBox(lay, ore);
        const vein = lay.nodes.find(n => n.node.key === T('token_iron_vein'));
        expect(grown.left).toBeLessThanOrEqual(vein.x);
        expect(grown.right).toBe(lay.nodes.find(n => n.id === ore).x + m.nodeW);
        for (const n of lay.nodes) {
            expect(n.y).toBeGreaterThanOrEqual(lay.box.top);
            expect(n.y + n.h).toBeLessThanOrEqual(lay.box.bottom);
        }
    });

    it('a far side opened: the use moves out a column per column its ways in take, the start\'s line runs through', () => {
        const { chart, pick, wood } = everythingOpen();
        const lay = layoutChart(chart);
        const at = (id) => lay.nodes.find(n => n.id === id);
        const open = findNode(chart, pick);
        // Smithy and Oak Wood one column right of the start, Oak Wood's tree one more: the pickaxe at column 3.
        expect(at(open.ins[0].from.id).x).toBe(2 * pitch - half);
        expect(at(wood).x).toBe(2 * pitch - half);
        expect(at(findNode(chart, wood).ins[0].from.id).x).toBe(pitch - half);
        expect(at(pick).x).toBe(3 * pitch - half);
        // The start's use line ends where the pass line starts, at the left of the pickaxe's block, with no arrow there.
        const use = chart.outs.find(u => u.node.id === pick);
        const into = lay.links.find(l => l.id === `${use.id}>`);
        const pass = open.ins[0].inputs.find(n => n.pass);
        const through = lay.links.find(l => l.id === `${pass.id}>`);
        expect(into.points.at(-1)).toEqual(through.points[0]);
        expect(into.points.at(-1)[0]).toBe(pitch - half);
        expect(into.into).toBe(pass.id);
        // The use's own mark is on the pickaxe's branch, not twice.
        expect(lay.labels.find(l => l.id === `${use.id}@`)).toBeUndefined();
        expect(lay.labels.find(l => l.id === `${open.ins[0].id}@`).req).toMatchObject({ skill: 'smithing', level: 16 });
        // Resting on the pickaxe's Smithy lights the way to the start, through the line that runs through.
        const lit = litLinks(lay, open.ins[0].from.id);
        expect([`${open.ins[0].from.id}>`, `${open.ins[0].id}>`, `${pass.id}>`, `${use.id}>`].every(id => lit.has(id))).toBe(true);
        expect(lit.has(`${open.ins[0].inputs.find(n => !n.pass).id}>`)).toBe(false);
    });

    it('an ingredient\'s far side opened: it moves left, its other uses between it and the start, its line runs through', () => {
        const { chart, coal } = everythingOpen();
        const lay = layoutChart(chart);
        const at = (id) => lay.nodes.find(n => n.id === id);
        const open = findNode(chart, coal);
        expect(at(coal).x).toBe(-2 * pitch - half);
        const copper = open.outs.find(u => u.node.key === I('item_copper_ingot'));
        expect(at(copper.node.id).x).toBe(-pitch - half);
        const pass = open.outs.find(u => u.node.pass);
        const through = lay.links.find(l => l.id === `${pass.id}>`);
        const join = lay.links.find(l => l.id === `${coal}>`);
        expect(through.points.at(-1)).toEqual(join.points[0]);
        expect(join.points[0][0]).toBe(-pitch + half);
    });

    it('everything open: still no two boxes overlap, and every box stays in its own row band', () => {
        const { chart } = everythingOpen();
        const lay = layoutChart(chart);
        noOverlaps(lay);
        // No line runs through a box: every horizontal segment clears every box it is not attached to.
        for (const link of lay.links) {
            for (let k = 1; k < link.points.length; k++) {
                const [[x0, y0], [x1, y1]] = [link.points[k - 1], link.points[k]];
                if (y0 !== y1) continue;
                for (const n of lay.nodes) {
                    const inside = y0 > n.y && y0 < n.y + n.h && Math.max(x0, x1) > n.x + 1 && Math.min(x0, x1) < n.x + n.w - 1;
                    expect(inside, `${link.id} through ${n.id}`).toBe(false);
                }
            }
        }
    });

    it('a tool\'s vein opened: the tool\'s line runs above its sources and enters the vein high on its side', () => {
        const start = chartOf(book, I('item_copper_pickaxe'));
        const use = start.outs.find(u => u.node.key === T('token_copper_vein'));
        const chart = chartOf(book, I('item_copper_pickaxe'), { far: new Set([use.node.id]) });
        const lay = layoutChart(chart);
        const vein = lay.nodes.find(n => n.id === use.node.id);
        const open = findNode(chart, use.node.id);
        const band = lay.links.find(l => l.id === `${open.passBand.id}>`);
        const [x, y] = band.points.at(-1);
        expect([x, band.into]).toEqual([vein.x, vein.node.id]);
        expect(y).toBeLessThan(vein.y + vein.h / 2);
        expect(lay.links.find(l => l.id === `${use.id}>`).points.at(-1)).toEqual(band.points[0]);
        noOverlaps(lay);
    });

    it('the measures grow with the text size', () => {
        expect(chartMetrics(16)).toEqual({ ...CHART_METRICS });
        expect(chartMetrics(20).nodeW).toBe(275);
        expect(chartMetrics(10).nodeW).toBe(CHART_METRICS.nodeW);
    });
});

describe('a word on every line that is not used up (the owner\'s pick C, 6 November)', () => {
    const word = (w) => w?.word ?? null;
    const tip = (w) => w?.tip ?? null;
    const inWord = (book, key, from) => wayInWord(book, waysIn(book, key).find(w => w.from === from));
    const outWord = (book, key, to) => wayOutWord(book, key, waysOut(book, key).find(w => w.to === to));

    it('ways in: made at a station, built on a Foundation, one of a station type; what comes out of a box says how', () => {
        const book = buildEncyclopedia(threeWaysToIronOre());
        expect(word(inWord(book, I('item_iron_ingot'), T('token_furnace')))).toBe('madeAt');
        expect(word(inWord(book, T('token_smithy'), T('token_wood_foundation')))).toBe('builtOn');
        expect(word(inWord(book, I('item_iron_ore'), T('token_iron_vein')))).toBe('gives');
        expect(word(inWord(book, I('item_iron_ore'), T('token_iron_cache')))).toBe('gives');
        expect(word(inWord(book, I('item_iron_ore'), T('token_fire_elemental')))).toBe('drops');
        expect(word(inWord(book, I('item_shrimp'), T('token_coast')))).toBe('catch');
        expect(word(inWord(book, I('item_bird_nest'), T('token_birdwatcher')))).toBe('bonus');
        expect(word(inWord(book, T('token_goblin'), T('token_goblin_camp')))).toBe('spawns');
        expect(word(inWord(book, T('token_oak_stump'), T('token_oak_tree')))).toBe('leaves');
        const hall = inWord(book, I('item_seed'), T('token_guild_hall'));
        expect([word(hall), tip(hall)]).toEqual(['gives', 'givesPassive']);
        const two = buildEncyclopedia(twoOfEach());
        const type = waysIn(two, I('item_iron_ingot'))[0].from;
        expect(word(inWord(two, type, T('token_furnace')))).toBe('oneOf');
        expect(word(inWord(two, I('item_iron_ingot'), type))).toBe('madeAt');
    });

    it('uses: a tool, a station that makes it, a Foundation that builds it, a recipe that makes it, a Token it grows beside', () => {
        const book = buildEncyclopedia(threeWaysToIronOre());
        expect(word(outWord(book, I('item_copper_pickaxe'), T('token_copper_vein')))).toBe('toolFor');
        expect([word, tip].map(f => f(outWord(book, T('token_furnace'), I('item_iron_ingot'))))).toEqual(['makes', 'madeAt']);
        expect([word, tip].map(f => f(outWord(book, T('token_wood_foundation'), T('token_smithy'))))).toEqual(['builds', 'builtOn']);
        expect([word, tip].map(f => f(outWord(book, R('recipe_wheat'), I('item_wheat'))))).toEqual(['makes', 'recipeMakes']);
        expect(word(outWord(book, T('token_iron_vein'), I('item_iron_ore')))).toBe('gives');
        expect(word(outWord(book, T('token_iron_vein'), T('token_fire_elemental')))).toBe('spawns');
        expect(word(outWord(book, T('token_iron_cache'), I('item_iron_ore')))).toBe('gives');
        expect(word(outWord(book, T('token_goblin'), I('item_bones')))).toBe('drops');
        expect(word(outWord(book, T('token_coast'), I('item_trout')))).toBe('catch');
        expect(word(outWord(book, T('token_oak_sapling'), T('token_oak_tree')))).toBe('grows');
        expect(word(outWord(buildEncyclopedia(withForest()), T('token_oak_forest'), T('token_oak_tree')))).toBe('beside');
    });

    it('used up stays the plain line: an ingredient, a seed planted, bait, a price', () => {
        const book = buildEncyclopedia(withForest());
        expect(outWord(book, I('item_iron_ingot'), I('item_iron_pickaxe'))).toBeNull();
        expect(outWord(book, I('item_seed'), T('token_oak_tree'))).toBeNull();
        expect(outWord(book, I('item_seed'), T('token_oak_forest'))).toBeNull();
        expect(outWord(book, I('item_worm'), T('token_coast'))).toBeNull();
        expect(outWord(book, I('item_oak_wood'), T('token_wood_foundation'))).toBeNull();
        // A way with no box of its own (the Shop, a regrow from its stump) has no line to name.
        expect(waysIn(book, T('token_wood_foundation')).map(w => wayInWord(book, w))).toEqual([null]);
        expect(wayInWord(book, waysIn(book, T('token_oak_tree')).find(w => w.regrow))).toBeNull();
    });

    // ── where the words sit ──
    const m = CHART_METRICS;
    const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
    /** Whether a 2 px line, square-cornered, crosses a box: its strokes as thin boxes. */
    const crosses = (link, box, lit = 0) => link.points.slice(1).some(([x1, y1], k) => {
        const [x0, y0] = link.points[k];
        const half = 1 + lit;
        const seg = { x: Math.min(x0, x1) - half, y: Math.min(y0, y1) - half, w: Math.abs(x1 - x0) + 2 * half, h: Math.abs(y1 - y0) + 2 * half };
        return overlap(seg, box);
    });

    /** Every word on its own: clear of every box, mark, tab, caption and other word, of every line but its own, of every band not its way's. */
    function wordsSitClear(lay) {
        const nodeIds = new Set(lay.nodes.map(n => n.id));
        const others = [...lay.nodes, ...lay.stems, ...lay.labels, ...lay.captions.filter(c => !c.label)];
        for (const w of lay.words) {
            for (const o of [...others, ...lay.words.filter(x => x !== w)]) expect(overlap(w, o), `${w.id} / ${o.id}`).toBe(false);
            const own = w.side === 'out' ? `${w.id.slice(0, -1)}>` : null;
            for (const link of lay.links) {
                // Its own line runs under it (broken by it), at twice the ink when lit, never over it.
                if (link.id === own) continue;
                expect(crosses(link, w, 1), `${link.id} through ${w.id}`).toBe(false);
                // An arrowhead, at its lit size, stays clear too.
                if (nodeIds.has(link.into)) {
                    const [x, y] = link.points.at(-1);
                    expect(overlap({ x: x - 10, y: y - 7, w: 10, h: 14 }, w), `arrow of ${link.id} / ${w.id}`).toBe(false);
                }
            }
            const mine = w.side === 'in' ? `${w.way ?? w.id.slice(0, -1)}#` : null;
            for (const band of lay.bands) {
                if (band.id === mine) {
                    expect(w.x >= band.x && w.y >= band.y && w.x + w.w <= band.x + band.w && w.y + w.h <= band.y + band.h, `${w.id} inside ${band.id}`).toBe(true);
                } else {
                    expect(overlap(w, band), `${w.id} over ${band.id}`).toBe(false);
                }
            }
        }
    }

    /**
     * Where a word belongs: a way in's above its box's line, by the box (a held tool's, last on its way,
     * below it); a use's on its line, past its mark, before the arrow.
     */
    function wordsWhereTheyBelong(lay) {
        for (const w of lay.words) {
            if (w.side === 'in') {
                const link = lay.links.find(l => l.pairs.length === 1 && l.pairs[0][0] === w.pairs[0][0] && l.pairs[0][1] === w.pairs[0][1] && l.into === (w.way ?? w.id.slice(0, -1)));
                const [x, y] = link.points[0];
                expect(w.onLine).toBe(false);
                const tab = lay.stems.find(st => st.id === `${w.pairs[0][0]}|out`);
                expect(w.x).toBe(x + (w.below && tab ? tab.w : 0) + m.wordPad);
                if (w.below) expect(w.y).toBe(y + m.wordLift);
                else if (!w.overMark) expect(w.y + w.h + m.wordLift).toBe(y);
            } else {
                const link = lay.links.find(l => l.id === `${w.id.slice(0, -1)}>`);
                const [x, y] = link.points.at(-1);
                const mark = lay.labels.find(l => l.id === `${w.id.slice(0, -1)}@`);
                if (w.onLine) {
                    expect(w.y + w.h / 2).toBe(y);
                    expect(w.x + w.w).toBeLessThanOrEqual(x - (lay.nodes.some(n => n.id === link.into) ? m.wordStop : m.wordPad));
                    if (mark) expect(w.x).toBeGreaterThanOrEqual(mark.x + mark.w + m.wordPad);
                } else {
                    expect(w.overMark).toBe(true);
                    expect(w.y + w.h).toBeLessThanOrEqual(mark.y - m.wordLift);
                }
            }
        }
    }

    const book = buildEncyclopedia(threeWaysToIronOre());

    it('a chart\'s words: on the lines that are not used up, each once, clear of everything else', () => {
        let chart = chartOf(book, I('item_iron_ingot'));
        const ore = chart.ins[0].inputs[0].id;
        chart = chartOf(book, I('item_iron_ingot'), { grown: new Set([ore]) });
        const lay = layoutChart(chart);
        expect(lay.words.map(w => w.word).sort()).toEqual(['drops', 'gives', 'gives', 'madeAt']);
        // Iron Ore's three ways each on their band, the Furnace's "made at" on the start's one way.
        expect(new Set(lay.words.map(w => w.pairs[0].join('|'))).size).toBe(lay.words.length);
        wordsSitClear(lay);
        wordsWhereTheyBelong(lay);
        expect(lay.words.every(w => w.x >= lay.box.left && w.x + w.w <= lay.box.right)).toBe(true);
    });

    it('uses: a tool\'s words on its lines to the veins, past the skill marks', () => {
        const lay = layoutChart(chartOf(book, I('item_copper_pickaxe')));
        expect(lay.words.length).toBeGreaterThan(1);
        expect(lay.words.every(w => w.word === 'toolFor' && w.onLine)).toBe(true);
        wordsSitClear(lay);
        wordsWhereTheyBelong(lay);
    });

    it('far sides opened: a line running through a pass carries no word, its word stays clear of the bands it runs onto', () => {
        // A station whose use, the ingot (also a Goblin Chief's drop), opens its other ways in: the Furnace runs through as a pass.
        const ws = threeWaysToIronOre();
        ws.tokens.token_goblin_chief.config.outputs.push({ itemId: 'item_iron_ingot', chance: 10, minQty: 1, maxQty: 1 });
        const book = buildEncyclopedia(ws);
        const start = chartOf(book, T('token_furnace'));
        const ingot = start.outs.find(u => u.node.key === I('item_iron_ingot'));
        const chart = chartOf(book, T('token_furnace'), { far: new Set([ingot.node.id]) });
        const lay = layoutChart(chart);
        const open = findNode(chart, ingot.node.id);
        expect(open.ins.length).toBeGreaterThan(1);
        const pass = open.ins.find(b => b.from?.pass);
        expect(lay.words.find(w => w.id === `${pass.id}^`)).toBeUndefined();
        const makes = lay.words.find(w => w.id === `${ingot.id}^`);
        expect([makes.word, makes.onLine]).toEqual(['makes', true]);
        expect(makes.x + makes.w).toBeLessThanOrEqual(lay.bands.find(b => b.id === `${pass.id}#`).x);
        wordsSitClear(lay);
        wordsWhereTheyBelong(lay);
    });

    it('a tool\'s vein opened: "tool for" on the line that runs above its sources', () => {
        const start = chartOf(book, I('item_copper_pickaxe'));
        const use = start.outs.find(u => u.node.key === T('token_copper_vein'));
        const lay = layoutChart(chartOf(book, I('item_copper_pickaxe'), { far: new Set([use.node.id]) }));
        expect(lay.words.find(w => w.id === `${use.id}^`)).toMatchObject({ word: 'toolFor', onLine: true });
        wordsSitClear(lay);
        wordsWhereTheyBelong(lay);
    });

    it('resting on a box lights the words on its path too', () => {
        let chart = chartOf(book, I('item_iron_ingot'));
        const ore = chart.ins[0].inputs[0].id;
        chart = chartOf(book, I('item_iron_ingot'), { grown: new Set([ore]) });
        const lay = layoutChart(chart);
        const vein = findNode(chart, ore).ins[0];
        expect(litWords(lay, vein.from.id)).toEqual(new Set([`${vein.id}^`]));
        expect(litWords(lay, ore).size).toBe(0);
    });

    it('with no room beside the mark a word rides above it, still clear of everything', () => {
        // Today's old gap: "tool for" and a two-figure mark did not fit side by side.
        const tight = { ...m, gapX: 200 };
        const lay = layoutChart(chartOf(book, I('item_iron_pickaxe')), tight);
        expect(lay.words.some(w => w.overMark)).toBe(true);
        wordsSitClear(lay);
        wordsWhereTheyBelong(lay);
    });

    it('a way in with only its box, its word beside a grow mark with no room: above the mark, inside its band', () => {
        // A forest with no upkeep: "spawns" and the sapling's grow mark share the one line into the tree.
        const ws = withoutGrove(withForest());
        ws.tokens.token_oak_forest.spawner.upkeep = [];
        const forest = buildEncyclopedia(ws);
        // At the gap before times were spelled out, a long grow time leaves no room beside it.
        const lay = layoutChart(chartOf(forest, T('token_oak_tree')), { ...m, gapX: 260 }, () => '59m 59s');
        const spawns = lay.words.find(w => w.word === 'spawns');
        expect(spawns.overMark).toBe(true);
        expect(lay.bands.length).toBeGreaterThan(1);
        wordsSitClear(lay);
        wordsWhereTheyBelong(lay);
    });

    it('at the chart gap a grow time up to 59m 59s leaves room for "spawns" beside it', () => {
        const ws = withForest();
        ws.tokens.token_oak_forest.spawner.upkeep = [];
        const lay = layoutChart(chartOf(buildEncyclopedia(ws), T('token_oak_tree')), m, () => '59m 59s');
        expect(lay.words.find(w => w.word === 'spawns').overMark).toBe(false);
        wordsSitClear(lay);
    });

    describe('the shipped content, every entry with all its lines shown', () => {
        const shipped = encyclopedia();
        const growText = (label) => lengthText((label.through || []).reduce((s, k) => s + (Number(shipped.entryOf(k)?.def?.grows?.afterMs) || 0), 0));
        const charts = () => [...shipped.entries.keys()].map(key => [key, chartOf(shipped, key, { opened: new Set([`${ROOT}<`, `${ROOT}>`]) })]);

        it('every word fits beside its mark at the chart\'s gap, in the widest font: none rides above', () => {
            let count = 0;
            for (const [key, chart] of charts()) {
                const lay = layoutChart(chart, m, growText);
                count += lay.words.length;
                expect(lay.words.filter(w => w.overMark).map(w => `${key}: ${w.word}`)).toEqual([]);
                wordsSitClear(lay);
            }
            expect(count).toBeGreaterThan(500);
        }, 30000); // ⚠️ Every chart of the shipped book, laid out: several seconds on this content.

        it('at the old gap (200 px) they did not: the words that would ride above their marks', () => {
            const old = { ...m, gapX: 200 };
            const riding = charts().flatMap(([, chart]) => layoutChart(chart, old, growText).words.filter(w => w.overMark));
            expect(riding.length).toBeGreaterThan(0);
            expect(new Set(riding.map(w => w.word))).toEqual(expect.objectContaining(new Set(['toolFor'])));
        });

        it('every word and its hover sentence is in the strings file, and reads the same in All caps', () => {
            const used = new Map();
            for (const key of shipped.entries.keys()) {
                for (const w of waysIn(shipped, key)) { const x = wayInWord(shipped, w); if (x) used.set(`${x.word}|${x.tip}`, x); }
                for (const w of waysOut(shipped, key)) { const x = wayOutWord(shipped, key, w); if (x) used.set(`${x.word}|${x.tip}`, x); }
            }
            expect(used.size).toBeGreaterThan(10);
            for (const { word: w, tip: s } of used.values()) {
                expect(typeof en.encyclopedia.line[w], w).toBe('string');
                expect(en.encyclopedia.lineTip[s], s).toMatch(/\{from\}.*\{to\}|\{to\}.*\{from\}/);
            }
            // Lower-case words and spaces only: capitals change nothing but the case.
            for (const text of Object.values(en.encyclopedia.line)) expect(text).toMatch(/^[a-z]+( [a-z]+)*$/);
            // The width kept for a word covers the widest font's capitals (Silkscreen: "tool for" 75 px, "spawns" 67 px at 14).
            expect(wordWidth(en.encyclopedia.line.toolFor)).toBeGreaterThanOrEqual(76 + 4);
            expect(wordWidth(en.encyclopedia.line.spawns)).toBeGreaterThanOrEqual(67 + 4);
        });

        it('every caption on a line is in the strings file: no chart shows a raw key', () => {
            const raw = [];
            let count = 0;
            for (const [key, chart] of charts()) {
                for (const c of layoutChart(chart, m, growText).captions) {
                    count++;
                    if (typeof en.encyclopedia.via[c.words] !== 'string') raw.push(`${key}: encyclopedia.via.${c.words}`);
                }
            }
            expect(count).toBeGreaterThan(90);
            expect(raw).toEqual([]);
        }, 30000);

        it('an Oak Tree comes back from its Oak Stump: the regrow line says so', () => {
            const lay = layoutChart(chartOf(shipped, T('token_oak_tree')), m, growText);
            const regrow = lay.captions.find(c => c.words === 'regrowFrom');
            expect(regrow?.args).toEqual({ stage: 'an Oak Stump' });
            expect(en.encyclopedia.via.regrowFrom.replace('{stage}', regrow.args.stage)).toBe('Regrows from\nan Oak Stump');
        });
    });

    it('the mark and the word both fit at a larger text size too', () => {
        const big = chartMetrics(20);
        const lay = layoutChart(chartOf(book, I('item_copper_pickaxe')), big);
        expect(lay.words.every(w => w.onLine && !w.overMark)).toBe(true);
        expect(markWidth({ req: { level: 15 } }, big) + wordWidth('tool for', big)).toBeLessThan(big.gapX);
    });

});

describe('the view keeps the focus in sight', () => {
    const viewport = { w: 800, h: 600 };

    it('moves nothing when the target already shows', () => {
        expect(keepInSight({ x: 400, y: 300 }, viewport, { left: -100, top: -50, right: 100, bottom: 50 })).toEqual({ x: 400, y: 300 });
    });

    it('moves only as far as needed to bring it in', () => {
        const next = keepInSight({ x: 400, y: 300 }, viewport, { left: 300, top: -50, right: 600, bottom: 50 });
        expect(next).toEqual({ x: 800 - 24 - 600, y: 300 });
    });

    it('too big to show whole: the focus stays in, with the side it grew toward', () => {
        const focus = { left: -1300, top: -30, right: -1100, bottom: 30 };
        const grewLeft = { left: -2400, top: -30, right: -1100, bottom: 30 };
        expect(keepInSight({ x: 400, y: 300 }, viewport, grewLeft, focus).x + focus.right).toBe(800 - 24);
        const tall = { left: -100, top: -900, right: 100, bottom: 900 };
        const mid = { left: -100, top: -30, right: 100, bottom: 30 };
        expect(keepInSight({ x: 400, y: 0 }, viewport, tall, mid).y).toBe(300);
    });

    it('centres a box, and a drag can never lose the chart', () => {
        expect(centreOn(viewport, { left: -100, top: -32, right: 100, bottom: 32 })).toEqual({ x: 400, y: 300 });
        const box = { left: -500, top: -200, right: 500, bottom: 200 };
        expect(clampPan({ x: 5000, y: -5000 }, viewport, box, 96)).toEqual({ x: 800 - 96 + 500, y: 96 - 200 });
    });
});

describe('the shipped content', () => {
    const book = encyclopedia();

    it('Iron Ingot: smelted at any Smithing station, a Smithing Station of all five (their old kinds narrow nothing)', () => {
        const ways = waysIn(book, I('item_iron_ingot'));
        const type = entryOfKey(book, ways[0].from);
        expect(type).toMatchObject({ kind: STATIONS, name: 'Smithing Station' });
        expect([...type.members].sort()).toEqual([
            T('token_furnace'), T('token_grand_forge'), T('token_iron_smithy'), T('token_master_smithy'), T('token_smiths_row')
        ]);
        expect(ways[0].inputs.map(i => i.key).sort()).toEqual([I('item_coal'), I('item_iron_ore')]);
        expect(ways.filter(w => w.how === HOW.CRAFT)).toHaveLength(1);
        expect(wayInRequirement(book, ways[0])).toMatchObject({ skill: 'smithing', level: 20 });
        expect(ways.map(w => w.from)).toEqual(expect.arrayContaining([T('token_fire_elemental_chief')]));
    });

    it('the Iron Smithy is built on a Stone Foundation; an Oak Forest on Farmland', () => {
        expect(waysIn(book, T('token_iron_smithy')).find(w => w.recipe)?.from).toBe(T('token_stone_foundation'));
        expect(waysIn(book, T('token_oak_forest')).find(w => w.recipe)?.from).toBe(T('token_farmland'));
    });

    it('an Oak Tree: planted whole by the Oak Forest, or grown back from its stump for free; no stump box', () => {
        const ways = waysIn(book, T('token_oak_tree'));
        expect(ways.some(w => isGrowingStage(book, w.from ?? ''))).toBe(false);
        const planted = ways.find(w => w.from === T('token_oak_forest'));
        expect(planted).toBeTruthy();
        expect(planted.through ?? []).toEqual([]);
        expect(ways.find(w => w.regrow)?.inputs.map(i => i.key)).toEqual([]);
    });

    it('Iron Ore: its vein first', () => {
        expect(waysIn(book, I('item_iron_ore'))[0].from).toBe(T('token_iron_ore_vein'));
    });

    it('every word a box-less way or a one-off start shows is in the strings file', () => {
        const words = new Set();
        for (const key of book.entries.keys()) {
            for (const w of waysIn(book, key)) if (w.caption) words.add(w.caption);
            for (const w of oneOffWays(book, key)) words.add(w);
        }
        expect([...words].filter(w => typeof en.encyclopedia.via[w] !== 'string')).toEqual([]);
        expect(en.encyclopedia.kindOne[STATIONS]).toBe('Station');
    });
});

describe('the fixture world stays as the tests assume', () => {
    it('has the Smithy built on a Foundation and the Iron Cache as a one-off find', () => {
        const book = buildEncyclopedia(withIronCache());
        expect(book.sourcesOf(I('item_iron_ore')).find(r => r.via === T('token_iron_cache'))?.oneOff).toBe(true);
        expect(buildEncyclopedia(ledgerContent()).sourcesOf(R('recipe_build_smithy'))[0].how).toBe(HOW.BUILD);
        expect(KIND.ITEM).toBe('items');
    });
});
