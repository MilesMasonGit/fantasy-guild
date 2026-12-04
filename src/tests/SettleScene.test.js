// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() }
}));

import { TestDashboard } from '../ui/components/TestDashboard.jsx';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Camps from '../systems/board/Camps.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { CELL_STATE } from '../systems/world/frontier.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../config/registries/enemyProfile.js';

/**
 * The no-arrival-fight eye-check's scene, one click on the QA panel (⚠️ temporary, deleted with the scene once the
 * look is accepted): every open ring-1 place's price met, nothing settled; the player settles one from the World Map.
 */

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: 4242 });
});

afterEach(() => cleanup());

describe('the QA panel\'s settle scene', () => {
    // Rewritten when new places began to open grown: the only enemies are its camps' own.
    it('meets every ring-1 place\'s price and settles nothing; each then settles with no arrival enemies', () => {
        const home = Atlas.activeRegionId();
        const view = render(React.createElement(TestDashboard));
        fireEvent.click(view.getByLabelText('Open QA Dashboard'));
        fireEvent.click(view.container.querySelector('[data-qa-settle-scene]'));
        expect(Atlas.activeRegionId()).toBe(home);
        const states = World.cellStatesNow();
        const ringOne = World.currentWorld().cells.filter(c => c.ring === 1 && states.get(c.id) === CELL_STATE.FRONTIER);
        expect(ringOne.length).toBeGreaterThan(0);
        for (const cell of ringOne) expect(World.priceOf(cell).met, cell.id).toBe(true);
        const result = World.settleCell(ringOne[0].id);
        expect(result.success, result.reason).toBe(true);
        const camps = new Set(BoardState.tokens().filter(t => Camps.isEnemyCamp(t)).map(t => t.id));
        const strays = BoardState.tokens().filter(t => isEnemyDef(getTokenType(t.typeId)) && !camps.has(t.tether));
        expect(strays).toEqual([]);
        expect(GameState.state.board.arrival).toBeUndefined();
    });
});
