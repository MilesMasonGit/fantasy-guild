// node capture_e3.mjs <url>
// The Encyclopedia's inspection pane in the running game: an item's info, a Token's card (two
// skills), an enemy's card; the Oak Tree's regrow caption; a Token card on the mat with its book
// button, resting and hovered. Saves e3_*.png beside this file and prints where the focus box
// stands against the pane after each selection.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5468/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clicked = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true; })()`);
    if (!clicked) throw new Error('no New Game button');
    await sleep(2000);
    await page.evaluate(`(() => {
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();
    })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(3000);
    await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE'); b?.click(); })()`);
    await sleep(400);

    const grab = async (name, clip = null) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 3 } } : {}) });
        writeFileSync(path.join(here, `e3_${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const rect = (sel) => page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) } : null; })()`);
    const clickAt = async (sel) => {
        const r = await rect(sel);
        if (!r) throw new Error(`nothing at ${sel}`);
        await page.click(r.x + Math.round(r.w / 2), r.y + Math.round(r.h / 2));
    };
    const open = () => page.evaluate(`(async () => { const { EventBus } = await import('/src/systems/core/EventBus.js'); const { UI_EVENTS } = await import('/src/systems/core/engineEvents.js'); EventBus.publish(UI_EVENTS.OPEN_ENCYCLOPEDIA, {}); })()`);
    const type = (text) => page.evaluate(`(() => { const i = document.querySelector('[data-encyclopedia] input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(text)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    const pick = async (term, key) => {
        if (await rect('[data-codex-contents]')) await clickAt('[data-codex-contents]');
        await sleep(300);
        await type(term);
        await sleep(400);
        await clickAt(`[data-codex-row="${key}"]`);
        await sleep(1500);
    };
    /** The focus box against the pane: they must not overlap. */
    const clear = async (label) => {
        const pane = await rect('[data-codex-pane]');
        const focus = await rect('[data-codex-node][data-focus="true"]');
        const over = pane && focus && focus.x < pane.x + pane.w && focus.x + focus.w > pane.x && focus.y < pane.y + pane.h && focus.y + focus.h > pane.y;
        console.log(label, JSON.stringify({ pane, focus, overlaps: !!over }));
    };
    // The Oak partway to a level, so its mastery shows.
    await page.evaluate(`(async () => {
        const { GameState } = await import('/src/state/GameState.js');
        const { xpForMasteryLevel } = await import('/src/config/registries/mastery.js');
        const { masteryCurve } = await import('/src/config/registries/masteryLadderRegistry.js');
        GameState.state.progress.mastery.token_oak_tree = xpForMasteryLevel(7, masteryCurve()) + 4;
    })()`);

    await open();
    await sleep(1800);
    // 1. An item, chosen from the list.
    await pick('iron ingot', 'item:item_iron_ingot');
    await clear('ingot');
    await grab('1_item_pane');
    // 2. Another box selected replaces it: Iron Ore, then its vein (a Mining Token).
    await clickAt('[data-codex-node][data-codex-key="item:item_iron_ore"][data-codex-side="in"]');
    await sleep(1200);
    await clear('ore');
    await clickAt('[data-codex-node][data-codex-key="token:token_iron_ore_vein"]');
    await sleep(1200);
    await clear('vein');
    await grab('2_token_pane_mining');
    // 3. A Forestry Token: the Oak Tree, its card with its mastery, its chart's regrow caption.
    await pick('oak tree', 'token:token_oak_tree');
    await clear('oak');
    await grab('3_token_pane_forestry');
    // 4. An enemy.
    await pick('goblin', 'token:token_goblin');
    await clear('goblin');
    await grab('4_enemy_pane');
    // 5. The Oak's chart with the pane shut: the regrow caption, close up too.
    await pick('oak tree', 'token:token_oak_tree');
    await clickAt('[data-codex-pane] [data-card-close]');
    await sleep(1200);
    await grab('5_oak_regrow_caption');
    const cap = await rect('[data-codex-caption="regrowFrom"]');
    console.log('caption', JSON.stringify(cap), await page.evaluate(`document.querySelector('[data-codex-caption="regrowFrom"]')?.textContent`));
    if (cap) await grab('5b_oak_regrow_caption_zoom', { x: cap.x - 20, y: cap.y - 30, width: cap.w + 260, height: cap.h + 60 });
    // 6. A Token card on the mat: the band's three buttons, then the book hovered.
    await page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
    await sleep(800);
    await page.evaluate(`(() => { const el = [...document.querySelectorAll('[data-token-id]')].find(e => e.oncontextmenu !== undefined); el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); })()`);
    await sleep(900);
    await grab('6_mat_card');
    const band = await rect('[data-token-card-popup] [data-card-block="name"]');
    const book = await rect('[data-token-card-popup] [data-card-look-up]');
    if (book) await page.mouse('mouseMoved', book.x + Math.round(book.w / 2), book.y + Math.round(book.h / 2));
    await sleep(500);
    if (band) await grab('6b_mat_card_book_hover_zoom', { x: band.x + band.w - 140, y: band.y - 4, width: 144, height: band.h + 8 });
    // At rest (the pointer off the card), then the X hovered: the same outline as the book's.
    await page.mouse('mouseMoved', 1000, 1000);
    await sleep(500);
    if (band) await grab('6c_mat_card_book_rest_zoom', { x: band.x + band.w - 140, y: band.y - 4, width: 144, height: band.h + 8 });
    const x = await rect('[data-token-card-popup] [data-card-close]');
    if (x) await page.mouse('mouseMoved', x.x + Math.round(x.w / 2), x.y + Math.round(x.h / 2));
    await sleep(500);
    if (band) await grab('6d_mat_card_x_hover_zoom', { x: band.x + band.w - 140, y: band.y - 4, width: 144, height: band.h + 8 });
    console.log(JSON.stringify(page.consoleErrors || []).slice(0, 1500));
} finally {
    await chrome.close();
}
