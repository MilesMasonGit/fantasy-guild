// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { farmlandContent, FARMLAND, FIELD, CAMP, WHEAT_SEED, PLANK, PLANT_FIELD } from './fixtures/farmland.js';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Planting from '../systems/board/Planting.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { countedRandom } from './fixtures/countedRandom.js';
import { stopSaveLoop } from './fixtures/saveLoop.js';
import { buildRateBook } from '../../cms/src/engine/ledger/rates.js';

/**
 * The ledger's planted Field against the game itself: a farmer at a Farmstead harvests a Wheat Field
 * grown on Farmland, and the Farmland is planted again the moment it is empty (the ledger's attentive
 * player). The time from one return to Farmland to the next is one planting as the game plays it; the
 * ledger's is its harvests' work plus its growing. The game's can only be longer, by the farmer's walk
 * to the Field and the tick the return takes, and the growing is most of it.
 */

const LAND = { x: 700, y: 500 };
const CAMP_AT = { x: 700, y: 650 };
const STEP_MS = 1000;
const PLAY_MS = 30 * 60_000;

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

const { stream, seeded } = countedRandom();
const realRandom = Math.random;
const motion = { state: 7 };
function motionRandom() {
    motion.state = (motion.state + 0x6D2B79F5) | 0;
    let t = motion.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    Math.random = seeded;
    HeroMotion.setRandomForTests(motionRandom);
    SettingsManager.init();
    EngineBootstrap.init();
    AudioSystem.init();
    GameLoop.stop();
});

afterEach(stopSaveLoop);

afterAll(() => {
    Math.random = realRandom;
    HeroMotion.setRandomForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

/** Plant the Farmland with the Field's seeds, given to the Bank first. */
function replant(land) {
    InventoryManager.addItem(WHEAT_SEED, 2);
    expect(Planting.plant(land, PLANT_FIELD)).toEqual({ success: true });
}

/**
 * Play the Field for half an hour with `supports` beside its Farmland, planting it again whenever it is
 * empty: `{ gameMs, ledgerMs, fields, gaps }`, the game's time from one return to Farmland to the next
 * on average and the ledger's one planting (its harvests' work and its growing) with the same supports.
 */
function playPlanted(supports = []) {
    stream.state = 41;
    stream.draws = 0;
    motion.state = 7;
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    const [farmer] = fixtures.makeHeroes(1, { farming: 2 });
    const land = fixtures.placeAt(FARMLAND, LAND.x, LAND.y);
    land.paid = { items: [{ itemId: PLANK, quantity: 2 }], coins: 10 };
    fixtures.placeAt(CAMP, CAMP_AT.x, CAMP_AT.y);
    for (const [i, id] of supports.entries()) fixtures.placeAt(id, LAND.x + 150, LAND.y - 100 * i);
    TileModifiers.rebuildAll();
    replant(land);
    expect(fixtures.orderAt(farmer.id, CAMP_AT).success).toBe(true);

    const returns = [];
    let fields = 0;
    let wasField = false;
    for (let t = STEP_MS; t <= PLAY_MS; t += STEP_MS) {
        GameLoop.runHandlers(STEP_MS);
        const here = BoardState.tokens().find(x => x.x === LAND.x && x.y === LAND.y);
        if (here.typeId === FIELD && !wasField) fields++;
        wasField = here.typeId === FIELD;
        if (here.typeId === FARMLAND && !Planting.isGrowing(here)) {
            returns.push(t);
            replant(here);
        }
    }
    const gaps = returns.slice(1).map((t, i) => t - returns[i]);
    const c = farmlandContent();
    const rate = buildRateBook({ items: c.items, tokens: c.tokens, recipePools: c.recipePools, effects: {} })
        .rateOf({ token: FIELD, recipe: PLANT_FIELD }, { supports });
    return {
        gameMs: gaps.reduce((a, b) => a + b, 0) / gaps.length,
        ledgerMs: rate.lifecycle.cycles * 3_600_000 / rate.cyclesPerHour,
        fields, gaps
    };
}

/** The game's planting is the ledger's and at most the walk and the return's tick more, the same every time. */
function expectMatch({ gameMs, ledgerMs, fields, gaps }, expectedLedgerMs) {
    expect(ledgerMs).toBeCloseTo(expectedLedgerMs, 6);
    expect(fields).toBeGreaterThan(20);
    expect(gameMs).toBeGreaterThanOrEqual(ledgerMs);
    expect(gameMs / ledgerMs).toBeLessThan(1.1);
    expect(Math.max(...gaps) - Math.min(...gaps)).toBeLessThanOrEqual(2 * STEP_MS);
}

// ⚠️ Measured on this fixture: every planting the game plays runs the ledger's time and one second more (the walk and the return's tick).
describe('the ledger\'s planted Field against the game\'s own loop', () => {
    it('alone: 3 harvests and 30 s growing, 33 s by the ledger', () => {
        expectMatch(playPlanted(), 33_000);
    }, 120_000);

    it('beside a Well: Grow Time on the Farmland halves the growing, 18 s by the ledger', () => {
        expectMatch(playPlanted(['fl_well']), 18_000);
    }, 120_000);

    it('beside a Composter: Abundance on the Field gives 5 harvests, 35 s by the ledger', () => {
        expectMatch(playPlanted(['fl_composter']), 35_000);
    }, 120_000);
});
