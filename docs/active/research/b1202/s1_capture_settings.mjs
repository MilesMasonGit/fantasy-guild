// Settings and the Guidebook over the open screen, as the running game draws them: a new guild in
// headless Chrome's throwaway profile on this worktree's own dev server. Settings over the Guild
// Hall (a star picked, the sky panned), the Hall as it was after Escape; the Guidebook over the
// Atlas, then the Bank bubble clicked over it; Settings over the Encyclopedia, closed, the book
// still open; the Atlas under Settings, then the Bank bubble.
//
//     node docs/active/research/b1202/s1_capture_settings.mjs <out dir> [url]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [outDir, url = 'http://localhost:5541/'] = process.argv.slice(2);
if (!outDir) throw new Error('usage: node s1_capture_settings.mjs <out dir> [url]');
mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const report = { shots: [] };
const chrome = await launchChrome({ width: W, height: H });

const clickButton = (page, text) => page.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === ${JSON.stringify(text)} || b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(text)}));
    if (b) b.click();
    return !!b;
})()`);

async function clickMiddle(page, selector) {
    const at = await page.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    if (!at) throw new Error(`nothing at ${selector}`);
    await page.click(at.x, at.y);
}

/** What is open, and whether the bubbles are uncovered (the topmost thing at each bubble is the nav). */
const state = (page) => page.evaluate(`(() => {
    const atPoint = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!top?.closest('nav[data-bubble-menu-side]');
    };
    const sky = document.querySelector('[data-guild-hall-board]');
    const skyRect = sky?.getBoundingClientRect();
    const win = document.querySelector('[data-gi-modal][data-beside-nav]') || document.querySelector('[data-guidebook]');
    return {
        settings: !!document.querySelector('[data-settings-tab]'),
        guidebook: !!document.querySelector('[data-guidebook]'),
        windowLeft: win ? Math.round(win.getBoundingClientRect().left) : null,
        navRight: Math.round(document.querySelector('nav[data-bubble-menu-side]')?.getBoundingClientRect().right ?? -1),
        hallOpen: !!document.querySelector('[data-hall-sky-view]') && document.querySelector('#guild-bubble-target')?.getAttribute('data-nav-bubble') === 'out',
        atlasOpen: document.querySelector('#atlas-bubble-target')?.getAttribute('data-nav-bubble') === 'out',
        encyclopediaOpen: !!document.querySelector('[data-encyclopedia]'),
        bankOpen: document.querySelector('#bank-bubble-target')?.getAttribute('data-nav-bubble') === 'out',
        selectedStar: document.querySelector('[data-hall-node][data-selected="true"]')?.getAttribute('data-hall-node') ?? null,
        hallDrawer: !!document.querySelector('[data-hall-drawer]'),
        skyAt: skyRect ? [Math.round(skyRect.left), Math.round(skyRect.top)] : null,
        bubblesUncovered: ['#guild-bubble-target button', '#bank-bubble-target button', '#atlas-bubble-target button', 'button[aria-label="Settings"]'].map(atPoint)
    };
})()`);

async function shot(page, name, extra = {}) {
    const info = await state(page);
    const data = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data.data, 'base64'));
    report.shots.push({ name, ...extra, ...info });
    console.log(name, JSON.stringify(info));
    return info;
}

const escape = async (page) => {
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(900);
};

try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await clickButton(page, 'NEW GAME');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 90000 });
    await sleep(1500);
    await clickButton(page, 'BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(3000);
    await clickButton(page, 'CLOSE');
    await sleep(800);

    // The Guild Hall: a star picked, the sky panned if it pans.
    await clickMiddle(page, '#guild-bubble-target button');
    await sleep(2500);
    await clickMiddle(page, '[data-hall-node]:not([data-hall-node="' + 'hall' + '"])');
    await sleep(1200);
    const view = await page.evaluate(`(() => { const r = document.querySelector('[data-hall-sky-view]').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + 60), pannable: document.querySelector('[data-hall-sky-view]').getAttribute('data-sky-pannable') }; })()`);
    if (view.pannable === 'true') {
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: view.x, y: view.y, button: 'left', clickCount: 1 });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: view.x - 80, y: view.y + 40, button: 'left' });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: view.x - 80, y: view.y + 40, button: 'left', clickCount: 1 });
        await sleep(600);
    }
    const hallBefore = await shot(page, 's1_00_hall_before');
    await clickMiddle(page, 'button[aria-label="Settings"]');
    await sleep(1200);
    await shot(page, 's1_01_settings_over_hall');
    await escape(page);
    const hallAfter = await shot(page, 's1_02_hall_after_settings_escape');
    report.hallSame = hallBefore.selectedStar === hallAfter.selectedStar && hallBefore.hallDrawer === hallAfter.hallDrawer
        && JSON.stringify(hallBefore.skyAt) === JSON.stringify(hallAfter.skyAt);
    console.log('hall same', report.hallSame);
    await escape(page); // the star's drawer
    await escape(page); // the Hall
    await sleep(1500);

    // The Guidebook over the Atlas, then the Bank bubble over it.
    await clickMiddle(page, '#atlas-bubble-target button');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 60000 });
    await sleep(1800);
    // While a lesson runs Limes's click folds its bubble, so the lessons go off first, in
    // Settings' Game tab, as a player would (Settings opened over the Atlas, closed by Escape).
    await clickMiddle(page, 'button[aria-label="Settings"]');
    await sleep(1000);
    await clickMiddle(page, '[data-settings-tab="game"]');
    await sleep(500);
    await clickMiddle(page, '[data-setting="lessons"] button');
    await sleep(500);
    await escape(page);
    await clickMiddle(page, 'button[data-limes-sprite]');
    await sleep(1000);
    await shot(page, 's1_03_guidebook_over_atlas');
    await clickMiddle(page, '#bank-bubble-target button');
    await sleep(1800);
    await shot(page, 's1_04_bank_after_guidebook');
    await clickMiddle(page, '#bank-bubble-target button');
    await sleep(1200);

    // Settings over the Encyclopedia, closed on its X: the book still open.
    await clickMiddle(page, '#encyclopedia-bubble-target button');
    await sleep(2000);
    await clickMiddle(page, 'button[aria-label="Settings"]');
    await sleep(1200);
    await shot(page, 's1_05_settings_over_encyclopedia');
    await page.evaluate(`(() => { document.querySelector('[data-gi-modal][data-beside-nav] [aria-label="Close"], [data-gi-modal][data-beside-nav] button[title="Close"]')?.click(); })()`);
    await sleep(900);
    let after = await state(page);
    if (after.settings) { await escape(page); after = await state(page); }
    await shot(page, 's1_06_encyclopedia_after_settings_closed');
    await escape(page);
    await sleep(1200);

    // The brief's own check: the Atlas under Settings, then the Bank bubble.
    await clickMiddle(page, '#atlas-bubble-target button');
    await sleep(2200);
    await clickMiddle(page, 'button[aria-label="Settings"]');
    await sleep(1200);
    await shot(page, 's1_07_settings_over_atlas');
    await clickMiddle(page, '#bank-bubble-target button');
    await sleep(1800);
    await shot(page, 's1_08_bank_after_settings');
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, 's1_game_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
