// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { stepStroke } from '../ui/components/atlas/hereGlow.js';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';

/**
 * ⭐ **The world map's "you are here" glow steps on the shared sprite clock.** It was an SVG
 * `<animate>` (two golds, `calcMode="discrete"`, one second round, forever), which kept Chrome making
 * a main-thread frame on every vsync while the Atlas was open, minimised too, where nothing paused
 * it. On the clock it shows the same gold at the same moment, writes only when the gold changes,
 * makes nothing while drawing is paused, and comes back in the phase the time says.
 */

const GOLD = '#fbbf24';
const PALE = '#fde68a';
const ROOT = path.resolve(__dirname, '..');

let queue;
let nextId;
let clock;
let stops;

/** One frame: time passes, due timers fire, then the frame's callbacks. */
function frame(ms) {
    clock += ms;
    vi.advanceTimersByTime(ms);
    const due = queue;
    queue = [];
    for (const { cb } of due) cb(clock);
}

/** Frames of `stepMs` until `untilMs` has passed, logging the stroke at each. */
function run(line, untilMs, stepMs = 16) {
    const seen = [];
    const end = clock + untilMs;
    while (clock < end) {
        frame(stepMs);
        seen.push([clock, line.getAttribute('stroke')]);
    }
    return seen;
}

function makeLine() {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
    line.setAttribute('stroke', GOLD);
    const writes = [];
    const set = line.setAttribute.bind(line);
    line.setAttribute = (name, value) => { writes.push([name, value]); set(name, value); };
    return { line, writes };
}

beforeEach(() => {
    queue = [];
    nextId = 1;
    clock = 5000;
    stops = [];
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', (cb) => { const id = nextId++; queue.push({ id, cb }); return id; });
    vi.stubGlobal('cancelAnimationFrame', (id) => { queue = queue.filter(q => q.id !== id); });
});

afterEach(() => {
    stops.forEach(stop => stop());
    setDrawingPaused(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('⭐ the glow shows what the SVG animation showed, when it showed it', () => {
    it('gold for the first half second from its start, pale for the next, and round again', () => {
        const { line, writes } = makeLine();
        const start = clock;
        stops.push(stepStroke(line, [GOLD, PALE], 500, start));
        // The discrete animation's value at time t: values[floor(t / (dur / 2)) mod 2], drawn in the
        // first frame at or after t.
        for (const [at, stroke] of run(line, 3000)) {
            expect(stroke).toBe(Math.floor((at - start) / 500) % 2 ? PALE : GOLD);
        }
        // Six changes in three seconds, and nothing written between them.
        expect(writes.map(([, v]) => v)).toEqual([PALE, GOLD, PALE, GOLD, PALE, GOLD]);
    });

    it('stopped, the line is left in its first gold', () => {
        const { line } = makeLine();
        const stop = stepStroke(line, [GOLD, PALE], 500, clock);
        run(line, 600);
        expect(line.getAttribute('stroke')).toBe(PALE);
        stop();
        expect(line.getAttribute('stroke')).toBe(GOLD);
        run(line, 2000);
        expect(line.getAttribute('stroke')).toBe(GOLD);
    });
});

describe('⭐ paused, the glow writes nothing and comes back in its phase', () => {
    it('nothing is written while drawing is paused; resumed, one write puts the gold the time says', () => {
        const { line, writes } = makeLine();
        const start = clock;
        stops.push(stepStroke(line, [GOLD, PALE], 500, start));
        run(line, 200);
        setDrawingPaused(true);
        const before = writes.length;
        run(line, 2550);
        expect(writes.length).toBe(before);
        expect(queue).toEqual([]);
        // Some 2,750 ms after its start: the sixth half second, pale.
        setDrawingPaused(false);
        frame(0);
        expect(Math.floor((clock - start) / 500)).toBe(5);
        expect(line.getAttribute('stroke')).toBe(PALE);
        expect(writes.length).toBe(before + 1);
    });
});

describe('⭐ no SVG animation runs outside the clocks', () => {
    it('no <animate> under src/ui', () => {
        const hits = [];
        const walk = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) walk(full);
                else if (/\.(jsx?|tsx?)$/.test(entry.name) && /<animate(Transform|Motion)?[\s>]/.test(fs.readFileSync(full, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, ''))) hits.push(path.relative(ROOT, full));
            }
        };
        walk(path.join(ROOT, 'ui'));
        expect(hits).toEqual([]);
    });
});
