// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { EventBus, CRASH_RING_SIZE } from '../systems/core/EventBus.js';
import * as CrashLog from '../systems/core/CrashLog.js';
import { GAME_VERSION } from '../state/StateSchema.js';
import en from '../i18n/en.json';
import mainSrc from '../main.jsx?raw';

/**
 * The crash log: an uncaught error, an unhandled rejection, a surface's render error or a shell
 * panic leaves a record with no personal data, kept in a file (desktop) or in localStorage
 * (browser); the next launch is told once; the engine's latest event names ride along.
 */

function memoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => { map.set(k, String(v)); },
        removeItem: (k) => { map.delete(k); },
        map
    };
}

/** A fake desktop app: crash files by name, as `crashes.rs` names and keeps them. */
function fakeApp() {
    const files = new Map();
    let n = 0;
    const calls = [];
    const invoke = vi.fn(async (cmd, args) => {
        calls.push(cmd);
        if (cmd === 'crash_write') {
            const record = JSON.parse(new TextDecoder().decode(args));
            const name = `crash-2026121${n++}-000000-000-${record.kind}.json`;
            files.set(name, { ...record, appVersion: '0.8.0' });
            return name;
        }
        if (cmd === 'crash_list') return [...files.keys()].sort();
        if (cmd === 'crash_attach_events') {
            const f = files.get(args.name);
            f.events = args.events;
            f.gameVersion = args.gameVersion;
            return null;
        }
        throw new Error(`no command ${cmd}`);
    });
    return { invoke, files, calls };
}

let storage;

beforeEach(() => {
    storage = memoryStorage();
    CrashLog.useBackend({ invoke: null, storage });
    EventBus.setCrashRing(false);
});

afterEach(() => {
    EventBus.setCrashRing(false);
    vi.restoreAllMocks();
});

describe('the home folder never reaches a crash record', () => {
    it.each([
        ['at C:\\Users\\Some One\\game\\x.js:1:2', 'at ~\\game\\x.js:1:2'],
        ['file:///C:/Users/someone/game/x.js:4:1', 'file:///~/game/x.js:4:1'],
        ['/Users/someone/Library/x', '~/Library/x'],
        ['(/home/someone/game/x.js:9)', '(~/game/x.js:9)'],
        ['http://tauri.localhost/assets/index-abc.js:1:234', 'http://tauri.localhost/assets/index-abc.js:1:234'],
        ['C:\\Users\\someone\nnext', '~\nnext']
    ])('%s', (input, out) => {
        expect(CrashLog.stripHome(input)).toBe(out);
    });

    it('a record strips the message, the stack and the place', () => {
        const err = new Error('could not read C:\\Users\\someone\\save.json');
        err.stack = 'Error: x\n    at f (file:///C:/Users/someone/src/a.js:1:1)';
        const r = CrashLog.buildRecord(CrashLog.CRASH_KIND.PAGE_ERROR, err, { where: '/home/someone/a.js:1:1', now: 0, events: [] });
        expect(JSON.stringify(r)).not.toMatch(/someone/);
        expect(r.message).toBe('could not read ~\\save.json');
    });
});

describe('a crash record', () => {
    it('says what happened, the version, the time and the latest events, and nothing else', () => {
        const err = new Error('boom');
        const events = [{ name: 'tick', msAgo: 5 }];
        const r = CrashLog.buildRecord(CrashLog.CRASH_KIND.PAGE_ERROR, err, { where: 'a.js:1:2', now: Date.UTC(2026, 11, 14, 21, 5, 3, 123), events });
        expect(Object.keys(r).sort()).toEqual(['events', 'gameVersion', 'kind', 'message', 'stack', 'time', 'where']);
        expect(r).toMatchObject({
            kind: 'page-error', message: 'boom', gameVersion: GAME_VERSION,
            time: '2026-12-14T21:05:03.123Z', where: 'a.js:1:2', events
        });
        expect(r.stack).toContain('boom');
    });

    it('takes a thrown string or object as well as an Error', () => {
        expect(CrashLog.buildRecord('x', 'plain', { events: [] }).message).toBe('plain');
        expect(CrashLog.buildRecord('x', { message: 'obj' }, { events: [] }).message).toBe('obj');
        expect(CrashLog.buildRecord('x', 42, { events: [] }).message).toBe('42');
        expect(CrashLog.buildRecord('x', undefined, { events: [] }).message).toBe('undefined');
    });
});

describe('the engine event ring', () => {
    it('is off unless the game turns it on, so the tests and the bench pay nothing', () => {
        EventBus.publish('ring_test_a');
        expect(EventBus.ringNames).toBeNull();
        expect(EventBus.recentEvents()).toEqual([]);
        expect(mainSrc).toMatch(/EventBus\.setCrashRing\(true\)/);
    });

    it('keeps the latest names, oldest first, with how long ago, and never a payload', () => {
        EventBus.setCrashRing(true);
        const now = performance.now();
        EventBus.publish('ring_test_a', { secret: 'the player typed this' });
        EventBus.publish('ring_test_b');
        const events = EventBus.recentEvents(now + 1000);
        expect(events.map(e => e.name)).toEqual(['ring_test_a', 'ring_test_b']);
        expect(events.every(e => e.msAgo >= 0 && e.msAgo <= 1000 + 50)).toBe(true);
        expect(JSON.stringify(events)).not.toMatch(/secret|typed/);
    });

    it('wraps at its size and keeps only the newest', () => {
        EventBus.setCrashRing(true);
        for (let i = 0; i < CRASH_RING_SIZE + 5; i++) EventBus.publish(`ring_${i}`);
        const names = EventBus.recentEvents().map(e => e.name);
        expect(names).toHaveLength(CRASH_RING_SIZE);
        expect(names[0]).toBe('ring_5');
        expect(names.at(-1)).toBe(`ring_${CRASH_RING_SIZE + 4}`);
    });

    it('does not change what the listeners hear', () => {
        const heard = [];
        const off = EventBus.subscribe('ring_test_c', (p) => heard.push(p));
        EventBus.setCrashRing(true);
        EventBus.publish('ring_test_c', { n: 1 });
        EventBus.setCrashRing(false);
        EventBus.publish('ring_test_c', { n: 2 });
        off();
        expect(heard).toEqual([{ n: 1 }, { n: 2 }]);
    });
});

describe('the browser build keeps crashes in localStorage', () => {
    it('keeps the latest few under one key, each with its events', async () => {
        EventBus.setCrashRing(true);
        EventBus.publish('ring_before_crash');
        for (let i = 0; i < 3; i++) await CrashLog.recordCrash('page-error', new Error(`e${i}`));
        CrashLog.useBackend({});
        for (let i = 3; i < 6; i++) await CrashLog.recordCrash('page-error', new Error(`e${i}`));
        const list = JSON.parse(storage.getItem(CrashLog.CRASH_STORAGE_KEY));
        expect(list.map(r => r.message)).toEqual(['e1', 'e2', 'e3', 'e4', 'e5']);
        expect(list).toHaveLength(CrashLog.MAX_BROWSER_CRASHES);
        expect(list[0].events.map(e => e.name)).toContain('ring_before_crash');
        expect([...storage.map.keys()]).toEqual([CrashLog.CRASH_STORAGE_KEY]);
    });

    it('writes an error that repeats once, at most three a launch, and skips browser noise', async () => {
        await CrashLog.recordCrash('page-error', new Error('same'));
        expect(await CrashLog.recordCrash('page-error', new Error('same'))).toBeNull();
        expect(await CrashLog.recordCrash('page-error', 'ResizeObserver loop completed with undelivered notifications.')).toBeNull();
        expect(await CrashLog.recordCrash('page-error', 'Script error.')).toBeNull();
        await CrashLog.recordCrash('page-error', new Error('two'));
        await CrashLog.recordCrash('page-error', new Error('three'));
        expect(await CrashLog.recordCrash('page-error', new Error('four'))).toBeNull();
        expect(JSON.parse(storage.getItem(CrashLog.CRASH_STORAGE_KEY))).toHaveLength(3);
    });

    it('the next launch is told once, that the report is kept in the browser', async () => {
        expect(await CrashLog.unseenCrashes()).toBeNull();
        await CrashLog.recordCrash('page-error', new Error('one'), { now: 1000 });
        await CrashLog.recordCrash('page-error', new Error('two'), { now: 2000 });
        const found = await CrashLog.unseenCrashes();
        expect(found).toEqual({ count: 2, newest: new Date(2000).toISOString(), inFolder: false });
        CrashLog.markSeen(found.newest);
        expect(await CrashLog.unseenCrashes()).toBeNull();
    });

    it('a storage that throws never throws out of the crash log', async () => {
        CrashLog.useBackend({ storage: { getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('full'); } } });
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const entry = await CrashLog.recordCrash('page-error', new Error('still told'));
        expect(entry.record.message).toBe('still told');
        expect(await CrashLog.unseenCrashes()).toBeNull();
    });
});

describe('the desktop build writes crash files through the app', () => {
    it('sends the record as bytes and hears back the file name', async () => {
        const app = fakeApp();
        CrashLog.useBackend({ invoke: app.invoke });
        expect(CrashLog.writesFiles()).toBe(true);
        const entry = await CrashLog.recordCrash('page-error', new Error('boom'));
        expect(app.calls).toEqual(['crash_write']);
        expect(entry.file).toMatch(/^crash-.*-page-error\.json$/);
        expect(app.files.get(entry.file).message).toBe('boom');
        expect(app.files.get(entry.file).gameVersion).toBe(GAME_VERSION);
    });

    it('the next launch is told once, that the report is in the saves folder', async () => {
        const app = fakeApp();
        CrashLog.useBackend({ invoke: app.invoke });
        await CrashLog.recordCrash('page-error', new Error('a'));
        await CrashLog.recordCrash('unhandled-rejection', new Error('b'));
        const found = await CrashLog.unseenCrashes();
        expect(found.count).toBe(2);
        expect(found.inFolder).toBe(true);
        expect(found.newest).toBe([...app.files.keys()].sort().at(-1));
        CrashLog.markSeen(found.newest);
        expect(await CrashLog.unseenCrashes()).toBeNull();
    });

    it('the desktop build is found only outside a dev build', () => {
        const win = { __TAURI__: { core: { invoke: () => {} } } };
        expect(CrashLog.detectInvoke(win, { DEV: false })).toBe(win.__TAURI__.core.invoke);
        expect(CrashLog.detectInvoke(win, { DEV: true })).toBeNull();
        expect(CrashLog.detectInvoke({}, { DEV: false })).toBeNull();
    });
});

describe('the page listens for crashes', () => {
    it('an uncaught error, an unhandled rejection and a shell panic are each recorded and told', async () => {
        const app = fakeApp();
        CrashLog.useBackend({ invoke: app.invoke });
        const win = new EventTarget();
        CrashLog.installCrashLog(win);
        CrashLog.installCrashLog(win);
        const told = [];
        const off = CrashLog.onCrash(e => told.push(e));

        const ev = new Event('error');
        Object.assign(ev, { error: new Error('uncaught'), message: 'uncaught', filename: 'http://tauri.localhost/a.js', lineno: 3, colno: 4 });
        win.dispatchEvent(ev);
        const rej = new Event('unhandledrejection');
        rej.reason = new Error('rejected');
        win.dispatchEvent(rej);
        // A failed picture load: an error event with no error and no message.
        win.dispatchEvent(new Event('error'));
        await vi.waitFor(() => expect(told).toHaveLength(2));
        expect(told.map(e => e.record.kind)).toEqual(['page-error', 'unhandled-rejection']);
        expect(told[0].record.where).toBe('http://tauri.localhost/a.js:3:4');

        // The app wrote the panic's file itself; the page adds its events and is told.
        app.files.set('crash-20261299-000000-000-shell.json', { kind: 'shell-panic', events: [] });
        EventBus.setCrashRing(true);
        EventBus.publish('ring_before_panic');
        const panic = new Event(CrashLog.SHELL_PANIC_EVENT);
        panic.detail = { file: 'crash-20261299-000000-000-shell.json', message: 'boom' };
        win.dispatchEvent(panic);
        await vi.waitFor(() => expect(told).toHaveLength(3));
        off();
        expect(told[2].record.kind).toBe('shell-panic');
        const file = app.files.get('crash-20261299-000000-000-shell.json');
        expect(file.events.map(e => e.name)).toContain('ring_before_panic');
        expect(file.gameVersion).toBe(GAME_VERSION);
        expect(CrashLog.sessionCrash()).toBe(told[2]);
    });

    it('the crash log is installed before the game boots', () => {
        expect(mainSrc.indexOf('installCrashLog()')).toBeGreaterThan(-1);
        expect(mainSrc.indexOf('installCrashLog()')).toBeLessThan(mainSrc.indexOf("addEventListener('DOMContentLoaded'"));
    });
});

describe('nothing leaves the player\'s computer', () => {
    it('the crash log has no network code', async () => {
        const { default: crashSrc } = await import('../systems/core/CrashLog.js?raw');
        const { default: noticeSrc } = await import('../ui/components/CrashNotice.jsx?raw');
        for (const src of [crashSrc, noticeSrc]) {
            expect(src).not.toMatch(/\bfetch\(|XMLHttpRequest|sendBeacon|WebSocket|navigator\.|https?:\/\//);
        }
    });

    it('its words are in the strings file', () => {
        expect(Object.keys(en.crashLog).sort()).toEqual(
            ['crashed', 'dismiss', 'lastLaunchBrowser', 'lastLaunchFolder', 'notSaved', 'save', 'saved']
        );
    });
});
