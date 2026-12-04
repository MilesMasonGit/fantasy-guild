// node docs/active/research/top_bar/capture_a.mjs
// The built top bar, layout A (one signboard), in the running game: a dev server of this checkout
// on its own port, headless Chrome, a new guild with 12,480 coins. Shots at four window sizes, one
// with the Encyclopedia open, one with a nav orb's name popped out, one with Demolish on, and one
// after travelling to another place (the QA panel's New ground scene). Each shot's layout (the
// bar, the mat's edges, the logo, the coin slot, the banner window) is saved to a_layout.json,
// with a check that every edge sits on a whole pixel. Stops the server and Chrome after.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(here, { recursive: true });
const SIZES = [[1920, 1080], [1920, 1017], [1600, 1000], [1024, 700]];
const CROP_H = 200;

const server = await startDevServer({ port: 5517 });
const chrome = await launchChrome({ width: 1920, height: 1080 });
const layout = {};
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1080);
    await page.navigate(server.url + '/');
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const click = (label, ends = false) => page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => { const t = b.textContent.trim().toUpperCase(); return ${ends} ? t.endsWith('${label}') : t === '${label}'; })?.click(); })()`);
    await click('NEW GAME');
    await sleep(2000);
    await click('BEGIN', true);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(3000);
    for (let i = 0; i < 3; i++) { await click('CLOSE'); await sleep(400); }
    await page.evaluate(`(async () => (await import('/src/systems/quests/LimesGuide.js')).setLessons(false))()`).catch(() => {});
    await page.evaluate(`(async () => (await import('/src/systems/inventory/Coins.js')).addCoins(12480))()`);
    await sleep(1500);

    const measure = () => page.evaluate(`(() => {
        const r = (s, root = document) => { const e = root.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(v => Math.round(v * 100) / 100); };
        const mat = [...document.querySelectorAll('[data-dnd-surface=board]')][1];
        const m = mat ? mat.getBoundingClientRect() : null;
        const out = {
            bar: r('[data-mat-top-bar]'), board: r('[data-mat-top-bar-board]'), left: r('[data-mat-top-bar-left]'),
            middle: r('[data-mat-top-bar-middle]'), right: r('[data-mat-top-bar-right]'),
            logo: r('[data-mat-logo]'), logoWords: r('[data-mat-logo-text]'), crest: r('[data-mat-logo-crest]'),
            slot: r('[data-mat-coins-slot]'), coins: r('[data-mat-coins-count]'),
            window: r('[data-mat-region-name]'), name: r('[data-mat-region-name-text]'),
            wordsShown: !!document.querySelector('[data-mat-logo-text]') && getComputedStyle(document.querySelector('[data-mat-logo-text]')).display !== 'none',
            nav: r('nav'), corner: r('[data-banners]'), book: r('[data-codex-book]'),
            mat: m ? [m.left, m.top, m.right, m.bottom] : null,
            region: document.querySelector('[data-mat-region-name-text]')?.textContent || null,
            bannerShown: document.querySelector('[data-mat-region-banner]')?.getAttribute('data-mat-region-banner') || null
        };
        const whole = (a) => !a || a.every(v => Math.abs(v - Math.round(v)) < 0.01);
        out.wholePx = { bar: whole(out.bar), board: whole(out.board), slot: whole(out.slot), window: whole(out.window), middle: whole(out.middle) };
        return out;
    })()`);
    const shot = async (name, w, h) => {
        const full = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(full.data, 'base64'));
        const crop = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: w, height: CROP_H, scale: 1 } });
        writeFileSync(path.join(here, `${name}_top.png`), Buffer.from(crop.data, 'base64'));
        layout[name] = await measure();
        console.log('saved', name, JSON.stringify(layout[name]));
    };

    for (const [w, h] of SIZES) {
        await page.setViewport(w, h);
        await sleep(1800);
        await page.mouse('mouseMoved', Math.round(w * 0.55), Math.round(h * 0.7));
        await sleep(300);
        await shot(`a_${w}x${h}`, w, h);
    }
    await page.setViewport(1920, 1080);
    await sleep(1800);

    // A nav orb's name popped out, beside the bar's left end.
    const orb = await page.evaluate(`(() => { const b = document.querySelector('[data-nav-bubble]'); if (!b) return null; const r = b.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`);
    if (orb) {
        await page.mouse('mouseMoved', orb[0], orb[1]);
        await sleep(800);
        await shot('a_nav_popout', 1920, 1080);
        await page.mouse('mouseMoved', 1000, 700);
        await sleep(400);
    }

    // Demolish on: its banner takes the middle.
    await page.evaluate(`(async () => (await import('/src/ui/hooks/useMapMode.js')).setMapMode('demolish'))()`).catch(e => console.log('mode', e.message));
    await sleep(800);
    await shot('a_demolish', 1920, 1080);
    await page.evaluate(`(async () => (await import('/src/ui/hooks/useMapMode.js')).setMapMode(null))()`).catch(() => {});
    await sleep(500);

    // The Encyclopedia, which draws over the bar.
    await page.evaluate(`(async () => { const { EventBus } = await import('/src/systems/core/EventBus.js'); const { UI_EVENTS } = await import('/src/systems/core/engineEvents.js'); EventBus.publish(UI_EVENTS.OPEN_ENCYCLOPEDIA, {}); })()`);
    await sleep(2500);
    await shot('a_encyclopedia', 1920, 1080);
    await page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
    await sleep(1500);

    // Travel: the New ground scene settles places; go to the first and the bar names it.
    const scene = await page.evaluate(`(async () => (await import('/src/ui/dev/newGroundScene.js')).setUpNewGroundScene())()`);
    const target = (scene?.settled || [])[0];
    if (target) {
        await page.evaluate(`(async () => (await import('/src/systems/atlas/Atlas.js')).travel(${JSON.stringify(target.regionId)}, { save: false }))()`);
        await sleep(4000);
        await page.mouse('mouseMoved', 1000, 700);
        await shot('a_travelled', 1920, 1080);
    } else {
        console.log('no place to travel to', JSON.stringify(scene).slice(0, 300));
    }
    // The menu on the right side (Settings): the bar still stands on the mat's edges.
    await page.evaluate(`(async () => (await import('/src/systems/core/SettingsManager.js')).SettingsManager.set('ui.bubbleMenuRight', true))()`);
    await sleep(2500);
    await page.mouse('mouseMoved', 1000, 700);
    await shot('a_menu_right', 1920, 1080);
    await page.setViewport(1024, 700);
    await sleep(1800);
    await shot('a_menu_right_1024x700', 1024, 700);
    // The longest name a player can give: the window gives way to the coins and cuts the name.
    await page.evaluate(`(async () => { const A = await import('/src/systems/atlas/Atlas.js'); return A.rename(A.activeRegion().id, 'Rockblight Valley of the Old Kings'); })()`);
    await sleep(1200);
    await shot('a_long_name_1024x700', 1024, 700);
    await page.evaluate(`(async () => (await import('/src/systems/core/SettingsManager.js')).SettingsManager.set('ui.bubbleMenuRight', false))()`);
    writeFileSync(path.join(here, 'a_layout.json'), JSON.stringify(layout, null, 1));
} finally {
    await chrome.close();
    await server.close();
}
process.exit(0);
