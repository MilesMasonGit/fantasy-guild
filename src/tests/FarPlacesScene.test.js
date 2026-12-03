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
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { neighbours, cellId, parseCellId, ringOf } from '../systems/world/hex.js';
import { STRICT_RINGS } from '../config/worldTablesShape.js';
import { worldView } from '../ui/components/atlas/worldView.js';

vi.setConfig({ testTimeout: 120000 });

/**
 * The far places' eye-check scene, one click on the QA panel (⚠️ temporary, deleted with the scene
 * once the look is accepted): the ring stars out to ring 5 lit, a path settled for free out to
 * ring 4, the guild staying home; the map then shows past ring 3 only that place and its neighbours.
 */

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: 4242 });
});

afterEach(() => cleanup());

describe('the QA panel\'s far places scene', () => {
    it('settles a path out to ring 4, lights rings 2 to 5, and past ring 3 the map shows only that place and its neighbours', () => {
        const home = Atlas.activeRegionId();
        const view = render(React.createElement(TestDashboard));
        fireEvent.click(view.getByLabelText('Open QA Dashboard'));
        fireEvent.click(view.container.querySelector('[data-qa-far-places-scene]'));
        const far = `${STRICT_RINGS + 1},0`;
        const settled = ['0,0', '1,0', '2,0', '3,0', far];
        for (const id of settled.slice(1)) expect(World.regionIdOfCell(id), id).toBeTruthy();
        for (let ring = 2; ring <= STRICT_RINGS + 2; ring++) expect(World.ringLockOf({ ring }), String(ring)).toBeNull();
        expect(World.ringLockOf({ ring: STRICT_RINGS + 3 })).not.toBeNull();
        expect(Atlas.activeRegionId()).toBe(home);

        const shownFar = worldView().cells.filter(c => c.ring > STRICT_RINGS).map(c => c.id).sort();
        const expected = new Set();
        for (const id of settled) {
            if (ringOf(parseCellId(id)) > STRICT_RINGS) expected.add(id);
            for (const n of neighbours(parseCellId(id))) {
                const ring = ringOf(n);
                if (ring > STRICT_RINGS && ring <= STRICT_RINGS + 2) expected.add(cellId(n.q, n.r));
            }
        }
        expect(shownFar).toEqual([...expected].sort());
        expect(World.currentWorld().cells.filter(c => c.ring > STRICT_RINGS).map(c => c.id).sort()).toEqual(shownFar);
        expect(shownFar.some(id => ringOf(parseCellId(id)) === STRICT_RINGS + 2)).toBe(true);
        // A second press takes the next side.
        fireEvent.click(view.container.querySelector('[data-qa-far-places-scene]'));
        expect(World.regionIdOfCell(`${STRICT_RINGS + 1},-${STRICT_RINGS + 1}`)).toBeTruthy();
    });
});
