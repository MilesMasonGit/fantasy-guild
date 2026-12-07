// node kp_capture_kit.mjs [url] [only]
// The side-kit screenshot page (brief 1180 K1). Needs a dev server of the branch with the throwaway
// ?kit= switch (src/ui/components/base/kitSwitch.js, not committed). For "today" and each kit A, B,
// C: a new guild in headless Chrome at 1366 x 768, each screen opened by the game's own navigation;
// the whole screen is saved to sources/<kit>_<screen>.png, and the boxes of its panel, title, tabs,
// search box and scroll control to boxes.json. kp_build_page.mjs then crops and lays out the page.
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { startGame, openScreen, shot, W, H } from './kp_open_screens.mjs';
import { sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const sources = path.join(here, 'sources');
mkdirSync(sources, { recursive: true });
const [url = 'http://localhost:5394/', only] = process.argv.slice(2);

const RUNS = {
    today: ['bank', 'shop', 'atlas', 'encyclopedia', 'hall', 'guidebook'],
    A: ['bank', 'shop', 'encyclopedia'],
    B: ['bank', 'shop', 'encyclopedia'],
    C: ['bank', 'shop', 'encyclopedia']
};

// Runs in the page: the boxes of one screen's panel and its four pieces.
const BOXES = (screen) => `(() => {
    const q = (s, root = document) => root.querySelector(s);
    const R = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return r.width && r.height ? { x: r.x, y: r.y, w: r.width, h: r.height } : null; };
    const U = (els) => { const rs = els.map(R).filter(Boolean); if (!rs.length) return null;
        const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
        return { x, y, w: Math.max(...rs.map(r => r.x + r.w)) - x, h: Math.max(...rs.map(r => r.y + r.h)) - y }; };
    const pad = (r, p) => r && { x: r.x - p, y: r.y - p, w: r.w + 2 * p, h: r.h + 2 * p };
    // A piece of an arrow bar around its triangle, or the browser scrollbar's strip.
    const arrow = (bar) => { const r = R(bar); if (!r) return null; return r.w >= r.h
        ? { x: r.x + r.w / 2 - 70, y: r.y - 6, w: 140, h: r.h + 12 }
        : { x: r.x - 6, y: r.y + r.h / 2 - 60, w: r.w + 12, h: 120 }; };
    const strip = (el) => { const r = R(el); return r && { x: r.x + r.w - 28, y: r.y, w: 28, h: Math.min(r.h, 180) }; };
    const big = (el) => { while (el && el.parentElement) { const r = el.getBoundingClientRect(); if (r.width > 260 && r.height > 300) return el; el = el.parentElement; } return el; };
    const scrolls = (el) => !!el && el.scrollHeight > el.clientHeight + 1;
    let o = {};
    if ('${screen}' === 'bank') {
        const panel = q('[data-bank-list]')?.closest('[data-dnd-region="drawer"]');
        const strip0 = q('button[data-tip^="Tab "]')?.parentElement;
        const bar = q('[data-scroll-arrow="down"]', panel);
        o = { panel: R(panel), title: pad(R(q('[data-panel-header] span.min-w-0', panel)), 4),
            tabs: pad(U([...(strip0?.children || [])].slice(0, 5)), 4), search: pad(R(q('[data-bank-search]')?.parentElement), 4),
            scroll: bar ? arrow(bar) : strip(q('[data-bank-list]')), scrollKind: bar ? 'arrows' : (scrolls(q('[data-bank-list]')) ? 'scrollbar' : 'none') };
    } else if ('${screen}' === 'shop') {
        const head = q('[data-shop-cap]')?.closest('[data-panel-header]');
        const panel = head?.parentElement;
        const bar = q('[data-scroll-arrow="right"]', panel);
        o = { panel: R(panel), title: pad(R(q('span.min-w-0', head)), 4), tabs: null, search: null,
            scroll: arrow(bar), scrollKind: bar ? 'arrows' : 'none' };
    } else if ('${screen}' === 'encyclopedia') {
        const panel = q('[data-codex-opening="search"]');
        const bar = q('[data-scroll-arrow="down"]', panel);
        o = { panel: R(panel), title: pad(R(q('h2', panel)), 4), tabs: pad(U([...document.querySelectorAll('[data-codex-chip]')].slice(0, 4)), 4),
            search: pad(R(q('[data-codex-search]')?.parentElement), 4), scroll: arrow(bar), scrollKind: bar ? 'arrows' : 'none' };
    } else if ('${screen}' === 'atlas') {
        const name = q('[data-world-name]');
        const panel = big(name);
        const bar = q('[data-scroll-arrow="down"]', panel);
        o = { panel: R(panel), title: pad(R(name?.parentElement?.parentElement || name), 4), tabs: null, search: null,
            scroll: arrow(bar), scrollKind: bar ? 'arrows' : 'none' };
    } else if ('${screen}' === 'hall') {
        const sheet = q('[data-hall-star-sheet]');
        const panel = q('[data-hall-drawer]') || sheet;
        const bar = q('[data-scroll-arrow="down"]', panel);
        o = { panel: R(panel), title: pad(R(q('h3', sheet)), 4), tabs: null, search: null,
            scroll: arrow(bar), scrollKind: bar ? 'arrows' : 'none' };
    } else if ('${screen}' === 'guidebook') {
        const panel = q('[data-guidebook] section');
        const nav = q('[data-guidebook] nav');
        o = { panel: R(panel), title: R(q('header', panel)), tabs: pad(U([...document.querySelectorAll('[data-guidebook-topic]')].slice(0, 3)), 4), search: null,
            scroll: strip(nav), scrollKind: scrolls(nav) ? 'scrollbar' : 'none' };
    }
    return o;
})()`;

const boxesFile = path.join(here, 'boxes.json');
const allBoxes = existsSync(boxesFile) ? JSON.parse(readFileSync(boxesFile, 'utf8')) : {};
for (const [kit, screens] of Object.entries(RUNS)) {
    if (only && only !== kit) continue;
    const { chrome, page } = await startGame(kit === 'today' ? url : `${url}?kit=${kit}`);
    try {
        for (const screen of screens) {
            await openScreen(page, screen);
            const src = path.join(sources, `${kit}_${screen}.png`);
            await shot(page, src);
            const b = await page.evaluate(BOXES(screen));
            b.scrollFrom = `${kit}_${screen}.png`;
            if (screen === 'shop') {
                // At 1366 the Shop's six cards fit, so no arrows: its arrow piece is from a 1024-wide window.
                await page.setViewport(1024, H);
                await sleep(1200);
                await shot(page, path.join(sources, `${kit}_shop_1024.png`), { x: 0, y: 0, width: 1024, height: H });
                const b2 = await page.evaluate(BOXES(screen));
                if (b2.scroll) Object.assign(b, { scroll: b2.scroll, scrollKind: b2.scrollKind, scrollFrom: `${kit}_shop_1024.png` });
                await page.setViewport(W, H);
                await sleep(800);
            }
            allBoxes[`${kit}_${screen}`] = b;
            writeFileSync(boxesFile, JSON.stringify(allBoxes, null, 1));
            console.log(kit, screen, Object.keys(b).filter(k => b[k]).join(' '), b.scrollKind);
        }
        if (page.consoleErrors?.length) console.log('page errors:', page.consoleErrors.slice(0, 5));
    } finally {
        await chrome.close();
    }
}
