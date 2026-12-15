import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as Flags from '../systems/board/Flags.js';
import * as MatCap from '../systems/board/MatCap.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import * as Fishing from '../systems/board/Fishing.js';
import * as FishingSpots from '../systems/board/FishingSpots.js';
import * as NodeLife from '../systems/board/NodeLife.js';
import * as EventClock from '../systems/events/EventClock.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems, getAllItems } from '../config/registries/itemRegistry.js';
import { setEventsForTests, resetEventsForTests } from '../config/registries/eventRegistry.js';
import { resetMatTuning, setMatTuning } from '../config/matTuning.js';
import { spotOf, isSpotKind } from '../config/registries/fishingSpots.js';
import { catchPoolsOf, poolsAt, poolKeyOf } from '../config/registries/catchPools.js';
import { cellIndex } from '../systems/atlas/TerrainMap.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { validateSaveData } from '../state/StateSchema.js';
import { standOnWater, SEA_POINT, LAKE_POINT, LAND_POINT } from './fixtures/fishingWater.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystemAll.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ Fishing spots (brief 850 F1, plan points 16, 17, 20, 21). Water is ground: a **spot kind** (a
 * Token type with a `spot` block) arrives on its own on the mat's water, in a Region of its biomes,
 * about every so many minutes and never more than its most at once on a mat. It **stays a set time**
 * from the moment it lands, worked or not, then leaves: no catch moves it on. It never counts toward
 * the Token cap. Its catch comes from the Region's biome (catch pools may name it); a
 * rare kind's catch is fixed (pools that name none).
 *
 * ⭐ All water is water (owner, 2026-12-01: "There is no fresh water or sea water mechanic. All water
 * is water, and catches the same fish. The fish change based on the area, not where they are in the
 * area."): a spot lands on the sea and a lake alike, a pool holds on any water, and a `water` list
 * still written in old content is read and ignored.
 */

const material = (id, name, extra = {}) => ({ id, name, type: 'material', stackable: true, equipSlot: '', sprite: 'i_trout_raw', ...extra });

registerItems({
    fs_trout: material('fs_trout', 'Trout'),
    fs_cod: material('fs_cod', 'Cod'),
    fs_tropical: material('fs_tropical', 'Tropical Fish'),
    fs_oyster: material('fs_oyster', 'Oyster'),
    fs_bait: material('fs_bait', 'Bait', { equipSlot: 'consumable', sprite: 'i_fish_bait' }),
    fs_rod: { id: 'fs_rod', name: 'Rod', type: 'tool', equipSlot: 'hand', stackable: true, sprite: 'i_rod_wood', tool: { kind: 'fishing_rod', tier: 1 } }
});

const WORK = { skill: 'fishing', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] };
const kind = (id, spot, catchPools) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 't_fish_spot', requiresHero: true,
    uses: null, standsOn: ['water'], spot, catchPools, config: { ...WORK }
});
const rodPool = (catches, tags = {}) => ({ tool: 'fishing_rod', bait: 'fs_bait', catches, ...tags });

registerTokenTypes({
    // The plain spot: its catch by the Region's biome, the first pool that fits winning.
    fs_spot: kind('fs_spot', { everyMinutes: 1, most: 2 }, [
        rodPool([{ itemId: 'fs_trout', weight: 1 }], { biomes: ['meadow'] }),
        rodPool([{ itemId: 'fs_tropical', weight: 1 }], { biomes: ['coast'] }),
        rodPool([{ itemId: 'fs_cod', weight: 1 }])
    ]),
    // A rare kind: the coast only, a fixed catch.
    fs_bed: kind('fs_bed', { biomes: ['coast'], everyMinutes: 10, most: 1 }, [
        rodPool([{ itemId: 'fs_oyster', weight: 1 }])
    ]),
    // A retired chance to move on after half its catches: no longer read, so it stays its 2 minutes.
    fs_leaver: kind('fs_leaver', { leaveChance: 50, stayMinutes: 2 }, [rodPool([{ itemId: 'fs_cod', weight: 1 }])]),
    // No stay: it never leaves by itself (the content check names it).
    fs_stayer: kind('fs_stayer', {}, [rodPool([{ itemId: 'fs_cod', weight: 1 }])]),
    // Old content: an unworked time and no stay, read as its stay (the bridge).
    fs_drifter: kind('fs_drifter', { unworkedMinutes: 2 }, [rodPool([{ itemId: 'fs_cod', weight: 1 }])]),
    // Old content, written while the water kinds narrowed things: a spot for fresh water only, a pool for the sea.
    fs_old: kind('fs_old', { water: ['fresh'], everyMinutes: 0.1, most: 12 }, [
        rodPool([{ itemId: 'fs_cod', weight: 1 }], { water: ['sea'] }),
        rodPool([{ itemId: 'fs_trout', weight: 1 }], { water: ['fresh'] })
    ]),
    fs_plain: { id: 'fs_plain', name: 'Plain', tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 's_nature', uses: null, requiresHero: false }
});

/** Whether a point is on the mat's water (any water), and which of the fixture's two waters it is in. */
const onWater = (p) => GroundRules.waterCells().includes(cellIndex(GroundRules.groundHere(), p.x, p.y, GroundRules.groundHere().cell));
const inLake = (p) => (p.x - LAKE_POINT.x) * (p.x - LAKE_POINT.x) + (p.y - LAKE_POINT.y) * (p.y - LAKE_POINT.y) < 200 * 200;

function hero(id) {
    const equipment = Array.from({ length: 9 }, (_, i) => (i === 0 ? 'fs_rod' : i === 1 ? 'fs_bait' : null));
    const heldCopies = equipment.map(itemId => !!itemId && getAllItems()[itemId]?.equipSlot === 'hand');
    return { id, name: id, status: 'idle', level: 10, skills: { fishing: { level: 10, xp: 0 } },
        hp: { current: 100, max: 100 }, equipment, heldCopies };
}

const spotsOf = (typeId) => BoardState.tokens().filter(t => t.typeId === typeId);
const run = (ms, step = 100) => { for (let t = 0; t < ms; t += step) BoardRunner.tick(step); };

/** A seeded stream (mulberry32). */
function seeded(seed = 1) {
    let s = seed;
    return () => {
        s = (s + 0x6D2B79F5) | 0;
        let t = s;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); resetEventsForTests(); });

beforeEach(() => {
    vi.clearAllMocks();
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardRunner.init();
    Flags.init();
    TileModifiers.clearAll();
    GameState.state.inventory.maxSlots = 50;
    GameState.state.heroes = [];
    clearMat();
    standOnWater();
});

describe('a spot kind, as content', () => {
    it('reads its block: biomes, rate in minutes, most at once, its stay; an old water list is read and ignored', () => {
        expect(spotOf(getTokenType('fs_bed'))).toEqual({ biomes: ['coast'], everyMs: 600000, most: 1, stayMs: 0 });
        expect(spotOf({ spot: { water: ['sea', 'lava', 'sea'], everyMinutes: -1, most: 2.7, stayMinutes: 0.5 } })).toEqual({
            biomes: [], everyMs: 0, most: 2, stayMs: 30000
        });
        expect(spotOf(getTokenType('fs_old'))).toEqual({ biomes: [], everyMs: 6000, most: 12, stayMs: 0 });
        expect(isSpotKind(getTokenType('fs_spot'))).toBe(true);
        expect(isSpotKind(getTokenType('fs_plain'))).toBe(false);
    });

    it('a retired chance to move on is not read; a retired unworked time is its stay until one is set (the bridge)', () => {
        expect(spotOf({ spot: { leaveChance: 100 } })).toEqual({ biomes: [], everyMs: 0, most: 0, stayMs: 0 });
        expect(spotOf({ spot: { unworkedMinutes: 20 } }).stayMs).toBe(20 * 60000);
        expect(spotOf({ spot: { unworkedMinutes: 20, stayMinutes: 3 } }).stayMs).toBe(3 * 60000);
    });

    it('a catch pool may name the biomes it holds for; one naming none holds everywhere, on any water', () => {
        const def = getTokenType('fs_spot');
        const fishOf = (place) => poolsAt(def, place).map(p => p.catches[0].itemId);
        expect(fishOf({ biomes: ['coast'] })).toEqual(['fs_tropical', 'fs_cod']);
        expect(fishOf({ biomes: ['meadow'] })).toEqual(['fs_trout', 'fs_cod']);
        expect(fishOf({ biomes: ['mountain'] })).toEqual(['fs_cod']);
        expect(fishOf(null)).toEqual(['fs_cod']);
        expect(poolsAt(getTokenType('fs_bed'), null).map(p => p.catches[0].itemId)).toEqual(['fs_oyster']);
        // An untagged pool reads exactly as before, and a pool's name keeps its old shape.
        expect(catchPoolsOf(getTokenType('fs_bed'))[0]).toEqual({ tool: 'fishing_rod', bait: 'fs_bait', catches: [{ itemId: 'fs_oyster', weight: 1 }] });
        expect(poolKeyOf(catchPoolsOf(def)[1])).toBe('fishing_rod|fs_bait||coast');
        expect(poolKeyOf(catchPoolsOf(def)[2])).toBe('fishing_rod|fs_bait');
    });

    it('an old pool\'s water list is read and ignored: two pools apart only by water are one place, the first written wins', () => {
        const old = getTokenType('fs_old');
        expect(catchPoolsOf(old)).toEqual([{ tool: 'fishing_rod', bait: 'fs_bait', catches: [{ itemId: 'fs_cod', weight: 1 }] }]);
        expect(poolsAt(old, { biomes: ['coast'] }).map(p => p.catches[0].itemId)).toEqual(['fs_cod']);
    });
});

describe('water is ground: all water is water', () => {
    it('the sea and a lake are both the mat\'s water, dry land is not', () => {
        expect(onWater(SEA_POINT)).toBe(true);
        expect(onWater(LAKE_POINT)).toBe(true);
        expect(onWater(LAND_POINT)).toBe(false);
        // The same place for a Token on either water: the Region's biomes alone.
        expect(GroundRules.placeHere()).toEqual({ biomes: ['coast'] });
        expect(GroundRules.placeHere()).toBe(GroundRules.placeHere());
    });

    it('a Region no map wrote has no water, and is meadow', () => {
        GameState.state.atlas = { activeRegionId: null, regions: {} };
        expect(GroundRules.waterCells()).toEqual([]);
        expect(GroundRules.regionBiomes()).toEqual(['meadow']);
    });
});

describe('spots arrive on their own', () => {
    it('about every N minutes on the water, never more than their most at once', () => {
        const landed = [];
        let now = 0;
        const off = EventBus.subscribe(BOARD_EVENTS.SPOT_LANDED, (p) => { if (p.typeId === 'fs_spot') landed.push({ ...p, at: now }); });
        let most = 0;
        try {
            for (; now < 10 * 60000;) {
                now += 100;
                BoardRunner.tick(100);
                most = Math.max(most, spotsOf('fs_spot').length);
            }
        } finally { off(); }
        // The first wait is drawn between half and one and a half of the minute.
        expect(landed[0].at).toBeGreaterThanOrEqual(30000);
        expect(landed[0].at).toBeLessThanOrEqual(90000);
        expect(landed).toHaveLength(2);
        expect(most).toBe(2);
        for (const spot of spotsOf('fs_spot')) {
            expect(onWater(spot)).toBe(true);
            expect(spot.origin).toBe('spawned');
        }
        // What lands says where, and nothing about which water.
        expect(Object.keys(landed[0]).sort()).toEqual(['at', 'instanceId', 'typeId', 'x', 'y']);
    });

    it('a rare kind lands on the water of a Region of its biome, and nowhere else', () => {
        run(60 * 60000, 1000);
        const beds = spotsOf('fs_bed');
        expect(beds).toHaveLength(1);
        expect(onWater(beds[0])).toBe(true);

        clearMat();
        GameState.state.board.spotClocks = {};
        standOnWater({ biome: { meadow: 1 } });
        run(60 * 60000, 1000);
        expect(spotsOf('fs_bed')).toHaveLength(0);
    });

    it('no water, no spot, and no random number drawn: every meadow plays as before', () => {
        GameState.state.atlas = { activeRegionId: null, regions: {} };
        let draws = 0;
        const counted = () => { draws++; return 0.5; };
        for (let t = 0; t < 10 * 60000; t += 1000) FishingSpots.tick(1000, counted);
        expect(draws).toBe(0);
        expect(BoardState.tokens()).toHaveLength(0);
    });

    it('a spot stands outside the Token cap, and lands with the mat at its cap', () => {
        const plain = placeAt('fs_plain', LAND_POINT.x, LAND_POINT.y);
        setMatTuning('tokenCap', 1);
        expect(MatCap.canPlaceMore()).toBe(false);
        run(3 * 60000, 1000);
        const spots = spotsOf('fs_spot');
        expect(spots.length).toBeGreaterThan(0);
        expect(spots.every(s => !MatCap.countsTowardCap(s))).toBe(true);
        expect(MatCap.countsTowardCap(plain)).toBe(true);
        expect(MatCap.tokenCount()).toBe(1);
    });

    it('a Region\'s clocks are its own board\'s, saved with it', () => {
        run(10000, 1000);
        const clock = GameState.state.board.spotClocks.fs_spot;
        expect(clock.ms).toBe(10000);
        expect(clock.waitMs).toBeGreaterThanOrEqual(30000);
        // The rare kind's clock runs beside it on this coast, the old fresh-water kind's on any water, and
        // the kinds with no rate keep none. Every kind that fits the place keeps one, so the shipped spot
        // kinds' clocks run here too.
        expect(Object.keys(GameState.state.board.spotClocks).filter(k => k.startsWith('fs_'))).toEqual(['fs_spot', 'fs_bed', 'fs_old']);
        expect(JSON.parse(JSON.stringify(GameState.state.board)).spotClocks).toEqual(GameState.state.board.spotClocks);
    });

    it('a board without the clocks (an older save\'s frozen Region board) plays draw for draw as one with none yet', () => {
        expect(GameState.state.board.spotClocks).toEqual({});
        const play = (board) => {
            clearMat();
            if (board === 'without') delete GameState.state.board.spotClocks;
            else GameState.state.board.spotClocks = {};
            const random = seeded(7);
            let draws = 0;
            const counted = () => { draws++; return random(); };
            for (let t = 0; t < 10 * 60000; t += 1000) FishingSpots.tick(1000, counted);
            return { draws, spots: BoardState.tokens().map(t => [t.typeId, t.x, t.y]), clocks: GameState.state.board.spotClocks };
        };
        const declared = play('declared');
        expect(declared.spots.length).toBeGreaterThan(0);
        expect(play('without')).toEqual(declared);
    });
});

describe('a spot\'s catch: the Region\'s biome, whatever water it sits on', () => {
    it('by the lake and by the sea the same fish; another area, other fish', () => {
        GameState.state.heroes = [hero('fisher')];
        InventoryManager.addItem('fs_bait', 5);
        const lake = placeAt('fs_spot', LAKE_POINT.x, LAKE_POINT.y);
        const sea = placeAt('fs_spot', SEA_POINT.x, SEA_POINT.y);
        const def = getTokenType('fs_spot');
        const fish = (instance) => Fishing.fishingOf(def, 'fisher', instance)?.pool?.catches.map(c => c.itemId);
        expect(fish(lake)).toEqual(['fs_tropical']);
        expect(fish(sea)).toEqual(['fs_tropical']);
        standOnWater({ biome: { mountain: 1 } });
        expect(fish(lake)).toEqual(['fs_cod']);
        expect(fish(sea)).toEqual(['fs_cod']);
        standOnWater({ biome: { meadow: 1 } });
        expect(fish(lake)).toEqual(['fs_trout']);
        expect(fish(sea)).toEqual(['fs_trout']);
    });

    it('a worked spot lands its own catch', () => {
        GameState.state.heroes = [hero('fisher')];
        InventoryManager.addItem('fs_bait', 50);
        placeAt('fs_spot', SEA_POINT.x, SEA_POINT.y);
        expect(Orders.orderAt('fisher', SEA_POINT).success).toBe(true);
        const landed = [];
        const off = EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => landed.push(...p.produced));
        try { run(5000); } finally { off(); }
        expect(landed.length).toBeGreaterThan(2);
        expect(new Set(landed)).toEqual(new Set(['fs_tropical']));
    });
});

describe('⭐ a spot stays its time, worked or not: no catch moves it on', () => {
    it('fished its whole stay, one whose old content moved it on after half its catches stays to the end, catch after catch, and draws nothing for leaving', () => {
        expect(FishingSpots.afterCatch).toBeUndefined();
        for (const seed of [1, 2, 3]) {
            clearMat();
            GameState.state.heroes = [hero('fisher')];
            InventoryManager.addItem('fs_bait', 500);
            const spot = placeAt('fs_leaver', SEA_POINT.x, SEA_POINT.y);
            expect(Orders.orderAt('fisher', SEA_POINT).success).toBe(true);
            const left = [];
            let catches = 0;
            const offs = [
                EventBus.subscribe(BOARD_EVENTS.SPOT_LEFT, (p) => left.push(p)),
                EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => { if (p.instanceId === spot.id && p.produced.length) catches++; })
            ];
            const real = Math.random;
            Math.random = seeded(seed);
            try {
                run(119900);
                // Under the old chance it would have gone after its first or second catch.
                expect(BoardState.getTokenById(spot.id)).not.toBeNull();
                expect(catches).toBeGreaterThan(20);
                run(200);
            } finally { Math.random = real; offs.forEach(off => off()); }
            expect(BoardState.getTokenById(spot.id)).toBeNull();
            expect(left).toEqual([expect.objectContaining({ instanceId: spot.id, typeId: 'fs_leaver', reason: FishingSpots.LEFT.TIME_UP })]);
            // Its hero's order lapses when it goes.
            run(200);
            const flag = BoardState.flagOf('fisher');
            expect(flag?.pinnedTo).toBeUndefined();
            expect(flag?.needsJob).toBe(true);
        }
    });

    it('a spot with no stay never leaves by itself, however much is caught', () => {
        GameState.state.heroes = [hero('fisher')];
        InventoryManager.addItem('fs_bait', 500);
        const spot = placeAt('fs_stayer', SEA_POINT.x, SEA_POINT.y);
        Orders.orderAt('fisher', SEA_POINT);
        run(60000);
        expect(BoardState.getTokenById(spot.id)).not.toBeNull();
    });
});

describe('⭐ a spot\'s stay counts from landing, worked or not', () => {
    it('with nobody on it, it goes when its stay is up', () => {
        const spot = placeAt('fs_drifter', SEA_POINT.x, SEA_POINT.y);
        const left = [];
        const off = EventBus.subscribe(BOARD_EVENTS.SPOT_LEFT, (p) => left.push(p));
        try {
            run(119900);
            expect(BoardState.getTokenById(spot.id)).not.toBeNull();
            run(200);
        } finally { off(); }
        expect(BoardState.getTokenById(spot.id)).toBeNull();
        expect(left).toEqual([expect.objectContaining({ instanceId: spot.id, reason: FishingSpots.LEFT.TIME_UP })]);
    });

    it('worked, its clock still runs: it goes at the same moment as one nobody works', () => {
        GameState.state.heroes = [hero('fisher')];
        InventoryManager.addItem('fs_bait', 5000);
        const spot = placeAt('fs_drifter', SEA_POINT.x, SEA_POINT.y);
        Orders.orderAt('fisher', SEA_POINT);
        run(119900);
        expect(BoardState.getTokenById(spot.id)).not.toBeNull();
        expect(spot.clocks?.[FishingSpots.SPOT_CLOCK]).toBe(119900);
        run(200);
        expect(BoardState.getTokenById(spot.id)).toBeNull();
    });
});

describe('the QA landing and the event clock', () => {
    it('lands a kind now on the water; refused where there is none', () => {
        const res = FishingSpots.landNow('fs_bed');
        expect(res.success).toBe(true);
        expect(onWater(res.instance)).toBe(true);
        GameState.state.atlas = { activeRegionId: null, regions: {} };
        expect(FishingSpots.landNow('fs_bed').success).toBe(false);
        expect(FishingSpots.landNow('fs_plain').success).toBe(false);
    });

    it('a spot kind landed as an event stays its event\'s time, not its own, and says so as an event', () => {
        setEventsForTests({ ev_shoal: { id: 'ev_shoal', name: 'Shoal', typeId: 'fs_leaver', kind: 'node', weight: 10, ground: ['water'], biomes: [], durationMinutes: 5 } });
        EventClock.setEnabled(true);
        try {
            const landed = EventClock.landNow('ev_shoal', seeded(3));
            expect(landed.success).toBe(true);
            const ended = [];
            const off = EventBus.subscribe(BOARD_EVENTS.EVENT_ENDED, (p) => ended.push(p));
            try {
                // Past its kind's own 2 minutes: its spot clock is held, its event's runs.
                run(5 * 60000 - 100);
                expect(BoardState.getTokenById(landed.instance.id)).not.toBeNull();
                expect(landed.instance.clocks?.[FishingSpots.SPOT_CLOCK] ?? 0).toBe(0);
                run(200);
            } finally { off(); }
            expect(ended).toEqual([expect.objectContaining({ instanceId: landed.instance.id, eventId: 'ev_shoal', reason: 'time_up' })]);
            expect(EventClock.eventTokenOnMat()).toBeNull();
        } finally {
            EventClock.setEnabled(false);
        }
    });
});

describe('⭐ a saved game loads as it was', () => {
    it('a board with spots and their clocks saves and loads unchanged, and spots go on arriving on the water', () => {
        run(5 * 60000, 1000);
        const before = JSON.stringify({ tokens: BoardState.tokens().map(t => [t.typeId, t.x, t.y]), clocks: GameState.state.board.spotClocks });
        expect(spotsOf('fs_spot').length).toBeGreaterThan(0);
        const data = JSON.parse(GameState.serializeJson());
        const state = migrateState(data.state, data.version);
        expect(validateSaveData({ version: data.version, state }).errors).toEqual([]);
        loadSavedState(state);
        expect(JSON.stringify({ tokens: BoardState.tokens().map(t => [t.typeId, t.x, t.y]), clocks: GameState.state.board.spotClocks })).toBe(before);
        run(10 * 60000, 1000);
        expect(BoardState.tokens().filter(t => isSpotKind(getTokenType(t.typeId))).every(onWater)).toBe(true);
    });
});

describe('⭐ a kind lands on any water', () => {
    it('one written for fresh water only lands on the sea and the lake alike (its water list ignored)', () => {
        run(10 * 60000, 1000);
        const old = spotsOf('fs_old');
        expect(old.length).toBeGreaterThanOrEqual(6);
        expect(old.every(onWater)).toBe(true);
        expect(old.some(inLake)).toBe(true);
        expect(old.some(p => !inLake(p))).toBe(true);
    });
});

describe('⭐ when a timed node leaves (NodeLife.leaveOf, the card\'s and the strip\'s one reader)', () => {
    it('a spot: its stay from landing, what is left of it; one with no stay and a plain node never leave', () => {
        const spot = placeAt('fs_drifter', SEA_POINT.x, SEA_POINT.y);
        expect(NodeLife.leaveOf(spot)).toEqual({ inMs: 120000, totalMs: 120000 });
        run(30000);
        expect(NodeLife.leaveOf(spot)).toEqual({ inMs: 90000, totalMs: 120000 });
        expect(NodeLife.leaveOf(placeAt('fs_stayer', LAKE_POINT.x, LAKE_POINT.y))).toBeNull();
        expect(NodeLife.leaveOf(placeAt('fs_plain', LAND_POINT.x, LAND_POINT.y))).toBeNull();
        expect(NodeLife.leaveOf(null)).toBeNull();
    });

    it('an event: its event\'s time, not its kind\'s stay', () => {
        setEventsForTests({ ev_shoal: { id: 'ev_shoal', name: 'Shoal', typeId: 'fs_drifter', kind: 'node', weight: 10, ground: ['water'], biomes: [], durationMinutes: 7 } });
        EventClock.setEnabled(true);
        try {
            const { instance } = EventClock.landNow('ev_shoal', seeded(5));
            expect(NodeLife.leaveOf(instance)).toEqual({ inMs: 7 * 60000, totalMs: 7 * 60000 });
            run(60000);
            expect(NodeLife.leaveOf(instance)).toEqual({ inMs: 6 * 60000, totalMs: 7 * 60000 });
        } finally {
            EventClock.setEnabled(false);
        }
    });
});
