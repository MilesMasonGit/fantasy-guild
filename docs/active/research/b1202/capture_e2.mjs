// node capture_e2.mjs <url>
// The Encyclopedia's filters and mastery on the entry, in the running game: one chip, two chips and a
// skill, filters that match nothing, an Oak's chart with its mastery dial, and its box's card.
// Saves e2_*.png beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5467/'] = process.argv.slice(2);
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
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();
    })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(3000);
    // Limes's first lesson bubble lies over the book's corner: close it.
    await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE'); b?.click(); })()`);
    await sleep(400);

    const grab = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, `e2_${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const click = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return false; el.click(); return true; })()`);
    const centre = (sel) => page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(sel)})?.getBoundingClientRect(); return r ? [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)] : null; })()`);
    const open = () => page.evaluate(`(async () => { const { EventBus } = await import('/src/systems/core/EventBus.js'); const { UI_EVENTS } = await import('/src/systems/core/engineEvents.js'); EventBus.publish(UI_EVENTS.OPEN_ENCYCLOPEDIA, {}); })()`);
    const type = (text) => page.evaluate(`(() => { const i = document.querySelector('[data-encyclopedia] input'); const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set; set.call(i, ${JSON.stringify(text)}); i.dispatchEvent(new Event('input', { bubbles: true })); })()`);

    await open();
    await sleep(1800);
    // One chip.
    await click('[data-codex-chip="enemies"]');
    await sleep(500);
    await grab('1_one_chip');
    // Two chips and a skill (with the pointer resting on the skill, its tip showing).
    await click('[data-codex-chip="enemies"]');
    await click('[data-codex-chip="nodes"]');
    await click('[data-codex-chip="buildings"]');
    await click('[data-codex-skill="forestry"]');
    await sleep(500);
    const at = await centre('[data-codex-skill="forestry"]');
    if (at) await page.mouse('mouseMoved', at[0], at[1]);
    await sleep(500);
    await grab('2_two_chips_skill');
    await page.mouse('mouseMoved', 5, 600);
    // Nothing matches.
    await click('[data-codex-chip="nodes"]');
    await click('[data-codex-chip="buildings"]');
    await click('[data-codex-chip="enemies"]');
    await click('[data-codex-skill="smithing"]');
    await sleep(500);
    await grab('3_no_results');
    // Search inside a filter.
    await click('[data-codex-chip="enemies"]');
    await click('[data-codex-chip="items"]');
    await click('[data-codex-skill="mining"]');
    await type('iron');
    await sleep(500);
    await grab('4_search_in_filter');
    // An Oak partway to its next level: its chart shows the dial by the toolbar.
    await page.evaluate(`(async () => {
        const { GameState } = await import('/src/state/GameState.js');
        const { xpForMasteryLevel } = await import('/src/config/registries/mastery.js');
        const { masteryCurve } = await import('/src/config/registries/masteryLadderRegistry.js');
        const curve = masteryCurve();
        GameState.state.progress.mastery.token_oak_tree = xpForMasteryLevel(7, curve) + Math.floor((xpForMasteryLevel(8, curve) - xpForMasteryLevel(7, curve)) * 0.6);
    })()`);
    await type('');
    await click('[data-codex-chip="items"]');
    await click('[data-codex-skill="mining"]');
    await type('oak tree');
    await sleep(400);
    await click('[data-codex-row="token:token_oak_tree"]');
    await sleep(1500);
    await grab('5_entry_mastery');
    const box = await centre('[data-codex-node][data-codex-side="start"]');
    if (box) await page.mouse('mouseMoved', box[0], box[1]);
    await sleep(700);
    await grab('6_card_mastery');
    console.log(JSON.stringify(page.consoleErrors || []).slice(0, 1500));
} finally {
    await chrome.close();
}
