// The job area's look on two grounds: the Starter Camp's green ground and a settled Highland place's
// rocky one. On each, one hero works a Token and a second Token is moved to stand inside the area.
// `make` builds both scenes and keeps each as a save (`ja_save_<scene>.json`, the page's storage);
// `shoot` loads each save and takes a full window shot and a 3x crop of the area, so a before and
// an after shot show the very same board. Headless Chrome's throwaway profile on this worktree's
// own dev server.
//
//     node docs/active/research/job_area/ja_capture_muted.mjs <out dir> <url> make|shoot <prefix>
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [outDir, url, mode = 'shoot', prefix = 'shot'] = process.argv.slice(2);
if (!outDir || !url) throw new Error('usage: node ja_capture_muted.mjs <out dir> <url> <prefix>');
mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const report = { mode, prefix, scenes: [] };
const chrome = await launchChrome({ width: W, height: H });

const clickButton = (page, text) => page.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === ${JSON.stringify(text)} || b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(text)}));
    if (b) b.click();
    return !!b;
})()`);

const runClock = (page, ms) => page.evaluate(`(async () => {
    const R = await import('/src/systems/board/BoardRunner.js');
    for (let t = 0; t < ${ms}; t += 100) R.tick(100);
    return true;
})()`);

async function newGame(page) {
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await clickButton(page, 'NEW GAME');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 90000 });
    await sleep(1500);
    await clickButton(page, 'BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(3000);
    await clickButton(page, 'CLOSE');
    await sleep(800);
}

/**
 * Sends the first hero to the Token they can work nearest the mat's middle, waits for them to start,
 * then moves another Token so it stands inside the area. Deterministic: the same picks each run.
 */
const setUpJob = (page) => page.evaluate(`(async () => {
    const B = await import('/src/systems/board/BoardState.js');
    const O = await import('/src/systems/board/Orders.js');
    const R = await import('/src/systems/board/BoardRunner.js');
    const { GameState } = await import('/src/state/GameState.js');
    const T = await import('/src/config/registries/tokenRegistry.js');
    const C = await import('/src/systems/board/BoardCombat.js');
    const K = await import('/src/systems/board/Camps.js');
    const works = (t) => !/guild_hall/.test(t.typeId) && !C.isEnemyToken(t) && !K.isEnemyCamp(t) && T.productionRoutes(t.typeId).length > 0;
    B.setInstantArrival(true);
    const heroes = GameState.state.heroes;
    const hero = heroes[0];
    const toks = B.tokens().filter(t => t.x != null);
    const mid = { x: Math.max(...toks.map(t => t.x)) / 2, y: Math.max(...toks.map(t => t.y)) / 2 };
    const ok = toks.filter(t => works(t) && O.canOrderOnto(hero.id, t))
        .sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y));
    let job = null;
    for (const t of ok) {
        const r = O.orderAt(hero.id, { x: t.x, y: t.y });
        if (r.success && r.order === 'token') { job = t; break; }
    }
    if (!job) return { error: 'no job' };
    for (let i = 0; i < 30; i++) R.tick(100);
    const other = B.tokens().filter(t => t.id !== job.id && t.x != null && works(t))
        .sort((a, b) => Math.hypot(a.x - job.x, a.y - job.y) - Math.hypot(b.x - job.x, b.y - job.y))[0];
    let moved = null;
    if (other) {
        // Above and to the right of the worked Token, away from the hero, its middle well inside the area.
        const to = { x: job.x + 75, y: job.y - 70 };
        B.setTokenPoint(other.id, to.x, to.y);
        moved = { id: other.id, typeId: other.typeId, to };
    }
    for (let i = 0; i < 5; i++) R.tick(100);
    await new Promise(r => setTimeout(r, 1500));
    const ring = document.querySelector('[data-task-rings]')?.getAttribute('data-task-jobs') ?? null;
    return { hero: hero.id, job: { id: job.id, typeId: job.typeId, x: job.x, y: job.y }, moved, ring };
})()`);

/** The area's box on screen (its core path's), in CSS pixels. */
const areaBox = (page) => page.evaluate(`(() => {
    const paths = [...document.querySelectorAll('[data-task-rings] path')];
    if (!paths.length) return null;
    let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
    for (const p of paths) {
        const q = p.getBoundingClientRect();
        if (!q.width) continue;
        l = Math.min(l, q.left); t = Math.min(t, q.top); r = Math.max(r, q.right); b = Math.max(b, q.bottom);
    }
    return { x: l, y: t, w: r - l, h: b - t };
})()`);

async function shoot(page, name) {
    await sleep(1500);
    const full = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, `${prefix}_${name}.png`), Buffer.from(full.data, 'base64'));
    const box = await areaBox(page);
    if (box) {
        const pad = 30;
        const clip = { x: Math.max(0, box.x - pad), y: Math.max(0, box.y - pad), width: box.w + pad * 2, height: box.h + pad * 2, scale: 3 };
        const zoom = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(outDir, `${prefix}_${name}_zoom3x.png`), Buffer.from(zoom.data, 'base64'));
    }
    return box;
}

/** Saves the game and keeps the page's storage as `ja_save_<scene>.json`. */
async function keep(page, scene) {
    await page.evaluate(`(async () => { const { SaveManager } = await import('/src/systems/core/SaveManager.js'); SaveManager.save(false); })()`);
    await sleep(1500);
    const store = await page.evaluate(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))`);
    writeFileSync(path.join(outDir, `ja_save_${scene}.json`), store);
}

/** Loads `ja_save_<scene>.json` into a fresh page. */
async function loadKept(page, scene) {
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    const store = readFileSync(path.join(outDir, `ja_save_${scene}.json`), 'utf8');
    await page.evaluate(`(() => { localStorage.clear(); const s = ${store}; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); return true; })()`);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await clickButton(page, 'LOAD');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(4000);
    // Away long enough for the summary: keep the board as it was saved.
    if (await clickButton(page, 'LOAD AS I LEFT IT')) {
        await sleep(800);
        await clickButton(page, 'CONFIRM');
        await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
        await sleep(4000);
    }
    await clickButton(page, 'CLOSE');
    await sleep(1500);
}

try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    if (mode === 'make') {
        await newGame(page);
        const camp = await setUpJob(page);
        report.scenes.push({ name: 'starter_camp', ...camp });
        console.log('starter_camp', JSON.stringify(camp));
        await keep(page, 'starter_camp');
        await page.evaluate(`(async () => {
            const B = await import('/src/systems/board/BoardState.js');
            const { GameState } = await import('/src/state/GameState.js');
            const F = await import('/src/systems/board/Orders.js');
            for (const h of GameState.state.heroes) F.sendHome(h.id);
            B.setInstantArrival(false);
            return true;
        })()`);
        const settled = await page.evaluate(`(async () => (await import('/src/ui/dev/newGroundScene.js')).setUpNewGroundScene())()`);
        const pick = settled.settled?.find(s => /highland/i.test(s.kind)) ?? settled.settled?.[0];
        report.highland = pick;
        await page.evaluate(`(async () => (await import('/src/systems/atlas/Atlas.js')).travel(${JSON.stringify(pick.regionId)}, { save: false }))()`);
        await sleep(6000);
        await clickButton(page, 'CLOSE');
        await sleep(1500);
        await runClock(page, 2000);
        const high = await setUpJob(page);
        report.scenes.push({ name: 'highland', ...high });
        console.log('highland', pick?.kind, JSON.stringify(high));
        await keep(page, 'highland');
    } else {
        for (const scene of ['starter_camp', 'highland']) {
            await loadKept(page, scene);
            const ring = await page.evaluate(`document.querySelector('[data-task-rings]')?.getAttribute('data-task-jobs') ?? null`);
            const box = await shoot(page, scene);
            report.scenes.push({ name: scene, ring, box });
            console.log(scene, ring, JSON.stringify(box));
        }
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, `${prefix}_report.json`), JSON.stringify(report, null, 1));
    await chrome.close();
}
