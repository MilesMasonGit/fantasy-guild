import { describe, it, expect, beforeEach, beforeAll, afterAll, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import { rollChestDrop } from '../systems/board/TreasureChests.js';
import { chestChanceOf as shippedChance } from '../systems/board/chestChance.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ItemRateTracker } from '../systems/inventory/ItemRateTracker.js';
import { applyItemUse, rollChest, ROLL_EACH_UP_TO } from '../systems/inventory/ItemUse.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { auditContent } from '../systems/core/ContentAudit.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems, ITEMS } from '../config/registries/itemRegistry.js';
import { hasUse } from '../config/registries/itemUse.js';
import { chestOf, chestItemFor, chestFindings, chestEntryShares } from '../config/registries/chestTables.js';
import { isSkillId } from '../config/registries/skillRegistry.js';
import { validatePack } from '../../cms/src/engine/changePacks.js';
import { gameRuleFindings } from '../../cms/src/engine/ledgerReport.js';
import { buildWorld, HOW, itemKey } from '../systems/progression/ledger/engine.js';
import { ledgerContent } from './fixtures/ledgerWorld.js';
import { buildEncyclopedia } from '../ui/components/encyclopedia/encyclopediaModel.js';
import { resetMatTuning } from '../config/matTuning.js';
import { withoutShippedPerks } from './fixtures/noPerks.js';

withoutShippedPerks();

/** The hero's chest chance, as the specials phase will give it: set per test, 0 as shipped. */
const reader = vi.hoisted(() => ({ chance: 0, calls: [] }));
vi.mock('../systems/board/chestChance.js', async (importOriginal) => {
    const real = await importOriginal();
    return {
        ...real,
        chestChanceOf: (...args) => { reader.calls.push(args); return reader.chance; },
        realChestChanceOf: real.chestChanceOf
    };
});
vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The Treasure Chest (brief 1130 S4): a chance a finished cycle drops its skill's chest item, the
 * chance the hero's (a scroll special, 0 for every hero until it exists); Use from the Bank opens
 * one for a roll on its chest table, one entry by weight as a Rare Loot table picks, paid into the
 * Bank as any Use is. A skill with no chest drops nothing; a chest with no table has no Use.
 *
 * ⚠️ The bench's work check: a cycle with no chest chance draws nothing more and lands nothing more.
 */

const ORE = 'tc_ore';
const GEM = 'tc_gem';
const PEARL = 'tc_pearl';
const CHEST = 'tc_mining_chest';
const item = (id, name, extra = {}) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1, ...extra
});
/** Gem 3 to Pearl 1; a Pearl comes 2 to 3 at a time. */
const MINING_TABLE = {
    skill: 'mining',
    entries: [{ itemId: GEM, weight: 3, minQty: 1, maxQty: 1 }, { itemId: PEARL, weight: 1, minQty: 2, maxQty: 3 }]
};
registerItems({
    [ORE]: item(ORE, 'Test Ore'),
    [GEM]: item(GEM, 'Test Gem'),
    [PEARL]: item(PEARL, 'Test Pearl'),
    [CHEST]: item(CHEST, 'Mining Chest', { chest: MINING_TABLE }),
    tc_forestry_chest: item('tc_forestry_chest', 'Forestry Chest', { chest: { skill: 'forestry', entries: [{ itemId: GEM, weight: 1 }] } }),
    tc_fill: item('tc_fill', 'Test Filler')
});

const vein = (id, skill) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature',
    tags: ['TcOre'], requiresHero: true,
    config: { skill, skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [{ itemId: ORE, chance: 100, minQty: 1, maxQty: 1 }] }
});
registerTokenTypes({
    tc_vein: vein('tc_vein', 'mining'),
    tc_fishless: vein('tc_fishless', 'fishing')
});

function hero(id, skills) {
    const out = {};
    for (const [s, level] of Object.entries(skills)) out[s] = { level, xp: 0 };
    return { id, name: id, status: 'idle', level: 10, skills: out, hp: { current: 100, max: 100 } };
}

const VEIN = { x: 800, y: 500 };
const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };

/** A fresh mat with `heroId` working a `typeId` vein; the cycles it finished and Math.random's draws over `ms`. */
function work(typeId, ms = 3200, heroId = 'miner') {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    TileModifiers.clearAll();
    BoardRunner.init();
    GameState.state.heroes = [hero(heroId, { mining: 10, fishing: 10 })];
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    expect(Placement.placeTokenAt(instance, VEIN)?.success).not.toBe(false);
    TileModifiers.rebuildAround([instance]);
    Orders.orderAt(heroId, VEIN);
    let cycles = 0;
    const off = EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (e) => { if (e.instanceId === instance.id) cycles += 1; });
    const spy = vi.spyOn(Math, 'random');
    run(ms);
    const draws = spy.mock.calls.length;
    spy.mockRestore();
    off();
    return { instance, cycles, draws };
}

beforeAll(() => { Flags.init(); TimedChanges.init(); });
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    reader.chance = 0;
    reader.calls = [];
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    ItemRateTracker.clearAll();
    GameState.state.inventory.items = {};
    GameState.state.board.sprites = [];
});
afterEach(() => vi.restoreAllMocks());

describe('a chest, as authored', () => {
    it('reads its skill and its table; no skill or no usable entry is no chest', () => {
        expect(chestOf(ITEMS[CHEST])).toMatchObject({ skill: 'mining', total: 4 });
        expect(chestOf(ITEMS[CHEST]).entries).toEqual([
            { itemId: GEM, weight: 3, minQty: 1, maxQty: 1 },
            { itemId: PEARL, weight: 1, minQty: 2, maxQty: 3 }
        ]);
        expect(chestOf(ITEMS[ORE])).toBeNull();
        expect(chestOf({ chest: { entries: MINING_TABLE.entries } })).toBeNull();
        expect(chestOf({ chest: { skill: 'mining', entries: [] } })).toBeNull();
        expect(chestOf({ chest: { skill: 'mining', entries: [{ itemId: GEM, weight: 0 }, { itemId: '', weight: 2 }] } })).toBeNull();
        expect(chestEntryShares(chestOf(ITEMS[CHEST])).map(({ entry, share }) => [entry.itemId, share])).toEqual([[GEM, 0.75], [PEARL, 0.25]]);
    });

    it('a skill\'s chest is the first usable one naming it; a skill with none has none', () => {
        expect(chestItemFor(ITEMS, 'mining')).toBe(CHEST);
        expect(chestItemFor(ITEMS, 'forestry')).toBe('tc_forestry_chest');
        expect(chestItemFor(ITEMS, 'fishing')).toBeNull();
        expect(chestItemFor({ a: { id: 'a', chest: { skill: 'fishing', entries: [] } } }, 'fishing')).toBeNull();
    });

    it('a chest can be used from the Bank; an item with a chest and no table cannot', () => {
        expect(hasUse(ITEMS[CHEST])).toBe(true);
        expect(hasUse({ id: 'x', chest: { skill: 'mining', entries: [] } })).toBe(false);
    });
});

describe('⚠️ no chance, no draw and no drop', () => {
    it('the shipped reader gives a hero with no Treasure Find, or no hero, 0', () => {
        expect(shippedChance).toBeTypeOf('function');
        return import('../systems/board/chestChance.js').then((m) => {
            expect(m.realChestChanceOf('miner', 'mining', 'anything')).toBe(0);
        });
    });

    it('a cycle asks the reader with its hero, its skill and its Token (never null)', () => {
        const { instance, cycles } = work('tc_vein');
        expect(cycles).toBe(3);
        expect(reader.calls).toHaveLength(3);
        expect(reader.calls[0]).toEqual(['miner', 'mining', instance.id]);
    });

    it('at 0 nothing is drawn for it and no chest lands; a chance with no chest for the skill draws nothing either', () => {
        const none = work('tc_vein');
        expect(SpriteLayer.countOnBoard(CHEST)).toBe(0);
        reader.chance = 50;
        const noChest = work('tc_fishless');
        expect(noChest.cycles).toBe(3);
        expect(SpriteLayer.countOnBoard(CHEST)).toBe(0);
        expect(noChest.draws).toBe(none.draws);
        // A chance between 0 and 100 draws once a cycle (this one never hits, so no loot lands to
        // move the stream): the guard is what keeps 0 at none.
        reader.chance = 1e-9;
        const faint = work('tc_vein');
        expect(SpriteLayer.countOnBoard(CHEST)).toBe(0);
        expect(faint.draws).toBe(none.draws + 3);
    });

    it('rollChestDrop at 0 never touches the random', () => {
        const random = vi.fn(() => 0);
        expect(rollChestDrop(1, 'miner', 'mining', random)).toBeNull();
        expect(random).not.toHaveBeenCalled();
    });
});

describe('a chance drops the skill\'s chest', () => {
    it('at 100 every cycle lands one of the right skill\'s chest beside the Token, and rolls no draw for it', () => {
        reader.chance = 100;
        const sure = work('tc_vein');
        expect(sure.cycles).toBe(3);
        expect(SpriteLayer.countOnBoard(CHEST)).toBe(3);
        expect(SpriteLayer.countOnBoard('tc_forestry_chest')).toBe(0);
        expect(SpriteLayer.countOnBoard(ORE)).toBe(3);
        const random = vi.fn(() => 0.99);
        expect(rollChestDrop(1, 'miner', 'mining', random)).toEqual({ itemId: CHEST, chance: 100 });
        expect(random).not.toHaveBeenCalled();
    });

    it('rolls at its chance: a hit under it, a miss over it', () => {
        reader.chance = 25;
        expect(rollChestDrop(1, 'miner', 'mining', () => 0.2)).toEqual({ itemId: CHEST, chance: 25 });
        expect(rollChestDrop(1, 'miner', 'mining', () => 0.3)).toBeNull();
        expect(rollChestDrop(1, 'miner', 'forestry', () => 0.2)).toEqual({ itemId: 'tc_forestry_chest', chance: 25 });
    });
});

describe('Use opens a chest for a roll on its table', () => {
    it('one entry by weight a chest, its amount over its range, on the random given', () => {
        const table = chestOf(ITEMS[CHEST]);
        expect([...rollChest(table, 1, () => 0.5)]).toEqual([[GEM, 1]]);
        // A Pearl: the pick past three quarters, then 2 + floor(0.9 * 2) = 3.
        const draws = [0.9, 0.9];
        expect([...rollChest(table, 1, () => draws.shift())]).toEqual([[PEARL, 3]]);
        expect([...rollChest(table, 0, () => 0.5)]).toEqual([]);
    });

    it('past the roll-each limit, each entry pays its expected share made whole by chance', () => {
        const table = chestOf(ITEMS[CHEST]);
        const n = ROLL_EACH_UP_TO * 4;
        const got = rollChest(table, n, () => 0);
        expect(got.get(GEM)).toBe(n * 0.75);
        expect(got.get(PEARL)).toBe(n * 0.25 * 2.5);
    });

    it('removes the chests used and pays the rolls into the Bank', () => {
        InventoryManager.addItem(CHEST, 3);
        const result = applyItemUse(CHEST, 2);
        expect(result).toMatchObject({ itemId: CHEST, used: 2, waiting: [] });
        expect(InventoryManager.getItemCount(CHEST)).toBe(1);
        const paid = Object.fromEntries(result.paid.map(p => [p.itemId, p.quantity]));
        expect(Object.keys(paid).every(id => id === GEM || id === PEARL)).toBe(true);
        expect((paid[GEM] || 0) + (paid[PEARL] || 0)).toBeGreaterThanOrEqual(2);
        expect(InventoryManager.getItemCount(GEM)).toBe(paid[GEM] || 0);
        expect(InventoryManager.getItemCount(PEARL)).toBe(paid[PEARL] || 0);
    });

    it('a full Bank loses nothing: what has no room waits on the mat as loot', () => {
        GameState.state.inventory.maxSlots = 2;
        InventoryManager.addItem(CHEST, 2);
        InventoryManager.addItem('tc_fill', 1);
        vi.spyOn(Math, 'random').mockReturnValue(0.1);
        const result = applyItemUse(CHEST, 1);
        expect(result.paid).toEqual([{ itemId: GEM, quantity: 1 }]);
        expect(result.waiting).toEqual([{ itemId: GEM, quantity: 1 }]);
        expect(InventoryManager.getItemCount(CHEST)).toBe(1);
        expect(SpriteLayer.countOnBoard(GEM)).toBe(1);
    });

    it('a chest with no table, or none in the Bank, opens nothing', () => {
        registerItems({ tc_empty_chest: item('tc_empty_chest', 'Empty Chest', { chest: { skill: 'mining', entries: [] } }) });
        InventoryManager.addItem('tc_empty_chest', 1);
        expect(applyItemUse('tc_empty_chest', 1)).toBeNull();
        expect(InventoryManager.getItemCount('tc_empty_chest')).toBe(1);
        expect(applyItemUse(CHEST, 1)).toBeNull();
    });
});

describe('the boot audit, the pack check and the CMS ledger refuse a broken chest', () => {
    const broken = {
        tc_gem: item(GEM, 'Test Gem'),
        tc_bare: item('tc_bare', 'Bare Chest', { chest: { skill: 'mining', entries: [] } }),
        tc_ghost: item('tc_ghost', 'Ghost Chest', { chest: { skill: 'forestry', entries: [{ itemId: 'tc_missing', weight: 1 }] } }),
        tc_nowhere: item('tc_nowhere', 'Nowhere Chest', { chest: { skill: 'sailing', entries: [{ itemId: GEM, weight: 1 }] } }),
        tc_first: item('tc_first', 'First Chest', { chest: { skill: 'mining', entries: [{ itemId: GEM, weight: 1 }] } }),
        tc_second: item('tc_second', 'Second Chest', { chest: { skill: 'mining', entries: [{ itemId: GEM, weight: 1 }] } })
    };

    it('names a chest with no table, an unknown item, an unknown skill and a second chest for a skill', () => {
        const found = chestFindings({ items: broken, isSkill: isSkillId });
        const by = (id) => found.filter(f => f.entityId === id).map(f => f.message).join(' | ');
        expect(by('tc_bare')).toMatch(/no table/);
        expect(by('tc_ghost')).toMatch(/"tc_missing", which is not an item/);
        expect(by('tc_nowhere')).toMatch(/"sailing", which is not a skill/);
        expect(by('tc_second')).toMatch(/second Treasure Chest for mining \(after "tc_first"\)/);
        expect(by('tc_first')).toBe('');
        expect(chestFindings({ items: { a: item('a', 'A', { chest: { skill: 'mining', entries: [{ itemId: 'zz', weight: 1 }] } }) }, checkItems: false })).toEqual([]);
    });

    it('the boot audit says it', () => {
        registerItems({ tc_bare_boot: item('tc_bare_boot', 'Bare Boot Chest', { chest: { skill: 'mining', entries: [{ itemId: 'tc_missing_boot', weight: 1 }] } }) });
        const lines = auditContent().filter(f => f.where === 'Item "tc_bare_boot"').map(f => f.what);
        expect(lines.join(' | ')).toMatch(/"tc_missing_boot", which is not an item/);
    });

    it('the pack check refuses a chest with no table; the ledger blocks one naming an unknown item', () => {
        const pack = (value) => ({
            format: 'fantasy-guild-change-pack', version: 1, id: 'tc-pack', createdAt: '2026-12-03T00:00:00Z', asked: 'a chest',
            entries: [{ op: 'create', kind: 'item', id: 'tc_bare', note: 'a chest', value }]
        });
        const refused = validatePack(pack({ ...broken.tc_bare }));
        expect(refused.ok).toBe(false);
        expect(refused.errors.join(' ')).toMatch(/tc_bare.*no table/);
        expect(validatePack(pack({ ...broken.tc_first, id: 'tc_bare' }))).toEqual({ ok: true });
        const blocks = gameRuleFindings({ items: broken, tokens: {}, effects: {}, recipePools: {} });
        expect(blocks.filter(f => f.severity === 'block').map(f => f.message).join(' | ')).toMatch(/"tc_missing", which is not an item/);
    });
});

describe('the ledger and the Encyclopedia read a chest as a Use', () => {
    it('one Use rule: the chest spent, each entry at its share of the openings', () => {
        const c = ledgerContent();
        c.items[CHEST] = { id: CHEST, name: 'Mining Chest', type: 'material', chest: structuredClone(MINING_TABLE) };
        c.items[GEM] = { id: GEM, name: 'Test Gem', type: 'material' };
        c.items[PEARL] = { id: PEARL, name: 'Test Pearl', type: 'material' };
        const rule = buildWorld(c).rules.find(r => r.how === HOW.USE && r.via === itemKey(CHEST));
        expect(rule).toMatchObject({ id: `use:${CHEST}`, inputs: [{ key: itemKey(CHEST), quantity: 1 }], cycleMs: 0 });
        expect(rule.gives.map(g => [g.key, g.chance, g.min, g.max])).toEqual([[itemKey(GEM), 0.75, 1, 1], [itemKey(PEARL), 0.25, 2, 3]]);
        // The Encyclopedia: a Pearl's way in is using the chest, the chest's way out each find.
        const book = buildEncyclopedia(c);
        expect(book.sourcesOf(itemKey(PEARL))).toEqual([expect.objectContaining({ how: HOW.USE, via: itemKey(CHEST), chance: 0.25, min: 2, max: 3 })]);
        expect(book.givesOf(itemKey(CHEST)).map(g => [g.how, g.key])).toEqual([[HOW.USE, itemKey(GEM)], [HOW.USE, itemKey(PEARL)]]);
    });
});
