// node f5_measure.mjs <url> [tag]
// Brief 1150 F5: where the mat controls and the nav orbs sit against the mat, at the desktop app's
// window sizes. A new guild in headless Chrome; for each size and device scale, prints the mat's
// box, the Controls button's and the first hero slot's, and every nav orb at rest and hovered, and
// saves a screenshot `f5_<tag>_<w>x<h>@<dpr>.png`. Then, at 1600x1000, checks the Controls are
// hidden with each screen over the mat open, and saves the open panel.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5417/', tag = 'before'] = process.argv.slice(2);
const SIZES = process.env.F5_SCREENS_ONLY ? [] : [[1600, 1000, 1], [1600, 1000, 1.25], [1920, 1080, 1], [1536, 824, 1.25], [2560, 1440, 1], [1280, 720, 1], [1024, 700, 1]];

const chrome = await launchChrome({ width: 1600, height: 1000 });
const out = { tag, sizes: [], screens: {} };
try {
    const page = await chrome.newPage();
    await page.setViewport(1600, 1000);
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

    const mouse = async (x, y) => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' }); };
    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
    };
    const R = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x*10)/10, y: Math.round(r.y*10)/10, r: Math.round(r.right*10)/10, b: Math.round(r.bottom*10)/10 }; })()`);
    const orbs = () => page.evaluate(`[...document.querySelectorAll('nav[data-bubble-menu-side] [data-bubble-slide] > button')].map(b => { const r = b.getBoundingClientRect(); return { label: b.getAttribute('aria-label'), x: Math.round(r.x*10)/10, r: Math.round(r.right*10)/10, cy: Math.round(r.y + r.height/2) }; })`);

    for (const [w, h, dpr] of SIZES) {
        await page.setViewport(w, h, dpr);
        await mouse(w - 30, Math.round(h * 0.55));
        await sleep(1500);
        const mat = await R('[data-mat-surface]');
        const btn = await R('[data-mat-controls-frame]');
        const foot = await R('[data-screen-foot]');
        const dock = await R('[data-bottom-hero-dock]');
        const slot = await R('[data-dock-slot]');
        const nav = await R('nav[data-bubble-menu-side]');
        const rest = await orbs();
        const hovered = [];
        for (const o of rest) {
            await mouse(Math.round((o.x + o.r) / 2), o.cy);
            await sleep(450);
            const now = (await orbs()).find(n => n.label === o.label);
            hovered.push({ label: o.label, x: now.x, r: now.r, overMat: Math.round((now.r - mat.x) * 10) / 10 });
        }
        await mouse(w - 30, Math.round(h * 0.55));
        await sleep(400);
        const row = {
            size: `${w}x${h}@${dpr}`, mat, btn, foot, dock, firstSlot: slot, nav,
            btnVsMat: btn && mat ? { leftOfMatLeft: Math.round((mat.x - btn.x) * 10) / 10, belowMatBottom: Math.round((btn.y - mat.b) * 10) / 10 } : null,
            orbRest: rest.map(o => ({ label: o.label, x: o.x, r: o.r, gapToMat: Math.round((mat.x - o.r) * 10) / 10 })),
            orbHovered: hovered
        };
        out.sizes.push(row);
        console.log(JSON.stringify({ size: row.size, mat, btn, firstSlot: slot, btnVsMat: row.btnVsMat, orbRest0: row.orbRest[0], orbHov0: hovered[0] }));
        await shot(`f5_${tag}_${w}x${h}@${dpr}`);
        // The hovered first orb, cropped, to see its reach onto the mat.
        const o = rest[0];
        await mouse(Math.round((o.x + o.r) / 2), o.cy);
        await sleep(450);
        await shot(`f5_${tag}_orb_hovered_${w}x${h}@${dpr}`, { x: 0, y: Math.max(0, o.cy - 120), width: Math.min(w, Math.round(mat.x + 200)), height: 240 });
        await mouse(w - 30, Math.round(h * 0.55));
        await sleep(300);
    }

    // Hidden under each screen over the mat, at the app's default window.
    await page.setViewport(1600, 1000, 1);
    await sleep(800);
    const vis = () => page.evaluate(`(() => { const e = document.querySelector('[data-mat-controls]'); return e ? getComputedStyle(e).visibility : 'missing'; })()`);
    out.screens.none = await vis();
    // A real press at the orb's centre: the orb ignores a click outside its circle, and a
    // script's `click()` has no pointer position.
    const press = async (sel) => {
        const b = await R(sel);
        const x = Math.round((b.x + b.r) / 2), y = Math.round((b.y + b.b) / 2);
        await mouse(x, y);
        await sleep(300);
        for (const type of ['mousePressed', 'mouseReleased']) {
            await page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
        }
    };
    for (const id of ['guild', 'bank', 'shop', 'atlas', 'encyclopedia']) {
        await press(`#${id}-bubble-target button`);
        await sleep(1800);
        out.screens[id] = await vis();
        await shot(`f5_${tag}_screen_${id}`);
        await press(`#${id}-bubble-target button`);
        await mouse(1570, 500);
        await sleep(1800);
    }
    // The panel, open.
    await page.evaluate(`document.querySelector('[data-mat-controls-button]').click()`);
    await sleep(600);
    out.panel = await R('[data-mat-controls-panel]');
    out.panelMat = await R('[data-mat-surface]');
    await shot(`f5_${tag}_panel_open_1600x1000`);
    console.log('screens', JSON.stringify(out.screens), 'panel', JSON.stringify(out.panel), 'mat', JSON.stringify(out.panelMat));
    writeFileSync(path.join(here, `f5_${tag}_measure.json`), JSON.stringify(out, null, 1));
} finally {
    await chrome.close();
}
