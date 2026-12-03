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
import { worldTables } from '../config/registries/worldTablesRegistry.js';

/**
 * The new ground's eye-check scene, one click on the QA panel (⚠️ temporary, deleted with the scene once the look
 * is accepted): three places of each kind and one wild odd layout settled for free, the guild staying home.
 */

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: 4242 });
});

afterEach(() => cleanup());

describe('the QA panel\'s new ground scene', () => {
    it('settles three places of each kind and one odd layout, and the guild stays where it is', () => {
        const home = Atlas.activeRegionId();
        const view = render(React.createElement(TestDashboard));
        fireEvent.click(view.getByLabelText('Open QA Dashboard'));
        fireEvent.click(view.container.querySelector('[data-qa-new-ground-scene]'));
        const regions = Atlas.list().map(r => Atlas.getRegion(r.id)).filter(r => r.cellId);
        const kits = worldTables().kits.map(k => k.id);
        const cellOf = (r) => World.currentWorld().cells.find(c => c.id === r.cellId);
        for (const kit of kits) expect(regions.filter(r => cellOf(r).kit === kit && !cellOf(r).wild).length, kit).toBe(3);
        const odd = regions.filter(r => cellOf(r).extreme?.kind === 'layout');
        expect(odd).toHaveLength(1);
        expect(odd[0].terrain.fine).toBeUndefined();
        expect(regions.filter(r => r.terrain.fine)).toHaveLength(3 * kits.length);
        expect(Atlas.activeRegionId()).toBe(home);
    }, 60000);
});
