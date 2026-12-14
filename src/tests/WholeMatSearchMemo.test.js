import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import * as Placement from '../systems/board/Placement.js';
import * as EffectActions from '../systems/board/EffectActions.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { KEYWORD } from '../systems/effects/statements.js';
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
 * ⚠️ `BoardState.tokens` is wrapped so a test can tell a search that ran from one answered from
 * the failure memo: every search walks the mat's Tokens, a remembered failure walks nothing.
 */
vi.mock('../systems/board/BoardState.js', async (importOriginal) => {
    const actual = await importOriginal();
    return { ...actual, tokens: vi.fn(actual.tokens) };
});

/**
 * ⭐ The whole-mat search (`MatPlacement.findSpotAnywhere`) remembers that it found no room, as
 * `findSpot` does, while nothing it reads has changed: a station whose Token has nowhere to go asks
 * it every tick. A remembered "no room" that outlived a change freeing room would leave the station
 * waiting for ever, so every way room can appear is tried below, and every answer is held to the
 * search made afresh (`plan` turns the memo off and changes nothing else when no `Cannot` is in play).
 */

registerTokenTypes({
    /** The 2×2 a station makes: no gap on a 160 u lattice of 1×1s holds it. */
    wm_big: {
        id: 'wm_big', name: 'WM Big', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
    },
    /** A 2×2 blocker that can be made 1×1 by re-registering it. */
    wm_block: {
        id: 'wm_block', name: 'WM Block', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
    },
    wm_wet: {
        id: 'wm_wet', name: 'WM Boat', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 1, sprite: 's_industry', requiresHero: false, config: null, standsOn: ['water']
    },
    wm_anchor: {
        id: 'wm_anchor', name: 'WM Leyline', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 1, sprite: 's_industry', requiresHero: false, config: null
    },
    wm_near: {
        id: 'wm_near', name: 'WM Crystal', tokenType: 'passive', rarity: 'common', theme: 'fixture',
        uses: null, size: 1, sprite: 's_industry', requiresHero: false, config: null, standsNear: ['wm_anchor']
    },
    wm_station: {
        id: 'wm_station', name: 'WM Station', tokenType: 'station', rarity: 'common', theme: 'fixture',
        uses: 900, sprite: 's_flask', requiresHero: false,
        config: { skill: 'wm_skill', skillRequired: 1, cycleTimeMs: 1000, xp: 0 },
        statements: [{ id: 'stm_wm_station', keyword: KEYWORD.STATION, payload: { skill: 'wm_skill' } }]
    }
});

registerRecipePools({
    wm_skill: [{
        id: 'wm_make_big', levelRequirement: 0, requiresContext: [], inputs: [],
        outputs: [{ tokenId: 'wm_big', minQty: 1, maxQty: 1, chance: 100 }],
        durationMs: 1000, xp: 0
    }]
});

const STEP = 160;
const MARGIN = 80;

/** Lattice points `STEP` apart over the mat as it is now, `MARGIN` in from every edge. */
function lattice({ step = STEP, margin = MARGIN, maxX = Infinity } = {}) {
    const points = [];
    for (let y = margin; y <= matH() - margin; y += step) {
        for (let x = margin; x <= Math.min(maxX, matW() - margin); x += step) points.push({ x, y });
    }
    return points;
}

/** The four lattice Tokens round the lattice cell whose top-left point is `(x, y)`. */
function cellCorners(tokens, x, y) {
    const at = (px, py) => tokens.find(t => t.x === px && t.y === py);
    return [at(x, y), at(x + STEP, y), at(x, y + STEP), at(x + STEP, y + STEP)];
}

/** The 1×1 passives of a full lattice: no room for a 2×2 or a 1×1 anywhere on the mat. */
function fillLattice(options) {
    return lattice(options).map(p => placeAt('fixture_passive', p.x, p.y));
}

const search = (typeId, point, options = {}) => MatPlacement.findSpotAnywhere(typeId, point, options);
/** The same search made afresh: `plan` keeps both memos out of it and, with no `Cannot`, changes nothing else. */
const fresh = (typeId, point, options = {}) => MatPlacement.findSpotAnywhere(typeId, point, { ...options, plan: {} });

/** Ask twice (the second may come from the memo) and hold both to the search made afresh. */
function expectSameAnswer(typeId, point, options = {}) {
    const first = search(typeId, point, options);
    const again = search(typeId, point, options);
    const truth = fresh(typeId, point, options);
    expect(first).toEqual(truth);
    expect(again).toEqual(truth);
    return truth;
}

/** Whether a search asked now runs (walks the mat) rather than answering from the memo. */
function searches(typeId, point, options = {}) {
    BoardState.tokens.mockClear();
    search(typeId, point, options);
    return BoardState.tokens.mock.calls.length > 0;
}

function standOn(map) {
    const region = createRegionRecord('region_wm');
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

describe('⭐ the same answers as a search made afresh, over a matrix of mats, boards, types and points', () => {
    const MATS = [{ steps: 8, aspect: 0.5 }, { steps: 9, aspect: 0.62 }];
    const BOARDS = {
        full: () => fillLattice(),
        'a 1×1 hole': () => {
            const tokens = fillLattice();
            BoardState.removeToken(tokens[Math.floor(tokens.length / 2)].id);
        },
        'a 2×2 hole': () => {
            const tokens = fillLattice();
            for (const t of cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP)) BoardState.removeToken(t.id);
        },
        'half empty': () => fillLattice({ maxX: matW() / 2 }),
        'empty': () => {}
    };
    const TYPES = ['fixture_passive', 'wm_big'];
    const points = () => [
        { x: MARGIN, y: MARGIN },
        { x: matW() / 2, y: matH() / 2 },
        { x: 37.5, y: matH() - 28.75 },
        { x: MARGIN + 3.5 * STEP, y: MARGIN + 1.5 * STEP }
    ];

    for (const mat of MATS) {
        for (const [board, build] of Object.entries(BOARDS)) {
            it(`${mat.steps} steps at ${mat.aspect}, ${board}`, () => {
                setMatTuning('matSteps', mat.steps);
                setMatTuning('matAspect', mat.aspect);
                build();
                for (const typeId of TYPES) {
                    for (const point of points()) {
                        expectSameAnswer(typeId, point);
                        expectSameAnswer(typeId, point, { excludeId: BoardState.tokens()[0]?.id });
                    }
                }
            });
        }
    }

    it('the full mat really has no room for either type, and the memo answers the repeat', () => {
        fillLattice();
        const at = { x: MARGIN, y: MARGIN };
        expect(search('wm_big', at)).toBeNull();
        expect(search('fixture_passive', at)).toBeNull();
        expect(searches('wm_big', at)).toBe(false);
        expect(searches('fixture_passive', at)).toBe(false);
    });
});

describe('⭐ a remembered "no room" is forgotten by every change that can free room', () => {
    const AT = { x: MARGIN, y: MARGIN };

    /** No room for `typeId`, remembered: the second ask runs no search. */
    function waitingFor(typeId, at = AT) {
        expect(search(typeId, at)).toBeNull();
        expect(searches(typeId, at)).toBe(false);
    }

    /** After a change: the same answer as afresh, and room. */
    function roomNow(typeId, at = AT) {
        const spot = expectSameAnswer(typeId, at);
        expect(spot).not.toBeNull();
        return spot;
    }

    it('a Token taken off the mat (each of four, the last opening the hole)', () => {
        const tokens = fillLattice();
        waitingFor('wm_big');
        const corners = cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP);
        for (const t of corners.slice(0, 3)) {
            BoardState.removeToken(t.id);
            expectSameAnswer('wm_big', AT);
            expect(search('wm_big', AT)).toBeNull();
        }
        BoardState.removeToken(corners[3].id);
        roomNow('wm_big');
    });

    it('a Token moved', () => {
        const tokens = fillLattice();
        waitingFor('wm_big');
        const corners = cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP);
        const pile = tokens[tokens.length - 1];
        for (const t of corners) {
            BoardState.setTokenPoint(t.id, pile.x, pile.y);
            expectSameAnswer('wm_big', AT);
        }
        roomNow('wm_big');
    });

    it('a push carried out', () => {
        const tokens = fillLattice();
        waitingFor('wm_big');
        const corners = cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP);
        const pile = tokens[tokens.length - 1];
        BoardState.applyPushes(corners.map(t => ({ id: t.id, x: pile.x, y: pile.y })));
        roomNow('wm_big');
    });

    /** 2×2 blockers 320 u apart: no room for a 2×2 (288 u between them), room once they are 1×1 (208 u). */
    function bigBlockers() {
        const blockers = [];
        for (let y = 144; y <= matH() - 144; y += 320) {
            for (let x = 144; x <= matW() - 144; x += 320) blockers.push(placeAt('wm_block', x, y));
        }
        return blockers;
    }

    it('a Token transformed into a smaller one, one at a time', () => {
        const blockers = bigBlockers();
        waitingFor('wm_big');
        for (const b of blockers) {
            expect(EffectActions.transformInstance(b, 'fixture_passive', { cause: 'rule' })).not.toBeNull();
            expectSameAnswer('wm_big', AT);
        }
        roomNow('wm_big');
    });

    it('a Token type made smaller in the registry', () => {
        bigBlockers();
        waitingFor('wm_big');
        registerTokenTypes({
            wm_block: {
                id: 'wm_block', name: 'WM Block', tokenType: 'passive', rarity: 'common', theme: 'fixture',
                uses: null, size: 1, sprite: 's_industry', requiresHero: false, config: null
            }
        });
        try {
            roomNow('wm_big');
        } finally {
            registerTokenTypes({
                wm_block: {
                    id: 'wm_block', name: 'WM Block', tokenType: 'passive', rarity: 'common', theme: 'fixture',
                    uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
                }
            });
        }
    });

    it('the made Token\'s own type made smaller in the registry', () => {
        fillLattice({ step: 256 });
        waitingFor('wm_block');
        registerTokenTypes({
            wm_block: {
                id: 'wm_block', name: 'WM Block', tokenType: 'passive', rarity: 'common', theme: 'fixture',
                uses: null, size: 1, sprite: 's_industry', requiresHero: false, config: null
            }
        });
        try {
            roomNow('wm_block');
        } finally {
            registerTokenTypes({
                wm_block: {
                    id: 'wm_block', name: 'WM Block', tokenType: 'passive', rarity: 'common', theme: 'fixture',
                    uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
                }
            });
        }
    });

    it('the mat grown', () => {
        fillLattice();
        waitingFor('wm_big');
        setMatTuning('matSteps', 10);
        const spot = roomNow('wm_big');
        expect(spot.x).toBeGreaterThan(1280 - 144);
    });

    it('the mat made taller', () => {
        fillLattice();
        waitingFor('wm_big');
        setMatTuning('matAspect', 0.8);
        roomNow('wm_big');
    });

    it('more overlap allowed', () => {
        fillLattice();
        waitingFor('wm_big');
        setMatTuning('overlapPct', 50);
        roomNow('wm_big');
    });

    it('smaller hitboxes', () => {
        fillLattice();
        waitingFor('wm_big');
        setMatTuning('hitboxPct', 50);
        roomNow('wm_big');
    });

    it('the ground changed under a board left untouched', () => {
        const grid = terrainGrid({ w: matW(), h: matH() });
        const leftWater = encodeTerrain(grid, Array.from({ length: grid.cols * grid.rows },
            (_, i) => ((i % grid.cols) < grid.cols / 2 ? TERRAIN.WATER : TERRAIN.GRASS)));
        const region = standOn(leftWater);
        fillLattice({ maxX: matW() / 2 });
        waitingFor('wm_wet');
        region.terrain = encodeTerrain(grid, Array.from({ length: grid.cols * grid.rows }, () => TERRAIN.WATER));
        roomNow('wm_wet');
    });

    it('an enemy\'s step to open space ended, freeing the spot it held', () => {
        const tokens = fillLattice();
        const corners = cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP);
        for (const t of corners) BoardState.removeToken(t.id);
        const hole = { x: MARGIN + 3.5 * STEP, y: MARGIN + 1.5 * STEP };
        const stepper = tokens[tokens.length - 1];
        BoardState.setStepPlan(stepper.id, { heroId: null, x: hole.x, y: hole.y, side: 1, done: false, leftoverMs: 0 });
        try {
            waitingFor('wm_big');
            BoardState.setStepPlan(stepper.id, null);
            roomNow('wm_big');
        } finally {
            BoardState.setStepPlan(stepper.id, null);
        }
    });

    it('what a Token must stand near arrived', () => {
        const tokens = fillLattice();
        const hole = tokens[Math.floor(tokens.length / 2)];
        BoardState.removeToken(hole.id);
        waitingFor('wm_near');
        const beside = tokens.find(t => t !== hole && Math.hypot(t.x - hole.x, t.y - hole.y) === STEP);
        placeAt('wm_anchor', beside.x, beside.y);
        roomNow('wm_near');
    });

    it('a new game or a load (a new board)', () => {
        fillLattice();
        waitingFor('wm_big');
        GameState.initNew();
        roomNow('wm_big');
    });

    it('a board whose Tokens were swapped out wholesale (the dev tools\' clear)', () => {
        fillLattice();
        waitingFor('wm_big');
        GameState.state.board.tokens = {};
        roomNow('wm_big');
    });
});

describe('what the memo never holds', () => {
    const AT = { x: MARGIN, y: MARGIN };

    it('a search with a `plan` (an arrival landing) always runs', () => {
        fillLattice();
        expect(fresh('wm_big', AT)).toBeNull();
        BoardState.tokens.mockClear();
        fresh('wm_big', AT);
        expect(BoardState.tokens).toHaveBeenCalled();
    });

    it('a search with a `Cannot` anywhere on the mat always runs, and answers as afresh', () => {
        const tokens = fillLattice();
        BoardState.removeToken(tokens[5].id);
        placeAt('fixture_coast', tokens[5].x, tokens[5].y);
        expect(search('wm_big', AT)).toBeNull();
        expect(searches('wm_big', AT)).toBe(true);
        expectSameAnswer('wm_big', AT);
    });

    it('a success is never remembered: each ask searches', () => {
        fillLattice({ maxX: matW() / 2 });
        const spot = search('wm_big', AT);
        expect(spot).not.toBeNull();
        expect(searches('wm_big', AT)).toBe(true);
    });
});

describe('⭐ the station that waits for room (Placement.hasRoomForProduct, BoardRunner)', () => {
    function makeHero(id) {
        const skills = {};
        for (const s of getAllSkillIds()) skills[s] = { level: 50, xp: 0 };
        return { id, name: id, status: 'idle', level: 50, skills, hp: { current: 100, max: 100 } };
    }

    const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };

    beforeEach(() => {
        InventoryManager.init();
        SpriteLayer.init();
        GameState.state.heroes = [makeHero('hero_1')];
    });

    /** A full lattice with the station on its first point, set to make a 2×2. */
    function waitingStation() {
        const points = lattice();
        const station = BoardState.createTokenInstance('wm_station', tokenStartingUses('wm_station'));
        BoardState.addToken(station, points[0].x, points[0].y);
        station.selectedRecipeId = 'wm_make_big';
        const tokens = points.slice(1).map(p => placeAt('fixture_passive', p.x, p.y));
        Orders.orderAt('hero_1', points[0]);
        return { station, tokens };
    }

    it('says no room while the mat is full, from the memo after the first ask, and yes once room appears', () => {
        const { station, tokens } = waitingStation();
        expect(Placement.hasRoomForProduct(station.id, 'wm_big')).toBe(false);
        BoardState.tokens.mockClear();
        expect(Placement.hasRoomForProduct(station.id, 'wm_big')).toBe(false);
        expect(BoardState.tokens).not.toHaveBeenCalled();
        for (const t of cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP)) BoardState.removeToken(t.id);
        expect(Placement.hasRoomForProduct(station.id, 'wm_big')).toBe(true);
    });

    it('a station holding a finished cycle makes its Token the tick after room appears', () => {
        const { station, tokens } = waitingStation();
        run(3000);
        expect(station.alert).toBe(ALERT.NO_ROOM);
        expect(BoardState.tokens().some(t => t.typeId === 'wm_big')).toBe(false);

        for (const t of cellCorners(tokens, MARGIN + 3 * STEP, MARGIN + STEP)) BoardState.removeToken(t.id);
        run(200);

        const made = BoardState.tokens().filter(t => t.typeId === 'wm_big');
        expect(made).toHaveLength(1);
        expect(Math.hypot(made[0].x - (MARGIN + 3.5 * STEP), made[0].y - (MARGIN + 1.5 * STEP))).toBeLessThan(60);
        expect(station.alert).not.toBe(ALERT.NO_ROOM);
    });
});
