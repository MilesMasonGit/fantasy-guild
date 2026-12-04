// Brief 1070 W0's pick page: the real game at several mat widths, measured and photographed.
// Throwaway: the width comes only from the dev build's Mat Tuner storage key, written into a fresh
// headless profile before the game loads. Nothing in src/ changes and nothing a player reaches.
//   node docs/active/research/mat_width/capture.mjs [--options=12,13,14,15,13.1] [--probe]
// Writes shots/*.png and measures.json beside this file. Never the bench.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { freePort, benchCacheDir } from '../../../../bench/browser/servers.mjs';
import { onCleanup } from '../../../../bench/browser/cdp.mjs';
import { newGuild } from '../../../../bench/browser/movingCases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
fs.mkdirSync(shots, { recursive: true });

const arg = (name, def) => {
    const a = process.argv.find(s => s.startsWith(`--${name}=`));
    return a ? a.slice(name.length + 3) : def;
};
const OPTIONS = arg('options', '12,13,14,15').split(',').map(Number);
const PROBE = process.argv.includes('--probe');
const WINDOWS = [[1920, 1017], [1920, 1080], [1600, 1000], [2560, 1440]];
const SHOT_WINDOWS = new Set(['1920x1017', '1920x1080']);
const TALL_STEPS = 6.5;

const MEASURE = `(() => {
    const fp = document.querySelector('[data-mat-footprint]');
    const box = fp.parentElement;
    const r = (el) => { if (!el) return null; const b = el.getBoundingClientRect(); return { l: +b.left.toFixed(1), t: +b.top.toFixed(1), r: +b.right.toFixed(1), b: +b.bottom.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; };
    const origin = document.querySelector('[data-board-origin]');
    const arts = [...document.querySelectorAll('[data-token-art="true"]')].map(e => e.getBoundingClientRect()).filter(b => b.width > 0);
    const sizes = {};
    document.querySelectorAll('[data-token-art="true"]').forEach(t => {
        const img = t.querySelector('img:not([data-sprite-shadow])');
        if (!img || !img.naturalWidth) return;
        const k = img.naturalWidth + '->' + +img.getBoundingClientRect().width.toFixed(2);
        sizes[k] = (sizes[k] || 0) + 1;
    });
    const navs = [...document.querySelectorAll('[data-nav-bubble]')].map(b => ({ label: b.querySelector('[data-alpha-circle]')?.getAttribute('aria-label'), reach: Number(b.getAttribute('data-orb-reach')), box: r(b) }));
    const nav = document.querySelector('[data-bubble-menu-side]');
    return {
        vw: innerWidth, vh: innerHeight,
        scale: Number(origin.getAttribute('data-board-scale')),
        naturalW: Number(origin.getAttribute('data-natural-width')),
        column: { clientW: box.clientWidth, clientH: box.clientHeight, rect: r(box) },
        mat: r(fp),
        tokenSizes: sizes,
        tokens: arts.length,
        nav: r(nav),
        controls: r(document.querySelector('[data-mat-controls-button]')),
        orbs: navs
    };
})()`;

async function hoverOrb(page, label) {
    const at = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-nav-bubble]')].find(b => (b.querySelector('[data-alpha-circle]')?.getAttribute('aria-label') || '') === ${JSON.stringify(label)}); if (!b) return null; const o = b.querySelector('[data-alpha-circle]').getBoundingClientRect(); return { x: o.left + o.width / 2, y: o.top + o.height / 2, l: o.left }; })()`);
    if (!at) return null;
    await page.mouse('mouseMoved', 2, at.y);
    await sleep(150);
    await page.mouse('mouseMoved', at.x, at.y);
    await sleep(600);
    const after = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-nav-bubble]')].find(b => (b.querySelector('[data-alpha-circle]')?.getAttribute('aria-label') || '') === ${JSON.stringify(label)}); const o = b.querySelector('[data-alpha-circle]').getBoundingClientRect(); return { l: o.left, r: o.right }; })()`);
    return { tuckedLeft: +at.l.toFixed(1), poppedLeft: +after.l.toFixed(1), poppedRight: +after.r.toFixed(1), slide: +(after.l - at.l).toFixed(1) };
}

// ⚠️ Throwaway, in memory only: the board's art steps read globalThis.__pickArtSteps when a shot
// sets it (today's art size kept where today's rounding would halve it). Nothing on disk changes.
const ART_RULE = 'return Math.max(1, Math.round(TOKEN_SCALE[TOKEN_SURFACE.BOARD] * fit));';
const pickArt = {
    name: 'pick-art-steps',
    enforce: 'pre',
    transform(code, id) {
        if (!id.replace(/\\/g, '/').endsWith('/components/base/TokenSprite.jsx')) return null;
        if (!code.includes(ART_RULE)) throw new Error('art rule not found in TokenSprite.jsx');
        return code.replace(ART_RULE, 'return globalThis.__pickArtSteps ?? Math.max(1, Math.round(TOKEN_SCALE[TOKEN_SURFACE.BOARD] * fit));');
    }
};
const root = path.resolve(here, '..', '..', '..', '..');
const { createServer } = await import('vite');
const port = await freePort();
const vite = await createServer({
    root, configFile: path.join(root, 'vite.config.js'), cacheDir: benchCacheDir(root),
    plugins: [pickArt],
    server: { port, strictPort: true, host: 'localhost', open: false }, logLevel: 'warn', clearScreen: false
});
await vite.listen();
const unreg = onCleanup(() => { vite.close(); });
const server = { url: `http://localhost:${port}`, close: async () => { unreg(); await vite.close(); } };
const KEEP_ART = process.argv.includes('--keep-art');
const results = {};
try {
    for (const steps of OPTIONS) {
        const tuning = JSON.stringify({ matSteps: steps, matAspect: TALL_STEPS / steps });
        const chrome = await launchChrome({ width: 1920, height: 1017 });
        try {
            const page = await chrome.newPage();
            await page.send('Page.addScriptToEvaluateOnNewDocument', {
                source: `try { localStorage.setItem('tabletop_guild_mat_tuning', ${JSON.stringify(tuning)}); } catch {}` + (KEEP_ART ? ' globalThis.__pickArtSteps = 2;' : '')
            });
            await newGuild(page, server.url);
            results[steps + (KEEP_ART ? '_keepart' : '')] = {};
            for (const [w, h] of WINDOWS) {
                await page.setViewport(w, h, 1);
                await page.mouse('mouseMoved', w / 2, h / 2);
                await sleep(1500);
                const m = await page.evaluate(MEASURE);
                const key = `${w}x${h}`;
                if (SHOT_WINDOWS.has(key) || PROBE) {
                    m.hover = await hoverOrb(page, 'Atlas');
                    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
                    fs.writeFileSync(path.join(shots, `steps_${steps}_${key}${KEEP_ART ? '_keepart' : ''}.png`), Buffer.from(data, 'base64'));
                    await page.mouse('mouseMoved', w / 2, h / 2);
                    await sleep(400);
                }
                results[steps + (KEEP_ART ? '_keepart' : '')][key] = m;
                console.log(steps, key, 'scale', m.scale, 'mat', m.mat.w, 'col', m.column.clientW, 'x', m.column.clientH, 'tokens', JSON.stringify(m.tokenSizes), 'slide', m.hover?.slide);
            }
            if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors.slice(0, 5));
        } finally {
            await chrome.close();
        }
    }
} finally {
    await server.close();
}
const out = path.join(here, 'measures.json');
const prev = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
fs.writeFileSync(out, JSON.stringify({ ...prev, ...results }, null, 1));
console.log('done');
process.exit(0);
