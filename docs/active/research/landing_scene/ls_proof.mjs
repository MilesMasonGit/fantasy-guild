// The live mat behind the title, checked in a real browser on this worktree's dev server:
//   launches   several title visits, each a different mat (screenshots, what each made)
//   strip      one mat watched for 24 s: frames and what each hero did
//   continue   a save loaded with and without the scene first: the game at load, field by field
//   menu       Settings' Main menu back to the title: a new mat, again and again
//   pause      minimised (as the desktop app says it) and hidden: the scene stops playing
//   cycles     the frame started and stopped many times: documents, nodes, listeners, heap after
//   cost       the title for 10 s with the scene and without: main-thread time, frames, heap
//     node ls_proof.mjs http://localhost:5917/ <out folder> [step ...]
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const base = process.argv[2] || 'http://localhost:5917/';
const out = path.resolve(process.argv[3] || '.');
const steps = new Set(process.argv.slice(4));
const want = (s) => steps.size === 0 || steps.has(s);
mkdirSync(out, { recursive: true });
const W = 1920;
const H = 1080;
const report = {};
const BLOCK = ['*landing.html*'];

const chrome = await launchChrome({ width: W, height: H });
const page = await chrome.newPage();
await page.send('Runtime.enable');
await page.send('Network.enable');
await page.send('Performance.enable');
await page.setViewport(W, H);
const errors = [];
page.on('Runtime.exceptionThrown', (e) => errors.push(e.exceptionDetails?.exception?.description?.split('\n')[0] || e.exceptionDetails?.text));

const shot = async (name, clip) => {
    const res = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    const file = path.join(out, `${name}.png`);
    writeFileSync(file, Buffer.from(res.data, 'base64'));
    return res.data;
};
// "Without the scene": the frame's page answered with an empty one, so the title is today's plus
// an empty frame that never fades in (a blocked page would show the browser's heavy error page).
const BLANK = Buffer.from('<!DOCTYPE html><html><body style="margin:0;background:#0a0a0a"></body></html>').toString('base64');
let stubbing = false;
page.on('Fetch.requestPaused', (e) => {
    page.send('Fetch.fulfillRequest', { requestId: e.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'text/html' }], body: BLANK }).catch(() => {});
});
const block = async (on) => {
    if (on === stubbing) return;
    stubbing = on;
    if (on) await page.send('Fetch.enable', { patterns: BLOCK.map(urlPattern => ({ urlPattern, requestStage: 'Request' })) });
    else await page.send('Fetch.disable');
};
const FRAME = `document.querySelector('[data-landing-frame]')`;
const SCENE = `${FRAME}?.contentWindow?.__landingScene`;
const sceneReady = () => page.waitFor(`${FRAME}?.style.opacity === '1' && !!${SCENE}`, { timeoutMs: 180000, what: 'the live mat' });
const titleReady = () => page.waitFor(`!!document.querySelector('[data-save-slot="1"]')`, { timeoutMs: 180000, what: 'the title' });
const sceneInfo = () => page.evaluate(`(() => { const s = ${SCENE}; return s ? { summary: s.summary, buildMs: s.buildMs, refused: s.refusedWrites, ticks: s.ticks(), paused: s.paused(), heroes: s.heroes() } : null; })()`);
const metrics = async () => Object.fromEntries((await page.send('Performance.getMetrics')).metrics.map(m => [m.name, m.value]));
const gc = async () => { await page.send('HeapProfiler.collectGarbage'); await sleep(300); await page.send('HeapProfiler.collectGarbage'); };
const counters = async () => {
    await gc();
    const c = await page.send('Memory.getDOMCounters');
    const heap = await page.send('Runtime.getHeapUsage');
    return { documents: c.documents, nodes: c.nodes, listeners: c.jsEventListeners, heapMB: +(heap.usedSize / 1048576).toFixed(1) };
};
const clickText = (selector, re) => page.evaluate(`(() => { const b = [...document.querySelectorAll(${JSON.stringify(selector)})].find(b => ${re}.test(b.textContent.trim())); if (b) b.click(); return !!b; })()`);

async function openTitle({ scene }) {
    await block(!scene);
    await page.navigate(base);
    await titleReady();
    if (scene) await sceneReady();
}

try {
    // ---------------------------------------------------------------- launches
    if (want('launches')) {
        report.launches = [];
        for (let i = 1; i <= 5; i++) {
            await openTitle({ scene: true });
            await sleep(5000);
            const info = await sceneInfo();
            await shot(`launch_${i}`);
            report.launches.push({
                place: info.summary.place, buildings: info.summary.buildings, tokens: info.summary.tokens,
                buildMs: info.buildMs, ticks: info.ticks, refused: info.refused, heroes: info.heroes
            });
            console.log(`launch ${i}: ${info.summary.place?.kit} ring ${info.summary.place?.ring}, ${info.summary.tokens} Tokens, buildings ${info.summary.buildings.join(', ')}; build ${info.buildMs} ms`);
        }
    }

    // ---------------------------------------------------------------- strip
    if (want('strip')) {
        await openTitle({ scene: true });
        const frames = [];
        for (let i = 0; i < 12; i++) {
            const info = await sceneInfo();
            frames.push({ t: i * 2, heroes: info.heroes.map(h => `${h.spriteId.replace(/_por$/, '')}:${h.doing}${h.at ? '@' + h.at.replace('token_', '') : ''}`) });
            await shot(`strip_${String(i).padStart(2, '0')}`);
            await sleep(2000);
        }
        report.strip = frames;
        for (const f of frames) console.log(`t=${f.t}s ${f.heroes.join('  ')}`);
    }

    // ---------------------------------------------------------------- continue
    if (want('continue')) {
        // A played guild in slot 1, made through the title as a player makes one (no scene, to keep it plain).
        await openTitle({ scene: false });
        await clickText('button', /new game/i);
        await page.waitFor(`!!document.querySelector('[data-new-game-screen]')`, { timeoutMs: 90000 });
        await sleep(1500);
        await clickText('button', /^begin$/i);
        await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0 && window.Game?.SaveManager?.getCurrentSlot() === 0`, { timeoutMs: 120000 });
        await sleep(6000);
        await page.evaluate(`window.Game.SaveManager.save()`);
        const fixture = await page.evaluate(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))`);
        const FIXED = 1_900_000_000_000;

        const loadRun = async (scene, label) => {
            // The same storage every run, written before the page loads.
            await page.evaluate(`(() => { const f = ${fixture}; localStorage.clear(); for (const [k, v] of Object.entries(f)) localStorage.setItem(k, v); })()`);
            await openTitle({ scene });
            // Same time on the title either way, so the main page does the same work before the load.
            await sleep(scene ? 8000 : 8000);
            const sceneBefore = scene ? await sceneInfo() : null;
            const storageEvents = await page.evaluate(`window.__storageEvents ?? 0`);
            const result = await page.evaluate(`new Promise((resolve) => {
                const G = window.Game;
                const out = { storageEvents: window.__storageEvents ?? 0 };
                const snap = (when) => {
                    out[when] = {
                        save: G.GameState.serializeJson(${FIXED}),
                        frameGone: !document.querySelector('[data-landing-frame]'),
                        documents: null
                    };
                };
                const offLoaded = G.EventBus.subscribe('game_loaded', () => snap('loaded'));
                const offReset = G.EventBus.subscribe('game_reset', () => { snap('reset'); offLoaded(); offReset(); resolve(out); });
                // The fixture put back now: the page before saved its own game as it unloaded.
                const f = ${fixture};
                for (const k of Object.keys(localStorage)) if (!(k in f)) localStorage.removeItem(k);
                for (const [k, v] of Object.entries(f)) if (localStorage.getItem(k) !== v) localStorage.setItem(k, v);
                // No time away to catch up: the save says it was written this moment.
                const key = Object.keys(localStorage).find(k => /slot_0$/.test(k));
                const save = JSON.parse(localStorage.getItem(key));
                save.savedAt = Date.now();
                localStorage.setItem(key, JSON.stringify(save));
                const row = document.querySelector('[data-save-slot="1"]');
                const load = [...row.querySelectorAll('button')].find(b => /load|continue/i.test(b.textContent));
                load.click();
            })`, { timeoutMs: 120000 });
            const after = await counters();
            console.log(`${label}: frame gone at load ${result.loaded?.frameGone}, at reset ${result.reset?.frameGone}; documents after ${after.documents}`);
            return { label, scene, sceneBefore: sceneBefore && { ticks: sceneBefore.ticks, refused: sceneBefore.refused, place: sceneBefore.summary.place }, storageEvents, ...result, after };
        };
        // A storage event in this page would mean another page of this origin (the frame) wrote.
        await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `if (window === window.top) { window.__storageEvents = 0; window.addEventListener('storage', () => { window.__storageEvents++; }); }` });
        const runs = [];
        runs.push(await loadRun(false, 'A without'));
        runs.push(await loadRun(true, 'B with'));
        runs.push(await loadRun(false, 'C without'));
        runs.push(await loadRun(true, 'D with'));
        const diff = (a, b) => {
            const x = JSON.parse(a);
            const y = JSON.parse(b);
            const paths = [];
            const walk = (p, u, v) => {
                if (paths.length > 40) return;
                if (u === v) return;
                if (typeof u !== 'object' || typeof v !== 'object' || u === null || v === null) { paths.push(p); return; }
                for (const k of new Set([...Object.keys(u), ...Object.keys(v)])) walk(`${p}.${k}`, u[k], v[k]);
            };
            walk('', x, y);
            return paths;
        };
        report.continue = {
            runs: runs.map(r => ({ label: r.label, sceneBefore: r.sceneBefore, storageEvents: r.storageEvents, frameGoneAtLoad: r.loaded?.frameGone, frameGoneAtReset: r.reset?.frameGone, after: r.after, saveChars: r.loaded?.save.length })),
            atLoad: {
                AvsC: diff(runs[0].loaded.save, runs[2].loaded.save),
                AvsB: diff(runs[0].loaded.save, runs[1].loaded.save),
                AvsD: diff(runs[0].loaded.save, runs[3].loaded.save),
                identical: runs.every(r => r.loaded.save === runs[0].loaded.save)
            },
            atReset: {
                AvsC: diff(runs[0].reset.save, runs[2].reset.save),
                AvsB: diff(runs[0].reset.save, runs[1].reset.save),
                AvsD: diff(runs[0].reset.save, runs[3].reset.save),
                identical: runs.every(r => r.reset.save === runs[0].reset.save)
            }
        };
        console.log(JSON.stringify(report.continue.atLoad), JSON.stringify(report.continue.atReset));

        // ------------------------------------------------------------ menu
        if (want('menu')) {
            report.menu = [];
            for (let i = 0; i < 3; i++) {
                await page.waitFor(`!!document.querySelector('[aria-label="Settings"]')`, { timeoutMs: 60000 });
                await sleep(1500);
                // A real click at the orb's middle: the orb ignores a click at its corners.
                const at = await page.evaluate(`(() => { const r = document.querySelector('button[aria-label="Settings"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
                await page.click(at.x, at.y);
                await page.waitFor(`!!document.querySelector('[data-settings-tab="game"]')`, { timeoutMs: 30000 });
                await page.evaluate(`document.querySelector('[data-settings-tab="game"]').click()`);
                await page.waitFor(`!!document.querySelector('[data-settings-main-menu]')`, { timeoutMs: 30000 });
                await page.evaluate(`(() => { const m = document.querySelector('[data-settings-main-menu]'); (m.tagName === 'BUTTON' ? m : m.querySelector('button')).click(); })()`);
                await sleep(1000);
                await titleReady();
                await sceneReady();
                await sleep(3000);
                const info = await sceneInfo();
                const c = await counters();
                report.menu.push({ place: info.summary.place, ticks: info.ticks, counters: c });
                console.log(`main menu ${i + 1}: back on the title, new mat ${info.summary.place?.kit} ring ${info.summary.place?.ring}, ticking ${info.ticks}, documents ${c.documents}`);
                if (i === 0) await shot('main_menu_back');
                // Into the game again for the next round.
                await page.evaluate(`(() => { const row = document.querySelector('[data-save-slot="1"]'); [...row.querySelectorAll('button')].find(b => /load|continue/i.test(b.textContent)).click(); })()`);
                await page.waitFor(`window.Game?.SaveManager?.getCurrentSlot() === 0 && !document.querySelector('[data-landing-frame]')`, { timeoutMs: 120000 });
            }
        }
    }

    // ---------------------------------------------------------------- pause
    if (want('pause')) {
        await openTitle({ scene: true });
        await sleep(1500);
        const ticksOver = async (ms) => { const a = (await sceneInfo()).ticks; await sleep(ms); return (await sceneInfo()).ticks - a; };
        const running = await ticksOver(3000);
        await page.evaluate(`window.dispatchEvent(new CustomEvent('fg-window-minimised', { detail: true }))`);
        const minimisedPaused = (await sceneInfo()).paused;
        const minimised = await ticksOver(3000);
        const drawingQuiet = await page.evaluate(`${FRAME}.contentDocument.body.hasAttribute('data-paused')`);
        await page.evaluate(`window.dispatchEvent(new CustomEvent('fg-window-minimised', { detail: false }))`);
        const restored = await ticksOver(3000);
        // Hidden: another tab in front.
        const other = await chrome.newPage();
        await other.navigate('about:blank');
        await page.send('Target.activateTarget', { targetId: other.targetId }).catch(() => {});
        await chrome.cdp.send('Target.activateTarget', { targetId: other.targetId });
        await sleep(500);
        const hiddenState = await page.evaluate(`({ top: document.visibilityState, frame: ${FRAME}.contentDocument.visibilityState, paused: ${SCENE}.paused() })`);
        const hidden = await ticksOver(3000);
        await chrome.cdp.send('Target.activateTarget', { targetId: page.targetId });
        await other.close();
        await sleep(500);
        const back = await ticksOver(3000);
        report.pause = { running, minimisedPaused, minimised, drawingQuiet, restored, hiddenState, hidden, back };
        console.log('pause', JSON.stringify(report.pause));
    }

    // ---------------------------------------------------------------- cycles
    if (want('cycles')) {
        await openTitle({ scene: true });
        await sleep(3000);
        const withScene = await counters();
        const host = `await import('/src/ui/components/title/landingSceneHost.js')`;
        const box = `document.querySelector('[data-landing-scene] > div')`;
        await page.evaluate(`(async () => { (${host}).stopLandingScene(); })()`);
        await sleep(1000);
        const stopped = { ...(await counters()), frames: await page.evaluate(`document.querySelectorAll('[data-landing-frame]').length`) };
        const N = 10;
        for (let i = 0; i < N; i++) {
            await page.evaluate(`(async () => { (${host}).startLandingScene(${box}); })()`);
            await sceneReady();
            await sleep(800);
            await page.evaluate(`(async () => { (${host}).stopLandingScene(); })()`);
        }
        await sleep(1000);
        const afterCycles = { ...(await counters()), frames: await page.evaluate(`document.querySelectorAll('[data-landing-frame]').length`) };
        await page.evaluate(`(async () => { (${host}).startLandingScene(${box}); })()`);
        await sceneReady();
        await sleep(3000);
        const sceneAgain = { ...(await counters()), frames: await page.evaluate(`document.querySelectorAll('[data-landing-frame]').length`) };
        report.cycles = { N, withScene, stopped, afterCycles, sceneAgain };
        console.log('cycles', JSON.stringify(report.cycles));
    }

    // ---------------------------------------------------------------- cost
    if (want('cost')) {
        const window10s = async (scene) => {
            await openTitle({ scene });
            await sleep(4000);
            const c = await counters();
            const m0 = await metrics();
            const frames = await page.evaluate(`new Promise((resolve) => {
                const gaps = []; let last = performance.now(); const end = last + 15000;
                const longs = []; const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(e.duration); });
                try { po.observe({ type: 'longtask', buffered: false }); } catch {}
                const step = (t) => { gaps.push(t - last); last = t; if (t < end) requestAnimationFrame(step); else { po.disconnect(); resolve({ gaps, longs }); } };
                requestAnimationFrame(step);
            })`, { timeoutMs: 60000 });
            const m1 = await metrics();
            const gaps = frames.gaps.slice(1).sort((a, b) => a - b);
            const q = (p) => +gaps[Math.min(gaps.length - 1, Math.floor(p * gaps.length))].toFixed(2);
            const secs = (k) => +(m1[k] - m0[k]).toFixed(3);
            return {
                scene,
                taskMsPerSec: +(secs('TaskDuration') * 1000 / 15).toFixed(1), scriptMsPerSec: +(secs('ScriptDuration') * 1000 / 15).toFixed(1), layoutMsPerSec: +(secs('LayoutDuration') * 1000 / 15).toFixed(1), styleMsPerSec: +(secs('RecalcStyleDuration') * 1000 / 15).toFixed(1),
                frames: gaps.length, frameMsMedian: q(0.5), frameMsP95: q(0.95), frameMsMax: q(0.999),
                longTasks: frames.longs.length, longestTaskMs: frames.longs.length ? Math.round(Math.max(...frames.longs)) : 0,
                ...c
            };
        };
        const boot = async () => {
            await block(false);
            const t0 = Date.now();
            await page.navigate(base);
            await page.evaluate(`window.__longs = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longs.push(Math.round(e.duration)); }).observe({ type: 'longtask', buffered: true });`);
            await sceneReady();
            const ms = Date.now() - t0;
            const info = await sceneInfo();
            const longs = await page.evaluate(`window.__longs`);
            return { navToMatShownMs: ms, buildMs: info.buildMs, longTasksDuringBoot: longs };
        };
        report.cost = { runs: [] };
        for (const scene of [false, true, false, true, false, true]) {
            const r = await window10s(scene);
            report.cost.runs.push(r);
            console.log('cost', JSON.stringify(r));
        }
        report.cost.boot = [await boot(), await boot()];
        console.log('boot', JSON.stringify(report.cost.boot));
    }
} finally {
    report.pageErrors = errors.slice(0, 20);
    writeFileSync(path.join(out, `ls_proof_${[...steps].join('_') || 'all'}.json`), JSON.stringify(report, null, 1));
    await chrome.close();
}
