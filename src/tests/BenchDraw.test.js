// @vitest-environment node
// The drawing bench's pure parts (bench/browser/drawLib.mjs): options, what is kept from a Perf
// HUD report, the cost table and the baseline compare. The bench itself drives Chrome and is
// not run here.
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import {
    parseArgs, metricsOf, rejectReason, aggregate, costTable, judge, compareToBaseline, settingsMismatch, cpuPlan, askedRates,
    toleranceFor, abOrder, DRAW_SWITCHES, TOLERANCE, baselineEntry, SCENE_IDS, EXTRA_SCENE_IDS, groundOf, groundNote
} from '../../bench/browser/drawLib.mjs';
import { GROUND_PROBE, sceneFor, sceneUrl } from '../../bench/browser/scenes.mjs';
import { perfPreviewArgs } from '../../bench/browser/servers.mjs';
import { capPlaced, spawnRoom } from '../../bench/scenarios/cap.mjs';
import { REALISTIC_PLACED } from '../../bench/scenarios/realistic.mjs';

const report = (over = {}) => ({
    window: { seconds: 20, hiddenSeconds: 0, representative: true },
    env: { build: 'vite-dev (React development build)' },
    frames: { count: 3200, p50: 6.1, p95: 6.2, p99: 12.1, p999: 30.4, max: 41.2 },
    frameWork: { p50: 2.1, p95: 5.2, p99: 8.3, max: 22.5, pctAtOrUnder: { '6.06ms': 97.7, '16.7ms': 99.6 } },
    longAnimationFrames: { count: 1, maxMs: 60 },
    tick: { p50: 0.3, p99: 1.9, perSecond: 10 },
    react: { armed: true, ownRenders: { MatBoard: { perSecond: 0.5 } }, surfaces: { MatBoard: { perSecond: 8.4 }, HeroDock: { perSecond: 0.6 } } },
    dom: { nodes: 1540 },
    heap: { usedMb: 21 },
    census: { tokens: 107 },
    ...over
});

describe('drawing bench options', () => {
    it('defaults to the perf build at CPU 1x and 4x, every scene, one window each', () => {
        const a = parseArgs([]);
        expect(a.builds).toEqual(['perf']);
        expect(a.cpus).toEqual([1, 4]);
        expect(a.only).toBeNull();
        expect(a.repeats).toBe(1);
        expect(a.settleS).toBe(20);
        expect(a.windowS).toBe(20);
    });

    it('--dev adds the dev build; --quick is S2 with short windows', () => {
        expect(parseArgs(['--dev']).builds).toEqual(['perf', 'dev']);
        const q = parseArgs(['--quick']);
        expect(q.only).toEqual(['S2']);
        expect(q.settleS).toBeLessThan(20);
        expect(q.windowS).toBeLessThan(20);
    });

    it('--switches runs at CPU 1x unless --cpu says otherwise, on S2 or the one board --only names', () => {
        expect(parseArgs(['--switches']).cpus).toEqual([1]);
        expect(parseArgs(['--switches', '--cpu=4']).cpus).toEqual([4]);
        expect(parseArgs(['--switches', '--only=cap128']).only).toEqual(['cap128']);
        expect(() => parseArgs(['--switches', '--only=S2,cap128'])).toThrow(/one board/);
    });

    it('a baseline takes three windows per scene and a compare two, unless --repeats is given', () => {
        expect(parseArgs(['--save-baseline']).repeats).toBe(3);
        expect(parseArgs(['--compare']).repeats).toBe(2);
        expect(parseArgs(['--compare', '--repeats=1']).repeats).toBe(1);
    });

    it('scene names are case-insensitive and unknown ones are refused', () => {
        expect(parseArgs(['--only=s2,BANK']).only).toEqual(['S2', 'bank']);
        expect(() => parseArgs(['--only=S9'])).toThrow(/unknown scene/);
        expect(() => parseArgs(['--frobnicate'])).toThrow(/unknown option/);
        expect(() => parseArgs(['--ab=localhost:5391'])).toThrow(/URL/);
        expect(() => parseArgs(['--save-baseline', '--switches'])).toThrow();
    });

    it('an A/B run warms both sides unless told not to; --ab-control serves B itself and takes no URL, dev build or baseline', () => {
        expect(parseArgs([]).abControl).toBe(false);
        expect(parseArgs(['--ab=http://localhost:5391']).abWarmup).toBe(true);
        expect(parseArgs(['--ab=http://localhost:5391', '--no-ab-warmup']).abWarmup).toBe(false);
        const c = parseArgs(['--ab-control', '--only=hoversweep']);
        expect(c.abControl).toBe(true);
        expect(c.ab).toBe(null);
        expect(c.abWarmup).toBe(true);
        expect(() => parseArgs(['--ab-control', '--ab=http://localhost:5391'])).toThrow(/--ab-control/);
        expect(() => parseArgs(['--ab-control', '--dev'])).toThrow(/perf build/);
        expect(() => parseArgs(['--ab-control', '--dev-only'])).toThrow(/perf build/);
        expect(() => parseArgs(['--ab-control', '--save-baseline'])).toThrow();
        expect(() => parseArgs(['--ab-control', '--switches'])).toThrow(/--switches/);
        expect(() => parseArgs(['--no-ab-warmup'])).toThrow(/A\/B/);
    });

    it('A/B serves this checkout by the very command B is served by (npm run preview:perf), in a process of its own', () => {
        const script = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8')).scripts['preview:perf'].split(/\s+/);
        expect(script[0]).toBe('vite');
        const withoutPort = (argv) => argv.filter((a, i) => a !== '--port' && argv[i - 1] !== '--port' && a !== '--strictPort');
        expect(withoutPort(perfPreviewArgs({ outDir: 'dist-perf', port: 4321 }))).toEqual(withoutPort(script.slice(1)));
        expect(perfPreviewArgs({ outDir: 'dist-perf', port: 4321 }).slice(-3)).toEqual(['--port', '4321', '--strictPort']);
    });

    it('the cap boards, the Guild Hall, the Atlas and Hall open/close, the title and the pointer sweep run only when --only names them', () => {
        expect(SCENE_IDS).not.toContain('cap128');
        expect(SCENE_IDS).not.toContain('atlas');
        expect(SCENE_IDS).not.toContain('hallglide');
        expect(SCENE_IDS).not.toContain('title');
        expect(EXTRA_SCENE_IDS).toEqual(['cap128', 'camp128', 'cap256', 'hall', 'atlas', 'hallglide', 'title', 'hoversweep']);
        expect(SCENE_IDS).not.toContain('hoversweep');
        expect(parseArgs(['--only=S2,hallglide']).only).toEqual(['S2', 'hallglide']);
        expect(parseArgs(['--only=S2,CAP128,cap256']).only).toEqual(['S2', 'cap128', 'cap256']);
        expect(parseArgs(['--only=S2,atlas']).only).toEqual(['S2', 'atlas']);
        expect(parseArgs(['--only=Title']).only).toEqual(['title']);
    });

    it('every scene the options take is one the scene list knows', () => {
        for (const id of [...SCENE_IDS, ...EXTRA_SCENE_IDS]) expect(sceneFor(id)?.id).toBe(id);
    });

    it('a stress scene loads its board; the title loads the game as it opens, measuring', () => {
        expect(sceneUrl('http://x', sceneFor('atlas'))).toBe('http://x/?stress=realistic');
        expect(sceneUrl('http://x', sceneFor('title'))).toBe('http://x/?perf=1');
        expect(sceneUrl('http://x', sceneFor('title'), ['terrain'])).toBe('http://x/?perf=1&off=terrain');
        expect(sceneFor('title').stressId).toBe('live');
    });
});

describe('the cap boards', () => {
    it('keep S2\'s share of placed Tokens (39 of the 105 that count) and its order', () => {
        expect(capPlaced(105)).toEqual(REALISTIC_PLACED);
        const base = capPlaced(128);
        expect(base).toHaveLength(48);
        expect(base.slice(0, 39)).toEqual(REALISTIC_PLACED);
        expect(base.slice(39)).toEqual(REALISTIC_PLACED.slice(0, 9));
        expect(capPlaced(256)).toHaveLength(95);
        // Held to fewer cells, the spawners make up the rest.
        expect(capPlaced(256, 72)).toHaveLength(72);
    });

    it('have the spawners to fill the rest of the mat up to the cap', () => {
        for (const cap of [128, 153, 256]) expect(capPlaced(cap).length + spawnRoom(capPlaced(cap))).toBeGreaterThanOrEqual(cap);
        expect(capPlaced(256, 72).length + spawnRoom(capPlaced(256, 72))).toBeGreaterThanOrEqual(256);
        // S2's own mix is kept where it suffices.
        expect(capPlaced(128).filter(t => t === 'bench_forest')).toHaveLength(4);
    });
});

describe('what is kept from a report', () => {
    it('reads fps from frames over the window, and the frame-work and commit figures', () => {
        const m = metricsOf(report());
        expect(m.fps).toBe(160);
        expect(m.workP50).toBe(2.1);
        expect(m.inBudgetPct).toBe(97.7);
        expect(m.in16Pct).toBe(99.6);
        expect(m.workP95).toBe(5.2);
        expect(m.workMax).toBe(22.5);
        expect(m.intervalP999).toBe(30.4);
        expect(m.intervalMax).toBe(41.2);
        expect(m.matSubtreePerS).toBe(8.4);
        expect(m.dockPerS).toBe(0.6);
        expect(rejectReason(m)).toBeNull();
    });

    it('reports no subtree commits for the perf build rather than a false zero', () => {
        const m = metricsOf(report({ env: { build: 'perf' } }));
        expect(m.matSubtreePerS).toBeNull();
        expect(m.dockPerS).toBeNull();
        expect(m.matOwnPerS).toBe(0.5);
    });

    it('rejects a window that drew nothing, was hidden, or did not count React commits', () => {
        expect(rejectReason(metricsOf(report({ frames: { count: 0 } })))).toMatch(/no frames/);
        expect(rejectReason(metricsOf(report({ window: { seconds: 20, hiddenSeconds: 3, representative: false } })))).toMatch(/representative/);
        expect(rejectReason(metricsOf(report({ react: { armed: false } })))).toMatch(/React/);
    });
});

describe('the ground builds of a window', () => {
    const probe = (over = {}) => ({
        plan: { load: 7, loadMs: 380.44, window: 6, windowMs: 312.06, windowMaxMs: 61.27 },
        screen: { load: 7, loadMs: 101.2, window: 6, windowMs: 95.4, windowMaxMs: 18.1 },
        ...over
    });

    it('keeps the plans and screen passes in the window and since load', () => {
        const g = groundOf(probe());
        expect(g).toMatchObject({ groundPlans: 6, groundPlanMs: 312.1, groundPlanMaxMs: 61.3, groundScreens: 6, groundScreenMs: 95.4, groundPlansLoad: 7, groundPlanLoadMs: 380.4 });
        expect(groundOf(null).groundPlans).toBeNull();
    });

    it('names the builds in a window only when there were some, and those since load when asked', () => {
        const busy = groundOf(probe());
        expect(groundNote(busy)).toBe(' · ground built in the window: 6 plans (312 ms, worst 61), 6 screen passes (95 ms)');
        const still = groundOf(probe({ plan: { load: 1, loadMs: 52, window: 0, windowMs: 0, windowMaxMs: 0 }, screen: { load: 1, loadMs: 14, window: 0, windowMs: 0, windowMaxMs: 0 } }));
        expect(groundNote(still)).toBe('');
        expect(groundNote(still, { sinceLoad: true })).toBe(' · ground built since load: 1 plan (52 ms), 1 screen pass (14 ms)');
        expect(groundNote(groundOf(null), { sinceLoad: true })).toBe('');
    });

    it('their medians are kept but never compared with the baseline', () => {
        const agg = aggregate([groundOf(probe()), groundOf(probe())]);
        expect(agg.groundPlans).toBe(6);
        expect(Object.keys(baselineEntry(agg))).not.toContain('groundPlans');
        expect(Object.keys(TOLERANCE.full)).not.toContain('groundPlans');
    });

    it('the page probe reads the measures the game writes, splitting the window from the load', () => {
        const src = fs.readFileSync(path.resolve(__dirname, '../ui/components/board/groundBuilds.js'), 'utf8');
        expect(src).toContain('fg-perf:ground-${stage}');
        const canvas = fs.readFileSync(path.resolve(__dirname, '../ui/components/board/TerrainCanvas.jsx'), 'utf8');
        expect(canvas).toContain("timedBuild('plan'");
        expect(canvas).toContain("timedBuild('screen'");

        const t0 = performance.now();
        performance.measure('fg-perf:ground-plan', { start: t0, end: t0 + 5 });
        globalThis.window = { __envWindowStart: t0 + 10 };
        try {
            performance.measure('fg-perf:ground-plan', { start: t0 + 20, end: t0 + 27 });
            performance.measure('fg-perf:ground-screen', { start: t0 + 30, end: t0 + 32 });
            const read = eval(GROUND_PROBE);
            expect(read.plan.load).toBeGreaterThanOrEqual(2);
            expect(read.plan.window).toBe(1);
            expect(read.plan.windowMs).toBeCloseTo(7, 5);
            expect(read.screen.window).toBe(1);
        } finally {
            delete globalThis.window;
            performance.clearMeasures('fg-perf:ground-plan');
            performance.clearMeasures('fg-perf:ground-screen');
        }
    });
});

describe('medians, spread and the cost table', () => {
    const run = (fps, workP50, workP99 = 8) => ({ fps, workP50, workP99, inBudgetPct: 97, matSubtreePerS: 8, domNodes: 1500 });

    it('takes medians and keeps the spread of the headline numbers', () => {
        const a = aggregate([run(160, 2.0), run(164, 2.2), run(162, 2.1)]);
        expect(a.fps).toBe(162);
        expect(a.workP50).toBe(2.1);
        expect(a.spread.fps).toEqual({ min: 160, max: 164 });
    });

    it('a switch that makes frames cheaper shows a positive saving, and noise comes from the all-on spread', () => {
        const ct = costTable([run(160, 2.0), run(162, 2.2), run(161, 2.1)], {
            rings: [run(163, 1.5)],
            speech: [run(161, 2.12)]
        });
        expect(ct.noise.workP50).toBeCloseTo(0.2);
        const rings = ct.rows.find(r => r.switch === 'rings');
        expect(rings.workSavedMs).toBeCloseTo(0.6);
        expect(rings.aboveNoise).toBe(true);
        expect(ct.rows.find(r => r.switch === 'speech').aboveNoise).toBe(false);
        expect(ct.rows[0].switch).toBe('rings');
    });
});

describe('the baseline compare', () => {
    it('fails only when worse by more than both the ratio and the floor', () => {
        const tol = TOLERANCE.full.workP50;
        expect(judge('workP50', 2.0, 2.3, tol).verdict).toBe('ok');           // +0.3 ms is at the floor
        expect(judge('workP50', 2.0, 2.6, tol).verdict).toBe('REGRESSED');    // +30 %, +0.6 ms
        expect(judge('workP50', 0.5, 0.75, tol).verdict).toBe('ok');          // +50 % but under the floor
        expect(judge('fps', 160, 150, TOLERANCE.full.fps).verdict).toBe('REGRESSED');
        expect(judge('fps', 160, 170, TOLERANCE.full.fps).verdict).toBe('ok'); // faster is never a fail
        expect(judge('fps', NaN, 150, TOLERANCE.full.fps).verdict).toBe('no baseline');
    });

    it('uses the wider set for a slowed CPU', () => {
        expect(toleranceFor('perf@1x')).toBe(TOLERANCE.full);
        expect(toleranceFor('perf@4x')).toBe(TOLERANCE.slowed);
        const baseline = { conditions: { 'perf@4x': { S2: { fps: 80, workP50: 14, workP99: 50, inBudgetPct: 4 } } } };
        // −15 % fps at 4x is inside the slowed tolerance (−25 %).
        expect(compareToBaseline({ 'perf@4x': { S2: { fps: 68, workP50: 15, workP99: 55, inBudgetPct: 3 } } }, baseline).regressed).toBe(false);
        expect(compareToBaseline({ 'perf@4x': { S2: { fps: 50, workP50: 15, workP99: 55, inBudgetPct: 3 } } }, baseline).regressed).toBe(true);
    });

    it('a scene with no baseline is reported, not failed', () => {
        const c = compareToBaseline({ 'perf@1x': { S2: { fps: 160 } } }, { conditions: {} });
        expect(c.regressed).toBe(false);
        expect(c.checks[0].verdict).toBe('no baseline');
    });

    it('asks Chrome for 0.8 of a slowed target and judges against the target', () => {
        const args = parseArgs([]);
        expect(args.cpus).toEqual([1, 4]);
        expect(cpuPlan(1, args)).toEqual({ asked: 1, target: 1 });
        expect(cpuPlan(4, args)).toEqual({ asked: 3.2, target: 4 });
        expect(askedRates(args)).toEqual({ 1: 1, 4: 3.2 });
        expect(cpuPlan(4, parseArgs(['--ask=4']))).toEqual({ asked: 4, target: 4 });
        expect(cpuPlan(1, parseArgs(['--ask=4']))).toEqual({ asked: 1, target: 1 });
        // --slowdown-target keeps its old meaning: --cpu is the rate asked.
        expect(cpuPlan(3.2, parseArgs(['--cpu=3.2', '--slowdown-target=4']))).toEqual({ asked: 3.2, target: 4 });
        expect(() => parseArgs(['--ask=3', '--slowdown-target=4'])).toThrow(/--ask/);
    });

    it('refuses to compare a baseline asked at a different rate', () => {
        const args = { ...parseArgs([]), settleS: 20, windowS: 20 };
        const base = (asked) => ({ settings: { settleS: 20, windowS: 20, asked } });
        expect(settingsMismatch(args, base({ 1: 1, 4: 3.2 }))).toBeNull();
        expect(settingsMismatch(args, base({ 1: 1, 4: 4 }))).toMatch(/asked Chrome for 4.* this run 3\.2.*--ask=4/);
        // A baseline from before the rate asked was recorded asked the target exactly.
        expect(settingsMismatch(args, { settings: { settleS: 20, windowS: 20 } })).toMatch(/asked Chrome for 4/);
        expect(settingsMismatch({ ...args, ...parseArgs(['--ask=4']) , settleS: 20, windowS: 20 }, { settings: { settleS: 20, windowS: 20 } })).toBeNull();
    });

    it('refuses to compare runs with a different settle or window', () => {
        const baseline = { settings: { settleS: 20, windowS: 20 } };
        expect(settingsMismatch({ settleS: 20, windowS: 20 }, baseline)).toBeNull();
        expect(settingsMismatch({ settleS: 6, windowS: 8 }, baseline)).toMatch(/settle 20/);
        expect(settingsMismatch({ settleS: 20, windowS: 20 }, {})).toMatch(/no settings/);
    });

    it('a baseline entry keeps only the compared numbers and context', () => {
        expect(Object.keys(baselineEntry(aggregate([{ fps: 1, workP50: 1, workP99: 1, inBudgetPct: 1, tokens: 3, domNodes: 4 }]))).sort())
            .toEqual(['domNodes', 'fps', 'inBudgetPct', 'n', 'tokens', 'workP50', 'workP99']);
    });

    it('A/B runs interleave A, B, B, A', () => {
        expect(abOrder(2)).toEqual(['A', 'B', 'B', 'A', 'A', 'B', 'B', 'A']);
    });
});

describe('the switch list', () => {
    it('matches the game\'s registry of drawing switches', () => {
        const src = fs.readFileSync(path.resolve(__dirname, '../ui/dev/perf/drawSwitches.js'), 'utf8');
        const block = src.match(/DRAW_SWITCHES = \[([\s\S]*?)\]/)[1];
        const names = [...block.matchAll(/'([^']+)'/g)].map(m => m[1]);
        expect(DRAW_SWITCHES).toEqual(names);
    });
});
