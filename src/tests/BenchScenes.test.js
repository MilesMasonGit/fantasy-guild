// @vitest-environment node
// The drawing bench's scenes (bench/browser/scenes.mjs) without a browser: the pointer sweep's path
// and its Node-side loop against a stand-in page, and the page markers the scenes wait for, read
// from the game's source so a renamed marker fails here rather than as a 4 s wait in a bench run.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { sceneFor, sweepPoint, sweepBox, SWEEP } from '../../bench/browser/scenes.mjs';

const BOX = { x: 300, y: 200, w: 1000, h: 600 };

describe('the pointer sweep path', () => {
    it('stays inside its box and reaches near every edge of it within a window', () => {
        const points = Array.from({ length: 1250 }, (_, i) => sweepPoint(BOX, i * SWEEP.stepMs));
        for (const p of points) {
            expect(p.x).toBeGreaterThanOrEqual(BOX.x);
            expect(p.x).toBeLessThanOrEqual(BOX.x + BOX.w);
            expect(p.y).toBeGreaterThanOrEqual(BOX.y);
            expect(p.y).toBeLessThanOrEqual(BOX.y + BOX.h);
        }
        const xs = points.map(p => p.x), ys = points.map(p => p.y);
        expect(Math.min(...xs)).toBeLessThan(BOX.x + 0.02 * BOX.w);
        expect(Math.max(...xs)).toBeGreaterThan(BOX.x + 0.98 * BOX.w);
        expect(Math.min(...ys)).toBeLessThan(BOX.y + 0.02 * BOX.h);
        expect(Math.max(...ys)).toBeGreaterThan(BOX.y + 0.98 * BOX.h);
    });

    it('is a function of time alone, so a slower page gets fewer points of the same path', () => {
        expect(sweepPoint(BOX, 1234)).toEqual(sweepPoint(BOX, 1234));
        expect(sweepPoint(BOX, 0)).not.toEqual(sweepPoint(BOX, 500));
    });

    it('keeps to the part of the mat on screen, inset from its edges, and refuses a mat out of view', () => {
        const box = sweepBox({ left: -200, top: 40, right: 1400, bottom: 1300 }, { w: 1600, h: 1000 });
        expect(box.x).toBeCloseTo(SWEEP.insetX * 1400, 6);
        expect(box.w).toBeCloseTo((1 - 2 * SWEEP.insetX) * 1400, 6);
        expect(box.y).toBeCloseTo(40 + SWEEP.insetY * 960, 6);
        expect(box.h).toBeCloseTo((1 - 2 * SWEEP.insetY) * 960, 6);
        expect(sweepBox({ left: 1590, top: 0, right: 2000, bottom: 1000 }, { w: 1600, h: 1000 })).toBeNull();
    });
});

/** A page that takes every move at once, answering the scene's set-up reads in turn. */
function standInPage({ onMat = 64, failAfter = Infinity } = {}) {
    const answers = [{ left: 100, top: 60, right: 1500, bottom: 940, w: 1600, h: 1000 }, onMat, true];
    const page = {
        moves: [],
        async evaluate() { return answers.shift(); },
        async waitFor() { return true; },
        async mouse(type, x, y, opts = {}) {
            if (page.moves.length >= failAfter) throw new Error('CDP closed (Input.dispatchMouseEvent)');
            page.moves.push({ type, x, y, buttons: opts.buttons ?? 0 });
        }
    };
    return page;
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));

describe('the hoversweep scene', () => {
    const scene = sceneFor('hoversweep');

    it('is cap128 with the sweep counted and stopped by the bench around the window', () => {
        expect(scene.stress).toBe('cap128');
        expect(scene.probe).toBeUndefined();
        expect(typeof scene.windowStart).toBe('function');
        expect(typeof scene.after).toBe('function');
        expect(typeof scene.stop).toBe('function');
    });

    it('moves the pointer with no button held until stopped, and counts the moves of the window', async () => {
        const page = standInPage();
        const how = await scene.ui(page);
        expect(how).toMatch(/100 % of it on the mat/);
        await wait(80);
        scene.windowStart(page);
        await wait(160);
        const after = scene.after(page);
        await scene.stop(page);
        const total = page.moves.length;
        await wait(60);
        expect(page.moves.length).toBe(total);
        expect(after.values.pointerMoves).toBeGreaterThan(2);
        expect(after.values.pointerMoves).toBeLessThan(total);
        expect(after.note).toMatch(/pointer moves in the window/);
        expect(page.moves.every(m => m.type === 'mouseMoved' && m.buttons === 0)).toBe(true);
        expect(new Set(page.moves.map(m => `${m.x},${m.y}`)).size).toBeGreaterThan(2);
    });

    it('ends by itself when the page goes, and says so', async () => {
        const page = standInPage({ failAfter: 3 });
        await scene.ui(page);
        scene.windowStart(page);
        await wait(120);
        const after = scene.after(page);
        expect(page.moves.length).toBe(3);
        expect(after.note).toMatch(/the sweep stopped: CDP closed/);
        await scene.stop(page);
    });

    it('refuses a sweep mostly over something drawn on top of the mat', async () => {
        await expect(scene.ui(standInPage({ onMat: 10 }))).rejects.toThrow(/covers it/);
    });
});

describe('the page markers the scenes wait for', () => {
    const src = (rel) => fs.readFileSync(path.resolve(__dirname, '..', rel), 'utf8');

    it('are written by the game', () => {
        expect(src('ui/components/board/Board.jsx')).toContain('data-board-origin');
        expect(src('ui/components/board/MatBoard.jsx')).toMatch(/data-mat-board[\s\S]{0,400}onPointerMove=/);
        expect(src('ui/components/nav/BubbleMenu.jsx')).toContain('id="atlas-bubble-target"');
        const world = src('ui/components/atlas/WorldScreen.jsx');
        expect(world).toContain('data-world-page="none"');
        expect(world).toMatch(/data-world-page data-atlas-screen/);
        const host = src('ui/components/title/landingSceneHost.js');
        expect(host).toContain("frame.setAttribute('data-landing-frame', '')");
        expect(host).toContain("frame.style.opacity = '1'");
        expect(src('ui/components/title/LandingPanel.jsx')).toContain('data-landing-panel');
    });

    it('the Atlas scene makes its world through the engine handles the page offers', () => {
        const engine = src('systems/core/EngineBootstrap.js');
        expect(engine).toMatch(/Atlas,\s*\n\s*World,/);
        expect(engine).toMatch(/Atlas\.createStarterRegion\(camp\);[\s\S]{0,200}World\.createWorld\(/);
    });
});
