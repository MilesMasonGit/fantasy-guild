// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { detectBackend } from '../systems/core/SaveFiles.js';

/**
 * The live mat's page guard (`landingGuard.js`) as the desktop app on Windows meets it: WebView2
 * runs the app's own start-up scripts in every frame, so the title's frame opens with Tauri's
 * globals already made, and three of them can never be removed. They are made here the way
 * Tauri 2.11 makes them (`Object.defineProperty` with a value, and a top-level `var`).
 */

const realStorage = ['setItem', 'removeItem', 'clear'].map(m => [m, Storage.prototype[m]]);
const invoke = vi.fn(() => Promise.resolve(null));
const hostPostMessage = vi.fn();
let guard = null;
let thrown = null;

beforeAll(async () => {
    Object.defineProperty(window, 'isTauri', { value: true });
    Object.defineProperty(window, '__TAURI_INTERNALS__', { value: { plugins: {}, invoke } });
    Object.defineProperty(window, '__TAURI_IIFE__', { value: { core: { invoke } }, writable: true, enumerable: true });
    window.__TAURI__ = { core: { invoke } };
    // WebView2's message channel to the app, Tauri's second way when its connection is refused.
    window.chrome = { webview: Object.create({ postMessage: hostPostMessage }) };
    try {
        guard = await import('../landingGuard.js');
    } catch (err) {
        thrown = err;
    }
});

afterAll(() => {
    for (const [m, fn] of realStorage) Storage.prototype[m] = fn;
    localStorage.clear();
});

describe('the live mat page guard in the desktop app', () => {
    it('loads although the app\'s fixed globals cannot be taken away (it used to throw, and the mat never started)', () => {
        expect(thrown).toBeNull();
        expect(guard?.refusedWrites).toBeTruthy();
        expect('__TAURI_INTERNALS__' in window).toBe(true);
    });

    it('takes away the door the game\'s saves use to the app: no save file from this page', () => {
        expect(window.__TAURI__).toBeUndefined();
        expect(detectBackend(window, { DEV: false })).toBeNull();
        expect(invoke).not.toHaveBeenCalled();
    });

    it('still refuses and counts every storage write', () => {
        const before = guard.refusedWrites.count;
        localStorage.setItem('fg-guard-probe', '1');
        localStorage.removeItem('fg-guard-probe');
        localStorage.clear();
        expect(localStorage.getItem('fg-guard-probe')).toBeNull();
        expect(guard.refusedWrites.count).toBe(before + 3);
    });

    it('counts a connection the page\'s policy refused, the way the app\'s calls would travel', () => {
        const before = guard.refusedWrites.count;
        const refused = new Event('securitypolicyviolation');
        Object.assign(refused, { violatedDirective: 'connect-src', blockedURI: 'http://ipc.localhost/save_write' });
        document.dispatchEvent(refused);
        expect(guard.refusedWrites.count).toBe(before + 1);
        expect(guard.refusedWrites.keys).toContain('connect-src:http://ipc.localhost/save_write');
    });

    it('closes the app\'s message channel: a call sent that way reaches nothing and is counted', () => {
        const before = guard.refusedWrites.count;
        window.chrome.webview.postMessage(JSON.stringify({ cmd: 'save_write', payload: 'x'.repeat(5000) }));
        expect(hostPostMessage).not.toHaveBeenCalled();
        expect(guard.refusedWrites.count).toBe(before + 1);
        expect(guard.refusedWrites.keys.at(-1).length).toBeLessThan(100);
    });
});

describe('the live mat page', () => {
    const html = fs.readFileSync(path.resolve(process.cwd(), 'landing.html'), 'utf8');
    const doc = new DOMParser().parseFromString(html, 'text/html');

    it('connects to nothing but its own origin: the app\'s calls (ipc.localhost) never leave it', () => {
        const policy = doc.querySelector('meta[http-equiv="Content-Security-Policy"]');
        expect(policy).not.toBeNull();
        const directives = policy.getAttribute('content').split(';').map(d => d.trim().split(/\s+/));
        expect(directives.find(([name]) => name === 'connect-src')?.slice(1)).toEqual(["'self'"]);
        // Read before the page's own script, so it binds everything the page does.
        const order = [...doc.head.children, ...doc.body.children];
        const script = order.findIndex(el => el.tagName === 'SCRIPT');
        expect(script === -1 || order.indexOf(policy) < script).toBe(true);
    });
});
