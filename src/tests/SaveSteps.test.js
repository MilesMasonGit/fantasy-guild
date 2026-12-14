// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { GAME_VERSION } from '../state/StateSchema.js';
import { REFUSE_OTHER_VERSIONS, SAVE_STEPS } from '../systems/core/SaveSteps.js';
import {
    IncompatibleSaveError, carryForward, migrateState, opensVersion, stepProblems, stepsFrom
} from '../systems/core/SaveMigration.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import * as NotificationSystem from '../systems/core/NotificationSystem.js';
import { bankedSaves } from './fixtures/saveBank.js';

/**
 * ⭐ The version steps and the owner's switch (`SaveSteps.js`). Steps carry a save of an older
 * version to this one, in order, as it loads; while the switch is on, the game refuses a save of
 * any other version whatever steps there are. The steps here are made up: the game has none yet.
 */

const OLDER = '0.0.1';
const OLD = '0.0.2';
const REFUSED = 'This save is from a previous version and cannot be loaded. Please start a new game.';

/** Two made-up steps, `OLDER` to `OLD` to this version, writing each version they ran from into `ran`. */
function twoSteps(ran = []) {
    return [
        { from: OLDER, to: OLD, carry(state) { ran.push(OLDER); state.meta.guildName = state.meta.title; delete state.meta.title; return state; } },
        { from: OLD, to: GAME_VERSION, carry(state) { ran.push(OLD); state.progress.coins = state.progress.gold; delete state.progress.gold; return state; } }
    ];
}

/** A state as a made-up `OLDER` build saved it. */
const olderState = () => ({ meta: { version: OLDER, title: 'The Old Guard' }, heroes: [], progress: { gold: 12 } });

const thisVersionsNewGame = () => bankedSaves().find(s => s.version === GAME_VERSION && s.name === 'new_game');

/** Every localStorage key and its text, to prove a refusal wrote nothing. */
const storage = () => Object.fromEntries(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]));

describe('⭐ the owner\'s switch is on: a save of another version is refused in the game', () => {
    beforeEach(() => {
        localStorage.clear();
        NotificationSystem.dismissAll();
    });
    afterEach(() => {
        GameLoop.stop();
        if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
        SaveManager.autoSaveTimer = null;
        SaveManager.currentSlot = null;
        localStorage.clear();
    });

    it('is one named constant, on until the first public version', () => {
        expect(REFUSE_OTHER_VERSIONS, 'The switch in src/systems/core/SaveSteps.js is off: saves of older versions now carry over. '
            + 'Only the owner turns it off, at the first public version; then this test changes with it.').toBe(true);
    });

    it('refuses even a version the steps would carry; with the switch off the same save is carried', () => {
        const steps = twoSteps();
        expect(stepProblems(steps)).toEqual([]);
        expect(opensVersion(OLD, { steps })).toBe(false);
        expect(() => migrateState(olderState(), OLDER, { steps })).toThrow(IncompatibleSaveError);

        expect(opensVersion(OLD, { refuse: false, steps })).toBe(true);
        const carried = migrateState(olderState(), OLDER, { refuse: false, steps });
        expect(carried.meta).toMatchObject({ guildName: 'The Old Guard', version: GAME_VERSION });
        expect(carried.progress.coins).toBe(12);
    });

    it('a real save of this game, marked as an older version, is refused at its slot and left as it was', async () => {
        const save = JSON.parse(thisVersionsNewGame().text);
        save.version = OLD;
        save.state.meta.version = OLD;
        localStorage.setItem(SaveManager.getSlotKey(0), JSON.stringify(save));
        const before = storage();

        expect(SaveManager.getSlotInfo(0)).toMatchObject({ outdated: true, version: OLD });
        expect(await EngineBootstrap.startSlot(0, { catchUp: false })).toBe(false);
        expect(NotificationSystem.getQueue().map(n => n.message)).toContain(REFUSED);
        expect(storage()).toEqual(before);
        expect(SaveManager.currentSlot).toBeNull();
    });

    it('this game\'s own version always opens', () => {
        expect(opensVersion(GAME_VERSION)).toBe(true);
        expect(opensVersion(GAME_VERSION, { refuse: true, steps: [] })).toBe(true);
    });
});

describe('⭐ the version steps', () => {
    it('the game\'s own steps are sound: each leads on to this version', () => {
        expect(stepProblems(SAVE_STEPS)).toEqual([]);
    });

    it('run in order, oldest first, each stamping its version, whatever order the list is written in', () => {
        const ran = [];
        const steps = twoSteps(ran).reverse();
        expect(stepsFrom(OLDER, { steps }).map(s => s.from)).toEqual([OLDER, OLD]);
        const carried = carryForward(olderState(), OLDER, { steps });
        expect(ran).toEqual([OLDER, OLD]);
        expect(carried).toEqual({ meta: { version: GAME_VERSION, guildName: 'The Old Guard' }, heroes: [], progress: { coins: 12 } });
    });

    it('a save part-way along the chain runs only the steps after it', () => {
        const ran = [];
        const carried = carryForward({ meta: { version: OLD, guildName: 'Midway' }, progress: { gold: 3 } }, OLD, { steps: twoSteps(ran) });
        expect(ran).toEqual([OLD]);
        expect(carried).toEqual({ meta: { version: GAME_VERSION, guildName: 'Midway' }, progress: { coins: 3 } });
    });

    it('a step may change its copy in place and return nothing', () => {
        const steps = [{ from: OLD, to: GAME_VERSION, carry(state) { state.progress.coins = state.progress.gold; delete state.progress.gold; } }];
        expect(carryForward({ meta: { version: OLD }, progress: { gold: 5 } }, OLD, { steps }))
            .toEqual({ meta: { version: GAME_VERSION }, progress: { coins: 5 } });
    });

    it('leave the state read from the slot as it was: the steps work on a copy', () => {
        const state = olderState();
        const before = structuredClone(state);
        carryForward(state, OLDER, { steps: twoSteps() });
        expect(state).toEqual(before);
    });

    it('run nothing for a save of this version: the same object comes back', () => {
        const ran = [];
        const state = { meta: { version: GAME_VERSION } };
        expect(carryForward(state, GAME_VERSION, { steps: twoSteps(ran) })).toBe(state);
        expect(ran).toEqual([]);
    });

    it('refuse a version no step starts from, and one newer than the game', () => {
        const steps = twoSteps();
        for (const version of ['0.0.0', '99.0.0', undefined]) {
            expect(stepsFrom(version, { steps })).toBeNull();
            expect(opensVersion(version, { refuse: false, steps })).toBe(false);
            expect(() => carryForward(olderState(), version, { steps })).toThrow(IncompatibleSaveError);
        }
    });

    it('a ring of steps that never reaches this version is refused, not followed for ever', () => {
        const steps = [
            { from: 'a', to: 'b', carry: s => s },
            { from: 'b', to: 'a', carry: s => s }
        ];
        expect(stepsFrom('a', { steps })).toBeNull();
        expect(stepProblems(steps)).toEqual([
            'the step from a to b does not lead on to this game\'s version, ' + GAME_VERSION,
            'the step from b to a does not lead on to this game\'s version, ' + GAME_VERSION
        ]);
    });

    it('say what is wrong with a broken list: a missing carry, two steps from one version, a step from this version', () => {
        const ok = (from, to) => ({ from, to, carry: s => s });
        expect(stepProblems([{ from: OLD, to: GAME_VERSION }])).toEqual([
            `the step from ${OLD} to ${GAME_VERSION} needs a from and a to version and a carry function`
        ]);
        expect(stepProblems([ok(OLD, GAME_VERSION), ok(OLD, GAME_VERSION)])).toEqual([`two steps start at ${OLD}`]);
        expect(stepProblems([ok(OLD, GAME_VERSION), ok(GAME_VERSION, '9.9.9')])).toEqual([
            `the step from ${GAME_VERSION} to 9.9.9 starts at this game's version: move GAME_VERSION to 9.9.9`
        ]);
    });
});
