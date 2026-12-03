// node t1_capture.mjs <url>
// Brief 1070 T1: a hovered nav orb with its name under it (1920x1080, and 1536x824 at 125 %), the
// names with Settings open beside the nav, and a control that had a browser title showing the
// game's tooltip instead.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5481/'] = process.argv.slice(2);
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
    const rect = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const shot = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    // Hover the orb at rest, then follow it to where it popped out.
    const hoverOrb = async (id) => {
        await page.evaluate('document.activeElement?.blur?.()');
        const rest = await rect(`${id} button`);
        await mouse(rest.x + rest.w / 2, rest.y + rest.h / 2);
        await sleep(500);
        const out = await rect(`${id} button`);
        await mouse(out.x + out.w / 2, out.y + out.h / 2);
        await sleep(400);
        const name = await page.evaluate(`(() => { const n = document.querySelector('${id} [data-nav-name]'); if (!n) return null; const r = n.getBoundingClientRect(); return { text: n.textContent, x: r.x, y: r.y, w: r.width, h: r.height, titles: document.querySelectorAll('[title]').length }; })()`);
        return { rest, out, name };
    };

    for (const [w, h, dpr, orb, file] of [
        [1920, 1080, 1, '#atlas-bubble-target', 't1_orb_name_1920x1080.png'],
        [1536, 824, 1.25, '#encyclopedia-bubble-target', 't1_orb_name_1536x824@1.25.png']
    ]) {
        await page.setViewport(w, h, dpr);
        await mouse(w - 30, h / 2);
        await sleep(1200);
        const r = await hoverOrb(orb);
        report.push({ size: `${w}x${h}@${dpr}`, orb, ...r });
        await shot(file);
    }

    // Settings open beside the nav: another orb still says its name.
    // A real press at the orb's centre: a click off the round orb is ignored.
    const pressOrb = async (sel) => {
        await hoverOrb(sel);
        const r = await rect(`${sel} button`);
        await mouse(r.x + r.w / 2, r.y + r.h / 2, 'mousePressed');
        await mouse(r.x + r.w / 2, r.y + r.h / 2, 'mouseReleased');
        await sleep(1200);
    };
    await page.evaluate(`document.querySelector('nav button[aria-label="Settings"]').closest('[data-nav-bubble]').id = 'settings-orb-t1'`);
    await pressOrb('#settings-orb-t1');
    const settings = await page.evaluate(`document.querySelector('#settings-orb-t1').getAttribute('data-nav-bubble')`);
    // ⚠️ The popped orb slides under the window (the nav is inside the overlay's layer, under the
    // window's), so the pointer stays on the orb's resting place, still inside the nav.
    await page.evaluate('document.activeElement?.blur?.()');
    const shopRest = await rect('#shop-bubble-target button');
    await mouse(shopRest.x + shopRest.w * 0.75, shopRest.y + shopRest.h / 2);
    await sleep(600);
    const withSettings = { rest: shopRest, out: await rect('#shop-bubble-target button'), name: await page.evaluate(`(() => { const n = document.querySelector('#shop-bubble-target [data-nav-name]'); if (!n) return null; const r = n.getBoundingClientRect(); const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return { text: n.textContent, x: r.x, y: r.y, w: r.width, h: r.height, onTop: n.contains(top) }; })()`) };
    report.push({ settingsOpen: settings, tab: await page.evaluate(`!!document.querySelector('[data-settings-tab]')`), titlesInPage: await page.evaluate(`document.querySelectorAll('[title]').length`), ...withSettings });
    await shot('t1_orb_name_settings_open_1536x824@1.25.png');
    await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await sleep(1000);

    // A control that had a browser title: the banners' corner (show/hide), or the Bank's tab.
    await mouse(1000, 400);
    await sleep(300);
    let target = await rect('[data-banner-corner]');
    let which = 'banner corner';
    if (!target) {
        await page.evaluate(`document.querySelector('#bank-bubble-target button').click()`);
        await sleep(1500);
        target = await page.evaluate(`(() => { const e = [...document.querySelectorAll('button[data-tip]')].find(b => /^Tab /.test(b.getAttribute('data-tip'))); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
        which = 'bank tab';
    }
    await mouse(target.x + target.w / 2, target.y + target.h / 2);
    await sleep(250);
    const tip = await page.evaluate(`(() => { const t = document.querySelector('[data-tip-layer]'); return t ? t.textContent : null; })()`);
    report.push({ tooltipOn: which, target, tip, titlesInPage: await page.evaluate(`document.querySelectorAll('[title]').length`) });
    await shot('t1_game_tooltip_1536x824@1.25.png');
} finally {
    await chrome.close();
}
console.log(JSON.stringify(report, null, 1));
