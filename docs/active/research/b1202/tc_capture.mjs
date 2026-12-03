// node tc_capture.mjs <url>
// Brief 1130 S4: the Treasure Chest in the running game. No shipped item is a chest yet (the content
// pack brings the chests and their tables), so this script alone registers a fixture chest through
// the dev server's modules: a Forestry Chest (no art: the placeholder icon) whose table gives Oak
// Wood 3 to 5 (weight 6), Apple Seeds 1 to 2 (weight 3) or a Bird Nest (weight 1). Three go into the
// Bank; the shots are the Bank tile's item info, the Item drawer with its Use, and the drawer after
// opening one and then the other two. Nothing on disk changes.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5614/'] = process.argv.slice(2);
const CHEST = 'item_tc_forestry_chest';
const chrome = await launchChrome({ width: 1920, height: 1080 });
const report = [];
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1080, 1);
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

    const mouse = async (x, y, type = 'mouseMoved') => { await page.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, pointerType: 'mouse' }); };
    const click = async (r) => { await mouse(r.x + r.w / 2, r.y + r.h / 2, 'mousePressed'); await mouse(r.x + r.w / 2, r.y + r.h / 2, 'mouseReleased'); };
    const rect = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const shot = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    const run = (body) => page.evaluate(`(async () => { ${body} })()`, { awaitPromise: true });
    const bank = () => run(`
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        return Object.fromEntries(['${CHEST}', 'item_oak_wood', 'item_apple_seed', 'item_bird_nest'].map(id => [id, InventoryManager.getItemCount(id)]));
    `);

    // The fixture chest and three of it in the Bank, through the dev modules.
    const setup = await run(`
        const items = await import('/src/config/registries/itemRegistry.js');
        const { hasUse } = await import('/src/config/registries/itemUse.js');
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        items.registerItems({
            ${CHEST}: { id: '${CHEST}', name: 'Forestry Chest', type: 'material', tags: ['Material'], stackable: true, description: '',
                chest: { skill: 'forestry', entries: [
                    { itemId: 'item_oak_wood', weight: 6, minQty: 3, maxQty: 5 },
                    { itemId: 'item_apple_seed', weight: 3, minQty: 1, maxQty: 2 },
                    { itemId: 'item_bird_nest', weight: 1, minQty: 1, maxQty: 1 }
                ] } }
        });
        InventoryManager.addItem('${CHEST}', 3);
        return { usable: hasUse(items.getItem('${CHEST}')), held: InventoryManager.getItemCount('${CHEST}') };
    `);
    report.push({ setup, bankBefore: await bank() });
    console.log(JSON.stringify(setup));

    // Open the Bank by its bubble.
    await click(await rect('#bank-bubble-target button'));
    await sleep(1200);
    const tile = await rect(`[data-bank-item="${CHEST}"]`);
    report.push({ tile });
    // The tile's item info on hover.
    await mouse(tile.x + tile.w / 2, tile.y + tile.h / 2);
    await sleep(900);
    report.push({ tip: await page.evaluate(`(() => { const t = document.querySelector('[data-tip-layer]'); return t ? t.textContent : null; })()`) });
    await shot('tc_01_bank_chest_item_info.png');

    // The Item drawer: the chest's Use.
    await click(tile);
    await sleep(900);
    await mouse(700, 700);
    await sleep(400);
    const drawer = () => page.evaluate(`(() => { const d = document.querySelector('[data-item-drawer]'); return d ? { shown: d.getAttribute('data-item-drawer'), use: d.querySelector('[data-item-drawer-use]')?.textContent ?? null, result: d.querySelector('[data-item-use-result]')?.textContent ?? null } : null; })()`);
    report.push({ drawerOpened: await drawer() });
    await shot('tc_02_drawer_chest_use.png');

    // Use 1: one chest opened.
    await click(await rect('[data-item-drawer] [data-item-amount-preset="one"]') || await rect('[data-item-drawer] [data-item-amount-preset]'));
    await sleep(300);
    await click(await rect('[data-item-drawer] [data-item-drawer-use]'));
    await sleep(900);
    report.push({ openedOne: await drawer(), bank: await bank() });
    await shot('tc_03_drawer_opened_one.png');

    // The other two at once (All).
    const all = await rect('[data-item-drawer] [data-item-amount-preset="all"]');
    if (all) {
        await click(all);
        await sleep(300);
        await click(await rect('[data-item-drawer] [data-item-drawer-use]'));
        await sleep(900);
    }
    report.push({ openedRest: await drawer(), bank: await bank() });
    await shot('tc_04_drawer_opened_rest.png');
} finally {
    await chrome.close();
}
const out = JSON.stringify(report, null, 1);
writeFileSync(path.join(here, 'tc_report.json'), out);
console.log(out);
