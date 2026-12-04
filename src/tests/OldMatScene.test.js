// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup, waitFor } from '@testing-library/react';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() }
}));

import { TestDashboard } from '../ui/components/TestDashboard.jsx';
import { SaveManager } from '../systems/core/SaveManager.js';
import { openOldMatGuild } from '../ui/dev/oldMatScene.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import fixtureSave from './fixtures/saveOn12Steps.json';
import sceneSave from '../ui/dev/oldMatSave.json';

/**
 * The wider mat's eye-check scene, one click on the QA panel (⚠️ temporary, deleted with its save once
 * the look is accepted): the game being played is saved, then a guild saved on the 12-step mat is
 * written into the first empty slot and opened there, as "Load as I left it" opens one, and it loads
 * widened. No game is overwritten. Its save is the migration tests' fixture, byte for byte.
 */

const FIXTURE = JSON.stringify(fixtureSave);
const SCENE_SAVE = JSON.stringify(sceneSave);

let written;
beforeEach(() => {
    written = [];
    vi.spyOn(SaveManager, 'restoreAndReload').mockImplementation(async (slot, json) => {
        written.push({ slot, json });
        return true;
    });
    vi.spyOn(SaveManager, 'saveAndConfirm').mockResolvedValue(true);
});
afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
});

describe('the QA panel\'s wider mat scene', () => {
    it('its save is the fixture the widening is tested on', () => {
        expect(JSON.parse(SCENE_SAVE)).toEqual(JSON.parse(FIXTURE));
        expect(JSON.parse(SCENE_SAVE).state.meta.matSteps).toBeUndefined();
    });

    it('opens the guild in the first empty slot, after saving the game being played', async () => {
        vi.spyOn(SaveManager, 'hasSlot').mockImplementation((i) => i === 0);
        vi.spyOn(SaveManager, 'getCurrentSlot').mockReturnValue(0);
        const view = render(React.createElement(TestDashboard));
        fireEvent.click(view.getByLabelText('Open QA Dashboard'));
        fireEvent.click(view.container.querySelector('[data-qa-old-mat-scene]'));
        await waitFor(() => expect(written).toHaveLength(1));
        expect(SaveManager.saveAndConfirm).toHaveBeenCalledTimes(1);
        expect(written[0].slot).toBe(1);
        const data = JSON.parse(written[0].json);
        expect(data).toEqual(JSON.parse(FIXTURE));
        // As it loads, it is widened.
        expect(migrateState(data.state, data.version).meta.matSteps).toBe(13);
    });

    it('with every slot full, it writes nothing and says why', async () => {
        vi.spyOn(SaveManager, 'hasSlot').mockReturnValue(true);
        const r = await openOldMatGuild();
        expect(r.ok).toBe(false);
        expect(r.error).toMatch(/slot/);
        expect(written).toHaveLength(0);
    });

    it('a game that cannot be saved first is not left: nothing is written', async () => {
        vi.spyOn(SaveManager, 'hasSlot').mockReturnValue(false);
        vi.spyOn(SaveManager, 'getCurrentSlot').mockReturnValue(2);
        SaveManager.saveAndConfirm.mockResolvedValue(false);
        const r = await openOldMatGuild();
        expect(r.ok).toBe(false);
        expect(written).toHaveLength(0);
    });
});
