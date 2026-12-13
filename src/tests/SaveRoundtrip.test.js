import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { FLAG_COLOURS } from '../systems/board/FlagColours.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { migrateState, IncompatibleSaveError } from '../systems/core/SaveMigration.js';
import { GAME_VERSION, validateSaveData } from '../state/StateSchema.js';

// CR-053: serialization integrity net (review objective 4). Session 7
// verified a live roundtrip by hand; this locks the contract in CI.

describe('Save serialize/migrate roundtrip (CR-053)', () => {
    beforeEach(() => {
        GameState.initNew();
    });

    it('wraps state with version and savedAt, and stamps meta.lastSavedAt (CR-006)', () => {
        const data = GameState.serialize();
        expect(data.version).toBe(GAME_VERSION);
        expect(typeof data.savedAt).toBe('number');
        expect(data.state.meta.lastSavedAt).toBe(data.savedAt);
    });

    it('produces a save that passes the schema validator (CR-008 target)', () => {
        const result = validateSaveData(GameState.serialize());
        expect(result.errors).toEqual([]);
        expect(result.valid).toBe(true);
    });

    it('serialize does not mutate live state', () => {
        const before = JSON.stringify(GameState.state.collection);
        GameState.serialize();
        expect(JSON.stringify(GameState.state.collection)).toBe(before);
    });

    it('survives a JSON write/read cycle with gameplay values intact', () => {
        GameState.state.time.gameTimeMs = 1234;   // a plain number to round-trip (gold left the save in 9.4, the Guild Hall Map counter in 9.1)
        GameState.state.collection.cyclesByTokenType = { token_forest: 17 };

        // Board state is the thing a lost save would cost the player now: the
        // Tokens they placed, their remaining charges, and who is working what.
        // Re-pointed from areaStates/outposts by the playmat rework (Phase 1);
        // the rule is unchanged, only its subject.
        // Stored by instance id at a mat point since Free Playmat 1.6a.
        GameState.state.board.tokens = {
            tok_a: { id: 'tok_a', typeId: 'token_forest', x: 0, y: 64, placedAt: 0, usesRemaining: 4200, cycleElapsedMs: 0 },
            tok_b: { id: 'tok_b', typeId: 'token_sawmill', x: 864, y: 864, placedAt: 1, usesRemaining: null, cycleElapsedMs: 0 }
        };
        GameState.state.board.nextTokenOrder = 2;

        const revived = JSON.parse(JSON.stringify(GameState.serialize()));
        const migrated = migrateState(revived.state, revived.version);

        expect(migrated.time.gameTimeMs).toBe(1234);
        expect(migrated.collection.cyclesByTokenType).toEqual({ token_forest: 17 });

        // A coordinate of 0 is a real point — a save that dropped it because
        // the value is falsy would silently move a Token.
        expect(migrated.board.tokens.tok_a.typeId).toBe('token_forest');
        expect(migrated.board.tokens.tok_a.usesRemaining).toBe(4200);
        expect(migrated.board.tokens.tok_a.x).toBe(0);
        expect(migrated.board.tokens.tok_a.placedAt).toBe(0);
        expect(migrated.board.nextTokenOrder).toBe(2);

        // An unlimited-use Token stores null charges and must not come back as
        // 0, which would read as depleted.
        expect(migrated.board.tokens.tok_b.usesRemaining).toBeNull();
    });

    it('loads the cycles per Token type an older save holds under their old name, and saves only the new one', () => {
        const old = JSON.parse(JSON.stringify(GameState.serialize()));
        delete old.state.collection.cyclesByTokenType;
        old.state.collection.cardUseCounts = { token_forest: 17, token_sawmill: 3 };

        const migrated = migrateState(old.state, old.version);
        expect(migrated.collection.cyclesByTokenType).toEqual({ token_forest: 17, token_sawmill: 3 });
        expect('cardUseCounts' in migrated.collection).toBe(false);

        GameState.state = migrated;
        const resaved = GameState.serialize().state.collection;
        expect(resaved.cyclesByTokenType).toEqual({ token_forest: 17, token_sawmill: 3 });
        expect('cardUseCounts' in resaved).toBe(false);
    });

    it('keeps the new name\'s counts when a save holds both names', () => {
        const old = JSON.parse(JSON.stringify(GameState.serialize()));
        old.state.collection.cyclesByTokenType = { token_forest: 5 };
        old.state.collection.cardUseCounts = { token_forest: 17 };

        const migrated = migrateState(old.state, old.version);
        expect(migrated.collection.cyclesByTokenType).toEqual({ token_forest: 5 });
        expect('cardUseCounts' in migrated.collection).toBe(false);
    });

    it('keeps what waits for room: the Token a station made; a held mat from the retired arrival lets go', () => {
        GameState.state.board.tokens = {
            tok_s: { id: 'tok_s', typeId: 'token_sawmill', x: 864, y: 864, placedAt: 0, usesRemaining: null, cycleElapsedMs: 0, waitingOutput: ['token_forest', 'token_forest'] },
            tok_e: { id: 'tok_e', typeId: 'token_goblin', x: 300, y: 300, placedAt: 1, usesRemaining: 1, cycleElapsedMs: 0, tether: null, arrival: true }
        };
        GameState.state.board.arrival = { ids: ['tok_e'], cleared: false, waiting: [{ id: 'tok_r_arrival_1', typeId: 'token_goblin', x: 512, y: 640 }] };

        const revived = JSON.parse(JSON.stringify(GameState.serialize()));
        const migrated = migrateState(revived.state, revived.version);
        expect(migrated.board.tokens.tok_s.waitingOutput).toEqual(['token_forest', 'token_forest']);
        expect('arrival' in migrated.board.tokens.tok_e).toBe(false);
        expect(migrated.board.tokens.tok_e.tether).toBeNull();
        expect(migrated.board.arrival).toBeUndefined();

        loadSavedState(migrated);
        expect(GameState.state.board.tokens.tok_s.waitingOutput).toEqual(['token_forest', 'token_forest']);
        expect(GameState.state.board.arrival).toBeUndefined();
        expect(GameState.state.board.tokens.tok_e).toBeTruthy();
    });

    it('a save this build writes comes through the load steps exactly as it went in', () => {
        GameState.state.heroes = [generateHero({ name: 'Ada' })];
        GameState.state.board.tokens = {
            tok_a: { id: 'tok_a', typeId: 'token_forest', x: 400, y: 300, placedAt: 0, usesRemaining: 4200, cycleElapsedMs: 0 }
        };
        const revived = JSON.parse(GameState.serializeJson(Date.now()));
        expect(migrateState(revived.state, revived.version)).toStrictEqual(revived.state);
    });

    it('refuses saves from a different schema version (locked no-migration rule)', () => {
        const data = GameState.serialize();
        expect(() => migrateState(data.state, '1.0.0')).toThrow(IncompatibleSaveError);
    });

    it('backfills missing top-level sections from the schema', () => {
        const data = GameState.serialize();
        delete data.state.collection;
        const migrated = migrateState(data.state, GAME_VERSION);
        expect(migrated.collection).toBeDefined();
        expect(migrated.collection.discoveredItems).toEqual({});
    });

    it('tolerates retired Projects fields left in older saves (CR-038)', () => {
        const data = GameState.serialize();
        data.state.progress.projects = { old_project: { level: 2 } };
        data.state.progress.completedProjects = [{ tier: 1 }];
        const migrated = migrateState(data.state, GAME_VERSION);
        expect(migrated.progress.rosterLimit).toBe(0);
        expect(validateSaveData({ version: GAME_VERSION, state: migrated }).valid).toBe(true);
    });
});

/**
 * ⭐ A save an earlier build of this version wrote still loads: the cycles under their old name, a
 * held mat from the retired arrival fight, a Region with its board, and the Tokens on the mat and
 * every rank kept.
 */
describe('A save an earlier build of this version wrote still loads', () => {
    /** The earlier shape, built by hand the way such a save sits in storage. */
    function oldSave() {
        GameState.initNew();
        const data = JSON.parse(JSON.stringify(GameState.serialize()));
        const s = data.state;
        s.board.tokens = {
            tok_a: { id: 'tok_a', typeId: 'token_oak_forest', x: 400, y: 300, placedAt: 0, usesRemaining: 10, cycleElapsedMs: 0 }
        };
        s.board.arrival = { ids: [], cleared: true, waiting: [] };
        delete s.collection.cyclesByTokenType;
        s.collection.cardUseCounts = { token_oak_forest: 3 };
        s.atlas.regions = {
            region_1: { id: 'region_1', kind: 'starter', ingredients: [], board: null },
            region_2: {
                id: 'region_2', kind: 'settled', biome: { forest: 1 }, ingredients: [],
                board: { tokens: { tok_a: { id: 'tok_a', typeId: 'token_oak_forest' } } }
            }
        };
        s.progress.guildUpgrades = { roster_size: 2 };
        return data;
    }

    it('migrates without complaint and passes the validator, with no cards section required', () => {
        const data = oldSave();
        const migrated = migrateState(data.state, data.version);
        expect(validateSaveData({ version: GAME_VERSION, state: migrated }).errors).toEqual([]);
        expect(migrated).not.toHaveProperty('cards');
        expect(migrated.progress.guildUpgrades).toEqual({ roster_size: 2 });
        expect(migrated.atlas.regions.region_2.biome).toEqual({ forest: 1 });
        expect(migrated.atlas.regions.region_2.board.tokens.tok_a.typeId).toBe('token_oak_forest');
    });

    it('keeps the Tokens on the mat exactly as they were', () => {
        const data = oldSave();
        const migrated = migrateState(data.state, data.version);
        expect(migrated.board.tokens.tok_a).toEqual(data.state.board.tokens.tok_a);
    });

    it('does not mutate the save handed to it', () => {
        const data = oldSave();
        const before = JSON.stringify(data.state);
        const migrated = migrateState(data.state, data.version);
        expect(migrated.collection.cyclesByTokenType).toEqual({ token_oak_forest: 3 });
        expect(migrated.board).not.toHaveProperty('arrival');
        expect(JSON.stringify(data.state)).toBe(before);
    });

    it('loads into a live game', async () => {
        const data = oldSave();
        loadSavedState(migrateState(data.state, data.version));
        expect(GameState.state.board.tokens.tok_a.typeId).toBe('token_oak_forest');
        expect(GameState.state).not.toHaveProperty('cards');
        expect(GameState.serialize().state.collection).not.toHaveProperty('cardUseCounts');
    });
});

/**
 * ⭐ A hero comes back from a save exactly as they went in (test first/252).
 *
 * ⚠ Not here: a live effect (`hero.effects`) reaching the aggregator after a
 * load. That fails today and lands, red first, with its fix.
 */
describe('a hero round-trips through a save (CR3-266)', () => {
    beforeAll(() => {
        registerEffects({
            fixture_effect_rt_plating: {
                id: 'fixture_effect_rt_plating', name: 'Round-trip Plating',
                statements: [{ ...makeStatement(KEYWORD.PROVIDES), payload: { type: EFFECT_TYPES.DODGE, bucket: 'flat', value: 3 } }]
            }
        });
        registerItems({
            fixture_rt_plate: { id: 'fixture_rt_plate', name: 'Round-trip Plate', effects: [{ effectId: 'fixture_effect_rt_plating', scale: 1 }] }
        });
    });

    /** Save the live game and load it back the way a slot does. */
    async function saveAndLoad() {
        const revived = JSON.parse(JSON.stringify(GameState.serialize()));
        loadSavedState(migrateState(revived.state, revived.version));
        return GameState.state;
    }

    function hero(id) {
        const h = generateHero({ name: id });
        h.id = id;
        return h;
    }

    beforeEach(() => {
        GameState.initNew();
    });

    it('keeps the wound timer and the flag colour; drops the old status engine statuses and the retired hero fields', async () => {
        const a = hero('hero_rt_a');
        a.statuses = [{ id: 'poison', stacks: 2, remaining: 3 }, { id: 'well_fed', stacks: 1 }];
        Object.assign(a, { classId: null, traitId: null, createdAt: 0 });
        a.flagColour = FLAG_COLOURS[3];
        const b = hero('hero_rt_b');
        b.status = 'wounded';
        b.woundedRemainingMs = 12345;
        GameState.state.heroes = [a, b];

        const loaded = await saveAndLoad();
        const [la, lb] = loaded.heroes;

        // Statuses ride on `effects` now and end with their fight; an older save's outlasted it.
        expect(la.statuses).toEqual([]);
        for (const field of ['classId', 'traitId', 'createdAt']) expect(la).not.toHaveProperty(field);
        expect(la.flagColour).toBe(FLAG_COLOURS[3]);
        expect(lb.status).toBe('wounded');
        expect(lb.woundedRemainingMs).toBe(12345);
    });

    it('puts carried gear back on the aggregator combat reads', async () => {
        const a = hero('hero_rt_a');
        a.equipment = Array(9).fill(null);
        a.equipment[2] = 'fixture_rt_plate';
        GameState.state.heroes = [a];
        InventoryManager.init();
        InventoryManager.addItem('fixture_rt_plate', 3);

        const loaded = await saveAndLoad();
        const la = loaded.heroes[0];

        expect(la.equipment[2]).toBe('fixture_rt_plate');
        expect(la.aggregator).toBeDefined();
        expect(la.aggregator.query('DODGE')).toBe(3);
    });
});
