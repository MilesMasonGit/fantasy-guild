// node capture_game.mjs <url> <prefix>
// The running game: a new guild, the Encyclopedia's opening spread (search and recently viewed), an
// entry's chart, and a Token card's book button. Saves <prefix>_*.png beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5431/', prefix = 'after'] = process.argv.slice(2);
const W = 1920;
const H = 1080;

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    const clicked = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true; })()`);
    if (!clicked) throw new Error('no New Game button');
    await sleep(2000);
    await page.evaluate(`(() => {
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();
    })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(3000);

    const grab = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, `${prefix}_${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const open = () => page.evaluate(`(async () => { const { EventBus } = await import('/src/systems/core/EventBus.js'); const { UI_EVENTS } = await import('/src/systems/core/engineEvents.js'); EventBus.publish(UI_EVENTS.OPEN_ENCYCLOPEDIA, {}); })()`);

    await open();
    await sleep(1800);
    await grab('1_list');
    await page.evaluate(`(() => { const i = document.querySelector('[data-encyclopedia] input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, 'oak'); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
    await sleep(600);
    await grab('2_search');
    await page.evaluate(`(() => { const b = document.querySelector('[data-codex-list] button'); b?.click(); })()`);
    await sleep(1500);
    await grab('3_entry');
    await page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
    await sleep(600);
    // A Token card's band.
    await page.evaluate(`(() => { const el = [...document.querySelectorAll('[data-token-id]')].find(e => e.oncontextmenu !== undefined); el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); })()`);
    await sleep(900);
    await grab('4_card');
    console.log(JSON.stringify(page.consoleErrors || []).slice(0, 1500));
} finally {
    await chrome.close();
}
