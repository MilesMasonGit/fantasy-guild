// Before / after shots for the item-bar tips batch, 1:1: node tips_capture.mjs <url> <label>
// A new game in a throwaway headless Chrome, in memory only (nothing on disk).
// - The open Shop at 1920 x 1080 and 1366 x 768, with its fit report (cards across, mat covered,
//   name rows of each cost line).
// - Item info: the Bank tooltip of Limeade (a drink), a Copper Pickaxe (a tool) and Oak Wood (a material).
// - A hovered item bar: a Token card's Loot row and a Shop cost line, with whatever tooltip shows.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5991/', label = 'after'] = process.argv.slice(2);
const report = {};

async function newGame(W, H) {
    const chrome = await launchChrome({ width: W, height: H });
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
        InventoryManager.addItem('item_limeade', 3);
        InventoryManager.addItem('item_copper_pickaxe', 1);
        InventoryManager.addItem('item_oak_wood', 1234);
    })()`, { awaitPromise: true });
    const box = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const clickSel = async (sel) => {
        const b = await box(sel);
        if (!b) throw new Error(`nothing at ${sel}`);
        await page.click(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
    };
    const hoverSel = async (sel) => {
        const b = await box(sel);
        if (!b) return false;
        await page.mouse('mouseMoved', Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
        await sleep(900);
        return true;
    };
    const away = async () => { await page.mouse('mouseMoved', W - 5, 5); await sleep(500); };
    const shotClip = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    // The box of every element matched, together, padded.
    const unionOf = (sels, pad = 6) => page.evaluate(`(() => {
        const rs = ${JSON.stringify(sels)}.flatMap(s => [...document.querySelectorAll(s)]).map(e => e.getBoundingClientRect()).filter(r => r.width);
        if (!rs.length) return null;
        const x = Math.max(0, Math.min(...rs.map(r => r.left)) - ${pad}), y = Math.max(0, Math.min(...rs.map(r => r.top)) - ${pad});
        const r = Math.min(innerWidth, Math.max(...rs.map(r => r.right)) + ${pad}), b = Math.min(innerHeight, Math.max(...rs.map(r => r.bottom)) + ${pad});
        return { x: Math.floor(x), y: Math.floor(y), width: Math.ceil(r - x), height: Math.ceil(b - y) };
    })()`);
    const tipNow = () => page.evaluate(`(() => { const t = document.querySelector('[data-tooltip]'); return t ? t.textContent : null; })()`);
    return { chrome, page, box, clickSel, hoverSel, away, shotClip, unionOf, tipNow };
}

const SHOP_FIT = `(() => {
    const drawer = document.querySelector('[data-shop-drawer]').getBoundingClientRect();
    const list = document.querySelector('[data-shop-cards]');
    const lr = list.getBoundingClientRect();
    const cards = [...document.querySelectorAll('[data-shop-row]')];
    const out = { drawerTop: drawer.top, drawerHeight: drawer.height, windowHeight: innerHeight,
        coveredPct: Math.round(1000 * (innerHeight - drawer.top) / innerHeight) / 10,
        listWidth: lr.width, cards: cards.length, card: null, fullyVisible: 0, problems: [], names: {} };
    for (const c of cards) {
        const r = c.getBoundingClientRect();
        out.card = out.card || { width: r.width, height: r.height };
        if (r.left >= lr.left - 0.5 && r.right <= lr.right + 0.5) out.fullyVisible++;
        if (c.scrollHeight > c.clientHeight + 0.5) out.problems.push(c.dataset.shopRow + ' overflows its height by ' + (c.scrollHeight - c.clientHeight));
        for (const el of c.querySelectorAll('[data-cost-line], [data-shop-more]')) {
            const e = el.getBoundingClientRect();
            if (e.bottom > r.bottom + 0.5 || e.right > r.right + 0.5) out.problems.push(c.dataset.shopRow + ' line cut off: ' + (el.dataset.costItem || 'more'));
        }
        for (const n of c.querySelectorAll('[data-item-bar-name]')) {
            const rows = Math.round(n.getBoundingClientRect().height / parseFloat(getComputedStyle(n).lineHeight));
            out.names[n.textContent] = Math.max(out.names[n.textContent] || 0, rows);
            out.nameRoom = Math.round(n.getBoundingClientRect().width);
        }
        const lines = c.querySelectorAll('[data-cost-line]');
        if (lines.length) {
            out.costLineHeight = lines[0].getBoundingClientRect().height;
            out.maxLines = Math.max(out.maxLines || 0, lines.length);
        }
    }
    return out;
})()`;

for (const [W, H] of [[1920, 1080], [1366, 768]]) {
    const g = await newGame(W, H);
    const key = `${W}x${H}`;
    try {
        await g.clickSel('#shop-bubble-target button');
        await sleep(2000);
        await g.away();
        report[`shop_${key}`] = await g.page.evaluate(SHOP_FIT);
        await g.shotClip(`${label}_shop_${key}_1to1.png`, { x: 0, y: 0, width: W, height: H });
        if (W === 1920) {
            // A Shop cost line hovered: the tooltip it opens, if any.
            await g.hoverSel('[data-shop-row] [data-cost-line] [data-item-bar]');
            report.shopBarTip = await g.tipNow();
            const clip = await g.unionOf(['[data-shop-row]', '[data-tooltip]'], 4);
            await g.shotClip(`${label}_shop_bar_hovered_1to1.png`, clip);
            await g.hoverSel('[data-shop-row] [data-cost-under]');
            report.shopUnderTip = await g.tipNow();
            await g.hoverSel('[data-shop-face]');
            report.shopFaceTip = await g.tipNow();
            await g.away();
            await g.page.key('Escape');
            await sleep(800);

            // Item info: the Bank's tooltips.
            await g.clickSel('#bank-bubble-target button');
            await sleep(2000);
            for (const id of ['item_limeade', 'item_copper_pickaxe', 'item_oak_wood']) {
                await g.away();
                if (!(await g.hoverSel(`[data-bank-item="${id}"]`))) { report[`info_${id}`] = 'no tile'; continue; }
                report[`info_${id}`] = await g.tipNow();
                const clip = await g.unionOf(['[data-tooltip]'], 4);
                if (clip) await g.shotClip(`${label}_item_info_${id.replace('item_', '')}_1to1.png`, clip);
            }
            await g.away();
            await g.page.key('Escape');
            await sleep(800);

            // A Token card's Loot row hovered.
            const tree = await g.page.evaluate(`(() => { const e = [...document.querySelectorAll('[data-token-id]')].find(e => /tree/i.test(e.getAttribute('data-token-type') || e.getAttribute('data-token-id'))) || document.querySelector('[data-token-id]'); return e ? e.getAttribute('data-token-id') : null; })()`);
            const b = await g.box(`[data-token-id="${tree}"]`);
            const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2);
            await g.page.mouse('mouseMoved', x, y);
            await g.page.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
            await g.page.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
            await sleep(1500);
            await g.away();
            if (await g.hoverSel('[data-card-loot-row] ')) {
                report.lootRowTip = await g.tipNow();
                const clip = await g.unionOf(['[data-token-card]', '[data-tooltip]'], 4);
                await g.shotClip(`${label}_card_loot_row_hovered_1to1.png`, clip);
            } else report.lootRowTip = 'no loot row';
        }
        if (g.page.consoleErrors?.length) report[`errors_${key}`] = g.page.consoleErrors;
    } finally {
        await g.chrome.close();
    }
}
writeFileSync(path.join(here, `${label}_report.json`), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 1));
