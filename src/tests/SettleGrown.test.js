import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as Groves from '../systems/board/Groves.js';
import * as GroundRules from '../systems/board/GroundRules.js';
import { openPlace, openingIdPrefix, OPENING_MS } from '../systems/board/FirstOpening.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getCoins } from '../systems/inventory/Coins.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { addXP } from '../systems/hero/SkillSystem.js';
import { xpForLevel } from '../utils/XPCurve.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import { regionBoard, withGroves } from '../systems/atlas/Cartography.js';
import { layout } from '../systems/atlas/Layout.js';
import { layoutOptions, MAP_GAP } from '../systems/atlas/layoutInputs.js';
import * as World from '../systems/world/World.js';
import { placePlan } from '../systems/world/placeGround.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import { getTokenType, registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { PASSIVE_LAP_BASE_MS } from '../config/registries/tokenConstants.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { isEnemyDef } from '../config/registries/enemyProfile.js';
import { spotOf } from '../config/registries/fishingSpots.js';
import { artRadiusOf } from '../config/matGeometry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { stockSettleCoins } from './fixtures/worldQa.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManagerKills.js'));

// A place written takes a mat; under the whole suite's load a few dozen take many seconds.
vi.setConfig({ testTimeout: 240000 });

/**
 * ⭐ A newly settled place opens grown and spaced (owner).
 * - The first time the guild arrives, the place runs its own clocks once before anyone sees it
 *   (`FirstOpening`), so every Forest and Orchard stands with its trees, every camp with its enemies
 *   and the water with its Fishing Spots, as they would after waiting: nothing given or taken, the
 *   same whenever and wherever it happens.
 * - Every Token the map places keeps a strip of ground round it, and every spawner the ring its
 *   spawns land in (`Layout`'s `room`), so nothing stands directly beside anything else and two
 *   Forests side by side both fill.
 */

const SEED = 4242;
const HALL = 'token_guild_hall';

// Rules the shipped maps do not lay today, so the opening's "nothing paid or given" is shown on its own.
const SG_ITEM = 'fixture_sg_seed';
registerItems({
    [SG_ITEM]: {
        id: SG_ITEM, name: 'Fixture SG Seed', type: 'material', sprite: 'i_wood_oak', description: '', tags: [],
        stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
    }
});
const plain = (id, extra) => ({ id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', ...extra });
registerTokenTypes({
    sg_trickler: plain('sg_trickler', { trickle: [{ itemId: SG_ITEM, quantity: 1 }] }),
    sg_den: plain('sg_den', {
        tokenType: 'spawner',
        spawner: { spawns: [{ typeId: 'sg_rock', weight: 1 }], allowance: 2, intervalMs: 5000, upkeep: [{ itemId: SG_ITEM, quantity: 1 }] }
    }),
    sg_rock: plain('sg_rock', { uses: 2, config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] } }),
    sg_sapling: plain('sg_sapling', { grows: { into: 'sg_rock', afterMs: 5000, cost: [{ itemId: SG_ITEM, quantity: 1 }] } })
});

function newGame(seed = SEED) {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed });
}

const world = () => World.currentWorld();
const cellsOfRings = (...rings) => world().cells.filter(c => rings.includes(c.ring));
const defOf = (t) => getTokenType(t.typeId);
const spawnersHere = () => BoardState.tokens().filter(t => SpawnerSystem.isSpawner(defOf(t)));

/** Whether the Fishing Spot arrives on this mat by itself: it has water, in a biome the spot lists (any when none). */
function fishingSpotArrivesHere() {
    const { biomes } = spotOf(getTokenType('token_fishing_spot'));
    const here = GroundRules.regionBiomes();
    return GroundRules.waterCells().length > 0 && (!biomes.length || biomes.some(b => here.includes(b)));
}

/** Write cell `id`'s place for free (as the QA panel's scenes do); the guild stays home. */
function write(id) {
    const cell = world().cells.find(c => c.id === id);
    const written = World.writePlace(cell, { cellId: id, save: false });
    expect(written.success, id).toBe(true);
    return written.region;
}

/** A hero at every skill level the price of `cell` asks for, and the price in the Bank. */
function ableToSettle(cell) {
    GameState.state.progress.rosterLimit = 4;
    const hero = HeroManager.addHero(generateHero());
    for (const { skill, level } of cell.requires.skills) addXP(hero.id, skill, xpForLevel(level) - (hero.skills[skill]?.xp || 0));
    for (const { itemId, qty } of cell.requires.items) InventoryManager.addItem(itemId, qty);
    stockSettleCoins(cell);
    return hero;
}

/** Each spawner standing, `typeId count/cap`, for a message. */
const fillOf = () => spawnersHere().map(s => {
    const c = SpawnerSystem.spawnerCounts(s.id);
    return `${s.typeId} ${c.count}/${c.cap}`;
});

/** The board as a save holds it, without the Hall (it travels with the guild and keeps its own id). */
const boardWithoutHall = () => {
    const board = GameState.state.board;
    const tokens = Object.values(board.tokens).filter(t => t.typeId !== HALL);
    return JSON.stringify({ tokens, spotClocks: board.spotClocks ?? null, next: board.nextTokenOrder });
};

beforeEach(() => newGame());
afterEach(() => {
    resetMatTuning();
    vi.restoreAllMocks();
});

describe('⭐ a new place opens grown, the first time the guild arrives', () => {
    it('⭐ every spawner stands at its allowance: each Forest and Orchard with its own trees, each camp with its own enemies; the water holds its Fishing Spots', () => {
        const home = Atlas.activeRegionId();
        let spawners = 0;
        let spotsChecked = 0;
        for (const cell of cellsOfRings(1, 2)) {
            const region = write(cell.id);
            expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
            for (const s of spawnersHere()) {
                const { count, cap } = SpawnerSystem.spawnerCounts(s.id);
                expect(count, `${cell.id}: ${fillOf().join(', ')}`).toBe(cap);
                spawners++;
            }
            for (const t of BoardState.tokens()) {
                const def = defOf(t);
                if (BoardState.isFixture(t) || t.typeId === HALL || spotOf(def)) continue;
                // Whatever came in the opening is a spawner's own: a tree its grove's, an enemy its camp's.
                const owner = BoardState.getTokenById(t.tether);
                expect(owner, `${cell.id} ${t.typeId}`).toBeTruthy();
                expect(SpawnerSystem.familyOf(owner.typeId)).toContain(t.typeId);
                if (!isEnemyDef(def)) expect(Groves.isGroveType(owner.typeId), t.typeId).toBe(true);
            }
            if (fishingSpotArrivesHere()) {
                const spots = BoardState.tokens().filter(t => t.typeId === 'token_fishing_spot');
                expect(spots.length, cell.id).toBe(spotOf(getTokenType('token_fishing_spot')).most);
                spotsChecked++;
            }
            expect(Atlas.travel(home, { save: false }).success).toBe(true);
        }
        expect(spawners).toBeGreaterThan(cellsOfRings(1, 2).length * 2);
        expect(spotsChecked).toBeGreaterThan(0);
    });

    it('settling a place for real opens it grown before its one save', () => {
        const cell = cellsOfRings(1)[0];
        ableToSettle(cell);
        const result = World.settleCell(cell.id);
        expect(result.success, result.reason).toBe(true);
        expect(Atlas.activeRegion().unopened).toBe(false);
        expect(spawnersHere().length).toBeGreaterThan(0);
        for (const s of spawnersHere()) {
            const { count, cap } = SpawnerSystem.spawnerCounts(s.id);
            expect(count, s.typeId).toBe(cap);
        }
        const laid = BoardState.tokens().filter(t => BoardState.isFixture(t)).length;
        expect(BoardState.tokens().filter(t => t.typeId !== HALL).length).toBeGreaterThan(laid);
    });

    it('⭐ nothing is given or taken: the Bank, coins, heroes\' XP, loot on the floor, game time, playtime and the away summary stay as they were; no hero works and no fight starts', () => {
        const hero = GameState.state.heroes[0];
        expect(hero, 'a new game has its first hero').toBeTruthy();
        InventoryManager.addItem('i_wood_oak', 5);
        const region = write(cellsOfRings(1)[2].id);
        const laid = Object.keys(region.board.tokens).length;
        const before = {
            bank: JSON.stringify(GameState.state.inventory),
            coins: getCoins(),
            heroes: JSON.stringify(GameState.state.heroes.map(h => h.skills)),
            time: GameState.state.time.gameTimeMs,
            total: GameState.state.meta.totalPlaytime,
            playtime: region.playtimeMs,
            events: JSON.stringify(GameState.state.events),
            summary: CatchUp.lastResult(),
            undo: CatchUp.canUndo()
        };
        const heard = [];
        const offs = [ENGINE_EVENTS.INVENTORY_UPDATED, ENGINE_EVENTS.COINS_UPDATED, ENGINE_EVENTS.HERO_LEVELED,
            ENGINE_EVENTS.CATCH_UP_STARTED, ENGINE_EVENTS.CATCH_UP_FINISHED].map(name => EventBus.subscribe(name, () => heard.push(name)));
        try {
            expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
        } finally {
            for (const off of offs) off();
        }
        expect(BoardState.tokens().filter(t => t.typeId !== HALL).length).toBeGreaterThan(laid);
        expect(heard).toEqual([]);
        expect(JSON.stringify(GameState.state.inventory)).toBe(before.bank);
        expect(getCoins()).toBe(before.coins);
        expect(JSON.stringify(GameState.state.heroes.map(h => h.skills))).toBe(before.heroes);
        expect(GameState.state.board.sprites || []).toEqual([]);
        expect(GameState.state.time.gameTimeMs).toBe(before.time);
        expect(GameState.state.meta.totalPlaytime).toBe(before.total);
        expect(Atlas.activeRegion().playtimeMs).toBe(before.playtime);
        expect(JSON.stringify(GameState.state.events)).toBe(before.events);
        expect(CatchUp.lastResult()).toBe(before.summary);
        expect(CatchUp.canUndo()).toBe(before.undo);
        expect(Object.keys(GameState.state.board.workClaims || {})).toEqual([]);
        expect(BoardCombat.fightOfHero(hero.id)).toBeFalsy();
        for (const t of BoardState.tokens()) expect(BoardCombat.getFight(t.id) ?? null, t.typeId).toBeNull();
    });

    it('⭐ the same place opens the same, in another game, hours later: every Token, id, clock and spot; no random number is drawn', () => {
        const id = cellsOfRings(2)[3].id;
        const once = () => {
            const region = write(id);
            const random = vi.spyOn(Math, 'random');
            expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
            expect(random).not.toHaveBeenCalled();
            random.mockRestore();
            return { board: boardWithoutHall(), regionId: region.id };
        };
        const first = once();
        expect(first.board).toContain(openingIdPrefix(first.regionId));

        const later = Date.now() + 5 * 60 * 60 * 1000;
        vi.spyOn(Date, 'now').mockReturnValue(later);
        newGame();
        // Another place settled first, so other mats hold other things.
        const other = write(cellsOfRings(1)[0].id);
        expect(Atlas.travel(other.id, { save: false }).success).toBe(true);
        const second = once();
        expect(second.regionId).not.toBe(first.regionId);
        expect(second.board.replaceAll(`${second.regionId}_`, `${first.regionId}_`)).toBe(first.board);
    });

    it('opens once: a place written but not yet visited stands as written; the first visit grows it, a later one finds it as it was left', () => {
        const home = Atlas.activeRegionId();
        const region = write(cellsOfRings(1)[1].id);
        expect(region.unopened).toBe(true);
        const laid = Object.keys(region.board.tokens).length;
        expect(Object.values(region.board.tokens).every(t => t.fixture === true)).toBe(true);

        expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
        expect(region.unopened).toBe(false);
        const grown = BoardState.tokens().filter(t => t.typeId !== HALL).length;
        expect(grown).toBeGreaterThan(laid);
        const left = boardWithoutHall();

        expect(Atlas.travel(home, { save: false }).success).toBe(true);
        expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
        expect(boardWithoutHall()).toBe(left);
    });

    it('a place settled before (no mark, as an older save holds it) opens as it stands: nothing is added or moved', () => {
        const region = write(cellsOfRings(1)[1].id);
        delete region.unopened;
        const written = JSON.stringify(Object.values(region.board.tokens).map(t => [t.id, t.typeId, t.x, t.y]));
        expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
        const standing = BoardState.tokens().filter(t => t.typeId !== HALL).map(t => [t.id, t.typeId, t.x, t.y]);
        expect(JSON.stringify(standing)).toBe(written);
    });

    it('fills its spawners and stops: run again by hand, the opening adds nothing a spawner makes', () => {
        const region = write(cellsOfRings(1)[3].id);
        expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
        openPlace({ id: `${region.id}_again`, seed: region.seed }, { ms: OPENING_MS });
        const again = BoardState.tokens().filter(t => t.id.startsWith(openingIdPrefix(`${region.id}_again`)));
        expect(again.map(t => t.typeId).filter(typeId => !spotOf(getTokenType(typeId)))).toEqual([]);
    });
});

describe('⭐ every Token a place is made with has room round it', () => {
    const art = (n) => artRadiusOf(n.typeId);
    /** Pairs of a layout's Tokens closer than both arts and the gap: those standing beside each other. */
    const besides = (nodes, gap) => {
        const out = [];
        for (let i = 0; i < nodes.length; i++) {
            for (let j = i + 1; j < nodes.length; j++) {
                const a = nodes[i];
                const b = nodes[j];
                const need = art(a) + art(b) + gap;
                if ((a.x - b.x) ** 2 + (a.y - b.y) ** 2 < need * need - 1e-6) out.push(`${a.typeId}~${b.typeId}`);
            }
        }
        return out;
    };

    it('⭐ nothing the map lays stands within the gap of anything else, and none is left out (rings 1 to 3)', () => {
        let pairs = 0;
        for (const cell of cellsOfRings(1, 2, 3)) {
            const { layout: laid } = placePlan(cell.id);
            expect(laid.unplaced, cell.id).toEqual([]);
            expect(besides(laid.nodes, MAP_GAP), cell.id).toEqual([]);
            pairs += laid.nodes.length * (laid.nodes.length - 1) / 2;
        }
        expect(MAP_GAP).toBe(32);
        expect(pairs).toBeGreaterThan(1000);
    });

    it('the guard, neutered: laid with no room, Tokens of the same places stand within the gap, some directly beside each other', () => {
        let within = 0;
        let touching = 0;
        for (const cell of cellsOfRings(1, 2, 3)) {
            const plan = placePlan(cell.id);
            const laying = { ...plan.summary, entries: [] };
            // The same Tokens the plan laid (its groves), laid again with no room.
            const counts = new Map();
            for (const n of plan.layout.nodes) counts.set(`${n.role}|${n.typeId}|${n.biome}`, (counts.get(`${n.role}|${n.typeId}|${n.biome}`) || 0) + 1);
            for (const [key, count] of counts) {
                const [role, typeId, biome] = key.split('|');
                laying.entries.push({ typeId, role, count, biome: biome === 'null' ? null : biome });
            }
            const bare = layout(laying, { ...layoutOptions(laying, plan.seed), room: null });
            within += besides(bare.nodes, MAP_GAP).length;
            touching += besides(bare.nodes, 1).length;
        }
        // ⚠️ Pairs within the gap run to a hundred and more; pairs that touch are a handful and move with the content.
        expect(within).toBeGreaterThan(100);
        expect(touching).toBeGreaterThan(0);
    });

    it('⭐ Forests the map lays side by side all reach their allowance; laid with no room, the same Forests and camps fall short', () => {
        // The places of rings 1 and 2, each laid both ways from the same plan and opened as a new place.
        const home = Atlas.activeRegionId();
        const shortOf = (room) => {
            const short = [];
            for (const cell of cellsOfRings(1, 2)) {
                const plan = placePlan(cell.id);
                const laying = withGroves(plan.summary);
                const options = layoutOptions(laying, plan.seed);
                const laid = layout(laying, room ? options : { ...options, room: null });
                expect(laid.unplaced, cell.id).toEqual([]);
                const { region } = Atlas.createRegion({ seed: plan.seed, board: regionBoard(laid, `region_${room ? 'r' : 'n'}${cell.id}`), terrain: laid.terrain });
                region.unopened = true;
                expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
                for (const s of spawnersHere()) {
                    const { count, cap } = SpawnerSystem.spawnerCounts(s.id);
                    if (count < cap) short.push(`${cell.id} ${s.typeId} ${count}/${cap}`);
                }
                expect(Atlas.travel(home, { save: false }).success).toBe(true);
            }
            return short;
        };
        expect(shortOf(true)).toEqual([]);
        expect(shortOf(false).length).toBeGreaterThan(2);
    });
});

describe('⭐ the opening pays and gives nothing, whatever stands', () => {
    /** An empty meadow Region, the guild there, a Passive Production Token, a spawner with upkeep and a growth with a cost on it. */
    function scene() {
        const { region } = Atlas.createRegion({ seed: 11 });
        expect(Atlas.travel(region.id, { save: false }).success).toBe(true);
        clearMat();
        placeAt('sg_trickler', 400, 300);
        const den = placeAt('sg_den', 1000, 520);
        const sapling = placeAt('sg_sapling', 1500, 300);
        InventoryManager.addItem(SG_ITEM, 10);
        return { region, den, sapling };
    }
    const rocksOf = (den) => BoardState.tokens().filter(t => t.typeId === 'sg_rock' && Math.hypot(t.x - den.x, t.y - den.y) < 300).length;

    it('⭐ no Passive Production, upkeep or growth cost: what spawns and grows comes free; the guard, neutered: the same minutes played live pay and take', () => {
        const opened = scene();
        // One whole Passive Production lap and a minute more.
        const span = PASSIVE_LAP_BASE_MS + 60000;
        openPlace(opened.region, { ms: span });
        expect(InventoryManager.getItemCount(SG_ITEM)).toBe(10);
        expect(GameState.state.board.sprites || []).toEqual([]);
        expect(rocksOf(opened.den)).toBe(2);
        expect(BoardState.getTokenById(opened.sapling.id)).toBeNull();

        const live = scene();
        const random = mulberry32(5);
        for (let t = 0; t < span; t += 1000) TimedChanges.tick(1000, random);
        expect(InventoryManager.getItemCount(SG_ITEM)).toBeLessThan(20);
        expect(rocksOf(live.den)).toBe(2);
        expect((GameState.state.board.sprites || []).length).toBeGreaterThan(0);
    });
});
