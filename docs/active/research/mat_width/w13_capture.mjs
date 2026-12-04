// node docs/active/research/mat_width/w13_capture.mjs [tag]
// Brief 1070 W0, the 13-step mat as built: a dev server of this checkout on its own port and Vite
// cache, headless Chrome on a throwaway profile, a new guild by real clicks (lessons off). Writes
// w13_<tag>_*.png and w13_<tag>_layout.json beside this file, then stops the server and Chrome:
//   - the mat at 1920 x 1017 and 1920 x 1080 with a banner up, and with the Atlas orb hovered;
//   - the fit and the Tokens' drawn size at five windows;
//   - the Atlas: a frontier place's map preview and the Starter Camp's place picture;
//   - a place settled from the World Map (the QA panel's settle scene meets its price), at arrival;
//   - an old 12-step save (src/tests/fixtures/saveOn12Steps.json) loaded and widened.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', '..');
const TAG = process.argv[2] || 'built';
const WINDOWS = [[1920, 1017], [1920, 1080], [1600, 1000], [2560, 1440], [1024, 700]];
const out = (name) => path.join(here, `w13_${TAG}_${name}`);
const layout = {};

const MEASURE = `(() => {
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: +b.left.toFixed(1), t: +b.top.toFixed(1), r: +b.right.toFixed(1), b: +b.bottom.toFixed(1), w: +b.width.toFixed(1) }; };
    const fp = document.querySelector('[data-mat-footprint]');
    const origin = document.querySelector('[data-board-origin]');
    const sizes = {};
    document.querySelectorAll('[data-token-art="true"]').forEach(t => {
        const img = t.querySelector('img:not([data-sprite-shadow])');
        if (!img || !img.naturalWidth) return;
        const k = img.naturalWidth + '->' + +img.getBoundingClientRect().width.toFixed(2);
        sizes[k] = (sizes[k] || 0) + 1;
    });
    const orbs = [...document.querySelectorAll('[data-nav-bubble]')].map(b => {
        const o = b.querySelector('[data-alpha-circle]');
        const ob = o.getBoundingClientRect();
        const slide = b.querySelector('[data-bubble-slide]');
        const px = slide ? parseFloat(getComputedStyle(slide).getPropertyValue('--px')) || 0 : 0;
        return { label: o.getAttribute('aria-label'), reach: Number(b.getAttribute('data-orb-reach')), drawnRight: +(ob.right - 2 * px).toFixed(1), box: r(b) };
    });
    const corner = document.querySelector('[data-banner-corner]');
    const cornerFrame = corner?.closest('[class*="pointer-events-auto"]') || corner;
    return {
        vw: innerWidth, vh: innerHeight,
        scale: Number(origin?.getAttribute('data-board-scale')),
        naturalW: Number(origin?.getAttribute('data-natural-width')),
        mat: r(fp), column: r(fp?.parentElement), nav: r(document.querySelector('nav[data-bubble-menu-side]')),
        tokenSizes: sizes, orbs,
        corner: r(cornerFrame), banners: r(document.querySelector('[data-banners-list]')),
        stubs: r(document.querySelector('[data-stub-column]') || document.querySelector('.gi-stub')),
        controls: r(document.querySelector('[data-mat-controls-button]')),
        topBar: r(document.querySelector('[data-mat-top-bar]'))
    };
})()`;

const clickButton = (page, text) => page.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === ${JSON.stringify(text)} || b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(text)}));
    if (b) b.click();
    return !!b;
})()`);

async function clickMiddle(page, selector) {
    const at = await page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
    if (!at) throw new Error(`nothing at ${selector}`);
    await page.click(at.x, at.y);
}

async function openAtlas(page) {
    // A real click on the orb: the menu's own box lets the pointer through, the bubble takes it.
    await clickMiddle(page, '#atlas-bubble-target [data-alpha-circle]');
    try {
        await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 120000 });
    } catch (err) {
        await shot(page, 'atlas_failed');
        throw err;
    }
}

async function shot(page, name) {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(out(`${name}.png`), Buffer.from(data, 'base64'));
    console.log('shot', name);
}

async function hoverOrb(page, label) {
    const at = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-nav-bubble]')].find(b => (b.querySelector('[data-alpha-circle]')?.getAttribute('aria-label') || '') === ${JSON.stringify(label)}); if (!b) return null; const o = b.querySelector('[data-alpha-circle]').getBoundingClientRect(); return { x: o.left + o.width / 2, y: o.top + o.height / 2, l: o.left }; })()`);
    if (!at) return null;
    await page.mouse('mouseMoved', 2, at.y);
    await sleep(150);
    await page.mouse('mouseMoved', at.x, at.y);
    await sleep(700);
    const after = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-nav-bubble]')].find(b => (b.querySelector('[data-alpha-circle]')?.getAttribute('aria-label') || '') === ${JSON.stringify(label)}); const o = b.querySelector('[data-alpha-circle]').getBoundingClientRect(); return { l: o.left, r: o.right }; })()`);
    return { tuckedLeft: +at.l.toFixed(1), poppedLeft: +after.l.toFixed(1), poppedRight: +after.r.toFixed(1), slide: +(after.l - at.l).toFixed(1) };
}

const server = await startDevServer();
const chrome = await launchChrome({ width: 1920, height: 1017 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1017, 1);
    await page.navigate(server.url + '/');
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await clickButton(page, 'NEW GAME');
    await page.waitFor(`[...document.querySelectorAll('button')].some(b => /begin/i.test(b.textContent || ''))`, { timeoutMs: 90000 });
    await sleep(1200);
    const lessons = await page.evaluate(`(() => { const s = document.querySelector('[role="switch"]'); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, on: s.getAttribute('aria-checked') }; })()`);
    if (lessons?.on === 'true') { await page.click(lessons.x, lessons.y); await sleep(300); }
    await clickButton(page, 'BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-art="true"]').length > 3`, { timeoutMs: 120000 });
    await sleep(3000);
    for (let i = 0; i < 3; i++) { await clickButton(page, 'CLOSE'); await sleep(300); }
    // A banner up for the corner: an event lands (the Special event! banner).
    const landed = await page.evaluate(`(() => { const G = window.Game; const e = G.EventClock.fittingEvents(); return e.length ? G.EventClock.landNow(e[0].id).success : false; })()`);
    console.log('event landed', landed);
    await sleep(1500);

    for (const [w, h] of WINDOWS) {
        await page.setViewport(w, h, 1);
        await page.mouse('mouseMoved', Math.round(w * 0.55), Math.round(h * 0.6));
        await sleep(1600);
        const m = await page.evaluate(MEASURE);
        if (w === 1920) {
            await shot(page, `newguild_${w}x${h}`);
            m.hover = await hoverOrb(page, 'Atlas');
            m.hoverMeasure = await page.evaluate(MEASURE);
            await shot(page, `orb_hovered_${w}x${h}`);
            await page.mouse('mouseMoved', Math.round(w * 0.55), Math.round(h * 0.6));
            await sleep(500);
        }
        layout[`newguild_${w}x${h}`] = m;
        console.log(w, h, 'fit', m.scale, 'mat', m.mat?.l, m.mat?.r, 'tokens', JSON.stringify(m.tokenSizes));
    }
    await page.setViewport(1920, 1017, 1);
    await sleep(1500);

    // The Atlas: a frontier place's map preview, then the Starter Camp's place picture.
    const frontier = await page.evaluate(`(() => { const W = window.Game.World; const s = W.cellStatesNow(); const c = W.currentWorld().cells.find(c => c.ring === 1 && s.get(c.id) === 'frontier'); return c ? c.id : null; })()`);
    await page.mouse('mouseMoved', 1000, 600);
    await sleep(500);
    await openAtlas(page);
    await sleep(2000);
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="${frontier}"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(3000);
    await shot(page, 'atlas_frontier_preview');
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="0,0"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(3000);
    await shot(page, 'atlas_camp_picture');
    await page.key('Escape', 'Escape', 27);
    await sleep(1500);

    // A place settled from the World Map, at arrival.
    await page.evaluate(`(async () => (await import('/src/ui/dev/settleScene.js')).setUpSettleScene())()`);
    await sleep(800);
    await openAtlas(page);
    await sleep(1800);
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="${frontier}"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(2500);
    const pressed = await page.evaluate(`(() => { const b = document.querySelector('[data-world-settle="${frontier}"]'); if (b) b.click(); return !!b; })()`);
    console.log('settle pressed', pressed);
    await page.waitFor(`(() => !document.querySelector('[data-world-map]'))()`, { timeoutMs: 60000 }).catch(() => {});
    await sleep(6000);
    await clickButton(page, 'CLOSE');
    await sleep(1500);
    layout.settled = await page.evaluate(`(() => { const t = window.Game.BoardState.tokens(); const xs = t.map(t => t.x); return { region: window.Game.Atlas.activeRegion()?.flavourName, tokens: t.length, minX: Math.min(...xs), maxX: Math.max(...xs) }; })()`);
    await shot(page, 'settled_place');

    // An old 12-step save, loaded: written into this slot and the page reloaded, as the QA panel's button does.
    const save = fs.readFileSync(path.join(root, 'src', 'tests', 'fixtures', 'saveOn12Steps.json'), 'utf8');
    await page.evaluate(`(async () => { const S = window.Game.SaveManager; await S.restoreAndReload(S.getCurrentSlot(), ${JSON.stringify(save)}); })()`).catch(() => {});
    await sleep(3000);
    await page.waitFor(`!!window.Game && document.querySelectorAll('[data-token-art="true"]').length > 3`, { timeoutMs: 120000 });
    await sleep(4000);
    for (let i = 0; i < 3; i++) { await clickButton(page, 'CLOSE'); await sleep(300); }
    await page.mouse('mouseMoved', 1000, 600);
    await sleep(800);
    layout.oldSave = await page.evaluate(`(() => { const G = window.Game; const t = G.BoardState.tokens(); const xs = t.map(t => t.x); return { stamp: G.GameState.state.meta.matSteps, region: G.Atlas.activeRegion()?.flavourName, tokens: t.length, minX: Math.min(...xs), maxX: Math.max(...xs), cols: G.Atlas.activeRegion()?.terrain?.cols }; })()`);
    layout.oldSaveMeasure = await page.evaluate(MEASURE);
    await shot(page, 'old12_after_1920x1017');
    if (page.consoleErrors.length) layout.pageErrors = page.consoleErrors.slice(0, 20);
} finally {
    fs.writeFileSync(out('layout.json'), JSON.stringify(layout, null, 1));
    await chrome.close();
    await server.close();
}
process.exit(0);
