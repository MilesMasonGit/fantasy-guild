import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import * as Growth from '../systems/board/Growth.js';
import * as Respawn from '../systems/board/Respawn.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getAllTokenTypes, getTokenType, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { respawnOf } from '../config/registries/tokenConstants.js';
import { resetMatTuning } from '../config/matTuning.js';
import { timerLines, LINE_STATE, TIMER_KIND } from '../ui/components/board/tokenTimers.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * A fruit tree that stood on a mat before its kind had an Orchard keeps coming back as it did, once
 * the content gives its kind one. A map lays a grove's trees only by laying the grove
 * (`Cartography.withGroves`), so a tree the mat laid itself (a fixture) that no grove ever tied (no
 * `tether` at all) was laid before its kind had one, and its refill waits for nothing. An older
 * mat its trees were tied on before (`board.groveTethers`) holds such trees as they are; a Region
 * not yet entered ties them on its first tick, and one of them with no Orchard of its kind on its
 * mat is left untied. A tree whose Orchard is gone, one tied to none, a tree put down by hand and a
 * Stump keep the rule they had.
 */

const FRUIT = 'item_sft_fruit';
const plain = (id, name, extra) => ({ id, name, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 's_nature', ...extra });
const picking = { skill: 'farming', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [],
    outputs: [{ itemId: FRUIT, chance: 100, minQty: 1, maxQty: 1 }] };
const chopping = { ...picking, skill: 'forestry' };
registerTokenTypes({
    sft_orchard: plain('sft_orchard', 'Test Cherry Orchard', {
        tokenType: 'spawner', uses: null,
        spawner: { spawns: [{ typeId: 'sft_tree', weight: 1 }], allowance: 2, intervalMs: 45000, withinReach: true }
    }),
    sft_tree: plain('sft_tree', 'Test Cherry Tree', {
        uses: 1, requiresHero: true, staysPut: true, config: picking,
        respawn: { mode: 'refill', afterMs: 20000, restingSprite: 't_tree_oak', needsNearby: ['sft_orchard'] }
    }),
    sft_forest: plain('sft_forest', 'Test Forest', {
        tokenType: 'spawner', uses: null,
        spawner: { spawns: [{ typeId: 'sft_oak', weight: 1 }], allowance: 2, intervalMs: 45000, withinReach: true }
    }),
    sft_oak: plain('sft_oak', 'Test Oak', { uses: 1, requiresHero: true, config: chopping, respawn: { mode: 'regrow', into: 'sft_stump' } }),
    sft_stump: plain('sft_stump', 'Test Stump', { uses: null, grows: { into: 'sft_oak', afterMs: 10000 } })
});

const AT = { x: 800, y: 500 };
const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };

/** A Token as a map lays it: one of the mat's own, holding no tether unless one is given. */
function laid(typeId, { x = AT.x, y = AT.y, tether, fixture = BoardState.FIXTURE.MAP } = {}) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    if (fixture) instance.fixture = fixture;
    if (tether !== undefined) instance.tether = tether;
    expect(BoardState.addToken(instance, x, y)).toBeTruthy();
    return instance;
}

/** Picked empty: it rests at 0 charges. */
function bare(tree) {
    tree.usesRemaining = 0;
    expect(Respawn.isResting(tree)).toBe(true);
    return tree;
}

/** The card's line for a resting tree's way back. */
const restLine = (tree) => timerLines(tree).find(l => l.kind === TIMER_KIND.REFRESH);

beforeAll(() => { Flags.init(); Growth.init(); });
afterAll(() => { Flags.teardown(); resetMatTuning(); });

beforeEach(() => {
    vi.clearAllMocks();
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    BoardRunner.init();
    Flags.init();
    TileModifiers.clearAll();
    Growth.resetGrowthAlerts();
    GameState.state.heroes = [];
});

/** An older save's mat: its trees were tied (or left untied) when it was first played. */
const olderMat = () => { GameState.state.board.groveTethers = 1; };

describe('⭐ an older save\'s mat: a tree it laid that no grove ever tied comes back by itself', () => {
    it('picked Bare, it comes back after its rest, saying so on its card, and nothing marks it', () => {
        olderMat();
        const tree = bare(laid('sft_tree'));
        run(200);
        expect(Respawn.isComingBack(tree)).toBe(true);
        expect(Respawn.nextRespawn(tree)).toMatchObject({ mode: 'refill', paused: false, owners: [] });
        expect(Respawn.respawnState(tree)).toMatchObject({ resting: true, paused: false, owners: [] });
        expect(Growth.growthAlertOf(tree.id)).toBeNull();
        expect(restLine(tree)).toMatchObject({ state: LINE_STATE.RUNNING });
        run(20000);
        expect(tree.usesRemaining).toBe(1);
        expect(Respawn.isResting(tree)).toBe(false);
        expect('tether' in tree).toBe(false);
    });

    it('its Orchard gone, it stays Bare and says it needs one, as before', () => {
        olderMat();
        const tree = bare(laid('sft_tree', { tether: 'tok_demolished_orchard' }));
        run(30000);
        expect(Respawn.isResting(tree)).toBe(true);
        expect(Respawn.isComingBack(tree)).toBe(false);
        expect(Respawn.nextRespawn(tree)).toMatchObject({ paused: true, owners: ['sft_orchard'] });
        expect(Growth.growthAlertOf(tree.id)).toEqual({ alert: ALERT.GROW_NEEDS_NEARBY, needs: ['sft_orchard'] });
        expect(restLine(tree)).toMatchObject({ state: LINE_STATE.PAUSED });
    });

    it('tied to none when its mat was first played, it stays Bare, as before', () => {
        olderMat();
        const tree = bare(laid('sft_tree', { tether: null }));
        run(30000);
        expect(Respawn.isResting(tree)).toBe(true);
        expect(Respawn.nextRespawn(tree)).toMatchObject({ paused: true, owners: ['sft_orchard'] });
    });

    it('with its own Orchard standing, it comes back while it stands', () => {
        olderMat();
        const orchard = laid('sft_orchard', { x: AT.x + 150 });
        const tree = bare(laid('sft_tree', { tether: orchard.id }));
        run(20500);
        expect(Respawn.isResting(tree)).toBe(false);
    });

    it('a tree put down by hand, not the mat\'s own, that no grove tied stays Bare, as before', () => {
        olderMat();
        const tree = bare(laid('sft_tree', { fixture: null }));
        run(30000);
        expect(Respawn.isResting(tree)).toBe(true);
        expect(Respawn.nextRespawn(tree)).toMatchObject({ paused: true });
    });
});

describe('⭐ a Region not yet entered: its trees are tied on its first tick', () => {
    /** The Region's board taken up as the live one, as travel does, its trees not yet tied. */
    function region(placements) {
        const board = BoardState.detachedBoard(placements.map(({ typeId, x = AT.x, y = AT.y }) => {
            const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
            instance.fixture = BoardState.FIXTURE.MAP;
            return { instance, x, y };
        }));
        expect(board.groveTethers).toBe(0);
        GameState.state.board = board;
        TileModifiers.rebuildAll();
        return BoardState.tokens().reduce((by, t) => ({ ...by, [t.typeId]: t }), {});
    }

    it('a tree with no Orchard of its kind on its mat is left untied and comes back by itself', () => {
        const { sft_tree: tree } = region([{ typeId: 'sft_tree' }]);
        run(100);
        expect(GameState.state.board.groveTethers).toBe(1);
        expect('tether' in tree).toBe(false);
        bare(tree);
        run(20500);
        expect(Respawn.isResting(tree)).toBe(false);
    });

    it('a tree with its Orchard in reach joins it, and stays Bare once that Orchard is gone', () => {
        const { sft_tree: tree, sft_orchard: orchard } = region([{ typeId: 'sft_tree' }, { typeId: 'sft_orchard', x: AT.x + 150 }]);
        run(100);
        expect(tree.tether).toBe(orchard.id);
        bare(tree);
        run(20500);
        expect(Respawn.isResting(tree)).toBe(false);
        BoardState.removeToken(orchard.id);
        bare(tree);
        run(30000);
        expect(Respawn.isResting(tree)).toBe(true);
    });

    it('a tree with an Orchard of its kind on its mat but out of reach is tied to none and stays Bare, as before', () => {
        const { sft_tree: tree } = region([{ typeId: 'sft_tree' }, { typeId: 'sft_orchard', x: AT.x + 900 }]);
        run(100);
        expect(tree.tether).toBeNull();
        bare(tree);
        run(30000);
        expect(Respawn.isResting(tree)).toBe(true);
    });

    it('a Stump with no Forest is tied to none and never regrows, as before', () => {
        const { sft_stump: stump } = region([{ typeId: 'sft_stump' }]);
        run(30000);
        expect(stump.tether).toBeNull();
        expect(BoardState.getTokenById(stump.id)?.typeId).toBe('sft_stump');
    });
});

describe('a Stump on an older save\'s mat that no Forest tied', () => {
    it('never regrows, as before', () => {
        olderMat();
        const stump = laid('sft_stump');
        run(30000);
        expect(BoardState.getTokenById(stump.id)?.typeId).toBe('sft_stump');
        expect('tether' in stump).toBe(false);
    });
});

describe('⭐ the shipped fruit trees: one its mat laid before its kind had an Orchard keeps coming back', () => {
    const owned = Object.keys(getAllTokenTypes()).filter((id) => {
        const r = respawnOf(getTokenType(id));
        return !id.startsWith('sft_') && r?.mode === 'refill' && r.needsNearby.length > 0 && !getTokenType(id)?.spawner;
    });

    it('the content has a fruit tree whose way back needs its Orchard', () => {
        expect(owned.length).toBeGreaterThan(0);
    });

    for (const id of owned) {
        it(`${id}: untied on an older mat it comes back; tied to none it stays Bare`, () => {
            olderMat();
            const standing = bare(laid(id));
            const orphan = bare(laid(id, { x: AT.x + 900, tether: null }));
            run(Respawn.restMsOf(standing) + 500);
            expect(Respawn.isResting(standing)).toBe(false);
            expect(Respawn.isResting(orphan)).toBe(true);
        });
    }
});
