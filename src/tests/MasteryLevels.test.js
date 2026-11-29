import { describe, it, expect, beforeAll, beforeEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as RareTables from '../systems/board/RareTables.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as Mastery from '../systems/progression/Mastery.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { setEventsForTests, resetEventsForTests } from '../config/registries/eventRegistry.js';
import { registerMasteryLadder, resetMasteryLadder, masteryLadder, masteryCurve } from '../config/registries/masteryLadderRegistry.js';
import {
    DEFAULT_MASTERY_CURVE, MAX_MASTERY_LEVEL, masteryCurveOf, xpForMasteryLevel, masteryLevelAt, masteryProgressAt,
    masteryLadderOf, normaliseMasteryLadder, stepsHeldAt, stepsReachedBetween, nextStepAbove, isMasteryKindDef, isMasteryCrop
} from '../config/registries/mastery.js';
import { rareTableOf, hasMasteryFinds, masteryFindsOf } from '../config/registries/rareTables.js';
import { masteryFindings, ladderMessages } from '../systems/core/masteryRule.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * Science's mastery as levels: each kind's XP reaches a level from 1 to 99 on a curve, and one
 * shared ladder gives every Token of a kind the steps its level holds, and no other kind's.
 */

const ORE = 'fixture_ml_ore';
const FIND = 'fixture_ml_find';
const item = (id) => ({
    id, name: id, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});

const XP_FX = 'fixture_ml_xp';
const LUCKY_FX = 'fixture_ml_lucky';
const SPEED_FX = 'fixture_ml_speed';
const provides = (id, type, value) => ({
    id, name: id, statements: [{ id: `stm_${id}`, keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type, bucket: 'percentage', value } }]
});

const VEIN = 'fixture_ml_vein';
const OTHER_VEIN = 'fixture_ml_other_vein';
const OAK = 'fixture_ml_oak';
const STUMP = 'fixture_ml_stump';
const COMET = 'fixture_ml_comet';
const STATION = 'fixture_ml_station';
const CAMP = 'fixture_ml_camp';
const CROP = 'fixture_ml_crop';
const WOLF = 'fixture_ml_wolf';

const node = (id, extra = {}) => ({
    id, name: id, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 't_ore_vein_copper', requiresHero: true,
    uses: null, config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [{ itemId: ORE, chance: 100, minQty: 1, maxQty: 1 }] },
    ...extra
});

/** The test ladder on a curve of one XP a level, so level = XP + 1. */
const LADDER = Object.freeze({
    curve: { firstLevelXp: 1, stepPct: 0 },
    ladder: [
        { level: 5, effectId: XP_FX, scale: 1 },
        { level: 10, effectId: LUCKY_FX, scale: 1 },
        { level: 15, effectId: XP_FX, scale: 1 },
        { level: 25, effectId: SPEED_FX, scale: 1 }
    ]
});

function registerFixtures() {
    registerItems({ [ORE]: item(ORE), [FIND]: item(FIND) });
    registerEffects({
        [XP_FX]: provides(XP_FX, EFFECT_TYPES.XP_BONUS, 0.1),
        [LUCKY_FX]: provides(LUCKY_FX, EFFECT_TYPES.LUCKY, 1),
        [SPEED_FX]: provides(SPEED_FX, EFFECT_TYPES.WORK_TIME, -0.2)
    });
    registerRecipePools({
        farming: [{ id: CROP, name: CROP, skill: 'farming', levelRequirement: 1, durationMs: 1000, xp: 1, stationKinds: ['field'], inputs: [], outputs: [], crop: { growMs: 1000 } }]
    });
    registerTokenTypes({
        [VEIN]: node(VEIN, { rareTable: { chance: 1, entries: [{ itemId: ORE, weight: 3 }, { itemId: FIND, weight: 1, masteryLevel: 99 }] } }),
        [OTHER_VEIN]: node(OTHER_VEIN, { rareTable: { chance: 1, entries: [{ itemId: FIND, weight: 1, masteryLevel: 99 }] } }),
        [OAK]: node(OAK, {
            config: { skill: 'forestry', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] },
            // The five-rank track a Token held before the shared ladder: the game no longer reads it.
            mastery: { ranks: [{ points: 1, effectId: SPEED_FX, scale: 1 }] }
        }),
        [STUMP]: { id: STUMP, name: STUMP, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 't_stump_oak', config: null, grows: { into: OAK, afterMs: 1000 } },
        [COMET]: node(COMET),
        [STATION]: {
            id: STATION, name: STATION, tokenType: 'station', rarity: 'common', theme: 'fixture', sprite: 't_campfire', requiresHero: true,
            config: { skill: 'smithing', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] },
            statements: [{ id: 'stm_ml_station', keyword: KEYWORD.STATION, payload: { skill: 'smithing' } }]
        },
        [CAMP]: { id: CAMP, name: CAMP, tokenType: 'camp', rarity: 'common', theme: 'fixture', sprite: 't_campfire', config: null, camp: { skill: 'mining' } },
        [WOLF]: {
            id: WOLF, name: WOLF, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult',
            enemy: { level: 3, style: 'melee' }, config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
        }
    });
}

const yieldOfXp = (instanceId, skill = 'mining') => TileModifiers.resolveAxis(instanceId, EFFECT_TYPES.XP_BONUS, 10, skill);

function freshBoard() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    Mastery.apply();
}

function setLevel(kind, level) {
    GameState.state.progress.mastery[kind] = xpForMasteryLevel(level, masteryCurve());
    Mastery.apply();
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
    registerFixtures();
    setEventsForTests({ fixture_ml_comet_event: { id: 'fixture_ml_comet_event', name: 'Comet', typeId: COMET, kind: 'node', weight: 1 } });
    registerMasteryLadder(LADDER);
});
afterAll(() => {
    resetEventsForTests();
    resetMasteryLadder();
});
beforeEach(() => freshBoard());

describe('the curve: a kind\'s level from its XP', () => {
    it('the placeholder: level 2 at 10 XP, each level 5 % more; about 450, 2,000, 7,200 and 23,500 XP to 25, 50, 75 and 99', () => {
        const curve = DEFAULT_MASTERY_CURVE;
        expect(xpForMasteryLevel(1, curve)).toBe(0);
        expect(xpForMasteryLevel(2, curve)).toBe(10);
        expect(xpForMasteryLevel(3, curve)).toBe(21);
        expect(xpForMasteryLevel(4, curve)).toBe(32);
        expect(Math.round(xpForMasteryLevel(25, curve) / 50) * 50).toBe(450);
        expect(Math.round(xpForMasteryLevel(50, curve) / 100) * 100).toBe(2000);
        expect(Math.round(xpForMasteryLevel(75, curve) / 100) * 100).toBe(7200);
        expect(Math.round(xpForMasteryLevel(99, curve) / 500) * 500).toBe(23500);
    });

    it('a level is reached at its XP exactly, never past 99; none reads as level 1', () => {
        const curve = DEFAULT_MASTERY_CURVE;
        expect([0, -5, 9, 10, 20, 21].map(xp => masteryLevelAt(xp, curve))).toEqual([1, 1, 1, 2, 2, 3]);
        for (const level of [2, 5, 25, 50, 75, 98, 99]) {
            const xp = xpForMasteryLevel(level, curve);
            expect(masteryLevelAt(xp, curve)).toBe(level);
            expect(masteryLevelAt(xp - 1, curve)).toBe(level - 1);
        }
        expect(masteryLevelAt(10 ** 9, curve)).toBe(MAX_MASTERY_LEVEL);
        expect(xpForMasteryLevel(150, curve)).toBe(xpForMasteryLevel(99, curve));
    });

    it('progress within a level, and none left at 99', () => {
        const curve = DEFAULT_MASTERY_CURVE;
        expect(masteryProgressAt(15, curve)).toMatchObject({ level: 2, intoLevel: 5, levelXp: 11, toNext: 6 });
        expect(masteryProgressAt(15, curve).progress).toBeCloseTo(5 / 11);
        expect(masteryProgressAt(10 ** 9, curve)).toMatchObject({ level: 99, toNext: 0, progress: 1 });
    });

    it('an unusable curve number falls back to the placeholder\'s', () => {
        expect(masteryCurveOf({ firstLevelXp: 0, stepPct: -1 })).toEqual(DEFAULT_MASTERY_CURVE);
        expect(masteryCurveOf({ firstLevelXp: 4, stepPct: 0 })).toEqual({ firstLevelXp: 4, stepPct: 0, xpPerStudy: 1 });
        expect(masteryCurveOf({ xpPerStudy: 3 }).xpPerStudy).toBe(3);
        expect(masteryCurveOf({ xpPerStudy: 0 }).xpPerStudy).toBe(1);
        expect(masteryCurveOf({ xpPerStudy: 1.5 }).xpPerStudy).toBe(1);
        expect(masteryCurveOf(null)).toEqual(DEFAULT_MASTERY_CURVE);
    });
});

describe('the ladder: one entry, the step at each level and its effect', () => {
    it('steps read in level order; a blank row and a level no kind reaches are dropped; a scale held to 1-5', () => {
        const steps = masteryLadderOf({ ladder: [
            { level: 25, effectId: 'c', scale: 9 }, { level: 5, effectId: 'a' }, { level: 10, effectId: '' },
            { level: 0, effectId: 'x' }, { level: 100, effectId: 'y' }, { level: 7.5, effectId: 'z' }, { level: 5, effectId: 'b' }
        ] });
        expect(steps).toEqual([
            { level: 5, effectId: 'a', scale: 1 }, { level: 5, effectId: 'b', scale: 1 }, { level: 25, effectId: 'c', scale: 5 }
        ]);
        expect(masteryLadderOf(null)).toEqual([]);
        expect(normaliseMasteryLadder(null)).toEqual({ curve: DEFAULT_MASTERY_CURVE, ladder: [] });
    });

    it('a level holds every step at or below it; a climb reaches the steps between; the next step is the first above', () => {
        const ladder = masteryLadderOf(LADDER);
        expect(stepsHeldAt(ladder, 4)).toEqual([]);
        expect(stepsHeldAt(ladder, 12).map(s => s.level)).toEqual([5, 10]);
        expect(stepsReachedBetween(ladder, 5, 15).map(s => s.level)).toEqual([10, 15]);
        expect(nextStepAbove(ladder, 15).level).toBe(25);
        expect(nextStepAbove(ladder, 25)).toBeNull();
    });

    it('the game reads the registered ladder and its curve', () => {
        expect(masteryLadder().map(s => s.level)).toEqual([5, 10, 15, 25]);
        expect(masteryCurve()).toEqual({ firstLevelXp: 1, stepPct: 0, xpPerStudy: 1 });
    });
});

describe('which kinds have mastery', () => {
    it('every gathering node and every enemy kind; a crop; never a station, a building, a Stump of its own or an event Token', () => {
        expect(Mastery.isMasteryKind(VEIN)).toBe(true);
        expect(Mastery.isMasteryKind(OAK)).toBe(true);
        expect(Mastery.isMasteryKind(WOLF)).toBe(true);
        expect(Mastery.isMasteryKind(CROP)).toBe(true);
        expect(Mastery.isMasteryKind(STATION)).toBe(false);
        expect(Mastery.isMasteryKind(CAMP)).toBe(false);
        expect(Mastery.isMasteryKind(STUMP)).toBe(false);
        expect(Mastery.kindOfTypeId(STUMP)).toBe(OAK);
        expect(Mastery.isMasteryKind(COMET)).toBe(false);
        expect(isMasteryKindDef(getTokenType(COMET), COMET, getTokenType)).toBe(true);
        expect(isMasteryCrop({ crop: {} })).toBe(true);
    });

    it('a kind with no mastery takes no XP', () => {
        expect(Mastery.addXp(STATION, 5)).toBeNull();
        expect(Mastery.addXp(COMET, 5)).toBeNull();
        expect(GameState.state.progress.mastery).toEqual({});
    });
});

describe('each step on its kind, and only its kind', () => {
    it('XP climbs the levels; each step reached is said once and holds on every Token of the kind, out of reach and placed later too', () => {
        const a = fixtures.placeAt(VEIN, 400, 400);
        const far = fixtures.placeAt(VEIN, 1700, 900);
        const other = fixtures.placeAt(OTHER_VEIN, 700, 400);
        TileModifiers.rebuildAll();
        const heard = [];
        const off = EventBus.subscribe(ENGINE_EVENTS.MASTERY_STEP_REACHED, (p) => heard.push(p));
        expect(Mastery.addXp(VEIN, 3)).toMatchObject({ xp: 3, gained: 3, level: 4, from: 1 });
        expect(yieldOfXp(a.id)).toBe(10);
        expect(Mastery.addXp(VEIN, 1)).toMatchObject({ level: 5, from: 4 });
        expect(Mastery.addXp(VEIN, 10)).toMatchObject({ level: 15, from: 5 });
        off();
        expect(heard.map(p => [p.kind, p.level, p.effectId])).toEqual([[VEIN, 5, XP_FX], [VEIN, 10, LUCKY_FX], [VEIN, 15, XP_FX]]);
        expect(Mastery.masteryLevelOf(VEIN)).toBe(15);
        // Two Skill XP steps, +10 % each, added in one bucket.
        expect(yieldOfXp(a.id)).toBeCloseTo(12);
        expect(yieldOfXp(far.id)).toBeCloseTo(12);
        expect(yieldOfXp(other.id)).toBe(10);
        const later = fixtures.placeAt(VEIN, 400, 800);
        TileModifiers.rebuildAround([{ x: later.x, y: later.y }]);
        expect(yieldOfXp(later.id)).toBeCloseTo(12);
    });

    it('Lucky widens the kind\'s rare table; Speed cuts its work time; another kind keeps neither', () => {
        const a = fixtures.placeAt(VEIN, 400, 400);
        const b = fixtures.placeAt(OTHER_VEIN, 700, 400);
        TileModifiers.rebuildAll();
        setLevel(VEIN, 25);
        expect(RareTables.rareChanceAt(a.id, getTokenType(VEIN), 'mining')).toBeCloseTo(2);
        expect(TileModifiers.workTimeOf(a.id, 3000, 'mining')).toBe(2400);
        setLevel(OTHER_VEIN, 1);
        expect(TileModifiers.workTimeOf(b.id, 3000, 'mining')).toBe(3000);
    });

    it('a Stump holds its tree\'s steps; a mastery source names its kind and level on the badge', () => {
        setLevel(OAK, 5);
        const stump = fixtures.placeAt(STUMP, 400, 400);
        TileModifiers.rebuildAll();
        expect(yieldOfXp(stump.id, 'forestry')).toBeCloseTo(11);
        const [source] = Mastery.modifiersOfKind(OAK).map(m => m.source);
        expect(Mastery.masterySourceOf(source)).toEqual({ kind: OAK, level: 5 });
    });

    it('the standing a card reads: level, XP into it, the next step and the XP to it', () => {
        setLevel(VEIN, 12);
        expect(Mastery.standingOf(VEIN)).toMatchObject({
            kind: VEIN, xp: 11, level: 12, maxLevel: 99, intoLevel: 0, levelXp: 1, toNext: 1,
            next: { level: 15, effectId: XP_FX }, nextXp: 14, mastered: false
        });
        expect(Mastery.standingOf(VEIN).held.map(s => s.level)).toEqual([5, 10]);
        setLevel(VEIN, 99);
        expect(Mastery.standingOf(VEIN)).toMatchObject({ level: 99, next: null, mastered: true });
        expect(Mastery.isMastered(VEIN)).toBe(true);
        expect(Mastery.standingOf(STATION)).toBeNull();
    });
});

describe('the 99 find: a rare-table line that opens at a mastery level', () => {
    it('closed below its level, its weight counting for nothing; open at it', () => {
        const def = getTokenType(VEIN);
        expect(hasMasteryFinds(def)).toBe(true);
        expect(masteryFindsOf(def)).toEqual([{ itemId: FIND, weight: 1, minQty: 1, maxQty: 1, masteryLevel: 99 }]);
        expect(rareTableOf(def).entries.map(e => e.itemId)).toEqual([ORE]);
        expect(rareTableOf(def, 98).total).toBe(3);
        expect(rareTableOf(def, 99).entries.map(e => e.itemId)).toEqual([ORE, FIND]);
        expect(rareTableOf(def, 99).total).toBe(4);
        // A table of nothing but a mastery find is no table below its level.
        expect(rareTableOf(getTokenType(OTHER_VEIN), 98)).toBeNull();
        expect(rareTableOf(getTokenType(OTHER_VEIN), 99).entries).toHaveLength(1);
    });

    it('on the mat: a Token of a kind below 99 rolls nothing for it, not one draw; at 99 the find drops', () => {
        const vein = fixtures.placeAt(OTHER_VEIN, 400, 400);
        TileModifiers.rebuildAll();
        setLevel(OTHER_VEIN, 98);
        const spy = vi.spyOn(Math, 'random');
        expect(RareTables.rollRareTable(vein.id, getTokenType(OTHER_VEIN), 'mining', () => 0)).toBeNull();
        expect(RareTables.tableAt(vein.id, getTokenType(OTHER_VEIN))).toBeNull();
        expect(spy).not.toHaveBeenCalled();
        spy.mockRestore();
        setLevel(OTHER_VEIN, 99);
        expect(RareTables.rollRareTable(vein.id, getTokenType(OTHER_VEIN), 'mining', () => 0)?.entry.itemId).toBe(FIND);
    });

    it('the find opens by its own Token\'s kind only', () => {
        const a = fixtures.placeAt(VEIN, 400, 400);
        const b = fixtures.placeAt(OTHER_VEIN, 700, 400);
        TileModifiers.rebuildAll();
        setLevel(VEIN, 99);
        expect(RareTables.tableAt(a.id, getTokenType(VEIN)).entries).toHaveLength(2);
        expect(RareTables.tableAt(b.id, getTokenType(OTHER_VEIN))).toBeNull();
    });
});

describe('the old per-Token track is ignored', () => {
    it('a Token holding the old five-rank block climbs the shared ladder; the block\'s effect never holds', () => {
        const oak = fixtures.placeAt(OAK, 400, 400);
        TileModifiers.rebuildAll();
        expect(Mastery.addXp(OAK, 1)).toMatchObject({ level: 2 });
        // The old track gave Speed at one point: nothing holds below the ladder's first step.
        expect(TileModifiers.workTimeOf(oak.id, 3000, 'forestry')).toBe(3000);
        expect(Mastery.modifiersOfKind(OAK)).toEqual([]);
        setLevel(OAK, 5);
        expect(Mastery.modifiersOfKind(OAK).map(m => m.type)).toEqual([EFFECT_TYPES.XP_BONUS]);
    });

    it('the audit names the old block, for the content agent\'s pack to delete', () => {
        const findings = masteryFindings({ tokens: { [OAK]: getTokenType(OAK) }, effects: {} });
        expect(findings).toEqual([expect.objectContaining({ entityType: 'Token', entityId: OAK, field: 'mastery', message: expect.stringMatching(/no longer reads.*Mastery Ladder.*Delete/) })]);
    });

    it('the shipped Oak Tree, its old block still in data, is a kind on the ladder', () => {
        const shipped = getTokenType('token_oak_tree');
        if (!shipped) return;
        expect(Mastery.isMasteryKind('token_oak_tree')).toBe(true);
        expect(Mastery.addXp('token_oak_tree', 1)).toMatchObject({ gained: 1 });
    });
});

describe('a save', () => {
    it('keeps each kind\'s XP; a save from before levels reads its study points as XP, one a study', () => {
        fixtures.placeAt(VEIN, 400, 400);
        const data = JSON.parse(GameState.serializeJson());
        data.state.progress.mastery = { [VEIN]: 14 };
        GameState.initNew();
        loadSavedState(migrateState(data.state, data.version));
        EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
        expect(Mastery.xpOf(VEIN)).toBe(14);
        expect(Mastery.masteryLevelOf(VEIN)).toBe(15);
        const [vein] = Object.values(GameState.state.board.tokens).filter(t => t.typeId === VEIN);
        expect(yieldOfXp(vein.id)).toBeCloseTo(12);
    });
});

describe('the audit lines for the ladder and the finds', () => {
    it('a step at no level a kind reaches, a missing effect, a rule mastery cannot carry; a bad curve number', () => {
        const effects = {
            [XP_FX]: provides(XP_FX, EFFECT_TYPES.XP_BONUS, 0.1),
            fixture_ml_trigger: { id: 'fixture_ml_trigger', name: 'Trigger', statements: [{ id: 's', keyword: KEYWORD.PROVIDES, payload: { type: EFFECT_TYPES.YIELD, value: 1 }, when: { event: 'CYCLE_COMPLETE' } }] },
            fixture_ml_grant: { id: 'fixture_ml_grant', name: 'Grant', statements: [{ id: 's', keyword: KEYWORD.GRANTS, payload: { type: 'BONUS_DROP', itemId: ORE, quantity: 1 } }] }
        };
        const lines = ladderMessages({
            curve: { firstLevelXp: 0, stepPct: -3 },
            ladder: [
                { level: 5, effectId: XP_FX }, { level: 100, effectId: XP_FX }, { level: 10, effectId: 'gone' },
                { level: 15, effectId: 'fixture_ml_trigger' }, { level: 20, effectId: 'fixture_ml_grant' }, { level: 30, effectId: '' }
            ]
        }, effects);
        expect(lines).toHaveLength(6);
        expect(lines[0]).toMatch(/curve starts at "0"/);
        expect(lines[1]).toMatch(/climbs "-3"/);
        expect(lines[2]).toMatch(/at "100", no mastery level/);
        expect(lines[3]).toMatch(/level 10 names the effect "gone"/);
        expect(lines[4]).toMatch(/level 15 .*triggered rule/);
        expect(lines[5]).toMatch(/level 20 .*grants rule/i);
        expect(ladderMessages(null)).toEqual([]);
    });

    it('a mastery find at no level from 2 to 99, or on a Token with no mastery', () => {
        const tokens = {
            [VEIN]: { ...getTokenType(VEIN), rareTable: { chance: 1, entries: [{ itemId: FIND, weight: 1, masteryLevel: 0 }] } },
            [STATION]: { ...getTokenType(STATION), rareTable: { chance: 1, entries: [{ itemId: FIND, weight: 1, masteryLevel: 99 }] } },
            [COMET]: { ...getTokenType(COMET), rareTable: { chance: 1, entries: [{ itemId: FIND, weight: 1, masteryLevel: 99 }] } },
            [OTHER_VEIN]: getTokenType(OTHER_VEIN)
        };
        const findings = masteryFindings({ tokens, eventTypeIds: [COMET] }).filter(f => f.field === 'rareTable');
        expect(findings.map(f => f.entityId)).toEqual([VEIN, STATION, COMET]);
        expect(findings[0].message).toMatch(/no whole level from 2 to 99/);
        expect(findings[1].message).toMatch(/has no mastery/);
    });
});

describe('the Laboratory offers every node kind now, not only one with a track', () => {
    it('a vein with no block of its own is a kind it studies', () => {
        const lab = fixtures.placeAt('fixture_ml_lab', 800, 500);
        fixtures.placeAt(OTHER_VEIN, 960, 500);
        expect(Laboratories.kindsInReach(lab)).toEqual([OTHER_VEIN]);
    });
});

registerTokenTypes({
    fixture_ml_lab: {
        id: 'fixture_ml_lab', name: 'Lab', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire', requiresHero: true,
        config: { skill: 'science', skillRequired: 1, cycleTimeMs: 2000, xp: 3, inputs: [], outputs: [] },
        statements: [{ id: 'stm_ml_lab_works', keyword: KEYWORD.STATION, payload: { skill: 'science', stationKind: 'laboratory' } }]
    }
});
