// Shared helpers for the greys and pops pick pages (brief 1170 O1): a fresh game in a headless
// Chrome at 1920 x 1080, screenshots, nearest-neighbour zooms and the labelled page, all drawn in
// the game's own page. Nothing under src/ or data/ changes: each look is a <style> put in the page.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

export { sleep };
export const W = 1920;
export const H = 1080;

export async function open(url) {
    const chrome = await launchChrome({ width: W, height: H });
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    return { chrome, page };
}

/** A new game, Limes's lessons off, on the mat. */
export async function newGame(page, url) {
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await page.evaluate('localStorage.clear(); true');
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    const ok = await page.evaluate(`(async () => {
        const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === 'NEW GAME');
        if (!b) return false;
        b.click();
        await new Promise(r => setTimeout(r, 1500));
        const sw = document.querySelector('button[role=switch]');
        if (sw && sw.getAttribute('aria-checked') !== 'false') sw.click();
        await new Promise(r => setTimeout(r, 300));
        document.querySelector('[data-new-game-begin]').click();
        return true;
    })()`);
    if (!ok) throw new Error('no New Game button');
    await page.waitFor(`!!document.querySelector('[data-board-origin]')`, { timeoutMs: 60000 });
    await sleep(5000);
}

/** Every banner on screen clicked away. */
export async function clearBanners(page) {
    for (let i = 0; i < 12; i++) {
        const left = await page.evaluate(`(() => { const b = document.querySelector('[data-banner]:not([data-banner-leaving])'); if (b) b.click(); return document.querySelectorAll('[data-banner]:not([data-banner-leaving])').length; })()`);
        if (!left) break;
        await sleep(250);
    }
    await sleep(800);
}

/** The page's look: one <style id="gy-look"> replaced. */
export const setLook = (page, css) => page.evaluate(`(() => {
    let s = document.getElementById('gy-look');
    if (!s) { s = document.createElement('style'); s.id = 'gy-look'; document.head.appendChild(s); }
    s.textContent = ${JSON.stringify(css)};
    return true;
})()`);

/** A screenshot (whole screen or a clip) as base64 PNG. */
export async function grab(page, clip = null) {
    const p = { format: 'png' };
    if (clip) p.clip = { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: 1 };
    const s = await page.send('Page.captureScreenshot', p);
    return s.data;
}

export function saver(dir) {
    mkdirSync(dir, { recursive: true });
    return (name, b64) => writeFileSync(path.join(dir, `${name}.png`), Buffer.from(b64, 'base64'));
}

/**
 * The page: drawn on a canvas in the game's page from a layout of blocks, saved as PNG.
 * `spec`: { width, bg, items: [{ kind: 'img', b64, x, y, k (zoom, nearest-neighbour), sx, sy, sw, sh (source crop) }
 *   | { kind: 'text', text, x, y, size, colour, bold } | { kind: 'rect', x, y, w, h, colour, line }] , height }
 */
export const drawPage = (page, spec) => page.evaluate(`(async () => {
    const spec = ${JSON.stringify(spec)};
    const c = document.createElement('canvas');
    c.width = spec.width; c.height = spec.height;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.fillStyle = spec.bg || '#15110d'; g.fillRect(0, 0, c.width, c.height);
    const cache = new Map();
    const load = async (b64) => {
        if (cache.has(b64)) return cache.get(b64);
        const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode(); cache.set(b64, i); return i;
    };
    for (const it of spec.items) {
        if (it.kind === 'rect') {
            if (it.line) { g.strokeStyle = it.colour; g.lineWidth = it.line; g.strokeRect(it.x + 0.5, it.y + 0.5, it.w - 1, it.h - 1); }
            else { g.fillStyle = it.colour; g.fillRect(it.x, it.y, it.w, it.h); }
        } else if (it.kind === 'text') {
            g.fillStyle = it.colour || '#f5f0e6';
            g.font = (it.bold ? 'bold ' : '') + (it.size || 16) + 'px Arial, Helvetica, sans-serif';
            g.textBaseline = 'top';
            const lines = String(it.text).split('\\n');
            lines.forEach((l, n) => g.fillText(l, it.x, it.y + n * Math.round((it.size || 16) * 1.3)));
        } else if (it.kind === 'img') {
            const img = await load(it.b64);
            const sx = it.sx ?? 0, sy = it.sy ?? 0, sw = it.sw ?? img.width, sh = it.sh ?? img.height, k = it.k ?? 1;
            g.imageSmoothingEnabled = false;
            g.drawImage(img, sx, sy, sw, sh, it.x, it.y, sw * k, sh * k);
        }
    }
    return c.toDataURL('image/png').split(',')[1];
})()`, { timeoutMs: 120000 });
