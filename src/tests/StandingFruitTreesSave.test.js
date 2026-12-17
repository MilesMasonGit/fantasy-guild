// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import { resetMatTuning } from '../config/matTuning.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { respawnOf } from '../config/registries/tokenConstants.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as Respawn from '../systems/board/Respawn.js';
import * as Charges from '../systems/board/Charges.js';
import { bankedSaves } from './fixtures/saveBank.js';

/**
 * ⭐ A real save: the banked late guild holds a Region whose map laid a Cherry Tree before Cherry
 * Trees had an Orchard. Loaded, travelled to and picked Bare, it comes back after its rest, whatever
 * the content says of Cherry Orchards now.
 */

const SLOT = 0;

class SilentAudio {
    constructor(src = '') { this.src = src; this.paused = true; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

/** The banked save's Regions with a fruit tree their map laid and no grove tied: `[regionId, tokenId]`. */
function untiedFruitTrees(state) {
    const out = [];
    for (const [regionId, region] of Object.entries(state.atlas?.regions || {})) {
        for (const t of Object.values(region?.board?.tokens || {})) {
            if (t.fixture && !('tether' in t) && respawnOf(getTokenType(t.typeId))?.mode === 'refill' && /tree/.test(t.typeId)) out.push([regionId, t.id]);
        }
    }
    return out;
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    resetMatTuning();
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});

afterAll(() => {
    GameLoop.stop();
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('⭐ the banked late guild: a fruit tree its Region\'s map laid untied keeps coming back', () => {
    it('travelled to and picked Bare, it fruits again after its rest', async () => {
        const banked = bankedSaves().find(s => s.version === GAME_VERSION && s.name === 'late_guild');
        expect(banked).toBeTruthy();
        const { state, savedAt } = JSON.parse(banked.text);
        const [[regionId, treeId] = []] = untiedFruitTrees(state);
        expect(treeId, 'the banked late guild holds a Region with a fruit tree its map laid untied').toBeTruthy();

        vi.spyOn(Date, 'now').mockReturnValue(savedAt);
        localStorage.clear();
        localStorage.setItem(SaveManager.getSlotKey(SLOT), banked.text);
        GameState.initNew();
        expect(await EngineBootstrap.startSlot(SLOT, { catchUp: false })).toBe(true);
        GameLoop.stop();
        expect(Atlas.travel(regionId, { save: false }).success).toBe(true);

        const tree = BoardState.getTokenById(treeId);
        expect(tree?.fixture).toBeTruthy();
        expect('tether' in tree).toBe(false);
        Charges.applyDelta(tree, -(tree.usesRemaining || 0));
        expect(Respawn.isResting(tree)).toBe(true);
        // Its rest runs out and it fruits again (the guild's pickers may pick it Bare again at once).
        const restMs = Respawn.restMsOf(tree);
        let fruited = false;
        for (let t = 0; t < restMs + 2000 && !fruited; t += 250) {
            BoardRunner.tick(250);
            fruited = BoardState.getTokenById(treeId)?.usesRemaining > 0;
        }
        expect(fruited, `${tree.typeId} is still Bare after its ${restMs} ms rest`).toBe(true);
        vi.mocked(Date.now).mockRestore();
    });
});
