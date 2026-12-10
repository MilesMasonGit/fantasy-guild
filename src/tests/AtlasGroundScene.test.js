// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() }
}));

import { TestDashboard } from '../ui/components/TestDashboard.jsx';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as World from '../systems/world/World.js';
import { cellId } from '../systems/world/hex.js';
import { STRICT_RINGS } from '../config/worldTablesShape.js';
import { resetMatTuning } from '../config/matTuning.js';
import { groundCells } from '../ui/components/atlas/worldView.js';
import { landOf } from '../ui/components/atlas/worldPicture.js';

vi.setConfig({ testTimeout: 120000 });

/**
 * The Atlas ground's eye-check scene, one button on the QA panel (⚠️ temporary, deleted with the
 * scene once the look is accepted): each press settles for free the next place out along one line
 * from the Hall, the first press out to ring 4, and each new place, and the places beside it, land
 * on the ground the map painted there before the press.
 */

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});
beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: 4242 });
});
afterEach(() => cleanup());
afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

/** The land the map paints on every cell out to the world's edge, as it stands now. */
function paintedLand() {
    const world = World.currentWorld();
    return new Map(groundCells(world, world.rings, World.shownCellIds(world)).map(g => [cellId(g.q, g.r), landOf(g)]));
}

describe('the QA panel\'s Atlas ground scene', () => {
    it('settles outward one ring a press, each place on the ground the map showed before, the guild staying home', () => {
        const world = World.currentWorld();
        const home = Atlas.activeRegionId();
        const view = render(React.createElement(TestDashboard));
        fireEvent.click(view.getByLabelText('Open QA Dashboard'));
        const press = () => fireEvent.click(view.container.querySelector('[data-qa-atlas-ground-scene]'));

        const rings = [STRICT_RINGS + 1, ...Array.from({ length: world.rings - STRICT_RINGS - 1 }, (_, i) => STRICT_RINGS + 2 + i)];
        for (const ring of rings) {
            const before = paintedLand();
            const madeBefore = new Set(world.cells.map(c => c.id));
            press();
            for (let n = 1; n <= ring; n++) expect(World.regionIdOfCell(cellId(n, 0)), `${n},0`).toBeTruthy();
            expect(World.regionIdOfCell(cellId(ring + 1, 0))).toBeFalsy();
            // The places beside it come into sight, made now, except at the world's edge, where none lie past it.
            const made = world.cells.filter(c => !madeBefore.has(c.id));
            if (ring < world.rings) expect(made.length, `ring ${ring}`).toBeGreaterThan(0);
            for (const cell of world.cells) expect(landOf(cell), cell.id).toBe(before.get(cell.id));
            expect(view.getByRole('status').textContent).toMatch(new RegExp(`out to ring ${ring}`));
        }
        expect(Atlas.activeRegionId()).toBe(home);
        press();
        expect(view.getByRole('status').textContent).toMatch(/Every place on the line is settled/);
    });
});
