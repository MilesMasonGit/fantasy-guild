// node f5_pick_bubble.mjs <url> [tag]
// Brief 1150 F5: the "Pick Recipe" bubble on a new Furnace at rest and hovered, in headless Chrome
// at 1920x1080 (a new guild). Prints the bubble's box and the speech column's anchor both times,
// and saves `f5_<tag>_pick_rest.png` / `f5_<tag>_pick_hovered.png`.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5417/', tag = 'before'] = process.argv.slice(2);
const W = 1920;
const H = 1080;

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);
    const mouse = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' }); };
    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
    };
    await mouse(W - 30, Math.round(H * 0.55));
    await sleep(500);
    const id = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        return Q.devPlaceToken('token_furnace')?.instance?.id ?? null;
    })()`);
    await sleep(1500);
    const read = () => page.evaluate(`(() => {
        const p = document.querySelector('[data-token-overlay="${id}"] [data-pick]');
        const s = document.querySelector('[data-token-speech="${id}"]');
        const r = p.getBoundingClientRect();
        return { x: r.x, y: r.y, w: r.width, h: r.height, anchor: s?.getAttribute('data-anchor'), bottom: s?.style.bottom, kids: s?.children.length, frameH: p.offsetHeight };
    })()`);
    const centre = await page.evaluate(`(() => { const r = document.querySelector('[data-token-art][data-token-id="${id}"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const clip = { x: Math.round(centre.x - 190), y: Math.round(centre.y - 235), width: 380, height: 375 };
    const rest = await read();
    await shot(`f5_${tag}_pick_rest`, clip);
    await mouse(Math.round(centre.x) + 1, Math.round(centre.y) + 4);
    await sleep(1200);
    const hov = await read();
    await shot(`f5_${tag}_pick_hovered`, clip);
    console.log('rest', JSON.stringify(rest));
    console.log('hovered', JSON.stringify(hov));
    console.log('moved by', JSON.stringify({ dx: hov.x - rest.x, dy: hov.y - rest.y }));
} finally {
    await chrome.close();
}
