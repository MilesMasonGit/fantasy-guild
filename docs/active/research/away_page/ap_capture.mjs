// node ap_capture.mjs <url> <outDir> <prefix>
// The away page's X and the Load view's slots (T-983), with headless Chrome, from a New Game whose
// save is copied into all three slots at different ages (20 s, 3h 12m, 30 h):
//   <prefix>_load_1366.png / _load_1920.png  the title's Load view
//   <prefix>_away_1366.png / _away_1920.png  "While you were away" after loading the 3h 12m slot
//   <prefix>_after_x_1366.png                 (AP_X=1) the title after the away page's X, Load open
// It prints what it checked as JSON: the Load panel's height, each slot's ring, the columns, and
// with AP_X=1 whether the slot's save is byte for byte the one before the load.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [url, out, prefix = 'shot'] = process.argv.slice(2);
if (!url || !out) throw new Error('usage: node ap_capture.mjs <url> <outDir> <prefix>');
mkdirSync(out, { recursive: true });

const SIZES = [[1366, 768], [1920, 1080]];
const shot = async (page) => (await page.send('Page.captureScreenshot', { format: 'png' })).data;
const centreOf = (page, sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`);
const clickSel = async (page, sel) => {
    const c = await centreOf(page, sel);
    if (!c) throw new Error(`nothing to click: ${sel}`);
    await page.click(c[0], c[1]);
};

const readLoad = (page) => page.evaluate(`(() => {
    const p = document.querySelector('[data-landing-panel]');
    const r = p.getBoundingClientRect();
    return {
        panel: { height: r.height, top: r.top, bottom: r.bottom, fits: r.bottom <= innerHeight },
        slots: [1, 2, 3].map(n => {
            const row = document.querySelector('[data-save-slot="' + n + '"]');
            const ring = row?.querySelector('[data-away-ring]');
            const hb = row?.getBoundingClientRect();
            return { state: row?.getAttribute('data-slot-state'), rowHeight: hb && hb.height,
                ring: ring && { time: ring.textContent, fill: ring.getAttribute('data-away-ring'), tip: ring.getAttribute('data-tip'), size: ring.getBoundingClientRect().width },
                awayStat: row?.querySelector('[data-slot-stat="away"]')?.textContent?.trim() || null };
        })
    };
})()`);

const readAway = (page) => page.evaluate(`(() => {
    const body = document.querySelector('[data-summary-body]');
    return {
        columns: body && [...body.children].map(c => c.getAttribute('data-summary-column')),
        ringOnPage: !!document.querySelector('[data-catch-up-summary] svg circle'),
        x: document.querySelector('[data-summary-x]')?.getAttribute('aria-label'),
        confirm: document.querySelector('[data-summary-close]')?.textContent,
        itemTips: [...document.querySelectorAll('[data-summary-section="items"] [data-item-bar]')].map(b => b.getAttribute('data-tip') || '')
    };
})()`);

const log = {};
const chrome = await launchChrome({ width: 1366, height: 768 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1366, 768);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await page.evaluate(`localStorage.clear(); sessionStorage.clear(); true`);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    const begun = await page.evaluate(`(async () => {
        const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === 'NEW GAME');
        if (!b) return false;
        b.click();
        await new Promise(r => setTimeout(r, 1500));
        const sw = document.querySelector('[data-new-game-lessons] button[role=switch], button[role=switch]');
        if (sw && sw.getAttribute('aria-checked') !== 'false') sw.click();
        await new Promise(r => setTimeout(r, 300));
        document.querySelector('[data-new-game-begin]')?.click();
        return true;
    })()`);
    if (!begun) throw new Error('no New Game button');
    await page.waitFor(`!!document.querySelector('[data-board-origin]')`, { timeoutMs: 60000 });
    await sleep(4000);
    // The save copied into the three slots, dated 20 s, 3h 12m and 30 h ago; then the page reloads
    // to the title with nothing saved over them.
    await page.evaluate(`(() => {
        const G = window.Game;
        G.SaveManager.save(false);
        const json = localStorage.getItem(G.SaveManager.getSlotKey(G.SaveManager.getCurrentSlot()));
        const ages = [20e3, 3 * 3600e3 + 12 * 60e3, 30 * 3600e3];
        const names = ['Fresh Company', 'Lantern Company', 'Old Road Guild'];
        ages.forEach((ago, i) => {
            const d = JSON.parse(json);
            const at = Date.now() - ago;
            d.savedAt = at;
            d.state.meta.lastSavedAt = at;
            d.state.meta.guildName = names[i];
            localStorage.setItem(G.SaveManager.getSlotKey(i), JSON.stringify(d));
        });
        G.SaveManager.isResetting = true;
        location.reload();
        return true;
    })()`).catch(() => {});
    await sleep(1500);
    await page.waitFor('!!window.Game && !!document.querySelector(\'[data-landing-item="load"]\')', { timeoutMs: 120000 });
    await sleep(2000);
    log.slot1Before = await page.evaluate(`localStorage.getItem(window.Game.SaveManager.getSlotKey(1))`);

    await clickSel(page, '[data-landing-item="load"]');
    await sleep(800);
    for (const [w, h] of SIZES) {
        await page.setViewport(w, h);
        await sleep(800);
        await page.mouse('mouseMoved', w - 2, h - 2);
        await sleep(200);
        log[`load_${w}`] = await readLoad(page);
        writeFileSync(path.join(out, `${prefix}_load_${w}.png`), Buffer.from(await shot(page), 'base64'));
    }

    // Load the 3h 12m slot: the catch-up plays, then the away page.
    await page.setViewport(1366, 768);
    await sleep(500);
    await page.evaluate(`[...document.querySelectorAll('[data-save-slot="2"] button')].find(b => /load/i.test(b.textContent)).click(); true`);
    await page.waitFor(`!!document.querySelector('[data-catch-up-summary]')`, { timeoutMs: 300000 });
    await sleep(1500);
    for (const [w, h] of SIZES) {
        await page.setViewport(w, h);
        await sleep(800);
        await page.mouse('mouseMoved', 2, 2);
        await sleep(200);
        log[`away_${w}`] = await readAway(page);
        writeFileSync(path.join(out, `${prefix}_away_${w}.png`), Buffer.from(await shot(page), 'base64'));
    }
    log.slot1AfterCatchUp = (await page.evaluate(`localStorage.getItem(window.Game.SaveManager.getSlotKey(1))`)) === log.slot1Before ? 'unchanged' : 'caught up';

    if (process.env.AP_X) {
        await page.setViewport(1366, 768);
        await sleep(500);
        await clickSel(page, '[data-summary-x]');
        await sleep(1500);
        await page.waitFor('!!window.Game && !!document.querySelector(\'[data-landing-item="load"]\')', { timeoutMs: 120000 });
        await sleep(2000);
        log.titleAfterX = await page.evaluate(`({ menu: !!document.querySelector('[data-landing-view="menu"]'), game: !!document.querySelector('[data-board-origin]'), summary: !!document.querySelector('[data-catch-up-summary]') })`);
        log.slot1AfterX = (await page.evaluate(`localStorage.getItem(window.Game.SaveManager.getSlotKey(1))`)) === log.slot1Before ? 'byte for byte as before the load' : 'CHANGED';
        await clickSel(page, '[data-landing-item="load"]');
        await sleep(800);
        await page.mouse('mouseMoved', 1364, 766);
        log.loadAfterX = await readLoad(page);
        writeFileSync(path.join(out, `${prefix}_after_x_1366.png`), Buffer.from(await shot(page), 'base64'));
    }
    delete log.slot1Before;
    console.log(JSON.stringify(log, null, 1));
} finally {
    await chrome.close();
}
