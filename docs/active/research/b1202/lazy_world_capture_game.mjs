// The lazy world past ring 3, as the running game draws it: a new guild in headless Chrome's
// throwaway profile on this worktree's own dev server, the World Map fresh, then after the QA
// panel's "Settle a path out to ring 4", after a reload, as a save from before (every ring held),
// and with a place in ring 5 settled and ring 6 open. Screenshots and what the world held each time.
//
//     node docs/active/research/b1202/capture_game.mjs <out dir> [url]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [outDir, url = 'http://localhost:5531/'] = process.argv.slice(2);
if (!outDir) throw new Error('usage: node capture_game.mjs <out dir> [url]');
mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const report = { shots: [] };
const chrome = await launchChrome({ width: W, height: H });

const clickButton = (page, text) => page.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === ${JSON.stringify(text)} || b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(text)}));
    if (b) b.click();
    return !!b;
})()`);

/** A real click in the middle of an element (the nav orbs ignore a click outside their circle). */
async function clickMiddle(page, selector) {
    const at = await page.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    if (!at) throw new Error(`nothing at ${selector}`);
    await page.click(at.x, at.y);
}

const worldInfo = (page) => page.evaluate(`(async () => {
    const W = await import('/src/systems/world/World.js');
    const w = W.currentWorld();
    const map = document.querySelector('[data-world-map]');
    const cells = [...document.querySelectorAll('[data-world-cell]')].map(e => e.getAttribute('data-world-cell'));
    const ring = (id) => { const [q, r] = id.split(',').map(Number); return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)); };
    return {
        held: w ? w.cells.length : null,
        heldPastRing3: w ? w.cells.filter(c => c.ring > 3).map(c => c.id) : null,
        wholeRings: w ? (w.wholeRings ?? 'absent') : null,
        drawnTiles: cells.length,
        drawnPastRing3: cells.filter(id => ring(id) > 3),
        drawnByRing: cells.reduce((o, id) => { o[ring(id)] = (o[ring(id)] || 0) + 1; return o; }, {}),
        mapRings: map?.getAttribute('data-world-rings') ?? null,
        pictureMs: map?.getAttribute('data-world-picture-ms') ?? null
    };
})()`);

async function openMap(page) {
    await clickMiddle(page, '#atlas-bubble-target button');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 60000 });
    await sleep(1800);
}

async function closeMap(page) {
    await clickMiddle(page, '#atlas-bubble-target button');
    await sleep(1500);
}

async function shot(page, name, extra = {}) {
    const info = await worldInfo(page);
    const data = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data.data, 'base64'));
    report.shots.push({ name, ...extra, ...info });
    console.log(name, JSON.stringify(info));
}

async function startGame(page, { load = false } = {}) {
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    if (load) {
        await clickButton(page, 'LOAD');
    } else {
        await clickButton(page, 'NEW GAME');
        await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 90000 });
        await sleep(1500);
        await shot(page, '01_new_game_preview');
        await clickButton(page, 'BEGIN');
    }
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(3000);
    await clickButton(page, 'CLOSE');
    await sleep(800);
}

try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);

    // A fresh guild: rings 1 to 3 whole, nothing past them.
    await startGame(page);
    await openMap(page);
    await shot(page, '02_fresh_world_map');
    await closeMap(page);

    // The QA panel's scene, clicked as the owner would.
    await page.evaluate(`(() => { const b = document.querySelector('[title="Open QA Dashboard"]'); b?.click(); return !!b; })()`);
    await sleep(800);
    await page.evaluate(`(() => { document.querySelector('[data-qa-far-places-scene]')?.click(); })()`);
    await sleep(2500);
    report.qaStatus = await page.evaluate(`(() => [...document.querySelectorAll('[data-testid="qa-panel"] *')].map(e => e.childElementCount === 0 ? e.textContent : '').filter(t => /Ring stars lit|Could not|ring 4/.test(t)).slice(0, 2))()`);
    console.log('qa', JSON.stringify(report.qaStatus));
    await page.evaluate(`(() => { const p = document.querySelector('[data-testid="qa-panel"]'); p?.querySelector('button')?.click(); })()`);
    await sleep(600);
    await openMap(page);
    await shot(page, '03_far_places_map');
    // The ring-4 place picked: the drawer shows it.
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="4,0"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(1500);
    await shot(page, '04_far_place_drawer', { drawer: await page.evaluate(`(() => document.querySelector('[data-world-panel]')?.getAttribute('data-world-panel'))()`) });
    await closeMap(page);

    // Saved by the scene: a reload brings back the same world.
    const before = await page.evaluate(`(async () => JSON.stringify((await import('/src/systems/world/World.js')).currentWorld()))()`);
    await startGame(page, { load: true });
    const after = await page.evaluate(`(async () => JSON.stringify((await import('/src/systems/world/World.js')).currentWorld()))()`);
    report.reloadSameWorld = before === after;
    console.log('same world after reload:', report.reloadSameWorld, before.length, after.length);
    await openMap(page);
    await shot(page, '05_after_reload_map');
    await closeMap(page);

    // A save from before: the whole world held, every ring, as the new game used to keep it.
    report.oldSave = await page.evaluate(`(async () => {
        const W = await import('/src/systems/world/World.js');
        const { GameState } = await import('/src/state/GameState.js');
        const { SaveManager } = await import('/src/systems/core/SaveManager.js');
        const whole = W.previewWorld(W.currentWorld().seed);
        const held = new Map(W.currentWorld().cells.map(c => [c.id, JSON.stringify(c)]));
        const same = whole.cells.filter(c => held.has(c.id)).every(c => held.get(c.id) === JSON.stringify(c));
        GameState.state.world = whole;
        SaveManager.save(false);
        return { cells: whole.cells.length, heldCellsMatchWhole: same };
    })()`);
    console.log('old save', JSON.stringify(report.oldSave));
    await startGame(page, { load: true });
    await openMap(page);
    await shot(page, '06_old_save_map');
    await closeMap(page);

    // One place settled in ring 5 with ring 6 open: only its neighbours in ring 6 appear.
    report.ring5 = await page.evaluate(`(async () => {
        const W = await import('/src/systems/world/World.js');
        const { GameState } = await import('/src/state/GameState.js');
        GameState.state.world = { ...W.previewWorld(W.currentWorld().seed) };
        GameState.state.world.cells = GameState.state.world.cells.filter(c => c.ring <= 3);
        GameState.state.world.wholeRings = 3;
        const lock = W.ringLockOf({ ring: 6 });
        if (lock) GameState.state.progress.guildUpgrades[lock.stars[0].id] = 1;
        W.growWorld();
        const cell = W.currentWorld().cells.find(c => c.id === '5,0');
        const done = cell ? W.writePlace(cell, { cellId: '5,0', save: false }) : null;
        return { wrote: !!done?.success, held: W.currentWorld().cells.length, ring6: W.currentWorld().cells.filter(c => c.ring === 6).map(c => c.id) };
    })()`);
    console.log('ring 5', JSON.stringify(report.ring5));
    await openMap(page);
    await shot(page, '07_ring5_settled_map');
    await closeMap(page);

    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, 'game_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
