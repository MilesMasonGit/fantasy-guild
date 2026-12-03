import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as Mastery from '../systems/progression/Mastery.js';
import { effectBreakdown, SOURCE_KIND } from '../systems/board/EffectBreakdown.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { LABORATORY_KIND } from '../config/registries/mastery.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as Banners from '../systems/notifications/banners.js';
import { wireNotifications, unwireNotifications } from '../systems/notifications/routing.js';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { gearStateOf, isGearOnlyAlert } from '../ui/components/board/centreAlert.js';
import { problemOf, problemText, SEVERITY } from '../ui/components/board/problemMark.js';
import { tokenDetailOf } from '../ui/components/board/useTokenDetail.js';
import { entryMasteryOf } from '../ui/components/encyclopedia/encyclopediaMastery.js';
import { KIND } from '../ui/components/encyclopedia/encyclopediaModel.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import * as fixtures from '../../bench/fixtures.mjs';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * What the player sees of Science: the Laboratory's card picks a kind in reach with the gear and a
 * list, says the kind and its mastery; a node's card shows its kind's level and the next
 * step's buff; a step reached is a banner; a mastered buff names its source on the badges; the
 * Encyclopedia says the kind's level and next buff.
 */

const FX = 'fixture_scu_yield';
const FX2 = 'fixture_scu_speed';
const LAB = 'fixture_scu_lab';
const VEIN = 'fixture_scu_vein';
const DEEP = 'fixture_scu_deep';
const STUMP = 'fixture_scu_stump';

/** The shared ladder on a curve of one XP a level: Keen Eye at 3, Quick Hands at 6. */
const LADDER = { curve: { firstLevelXp: 1, stepPct: 0 }, ladder: [{ level: 3, effectId: FX, scale: 1 }, { level: 6, effectId: FX2, scale: 1 }] };
const vein = (id, name, level, extra = {}) => ({
    id, name, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 't_ore_vein_copper', requiresHero: true,
    uses: 5, endChance: 0.000001, respawn: { mode: 'refill', afterMs: 30000 },
    config: { skill: 'mining', skillRequired: level, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [{ itemId: 'item_copper_ore', chance: 100, minQty: 1, maxQty: 1 }] },
    ...extra
});

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
    registerEffects({
        [FX]: { id: FX, name: 'Keen Eye', statements: [{ id: 'stm_scu_yield', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.YIELD, bucket: 'percentage', value: 0.25 } }] },
        [FX2]: { id: FX2, name: 'Quick Hands', statements: [{ id: 'stm_scu_speed', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.1 } }] }
    });
    registerTokenTypes({
        [LAB]: {
            id: LAB, name: 'Fixture Lab', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire', requiresHero: true,
            config: { skill: 'science', skillRequired: 1, cycleTimeMs: 2000, xp: 3, inputs: [], outputs: [] },
            laboratory: { maxLevel: 20 },
            statements: [{ id: 'stm_scu_works', keyword: KEYWORD.STATION, payload: { skill: 'science', stationKind: LABORATORY_KIND } }]
        },
        [VEIN]: vein(VEIN, 'Fixture Glow Vein', 5),
        [DEEP]: vein(DEEP, 'Fixture Deep Vein', 30),
        [STUMP]: {
            id: STUMP, name: 'Fixture Glow Stump', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null,
            sprite: 't_stump_oak', requiresHero: false, config: null, grows: { into: VEIN, afterMs: 10000 }
        }
    });
    registerMasteryLadder(LADDER);
});
afterAll(() => resetMasteryLadder());

beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    Mastery.apply();
});

function scene() {
    const lab = fixtures.placeAt(LAB, 800, 500);
    const node = fixtures.placeAt(VEIN, 960, 500);
    const deep = fixtures.placeAt(DEEP, 800, 660);
    TileModifiers.rebuildAll();
    return { lab, node, deep };
}

describe('the Laboratory on the mat: the gear picks its kind', () => {
    it('a Laboratory gets the gear, pulsing until a kind is chosen, and its choice is a yellow mark', () => {
        const { lab } = scene();
        const detail = tokenDetailOf(lab.id, getTokenType(LAB));
        expect(detail).toMatchObject({ isLaboratory: true, nodeChosen: false });
        expect(gearStateOf(detail)).toEqual({ show: true, pulsing: true });
        expect(problemOf({ choose: 'node' })).toEqual({ kind: ALERT.CHOOSE_NODE, severity: SEVERITY.WAITING });
        expect(problemText({ kind: ALERT.CHOOSE_NODE }, lab.id)).toBe('Choose a kind to study');
        expect(isGearOnlyAlert(ALERT.CHOOSE_NODE)).toBe(true);
        Laboratories.setStudyKind(lab, VEIN);
        const chosen = tokenDetailOf(lab.id, getTokenType(LAB));
        expect(gearStateOf(chosen)).toEqual({ show: true, pulsing: false });
    });

    it('a kind fully mastered says so, naming it', () => {
        const { lab } = scene();
        Laboratories.setStudyKind(lab, VEIN);
        GameState.state.progress.mastery[VEIN] = 98;
        expect(problemText({ kind: ALERT.NODE_MASTERED }, lab.id)).toBe('Fixture Glow Vein is fully mastered: choose another kind');
    });
});

describe('the Laboratory\'s card', () => {
    it('with nothing chosen: no kind, Choose Target, and the kinds in reach, each once, the one above its level greyed', () => {
        const { lab } = scene();
        fixtures.placeAt(VEIN, 960, 660);
        const model = tokenCardModel(LAB, lab.id);
        const study = model.blocks.find(b => b.id === CARD_BLOCK.STUDY);
        expect(study).toMatchObject({ node: null, lost: false, change: { label: 'Choose Target', chosen: false }, skillName: 'Science', maxLevel: 20 });
        expect(study.options.map(o => [o.id, o.refusal, o.level, o.inReach])).toEqual([[VEIN, null, 5, 2], [DEEP, 'level', 30, 1]]);
        expect(model.blocks.some(b => b.id === CARD_BLOCK.RECIPE)).toBe(false);
    });

    it('with a kind chosen: the kind, its level and XP as the work\'s, its mastery and the next buff', () => {
        const { lab } = scene();
        Laboratories.setStudyKind(lab, VEIN);
        GameState.state.progress.mastery[VEIN] = 1;
        const model = tokenCardModel(LAB, lab.id);
        // The vein's own cycle teaches 1: so does a study of it, in place of the Laboratory's 3.
        expect(model.blocks.find(b => b.id === CARD_BLOCK.WORK)).toMatchObject({ skillId: 'science', level: 5, xp: 1 });
        const study = model.blocks.find(b => b.id === CARD_BLOCK.STUDY);
        expect(study.node).toMatchObject({ id: VEIN, typeId: VEIN, name: 'Fixture Glow Vein', level: 5, masteryLevel: 2, inReach: 1 });
        expect(study.change).toEqual({ label: 'Change Target', chosen: true });
        expect(study.away).toBe(false);
        expect(study.mastery).toMatchObject({ level: 2, maxLevel: 99, xp: 1, intoLevel: 0, levelXp: 1, mastered: false, next: { level: 3, buff: 'Keen Eye', toGo: 1 } });
    });

    it('a kind with none in reach is kept, and its study waits', () => {
        const { lab, node } = scene();
        Laboratories.setStudyKind(lab, VEIN);
        BoardState.setTokenPoint(node.id, 1700, 500);
        expect(tokenCardModel(LAB, lab.id).blocks.find(b => b.id === CARD_BLOCK.STUDY)).toMatchObject({
            node: { id: VEIN, inReach: 0 }, lost: false, away: true, change: { label: 'Change Target', chosen: true }
        });
    });
});

describe('a node\'s card and the badges', () => {
    it('a node shows its kind\'s mastery; a step held names Science as the buff\'s source', () => {
        const { node } = scene();
        GameState.state.progress.mastery[VEIN] = 2;
        Mastery.apply();
        const block = tokenCardModel(VEIN, node.id).blocks.find(b => b.id === CARD_BLOCK.MASTERY);
        expect(block).toMatchObject({ kind: VEIN, level: 3, next: { level: 6, buff: 'Quick Hands', toGo: 3 } });
        expect(block.held.map(h => h.buff)).toEqual(['Keen Eye']);
        const yieldBadge = effectBreakdown(node.id).effects.find(e => e.type === EFFECT_TYPES.YIELD);
        expect(yieldBadge.sources).toEqual([expect.objectContaining({ kind: SOURCE_KIND.MASTERY, name: 'Fixture Glow Vein mastery 3', amount: 25 })]);
        // Each buff is named by the level of the step that gave it.
        GameState.state.progress.mastery[VEIN] = 5;
        Mastery.apply();
        const badges = effectBreakdown(node.id).effects;
        expect(badges.find(e => e.type === EFFECT_TYPES.YIELD).sources[0].name).toBe('Fixture Glow Vein mastery 3');
        expect(badges.find(e => e.type === EFFECT_TYPES.WORK_TIME).sources[0].name).toBe('Fixture Glow Vein mastery 6');
    });

    it('with no step on the ladder a node\'s card shows no mastery: nothing could be gained of it yet', () => {
        const { node } = scene();
        registerMasteryLadder({ curve: LADDER.curve, ladder: [] });
        try {
            expect(tokenCardModel(VEIN, node.id).blocks.find(b => b.id === CARD_BLOCK.MASTERY)).toBeUndefined();
        } finally {
            registerMasteryLadder(LADDER);
        }
        expect(tokenCardModel(VEIN, node.id).blocks.find(b => b.id === CARD_BLOCK.MASTERY)).toMatchObject({ kind: VEIN, level: 1 });
    });

    it('a Stump shows its tree\'s mastery; a Token of no kind with mastery shows none', () => {
        const { lab } = scene();
        const stump = fixtures.placeAt(STUMP, 960, 340);
        expect(tokenCardModel(STUMP, stump.id).blocks.find(b => b.id === CARD_BLOCK.MASTERY)).toMatchObject({ kind: VEIN });
        expect(tokenCardModel(LAB, lab.id).blocks.find(b => b.id === CARD_BLOCK.MASTERY)).toBeUndefined();
    });
});

describe('a step reached is a banner; the Encyclopedia says the level', () => {
    beforeEach(() => { Banners.reset(); wireNotifications(); });
    afterEach(() => { unwireNotifications(); Banners.reset(); });

    it('a small step raises no banner (the study\'s popup tells it); a major one is one gold banner naming the kind, the step\'s level and its buff', () => {
        registerMasteryLadder({ curve: LADDER.curve, ladder: [{ level: 5, effectId: FX2, scale: 1 }, { level: 25, effectId: FX, scale: 1 }] });
        try {
            Mastery.addXp(VEIN, 4);
            expect(Mastery.masteryLevelOf(VEIN)).toBe(5);
            expect(Banners.getAll()).toEqual([]);
            Mastery.addXp(VEIN, 20);
            expect(Mastery.masteryLevelOf(VEIN)).toBe(25);
            const all = Banners.getAll();
            expect(all.map(b => [b.kind, b.tone])).toEqual([['mastery', 'milestone']]);
            expect(all[0].title).toBe('Mastery!');
            expect(all[0].line).toBe('Fixture Glow Vein mastery 25: Keen Eye on every Fixture Glow Vein');
        } finally {
            registerMasteryLadder(LADDER);
        }
    });

    it('the Encyclopedia: a Token entry\'s kind, level and next buff for its dial; full mastery; none for a kind with no mastery', () => {
        expect(entryMasteryOf({ kind: KIND.TOKEN, id: VEIN })).toMatchObject({ kind: VEIN, name: 'Fixture Glow Vein', level: 1, maxLevel: 99, mastered: false, next: { level: 3, buff: 'Keen Eye', toGo: 2 } });
        expect(entryMasteryOf({ kind: KIND.TOKEN, id: STUMP })).toMatchObject({ kind: VEIN, level: 1 });
        GameState.state.progress.mastery[VEIN] = 98;
        expect(entryMasteryOf({ kind: KIND.TOKEN, id: VEIN })).toMatchObject({ level: 99, mastered: true, next: null });
        expect(entryMasteryOf({ kind: KIND.TOKEN, id: LAB })).toBeNull();
        expect(entryMasteryOf({ kind: KIND.ITEM, id: 'item_x' })).toBeNull();
    });
});

describe('a step reached while away', () => {
    it('is heard by the engine as it is reached (the banner waits for the loud bus)', () => {
        const heard = [];
        const off = EventBus.subscribe(ENGINE_EVENTS.MASTERY_STEP_REACHED, (p) => heard.push(p.level));
        Mastery.addXp(VEIN, 5);
        off();
        expect(heard).toEqual([3, 6]);
    });
});
