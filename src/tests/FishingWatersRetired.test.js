// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as StarterCamp from '../systems/atlas/StarterCamp.js';
import { DatabaseManager } from '../config/DatabaseManager.js';
import { getTokenType, getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { RETIRED_WATER_TOKENS } from '../config/registries/fishingSpots.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { regionBoard } from '../systems/atlas/Cartography.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * ⭐ The fixed waters retire (brief 850 F1, plan points 8 and 16): water is ground and fish come
 * from spots that come and go, so the Coast, River, Lake and Bog Pool Tokens are gone from the
 * game, whatever `data/` still holds. Nothing places one (a new game, a settled place, the QA panel
 * all read the registry).
 */

const SLOT = 0;
const OLD_WATERS = ['token_coast', 'token_river', 'token_lake', 'token_bog_pool'];

const watersIn = (board) => Object.values(board?.tokens || {}).filter(t => OLD_WATERS.includes(t?.typeId));

beforeEach(() => localStorage.clear());

afterEach(() => {
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    localStorage.clear();
});

describe('⭐ the fixed waters are gone from the game', () => {
    it('the list is the Coast, River, Lake and Bog Pool', () => {
        expect([...RETIRED_WATER_TOKENS]).toEqual(OLD_WATERS);
    });

    it('none is a Token type, though the shipped data may still hold them', () => {
        const shipped = Object.values(DatabaseManager.tokenFilesSingle || {}).flatMap(m => Object.keys(m.default || m));
        for (const id of OLD_WATERS) {
            expect(getTokenType(id), id).toBeNull();
            expect(Object.keys(getAllTokenTypes())).not.toContain(id);
        }
        // Proof the registry is doing the dropping, while the content pack has not landed yet.
        if (shipped.includes('token_coast')) expect(getTokenType('token_coast')).toBeNull();
    });

    it('a new game\'s Starter Camp opens without them', () => {
        SaveManager.newGame(SLOT);
        expect(watersIn(GameState.state.board)).toEqual([]);
        const laid = StarterCamp.placementsOf().map(p => p.typeId).filter(id => OLD_WATERS.includes(id));
        // Whatever the camp's file still names, none stands on the mat.
        expect(BoardState.tokens().filter(t => laid.includes(t.typeId))).toEqual([]);
    });
});

describe('⭐ no world puts one on a map', () => {
    it('the world tables the game reads name none as an origin or a key, whatever the file says', () => {
        const tables = worldTables();
        const named = tables.lines.flatMap(line => Object.values(line.origins).flat().map(o => o.id));
        const keys = Object.values(tables.keys || {}).flat();
        expect(named.length).toBeGreaterThan(0);
        expect([...named, ...keys].filter(id => OLD_WATERS.includes(id))).toEqual([]);
    });

    it('a cell an older world wrote with one settles without it', () => {
        const board = regionBoard({ nodes: [
            { typeId: 'token_oak_tree', x: 300, y: 300 },
            { typeId: 'token_river', x: 600, y: 300 },
            { typeId: 'token_copper_ore_vein', x: 900, y: 300 }
        ] }, 'region_9');
        expect(Object.values(board.tokens).map(t => t.typeId)).toEqual(['token_oak_tree', 'token_copper_ore_vein']);
    });

    it('a Token after one keeps its place in the layout as its id, and the map ties nothing', () => {
        const board = regionBoard({ nodes: [
            { typeId: 'token_river', x: 600, y: 300 },
            { typeId: 'token_oak_forest', x: 300, y: 300 }
        ] }, 'region_9');
        const all = Object.values(board.tokens);
        expect(all.map(t => t.id)).toEqual(['tok_region_9_1']);
        expect('tether' in all[0]).toBe(false);
    });
});
