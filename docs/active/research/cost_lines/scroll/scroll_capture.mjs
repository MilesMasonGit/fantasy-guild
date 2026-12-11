// A cut name at rest, mid-scroll and at its end, 1:1: node scroll_capture.mjs <url>
// A new game in a throwaway headless Chrome, in memory only (nothing on disk). Long names are made
// in memory for the shot (a Token type's name and an item's name in their registries), never in data/.
// - A Token card's title: the card opened with a right-click, the pointer on its title.
// - A Shop cost line: the Shop opened, the pointer on the first price line of the first card.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5801/'] = process.argv.slice(2);
const W = 1366, H = 768;
const LONG_TOKEN = 'Ancient Whispering Grandmother Oak of the Northern Hollow';
const LONG_ITEM = 'Extraordinarily Polished Riverstone Cobbles';
const report = {};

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
    const box = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const away = async () => { await page.mouse('mouseMoved', W - 5, 5); await sleep(400); };
    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.floor(clip.x), y: Math.floor(clip.y), width: Math.ceil(clip.width), height: Math.ceil(clip.height), scale: 1 } });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    const pad = (b, p) => ({ x: Math.max(0, b.x - p), y: Math.max(0, b.y - p), width: b.width + 2 * p, height: b.height + 2 * p });
    const overOf = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e.scrollWidth - e.clientWidth; })()`);
    const stateOf = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); const t = e.firstElementChild; return { scroll: e.getAttribute('data-scroll-name'), transform: getComputedStyle(t).transform, tip: !!document.querySelector('[data-tooltip]') }; })()`);
    // Rest, mid-way, end: the hold before the slide is 700 ms, the slide 30 px a second.
    async function threeShots(name, sel, hoverSel, clipSel, p) {
        await away();
        const over = await overOf(sel);
        const clip = pad(await box(clipSel), p);
        await shot(`${name}_1_at_rest_1to1.png`, clip);
        const rest = await stateOf(sel);
        const hb = await box(hoverSel);
        await page.mouse('mouseMoved', Math.round(hb.x + hb.width / 2), Math.round(hb.y + hb.height / 2));
        const midMs = 700 + (over / 2 / 30) * 1000;
        await sleep(midMs);
        await shot(`${name}_2_mid_scroll_1to1.png`, clip);
        const mid = await stateOf(sel);
        await sleep(700 + (over / 30) * 1000 + 300 - midMs);
        await shot(`${name}_3_at_end_1to1.png`, clip);
        const end = await stateOf(sel);
        await away();
        const after = await stateOf(sel);
        report[name] = { overPx: over, rest, mid, end, afterLeaving: after };
    }

    // A Token card with a long name.
    const tokenId = await page.evaluate(`(() => { const e = [...document.querySelectorAll('[data-token-id]')].find(e => /tree|oak/i.test(e.getAttribute('data-token-type') || '')) || document.querySelector('[data-token-id]'); return e.getAttribute('data-token-id'); })()`);
    const typeId = await page.evaluate(`document.querySelector('[data-token-id="${tokenId}"]').getAttribute('data-token-type')`);
    await page.evaluate(`(async () => { const { getTokenType } = await import('/src/config/registries/tokenRegistry.js'); getTokenType(${JSON.stringify(typeId)}).name = ${JSON.stringify(LONG_TOKEN)}; })()`, { awaitPromise: true });
    const b = await box(`[data-token-id="${tokenId}"]`);
    const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2);
    await page.mouse('mouseMoved', x, y);
    await page.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
    await page.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
    await sleep(1500);
    report.tokenType = typeId;
    await threeShots('token_card_title', '[data-token-card] [data-card-title]', '[data-token-card] [data-card-title]', '[data-token-card] [data-card-block="name"]', 4);
    await page.key('Escape');
    await sleep(800);

    // The Shop, its first price line's item given a long name.
    const shopBtn = await box('#shop-bubble-target button');
    await page.click(Math.round(shopBtn.x + shopBtn.width / 2), Math.round(shopBtn.y + shopBtn.height / 2));
    await sleep(2000);
    const itemId = await page.evaluate(`document.querySelector('[data-shop-row] [data-cost-line="item"]').getAttribute('data-cost-item')`);
    await page.evaluate(`(async () => { const { getItem } = await import('/src/config/registries/itemRegistry.js'); getItem(${JSON.stringify(itemId)}).name = ${JSON.stringify(LONG_ITEM)}; })()`, { awaitPromise: true });
    await page.key('Escape');
    await sleep(1000);
    await page.click(Math.round(shopBtn.x + shopBtn.width / 2), Math.round(shopBtn.y + shopBtn.height / 2));
    await sleep(2000);
    report.shopItem = itemId;
    const lineSel = `[data-shop-row] [data-cost-line="item"][data-cost-item="${itemId}"]`;
    await threeShots('shop_cost_line', `${lineSel} [data-item-bar-name]`, `${lineSel} [data-item-bar]`, '[data-shop-row]', 4);
    report.errors = page.consoleErrors || [];
} finally {
    await chrome.close();
}
writeFileSync(path.join(here, 'scroll_report.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
