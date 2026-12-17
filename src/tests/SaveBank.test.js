// @vitest-environment jsdom
import process from 'node:process';
import { describe, it, expect, beforeAll, afterEach, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { GAME_VERSION, INITIAL_STATE, createRegionRecord } from '../state/StateSchema.js';
import { carryForward, migrateState, opensVersion } from '../systems/core/SaveMigration.js';
import { REFUSE_OTHER_VERSIONS } from '../systems/core/SaveSteps.js';
import { followRenames } from '../systems/core/followRenames.js';
import { fieldsToFarmland } from '../systems/core/fieldsToFarmland.js';
import * as CatchUp from '../systems/core/CatchUp.js';
import * as NotificationSystem from '../systems/core/NotificationSystem.js';
import { resetMatTuning } from '../config/matTuning.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { BANKED_NAMES, bankedSaves, hasThisVersion, makeBank, writeBank } from './fixtures/saveBank.js';

// Hero ids are random in the game (nanoid draws from the system, not the seeded `Math.random`):
// counted here, so the bank made again from the same code and content is the same file.
vi.mock('nanoid', () => {
    let next = 0;
    return { nanoid: (size = 21) => `bank${String(next++).padStart(Math.max(1, size - 4), '0')}` };
});

/**
 * ⭐ The save bank: real saves of each version (a new game, an hour in, a big late guild), made
 * through the engine as a player makes them (`fixtures/saveBank.js`). Every one must still open in
 * this game, load, hold everything it held, play, save and load again. A banked save of an older
 * version is carried by the version steps (`SaveSteps.js`), with the owner's switch off as it will be
 * from the first public version; a save of this version loads as the game loads it.
 *
 * `FG_BANK_SAVES=1` makes this version's saves instead and writes them (`node scripts/bankSaves.mjs`).
 */

const WRITE = !!process.env.FG_BANK_SAVES;
const SLOT = 0;
const MINUTE_STEPS = 60;

/**
 * Values a load works out again rather than trusting the save (ARCHITECTURE §4.5), so content and
 * balance changes move them: `(path, value saved) => true` to pass them over.
 */
const DERIVED = [
    (at) => /^heroes\.\d+\.hp\.max$/.test(at),
    (at) => /^progress\.rosterLimit$/.test(at),
    (at) => /^inventory\.(maxSlots|maxTabs)$/.test(at),
    // A fight is started again after a load, from its enemy's kept health: until then the hero is idle.
    (at, was) => /^heroes\.\d+\.status$/.test(at) && was === 'combat'
];

/** The Bank's reason to refuse an item, by the problem banner that says it (`routing.js`). */
const REFUSED_BY_BANNER = Object.freeze({ bankFull: 'slots', stackFull: 'stack' });

/**
 * The save's kept banners as the loaded game reads them again: a Bank-full or stack-full banner
 * keeps only the items the Bank still refuses, and goes once none is left, as the game settles them
 * on load. ⚠️ Content deleted since the save no longer takes a Bank slot, so a Bank banked full can
 * have room after a load; any other banner must come back as it was.
 */
function settledBanners(state) {
    const banners = state?.ui?.banners;
    if (!Array.isArray(banners)) return state;
    state.ui.banners = banners.flatMap((b) => {
        const reason = REFUSED_BY_BANNER[b?.kind];
        const ids = b?.parts?.itemIds;
        if (!reason || !Array.isArray(ids)) return [b];
        const keep = ids.map((id) => InventoryManager.refusalOf(id) === reason);
        if (keep.every(Boolean)) return [b];
        if (!keep.some(Boolean)) return [];
        const items = Array.isArray(b.parts.items) ? b.parts.items.filter((_, i) => keep[i]) : b.parts.items;
        return [{ ...b, parts: { ...b.parts, items, itemIds: ids.filter((_, i) => keep[i]) } }];
    });
    return state;
}

class SilentAudio {
    constructor(src = '') { this.src = src; this.paused = true; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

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
    SaveManager.resumeSaving();
    CatchUp.forgetUndo();
    localStorage.clear();
    sessionStorage.clear();
});

afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

/** What a developer whose change broke a banked save does next, by where the game stands. */
function whatToDo() {
    return REFUSE_OTHER_VERSIONS
        ? [
            'What to do. Saves do not carry over yet (REFUSE_OTHER_VERSIONS is on in src/systems/core/SaveSteps.js):',
            '- if your change was not meant to change saves, this is a bug: fix it, so a save loads as it did;',
            '- if it reshapes saves on purpose, either keep them working (move GAME_VERSION in src/state/StateSchema.js and add a step to SAVE_STEPS',
            '  that carries the old shape to the new), or break them: move GAME_VERSION, delete src/tests/fixtures/saveBank/<the old version>/,',
            '  run `node scripts/bankSaves.mjs`, and say in your report that saves of the old version no longer load.'
        ].join('\n')
        : [
            'What to do. Saves carry over now (REFUSE_OTHER_VERSIONS is off in src/systems/core/SaveSteps.js):',
            '- if your change was not meant to change saves, this is a bug: fix it, so a save loads as it did;',
            '- if it reshapes saves on purpose: move GAME_VERSION in src/state/StateSchema.js, add one step to SAVE_STEPS from the version',
            '  before, and run `node scripts/bankSaves.mjs` to bank the new version beside the old. Never re-bank or delete a released version.'
        ].join('\n');
}

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const show = (v) => (v === undefined ? 'missing' : JSON.stringify(v)?.slice(0, 80));

/**
 * Every value `was` holds that `now` lost or changed, as `path: was …, now …` lines (at most 30).
 * What `now` holds beyond it is no loss: a field a newer build adds, filled in on load, or entries
 * added at the end of a list (a starter tool authored since, given on load).
 */
function changesFrom(was, now, at = '', out = []) {
    if (out.length >= 30 || DERIVED.some(derived => derived(at, was))) return out;
    if (isObject(was)) {
        if (!isObject(now)) out.push(`${at}: was an object, now ${show(now)}`);
        else for (const key of Object.keys(was)) changesFrom(was[key], now[key], at ? `${at}.${key}` : key, out);
    } else if (Array.isArray(was)) {
        if (!Array.isArray(now)) out.push(`${at}: was a list, now ${show(now)}`);
        else {
            if (now.length < was.length) out.push(`${at}: held ${was.length} entries, now ${now.length}`);
            for (let i = 0; i < Math.min(was.length, now.length); i++) changesFrom(was[i], now[i], `${at}.${i}`, out);
        }
    } else if (!Object.is(was, now)) {
        out.push(`${at}: was ${show(was)}, now ${show(now)}`);
    }
    return out;
}

/**
 * Fields the save holds that `StateSchema.js` does not declare: two levels deep, as the load fills
 * them in, and each Region's record. Such a field is one the game no longer reads (renamed or retired
 * without a step), or one it writes without declaring it.
 */
function undeclaredIn(state) {
    const out = [];
    for (const [section, value] of Object.entries(state)) {
        if (section.startsWith('_')) continue;
        if (!(section in INITIAL_STATE)) { out.push(section); continue; }
        const declared = INITIAL_STATE[section];
        if (!isObject(declared) || !isObject(value)) continue;
        for (const field of Object.keys(value)) {
            const at = `${section}.${field}`;
            if (!field.startsWith('_') && !(field in declared)) out.push(at);
        }
    }
    const record = createRegionRecord();
    for (const [id, region] of Object.entries(state.atlas?.regions || {})) {
        for (const field of Object.keys(region || {})) {
            if (!(field in record)) out.push(`atlas.regions.${id}.${field}`);
        }
    }
    return out;
}

/**
 * Every `console.error` while `fn` runs, as text, and `fn`'s result. ⚠️ Watched, not replaced: the
 * setup's check that no event subscriber threw reads the same calls.
 */
async function withErrors(fn) {
    const spy = vi.spyOn(console, 'error');
    try {
        const result = await fn();
        return { result, errors: spy.mock.calls.map(args => args.map(a => (a instanceof Error ? a.message : String(a))).join(' ')) };
    } finally {
        spy.mockRestore();
    }
}

/**
 * Open slot 0 holding `text` as the slot screen does, the clock standing at `savedAt` so nothing is
 * caught up and the next save is dated as this one. A save of another version opens with the owner's
 * switch off: the rig is tested whatever the switch says.
 */
async function openSlot(text, { version, savedAt }) {
    vi.spyOn(Date, 'now').mockReturnValue(savedAt);
    localStorage.clear();
    localStorage.setItem(SaveManager.getSlotKey(SLOT), text);
    GameState.initNew();
    NotificationSystem.dismissAll();
    const rig = version === GAME_VERSION ? null
        : vi.spyOn(SaveManager, 'migrateState').mockImplementation((state, v) => migrateState(state, v, { refuse: false }));
    try {
        const { result, errors } = await withErrors(() => EngineBootstrap.startSlot(SLOT, { catchUp: false }));
        GameLoop.stop();
        const said = NotificationSystem.getQueue().map(n => n.message);
        return { opened: result === true, errors: [...said, ...errors] };
    } finally {
        rig?.mockRestore();
    }
}

describe.runIf(WRITE)('banking this version\'s saves (FG_BANK_SAVES)', () => {
    it(`makes ${BANKED_NAMES.join(', ')} through the engine and writes them`, async () => {
        const saves = await makeBank();
        const files = writeBank(saves);
        expect(files).toHaveLength(BANKED_NAMES.length);
        for (const text of Object.values(saves)) expect(JSON.parse(text).version).toBe(GAME_VERSION);
    }, 600_000);
});

describe.skipIf(WRITE)('⭐ the save bank: every banked save still opens, loads, holds what it held and saves again', () => {
    const saves = bankedSaves();

    it(`holds ${BANKED_NAMES.join(', ')} of this game's version, ${GAME_VERSION}`, () => {
        expect(hasThisVersion(saves), [
            `The save bank has no ${BANKED_NAMES.join(', ')} of this game's version, ${GAME_VERSION} (src/tests/fixtures/saveBank/).`,
            'Run `node scripts/bankSaves.mjs` to bank them, and keep every older version\'s folder that saves carry over from.'
        ].join('\n')).toBe(true);
    });

    for (const save of saves) {
        it(`${save.version}/${save.name}`, async () => {
            const where = `The banked save ${save.version}/${save.name} (src/tests/fixtures/saveBank/${save.version}/${save.name}.json)`;
            const banked = JSON.parse(save.text);
            const { version, savedAt } = banked;
            expect(version, `${where} names version ${version}, but sits in the folder of ${save.version}.`).toBe(save.version);

            // Opens: this version, or one the steps carry to it.
            expect(opensVersion(version, { refuse: false }),
                `${where} is of version ${version}, and no version steps carry it to this game's ${GAME_VERSION}.\n${whatToDo()}`).toBe(true);

            // Loads through the slot.
            const first = await openSlot(save.text, { version, savedAt });
            expect(first.opened, `${where} no longer loads:\n  ${first.errors.join('\n  ')}\n${whatToDo()}`).toBe(true);

            // Holds what it held: saved again at once, nothing it held is lost or changed, apart from
            // what the steps carry, what the CMS has renamed since, an old Field the content now
            // plants on Farmland and the problem banners the load settles; and nothing it holds has
            // become a field this game no longer declares.
            expect(SaveManager.save(false)).toBe(true);
            const resaved = localStorage.getItem(SaveManager.getSlotKey(SLOT));
            const expected = settledBanners(fieldsToFarmland(followRenames(carryForward(structuredClone(banked.state), version))));
            const lost = changesFrom(expected, JSON.parse(resaved).state);
            expect(lost, `${where} loads, but loading and saving it again lost or changed what it held:\n  ${lost.join('\n  ')}\n${whatToDo()}`).toEqual([]);
            const undeclared = undeclaredIn(expected);
            expect(undeclared, [
                `${where} holds fields src/state/StateSchema.js does not declare:\n  ${undeclared.join('\n  ')}`,
                'A field the game still writes belongs in INITIAL_STATE there: declare it, with the value a save without it starts from.',
                `A field the game no longer reads was renamed or retired without a step.\n${whatToDo()}`
            ].join('\n')).toEqual([]);
            expect(JSON.parse(resaved).version).toBe(GAME_VERSION);

            // Plays: a game minute without a tick handler failing, then saved, and that save loads.
            const { errors } = await withErrors(() => {
                for (let i = 0; i < MINUTE_STEPS; i++) GameLoop.runHandlers(1000);
            });
            const failed = errors.filter(e => e.startsWith('GameLoop: Error in tick handler'));
            const failures = [...new Set(failed)].map(e => `${e} (${failed.filter(f => f === e).length} of ${MINUTE_STEPS} steps)`);
            expect(failures, `${where} loads, but the game fails as it plays it:\n  ${failures.join('\n  ')}`).toEqual([]);
            expect(SaveManager.save(false)).toBe(true);
            const played = localStorage.getItem(SaveManager.getSlotKey(SLOT));
            const again = await openSlot(played, { version: GAME_VERSION, savedAt: JSON.parse(played).savedAt });
            expect(again.opened, `${where} loads and plays, but the save made after it does not load:\n  ${again.errors.join('\n  ')}`).toBe(true);
        }, 120_000);
    }
});
