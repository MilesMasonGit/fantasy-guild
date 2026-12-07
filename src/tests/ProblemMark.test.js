import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as MatCap from '../systems/board/MatCap.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { getSkill } from '../config/registries/skillRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import {
    problemOf, problemText, problemShort, toneOfSeverity, severityOfTone, PROBLEM_SEVERITY, PROBLEM_SPRITE, PROBLEM_COLOUR, SEVERITY
} from '../ui/components/board/problemMark.js';
import { SPEECH_TONE } from '../ui/components/board/speechTone.js';
import { pickRecipe } from './fixtures/stations.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ One problem per Token, said in its reason bubble: gold while it waits (it clears by itself:
 * an input the guild still makes, a spawner's upkeep, a seed, a guard the thief fights, a cap that
 * frees), red when it can't (nothing happens until the player acts: no room, no tool, a level, a
 * Token to move, charges that never come back). Short on the mat, in full on the card, read from
 * the engine.
 */

registerTokenTypes({
    fixture_pm_foundation: {
        id: 'fixture_pm_foundation', name: 'Fixture PM Foundation',
        rarity: 'common', theme: 'fixture', uses: 1,
        foundation: { kind: 'wood', skill: 'fixture_pm_build' }
    }
});
registerItems({
    fixture_pm_seed: { id: 'fixture_pm_seed', name: 'Fixture PM Seed', type: 'resource' }
});

const AT = { x: 560, y: 520 };

function put(typeId, point = AT) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, point);
    return instance;
}

const text = (kind, id, extra = {}) => problemText({ kind, ...extra }, id);

describe('which problems are gold (waiting) and which red (can’t)', () => {
    it('⭐ waiting: an input, a spawner’s upkeep, a seed, a guard, a full Token cap, a choice (the Pick bubble)', () => {
        for (const kind of [ALERT.INPUTS, ALERT.SPAWN_NEEDS_ITEM, ALERT.GROW_NEEDS_ITEM, ALERT.GUARDED, ALERT.SPAWN_MAT_FULL,
            ALERT.CHOOSE_RECIPE, ALERT.CHOOSE_BUILD, ALERT.CHOOSE_CAMP, ALERT.CHOOSE_NODE]) {
            expect(PROBLEM_SEVERITY[kind], kind).toBe(SEVERITY.WAITING);
        }
    });

    it('⭐ can’t: no room, no tool, the hero’s level or skill, a Token to move or place, charges, a kind mastered', () => {
        for (const kind of [ALERT.NO_ROOM, ALERT.SPAWN_NO_ROOM, ALERT.NO_TOOL, ALERT.ACCESS, ALERT.UNSKILLED, ALERT.FISH_LEVEL,
            ALERT.NO_RECIPE, ALERT.BUILD_SITE, ALERT.GROW_NEEDS_NEARBY, ALERT.CHARGES, ALERT.NODE_MASTERED]) {
            expect(PROBLEM_SEVERITY[kind], kind).toBe(SEVERITY.CANT);
        }
    });

    it('⭐ the tones: gold for waiting, red for can’t, and back', () => {
        expect(toneOfSeverity(SEVERITY.WAITING)).toBe(SPEECH_TONE.ATTENTION);
        expect(toneOfSeverity(SEVERITY.CANT)).toBe(SPEECH_TONE.CANT);
        expect(severityOfTone(SPEECH_TONE.CANT)).toBe(SEVERITY.CANT);
        expect(severityOfTone(SPEECH_TONE.ATTENTION)).toBe(SEVERITY.WAITING);
    });

    it('every alert the engine can raise has a severity, except resting, a Field’s growing crop, a full shrine and a Laboratory’s node away, which are waits, and bait and arrows, whose tone the hero’s need gives', () => {
        const notProblems = [ALERT.RESTING, ALERT.GROWING, ALERT.NO_BAIT, ALERT.NO_AMMO, ALERT.SHRINE_FULL, ALERT.NODE_AWAY];
        for (const kind of Object.values(ALERT)) {
            if (notProblems.includes(kind)) expect(PROBLEM_SEVERITY[kind]).toBeUndefined();
            else expect(PROBLEM_SEVERITY[kind], kind).toBeDefined();
        }
    });

    it('the yellow and red pictures and hover colours', () => {
        expect(PROBLEM_SPRITE[SEVERITY.WAITING]).toBe('/assets/ui/u_alert_yellow.png');
        expect(PROBLEM_SPRITE[SEVERITY.CANT]).toBe('/assets/ui/u_alert_red.png');
        expect(PROBLEM_COLOUR[SEVERITY.WAITING]).toBe('var(--color-ui-gold)');
        expect(PROBLEM_COLOUR[SEVERITY.CANT]).toBe('var(--color-ui-red)');
    });
});

describe('problemOf: one mark, the worst first', () => {
    it('none without a problem', () => {
        expect(problemOf({})).toBeNull();
        expect(problemOf({ alert: ALERT.RESTING })).toBeNull();
    });

    it('from the engine’s alert, a spawner’s alert, or nothing chosen', () => {
        expect(problemOf({ alert: ALERT.INPUTS })).toEqual({ kind: ALERT.INPUTS, severity: SEVERITY.WAITING });
        expect(problemOf({ spawner: { alert: ALERT.SPAWN_NEEDS_ITEM, needs: ['x'] } }))
            .toEqual({ kind: ALERT.SPAWN_NEEDS_ITEM, severity: SEVERITY.WAITING, needs: ['x'] });
        expect(problemOf({ choose: 'recipe' })).toEqual({ kind: ALERT.CHOOSE_RECIPE, severity: SEVERITY.WAITING });
        expect(problemOf({ choose: 'build' })).toEqual({ kind: ALERT.CHOOSE_BUILD, severity: SEVERITY.WAITING });
    });

    it('⭐ what heroes stopped at it need (bait, arrows, a level), with their own words and tone', () => {
        const bait = { kind: ALERT.NO_BAIT, severity: SEVERITY.WAITING, text: 'Needs Worm' };
        expect(problemOf({ heroNeeds: [bait] })).toEqual(bait);
        // The engine's own alert first between equals; a can't from a hero beats a waiting alert.
        expect(problemOf({ alert: ALERT.INPUTS, heroNeeds: [bait] }).kind).toBe(ALERT.INPUTS);
        const level = { kind: ALERT.FISH_LEVEL, severity: SEVERITY.CANT, text: 'Needs Fishing 40' };
        expect(problemOf({ alert: ALERT.INPUTS, heroNeeds: [bait, level] })).toEqual(level);
        expect(problemText(level, 'x')).toBe('Needs Fishing 40');
        expect(problemShort(level, 'x')).toBe('Needs Fishing 40');
    });

    it('a can’t beats a waiting; between equals, the work alert, then the spawner’s, then the choice', () => {
        expect(problemOf({ alert: ALERT.INPUTS, spawner: { alert: ALERT.SPAWN_NO_ROOM } }).kind).toBe(ALERT.SPAWN_NO_ROOM);
        expect(problemOf({ alert: ALERT.INPUTS, spawner: { alert: ALERT.SPAWN_MAT_FULL } }).kind).toBe(ALERT.INPUTS);
        expect(problemOf({ alert: ALERT.NO_ROOM, choose: 'recipe' }).kind).toBe(ALERT.NO_ROOM);
        expect(problemOf({ alert: ALERT.INPUTS, spawner: { alert: ALERT.SPAWN_NEEDS_ITEM }, choose: 'recipe' }).kind).toBe(ALERT.INPUTS);
        expect(problemOf({ spawner: { alert: ALERT.SPAWN_NEEDS_ITEM }, choose: 'recipe' }).kind).toBe(ALERT.SPAWN_NEEDS_ITEM);
    });
});

describe('⭐ the card says exactly what, from the engine', () => {
    beforeAll(() => Flags.init());
    afterAll(() => { Flags.teardown(); resetMatTuning(); });
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        BoardCombat.clearAll();
        TileModifiers.clearAll();
        GameState.state.heroes = [];
    });
    afterEach(() => vi.restoreAllMocks());

    it('out of items: names them, as the Bank stands now', () => {
        const station = put('fixture_consumer');
        expect(text(ALERT.INPUTS, station.id)).toBe('Needs Fixture Oak Wood');
        InventoryManager.addItem('fixture_oak_wood', 5);
        expect(text(ALERT.INPUTS, station.id)).toBe('Needs items');
    });

    it('a Token it needs beside it: names it with its article', () => {
        const gated = pickRecipe(put('fixture_tool_gated'));
        expect(text(ALERT.NO_RECIPE, gated.id)).toBe('Needs a Ctx Fixture Tool nearby');
        // Nothing named missing (a station with nothing it can make): it says so.
        const producer = put('fixture_producer', { x: AT.x + 400, y: AT.y });
        expect(text(ALERT.NO_RECIPE, producer.id)).toBe('Nothing to make');
    });

    it('too few charges: on the Token itself', () => {
        const station = put('fixture_consumer');
        station.usesRemaining = 0;
        expect(text(ALERT.CHARGES, station.id)).toBe('Too few charges left');
    });

    it('nothing chosen', () => {
        expect(text(ALERT.CHOOSE_RECIPE, 'nobody')).toBe('Choose a recipe');
        expect(text(ALERT.CHOOSE_BUILD, 'nobody')).toBe('Choose what to build');
    });

    it('⭐ no room: what it makes has nowhere to go; the cap full; a Foundation with nowhere to build', () => {
        const station = put('fixture_consumer');
        expect(text(ALERT.NO_ROOM, station.id)).toBe('No room for what it makes');
        vi.spyOn(MatCap, 'canPlaceMore').mockReturnValue(false);
        expect(text(ALERT.NO_ROOM, station.id)).toBe('Token cap full');
        const foundation = put('fixture_pm_foundation', { x: AT.x + 300, y: AT.y });
        expect(text(ALERT.NO_ROOM, foundation.id)).toBe('No room to build here');
    });

    it('⭐ the hero’s level too low: the skill and the level it needs, in the level writer’s form', () => {
        const gated = put('fixture_gated');
        const mining = getSkill('mining')?.name || 'mining';
        expect(text(ALERT.ACCESS, gated.id)).toBe(`Needs ${mining} 25`);
        expect(text(ALERT.UNSKILLED, gated.id)).toBe(`Needs the ${mining} skill`);
    });

    it('a spawner: the items it lacks, no room, the cap', () => {
        expect(text(ALERT.SPAWN_NEEDS_ITEM, 'x', { needs: ['fixture_pm_seed'] })).toBe('Needs Fixture PM Seed to spawn');
        expect(text(ALERT.SPAWN_NEEDS_ITEM, 'x', { needs: [] })).toBe('Needs items to spawn');
        expect(text(ALERT.SPAWN_NO_ROOM, 'x')).toBe('No room to spawn');
        expect(text(ALERT.SPAWN_MAT_FULL, 'x')).toBe('Token cap full');
    });

    it('⭐ a station a hero is stuck on, run by the engine: the mark’s kind is the engine’s alert', () => {
        GameState.state.heroes = [{ id: 'h1', name: 'h1', status: 'idle', level: 50, skills: { alchemy: { level: 50, xp: 0 } }, hp: { current: 100, max: 100 } }];
        const station = put('fixture_consumer');
        Orders.orderAt('h1', AT);
        for (let i = 0; i < 20; i++) BoardRunner.tick(100);
        expect(station.alert).toBe(ALERT.INPUTS);
        const problem = problemOf({ alert: station.alert });
        expect(problem.severity).toBe(SEVERITY.WAITING);
        expect(problemText(problem, station.id)).toBe('Needs Fixture Oak Wood');
    });
});

describe('⭐ the reason bubble’s words: short, the reason alone', () => {
    beforeEach(() => {
        resetMatTuning();
        GameState.initNew();
        InventoryManager.init();
        SpriteLayer.init();
        GameState.state.heroes = [];
    });
    afterEach(() => vi.restoreAllMocks());
    const short = (kind, id, extra = {}) => problemShort({ kind, ...extra }, id);

    it('⭐ the Token cap full is gold, a station as a spawner; a cramped spot and a Foundation stay red', () => {
        const station = put('fixture_consumer');
        const foundation = put('fixture_pm_foundation', { x: AT.x + 300, y: AT.y });
        expect(problemOf({ alert: ALERT.NO_ROOM, typeId: station.typeId }).severity).toBe(SEVERITY.CANT);
        vi.spyOn(MatCap, 'canPlaceMore').mockReturnValue(false);
        expect(problemOf({ alert: ALERT.NO_ROOM, typeId: station.typeId }).severity).toBe(SEVERITY.WAITING);
        expect(problemOf({ spawner: { alert: ALERT.SPAWN_MAT_FULL } }).severity).toBe(SEVERITY.WAITING);
        expect(problemOf({ alert: ALERT.NO_ROOM, typeId: foundation.typeId }).severity).toBe(SEVERITY.CANT);
    });

    it('an input names what is missing, as the card does', () => {
        const station = put('fixture_consumer');
        expect(short(ALERT.INPUTS, station.id)).toBe('Needs Fixture Oak Wood');
    });

    it('⭐ no room, the cap, a guard, a mastered kind, a site: a few words', () => {
        const station = put('fixture_consumer');
        expect(short(ALERT.NO_ROOM, station.id)).toBe('No room');
        expect(short(ALERT.SPAWN_NO_ROOM, 'x')).toBe('No room');
        expect(short(ALERT.GUARDED, 'x')).toBe('Guarded');
        expect(short(ALERT.NODE_MASTERED, 'x')).toBe('Fully mastered');
        expect(short(ALERT.BUILD_SITE, 'x')).toBe('Can’t be built here');
        vi.spyOn(MatCap, 'canPlaceMore').mockReturnValue(false);
        expect(short(ALERT.NO_ROOM, station.id)).toBe('Token cap full');
    });

    it('a level too low: the skill and level, without the hero', () => {
        const gated = put('fixture_gated');
        const mining = getSkill('mining')?.name || 'mining';
        expect(short(ALERT.ACCESS, gated.id)).toBe(`Needs ${mining} 25`);
    });

    it('a spawner’s upkeep and a seed: just what is needed', () => {
        expect(short(ALERT.SPAWN_NEEDS_ITEM, 'x', { needs: ['fixture_pm_seed'] })).toBe('Needs Fixture PM Seed');
        expect(short(ALERT.GROW_NEEDS_ITEM, 'x', { needs: ['fixture_pm_seed'] })).toBe('Needs Fixture PM Seed');
    });
});
