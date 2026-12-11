// The Atlas on a new game, 1:1: node reach_capture.mjs <url> <label>
// A new game in a throwaway headless Chrome, in memory only; opens the Atlas and shoots the window,
// then a close crop round the Guild Hall, and reports each shown cell's look by ring.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5801/', label = 'after'] = process.argv.slice(2);
const W = 1366, H = 768;
const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H, 1);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clickText = (t) => page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(t)})); if (!b) return false; b.click(); return true; })()`);
    await clickText('NEW GAME');
    await sleep(2000);
    await clickText('BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await clickText('CLOSE');
    await sleep(800);
    const bubble = await page.evaluate(`(() => { const e = document.querySelector('#atlas-bubble-target button') || document.querySelector('#atlas-bubble-target'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await page.click(Math.round(bubble.x), Math.round(bubble.y));
    try {
        await page.waitFor(`!!document.querySelector('[data-world-tile]')`, { timeoutMs: 30000 });
    } catch (e) {
        console.log(await page.evaluate(`[...new Set([...document.querySelectorAll('*')].flatMap(el => [...el.attributes].map(a => a.name)).filter(n => /world|atlas|tome/.test(n)))].join(' ')`));
        throw e;
    }
    await sleep(2500);
    await page.mouse('mouseMoved', 2, H - 2);
    await sleep(500);
    const looks = await page.evaluate(`(() => { const out = {}; for (const c of document.querySelectorAll('[data-world-cell]')) { const [q, r] = c.getAttribute('data-world-cell').split(',').map(Number); const ring = (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2; const k = 'ring ' + ring + ': ' + c.getAttribute('data-world-look'); out[k] = (out[k] || 0) + 1; } return out; })()`);
    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    await shot(`${label}_newgame_atlas_1366x768.png`, { x: 0, y: 0, width: W, height: H });
    const hall = await page.evaluate(`(() => { const r = document.querySelector('[data-world-tile="0,0"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
    const half = Math.round(hall.w * 2.4);
    const crop = { x: Math.max(0, Math.round(hall.x - half)), y: Math.max(0, Math.round(hall.y - half * 0.8)), width: half * 2, height: Math.round(half * 1.6) };
    await shot(`${label}_newgame_atlas_hall_crop_1to1.png`, crop);
    writeFileSync(path.join(here, `${label}_report.json`), JSON.stringify({ looks, errors: page.consoleErrors || [] }, null, 2));
    console.log(JSON.stringify(looks));
} finally {
    await chrome.close();
}
