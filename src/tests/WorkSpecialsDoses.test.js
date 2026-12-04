import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as LoadoutMoments from '../systems/board/LoadoutMoments.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as WorkCheck from '../systems/board/WorkCheck.js';
import * as Fishing from '../systems/board/Fishing.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { marksFor } from '../ui/components/board/dragHints.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getGlobalAggregator } from '../systems/effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerTokenTypes, tokenStartingUses, getTokenType } from '../config/registries/tokenRegistry.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { heldOf, overreachOf, walkFactorOf } from '../systems/hero/doseSpecials.js';
import { SCROLL_CYCLES, DRINK_CYCLES } from '../config/loopConstants.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * ⭐ The standing work specials (brief 1130 S2): Overreach and Swift Feet are read between cycles,
 * where no dose effect is on the hero, so a work dose counts while it **stands**: cycles left, or one
 * in the Bank; in its last cycle its effect is on the hero for that cycle and read there
 * (`hero/doseSpecials.js`). Overreach opens a task up to N levels above the hero's own (the level
 * gate, fish too); Swift Feet multiplies a plain walk. Neither draws, and with neither every answer
 * is the one the game gave before.
 */

const onWork = (effectId, skill = null) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'WORK_START', scope: 'self', ...(skill ? { skill } : {}) },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
const provides = (type, value, category = null) => ({
    ...makeStatement(KEYWORD.PROVIDES), payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) }, to: null
});

registerEffects({
    ws_fx_reach: { id: 'ws_fx_reach', name: 'Reaching', statements: [provides(EFFECT_TYPES.OVERREACH, 8, 'mining')] },
    ws_fx_scroll_reach: { id: 'ws_fx_scroll_reach', name: 'Scroll of Reach', statements: [onWork('ws_fx_reach', 'mining')] },
    ws_fx_drink_reach: { id: 'ws_fx_drink_reach', name: 'Reach Drink', statements: [onWork('ws_fx_reach')] },
    ws_fx_ring_reach: { id: 'ws_fx_ring_reach', name: 'Ring of Reach', statements: [provides(EFFECT_TYPES.OVERREACH, 3, 'mining')] },
    ws_fx_fish_reach: { id: 'ws_fx_fish_reach', name: 'Fish Reach', statements: [provides(EFFECT_TYPES.OVERREACH, 8, 'fishing')] },
    ws_fx_scroll_fish: { id: 'ws_fx_scroll_fish', name: 'Scroll of Angling', statements: [onWork('ws_fx_fish_reach', 'fishing')] },
    ws_fx_swift: { id: 'ws_fx_swift', name: 'Swift', statements: [provides(EFFECT_TYPES.WALK_SPEED, 200)] },
    ws_fx_drink_swift: { id: 'ws_fx_drink_swift', name: 'Swift Drink', statements: [onWork('ws_fx_swift')] }
});

const item = (id, equipSlot, effectId, extra = {}) => ({
    id, name: id, equipSlot, stackable: true, ...(effectId ? { effects: [{ effectId }] } : {}), ...extra
});
registerItems({
    ws_ore: { id: 'ws_ore', name: 'WS Ore', stackable: true },
    ws_fish_low: { id: 'ws_fish_low', name: 'Low Fish', type: 'food', stackable: true, fish: { level: 1, cycleMs: 1000, bait: 0 } },
    ws_fish_high: { id: 'ws_fish_high', name: 'High Fish', type: 'food', stackable: true, fish: { level: 15, cycleMs: 1000, bait: 0 } },
    ws_trap: { id: 'ws_trap', name: 'WS Trap', type: 'tool', equipSlot: 'hand', tool: { kind: 'fishing_trap', tier: 1 } },
    ws_scroll_reach: item('ws_scroll_reach', 'scroll', 'ws_fx_scroll_reach', { type: 'scroll' }),
    ws_scroll_fish: item('ws_scroll_fish', 'scroll', 'ws_fx_scroll_fish', { type: 'scroll' }),
    ws_drink_reach: item('ws_drink_reach', 'drink', 'ws_fx_drink_reach'),
    ws_drink_swift: item('ws_drink_swift', 'drink', 'ws_fx_drink_swift'),
    ws_ring_reach: item('ws_ring_reach', 'trinket', 'ws_fx_ring_reach', { stackable: false })
});

const node = (id, skill, level) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: true,
    config: { skill, skillRequired: level, cycleTimeMs: 1000, xp: 10, inputs: [], outputs: [{ itemId: 'ws_ore', chance: 100, minQty: 1, maxQty: 1 }] }
});
registerTokenTypes({
    ws_vein_18: node('ws_vein_18', 'mining', 18),
    ws_vein_19: node('ws_vein_19', 'mining', 19),
    ws_tree_18: node('ws_tree_18', 'forestry', 18),
    ws_pond: {
        id: 'ws_pond', name: 'WS Pond', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: true,
        config: { skill: 'fishing', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] },
        catchPools: [{ tool: 'fishing_trap', bait: null, catches: [{ itemId: 'ws_fish_low', weight: 1 }, { itemId: 'ws_fish_high', weight: 1 }] }]
    },
    ws_deep_pond: {
        id: 'ws_deep_pond', name: 'WS Deep Pond', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', requiresHero: true,
        config: { skill: 'fishing', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] },
        catchPools: [{ tool: 'fishing_trap', bait: null, catches: [{ itemId: 'ws_fish_high', weight: 1 }] }]
    }
});

const AT = { x: 400, y: 400 };

function makeHero(id, level = 10) {
    const h = generateHero({ name: id });
    h.id = id;
    h.status = 'idle';
    h.hp = { current: 100, max: 100 };
    for (const s of getAllSkillIds()) h.skills[s] = { level, xp: 0 };
    h.equipment = Array(9).fill(null);
    h.aggregator = new ModifierAggregator(h.id);
    return h;
}

let hero;
let completions;
let offs = [];

function place(typeId, at = AT) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, at);
    TileModifiers.rebuildAround([instance]);
    return instance;
}
const config = (instance) => getTokenType(instance.typeId).config;
const step = (n = 1) => { for (let i = 0; i < n; i++) BoardRunner.tick(100); };

beforeEach(() => {
    offs.forEach(off => off());
    completions = [];
    offs = [EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => completions.push(p))];
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.init();
    LoadoutMoments.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    getGlobalAggregator().clearAll();
    hero = makeHero('ws_hero');
    GameState.state.heroes = [hero];
    GameState.state.inventory.maxSlots = 50;
});

describe('⭐ Overreach: a level-10 hero works a level-18 node', () => {
    it('with an Overreach 8 scroll standing (one in the Bank) the level gate passes; without it, the hero is short', () => {
        const vein = place('ws_vein_18');
        expect(WorkCheck.heroReason(hero.id, config(vein), vein)).toBe(ALERT.ACCESS);
        hero.equipment[0] = 'ws_scroll_reach';
        expect(WorkCheck.heroReason(hero.id, config(vein), vein)).toBe(ALERT.ACCESS);
        InventoryManager.addItem('ws_scroll_reach', 1);
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(8);
        expect(WorkCheck.heroReason(hero.id, config(vein), vein)).toBeNull();
        // Nine levels above is past it.
        const deeper = place('ws_vein_19', { x: 900, y: 400 });
        expect(WorkCheck.heroReason(hero.id, config(deeper), deeper)).toBe(ALERT.ACCESS);
    });

    it('cycles left stand too, with none in the Bank', () => {
        const vein = place('ws_vein_18');
        hero.equipment[0] = 'ws_scroll_reach';
        hero.drinkCycles = { ws_scroll_reach: 3 };
        expect(WorkCheck.skillFailure(hero.id, config(vein), vein.id)).toBeNull();
        hero.drinkCycles = { ws_scroll_reach: 0 };
        expect(WorkCheck.skillFailure(hero.id, config(vein), vein.id)).toBe('LEVEL');
    });

    it('in the game: the hero reads the scroll and works the node, its cycles counted on the dose', () => {
        hero.equipment[0] = 'ws_scroll_reach';
        InventoryManager.addItem('ws_scroll_reach', 2);
        const vein = place('ws_vein_18');
        Orders.orderAt(hero.id, AT);
        step(40);
        expect(completions.filter(c => c.instanceId === vein.id).length).toBeGreaterThanOrEqual(3);
        expect(InventoryManager.getItemCount('ws_scroll_reach')).toBe(1);
        expect(hero.drinkCycles.ws_scroll_reach).toBe(SCROLL_CYCLES - completions.length - (vein.cycleElapsedMs > 0 ? 1 : 0));
        expect(hero.skills.mining.xp).toBeGreaterThan(0);
    });

    it('without one, the same order works nothing', () => {
        const vein = place('ws_vein_18');
        Orders.orderAt(hero.id, AT);
        step(40);
        expect(completions).toEqual([]);
        expect(vein.cycleElapsedMs || 0).toBe(0);
    });

    it('narrowed to Mining, it opens no Forestry task', () => {
        hero.equipment[0] = 'ws_scroll_reach';
        InventoryManager.addItem('ws_scroll_reach', 1);
        const tree = place('ws_tree_18');
        expect(overreachOf(hero.id, 'forestry', tree.id)).toBe(0);
        expect(WorkCheck.heroReason(hero.id, config(tree), tree)).toBe(ALERT.ACCESS);
    });

    it('a drink gives it the same way, and worn gear and a Guild Hall star add up with it', () => {
        const vein = place('ws_vein_18');
        hero.equipment[0] = 'ws_drink_reach';
        InventoryManager.addItem('ws_drink_reach', 1);
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(8);
        hero.equipment[0] = null;
        hero.equipment[1] = 'ws_ring_reach';
        InventoryManager.addItem('ws_ring_reach', 1);
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(3);
        getGlobalAggregator().addModifier({ source: 'guild:ws_star', type: EFFECT_TYPES.OVERREACH, bucket: 'flat', value: 5, target: { category: 'mining' } });
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(8);
        expect(WorkCheck.heroReason(hero.id, config(vein), vein)).toBeNull();
        hero.equipment[0] = 'ws_scroll_reach';
        InventoryManager.addItem('ws_scroll_reach', 1);
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(16);
    });

    it('the drag hint passes the hero it lets work', () => {
        const vein = place('ws_vein_18');
        expect(marksFor(hero.id, vein).skill).toMatchObject({ level: 10, pass: false });
        hero.equipment[0] = 'ws_scroll_reach';
        InventoryManager.addItem('ws_scroll_reach', 1);
        expect(marksFor(hero.id, vein).skill).toMatchObject({ level: 10, pass: true });
    });
});

describe('⚠️ the dose\'s last cycle: never stopped mid-cycle', () => {
    it('with one cycle left and none in the Bank, the hero finishes that cycle, then lets go', () => {
        hero.equipment[0] = 'ws_scroll_reach';
        hero.drinkCycles = { ws_scroll_reach: 1 };
        const vein = place('ws_vein_18');
        Orders.orderAt(hero.id, AT);
        const gates = [];
        for (let i = 0; i < 30 && completions.length === 0; i++) {
            step();
            if (vein.cycleElapsedMs > 0) gates.push(WorkCheck.heroReason(hero.id, config(vein), vein));
        }
        expect(completions).toHaveLength(1);
        expect(hero.drinkCycles.ws_scroll_reach).toBe(0);
        // Every tick of the cycle under way passed the gate: its effect was on the hero for it.
        expect(gates.length).toBeGreaterThan(0);
        expect(gates.every(g => g === null)).toBe(true);
        step(30);
        expect(completions).toHaveLength(1);
        expect(WorkCheck.heroReason(hero.id, config(vein), vein)).toBe(ALERT.ACCESS);
    });

    it('a dose\'s effect on the hero counts once, never again as standing', () => {
        hero.equipment[0] = 'ws_scroll_reach';
        InventoryManager.addItem('ws_scroll_reach', 5);
        const vein = place('ws_vein_18');
        Orders.orderAt(hero.id, AT);
        step(3);
        expect(hero.effects.some(e => e.effectId === 'ws_fx_reach')).toBe(true);
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(8);
        // At another Token its effect bound to this cycle is not on, so the standing dose counts instead.
        expect(overreachOf(hero.id, 'mining', null)).toBe(8);
    });
});

describe('⭐ Overreach reaches fish', () => {
    function fisher() {
        hero.equipment[0] = 'ws_trap';
        InventoryManager.addItem('ws_trap', 1);
    }

    it('a fish above the hero\'s level is caught once Overreach covers it', () => {
        fisher();
        const deep = place('ws_deep_pond');
        const def = getTokenType('ws_deep_pond');
        expect(Fishing.levelNeededOf(def, hero.id, deep)).toBe(15);
        hero.equipment[1] = 'ws_scroll_fish';
        InventoryManager.addItem('ws_scroll_fish', 1);
        expect(Fishing.levelNeededOf(def, hero.id, deep)).toBeNull();
        expect(Fishing.fishingOf(def, hero.id, deep).catches.map(c => c.itemId)).toEqual(['ws_fish_high']);
    });

    it('it widens the fish a hero may land where some were already open', () => {
        fisher();
        const pond = place('ws_pond');
        const def = getTokenType('ws_pond');
        expect(Fishing.fishingOf(def, hero.id, pond).catches.map(c => c.itemId)).toEqual(['ws_fish_low']);
        hero.equipment[1] = 'ws_scroll_fish';
        InventoryManager.addItem('ws_scroll_fish', 1);
        expect(Fishing.fishingOf(def, hero.id, pond).catches.map(c => c.itemId)).toEqual(['ws_fish_low', 'ws_fish_high']);
    });
});

describe('⚠️ without it, nothing changes and nothing is drawn', () => {
    it('reads 0, draws nothing, and the gate answers as before', () => {
        const vein = place('ws_vein_18');
        const spy = vi.spyOn(Math, 'random');
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(0);
        expect(walkFactorOf(hero.id)).toBe(1);
        expect(heldOf(hero.id, EFFECT_TYPES.OVERREACH, 'mining', vein.id)).toBe(0);
        expect(WorkCheck.skillFailure(hero.id, config(vein), vein.id)).toBe('LEVEL');
        expect(spy).not.toHaveBeenCalled();
        spy.mockRestore();
    });

    it('a hero who qualifies never reads it', () => {
        const vein = place('ws_vein_18');
        hero.equipment[0] = 'ws_scroll_reach';
        InventoryManager.addItem('ws_scroll_reach', 1);
        // The reader looks at the dose's count as it weighs the scroll: count those looks.
        let looks = 0;
        Object.defineProperty(hero, 'drinkCycles', { configurable: true, get: () => { looks += 1; return {}; } });
        hero.skills.mining.level = 20;
        expect(WorkCheck.skillFailure(hero.id, config(vein), vein.id)).toBeNull();
        expect(looks).toBe(0);
        hero.skills.mining.level = 10;
        expect(WorkCheck.skillFailure(hero.id, config(vein), vein.id)).toBeNull();
        expect(looks).toBeGreaterThan(0);
    });

    it('the quick no (no content gives it) sees an effect registered after it answered', () => {
        // No fixture of this file gives Treasure Find: the quick no answers first.
        expect(heldOf(hero.id, EFFECT_TYPES.TREASURE_FIND, 'mining', null)).toBe(0);
        registerEffects({ ws_fx_late_find: { id: 'ws_fx_late_find', name: 'Late Find', statements: [provides(EFFECT_TYPES.TREASURE_FIND, 7, 'mining')] } });
        registerItems({ ws_late_ring: item('ws_late_ring', 'trinket', 'ws_fx_late_find', { stackable: false }) });
        hero.equipment[1] = 'ws_late_ring';
        InventoryManager.addItem('ws_late_ring', 1);
        expect(heldOf(hero.id, EFFECT_TYPES.TREASURE_FIND, 'mining', null)).toBe(7);
    });

    it('a level that falls short with no Overreach falls short by the same answer, whatever is carried', () => {
        hero.equipment[0] = 'ws_drink_swift';
        InventoryManager.addItem('ws_drink_swift', 3);
        const vein = place('ws_vein_18');
        expect(WorkCheck.heroReason(hero.id, config(vein), vein)).toBe(ALERT.ACCESS);
        expect(overreachOf(hero.id, 'mining', vein.id)).toBe(0);
    });
});

describe('⭐ Swift Feet: a hero walks three times as fast', () => {
    const SPEED = 120;
    beforeEach(() => {
        BoardState.setInstantArrival(false);
        resetMatTuning();
        setMatTuning('walkSpeed', SPEED);
        setMatTuning('potterRadius', 0);
        for (const t of BoardState.tokens()) BoardState.removeToken(t.id);
        hero.skills.forestry = { level: 50, xp: 0 };
    });
    afterEach(() => {
        BoardState.setInstantArrival(true);
        resetMatTuning();
        HeroMotion.setRandomForTests();
    });

    /** How far `hero` walks in one second toward a far node, from bare ground. */
    function walkedInASecond() {
        const far = place('fixture_producer', { x: 1600, y: 500 });
        Orders.orderAt(hero.id, { x: 300, y: 500 });
        Orders.orderAt(hero.id, { x: far.x, y: far.y });
        const start = { ...HeroMotion.heroPointOf(hero.id) };
        step(10);
        const now = HeroMotion.heroPointOf(hero.id);
        return Math.hypot(now.x - start.x, now.y - start.y);
    }

    it('a Swift Feet drink of +200 standing walks 360 u a second, three times 120', () => {
        hero.equipment[0] = 'ws_drink_swift';
        InventoryManager.addItem('ws_drink_swift', 1);
        expect(walkFactorOf(hero.id)).toBe(3);
        expect(walkedInASecond()).toBeCloseTo(SPEED * 3, 6);
    });

    it('with none standing, the walk is the tuned speed', () => {
        hero.equipment[0] = 'ws_drink_swift';
        expect(walkFactorOf(hero.id)).toBe(1);
        expect(walkedInASecond()).toBeCloseTo(SPEED, 6);
    });

    it('cycles left on the dose stand, with none in the Bank', () => {
        hero.equipment[0] = 'ws_drink_swift';
        hero.drinkCycles = { ws_drink_swift: DRINK_CYCLES - 1 };
        expect(walkFactorOf(hero.id)).toBe(3);
    });

    it('a Defeated hero\'s limp keeps its own pace', () => {
        hero.equipment[0] = 'ws_drink_swift';
        InventoryManager.addItem('ws_drink_swift', 1);
        const far = place('fixture_producer', { x: 1600, y: 500 });
        Orders.orderAt(hero.id, { x: 300, y: 500 });
        Orders.orderAt(hero.id, { x: far.x, y: far.y });
        BoardState.heroBodyOf(hero.id).limp = true;
        const start = { ...HeroMotion.heroPointOf(hero.id) };
        const spy = vi.spyOn(Math, 'random');
        step(10);
        spy.mockRestore();
        const now = HeroMotion.heroPointOf(hero.id);
        expect(Math.hypot(now.x - start.x, now.y - start.y)).toBeCloseTo(SPEED * HeroMotion.LIMP_FACTOR, 6);
    });
});
