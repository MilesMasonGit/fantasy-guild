// node capture_game.mjs <url>
// The running game (a dev server's), a new guild: some stacks given to the Bank, then the Item
// drawer's Sell amount, its confirm, and the Bank's Sell selected window, each driven by clicks.
// Saves PNGs and game_report.json beside this file. Nothing under src/ or data/ changes.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5391/'] = process.argv.slice(2);
const W = 1600;
const H = 900;

const chrome = await launchChrome({ width: W, height: H });
const report = {};
const ev = (page, js) => page.evaluate(`(async () => { ${js} })()`);
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    const clicked = await ev(page, `const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true;`);
    if (!clicked) throw new Error('no New Game button');
    await sleep(2000);
    await ev(page, `
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);

    const grab = async (clip, name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 } } : {}) });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const rectOf = (sel) => ev(page, `const el = document.querySelector('${sel}'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`);

    // The QA panel's Give does InventoryManager.addItem; the same call here.
    report.given = await ev(page, `
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const { getCoins } = await import('/src/systems/inventory/Coins.js');
        InventoryManager.addItem('item_copper_ingot', 12);
        InventoryManager.addItem('item_flour', 7);
        InventoryManager.addItem('item_dough', 1);
        return { ingot: InventoryManager.getItemCount('item_copper_ingot'), coins: getCoins() };`);
    // Open the Bank by its bubble (a real click: the orb ignores one outside its circle).
    const orb = await rectOf('#bank-bubble-target button');
    await page.click(orb.x + orb.width / 2, orb.y + orb.height / 2);
    await sleep(1200);
    report.bankOpen = await ev(page, `return !!document.querySelector('[data-item-drawer]');`);
    await ev(page, `document.querySelector('button[data-bank-item="item_copper_ingot"]')?.click();`);
    await sleep(600);
    const drawerState = () => ev(page, `
        const d = document.querySelector('[data-item-drawer]');
        return {
            shown: d?.getAttribute('data-item-drawer'),
            picked: [...d.querySelectorAll('[data-item-amount-preset][data-picked="true"]')].map(b => b.getAttribute('data-item-amount-preset')),
            slider: d.querySelector('[data-item-amount-slider]')?.value ?? null,
            box: d.querySelector('[data-item-amount-box]')?.value ?? null,
            sell: d.querySelector('[data-item-drawer-sell]')?.textContent ?? null,
            confirm: d.querySelector('[data-item-drawer-sell-confirm]')?.textContent ?? null
        };`);
    report.drawerOpened = await drawerState();
    const footer = async (name) => {
        const r = await ev(page, `const d = document.querySelector('[data-item-drawer]'); const f = d.querySelector('footer'); const a = d.getBoundingClientRect(); const b = f.getBoundingClientRect(); return { x: a.x, y: b.y - 60, width: a.width, height: b.height + 60 };`);
        await grab(r, name);
    };
    await footer('sell_inline');
    // Type 30 in the number box with the keyboard: it holds to the stack (12).
    const box = await rectOf('[data-item-drawer] [data-item-amount-box]');
    await page.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.click(box.x + box.width / 2, box.y + box.height / 2);
    await ev(page, `document.querySelector('[data-item-drawer] [data-item-amount-box]').select();`);
    await page.send('Input.insertText', { text: '30' });
    await sleep(200);
    report.typed30 = await drawerState();
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
    // Back to Half by its chip, then Sell: the confirm.
    const half = await rectOf('[data-item-drawer] [data-item-amount-preset="half"]');
    await page.click(half.x + half.width / 2, half.y + half.height / 2);
    await sleep(200);
    report.backToHalf = await drawerState();
    const sell = await rectOf('[data-item-drawer] [data-item-drawer-sell]');
    await page.click(sell.x + sell.width / 2, sell.y + sell.height / 2);
    await sleep(300);
    report.confirming = await drawerState();
    await footer('sell_confirm');
    const yes = await rectOf('[data-item-drawer] [data-item-drawer-sell-yes]');
    await page.click(yes.x + yes.width / 2, yes.y + yes.height / 2);
    await sleep(300);
    report.afterSell = await ev(page, `
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const { getCoins } = await import('/src/systems/inventory/Coins.js');
        return { ingot: InventoryManager.getItemCount('item_copper_ingot'), coins: getCoins(), topBar: document.querySelector('[data-mat-coins-count]')?.textContent ?? null };`);

    // Select mode: three stacks, Sell selected, the window.
    await ev(page, `[...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Select')?.click();`);
    await sleep(300);
    for (const id of ['item_copper_ingot', 'item_flour', 'item_dough']) {
        await ev(page, `document.querySelector('button[data-bank-item="${id}"]')?.click();`);
        await sleep(150);
    }
    await ev(page, `document.querySelector('[data-bank-sell-selected]')?.click();`);
    await sleep(900);
    const popupState = () => ev(page, `
        const p = document.querySelector('[data-bank-sell-popup]');
        if (!p) return null;
        return {
            every: [...p.querySelectorAll('[data-bank-sell-every-preset][data-picked="true"]')].map(b => b.getAttribute('data-bank-sell-every-preset')),
            lines: [...p.querySelectorAll('[data-bank-sell-line]')].map(l => ({ id: l.getAttribute('data-bank-sell-line'), box: l.querySelector('[data-item-amount-box]')?.value ?? '(stack of 1)', pay: l.querySelector('[data-bank-sell-line-pay]')?.textContent })),
            total: p.querySelector('[data-bank-sell-confirm]')?.textContent
        };`);
    report.popupOpened = await popupState();
    const panel = async (name) => {
        const r = await ev(page, `const p = document.querySelector('[data-bank-sell-popup]'); let el = p; while (el && el.parentElement && !el.getAttribute?.('id')?.startsWith('headlessui-dialog-panel')) el = el.parentElement; const r = (el && el !== document.body ? el : p).getBoundingClientRect(); return { x: r.x - 6, y: r.y - 6, width: r.width + 12, height: r.height + 12 };`);
        await grab(r, name);
    };
    await panel('sell_popup');
    // The bar's All, then one line's own 1: the line holds.
    const all = await rectOf('[data-bank-sell-every-preset="all"]');
    await page.click(all.x + all.width / 2, all.y + all.height / 2);
    await sleep(200);
    report.everyAll = await popupState();
    const one = await rectOf('[data-bank-sell-line="item_flour"] [data-item-amount-preset="one"]');
    await page.click(one.x + one.width / 2, one.y + one.height / 2);
    await sleep(200);
    report.flourOne = await popupState();
    await panel('sell_popup_changed');
    const coinsBefore = await ev(page, `const { getCoins } = await import('/src/systems/inventory/Coins.js'); return getCoins();`);
    const ok = await rectOf('[data-bank-sell-yes]');
    await page.click(ok.x + ok.width / 2, ok.y + ok.height / 2);
    await sleep(900);
    report.afterPopup = await ev(page, `
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const { getCoins } = await import('/src/systems/inventory/Coins.js');
        return { coinsBefore: ${coinsBefore}, coins: getCoins(), ingot: InventoryManager.getItemCount('item_copper_ingot'), flour: InventoryManager.getItemCount('item_flour'), dough: InventoryManager.getItemCount('item_dough'), popupGone: !document.querySelector('[data-bank-sell-popup]') };`);
    report.errors = await ev(page, `return (window.__errors || []).slice(0, 5);`);
} catch (e) {
    report.error = String(e?.stack || e);
} finally {
    writeFileSync(path.join(here, 'game_report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    await chrome.close();
}
