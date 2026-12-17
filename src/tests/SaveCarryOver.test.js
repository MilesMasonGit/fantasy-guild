// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as SlotHelper from '../systems/core/SaveSlotHelper.js';
import * as NotificationSystem from '../systems/core/NotificationSystem.js';
import { GameState } from '../state/GameState.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import { resetMatTuning } from '../config/matTuning.js';
import { bankedSaves } from './fixtures/saveBank.js';
import { fieldsToFarmland } from '../systems/core/fieldsToFarmland.js';

/**
 * ⭐ The carry-over rig, end to end, as the game will run it once the owner turns the switch off at
 * the first public version: here it is off (`SaveSteps.js` mocked), with a made-up history of two
 * versions before this one. In 0.0.1 the guild's name was `meta.title`; in 0.0.2 a hero's health was
 * a plain number. A save of 0.0.1 opens from its slot, the two steps carry it in order, and the game
 * loads exactly the save this version wrote; the older save stays in the slot's backup.
 */

const ran = vi.hoisted(() => []);

vi.mock('../systems/core/SaveSteps.js', async () => {
    const { GAME_VERSION: current } = await import('../state/StateSchema.js');
    return {
        REFUSE_OTHER_VERSIONS: false,
        SAVE_STEPS: [
            {
                from: '0.0.1', to: '0.0.2',
                carry(state) {
                    ran.push('0.0.1');
                    state.meta.guildName = state.meta.title;
                    delete state.meta.title;
                    return state;
                }
            },
            {
                from: '0.0.2', to: current,
                carry(state) {
                    ran.push('0.0.2');
                    for (const hero of state.heroes) hero.hp = { current: hero.hp, max: hero.hp };
                    return state;
                }
            }
        ]
    };
});

const SLOT = 0;
const REFUSED = 'This save is from a previous version and cannot be loaded. Please start a new game.';

class SilentAudio {
    constructor(src = '') { this.src = src; this.paused = true; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

/** This version's banked new game, and the same game as the made-up 0.0.1 build saved it. */
function newGameAndItsOlderSelf() {
    const banked = bankedSaves().find(s => s.version === GAME_VERSION && s.name === 'new_game');
    const older = JSON.parse(banked.text);
    older.version = '0.0.1';
    older.state.meta.version = '0.0.1';
    older.state.meta.title = older.state.meta.guildName;
    delete older.state.meta.guildName;
    for (const hero of older.state.heroes) hero.hp = hero.hp.current;
    return { banked: JSON.parse(banked.text), olderText: JSON.stringify(older) };
}

const stored = (key = SaveManager.getSlotKey(SLOT)) => localStorage.getItem(key);

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    resetMatTuning();
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});

afterEach(() => {
    GameLoop.stop();
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    localStorage.clear();
    ran.length = 0;
});

afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('⭐ with the switch off, a two-step chain carries a made-up older save to this version', () => {
    it('the slot screen offers it as a save to load, not an older version', () => {
        const { olderText } = newGameAndItsOlderSelf();
        localStorage.setItem(SaveManager.getSlotKey(SLOT), olderText);
        expect(SlotHelper.getSlotInfo(SLOT)).toMatchObject({ version: '0.0.1', outdated: false });
    });

    it('it loads through both steps in order, and the game holds the save this version wrote', async () => {
        const { banked, olderText } = newGameAndItsOlderSelf();
        vi.spyOn(Date, 'now').mockReturnValue(banked.savedAt);
        localStorage.setItem(SaveManager.getSlotKey(SLOT), olderText);
        GameState.initNew();

        expect(await EngineBootstrap.startSlot(SLOT, { catchUp: false })).toBe(true);
        GameLoop.stop();
        expect(ran).toEqual(['0.0.1', '0.0.2']);
        expect(GameState.state.meta).toMatchObject({ guildName: 'The Lantern Company', version: GAME_VERSION });
        expect(GameState.state.meta).not.toHaveProperty('title');
        for (const hero of GameState.state.heroes) expect(hero.hp).toEqual(expect.objectContaining({ current: expect.any(Number), max: expect.any(Number) }));

        // Saved again: this version's save, byte for byte the one it wrote itself (its Field on
        // Farmland once the content plants); the older save is the slot's backup, as the save it
        // replaced always is.
        expect(SaveManager.save(false)).toBe(true);
        expect(JSON.parse(stored())).toEqual({ ...banked, state: fieldsToFarmland(banked.state) });
        expect(stored(SlotHelper.getBackupKey(SLOT))).toBe(olderText);
        vi.mocked(Date.now).mockRestore();
    });

    it('a version no step starts from is still refused, and left as it was', async () => {
        const { olderText } = newGameAndItsOlderSelf();
        const unknown = olderText.replaceAll('"0.0.1"', '"0.0.0"');
        localStorage.setItem(SaveManager.getSlotKey(SLOT), unknown);
        NotificationSystem.dismissAll();

        expect(SlotHelper.getSlotInfo(SLOT)).toMatchObject({ version: '0.0.0', outdated: true });
        expect(await EngineBootstrap.startSlot(SLOT, { catchUp: false })).toBe(false);
        expect(NotificationSystem.getQueue().map(n => n.message)).toContain(REFUSED);
        expect(stored()).toBe(unknown);
        expect(ran).toEqual([]);
    });
});
