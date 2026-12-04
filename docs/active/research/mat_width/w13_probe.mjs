// node docs/active/research/mat_width/w13_probe.mjs
// Brief 1070 W0: what the pointer meets at the mat's left edge, now that the mat lies under the bubble
// menu's box: a dev server of this checkout, headless Chrome, a new guild by real clicks, then
// `elementFromPoint` along the mat's left strip and on each orb, at 1920 x 1017 with the menu left,
// and with the menu on the right. Prints the findings; stops the server and Chrome.
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';
import { newGuild } from '../../../../bench/browser/movingCases.mjs';

const PROBE = `(() => {
    const fp = document.querySelector('[data-mat-footprint]').getBoundingClientRect();
    const nav = document.querySelector('nav[data-bubble-menu-side]').getBoundingClientRect();
    const onMat = (el) => !!el?.closest('[data-board-origin]');
    const rows = [];
    for (let y = 120; y < 900; y += 40) {
        const x = fp.left + 4;
        const el = document.elementFromPoint(x, y);
        rows.push(onMat(el) ? 'mat' : (el?.closest('[data-nav-bubble]') ? 'orb' : (el?.closest('nav') ? 'NAV' : el?.tagName)));
    }
    const orbs = [...document.querySelectorAll('[data-nav-bubble] [data-alpha-circle]')].map(o => {
        const r = o.getBoundingClientRect();
        const el = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return el?.closest('[data-alpha-circle]') === o;
    });
    return { mat: [fp.left, fp.right], nav: [nav.left, nav.right], leftEdge: rows.join(','), orbsTakeTheirClick: orbs };
})()`;

const server = await startDevServer();
const chrome = await launchChrome({ width: 1920, height: 1017 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1017, 1);
    await newGuild(page, server.url);
    await page.mouse('mouseMoved', 1000, 600);
    await sleep(800);
    console.log('menu left', JSON.stringify(await page.evaluate(PROBE)));
    // Settings opens beside the nav, past the furthest a hovered orb and its name reach.
    const gear = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-nav-bubble] [data-alpha-circle]')].find(o => o.getAttribute('aria-label') === 'Settings'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    await page.click(gear.x, gear.y);
    await sleep(1200);
    console.log('settings', JSON.stringify(await page.evaluate(`(() => {
        const m = document.querySelector('[data-beside-nav]');
        const orbs = [...document.querySelectorAll('[data-nav-bubble] [data-alpha-circle]')].map(o => o.getBoundingClientRect().right);
        return { windowLeft: m ? m.getBoundingClientRect().left : null, orbsRightmostNow: Math.max(...orbs) };
    })()`)));
    await page.click(gear.x, gear.y);
    await sleep(800);
    await page.evaluate(`(async () => { const { SettingsManager } = await import('/src/systems/core/SettingsManager.js'); SettingsManager.set('ui.bubbleMenuRight', true); })()`);
    await sleep(1500);
    const right = await page.evaluate(`(() => {
        const fp = document.querySelector('[data-mat-footprint]').getBoundingClientRect();
        const nav = document.querySelector('nav[data-bubble-menu-side]');
        const corner = document.querySelector('[data-banner-corner]')?.getBoundingClientRect();
        return { side: nav?.getAttribute('data-bubble-menu-side'), mat: [fp.left, fp.right], nav: nav ? [nav.getBoundingClientRect().left, nav.getBoundingClientRect().right] : null, corner: corner ? [corner.left, corner.right] : null };
    })()`);
    console.log('menu right', JSON.stringify(right));
    if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors.slice(0, 5));
} finally {
    await chrome.close();
    await server.close();
}
process.exit(0);
