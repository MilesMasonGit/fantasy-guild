// The open Shop at 1:1 at two window sizes: node shop_capture.mjs <url> <label>
// A new game in a throwaway headless Chrome, in memory only: Stone given so the Stone Foundation's
// card shows met and unmet lines side by side (Stone and Oak Wood met, Coins short).
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5871/', label = 'after'] = process.argv.slice(2);
const SIZES = [[1920, 1080], [1366, 768]];
const report = {};

for (const [W, H] of SIZES) {
    const chrome = await launchChrome({ width: W, height: H });
    const key = `${W}x${H}`;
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
        await page.evaluate(`(async () => {
            const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
            InventoryManager.addItem('item_stone', 20);
        })()`, { awaitPromise: true });
        const box = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
        const b = await box('#shop-bubble-target button');
        await page.click(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
        await sleep(2000);
        await page.mouse('mouseMoved', W - 5, 5);
        await sleep(600);
        const fit = await page.evaluate(`(() => {
            const drawer = document.querySelector('[data-shop-drawer]').getBoundingClientRect();
            const list = document.querySelector('[data-shop-cards]');
            const lr = list.getBoundingClientRect();
            const cards = [...document.querySelectorAll('[data-shop-row]')];
            const out = { drawerTop: drawer.top, drawerHeight: drawer.height, windowHeight: innerHeight,
                coveredPct: Math.round(1000 * (innerHeight - drawer.top) / innerHeight) / 10,
                listWidth: lr.width, cards: cards.length, card: null, fullyVisible: 0, problems: [] };
            for (const c of cards) {
                const r = c.getBoundingClientRect();
                out.card = out.card || { width: r.width, height: r.height };
                if (r.left >= lr.left - 0.5 && r.right <= lr.right + 0.5) out.fullyVisible++;
                if (c.scrollHeight > c.clientHeight + 0.5) out.problems.push(c.dataset.shopRow + ' overflows its height by ' + (c.scrollHeight - c.clientHeight));
                for (const el of c.querySelectorAll('[data-cost-line], [data-shop-pill], [data-shop-more]')) {
                    const e = el.getBoundingClientRect();
                    if (e.bottom > r.bottom + 0.5 || e.right > r.right + 0.5) out.problems.push(c.dataset.shopRow + ' line cut off: ' + (el.dataset.costItem || el.dataset.shopPill || 'more'));
                }
                for (const n of c.querySelectorAll('[data-item-bar-name]')) {
                    if (n.scrollWidth > n.clientWidth + 0.5) out.problems.push(c.dataset.shopRow + ' name overflows: ' + n.textContent);
                    out.nameLines = Math.max(out.nameLines || 0, Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight)));
                }
                const lines = c.querySelectorAll('[data-cost-line]');
                if (lines.length) {
                    const first = lines[0].getBoundingClientRect();
                    out.costLineHeight = first.height;
                    out.maxLines = Math.max(out.maxLines || 0, lines.length);
                }
            }
            return out;
        })()`);
        report[key] = fit;
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: W, height: H, scale: 1 } });
        writeFileSync(path.join(here, `${label}_shop_${key}_1to1.png`), Buffer.from(d.data, 'base64'));
        if (page.consoleErrors.length) report[key].pageErrors = page.consoleErrors;
    } finally {
        await chrome.close();
    }
}
writeFileSync(path.join(here, `${label}_shop_report.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
