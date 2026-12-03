// node capture_game.mjs <url>
// The running game in headless Chrome (an empty save slot): a new guild, a Furnace placed with no
// recipe (it says Pick Recipe). Saves the nav bar with Limes beside the orbs (one orb hovered, then
// Limes hovered) and the Furnace's bubble at rest and hovered, and prints the bubble's measured spot.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(here, { recursive: true });
const [url = 'http://localhost:5393/'] = process.argv.slice(2);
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
        const d = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    await mouse(W - 30, Math.round(H * 0.55));
    await sleep(700);

    // Nav bar.
    const rect = (sel) => page.evaluate(`(() => { const r = document.querySelector('${sel}').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    console.log('bank orb', await rect('#bank-bubble-target button'));
    console.log('limes orb', await rect('[data-nav-limes] button'));
    const nav = await rect('nav[data-bubble-menu-side]');
    const navClip = { x: 0, y: 0, width: Math.round(nav.w + 420), height: H };
    await shot('nav_bar_rest', navClip);
    const bank = await rect('#bank-bubble-target button');
    await mouse(Math.round(bank.x + bank.w / 2), Math.round(bank.y + bank.h / 2));
    await sleep(500);
    await shot('nav_bar_orb_hovered', navClip);
    const limes = await rect('[data-nav-limes] button');
    await mouse(Math.round(limes.x + limes.w / 2), Math.round(limes.y + limes.h / 2));
    await sleep(600);
    console.log('limes orb hovered', await rect('[data-nav-limes] button'));
    await shot('nav_bar_limes_hovered', navClip);
    await mouse(W - 30, Math.round(H * 0.55));
    await sleep(500);

    // The Pick Recipe bubble.
    const id = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        return Q.devPlaceToken('token_furnace')?.instance?.id ?? null;
    })()`);
    console.log('furnace', id);
    await sleep(1500);
    const bubbleRect = () => page.evaluate(`(() => { const r = document.querySelector('[data-pick]').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const centre = await page.evaluate(`(() => { const r = document.querySelector('[data-token-art][data-token-id="${id}"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    const clip = { x: Math.round(centre.x - 190), y: Math.round(centre.y - 235), width: 380, height: 375 };
    const rest = await bubbleRect();
    await shot('pick_bubble_rest', clip);
    await mouse(Math.round(centre.x) + 1, Math.round(centre.y) + 4);
    await sleep(900);
    const hov = await bubbleRect();
    await shot('pick_bubble_hovered', clip);
    console.log('pick bubble rest', rest);
    console.log('pick bubble hovered', hov);
    console.log('moved by', { dx: hov.x - rest.x, dy: hov.y - rest.y });
} finally {
    await chrome.close();
}
