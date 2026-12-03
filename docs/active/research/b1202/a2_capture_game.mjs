// The Atlas's one rope, its map-only previews and its Enemies section, as the running game draws
// them: a new guild in headless Chrome's throwaway profile on this worktree's own dev server, the
// World Map fresh (the rope round ring 1), a frontier place's drawer, then after the QA panel's
// "Settle a path out to ring 4" (the rope round ring 4, a far place's preview) and a place's drawer
// with its Enemies.
//
//     node docs/active/research/b1202/a2_capture_game.mjs <out dir> [url]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [outDir, url = 'http://localhost:5537/'] = process.argv.slice(2);
if (!outDir) throw new Error('usage: node a2_capture_game.mjs <out dir> [url]');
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

const mapInfo = (page) => page.evaluate(`(() => {
    const map = document.querySelector('[data-world-map]');
    const panel = document.querySelector('[data-world-panel]');
    const canvas = panel?.querySelector('[data-world-preview] canvas[data-map-preview]');
    return {
        ropeRing: map?.getAttribute('data-world-rope-ring') ?? null,
        mapRings: map?.getAttribute('data-world-rings') ?? null,
        picked: panel?.getAttribute('data-world-panel') ?? null,
        pickedState: document.querySelector('[data-world-cell="' + (panel?.getAttribute('data-world-panel') || '') + '"]')?.getAttribute('data-world-state') ?? null,
        preview: !!panel?.querySelector('[data-world-preview]'),
        previewDrawn: canvas?.getAttribute('data-preview-drawn') ?? null,
        previewTokens: canvas?.getAttribute('data-preview-tokens') ?? null,
        enemies: [...(panel?.querySelectorAll('[data-world-enemy]') || [])].map(e => e.getAttribute('data-world-enemy') + ' = ' + e.textContent.trim()),
        enemiesHeading: panel?.querySelector('[data-world-enemies] h3')?.textContent ?? null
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

async function pick(page, id) {
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="${id}"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(2500);
}

async function shot(page, name, extra = {}) {
    const info = await mapInfo(page);
    const data = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data.data, 'base64'));
    report.shots.push({ name, ...extra, ...info });
    console.log(name, JSON.stringify(info));
}

try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await clickButton(page, 'NEW GAME');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 90000 });
    await sleep(1500);
    await shot(page, 'a2_01_new_game_screen');
    await clickButton(page, 'BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(3000);
    await clickButton(page, 'CLOSE');
    await sleep(800);

    // A fresh guild: one rope, round ring 1.
    await openMap(page);
    await shot(page, 'a2_02_fresh_atlas_one_rope');
    // A ring-1 place on the frontier: its map preview, no Tokens.
    await pick(page, '1,0');
    await shot(page, 'a2_03_fresh_frontier_preview');
    // A ring-2 place, out of reach: no preview.
    await pick(page, '2,0');
    await shot(page, 'a2_04_beyond_no_preview');
    // How long laying out a frontier place takes here (the click's cost, read once per place).
    report.planMs = await page.evaluate(`(async () => {
        const W = await import('/src/systems/world/World.js');
        const ids = W.currentWorld().cells.filter(c => c.ring === 2).map(c => c.id).slice(0, 4);
        return ids.map(id => { const t = performance.now(); W.placePlan(id); return Math.round(performance.now() - t); });
    })()`);
    console.log('plan ms', JSON.stringify(report.planMs));
    await closeMap(page);

    // The QA panel's scene, clicked as the owner would.
    await page.evaluate(`(() => { const b = document.querySelector('[title="Open QA Dashboard"]'); b?.click(); return !!b; })()`);
    await sleep(800);
    await page.evaluate(`(() => { document.querySelector('[data-qa-far-places-scene]')?.click(); })()`);
    await sleep(2500);
    await page.evaluate(`(() => { const p = document.querySelector('[data-testid="qa-panel"]'); p?.querySelector('button')?.click(); })()`);
    await sleep(600);
    await openMap(page);
    await shot(page, 'a2_05_after_qa_rope_moved');
    // A far place on the frontier in ring 4: its preview, the map only.
    const far = await page.evaluate(`(() => [...document.querySelectorAll('[data-world-cell][data-world-state="frontier"]')]
        .map(e => e.getAttribute('data-world-cell'))
        .find(id => { const [q, r] = id.split(',').map(Number); return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r)) === 4; }))()`);
    report.farPlace = far;
    if (far) await pick(page, far);
    await shot(page, 'a2_06_far_place_preview');
    // A settled place: its preview with no Tokens, its count.
    await pick(page, '0,0');
    await shot(page, 'a2_07_settled_preview_map_only');
    // A place with enemy camps: its Enemies section beside Yields.
    const armed = await page.evaluate(`(async () => {
        const { worldView } = await import('/src/ui/components/atlas/worldView.js');
        const v = worldView();
        const withBoss = v.cells.find(c => c.camps.length > 1 && c.state !== 'beyond');
        return (withBoss || v.cells.find(c => c.camps.length > 0 && c.state !== 'beyond') || v.cells.find(c => c.camps.length > 0))?.id ?? null;
    })()`);
    report.armedPlace = armed;
    if (armed) await pick(page, armed);
    // The drawer scrolled to the Enemies section.
    await page.evaluate(`(() => document.querySelector('[data-world-enemies]')?.scrollIntoView({ block: 'center' }))()`);
    await sleep(800);
    await shot(page, 'a2_08_enemies_section');
    report.counts = await page.evaluate(`(async () => {
        const { worldView } = await import('/src/ui/components/atlas/worldView.js');
        const v = worldView();
        const by = (s) => v.cells.filter(c => c.state === s).length;
        return { settled: by('settled'), frontier: by('frontier'), beyond: by('beyond'), withCamps: v.cells.filter(c => c.camps.length).length, shown: v.cells.length };
    })()`);
    console.log('counts', JSON.stringify(report.counts));
    await closeMap(page);
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, 'a2_game_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
