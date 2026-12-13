import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import * as Foundations from '../systems/board/Foundations.js';
import * as FixedTokens from '../systems/board/FixedTokens.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import { TERRAIN, terrainGrid, encodeTerrain } from '../systems/atlas/TerrainMap.js';
import { createRegionRecord } from '../state/StateSchema.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⚠️ `BoardState.tokens` is wrapped so a test can tell a room check that ran from one answered from
 * the failure memo: every check walks the mat's Tokens, a remembered failure walks nothing.
 */
vi.mock('../systems/board/BoardState.js', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, tokens: vi.fn(actual.tokens) };
});

/**
 * ⭐ A Foundation's finished build with no room to stand asks `Foundations.hasRoomToBuild` every
 * tick. Its "no room" is remembered while nothing the push solver reads has changed; a remembered
 * "no room" that outlived a change freeing room would leave the Foundation waiting for ever, so every
 * way room can appear is tried below, and every answer is held to the question asked afresh (the
 * push solver itself, with the fixed set worked out again).
 */

const STEP = 160;
const MARGIN = 80;

const blockType = (size, extra = {}) => ({
    id: 'wb_block', name: 'WB Block', tokenType: 'passive', rarity: 'common', theme: 'fixture',
    uses: null, size, sprite: 's_industry', requiresHero: false, config: null, ...extra
});
const saplingType = (grows) => ({
    id: 'wb_sapling', name: 'WB Sapling', tokenType: 'resource', rarity: 'common', theme: 'fixture',
    uses: 10, size: 1, sprite: 's_nature', requiresHero: false, config: null,
    ...(grows ? { grows: { into: 'wb_tree', afterMs: 600000 } } : {})
});

registerTokenTypes({
    wb_found: {
        id: 'wb_found', name: 'WB Foundation', rarity: 'common', theme: 'fixture', uses: 1,
        sprite: 's_industry', foundation: { kind: 'wb_stone', skill: 'construction' }
    },
    wb_big: {
        id: 'wb_big', name: 'WB Big', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
    },
    wb_block: blockType(2),
    wb_sapling: saplingType(true),
    wb_tree: {
        id: 'wb_tree', name: 'WB Tree', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        uses: 10, size: 1, sprite: 's_nature', requiresHero: false, config: null
    },
    wb_wet: {
        id: 'wb_wet', name: 'WB Dock', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 1, sprite: 's_industry', requiresHero: false, config: null, standsOn: ['water']
    }
});

registerRecipePools({
    construction: [{
        id: 'wb_build_big', name: 'Build Big', levelRequirement: 1, foundationKinds: ['wb_stone'],
        inputs: [], outputs: [{ tokenId: 'wb_big', chance: 100, minQty: 1, maxQty: 1 }],
        durationMs: 1000, xp: 0
    }]
});

/** Lattice points `STEP` apart over the mat as it is now, `MARGIN` in from every edge. */
function lattice({ maxX = Infinity } = {}) {
    const points = [];
    for (let y = MARGIN; y <= matH() - MARGIN; y += STEP) {
        for (let x = MARGIN; x <= Math.min(maxX, matW() - MARGIN); x += STEP) points.push({ x, y });
    }
    return points;
}

/**
 * A lattice of `fill` Tokens (placed, so no build may push them) with the Foundation on the lattice
 * point nearest `at`. No room for a 2×2 in place or within 640 u.
 */
function foundationIn({ fill = 'fixture_passive', origin = BoardState.ORIGIN.PLACED, at = { x: matW() / 2, y: matH() / 2 }, maxX } = {}) {
    const points = lattice({ maxX });
    const centre = points.reduce((best, p) => (Math.hypot(p.x - at.x, p.y - at.y) < Math.hypot(best.x - at.x, best.y - at.y) ? p : best));
    let foundation = null;
    const tokens = [];
    for (const p of points) {
        if (p === centre) {
            foundation = placeAt('wb_found', p.x, p.y);
        } else {
            tokens.push(BoardState.addToken(BoardState.createTokenInstance(fill, 10, null, origin), p.x, p.y));
        }
    }
    return { foundation, tokens };
}

/** The question asked afresh: `hasRoomToBuild`'s push, the fixed set worked out again. */
function fresh(instance, typeId) {
    return !!MatPlacement.forceSpot(typeId, { x: instance.x, y: instance.y }, {
        excludeId: instance.id,
        fixedIds: FixedTokens.unpushableIds(instance.id),
        inPlace: true
    });
}

/** Ask twice (the second may come from the memo) and hold both to the question asked afresh. */
function expectSameAnswer(instance, typeId) {
    const first = Foundations.hasRoomToBuild(instance, typeId);
    const again = Foundations.hasRoomToBuild(instance, typeId);
    const truth = fresh(instance, typeId);
    expect(first).toBe(truth);
    expect(again).toBe(truth);
    return truth;
}

/** Whether a room check asked now runs (walks the mat) rather than answering from the memo. */
function checks(instance, typeId) {
    BoardState.tokens.mockClear();
    Foundations.hasRoomToBuild(instance, typeId);
    return BoardState.tokens.mock.calls.length > 0;
}

/** No room, remembered: the second ask runs nothing. */
function waiting(instance, typeId = 'wb_big') {
    expect(Foundations.hasRoomToBuild(instance, typeId)).toBe(false);
    expect(checks(instance, typeId)).toBe(false);
}

/** After a change: the same answer as afresh, and room. */
function roomNow(instance, typeId = 'wb_big') {
    expect(expectSameAnswer(instance, typeId)).toBe(true);
}

/** The eight lattice Tokens round `centre`. */
const ringOf = (tokens, centre) => tokens.filter(t => t !== centre && Math.max(Math.abs(t.x - centre.x), Math.abs(t.y - centre.y)) === STEP);

function standOn(map) {
    const region = createRegionRecord('region_wb');
    region.kind = 'settled';
    region.terrain = map;
    GameState.state.atlas = { activeRegionId: region.id, nextRegionNumber: 2, regions: { [region.id]: region }, seed: null };
    return region;
}

beforeEach(() => {
    GameState.initNew();
    clearMat();
    setMatTuning('matSteps', 8);
    setMatTuning('matAspect', 0.5);
    setMatTuning('tokenCap', 2000);
});

afterEach(() => { clearMat(); resetMatTuning(); });

describe('⭐ the same answers as the question asked afresh, over a matrix of boards, builds and places', () => {
    const BOARDS = {
        'placed lattice': () => foundationIn(),
        'spawned lattice (pushable)': () => foundationIn({ origin: BoardState.ORIGIN.SPAWNED }),
        'planted lattice': () => foundationIn({ fill: 'wb_sapling', origin: BoardState.ORIGIN.SPAWNED }),
        'placed lattice, Foundation in a corner': () => foundationIn({ at: { x: 0, y: 0 } }),
        'half the mat empty': () => foundationIn({ maxX: matW() / 2, at: { x: matW() / 2, y: matH() / 2 } }),
        'the ring round it gone': () => {
            const board = foundationIn();
            for (const t of ringOf(board.tokens, board.foundation)) BoardState.removeToken(t.id);
            return board;
        }
    };
    for (const steps of [8, 10]) {
        for (const [name, build] of Object.entries(BOARDS)) {
            it(`${steps} steps, ${name}`, () => {
                setMatTuning('matSteps', steps);
                const { foundation } = build();
                for (const typeId of ['wb_big', 'fixture_passive', 'wb_block', 'wb_wet']) expectSameAnswer(foundation, typeId);
            });
        }
    }

    it('the placed lattice really has no room for a 2×2 build, and the memo answers the repeat', () => {
        const { foundation } = foundationIn();
        waiting(foundation, 'wb_big');
    });
});

describe('⭐ a remembered "no room to build" is forgotten by every change that can free room', () => {
    it('Tokens taken off the mat (the ring round it, one at a time)', () => {
        const { foundation, tokens } = foundationIn();
        waiting(foundation);
        for (const t of ringOf(tokens, foundation)) {
            BoardState.removeToken(t.id);
            expectSameAnswer(foundation, 'wb_big');
        }
        roomNow(foundation);
    });

    it('Tokens moved away', () => {
        const { foundation, tokens } = foundationIn();
        waiting(foundation);
        const pile = tokens[0];
        for (const t of ringOf(tokens, foundation)) {
            BoardState.setTokenPoint(t.id, pile.x, pile.y);
            expectSameAnswer(foundation, 'wb_big');
        }
        roomNow(foundation);
    });

    it('the Foundation itself moved somewhere with room', () => {
        const { foundation } = foundationIn({ maxX: 900, at: { x: 0, y: matH() / 2 } });
        waiting(foundation);
        BoardState.setTokenPoint(foundation.id, 1100, matH() / 2);
        roomNow(foundation);
    });

    it('planted Tokens round it no longer planted (the registry), so the build may push them', () => {
        setMatTuning('matSteps', 12);
        setMatTuning('matAspect', 0.75);
        const centre = { x: 960, y: 720 };
        for (const p of lattice()) {
            if (Math.hypot(p.x - centre.x, p.y - centre.y) >= 350) placeAt('fixture_passive', p.x, p.y);
        }
        const foundation = placeAt('wb_found', centre.x, centre.y);
        for (let i = 0; i < 6; i++) {
            const a = i * Math.PI / 3;
            BoardState.addToken(BoardState.createTokenInstance('wb_sapling', 10, null, BoardState.ORIGIN.SPAWNED),
                centre.x + 150 * Math.cos(a), centre.y + 150 * Math.sin(a));
        }
        expect(fresh(foundation, 'wb_big')).toBe(false);
        waiting(foundation);
        registerTokenTypes({ wb_sapling: saplingType(false) });
        try {
            roomNow(foundation);
        } finally {
            registerTokenTypes({ wb_sapling: saplingType(true) });
        }
    });

    it('the build\'s own type made smaller (the registry)', () => {
        const { foundation } = foundationIn();
        waiting(foundation, 'wb_block');
        registerTokenTypes({ wb_block: blockType(1) });
        try {
            roomNow(foundation, 'wb_block');
        } finally {
            registerTokenTypes({ wb_block: blockType(2) });
        }
    });

    it('the mat grown', () => {
        const { foundation } = foundationIn({ at: { x: matW(), y: matH() / 2 } });
        waiting(foundation);
        setMatTuning('matSteps', 12);
        roomNow(foundation);
    });

    it('more overlap allowed', () => {
        const { foundation } = foundationIn();
        waiting(foundation);
        setMatTuning('overlapPct', 50);
        roomNow(foundation);
    });

    it('smaller hitboxes', () => {
        const { foundation } = foundationIn();
        waiting(foundation);
        setMatTuning('hitboxPct', 50);
        roomNow(foundation);
    });

    it('the ground changed under a board left untouched', () => {
        const grid = terrainGrid({ w: matW(), h: matH() });
        const region = standOn(encodeTerrain(grid, Array.from({ length: grid.cols * grid.rows }, () => TERRAIN.GRASS)));
        const { foundation } = foundationIn();
        waiting(foundation, 'wb_wet');
        region.terrain = encodeTerrain(grid, Array.from({ length: grid.cols * grid.rows }, () => TERRAIN.WATER));
        roomNow(foundation, 'wb_wet');
    });

    it('an enemy\'s step to open space ended, freeing the spot it held', () => {
        const { foundation, tokens } = foundationIn();
        for (const t of ringOf(tokens, foundation)) BoardState.removeToken(t.id);
        const stepper = tokens[0];
        BoardState.setStepPlan(stepper.id, { heroId: null, x: foundation.x, y: foundation.y, side: 1, done: false, leftoverMs: 0 });
        try {
            waiting(foundation);
            BoardState.setStepPlan(stepper.id, null);
            roomNow(foundation);
        } finally {
            BoardState.setStepPlan(stepper.id, null);
        }
    });

    it('a new game or a load (a new board)', () => {
        const { foundation } = foundationIn();
        waiting(foundation);
        GameState.initNew();
        const again = placeAt('wb_found', foundation.x, foundation.y);
        roomNow(again);
    });
});

describe('what the memo never holds', () => {
    it('a check with a `Cannot` anywhere on the mat always runs, and answers as afresh', () => {
        const { foundation, tokens } = foundationIn();
        const far = tokens[tokens.length - 1];
        BoardState.removeToken(far.id);
        placeAt('fixture_coast', far.x, far.y);
        expect(Foundations.hasRoomToBuild(foundation, 'wb_big')).toBe(false);
        expect(checks(foundation, 'wb_big')).toBe(true);
        expectSameAnswer(foundation, 'wb_big');
    });

    it('a build with room is never remembered: each ask checks', () => {
        const { foundation, tokens } = foundationIn();
        for (const t of ringOf(tokens, foundation)) BoardState.removeToken(t.id);
        expect(Foundations.hasRoomToBuild(foundation, 'wb_big')).toBe(true);
        expect(checks(foundation, 'wb_big')).toBe(true);
    });
});

describe('⭐ the Foundation that waits for room (BoardRunner)', () => {
    const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };

    beforeEach(() => {
        InventoryManager.init();
        SpriteLayer.init();
        const skills = {};
        for (const s of getAllSkillIds()) skills[s] = { level: 50, xp: 0 };
        GameState.state.heroes = [{ id: 'hero_1', name: 'hero_1', status: 'idle', level: 50, skills, hp: { current: 100, max: 100 } }];
    });

    it('holds its finished build while there is no room, and builds the tick after room appears', () => {
        const { foundation, tokens } = foundationIn();
        StationRecipe.setSelectedRecipe(BoardState.getTokenById(foundation.id), 'wb_build_big');
        Orders.orderAt('hero_1', { x: foundation.x, y: foundation.y });
        run(3000);
        expect(BoardState.getTokenById(foundation.id)?.alert).toBe(ALERT.NO_ROOM);
        expect(BoardState.tokens().some(t => t.typeId === 'wb_big')).toBe(false);

        for (const t of ringOf(tokens, foundation)) BoardState.removeToken(t.id);
        run(300);

        const built = BoardState.tokens().filter(t => t.typeId === 'wb_big');
        expect(built).toHaveLength(1);
        expect(built[0]).toMatchObject({ x: foundation.x, y: foundation.y });
        expect(BoardState.getTokenById(foundation.id)).toBeNull();
    });
});
