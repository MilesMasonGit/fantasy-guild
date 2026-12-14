import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TimedChanges from '../systems/board/TimedChanges.js';
import * as PassiveProduction from '../systems/board/PassiveProduction.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Respawn from '../systems/board/Respawn.js';
import { EVENT_CLOCK } from '../systems/board/EventTokens.js';
import { isGuildHall } from '../systems/board/MatCap.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { setHallSky, WISHING_WELL_STAR, BANK_TABS_STAR } from '../config/guildUpgrades.js';
import { resetMatTuning } from '../config/matTuning.js';
import { withRequiredThree } from './fixtures/hallSky.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Every Token passes through Passive Production every tick; the Guild Hall builds its lines (its
 * own and its stars') only on the tick a lap ends, and asks the rest of the time only whether it pays
 * anything. Every step below is held to Passive Production as it was (a copy of it, over the same
 * public pieces): the same clocks written or left alone, the same payouts, over a matrix of Tokens,
 * held ranks, skies, clocks (an old save's per-line clocks too) and step sizes.
 *
 * And a Token whose rest or event rows apply runs them while one at full charges runs only its type's
 * rows, which are shared by every Token of the type and never grow.
 */

const item = (id) => ({
    id, name: id, type: 'material', sprite: 'i_wood_oak', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
registerItems({ ph_seed: item('ph_seed'), ph_wood: item('ph_wood'), item_water: item('item_water') });

const base = (id, extra) => ({ id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', ...extra });

registerTokenTypes({
    ph_hall: base('ph_hall', { isGuildHall: true, trickle: [{ itemId: 'ph_seed', quantity: 1 }, { itemId: 'ph_wood', quantity: 2 }, { itemId: 'ph_seed', quantity: 1 }] }),
    ph_bare_hall: base('ph_bare_hall', { isGuildHall: true }),
    token_guild_hall: base('token_guild_hall', {}),
    ph_shrine: base('ph_shrine', { trickle: [{ itemId: 'ph_wood', quantity: 1 }] }),
    ph_part_broken: base('ph_part_broken', { trickle: [{ itemId: 'ph_seed', quantity: 0 }, { quantity: 1 }, { itemId: 'ph_wood', quantity: '3' }] }),
    ph_all_broken: base('ph_all_broken', { trickle: [{ itemId: 'ph_seed', quantity: 0 }, { quantity: 1 }, { itemId: '', quantity: 2 }, { itemId: 'ph_wood', quantity: -1 }, { itemId: 'ph_wood', quantity: 'many' }, null] }),
    ph_empty_trickle: base('ph_empty_trickle', { trickle: [] }),
    ph_plain: base('ph_plain', {}),
    ph_vein: base('ph_vein', {
        uses: 3, requiresHero: true, respawn: { mode: 'refill', afterMs: 60000 },
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] }
    })
});

/** Passive Production's step as it was before the lines were left unbuilt between laps. */
function referenceAdvance(instance, delta) {
    if (!(delta > 0) || !instance) return 0;
    const def = getTokenType(instance.typeId);
    if (!(Array.isArray(def?.trickle) && def.trickle.length) && !isGuildHall(instance)) return 0;
    const lines = PassiveProduction.linesOf(instance, def);
    if (!lines.length) return 0;
    const clocks = instance.clocks && typeof instance.clocks === 'object' ? instance.clocks : (instance.clocks = {});
    const lap = PassiveProduction.lapMs();
    const clock = PassiveProduction.elapsedOf(instance) + delta;
    delete clocks.trickle;
    const laps = Math.floor(clock / lap);
    clocks.passiveMs = clock - laps * lap;
    if (laps <= 0) return 0;
    let paid = 0;
    for (const line of lines) {
        SpriteLayer.addSprite('item', line.itemId, laps * line.quantity, instance.id);
        paid += laps * line.quantity;
    }
    return paid;
}

const TYPES = ['ph_hall', 'ph_bare_hall', 'token_guild_hall', 'ph_shrine', 'ph_part_broken', 'ph_all_broken', 'ph_empty_trickle', 'ph_plain'];
const RANKS = {
    'nothing held': {},
    'the Well at rank 0': { [WISHING_WELL_STAR]: 0 },
    'the Well at rank 1': { [WISHING_WELL_STAR]: 1 },
    'the Well at rank 3': { [WISHING_WELL_STAR]: 3 },
    'the Well past its top': { [WISHING_WELL_STAR]: 99 },
    'a star with no lines held': { [BANK_TABS_STAR]: 2 },
    'no ranks at all': null
};
const SKIES = { 'the Well in the sky': () => setHallSky(withRequiredThree({})), 'an empty sky': () => setHallSky({}) };
const CLOCKS = {
    'no clocks': undefined,
    'part-way through a lap': { passiveMs: 590000 },
    'an old save\'s per-line clocks': { trickle: [300000, 50000] },
    'an old save\'s clocks past a lap': { trickle: [1300000, 'x', -5] },
    'other clocks only': { growMs: 5 }
};
const STEPS = [100, 0, -1, NaN, 1000, 600000, 1500000, 100];

let sprites;

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    clearMat();
    sprites = [];
    vi.spyOn(SpriteLayer, 'addSprite').mockImplementation((kind, itemId, quantity, source) => {
        sprites.push({ kind, itemId, quantity, source });
        return null;
    });
});

afterEach(() => {
    vi.restoreAllMocks();
    clearMat();
    resetMatTuning();
    setHallSky(withRequiredThree({}));
});

describe('⭐ Passive Production pays and keeps its clock exactly as it did', () => {
    for (const [skyName, sky] of Object.entries(SKIES)) {
        for (const [ranksName, ranks] of Object.entries(RANKS)) {
            it(`${skyName}, ${ranksName}`, () => {
                sky();
                GameState.state.progress.guildUpgrades = ranks;
                let pays = 0;
                for (const typeId of TYPES) {
                    for (const [clocksName, clocks] of Object.entries(CLOCKS)) {
                        const was = placeAt(typeId, 100, 100);
                        const now = placeAt(typeId, 300, 100);
                        if (clocks) {
                            was.clocks = structuredClone(clocks);
                            now.clocks = structuredClone(clocks);
                        }
                        for (const delta of STEPS) {
                            sprites = [];
                            const paidWas = referenceAdvance(was, delta);
                            const spritesWas = sprites.map(s => ({ ...s, source: s.source === was.id ? 'self' : s.source }));
                            sprites = [];
                            const paidNow = PassiveProduction.advance(now, delta);
                            const spritesNow = sprites.map(s => ({ ...s, source: s.source === now.id ? 'self' : s.source }));
                            const where = `${typeId}, ${clocksName}, a step of ${delta}`;
                            expect(paidNow, where).toBe(paidWas);
                            expect(spritesNow, where).toEqual(spritesWas);
                            expect(now.clocks, where).toStrictEqual(was.clocks);
                            pays += paidWas;
                        }
                        BoardState.removeToken(was.id);
                        BoardState.removeToken(now.id);
                    }
                }
                expect(pays).toBeGreaterThan(0);
            });
        }
    }

    it('the matrix meets a Hall that pays only by its stars, and one that pays nothing', () => {
        setHallSky(withRequiredThree({}));
        const bare = placeAt('ph_bare_hall', 100, 100);
        GameState.state.progress.guildUpgrades = { [WISHING_WELL_STAR]: 2 };
        expect(PassiveProduction.linesOf(bare)).toEqual([{ itemId: 'item_water', quantity: 20, source: 'hall_star' }]);
        GameState.state.progress.guildUpgrades = { [BANK_TABS_STAR]: 2 };
        expect(PassiveProduction.linesOf(bare)).toEqual([]);
        expect(PassiveProduction.advance(bare, 1500000)).toBe(0);
        expect(bare.clocks?.passiveMs).toBeUndefined();
    });

    it('a rank bought mid-lap pays at the new amount on the lap that ends after it', () => {
        setHallSky(withRequiredThree({}));
        const hall = placeAt('ph_bare_hall', 100, 100);
        GameState.state.progress.guildUpgrades = { [WISHING_WELL_STAR]: 1 };
        PassiveProduction.advance(hall, PassiveProduction.lapMs() - 100);
        expect(sprites).toEqual([]);
        GameState.state.progress.guildUpgrades[WISHING_WELL_STAR] = 4;
        PassiveProduction.advance(hall, 100);
        expect(sprites).toEqual([{ kind: 'item', itemId: 'item_water', quantity: 40, source: hall.id }]);
    });
});

describe('⭐ the timed rows a Token runs: its type\'s, and its own while they apply', () => {
    const step = (instance, ms) => { for (let t = 0; t < ms; t += 1000) TimedChanges.advance(instance, 1000); };

    it('a resting vein refills; one of the same type at full charges keeps no rest clock, before and after', () => {
        const full = placeAt('ph_vein', 100, 100);
        const empty = placeAt('ph_vein', 400, 100);
        empty.usesRemaining = 0;
        step(full, 5000);
        step(empty, 5000);
        expect(empty.clocks[Respawn.CLOCK]).toBe(5000);
        expect(full.clocks?.[Respawn.CLOCK]).toBeUndefined();
        step(empty, 60000);
        expect(empty.usesRemaining).toBe(3);
        step(full, 120000);
        expect(full.clocks?.[Respawn.CLOCK]).toBeUndefined();
        expect(full.usesRemaining).toBe(3);

        full.usesRemaining = 0;
        step(full, 65000);
        expect(full.usesRemaining).toBe(3);
    });

    it('an event vein runs its event row and, while it rests, its rest row too', () => {
        const vein = placeAt('ph_vein', 100, 100);
        vein.event = { id: 'ev_ph', kind: 'node', lastsMs: 90000 };
        step(vein, 3000);
        expect(vein.clocks[EVENT_CLOCK]).toBe(3000);
        expect(vein.clocks[Respawn.CLOCK]).toBeUndefined();
        vein.usesRemaining = 0;
        step(vein, 3000);
        expect(vein.clocks[EVENT_CLOCK]).toBe(6000);
        expect(vein.clocks[Respawn.CLOCK]).toBe(3000);
        const other = placeAt('ph_vein', 400, 100);
        step(other, 3000);
        expect(other.clocks?.[EVENT_CLOCK]).toBeUndefined();
        expect(other.clocks?.[Respawn.CLOCK]).toBeUndefined();
        step(vein, 90000);
        expect(BoardState.getTokenById(vein.id)).toBeNull();
    });
});
