// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { stopSaveLoop } from './fixtures/saveLoop.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import { EventBus } from '../systems/core/EventBus.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { enemyCampType } from './fixtures/enemyCamp.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { resetMatTuning } from '../config/matTuning.js';
import { xpForLevel } from '../utils/XPCurve.js';
import { ELIXIR_FIGHTS } from '../config/loopConstants.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { countedRandom } from './fixtures/countedRandom.js';
import { withoutShippedPerks } from './fixtures/noPerks.js';

withoutShippedPerks();

/**
 * A Melee hero at an enemy camp carrying Milk, a drink for fights (+5 % Melee XP for each fight,
 * a dose lasting `ELIXIR_FIGHTS` fights): time away plays the same 1000 ms steps through the same
 * handlers as the plain loop, so the Milk left, the dose's count, the Melee XP, the kills and every
 * random draw end the same.
 */

const NOW = 1_800_000_000_000;
const AWAY_MS = 12 * 60_000;

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

registerEffects({
    fdc_draught: {
        id: 'fdc_draught', name: 'Melee Draught',
        statements: [{ ...makeStatement(KEYWORD.PROVIDES), payload: { type: 'XP_BONUS', bucket: 'percentage', value: 0.05, category: 'melee' }, to: { mode: 'all', value: '' } }]
    },
    fdc_milk_drink: {
        id: 'fdc_milk_drink', name: 'Milk',
        statements: [{
            ...makeStatement(KEYWORD.APPLIES), chargeDelta: 0, target: { role: 'actor' },
            when: { event: 'COMBAT_ENGAGED', scope: 'nearby' },
            payload: { effectId: 'fdc_draught', scale: 1, durationMs: 0, chance: 100, forFight: true }
        }]
    }
});
registerItems({
    fdc_milk: { id: 'fdc_milk', name: 'Milk', type: 'drink', equipSlot: 'drink', stackable: true, effects: [{ effectId: 'fdc_milk_drink' }] }
});
registerTokenTypes({
    fdc_foe: {
        id: 'fdc_foe', name: 'fdc_foe', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_crime', requiresHero: true,
        enemy: { level: 1, style: 'melee', hp: 20 },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 7, inputs: [], outputs: [] }
    }
});
const CAMP = enemyCampType('fdc_foe', { intervalMs: 2000 });

const { stream, seeded } = countedRandom();
const realRandom = Math.random;

function buildBoard() {
    stream.state = 41;
    stream.draws = 0;
    resetMatTuning();
    GameState.initNew();
    BoardCombat.clearAll();
    InventoryManager.init();
    const [hero] = fixtures.makeHeroes(1, {});
    hero.skills.melee = { level: 20, xp: xpForLevel(20) };
    HeroManager.updateHeroFromSkills(hero);
    hero.hp = { current: 5000, max: 5000 };
    InventoryManager.addItem('fdc_milk', 3);
    expect(EquipmentManager.equipItem(hero.id, 'fdc_milk').success).toBe(true);
    const camp = fixtures.placeAt(CAMP, 400, 400);
    fixtures.orderAt(hero.id, { x: camp.x, y: camp.y });
    TileModifiers.rebuildAll();
    return hero.id;
}

function listen() {
    const seen = { engaged: 0, drunk: 0 };
    const offs = [
        EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, () => { seen.engaged++; }),
        EventBus.subscribe(ENGINE_EVENTS.HERO_CONSUMED, (p) => { if (p?.itemId === 'fdc_milk') seen.drunk++; })
    ];
    return { seen, stop: () => { offs.forEach(off => off()); return seen; } };
}

const end = (heroId, seen) => {
    const h = GameState.state.heroes.find(x => x.id === heroId);
    return {
        milk: InventoryManager.getItemCount('fdc_milk'),
        elixirFights: { ...(h.elixirFights || {}) },
        drinkCycles: h.drinkCycles || null,
        meleeXp: h.skills.melee.xp,
        kills: GameState.state.collection?.cyclesByTokenType?.fdc_foe || 0,
        draws: stream.draws,
        seen: { ...seen }
    };
};

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    Math.random = seeded;
    HeroMotion.setRandomForTests(seeded);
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

describe('⭐ a drink for fights during time away', () => {
    it('ends exactly where the same 1000 ms steps through the plain loop end', async () => {
        let heroId = buildBoard();
        let watch = listen();
        for (let i = 0; i < AWAY_MS / 1000; i++) GameLoop.runHandlers(1000);
        const plain = end(heroId, watch.stop());

        heroId = buildBoard();
        watch = listen();
        const result = await CatchUp.run({ savedAt: NOW - AWAY_MS, now: NOW, save: false, yieldFn: () => Promise.resolve() });
        const caughtUp = end(heroId, watch.stop());

        expect(caughtUp).toEqual(plain);

        // And it really happened: more than one dose's fights, one Milk a dose and no more, never
        // a work dose; the away summary counts the Milk drunk as the fights started.
        expect(plain.seen.engaged).toBeGreaterThan(ELIXIR_FIGHTS);
        const doses = Math.ceil(plain.seen.engaged / ELIXIR_FIGHTS);
        expect(plain.seen.drunk).toBe(Math.min(3, doses));
        expect(plain.milk).toBe(3 - plain.seen.drunk);
        expect(plain.drinkCycles).toBeNull();
        expect(result.summary.combat.elixirs).toEqual({ fdc_milk: plain.seen.drunk });
        expect(plain.kills).toBeGreaterThan(ELIXIR_FIGHTS);
    }, 60_000);
});
