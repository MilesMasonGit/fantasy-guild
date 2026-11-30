// Rivers research: today's rivers as the running game draws them (brief 990 T2's new ground). A new guild in headless
// Chrome's throwaway profile (an empty save slot) on this folder's own dev server (vite.config.mjs, port 5497), the
// QA panel's "Eye-check: New ground" scene (three places of each kind settled for free), then each place travelled
// to: its ground canvas saved as drawn (`data-terrain-ground`), a screenshot of the window with its Tokens, and what
// the place stored (biome, seed, rivers), so the harness can draw the very same places.
//
//     node docs/active/research/rivers/capture_game.mjs <out dir> [url]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [outDir, url = 'http://localhost:5497/'] = process.argv.slice(2);
if (!outDir) throw new Error('usage: node capture_game.mjs <out dir> [url]');
mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const report = { places: [] };
const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(600);
    // The QA panel's button calls this: the same scene.
    const scene = await page.evaluate(`(async () => (await import('/src/ui/dev/newGroundScene.js')).setUpNewGroundScene())()`);
    console.log('scene', JSON.stringify(scene).slice(0, 400));
    report.scene = scene;
    for (const [k, s] of (scene.settled || []).entries()) {
        const moved = await page.evaluate(`(async () => (await import('/src/systems/atlas/Atlas.js')).travel(${JSON.stringify(s.regionId)}, { save: false }))()`);
        await sleep(1800);
        await page.waitFor(`!!document.querySelector('canvas[data-terrain-ground]')`, { timeoutMs: 30000 });
        await sleep(1500);
        const info = await page.evaluate(`(async () => {
            const A = await import('/src/systems/atlas/Atlas.js');
            const r = A.activeRegion();
            const t = r.terrain || {};
            const c = document.querySelector('canvas[data-terrain-ground]');
            return {
                id: r.id, seed: r.seed, ground: r.ground ? { main: r.ground.main, terrains: r.ground.terrains, recipe: r.ground.recipe || null } : null,
                recipe: t.recipe || null, hall: t.hall || null, rivers: t.rivers || null, hasFine: !!t.fine,
                canvas: c ? c.toDataURL('image/png') : null, cw: c?.width, ch: c?.height
            };
        })()`);
        const base = `${String(k).padStart(2, '0')}_${(s.kind || 'place').replace(/[^a-z0-9]+/gi, '_').toLowerCase()}`;
        if (info.canvas) writeFileSync(path.join(outDir, `${base}_ground.png`), Buffer.from(info.canvas.split(',')[1], 'base64'));
        const shot = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(outDir, `${base}_window.png`), Buffer.from(shot.data, 'base64'));
        delete info.canvas;
        report.places.push({ file: base, kind: s.kind, name: s.name, moved: moved?.success, ...info });
        console.log(base, s.name, info.recipe?.biome, info.recipe?.feature, info.rivers ? `${info.rivers.shapes.length} river shapes` : 'no rivers', `${info.cw}x${info.ch}`);
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, 'game_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
