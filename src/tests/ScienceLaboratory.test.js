import { describe, it, expect, beforeAll, afterAll, beforeEach, onTestFinished, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as WorkCheck from '../systems/board/WorkCheck.js';
import * as Flags from '../systems/board/Flags.js';
import * as Fields from '../systems/board/Fields.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as Studies from '../systems/board/Studies.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as Mastery from '../systems/progression/Mastery.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerRecipePools, recipesForToken } from '../config/registries/recipePoolRegistry.js';
import { STATION_KINDS, stationKindsOfSkill, stationKindLabel } from '../config/registries/tokenConstants.js';
import { LABORATORY_KIND, laboratoryOf, kindOfType, kindOfToken, MASTERY_XP_PER_STUDY } from '../config/registries/mastery.js';
import { registerMasteryLadder, resetMasteryLadder, masteryXpPerStudy } from '../config/registries/masteryLadderRegistry.js';
import { enemyLevelStats } from '../config/FormulaRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { summaryView } from '../ui/components/hud/catchUpSummary.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * Science: a Laboratory, Science's station kind, studies one kind in its reach, the one the player
 * picks on its card, of node or enemy. Each cycle its hero studies whichever Token of that kind stands
 * in reach, never wearing it (no charge, no Stump, no harvest, no move on, no fight), and gives no
 * goods, only mastery XP to the kind, guild-wide and saved, and the kind's own XP in Science. Every
 * kind climbs the one shared ladder, and each step its level holds is on every Token of the kind.
 * Science level decides which kinds a hero studies; a Laboratory's level reaches only so high.
 */

const ORE = 'fixture_sc_ore';
const WOOD = 'fixture_sc_wood';
const SEED = 'fixture_sc_seed';
const GRAIN = 'fixture_sc_grain';
const item = (id, name) => ({
    id, name, type: 'material', sprite: 'i_wheat', description: '', tags: [],
    stackable: true, restoreAmount: 0, restoreType: '', regen: 0, equipSlot: '', value: 1
});

const YIELD_FX = 'fixture_sc_yield';
const SPEED_FX = 'fixture_sc_speed';
const GROWTH_FX = 'fixture_sc_growth';
const provides = (id, type, value, bucket = 'percentage') => ({
    id, name: id, statements: [{ id: `stm_${id}`, keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type, bucket, value } }]
});

const LAB = 'fixture_sc_lab';
const HIGH_LAB = 'fixture_sc_high_lab';
const UNIVERSITY = 'fixture_sc_university';
const CURSE = 'fixture_sc_curse';
const VEIN = 'fixture_sc_vein';
const LASTING_VEIN = 'fixture_sc_lasting_vein';
const DEEP_VEIN = 'fixture_sc_deep_vein';
const PLAIN_VEIN = 'fixture_sc_plain_vein';
const TREE = 'fixture_sc_tree';
const STUMP = 'fixture_sc_stump';
const FIELD = 'fixture_sc_field';
const CROP = 'fixture_sc_crop';
const OTHER_CROP = 'fixture_sc_other_crop';
const SPOT = 'fixture_sc_spot';
const DRIFTING_SPOT = 'fixture_sc_drifting_spot';
const WOLF = 'fixture_sc_wolf';
const PROUD_WOLF = 'fixture_sc_proud_wolf';
const BIG_WOLF = 'fixture_sc_big_wolf';
const DEN = 'fixture_sc_den';

const STUDY_MS = 2000;
const REST_MS = 30_000;
const REGROW_MS = 20_000;
const GROW_MS = 60_000;

const works = (id) => ({ id: `stm_${id}_works`, keyword: KEYWORD.STATION, payload: { skill: 'science', stationKind: LABORATORY_KIND } });
const lab = (id, name, extra = {}, statements = [works(id)]) => ({
    id, name, tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire', requiresHero: true,
    config: { skill: 'science', skillRequired: 1, cycleTimeMs: STUDY_MS, xp: 3, inputs: [], outputs: [] },
    statements, ...extra
});
/** The shared ladder on a curve of one XP a level (a study a level): Growth at 2, Yield at 3, Speed at 5. */
const LADDER = {
    curve: { firstLevelXp: 1, stepPct: 0 },
    ladder: [
        { level: 2, effectId: GROWTH_FX, scale: 1 },
        { level: 3, effectId: YIELD_FX, scale: 1 },
        { level: 5, effectId: SPEED_FX, scale: 1 }
    ]
};
/** A node whose cycle teaches its level in XP. */
const node = (id, name, skill, level, extra = {}) => ({
    id, name, tokenType: 'resource', rarity: 'common', theme: 'fixture', sprite: 't_ore_vein_copper', requiresHero: true,
    config: { skill, skillRequired: level, cycleTimeMs: 3000, xp: level, inputs: [], outputs: [{ itemId: ORE, chance: 100, minQty: 1, maxQty: 1 }] },
    ...extra
});
const enemy = (id, name, block) => ({
    id, name, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_occult', requiresHero: true,
    enemy: { style: 'melee', ...block },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
});

function registerFixtures() {
    registerItems({ [ORE]: item(ORE, 'Fixture Ore'), [WOOD]: item(WOOD, 'Fixture Wood'), [SEED]: item(SEED, 'Fixture Seed'), [GRAIN]: item(GRAIN, 'Fixture Grain') });
    registerEffects({
        [YIELD_FX]: provides(YIELD_FX, EFFECT_TYPES.YIELD, 0.5),
        [SPEED_FX]: provides(SPEED_FX, EFFECT_TYPES.WORK_TIME, -0.2),
        [GROWTH_FX]: provides(GROWTH_FX, EFFECT_TYPES.GROW_TIME, -0.5)
    });
    const crop = (id, name, extra = {}) => ({
        id, name, skill: 'farming', levelRequirement: 3, durationMs: 1000, xp: 1, stationKinds: ['field'],
        inputs: [{ itemId: SEED, quantity: 1 }], outputs: [{ itemId: GRAIN, chance: 100, minQty: 1, maxQty: 1 }],
        crop: { growMs: GROW_MS, endChance: 100 }, ...extra
    });
    registerRecipePools({
        // A Science recipe someone authored by mistake: a Laboratory studies nodes and runs no recipe.
        science: [{ id: 'sc_stray_recipe', name: 'Stray', skill: 'science', levelRequirement: 1, durationMs: 1000, xp: 1, inputs: [], outputs: [] }],
        farming: [crop(CROP, 'Fixture Crop'), crop(OTHER_CROP, 'Fixture Other Crop')]
    });
    registerTokenTypes({
        [LAB]: lab(LAB, 'Fixture Laboratory', { laboratory: { maxLevel: 20 } }),
        [HIGH_LAB]: lab(HIGH_LAB, 'Fixture Grand Laboratory', { laboratory: { maxLevel: 40 } }),
        [UNIVERSITY]: {
            id: UNIVERSITY, name: 'Fixture University', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null,
            sprite: 't_campfire', requiresHero: false, config: null,
            statements: [{ id: 'stm_sc_university', keyword: KEYWORD.PROVIDES, to: null, reach: 'nearby', payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.5, category: 'science' } }]
        },
        [CURSE]: {
            id: CURSE, name: 'Fixture Curse', tokenType: 'buff', rarity: 'common', theme: 'fixture', uses: null,
            sprite: 't_campfire', requiresHero: false, config: null,
            statements: [{ id: 'stm_sc_curse', keyword: KEYWORD.PROVIDES, to: null, reach: 'nearby', payload: { type: EFFECT_TYPES.FAIL_CHANCE, bucket: 'flat', value: 100, category: 'science' } }]
        },
        // One charge: a cycle rests it. A thousand: it outlasts any test.
        [VEIN]: node(VEIN, 'Fixture Vein', 'mining', 5, {
            uses: 1, respawn: { mode: 'refill', afterMs: REST_MS }
        }),
        [LASTING_VEIN]: node(LASTING_VEIN, 'Fixture Lasting Vein', 'mining', 5, {
            uses: 1000, respawn: { mode: 'refill', afterMs: REST_MS }
        }),
        [DEEP_VEIN]: node(DEEP_VEIN, 'Fixture Deep Vein', 'mining', 30, {
            uses: 1000, respawn: { mode: 'refill', afterMs: REST_MS }
        }),
        [PLAIN_VEIN]: node(PLAIN_VEIN, 'Fixture Plain Vein', 'mining', 1, { uses: 5, respawn: { mode: 'refill', afterMs: REST_MS } }),
        [TREE]: node(TREE, 'Fixture Tree', 'forestry', 1, {
            uses: 1, respawn: { mode: 'regrow', into: STUMP }
        }),
        [STUMP]: {
            id: STUMP, name: 'Fixture Stump', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null,
            sprite: 't_stump_oak', requiresHero: false, config: null, grows: { into: TREE, afterMs: REGROW_MS }
        },
        // It plants the Tree, so it owns the Tree and its Stump; it plants nothing within these tests.
        fixture_sc_grove: {
            id: 'fixture_sc_grove', name: 'Fixture Grove', tokenType: 'spawner', rarity: 'common', theme: 'fixture', uses: null,
            sprite: 's_nature', requiresHero: false, spawner: { spawns: [{ typeId: TREE, weight: 1 }], allowance: 1, intervalMs: 1e9 }
        },
        [FIELD]: {
            id: FIELD, name: 'Fixture Field', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
            sprite: 't_farmland', requiresHero: true,
            config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] },
            field: { emptySprite: 't_farmland', startsWith: CROP },
            statements: [{ id: 'stm_sc_field_works', keyword: KEYWORD.STATION, payload: { skill: 'farming', stationKind: 'field' } }]
        },
        // Old content that moved it on after every catch: the chance is no longer read, and it has no stay.
        [SPOT]: node(SPOT, 'Fixture Spot', 'fishing', 1, {
            uses: null, spot: { water: [], everyMinutes: 0, most: 1, leaveChance: 100 }
        }),
        [DRIFTING_SPOT]: node(DRIFTING_SPOT, 'Fixture Drifting Spot', 'fishing', 1, {
            uses: null, spot: { water: [], everyMinutes: 0, most: 1, stayMinutes: 1 }
        }),
        [WOLF]: enemy(WOLF, 'Fixture Wolf', { level: 4 }),
        // Its kill's XP written beside its level, in place of the level's.
        [PROUD_WOLF]: enemy(PROUD_WOLF, 'Fixture Proud Wolf', { level: 4, xp: 33 }),
        [BIG_WOLF]: enemy(BIG_WOLF, 'Fixture Big Wolf', { level: 30 }),
        [DEN]: {
            id: DEN, name: 'Fixture Den', tokenType: 'spawner', rarity: 'common', theme: 'fixture', uses: null, sprite: 't_campfire',
            requiresHero: false, config: null, spawner: { spawns: [{ typeId: WOLF, weight: 1 }], allowance: 1, intervalMs: 600_000 }
        }
    });
}

const LAB_AT = { x: 800, y: 500 };
const NODE_AT = { x: 960, y: 500 };
const NEAR_AT = { x: 800, y: 660 };
const FAR_AT = { x: 1700, y: 500 };

const step = (ms, by = 100) => { for (let t = 0; t < ms; t += by) GameLoop.runHandlers(by); };
const lootOf = (itemId) => SpriteLayer.countOnBoard(itemId) + InventoryManager.getItemCount(itemId);
const science = () => GameState.state.heroes[0].skills.science.xp;

function freshBoard() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    TileModifiers.clearAll();
    Mastery.apply();
}

/**
 * A Laboratory with a Token of `nodeType` in its reach, its kind chosen, and optionally a Science
 * hero (Science `level`) ordered onto the Laboratory.
 */
function build({ labType = LAB, nodeType = LASTING_VEIN, level = 30, chosen = true, hero = true } = {}) {
    freshBoard();
    const theLab = fixtures.placeAt(labType, LAB_AT.x, LAB_AT.y);
    const theNode = fixtures.placeAt(nodeType, NODE_AT.x, NODE_AT.y);
    TileModifiers.rebuildAll();
    if (chosen) expect(Laboratories.setStudyKind(theLab, Mastery.kindOf(theNode))).toBe(true);
    let heroId = null;
    if (hero) {
        const [h] = fixtures.makeHeroes(1, { science: level, mining: 50 });
        heroId = h.id;
        expect(fixtures.orderAt(heroId, LAB_AT).success).toBe(true);
    }
    return { lab: theLab, node: theNode, heroId };
}

/**
 * Save and load the game as a player's slot does; `fresh`: the game is let go first (a new game in
 * between), so nothing the save made is still in memory, as on opening the game again.
 */
function reload({ fresh = false } = {}) {
    const data = JSON.parse(GameState.serializeJson());
    if (fresh) {
        GameState.initNew();
        EventBus.publish(ENGINE_EVENTS.GAME_RESET, {});
    }
    loadSavedState(migrateState(data.state, data.version));
    EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
    return data;
}

const yieldAt = (instanceId) => TileModifiers.resolveAxis(instanceId, EFFECT_TYPES.YIELD, 1, 'mining');

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
    registerFixtures();
    registerMasteryLadder(LADDER);
});
afterAll(() => resetMasteryLadder());

beforeEach(() => freshBoard());

describe('the Laboratory is Science\'s station kind, and runs no recipe', () => {
    it('the Laboratory is a station kind of Science, with its name', () => {
        expect(STATION_KINDS).toContain(LABORATORY_KIND);
        expect(stationKindsOfSkill('science')).toEqual([LABORATORY_KIND]);
        expect(stationKindLabel(LABORATORY_KIND)).toBe('Laboratory');
    });

    it('a Laboratory offers no recipe, even one of its skill: studying is all it does', () => {
        expect(recipesForToken(getTokenType(LAB))).toEqual([]);
        expect(Laboratories.isLaboratory(getTokenType(LAB))).toBe(true);
        expect(Laboratories.isLaboratory(getTokenType(VEIN))).toBe(false);
    });

    it('a Laboratory\'s level reaches its block\'s, any level without one', () => {
        expect(laboratoryOf(getTokenType(LAB))).toEqual({ maxLevel: 20 });
        expect(laboratoryOf({ laboratory: { maxLevel: 'x' } })).toEqual({ maxLevel: null });
        expect(laboratoryOf({})).toEqual({ maxLevel: null });
    });
});

describe('a node\'s kind', () => {
    it('a Stump is its tree\'s kind; a Field\'s kind is the crop in its ground, a wild one\'s its starting crop', () => {
        expect(kindOfType(STUMP, getTokenType)).toBe(TREE);
        expect(kindOfType(TREE, getTokenType)).toBe(TREE);
        const fieldDef = getTokenType(FIELD);
        expect(kindOfToken({ typeId: FIELD }, fieldDef, getTokenType)).toBe(CROP);
        expect(kindOfToken({ typeId: FIELD, field: { cropId: OTHER_CROP } }, fieldDef, getTokenType)).toBe(OTHER_CROP);
        expect(kindOfToken({ typeId: FIELD, field: {} }, fieldDef, getTokenType)).toBeNull();
    });
});

describe('a Laboratory picks one kind in its reach', () => {
    it('it offers each kind in its reach once, nodes and enemies alike, never a camp, a station or a kind out of reach; one above its level is shown, not offered', () => {
        const theLab = fixtures.placeAt(LAB, LAB_AT.x, LAB_AT.y);
        fixtures.placeAt(VEIN, NODE_AT.x, NODE_AT.y);
        fixtures.placeAt(VEIN, NEAR_AT.x, NEAR_AT.y);
        fixtures.placeAt(TREE, LAB_AT.x + 120, LAB_AT.y + 120);
        fixtures.placeAt(PLAIN_VEIN, LAB_AT.x - 160, LAB_AT.y);
        fixtures.placeAt(UNIVERSITY, LAB_AT.x - 160, LAB_AT.y + 160);
        fixtures.placeAt(DEEP_VEIN, LAB_AT.x, LAB_AT.y - 160);
        fixtures.placeAt(WOLF, LAB_AT.x - 120, LAB_AT.y - 120);
        fixtures.placeAt(DEN, LAB_AT.x + 120, LAB_AT.y - 120);
        fixtures.placeAt(SPOT, FAR_AT.x, FAR_AT.y);
        expect(Laboratories.kindsInReach(theLab).sort()).toEqual([VEIN, TREE, PLAIN_VEIN, WOLF].sort());
        expect(Laboratories.candidatesOf(theLab).find(c => c.kind === VEIN).tokens).toHaveLength(2);
        expect(Laboratories.candidatesOf(theLab).find(c => c.kind === DEEP_VEIN)).toMatchObject({ refusal: 'level', level: 30, typeId: DEEP_VEIN });
        expect(Laboratories.candidatesOf(theLab).find(c => c.kind === WOLF)).toMatchObject({ refusal: null, level: 4 });
        expect(Laboratories.setStudyKind(theLab, DEEP_VEIN)).toBe(false);
        expect(Laboratories.setStudyKind(theLab, SPOT)).toBe(false);
        expect(Laboratories.setStudyKind(theLab, DEN)).toBe(false);
        expect(Laboratories.setStudyKind(theLab, WOLF)).toBe(true);
        expect(theLab.studyKind).toBe(WOLF);
        // A variant reaching higher studies it.
        const grand = fixtures.placeAt(HIGH_LAB, LAB_AT.x + 40, LAB_AT.y - 200);
        expect(Laboratories.kindsInReach(grand)).toContain(DEEP_VEIN);
    });

    it('a variant\'s level reaches enemies by the enemy\'s level: a higher enemy kind is greyed at the Laboratory, offered at the grand one', () => {
        const theLab = fixtures.placeAt(LAB, LAB_AT.x, LAB_AT.y);
        const grand = fixtures.placeAt(HIGH_LAB, LAB_AT.x + 40, LAB_AT.y - 200);
        fixtures.placeAt(BIG_WOLF, LAB_AT.x + 40, LAB_AT.y - 100);
        expect(Laboratories.candidatesOf(theLab)).toEqual([expect.objectContaining({ kind: BIG_WOLF, refusal: 'level', level: 30 })]);
        expect(Laboratories.kindsInReach(theLab)).toEqual([]);
        expect(Laboratories.setStudyKind(theLab, BIG_WOLF)).toBe(false);
        expect(Laboratories.kindsInReach(grand)).toEqual([BIG_WOLF]);
    });

    it('choosing a kind is said on the Token, and starts its cycle again', () => {
        const { lab: theLab } = build({ hero: false, chosen: false });
        fixtures.placeAt(VEIN, NEAR_AT.x, NEAR_AT.y);
        const heard = [];
        const off = EventBus.subscribe(BOARD_EVENTS.TILE_CHANGED, (p) => heard.push(p.instanceId));
        theLab.cycleElapsedMs = 500;
        expect(Laboratories.setStudyKind(theLab, VEIN)).toBe(true);
        off();
        expect(theLab.studyKind).toBe(VEIN);
        expect(theLab.cycleElapsedMs).toBe(0);
        expect(heard).toContain(theLab.id);
    });

    it('with no kind chosen it waits for the player with a red mark, and no hero takes it', () => {
        const { lab: theLab, heroId } = build({ chosen: false });
        // Two kinds in reach: one alone would be picked for the player.
        fixtures.placeAt(PLAIN_VEIN, NEAR_AT.x, NEAR_AT.y);
        step(1000);
        expect(WorkCheck.fixableReason(theLab.id, theLab, heroId).reason).toBe(ALERT.CHOOSE_NODE);
        expect(BoardState.workerOf(theLab.id)).toBeNull();
        expect(Flags.hasFixableSkip(theLab)).toBe(true);
    });

    it('with none of its kind in reach it waits quietly, its hero beside it, and studies again once one is back', () => {
        const { lab: theLab, node: vein, heroId } = build();
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(1);
        BoardState.setTokenPoint(vein.id, FAR_AT.x, FAR_AT.y);
        step(STUDY_MS * 3);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(1);
        expect(WorkCheck.fixableReason(theLab.id, theLab, heroId).reason).toBe(ALERT.NODE_AWAY);
        expect(theLab.alert ?? null).toBeNull();
        expect(theLab.studyKind).toBe(LASTING_VEIN);
        expect(BoardState.flagOf(heroId)?.pinnedTo).toBe(theLab.id);
        // Another of the kind placed in reach is studied: any Token of it will do.
        const another = fixtures.placeAt(LASTING_VEIN, NEAR_AT.x, NEAR_AT.y);
        TileModifiers.rebuildAll();
        expect(Laboratories.targetOf(theLab)?.id).toBe(another.id);
        step(STUDY_MS + 1000);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(2);
    });

    it('it studies the nearest of its kind in reach', () => {
        const { lab: theLab, node: near } = build({ hero: false });
        fixtures.placeAt(LASTING_VEIN, NEAR_AT.x, NEAR_AT.y + 40);
        expect(Laboratories.targetOf(theLab)?.id).toBe(near.id);
    });
});

describe('each cycle its hero studies, for mastery and no goods', () => {
    it('a study gives the kind mastery XP, guild-wide and saved, teaches Science, and makes nothing', () => {
        const { lab: theLab, node: vein, heroId } = build();
        const heard = [];
        const off = EventBus.subscribe(BOARD_EVENTS.STUDIED, (p) => heard.push(p));
        const xp = science();
        step(STUDY_MS + 200);
        off();
        expect(BoardState.workerOf(theLab.id)).toBe(heroId);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(1);
        expect(GameState.state.progress.mastery).toEqual({ [LASTING_VEIN]: 1 });
        // The vein's own cycle teaches 5: so does a study of it.
        expect(science()).toBe(xp + 5);
        expect(lootOf(ORE)).toBe(0);
        expect(heard).toEqual([expect.objectContaining({ instanceId: theLab.id, nodeId: vein.id, kind: LASTING_VEIN, gained: 1, xp: 1, level: 2, heroId })]);
    });

    it('Science XP follows the studied kind: a higher node teaches more, an enemy its kill\'s XP, by its level or its own written number', () => {
        const xpOfStudy = (labType, nodeType) => {
            build({ labType, nodeType, level: 50 });
            const before = science();
            step(STUDY_MS + 200);
            return science() - before;
        };
        expect(xpOfStudy(LAB, LASTING_VEIN)).toBe(5);
        expect(xpOfStudy(HIGH_LAB, DEEP_VEIN)).toBe(30);
        expect(xpOfStudy(LAB, WOLF)).toBe(enemyLevelStats(4).xp);
        expect(xpOfStudy(LAB, PROUD_WOLF)).toBe(33);
        expect(Laboratories.studyXpOf(CROP)).toBe(1);
        // The card's work block names the same XP, before the first study.
        const { lab: theLab } = build({ labType: HIGH_LAB, nodeType: DEEP_VEIN, hero: false });
        expect(StationRecipe.workConfigOf(getTokenType(HIGH_LAB), theLab)).toMatchObject({ skillRequired: 30, xp: 30 });
    });

    it('the mastery XP a study gives is the ladder file\'s curve\'s, one until it writes its own', () => {
        expect(MASTERY_XP_PER_STUDY).toBe(1);
        expect(masteryXpPerStudy()).toBe(1);
        registerMasteryLadder({ curve: { ...LADDER.curve, xpPerStudy: 3 }, ladder: LADDER.ladder });
        onTestFinished(() => registerMasteryLadder(LADDER));
        expect(masteryXpPerStudy()).toBe(3);
        build();
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(3);
        // A number it cannot use reads as the default.
        registerMasteryLadder({ curve: { ...LADDER.curve, xpPerStudy: 0.5 }, ladder: LADDER.ladder });
        expect(masteryXpPerStudy()).toBe(MASTERY_XP_PER_STUDY);
    });

    it('a step reached puts its effect on every Token of the kind, out of the Laboratory\'s reach and placed later too, and on no other kind', () => {
        const { node: vein } = build();
        const far = fixtures.placeAt(LASTING_VEIN, FAR_AT.x, FAR_AT.y);
        const other = fixtures.placeAt(VEIN, NEAR_AT.x, NEAR_AT.y);
        TileModifiers.rebuildAll();
        const steps = [];
        const off = EventBus.subscribe(ENGINE_EVENTS.MASTERY_STEP_REACHED, (p) => steps.push(p));
        step(STUDY_MS + 200);
        expect(yieldAt(vein.id)).toBe(1);
        step(STUDY_MS);
        off();
        expect(Mastery.masteryLevelOf(LASTING_VEIN)).toBe(3);
        expect(steps).toEqual([
            expect.objectContaining({ kind: LASTING_VEIN, level: 2, effectId: GROWTH_FX }),
            expect.objectContaining({ kind: LASTING_VEIN, level: 3, effectId: YIELD_FX })
        ]);
        expect(yieldAt(vein.id)).toBe(1.5);
        expect(yieldAt(far.id)).toBe(1.5);
        expect(yieldAt(other.id)).toBe(1);
        const later = fixtures.placeAt(LASTING_VEIN, FAR_AT.x, FAR_AT.y + 200);
        TileModifiers.rebuildAround([{ x: later.x, y: later.y }]);
        expect(yieldAt(later.id)).toBe(1.5);
    });

    it('a step\'s effect speeds its gathering: a gatherer on a mastered node works faster', () => {
        const { node: vein } = build();
        step(STUDY_MS * 4 + 200);
        expect(Mastery.masteryLevelOf(LASTING_VEIN)).toBe(5);
        expect(TileModifiers.workTimeOf(vein.id, 3000, 'mining')).toBe(2400);
    });

    it('a hero below the kind\'s level in Science cannot study it: the level is the node\'s gathering level', () => {
        const { lab: theLab } = build({ hero: false });
        expect(StationRecipe.workConfigOf(getTokenType(LAB), theLab).skillRequired).toBe(5);
        const [h] = fixtures.makeHeroes(1, { science: 3 });
        expect(WorkCheck.heroReason(h.id, StationRecipe.workConfigOf(getTokenType(LAB), theLab), theLab)).toBe(ALERT.ACCESS);
        // The order is refused for the level, as onto a station whose recipe is above the hero.
        expect(fixtures.orderAt(h.id, LAB_AT)).toMatchObject({ success: false });
        step(STUDY_MS + 200);
        expect(BoardState.workerOf(theLab.id)).toBeNull();
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(0);
    });

    it('a failed study learns nothing, and wears nothing', () => {
        const { node: vein } = build({ nodeType: VEIN });
        // A curse beside the Laboratory: every Science cycle there fails.
        fixtures.placeAt(CURSE, LAB_AT.x - 100, LAB_AT.y);
        TileModifiers.rebuildAll();
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(VEIN)).toBe(0);
        expect(Respawn.isResting(vein, getTokenType(VEIN))).toBe(false);
    });

    it('a University speeds Science in its reach, as any support does', () => {
        const { lab: theLab } = build();
        expect(TileModifiers.workTimeOf(theLab.id, STUDY_MS, 'science')).toBe(STUDY_MS);
        fixtures.placeAt(UNIVERSITY, LAB_AT.x - 100, LAB_AT.y);
        TileModifiers.rebuildAll();
        expect(TileModifiers.workTimeOf(theLab.id, STUDY_MS, 'science')).toBe(STUDY_MS / 2);
        step(STUDY_MS * 2 + 200);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(4);
    });

    it('a kind at mastery 99 is studied no more: the Laboratory stops with a mark and the kind is not offered', () => {
        const { lab: theLab, heroId } = build({ nodeType: VEIN });
        GameState.state.progress.mastery[VEIN] = 98;
        Mastery.apply();
        expect(Mastery.masteryLevelOf(VEIN)).toBe(99);
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(VEIN)).toBe(98);
        expect(WorkCheck.fixableReason(theLab.id, theLab, heroId).reason).toBe(ALERT.NODE_MASTERED);
        expect(Laboratories.kindsInReach(theLab)).toEqual([]);
        expect(Laboratories.candidatesOf(theLab)[0].refusal).toBe('mastered');
    });
});

describe('a study never wears what it studies', () => {
    it('a vein that ends by chance at every cycle never rests under study, cycle after cycle', () => {
        const { node: vein } = build({ nodeType: VEIN });
        const uses = vein.usesRemaining;
        step(STUDY_MS * 20 + 200);
        expect(Mastery.xpOf(VEIN)).toBe(20);
        expect(Respawn.isResting(vein, getTokenType(VEIN))).toBe(false);
        expect(vein.usesRemaining).toBe(uses);
    });

    it('an Oak that ends by chance at every cut is never stumped by a study, across many cycles', () => {
        const { node: tree } = build({ nodeType: TREE });
        const uses = tree.usesRemaining;
        step(STUDY_MS * 20 + 200);
        expect(Mastery.xpOf(TREE)).toBe(20);
        expect(BoardState.getTokenById(tree.id)?.typeId).toBe(TREE);
        expect(tree.usesRemaining).toBe(uses);
    });

    it('a ripe Field: a study takes no seed and no harvest; it stays ripe', () => {
        freshBoard();
        InventoryManager.addItem(SEED, 3);
        const theLab = fixtures.placeAt(LAB, LAB_AT.x, LAB_AT.y);
        const field = fixtures.placeAt(FIELD, NODE_AT.x, NODE_AT.y);
        TileModifiers.rebuildAll();
        expect(Fields.stageOf(field)).toBe(Fields.STAGE.RIPE);
        expect(Laboratories.setStudyKind(theLab, CROP)).toBe(true);
        const [h] = fixtures.makeHeroes(1, { science: 30 });
        expect(fixtures.orderAt(h.id, LAB_AT).success).toBe(true);
        step(STUDY_MS * 5 + 200);
        expect(Mastery.xpOf(CROP)).toBe(5);
        expect(lootOf(GRAIN)).toBe(0);
        expect(InventoryManager.getItemCount(SEED)).toBe(3);
        expect(Fields.stageOf(field)).toBe(Fields.STAGE.RIPE);
    });

    it('a Field sowing another crop takes that crop\'s mastery from the sowing on', () => {
        freshBoard();
        InventoryManager.addItem(SEED, 2);
        GameState.state.progress.mastery[CROP] = 1;
        Mastery.apply();
        const field = fixtures.placeAt(FIELD, NODE_AT.x, NODE_AT.y);
        field.field = { cropId: OTHER_CROP, ripe: true, full: 1 };
        TileModifiers.rebuildAll();
        expect(StationRecipe.setSelectedRecipe(field, CROP)).toBe(true);
        expect(TileModifiers.growTimeOf(field, GROW_MS)).toBe(GROW_MS);
        // Its last harvest of the other crop sows the picked one, which Growth reaches at once.
        Fields.harvested(field, getTokenType(FIELD));
        expect(Fields.plantedCrop(field)?.id).toBe(CROP);
        expect(Fields.growMsOf(field)).toBe(GROW_MS / 2);
    });

    it('a Fishing Spot whose old content moved it on after every catch stays put under study: no catch moves a spot on', () => {
        const { node: spot } = build({ nodeType: SPOT });
        step(STUDY_MS * 10 + 200);
        expect(Mastery.xpOf(SPOT)).toBe(10);
        expect(BoardState.getTokenById(spot.id)).not.toBeNull();
    });

    it('a studied spot leaves when its stay is up, like every spot: the study holds nothing', () => {
        const { node: spot } = build({ nodeType: DRIFTING_SPOT });
        step(59_000, 1000);
        expect(BoardState.getTokenById(spot.id)).not.toBeNull();
        expect(Mastery.xpOf(DRIFTING_SPOT)).toBeGreaterThan(10);
        step(2_000, 1000);
        expect(BoardState.getTokenById(spot.id)).toBeNull();
        // With nobody studying it, it goes at the same moment.
        const { node: alone } = build({ nodeType: DRIFTING_SPOT, hero: false });
        step(59_000, 1000);
        expect(BoardState.getTokenById(alone.id)).not.toBeNull();
        step(2_000, 1000);
        expect(BoardState.getTokenById(alone.id)).toBeNull();
    });

    it('a vein its miner wore out rests: the study waits quietly and studies again once it refills', () => {
        // No step on the ladder, so no Growth reached by a study shortens the rest under test.
        registerMasteryLadder({ curve: LADDER.curve, ladder: [] });
        onTestFinished(() => registerMasteryLadder(LADDER));
        const { lab: theLab, node: vein } = build({ nodeType: VEIN, hero: false });
        const [scientist, miner] = fixtures.makeHeroes(2, { science: 30, mining: 50 });
        expect(fixtures.orderAt(scientist.id, LAB_AT).success).toBe(true);
        expect(fixtures.orderAt(miner.id, NODE_AT).success).toBe(true);
        step(4000);
        expect(Respawn.isResting(vein, getTokenType(VEIN))).toBe(true);
        expect(fixtures.orderAt(miner.id, { x: 200, y: 200 }).success).toBe(true);
        const studied = Mastery.xpOf(VEIN);
        step(STUDY_MS * 3);
        expect(Mastery.xpOf(VEIN)).toBe(studied);
        expect(WorkCheck.fixableReason(theLab.id, theLab, scientist.id).reason).toBe(ALERT.NODE_AWAY);
        expect(theLab.alert ?? null).toBeNull();
        step(REST_MS + STUDY_MS + 2000);
        expect(Mastery.xpOf(VEIN)).toBeGreaterThan(studied);
    });

    it('a tree felled by its forester becomes its Stump: the study waits for it, and studies the tree it grows back into', () => {
        registerMasteryLadder({ curve: LADDER.curve, ladder: [] });
        onTestFinished(() => registerMasteryLadder(LADDER));
        const { lab: theLab, node: tree } = build({ nodeType: TREE, hero: false });
        // Its own Grove, out of the way: its Stump grows back only while that stands.
        BoardState.setTether(tree, fixtures.placeAt('fixture_sc_grove', 200, 900).id);
        const [scientist, forester] = fixtures.makeHeroes(2, { science: 30, forestry: 50 });
        expect(fixtures.orderAt(scientist.id, LAB_AT).success).toBe(true);
        expect(fixtures.orderAt(forester.id, NODE_AT).success).toBe(true);
        step(4000);
        expect(fixtures.orderAt(forester.id, { x: 200, y: 200 }).success).toBe(true);
        const stump = BoardState.tokens().find(t => t.typeId === STUMP);
        expect(stump).toBeTruthy();
        expect(Laboratories.targetOf(theLab)).toBeNull();
        expect(WorkCheck.fixableReason(theLab.id, theLab, scientist.id).reason).toBe(ALERT.NODE_AWAY);
        const studied = Mastery.xpOf(TREE);
        step(REGROW_MS + STUDY_MS + 2000);
        expect(Laboratories.targetOf(theLab)?.typeId).toBe(TREE);
        expect(Mastery.xpOf(TREE)).toBeGreaterThan(studied);
    });
});

describe('an enemy is studied, never fought', () => {
    it('studying a Wolf never starts a fight, never harms it, and never holds it: it stands as it stood', () => {
        const { lab: theLab, node: wolf } = build({ nodeType: WOLF });
        const before = JSON.stringify(BoardState.getTokenById(wolf.id));
        for (let i = 0; i < 10; i++) {
            step(STUDY_MS);
            expect(BoardCombat.getFight(wolf.id)).toBeNull();
            expect(BoardState.workerOf(wolf.id)).toBeNull();
        }
        expect(Mastery.xpOf(WOLF)).toBeGreaterThanOrEqual(9);
        expect(BoardState.getTokenById(wolf.id)).not.toBeNull();
        expect(JSON.stringify(BoardState.getTokenById(wolf.id))).toBe(before);
        expect(Laboratories.targetOf(theLab)?.id).toBe(wolf.id);
    });

    it('a hero can still fight a studied Wolf; the study goes on through the fight, waits once it falls, and studies the next', () => {
        const { lab: theLab, node: wolf } = build({ nodeType: WOLF, hero: false });
        const [scientist, fighter] = fixtures.makeHeroes(2, { science: 30, melee: 70, defence: 70, hitpoints: 70 });
        expect(fixtures.orderAt(scientist.id, LAB_AT).success).toBe(true);
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(WOLF)).toBe(1);
        expect(fixtures.orderAt(fighter.id, NODE_AT).success).toBe(true);
        let fought = false;
        for (let t = 0; t < 60_000 && BoardState.getTokenById(wolf.id); t += 100) {
            GameLoop.runHandlers(100);
            if (BoardCombat.getFight(wolf.id)) fought = true;
        }
        expect(fought).toBe(true);
        expect(BoardState.getTokenById(wolf.id)).toBeNull();
        const studied = Mastery.xpOf(WOLF);
        step(STUDY_MS * 3);
        expect(Mastery.xpOf(WOLF)).toBe(studied);
        expect(WorkCheck.fixableReason(theLab.id, theLab, scientist.id).reason).toBe(ALERT.NODE_AWAY);
        expect(theLab.alert ?? null).toBeNull();
        // The camp's next Wolf, out in reach: the study goes on.
        fixtures.placeAt(WOLF, NEAR_AT.x, NEAR_AT.y);
        TileModifiers.rebuildAll();
        step(STUDY_MS + 2000);
        expect(Mastery.xpOf(WOLF)).toBeGreaterThan(studied);
    });
});

describe('mastery through a save and time away', () => {
    it('a save keeps the guild\'s XP and the chosen kind; loaded, every Token of the kind holds its steps and the study goes on', () => {
        const { lab: theLab, node: vein } = build();
        step(STUDY_MS * 2 + 200);
        expect(Mastery.masteryLevelOf(LASTING_VEIN)).toBe(3);
        const data = reload({ fresh: true });
        expect(data.state.progress.mastery).toEqual({ [LASTING_VEIN]: 2 });
        const loaded = BoardState.getTokenById(theLab.id);
        expect(loaded).not.toBe(theLab);
        expect(loaded.studyKind).toBe(LASTING_VEIN);
        expect(Laboratories.targetOf(loaded)?.id).toBe(vein.id);
        expect(yieldAt(vein.id)).toBe(1.5);
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(3);
    });

    it('a new game holds no mastery: the rules go when the XP does', () => {
        const { node: vein } = build();
        step(STUDY_MS * 2 + 200);
        expect(yieldAt(vein.id)).toBe(1.5);
        GameState.initNew();
        EventBus.publish(ENGINE_EVENTS.GAME_RESET, {});
        const again = fixtures.placeAt(LASTING_VEIN, NODE_AT.x, NODE_AT.y);
        TileModifiers.rebuildAll();
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(0);
        expect(yieldAt(again.id)).toBe(1);
    });

    it('an older save with no mastery record loads with none', () => {
        build();
        const data = JSON.parse(GameState.serializeJson());
        delete data.state.progress.mastery;
        loadSavedState(migrateState(data.state, data.version));
        EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
        expect(GameState.state.progress.mastery).toEqual({});
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(0);
    });

    it('time away: the catch-up studies as the plain loop in its 1 s steps does', async () => {
        const AWAY = 60_000;
        build();
        step(AWAY, 1000);
        const live = { mastery: Mastery.xpOf(LASTING_VEIN), xp: science() };
        build();
        const NOW = 1_800_000_000_000;
        await CatchUp.run({ save: false, yieldFn: () => Promise.resolve(), savedAt: NOW - AWAY, now: NOW });
        const caught = { mastery: Mastery.xpOf(LASTING_VEIN), xp: science() };
        expect(caught).toEqual(live);
        expect(caught.mastery).toBeGreaterThanOrEqual(25);
    });

    it('time away: a major mastery step reached while away is in the away summary, its kind once at its highest major; small steps are not news', async () => {
        registerMasteryLadder({ curve: LADDER.curve, ladder: [...LADDER.ladder, { level: 25, effectId: SPEED_FX, scale: 1 }] });
        onTestFinished(() => registerMasteryLadder(LADDER));
        const AWAY = 60_000;
        build();
        const NOW = 1_800_000_000_000;
        const result = await CatchUp.run({ save: false, yieldFn: () => Promise.resolve(), savedAt: NOW - AWAY, now: NOW });
        expect(Mastery.masteryLevelOf(LASTING_VEIN)).toBeGreaterThanOrEqual(25);
        expect(result.summary.news.mastery).toEqual([expect.objectContaining({ kind: LASTING_VEIN, kindName: 'Fixture Lasting Vein', level: 25, effectId: SPEED_FX })]);
        const view = summaryView(result);
        expect(view.hasNews).toBe(true);
        expect(view.mastery).toEqual([expect.objectContaining({ kind: LASTING_VEIN, spriteId: LASTING_VEIN, name: 'Fixture Lasting Vein mastery 25' })]);
        expect(view.mastery[0].buff).toBeTruthy();
    });

    it('time away: a studied node of one charge is studied every cycle, never resting', async () => {
        const { node: vein } = build({ nodeType: VEIN });
        const uses = vein.usesRemaining;
        const NOW = 1_800_000_000_000;
        await CatchUp.run({ save: false, yieldFn: () => Promise.resolve(), savedAt: NOW - (REST_MS + STUDY_MS * 3), now: NOW });
        expect(Mastery.xpOf(VEIN)).toBeGreaterThanOrEqual(15);
        expect(Respawn.isResting(BoardState.getTokenById(vein.id), getTokenType(VEIN))).toBe(false);
        expect(BoardState.getTokenById(vein.id).usesRemaining).toBe(uses);
    });

    it('an older save\'s pick of one Token reads as that Token\'s kind; one whose Token is gone reads as none', () => {
        const { lab: theLab, node: vein } = build({ chosen: false });
        const other = fixtures.placeAt(LAB, LAB_AT.x - 300, LAB_AT.y - 300);
        theLab.studies = vein.id;
        other.studies = 'token_gone_long_ago';
        const data = JSON.parse(GameState.serializeJson());
        loadSavedState(migrateState(data.state, data.version));
        EventBus.publish(ENGINE_EVENTS.GAME_LOADED, { slot: 0, savedAt: data.savedAt });
        const loaded = BoardState.getTokenById(theLab.id);
        const loadedOther = BoardState.getTokenById(other.id);
        expect(loaded.studyKind).toBe(LASTING_VEIN);
        expect('studies' in loaded).toBe(false);
        expect(loadedOther.studyKind).toBeUndefined();
        expect('studies' in loadedOther).toBe(false);
        expect(Studies.adoptOlderPicks()).toBe(0);
        step(STUDY_MS + 200);
        expect(Mastery.xpOf(LASTING_VEIN)).toBe(1);
    });
});
