// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as Hideouts from '../systems/board/Hideouts.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as AutoPicks from '../systems/board/AutoPicks.js';
import * as Hand from '../systems/board/Hand.js';
import * as Mastery from '../systems/progression/Mastery.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { HIDEOUT_KIND } from '../config/registries/crime.js';
import { LABORATORY_KIND } from '../config/registries/mastery.js';
import { resetMatTuning } from '../config/matTuning.js';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { tokenDetailOf } from '../ui/components/board/useTokenDetail.js';
import { gearStateOf } from '../ui/components/board/centreAlert.js';
import { TheftSection, CampList } from '../ui/components/board/HideoutCard.jsx';
import { StudySection, NodeList } from '../ui/components/board/LaboratoryCard.jsx';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import * as fixtures from '../../bench/fixtures.mjs';

const h = React.createElement;

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * One target selector with auto-pick: a Hideout's camp and a Laboratory's kind are picked on one
 * shared card part; with one option in reach and nothing ever picked, the engine picks it, and that
 * pick stays like the player's own when more appear, through a save too. The player's pick, and a
 * kept pick whose target has only left reach, are never replaced. An enemy camp's card shows its
 * enemy's mastery dial.
 */

const LOOT = 'fixture_ts_loot';
const HIDEOUT = 'fixture_ts_hideout';
const GOBLIN = 'fixture_ts_goblin';
const CAMP = 'fixture_ts_camp';
const LAB = 'fixture_ts_lab';
const VEIN = 'fixture_ts_vein';
const OTHER_VEIN = 'fixture_ts_other_vein';
const FX = 'fixture_ts_fx';

const HERE = { x: 800, y: 500 };
const NEAR = { x: 960, y: 500 };
const NEAR_TOO = { x: 800, y: 660 };
const FAR = { x: 1700, y: 500 };

const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});
const vein = (id, name) => ({
    id, name, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 't_ore_vein_copper', requiresHero: true,
    uses: null, config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [{ itemId: LOOT, chance: 100, minQty: 1, maxQty: 1 }] }
});

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
    registerItems({ [LOOT]: item(LOOT, 'Fixture Loot') });
    registerEffects({
        [FX]: { id: FX, name: 'Fixture Keen', statements: [{ id: 'stm_ts_fx', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.YIELD, bucket: 'percentage', value: 0.25 } }] }
    });
    registerTokenTypes({
        [HIDEOUT]: {
            id: HIDEOUT, name: 'Fixture Hideout', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire',
            requiresHero: true,
            config: { skill: 'crime', skillRequired: 1, cycleTimeMs: 1000, xp: 3, inputs: [], outputs: [] },
            statements: [{ id: 'stm_ts_hideout', keyword: KEYWORD.STATION, payload: { skill: 'crime', stationKind: HIDEOUT_KIND } }],
            hideout: { evenChance: 0, perLevel: 0, minChance: 0, maxChance: 0 }
        },
        [GOBLIN]: {
            id: GOBLIN, name: 'Fixture Goblin', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 'e_goblin', requiresHero: true,
            enemy: { level: 3, style: 'melee' },
            config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 1, inputs: [], outputs: [] },
            steal: { xp: 5, outputs: [{ itemId: LOOT, chance: 100, minQty: 1, maxQty: 1 }] }
        },
        [CAMP]: {
            id: CAMP, name: 'Fixture Goblin Camp', tokenType: 'spawner', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire', requiresHero: false,
            config: null, spawner: { spawns: [{ typeId: GOBLIN, weight: 1 }], allowance: 2, intervalMs: 1000, upkeep: [] }
        },
        [LAB]: {
            id: LAB, name: 'Fixture Lab', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire', requiresHero: true,
            config: { skill: 'science', skillRequired: 1, cycleTimeMs: 1000, xp: 3, inputs: [], outputs: [] },
            laboratory: { maxLevel: 20 },
            statements: [{ id: 'stm_ts_lab', keyword: KEYWORD.STATION, payload: { skill: 'science', stationKind: LABORATORY_KIND } }]
        },
        [VEIN]: vein(VEIN, 'Fixture Vein'),
        [OTHER_VEIN]: vein(OTHER_VEIN, 'Fixture Other Vein')
    });
    registerMasteryLadder({ curve: { firstLevelXp: 1, stepPct: 0 }, ladder: [{ level: 3, effectId: FX, scale: 1 }] });
});

afterAll(() => {
    resetMasteryLadder();
    vi.restoreAllMocks();
    resetMatTuning();
});

beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    BoardCombat.clearAll();
    Mastery.apply();
});

afterEach(() => {
    cleanup();
    GameLoop.stop();
});

const step = (ms, by = 100) => { for (let t = 0; t < ms; t += by) GameLoop.runHandlers(by); };
const at = (typeId, p) => fixtures.placeAt(typeId, p.x, p.y);
const fill = (camp) => { for (let i = 0; i < 3; i++) SpawnerSystem.attemptSpawn(camp, getTokenType(camp.typeId), Math.random); };

function hero(skills) {
    const [h] = fixtures.makeHeroes(1, skills);
    HeroManager.updateHeroFromSkills(h);
    h.hp.current = h.hp.max;
    return h.id;
}

function reload() {
    const data = JSON.parse(GameState.serializeJson());
    loadSavedState(migrateState(data.state, data.version));
    EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
}

describe('a Hideout picks its only camp by itself', () => {
    it('one camp in reach is picked without a click, and a thief sent there steals', () => {
        const hide = at(HIDEOUT, HERE);
        const camp = at(CAMP, NEAR);
        fill(camp);
        expect(hide.stealFrom).toBeUndefined();
        step(100);
        expect(hide.stealFrom).toBe(camp.id);
        expect(Hideouts.targetOf(hide)?.id).toBe(camp.id);
        const thief = hero({ crime: 30, melee: 50 });
        const xp0 = GameState.state.heroes[0].skills.crime.xp;
        const thefts = [];
        const off = EventBus.subscribe(BOARD_EVENTS.THEFT, (p) => thefts.push(p));
        expect(fixtures.orderAt(thief, HERE).success).toBe(true);
        step(3000);
        off();
        expect(BoardState.workerOf(hide.id)).toBe(thief);
        expect(thefts.length).toBeGreaterThan(0);
        expect(GameState.state.heroes[0].skills.crime.xp).toBeGreaterThan(xp0);
    });

    it('a camp that comes into reach later is picked then; a second one after it changes nothing', () => {
        const hide = at(HIDEOUT, HERE);
        step(300);
        expect(hide.stealFrom).toBeUndefined();
        const first = at(CAMP, NEAR);
        step(100);
        expect(hide.stealFrom).toBe(first.id);
        const second = at(CAMP, NEAR_TOO);
        step(500);
        expect(Hideouts.campsInReach(hide)).toHaveLength(2);
        expect(hide.stealFrom).toBe(first.id);
        expect(second.id).not.toBe(first.id);
    });

    it('with two camps in reach nothing is picked: the player chooses', () => {
        const hide = at(HIDEOUT, HERE);
        at(CAMP, NEAR);
        at(CAMP, NEAR_TOO);
        step(500);
        expect(hide.stealFrom).toBeUndefined();
        expect(Hideouts.theftOf(hide).reason).toBe('choose_camp');
    });

    it('the player\'s own pick is never replaced, even while only another camp is in reach', () => {
        const hide = at(HIDEOUT, HERE);
        const a = at(CAMP, NEAR);
        const b = at(CAMP, NEAR_TOO);
        expect(Hideouts.setTarget(hide, b.id)).toBe(true);
        BoardState.setTokenPoint(b.id, FAR.x, FAR.y);
        step(500);
        expect(Hideouts.campsInReach(hide).map(c => c.id)).toEqual([a.id]);
        expect(hide.stealFrom).toBe(b.id);
        BoardState.setTokenPoint(b.id, NEAR_TOO.x, NEAR_TOO.y);
        expect(Hideouts.targetOf(hide)?.id).toBe(b.id);
    });

    it('an auto-pick whose camp was dragged away is kept, not swapped for the camp now in reach', () => {
        const hide = at(HIDEOUT, HERE);
        const first = at(CAMP, NEAR);
        step(100);
        expect(hide.stealFrom).toBe(first.id);
        BoardState.setTokenPoint(first.id, FAR.x, FAR.y);
        const other = at(CAMP, NEAR_TOO);
        step(500);
        expect(Hideouts.campsInReach(hide).map(c => c.id)).toEqual([other.id]);
        expect(hide.stealFrom).toBe(first.id);
        BoardState.setTokenPoint(first.id, NEAR.x, NEAR.y);
        expect(Hideouts.targetOf(hide)?.id).toBe(first.id);
    });

    it('nothing is picked while the Hideout or its camp is in the player\'s hand', () => {
        const hide = at(HIDEOUT, HERE);
        const camp = at(CAMP, NEAR);
        Hand.setInHand(hide.id, true);
        expect(AutoPicks.tick()).toBe(0);
        Hand.setInHand(hide.id, false);
        Hand.setInHand(camp.id, true);
        expect(AutoPicks.tick()).toBe(0);
        Hand.setInHand(camp.id, false);
        expect(AutoPicks.tick()).toBe(1);
        expect(hide.stealFrom).toBe(camp.id);
    });

    it('a load keeps an auto-pick and a player\'s pick, with more camps in reach than one', () => {
        const auto = at(HIDEOUT, HERE);
        const first = at(CAMP, NEAR);
        step(100);
        at(CAMP, NEAR_TOO);
        const chosen = at(HIDEOUT, { x: 960, y: 660 });
        expect(Hideouts.campsInReach(chosen).length).toBeGreaterThan(1);
        const pick = Hideouts.campsInReach(chosen)[1];
        expect(Hideouts.setTarget(chosen, pick.id)).toBe(true);
        reload();
        step(300);
        expect(BoardState.getTokenById(auto.id).stealFrom).toBe(first.id);
        expect(BoardState.getTokenById(chosen.id).stealFrom).toBe(pick.id);
    });

    it('after an auto-pick the strip keeps no gear: nothing waits on the player', () => {
        const hide = at(HIDEOUT, HERE);
        at(CAMP, NEAR);
        expect(gearStateOf(tokenDetailOf(hide.id, getTokenType(HIDEOUT)))).toEqual({ show: true, pulsing: true });
        step(100);
        expect(gearStateOf(tokenDetailOf(hide.id, getTokenType(HIDEOUT)))).toEqual({ show: true, pulsing: false });
    });
});

describe('a Laboratory picks its only kind by itself', () => {
    it('one kind in reach is picked without a click, and a scientist studies it', () => {
        const lab = at(LAB, HERE);
        at(VEIN, NEAR);
        at(VEIN, NEAR_TOO);
        step(100);
        expect(lab.studyKind).toBe(VEIN);
        const scientist = hero({ science: 30 });
        expect(fixtures.orderAt(scientist, HERE).success).toBe(true);
        step(3000);
        expect(BoardState.workerOf(lab.id)).toBe(scientist);
        expect(Mastery.xpOf(VEIN)).toBeGreaterThan(0);
    });

    it('a second kind coming into reach changes nothing', () => {
        const lab = at(LAB, HERE);
        at(VEIN, NEAR);
        step(100);
        expect(lab.studyKind).toBe(VEIN);
        at(OTHER_VEIN, NEAR_TOO);
        step(500);
        expect(Laboratories.kindsInReach(lab)).toHaveLength(2);
        expect(lab.studyKind).toBe(VEIN);
    });

    it('with two kinds in reach nothing is picked; a kind it may not study does not count', () => {
        const lab = at(LAB, HERE);
        at(VEIN, NEAR);
        at(OTHER_VEIN, NEAR_TOO);
        step(500);
        expect(lab.studyKind).toBeUndefined();
        BoardState.removeToken(BoardState.tokens().find(t => t.typeId === OTHER_VEIN).id);
        GameState.state.progress.mastery[VEIN] = 1e9;
        expect(Laboratories.kindRefusalOf(lab, VEIN)).toBe('mastered');
        step(300);
        expect(lab.studyKind).toBeUndefined();
    });

    it('the player\'s own kind is never replaced, even while only another kind is in reach', () => {
        const lab = at(LAB, HERE);
        at(VEIN, NEAR);
        const other = at(OTHER_VEIN, NEAR_TOO);
        expect(Laboratories.setStudyKind(lab, OTHER_VEIN)).toBe(true);
        BoardState.setTokenPoint(other.id, FAR.x, FAR.y);
        step(500);
        expect(Laboratories.kindsInReach(lab)).toEqual([VEIN]);
        expect(lab.studyKind).toBe(OTHER_VEIN);
    });

    it('a load keeps the kind it picked, with a second kind in reach', () => {
        const lab = at(LAB, HERE);
        at(VEIN, NEAR);
        step(100);
        at(OTHER_VEIN, NEAR_TOO);
        reload();
        step(300);
        expect(BoardState.getTokenById(lab.id).studyKind).toBe(VEIN);
    });

    it('after an auto-pick the strip keeps no gear', () => {
        const lab = at(LAB, HERE);
        at(VEIN, NEAR);
        expect(gearStateOf(tokenDetailOf(lab.id, getTokenType(LAB))).pulsing).toBe(true);
        step(100);
        expect(gearStateOf(tokenDetailOf(lab.id, getTokenType(LAB))).pulsing).toBe(false);
    });
});

describe('one selector for both', () => {
    /** The parts a selector face and list are drawn with, by their shared marks. */
    const partsOf = (root) => ({
        choice: !!root.querySelector('[data-target-choice]'),
        chosenArt: root.querySelectorAll('[data-target-chosen] img, [data-target-chosen] canvas, [data-target-chosen] span').length > 0,
        change: root.querySelector('[data-target-choice] button')?.className,
        list: !!root.querySelector('[data-target-list]'),
        rows: root.querySelectorAll('[data-target-option]').length,
        selected: [...root.querySelectorAll('[data-target-option]')].filter(r => r.style.outline.includes('2px solid')).length,
        rowClass: root.querySelector('[data-target-option]')?.className
    });

    it('the Hideout\'s camp and the Laboratory\'s kind are drawn with the same parts', () => {
        const hide = at(HIDEOUT, HERE);
        const a = at(CAMP, NEAR);
        at(CAMP, NEAR_TOO);
        Hideouts.setTarget(hide, a.id);
        const lab = at(LAB, { x: 2400, y: 500 });
        at(VEIN, { x: 2560, y: 500 });
        at(OTHER_VEIN, { x: 2400, y: 660 });
        Laboratories.setStudyKind(lab, VEIN);
        const theft = tokenCardModel(HIDEOUT, hide.id).blocks.find(b => b.id === CARD_BLOCK.THEFT);
        const study = tokenCardModel(LAB, lab.id).blocks.find(b => b.id === CARD_BLOCK.STUDY);
        const camps = render(h('div', null, h(TheftSection, { block: theft, onChangeCamp: () => {} }), h(CampList, { block: theft, onChoose: () => {}, onBack: () => {} }))).container;
        const kinds = render(h('div', null, h(StudySection, { block: study, onChangeNode: () => {} }), h(NodeList, { block: study, onChoose: () => {}, onBack: () => {} }))).container;
        const c = partsOf(camps);
        const k = partsOf(kinds);
        expect(c).toEqual({ ...k });
        expect(c).toMatchObject({ choice: true, chosenArt: true, list: true, rows: 2, selected: 1 });
        expect(camps.querySelector('[data-card-change-camp]').textContent).toBe('Change Target');
        expect(kinds.querySelector('[data-card-change-node]').textContent).toBe('Change Target');
        expect(camps.querySelector(`[data-camp-selected="true"]`).getAttribute('data-camp-option')).toBe(a.id);
        expect(kinds.querySelector(`[data-node-selected="true"]`).getAttribute('data-node-option')).toBe(VEIN);
    });

    it('an auto-picked Hideout\'s card opens on its face, naming the camp', () => {
        const hide = at(HIDEOUT, HERE);
        at(CAMP, NEAR);
        step(100);
        const card = render(h(TokenCard, { typeId: HIDEOUT, instanceId: hide.id })).container;
        expect(card.querySelector('[data-token-card]').getAttribute('data-card-view')).toBe('card');
        expect(card.querySelector('[data-card-theft-camp]').getAttribute('data-card-theft-camp')).toBe(CAMP);
    });
});

describe('the dial on an enemy camp\'s card', () => {
    it('a camp\'s card shows its enemy\'s mastery, on the mat and in a catalogue', () => {
        const camp = at(CAMP, NEAR);
        GameState.state.progress.mastery[GOBLIN] = 2;
        const block = tokenCardModel(CAMP, camp.id).blocks.find(b => b.id === CARD_BLOCK.MASTERY);
        expect(block).toMatchObject({ kind: GOBLIN, name: 'Fixture Goblin' });
        expect(tokenCardModel(CAMP).blocks.find(b => b.id === CARD_BLOCK.MASTERY)?.kind).toBe(GOBLIN);
        const card = render(h(TokenCard, { typeId: CAMP, instanceId: camp.id })).container;
        expect(card.querySelector(`[data-mastery-kind="${GOBLIN}"] [data-mastery-dial]`)).toBeTruthy();
    });

    it('no dial while the ladder has no step, and none on a Token that is no enemy camp', () => {
        const camp = at(CAMP, NEAR);
        const hide = at(HIDEOUT, HERE);
        expect(tokenCardModel(HIDEOUT, hide.id).blocks.some(b => b.id === CARD_BLOCK.MASTERY)).toBe(false);
        registerMasteryLadder({ curve: { firstLevelXp: 1, stepPct: 0 }, ladder: [] });
        try {
            expect(tokenCardModel(CAMP, camp.id).blocks.some(b => b.id === CARD_BLOCK.MASTERY)).toBe(false);
        } finally {
            registerMasteryLadder({ curve: { firstLevelXp: 1, stepPct: 0 }, ladder: [{ level: 3, effectId: FX, scale: 1 }] });
        }
    });
});
