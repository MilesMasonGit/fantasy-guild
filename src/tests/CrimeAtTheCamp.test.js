// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import * as Hideouts from '../systems/board/Hideouts.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as Hand from '../systems/board/Hand.js';
import * as MatCap from '../systems/board/MatCap.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import * as Summons from '../systems/board/Summons.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { HIDEOUT_KIND } from '../config/registries/crime.js';
import { resetMatTuning } from '../config/matTuning.js';
import { taskJobsOf } from '../ui/components/board/taskRing.js';
import { workBarOf } from '../ui/components/board/matMarks.js';
import { CalloutLayer } from '../ui/components/board/CalloutLayer.jsx';
import * as fixtures from '../../bench/fixtures.mjs';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * Crime works at the camp (owner 2026-11-28): the thief walks to the camp their Hideout robs and
 * steals there; the Hideout only sets which camps are in reach and holds the pick (its cycle, card
 * and rules stay its own). A catch puts the guard on top of the camp, on its very point, and the
 * thief, already standing beside the camp, fights it where they stand: win and they steal on, lose
 * and they are Defeated as in any fight. A Summoned thief never fights: it waits by its Hideout, as
 * every thief of a guarded camp does. Walking is on in every case that measures where heroes stand.
 */

const LOOT = 'fixture_cac_loot';
const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});

const SAFE = 'fixture_cac_safe_hideout';
const LOUD = 'fixture_cac_loud_hideout';
const GOBLIN = 'fixture_cac_goblin';
const CAMP = 'fixture_cac_camp';
const BRUTE = 'fixture_cac_brute';
const BRUTE_CAMP = 'fixture_cac_brute_camp';
const CIRCLE = 'fixture_cac_circle';
const SUMMONED_THIEF = 'fixture_cac_summoned_thief';

const THEFT_MS = 2000;

const works = (id) => ({ id: `stm_${id}_works`, keyword: KEYWORD.STATION, payload: { skill: 'crime', stationKind: HIDEOUT_KIND } });
const hideout = (id, name, curve) => ({
    id, name, tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire',
    requiresHero: true,
    config: { skill: 'crime', skillRequired: 1, cycleTimeMs: THEFT_MS, xp: 3, inputs: [], outputs: [] },
    statements: [works(id)], hideout: curve
});
const enemy = (id, name, level) => ({
    id, name, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 'e_goblin', requiresHero: true,
    enemy: { level, style: 'melee' },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 1, inputs: [], outputs: [] },
    steal: { xp: 5, outputs: [{ itemId: LOOT, chance: 100, minQty: 1, maxQty: 1 }] }
});
const camp = (id, name, enemyId) => ({
    id, name, tokenType: 'spawner', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire', requiresHero: false,
    config: null, spawner: { spawns: [{ typeId: enemyId, weight: 1 }], allowance: 2, intervalMs: 1000, upkeep: [] }
});

function registerFixtures() {
    registerItems({ [LOOT]: item(LOOT, 'Fixture Loot') });
    registerTokenTypes({
        [SAFE]: hideout(SAFE, 'Fixture Safe Hideout', { evenChance: 0, perLevel: 0, minChance: 0, maxChance: 0 }),
        [LOUD]: hideout(LOUD, 'Fixture Loud Hideout', { evenChance: 100, perLevel: 0, minChance: 100, maxChance: 100 }),
        [GOBLIN]: enemy(GOBLIN, 'Fixture Goblin', 3),
        [CAMP]: camp(CAMP, 'Fixture Goblin Camp', GOBLIN),
        // Far too strong for the thief: every fight with its guard is lost.
        [BRUTE]: enemy(BRUTE, 'Fixture Brute', 60),
        [BRUTE_CAMP]: camp(BRUTE_CAMP, 'Fixture Brute Camp', BRUTE),
        [CIRCLE]: {
            id: CIRCLE, name: 'Fixture Circle', tokenType: 'station', rarity: 'rare', theme: 'fixture', uses: null, sprite: 's_occult',
            summonCircle: { charges: 10, perLevel: 0 },
            config: { skill: 'summoning', skillRequired: 1, cycleTimeMs: 2000, xp: 0, inputs: [], outputs: [] },
            statements: [{ id: 'stm_cac_circle_station', keyword: KEYWORD.STATION, payload: { skill: 'summoning' } }]
        },
        [SUMMONED_THIEF]: {
            id: SUMMONED_THIEF, name: 'Fixture Summoned Thief', rarity: 'common', theme: 'fixture', sprite: 's_occult',
            summon: { of: GOBLIN, skills: { crime: 30 } }
        }
    });
}

/** The Hideout right of the camp, so its thief walks across to the camp's near side. */
const HIDEOUT_AT = { x: 1180, y: 500 };
const CAMP_AT = { x: 960, y: 500 };
/** A second Hideout below and left of the first, the camp in its reach too. */
const SECOND_AT = { x: 1100, y: 628 };
const FAR_AT = { x: 300, y: 300 };
const CIRCLE_AT = { x: 1600, y: 900 };

const step = (ms, by = 100) => { for (let t = 0; t < ms; t += by) GameLoop.runHandlers(by); };
/** Step until `done()` holds (or `ms` has passed); whether it held. */
const until = (done, ms = 60_000, by = 100) => {
    for (let t = 0; t < ms && !done(); t += by) GameLoop.runHandlers(by);
    return done();
};
const lootOf = (itemId) => SpriteLayer.countOnBoard(itemId) + InventoryManager.getItemCount(itemId);
const allFrom = (itemId, from) => {
    const list = SpriteLayer.getSprites().filter(sp => sp.refId === itemId);
    return list.length > 0 && list.every(sp => sp.fromX === from.x && sp.fromY === from.y);
};
const guardsOf = (c) => BoardState.tokens().filter(t => t.guardOf === c.id);
const pointOf = (heroId) => HeroMotion.heroPointOf(heroId);
/** Where a hero stands working beside `token` on `side`. */
const besideOf = (token, side) => HeroMotion.standingSpot(token.typeId, token, side);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
/** Whether `heroId` is working Hideout `hide` and stands beside `site` (within a hero's stand). */
const stealsBy = (heroId, hide, site) => BoardState.workerOf(hide.id) === heroId
    && Math.abs(dist(pointOf(heroId), site) - (64 + HeroMotion.STAND_GAP)) < 1e-6;

function freshBoard() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    BoardCombat.clearAll();
}

function walking() {
    BoardState.setInstantArrival(false);
    HeroMotion.setRandomForTests(() => 0.5);
}

function fillCamp(c) {
    for (let i = 0; i < 5; i++) SpawnerSystem.attemptSpawn(c, getTokenType(c.typeId), Math.random);
}

function thief({ crime = 30, melee = 50, index = 0 } = {}) {
    const hero = fixtures.makeHeroes(index + 1, { crime, melee })[index];
    HeroManager.updateHeroFromSkills(hero);
    hero.hp.current = hero.hp.max;
    return hero.id;
}

function summonedThief() {
    const circle = fixtures.placeAt(CIRCLE, CIRCLE_AT.x, CIRCLE_AT.y);
    const record = Summons.chargeFromCircle(circle, SUMMONED_THIEF, null);
    expect(record).toBeTruthy();
    record.summon.charges = 1000;
    return record.id;
}

/** A Hideout with a filled camp in its reach, chosen, and a thief ordered onto the Hideout. */
function build({ typeId = SAFE, campType = CAMP, melee = 50, summoned = false, hideAt = HIDEOUT_AT } = {}) {
    freshBoard();
    const hide = fixtures.placeAt(typeId, hideAt.x, hideAt.y);
    const goblins = fixtures.placeAt(campType, CAMP_AT.x, CAMP_AT.y);
    fillCamp(goblins);
    TileModifiers.rebuildAll();
    expect(Hideouts.setTarget(hide, goblins.id)).toBe(true);
    const heroId = summoned ? summonedThief() : thief({ melee });
    expect(fixtures.orderAt(heroId, hideAt).success).toBe(true);
    return { hide, goblins, heroId };
}

function reload() {
    const data = JSON.parse(GameState.serializeJson());
    loadSavedState(migrateState(data.state, data.version));
    EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
}

function listen(event = BOARD_EVENTS.THEFT) {
    const heard = [];
    const off = EventBus.subscribe(event, (p) => heard.push(p));
    return { heard, off };
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
    registerFixtures();
});

beforeEach(() => freshBoard());

afterEach(() => {
    cleanup();
    BoardState.setInstantArrival(true);
    HeroMotion.setRandomForTests();
    SaveManager.currentSlot = null;
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    GameLoop.stop();
});

afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('the thief walks to the camp and steals there', () => {
    it('ordered onto the Hideout, they walk to the camp robbed and stand beside it; the cycle runs only once they are there', () => {
        walking();
        const { hide, goblins, heroId } = build();
        // They hold the Hideout, and its work is done at the camp.
        expect(BoardState.claimOfHero(heroId)).toMatchObject({ instanceId: hide.id, siteId: goblins.id });
        step(300);
        expect(HeroMotion.isWalking(heroId)).toBe(true);
        expect(BoardState.workerOf(hide.id)).toBeNull();
        expect(hide.cycleElapsedMs || 0).toBe(0);
        expect(until(() => BoardState.workerOf(hide.id) === heroId, 10_000)).toBe(true);
        // On the camp's side nearest where they came from (the Hideout is to its right).
        expect(pointOf(heroId)).toEqual(besideOf(goblins, 1));
        expect(BoardState.workTokenOf(heroId)).toBe(hide.id);
        expect(BoardState.workSiteOf(heroId)).toBe(goblins.id);
        step(500);
        expect(hide.cycleElapsedMs).toBeGreaterThan(0);
    });

    it('only a job done at a camp names it: any other claim and body are field for field as before', () => {
        walking();
        const { hide, goblins, heroId } = build();
        const [goblin] = BoardState.tokens().filter(t => t.tether === goblins.id);
        const fighter = thief({ index: 1 });
        expect(fixtures.orderAt(fighter, { x: goblin.x, y: goblin.y }).success).toBe(true);
        expect(until(() => BoardState.workerOf(goblin.id) === fighter && stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        expect(Object.keys(BoardState.claimOfHero(fighter)).sort()).toEqual(['instanceId', 'typeId', 'x', 'y']);
        expect('siteId' in BoardState.heroBodyOf(fighter)).toBe(false);
        expect(BoardState.workSiteOf(fighter)).toBe(goblin.id);
        // The thief's camp gone from reach: the claim and the body name no site again.
        BoardState.setTokenPoint(goblins.id, FAR_AT.x, FAR_AT.y);
        expect(until(() => stealsBy(heroId, hide, hide), 10_000)).toBe(true);
        expect('siteId' in BoardState.claimOfHero(heroId)).toBe(false);
        expect('siteId' in BoardState.heroBodyOf(heroId)).toBe(false);
    });

    it('the theft is the Hideout\'s cycle, and its goods drop round the camp, where the thief stands', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => BoardState.workerOf(hide.id) === heroId, 10_000)).toBe(true);
        const ears = listen();
        expect(until(() => ears.heard.length > 0, THEFT_MS + 200)).toBe(true);
        ears.off();
        expect(ears.heard[0]).toMatchObject({ instanceId: hide.id, campId: goblins.id, heroId, caught: false });
        expect(lootOf(LOOT)).toBe(1);
        expect(allFrom(LOOT, goblins)).toBe(true);
        expect(stealsBy(heroId, hide, goblins)).toBe(true);
    });

    it('a thief with no camp chosen waits by the Hideout, which asks for one; a pick sends them to the camp', () => {
        walking();
        freshBoard();
        const hide = fixtures.placeAt(SAFE, HIDEOUT_AT.x, HIDEOUT_AT.y);
        const goblins = fixtures.placeAt(CAMP, CAMP_AT.x, CAMP_AT.y);
        // Two camps in reach: one alone would be picked for the player.
        fixtures.placeAt(CAMP, HIDEOUT_AT.x, HIDEOUT_AT.y + 160);
        const heroId = thief();
        expect(fixtures.orderAt(heroId, HIDEOUT_AT).success).toBe(true);
        step(3000);
        expect(BoardState.claimOfHero(heroId)).toBeNull();
        expect(dist(pointOf(heroId), hide)).toBeLessThan(dist(pointOf(heroId), goblins));
        expect(Flags.hasFixableSkip(hide)).toBe(true);
        expect(Hideouts.setTarget(hide, goblins.id)).toBe(true);
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
    });
});

describe('the Hideout still sets which camps are in reach and holds the pick', () => {
    it('a camp moved out of reach sends its thief back to wait by the Hideout; back in reach, they go and steal again', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        BoardState.setTokenPoint(goblins.id, FAR_AT.x, FAR_AT.y);
        expect(until(() => stealsBy(heroId, hide, hide), 10_000)).toBe(true);
        step(200);
        expect(hide.alert).toBe(ALERT.CHOOSE_CAMP);
        // The pick is kept for when the camp is back.
        expect(hide.stealFrom).toBe(goblins.id);
        const before = lootOf(LOOT);
        step(THEFT_MS * 2);
        expect(lootOf(LOOT)).toBe(before);
        BoardState.setTokenPoint(goblins.id, CAMP_AT.x, CAMP_AT.y);
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        expect(until(() => lootOf(LOOT) > before, THEFT_MS + 200)).toBe(true);
    });

    it('a new pick on the card sends the thief to the new camp', () => {
        walking();
        const { hide, goblins, heroId } = build();
        const other = fixtures.placeAt(CAMP, HIDEOUT_AT.x, HIDEOUT_AT.y - 200);
        fillCamp(other);
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        expect(Hideouts.setTarget(hide, other.id)).toBe(true);
        step(100);
        expect(BoardState.workerOf(hide.id)).toBeNull();
        expect(until(() => stealsBy(heroId, hide, other), 10_000)).toBe(true);
        const ears = listen();
        expect(until(() => ears.heard.length > 0, THEFT_MS + 200)).toBe(true);
        ears.off();
        expect(ears.heard[0].campId).toBe(other.id);
        expect(allFrom(LOOT, other)).toBe(true);
    });
});

describe('a catch: the guard on top of the camp, fought on the spot', () => {
    it('the guard stands on the camp\'s very point, past both caps, and the thief fights it where they stand', () => {
        walking();
        const { hide, goblins, heroId } = build({ typeId: LOUD });
        const onCap = MatCap.tokenCount();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        const at = pointOf(heroId);
        let walked = false;
        const fighting = () => {
            if (HeroMotion.isWalking(heroId)) walked = true;
            return !!BoardCombat.fightOfHero(heroId);
        };
        expect(until(fighting, THEFT_MS + 1000)).toBe(true);
        const [guard] = guardsOf(goblins);
        expect({ x: guard.x, y: guard.y }).toEqual({ x: goblins.x, y: goblins.y });
        expect(guard.tether).toBeNull();
        expect(MatCap.tokenCount()).toBe(onCap);
        expect(BoardCombat.fightOfHero(heroId).instanceId).toBe(guard.id);
        expect(BoardState.flagOf(heroId)).toMatchObject({ pinnedTo: guard.id, returnTo: hide.id });
        // Not a step: they stood beside the camp, so they stand beside its guard.
        expect(walked).toBe(false);
        expect(pointOf(heroId)).toEqual(at);
    });

    it('a win: they steal on at once from where they stand', () => {
        walking();
        const { hide, goblins, heroId } = build({ typeId: LOUD });
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        const at = pointOf(heroId);
        expect(until(() => guardsOf(goblins).length > 0, THEFT_MS + 200)).toBe(true);
        const [guard] = guardsOf(goblins);
        let walked = false;
        expect(until(() => {
            if (HeroMotion.isWalking(heroId)) walked = true;
            return !BoardState.getTokenById(guard.id) && BoardState.workerOf(hide.id) === heroId;
        })).toBe(true);
        expect(walked).toBe(false);
        expect(pointOf(heroId)).toEqual(at);
        expect(BoardState.flagOf(heroId)).toMatchObject({ pinnedTo: hide.id });
        expect(BoardState.flagOf(heroId).returnTo).toBeUndefined();
        // Caught again at these odds: the next guard on top of the camp again.
        expect(until(() => guardsOf(goblins).some(g => g.id !== guard.id), THEFT_MS + 200)).toBe(true);
        const [next] = guardsOf(goblins);
        expect({ x: next.x, y: next.y }).toEqual({ x: goblins.x, y: goblins.y });
    });

    it('a loss: the thief is Defeated as in any fight, goes home, and the guard stands on the camp', () => {
        walking();
        const { hide, goblins, heroId } = build({ typeId: LOUD, campType: BRUTE_CAMP, melee: 1 });
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        const defeats = listen(BOARD_EVENTS.HERO_DEFEATED);
        expect(until(() => defeats.heard.length > 0)).toBe(true);
        defeats.off();
        expect(defeats.heard[0].heroId).toBe(heroId);
        expect(defeats.heard[0].fled).toBeFalsy();
        expect(BoardState.flagOf(heroId)).toBeNull();
        const [guard] = guardsOf(goblins);
        expect({ x: guard.x, y: guard.y }).toEqual({ x: goblins.x, y: goblins.y });
        step(1000);
        expect(BoardState.flagOf(heroId)).toBeNull();
    });

    it('a Summoned thief never fights: it walks back to wait by the Hideout, and steals again once the guard is beaten', () => {
        walking();
        const { hide, goblins, heroId } = build({ typeId: LOUD, summoned: true });
        expect(until(() => stealsBy(heroId, hide, goblins), 20_000)).toBe(true);
        expect(until(() => guardsOf(goblins).length > 0, THEFT_MS + 200)).toBe(true);
        expect(until(() => stealsBy(heroId, hide, hide), 10_000)).toBe(true);
        step(200);
        expect(hide.alert).toBe(ALERT.GUARDED);
        expect(BoardCombat.fightOfHero(heroId)).toBeNull();
        expect(BoardState.flagOf(heroId)).toMatchObject({ pinnedTo: hide.id });
        const [guard] = guardsOf(goblins);
        // Another hero sent to the camp beats its guard.
        const fighter = thief({ melee: 99, index: 1 });
        expect(fixtures.orderAt(fighter, { x: goblins.x, y: goblins.y }).success).toBe(true);
        expect(until(() => !BoardState.getTokenById(guard.id))).toBe(true);
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
    });

    it('two thieves from two Hideouts stand either side of one camp; a catch sends the other back to wait by its own', () => {
        walking();
        const { hide, goblins, heroId } = build({ typeId: LOUD });
        // A second Hideout on the same side of the camp: its thief takes the camp's other side.
        const quiet = fixtures.placeAt(SAFE, SECOND_AT.x, SECOND_AT.y);
        TileModifiers.rebuildAll();
        expect(Hideouts.setTarget(quiet, goblins.id)).toBe(true);
        const second = thief({ index: 1 });
        expect(fixtures.orderAt(second, { x: quiet.x, y: quiet.y }).success).toBe(true);
        expect(until(() => stealsBy(heroId, hide, goblins) && stealsBy(second, quiet, goblins), 10_000)).toBe(true);
        expect([pointOf(heroId).x - goblins.x, pointOf(second).x - goblins.x].map(Math.sign).sort()).toEqual([-1, 1]);
        const at = pointOf(heroId);
        // The loud one is caught: the quiet one's camp is guarded, so it goes back to its Hideout,
        // already on its way as the caught one's fight starts, so that fight stays on the camp.
        expect(until(() => guardsOf(goblins).length > 0, THEFT_MS + 200)).toBe(true);
        const [guard] = guardsOf(goblins);
        expect(until(() => !!BoardCombat.fightOfHero(heroId), 1000)).toBe(true);
        expect({ x: guard.x, y: guard.y }).toEqual({ x: goblins.x, y: goblins.y });
        expect(pointOf(heroId)).toEqual(at);
        expect(until(() => stealsBy(second, quiet, quiet), 10_000)).toBe(true);
        expect(until(() => BoardState.workerOf(quiet.id) === second && quiet.alert === ALERT.GUARDED, 1000)).toBe(true);
    });
});

describe('the camp moved, carried or gone mid-theft', () => {
    it('a camp moved within reach: its thief walks after it, the theft carrying on, and it lands where the camp now is', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        step(500);
        const progress = hide.cycleElapsedMs;
        expect(progress).toBeGreaterThan(0);
        BoardState.setTokenPoint(goblins.id, 1000, 640);
        step(100);
        // Still at work, walking after it, as after any moved Token.
        expect(BoardState.workerOf(hide.id)).toBe(heroId);
        expect(hide.cycleElapsedMs).toBeGreaterThan(progress);
        expect(until(() => !HeroMotion.isWalking(heroId), 5000)).toBe(true);
        expect(pointOf(heroId)).toEqual(besideOf(goblins, 1));
        const ears = listen();
        expect(until(() => ears.heard.length > 0, THEFT_MS)).toBe(true);
        ears.off();
        expect(allFrom(LOOT, goblins)).toBe(true);
    });

    it('a camp in the player\'s hand pauses the theft, its thief standing by; put down, it carries on', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        step(500);
        const progress = hide.cycleElapsedMs;
        Hand.setInHand(goblins.id, true);
        step(THEFT_MS * 2);
        expect(hide.cycleElapsedMs).toBe(progress);
        expect(lootOf(LOOT)).toBe(0);
        expect(BoardState.workerOf(hide.id)).toBe(heroId);
        Hand.setInHand(goblins.id, false);
        step(100);
        expect(hide.cycleElapsedMs).toBeGreaterThan(progress);
    });

    it('a camp marked for demolition, then demolished: its thief goes back to the Hideout, which asks for a camp', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        expect(Demolition.mark(goblins).success).toBe(true);
        expect(until(() => stealsBy(heroId, hide, hide), 10_000)).toBe(true);
        step(200);
        expect(hide.alert).toBe(ALERT.CHOOSE_CAMP);
        Demolition.finish(goblins);
        expect(BoardState.getTokenById(goblins.id)).toBeNull();
        step(THEFT_MS * 2);
        expect(lootOf(LOOT)).toBe(0);
        expect(stealsBy(heroId, hide, hide)).toBe(true);
        expect(hide.alert).toBe(ALERT.CHOOSE_CAMP);
    });

    it('a camp gone while its thief fights the guard: the fight goes on, then they wait by the Hideout', () => {
        walking();
        const { hide, goblins, heroId } = build({ typeId: LOUD });
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        expect(until(() => !!BoardCombat.fightOfHero(heroId), THEFT_MS + 1000)).toBe(true);
        const [guard] = guardsOf(goblins);
        Demolition.finish(goblins);
        expect(BoardCombat.fightOfHero(heroId)?.instanceId).toBe(guard.id);
        expect(until(() => !BoardState.getTokenById(guard.id))).toBe(true);
        // Back on the Hideout's order with nothing to rob: no claim, idle by it, its "!" asking.
        expect(until(() => BoardState.flagOf(heroId)?.pinnedTo === hide.id && !HeroMotion.isWalking(heroId), 10_000)).toBe(true);
        expect(BoardState.claimOfHero(heroId)).toBeNull();
        expect(dist(pointOf(heroId), hide)).toBeLessThanOrEqual(64 + HeroMotion.STAND_GAP + 80 + 1);
        expect(Flags.skipsOf(hide.id).map(s => s.reason)).toContain(ALERT.CHOOSE_CAMP);
    });
});

describe('the guard on the camp, to the pointer', () => {
    it('on the camp\'s point the guard, drawn in front, takes the hover and the drop; once beaten, the camp does again', () => {
        const { goblins } = build({ typeId: LOUD, summoned: true });
        expect(until(() => guardsOf(goblins).length > 0, THEFT_MS + 200)).toBe(true);
        const [guard] = guardsOf(goblins);
        expect(Flags.tokenAtPoint({ x: goblins.x + 10, y: goblins.y - 5 })?.id).toBe(guard.id);
        BoardState.removeToken(guard.id);
        expect(Flags.tokenAtPoint({ x: goblins.x + 10, y: goblins.y - 5 })?.id).toBe(goblins.id);
    });
});

describe('a theft through a save and time away', () => {
    it('loaded mid-theft, the thief stands back beside the camp and steals on', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        const at = pointOf(heroId);
        reload();
        const loaded = BoardState.getTokenById(hide.id);
        expect(BoardState.workerOf(loaded.id)).toBe(heroId);
        expect(pointOf(heroId)).toEqual(at);
        const ears = listen();
        expect(until(() => ears.heard.length > 0, THEFT_MS + 200)).toBe(true);
        ears.off();
        expect(HeroMotion.isWalking(heroId)).toBe(false);
    });

    /** What a run took: thefts, catches, guards standing, loot, the thief's XP and where they are. */
    function tally(heroId, heard) {
        const hero = GameState.state.heroes.find(h => h.id === heroId);
        return {
            thefts: heard.length,
            caught: heard.filter(p => p.caught).length,
            guards: BoardState.tokens().filter(t => t.guardOf).length,
            loot: lootOf(LOOT),
            crime: hero.skills.crime.xp,
            melee: hero.skills.melee.xp,
            at: pointOf(heroId)
        };
    }

    async function liveAgainstAway(typeId, awayMs) {
        walking();
        const a = build({ typeId });
        const live = listen();
        step(awayMs, 100);
        live.off();
        const played = tally(a.heroId, live.heard);
        const b = build({ typeId });
        const away = listen();
        const NOW = 1_800_000_000_000;
        await CatchUp.run({ save: false, yieldFn: () => Promise.resolve(), savedAt: NOW - awayMs, now: NOW });
        away.off();
        return { played, caughtUp: tally(b.heroId, away.heard) };
    }

    it('time away robs as live play does: the walk to the camp, then theft after theft', async () => {
        const { played, caughtUp } = await liveAgainstAway(SAFE, 3 * 60_000);
        expect(caughtUp).toEqual(played);
        expect(played.thefts).toBeGreaterThanOrEqual(80);
    });

    it('time away catches, fights on the spot and steals on as live play does', async () => {
        const { played, caughtUp } = await liveAgainstAway(LOUD, 3 * 60_000);
        expect(caughtUp).toEqual(played);
        expect(played.caught).toBeGreaterThanOrEqual(3);
        expect(played.thefts).toBe(played.caught);
    });
});

describe('what the mat draws at the camp', () => {
    /** The hero rows `MatBoard` hands the job areas and bars. */
    const rowOf = (heroId) => {
        const at = pointOf(heroId);
        return { heroId, tokenId: BoardState.workTokenOf(heroId), siteId: BoardState.workSiteOf(heroId), x: at.x, y: at.y };
    };
    const tokenRows = () => BoardState.tokens().map(t => ({ id: t.id, typeId: t.typeId, x: t.x, y: t.y }));

    it('the job\'s area is round the camp and its thief, and its work bar stands under the camp', () => {
        walking();
        const { hide, goblins, heroId } = build();
        expect(until(() => stealsBy(heroId, hide, goblins), 10_000)).toBe(true);
        const [job] = taskJobsOf([rowOf(heroId)], tokenRows(), { artScale: 2 });
        expect(job.id).toBe(goblins.id);
        expect(job.x).toBe((goblins.x + pointOf(heroId).x) / 2);
        expect(workBarOf(hide.id)).toMatchObject({ typeId: CAMP, heroId, side: 1, blocked: false });
        // A camp in the hand draws no area.
        expect(taskJobsOf([rowOf(heroId)], tokenRows(), { artScale: 2, carriedId: goblins.id })).toEqual([]);
    });

    it('two thieves at one camp share one area', () => {
        walking();
        const { hide, goblins, heroId } = build();
        const quiet = fixtures.placeAt(SAFE, SECOND_AT.x, SECOND_AT.y);
        TileModifiers.rebuildAll();
        expect(Hideouts.setTarget(quiet, goblins.id)).toBe(true);
        const second = thief({ index: 1 });
        expect(fixtures.orderAt(second, { x: quiet.x, y: quiet.y }).success).toBe(true);
        expect(until(() => stealsBy(heroId, hide, goblins) && stealsBy(second, quiet, goblins), 10_000)).toBe(true);
        const jobs = taskJobsOf([rowOf(heroId), rowOf(second)], tokenRows(), { artScale: 2 });
        expect(jobs.map(j => j.id)).toEqual([goblins.id]);
    });

    it('a theft is said over the camp, and the catch over its guard', () => {
        vi.useFakeTimers();
        try {
            const { hide, goblins, heroId } = build({ typeId: LOUD });
            const { container } = render(React.createElement(CalloutLayer));
            act(() => {
                EventBus.publish(BOARD_EVENTS.THEFT, {
                    instanceId: hide.id, typeId: LOUD, campId: goblins.id, campTypeId: CAMP, heroId,
                    caught: false, guardId: null, items: [{ itemId: LOOT, quantity: 1 }]
                });
            });
            expect(container.querySelector(`[data-callout-group="t:${goblins.id}"]`)?.textContent).toMatch(/Fixture Loot/);
            act(() => { step(THEFT_MS + 100); });
            const [guard] = guardsOf(goblins);
            expect(guard).toBeTruthy();
            expect(container.querySelector(`[data-callout-group="t:${guard.id}"]`)).not.toBeNull();
            expect(container.querySelector(`[data-callout-group="t:${hide.id}"]`)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });
});
