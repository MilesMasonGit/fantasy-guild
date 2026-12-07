// The pops family pick page (brief 1170 O1, T-923):
//   node gy_capture_pops.mjs [url] [outDir] [--page]
// A new game in a headless Chrome at 1920 x 1080. Every pop is made by the game's own code
// (`fightFloats.playFloat` for the fight splashes, `matFx.floatNumber` for the work pops) at a
// chosen point on the grass and on the lake, then every animation is paused at the same moment
// (720 ms in: a splash has landed, a work pop has risen). Today is the game as it is; each option
// is a <style> put in the page over the pops' own classes (nothing under src/ changes).
// `--page` builds the page again from the saved shots in `src/`.
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { open, newGame, clearBanners, setLook, grab, saver, drawPage, sleep } from './gy_lib.mjs';

const args = process.argv.slice(2).filter(a => !a.startsWith('--'));
const PAGE_ONLY = process.argv.includes('--page');
const [url = 'http://localhost:5393/', out = '.'] = args;
const save = saver(path.join(out, 'src'));

/** One art pixel on the mat, in screen pixels: the layer's `--fx-scale` is half of one. */
const AP = 'calc(var(--fx-scale, 1) * 2px)';
const S = 'calc(var(--fx-scale, 1) * 16px)';   // the pixel font at one art pixel a font pixel
const L = 'calc(var(--fx-scale, 1) * 32px)';   // two art pixels a font pixel
const ring = (n) => {
    const out = [];
    for (let dx = -n; dx <= n; dx++) for (let dy = -n; dy <= n; dy++) if (dx || dy) out.push(`calc(${AP} * ${dx}) calc(${AP} * ${dy}) 0 #000`);
    return out;
};
const EDGE = {
    one: ring(1).join(', '),
    oneDrop: [...ring(1), `0 calc(${AP} * 2) 0 #000`, `calc(${AP} * -1) calc(${AP} * 2) 0 #000`, `${AP} calc(${AP} * 2) 0 #000`].join(', '),
    two: ring(2).join(', ')
};

export const OPTIONS = {
    A: {
        name: 'Option A', short: 'Two sizes, one-pixel edge',
        say: 'Words and numbers small; a Crit\'s number and Giant! big. A one-art-pixel black edge. The kit\'s gold and green.',
        sizes: { word: S, number: S, critNumber: L, giant: L }, edge: 'one', gold: '#fbbf24', green: '#09b554',
        edgeSay: '1 art pixel, all round', sizesSay: 'small 16, big 32 (Crit number, Giant!)'
    },
    B: {
        name: 'Option B', short: 'One size, drop shadow',
        say: 'Everything small but a Crit\'s number. A one-pixel edge with a pixel of shadow under it. A brighter gold, today\'s mint green.',
        sizes: { word: S, number: S, critNumber: L, giant: S }, edge: 'oneDrop', gold: '#ffd84a', green: '#6ee7b7',
        edgeSay: '1 art pixel, plus 1 below', sizesSay: 'small 16, big 32 (Crit number only)'
    },
    C: {
        name: 'Option C', short: 'Big numbers, heavy edge',
        say: 'Every number big, words small (Giant! big). A two-art-pixel black edge. A deeper amber gold, a leaf green.',
        sizes: { word: S, number: L, critNumber: L, giant: L }, edge: 'two', gold: '#f5a623', green: '#4ade80',
        edgeSay: '2 art pixels, all round', sizesSay: 'small 16 (words), big 32 (numbers, Giant!)'
    }
};

const optionCss = (o) => `
.gi-fight-float, .gi-fx-number { font-size: ${o.sizes.number} !important; text-shadow: ${EDGE[o.edge]} !important; }
.gi-fight-float .gi-ff-number { font-size: ${o.sizes.number} !important; }
.gi-fight-float .gi-ff-crit-word, .gi-fight-float-miss, .gi-fight-float-miss .gi-ff-word { font-size: ${o.sizes.word} !important; }
.gi-fight-float .gi-ff-crit-word { color: ${o.gold} !important; }
.gi-fight-float .gi-ff-crit-number { font-size: ${o.sizes.critNumber} !important; }
.gi-fx-number-rare { font-size: ${o.sizes.word} !important; color: ${o.gold} !important; }
.gi-fx-number-giant { font-size: ${o.sizes.giant} !important; color: ${o.gold} !important; }
.gi-fx-number-gain, .gi-ff-green { color: ${o.green} !important; }
.gi-fx-number .gy-coin { display: inline-block; width: 1em; height: 1em; margin-left: calc(var(--fx-scale, 1) * 2px); vertical-align: top; image-rendering: pixelated; }
`;

const LOOKS = [
    { key: 'today', name: 'Today', short: 'Two families', say: 'Fight splashes: a bigger size with a thick edge, the kit\'s green. Work pops: a smaller fixed size, a thin edge, a mint green. No pop for coins.', css: '' },
    ...Object.entries(OPTIONS).map(([key, o]) => ({ key, name: o.name, short: o.short, say: o.say, css: optionCss(o) }))
];

/** The pops, in a 3 x 3 grid on each ground (col, row), and how each is made. */
const POPS = [
    { key: 'crit', name: 'Crit!', col: 0, row: 0, fight: { kind: 'CRIT', amount: 18 } },
    { key: 'rare', name: 'Rare!', col: 1, row: 0, work: { text: 'Rare!', tone: 'rare' } },
    { key: 'hit', name: 'hit', col: 2, row: 0, fight: { kind: 'HIT', amount: 7 } },
    { key: 'heal', name: 'heal', col: 0, row: 1, fight: { kind: 'HEAL', amount: 4 } },
    { key: 'plus', name: '+1', col: 1, row: 1, work: { text: '+1', tone: 'gain' } },
    { key: 'miss', name: 'miss', col: 2, row: 1, fight: { kind: 'MISS' } },
    { key: 'coin', name: 'coin gain', col: 0, row: 2, work: { text: '+5', tone: 'gain', coin: true } },
    { key: 'giant', name: 'Giant!', col: 2, row: 2, work: { text: 'Giant!', tone: 'giant' } }
];
/** Each ground's grid, in screen pixels: the first column and row's middle, and the steps. */
const GROUNDS = {
    grass: { name: 'Grass', x0: 690, y0: 200, dx: 112, dy: 82 },
    dark: { name: 'Dark ground (the lake)', x0: 355, y0: 600, dx: 112, dy: 82 }
};
const FREEZE_MS = 720;

const shots = {};   // look -> full-screen b64
const rects = {};   // look -> [{ ground, key, x, y, w, h }]

const { chrome, page } = await open(url);
const log = {};
try {
    if (PAGE_ONLY) {
        for (const look of LOOKS) shots[look.key] = readFileSync(path.join(out, 'src', `pops_${look.key}_full.png`)).toString('base64');
        Object.assign(rects, JSON.parse(readFileSync(path.join(out, 'src', 'pops_rects.json'), 'utf8')));
    } else {
        await newGame(page, url);
        await page.evaluate('Game.GameLoop.stop(); true');
        await clearBanners(page);
        await page.mouse('mouseMoved', 1900, 1070);
        await sleep(600);
        // The mat's mapping from its units to the screen, from two Tokens' sprites; and the removal of
        // a finished pop held off, so the paused pops stay on the page for the shot.
        log.setup = await page.evaluate(`(() => {
            const ts = Object.values(Game.GameState.state.board.tokens).filter(t => document.querySelector('[data-token-id="' + t.id + '"]'));
            const c = (t) => { const r = document.querySelector('[data-token-id="' + t.id + '"]').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
            ts.sort((a, b) => a.x - b.x);
            const a = ts[0], b = ts[ts.length - 1];
            const k = (c(b).x - c(a).x) / (b.x - a.x);
            const ox = c(a).x - a.x * k, oy = c(a).y - a.y * k;
            window.__gyMap = { k, ox, oy };
            const orig = Element.prototype.remove;
            window.__gyOrigRemove = orig;
            Element.prototype.remove = function () {
                if (window.__gyHold && (this.hasAttribute?.('data-fx-number') || this.hasAttribute?.('data-fight-float') || this.hasAttribute?.('data-fight-splash-drop'))) return;
                return orig.call(this);
            };
            return window.__gyMap;
        })()`);

        for (const look of LOOKS) {
            await setLook(page, look.css);
            await sleep(300);
            const made = await page.evaluate(`(async () => {
                const FF = await import('/src/ui/components/board/fx/fightFloats.js');
                const MF = await import('/src/ui/components/board/fx/matFx.js');
                const FW = await import('/src/ui/components/combat/fightWatch.js');
                const BS = Game.BoardState;
                const anchor = Object.values(Game.GameState.state.board.tokens).find(t => t.typeId === 'token_oak_tree');
                const hero = Game.GameState.state.heroes[0];
                const { k, ox, oy } = window.__gyMap;
                const ax = anchor.x, ay = anchor.y;
                const radius = (await import('/src/config/matGeometry.js')).artRadiusOf(anchor.typeId);
                window.__gyHold = true;
                const POPS = ${JSON.stringify(POPS)};
                const GROUNDS = ${JSON.stringify(GROUNDS)};
                const isToday = ${JSON.stringify(look.key === 'today')};
                const made = [];
                // Each fight splash on a Token of its own, so none takes another's lane.
                const spare = Object.values(Game.GameState.state.board.tokens).filter(t => t.typeId !== 'token_guild_hall' && t.id !== anchor.id);
                const homes = new Map();
                let n = 0;
                for (const [g, G] of Object.entries(GROUNDS)) {
                    for (const p of POPS) {
                        if (p.key === 'coin' && isToday) continue;
                        const sx = G.x0 + p.col * G.dx, sy = G.y0 + p.row * G.dy;
                        anchor.x = (sx - ox) / k;
                        anchor.y = (sy - oy) / k;
                        let anim = null;
                        if (p.fight) {
                            const t = spare[n++];
                            homes.set(t, [t.x, t.y]);
                            t.x = anchor.x; t.y = anchor.y;
                            anim = FF.playFloat({ kind: FW.MOMENT[p.fight.kind], on: 'enemy', instanceId: t.id, heroId: hero.id, amount: p.fight.amount });
                            [t.x, t.y] = homes.get(t);
                        } else {
                            // A work pop stands on its Token's top: put the point there, so both kinds share the grid.
                            anchor.y = (sy - oy) / k + radius;
                            anim = MF.floatNumber(anchor.id, p.work.text, p.work.tone);
                            const el = anim?.effect?.target;
                            if (el && p.work.coin) {
                                const img = document.createElement('img');
                                img.src = '/assets/ui/u_coin_small.png';
                                img.className = 'gy-coin';
                                img.alt = '';
                                el.appendChild(img);
                            }
                        }
                        const el = anim?.effect?.target;
                        if (el) { el.setAttribute('data-gy-pop', g + ':' + p.key); }
                        made.push(g + ':' + p.key + ':' + !!anim);
                    }
                }
                anchor.x = ax; anchor.y = ay;
                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                for (const a of document.getAnimations()) { a.pause(); a.currentTime = ${FREEZE_MS}; }
                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                return made;
            })()`);
            log[look.key] = made.filter(m => !m.endsWith('true'));
            rects[look.key] = await page.evaluate(`[...document.querySelectorAll('[data-gy-pop]')].map(e => { const r = e.getBoundingClientRect(); const [g, key] = e.getAttribute('data-gy-pop').split(':'); return { ground: g, key, x: r.x, y: r.y, w: r.width, h: r.height }; })`);
            const fonts = await page.evaluate(`[...document.querySelectorAll('[data-gy-pop^="grass"]')].map(e => { const c = getComputedStyle(e.querySelector('span') || e); return e.getAttribute('data-gy-pop') + ' ' + c.fontFamily.split(',')[0] + ' ' + c.fontSize + ' ' + c.color; })`);
            log[look.key + '_fonts'] = fonts;
            const full = await grab(page);
            shots[look.key] = full;
            save(`pops_${look.key}_full`, full);
            // Off the page again, and the animations let go.
            await page.evaluate(`(() => { window.__gyHold = false; document.querySelectorAll('[data-fx-number], [data-fight-float], [data-fight-splash-drop]').forEach(e => window.__gyOrigRemove.call(e)); for (const a of document.getAnimations()) a.play(); return true; })()`);
            await sleep(1500);
        }
        saver(path.join(out, 'src'));
        const { writeFileSync } = await import('node:fs');
        writeFileSync(path.join(out, 'src', 'pops_rects.json'), JSON.stringify(rects, null, 1));
    }

    // ---- Crops: each ground's box round every pop of every look, the same for all looks ----
    const PAD = 14;
    const box = {};
    for (const g of Object.keys(GROUNDS)) {
        const all = Object.values(rects).flat().filter(r => r.ground === g && r.w > 0);
        const x0 = Math.floor(Math.min(...all.map(r => r.x)) - PAD), y0 = Math.floor(Math.min(...all.map(r => r.y)) - PAD);
        const x1 = Math.ceil(Math.max(...all.map(r => r.x + r.w)) + PAD), y1 = Math.ceil(Math.max(...all.map(r => r.y + r.h)) + PAD);
        box[g] = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
        // The zoom: the first two columns, first two rows (Crit!, Rare!, heal, +1).
        const z = all.filter(r => ['crit', 'rare', 'heal', 'plus'].includes(r.key));
        const zx0 = Math.floor(Math.min(...z.map(r => r.x)) - 6), zy0 = Math.floor(Math.min(...z.map(r => r.y)) - 6);
        const zx1 = Math.ceil(Math.max(...z.map(r => r.x + r.w)) + 6), zy1 = Math.ceil(Math.max(...z.map(r => r.y + r.h)) + 6);
        box[g + '_zoom'] = { x: zx0, y: zy0, w: zx1 - zx0, h: zy1 - zy0 };
    }
    log.box = box;

    // Each cell's source shot, cropped as on the page.
    if (!PAGE_ONLY) {
        for (const look of LOOKS) for (const g of Object.keys(GROUNDS)) {
            const b = box[g];
            const crop = await drawPage(page, { width: b.w, height: b.h, items: [{ kind: 'img', b64: shots[look.key], x: 0, y: 0, sx: b.x, sy: b.y, sw: b.w, sh: b.h }] });
            save(`pops_${look.key}_${g}`, crop);
        }
    }

    // ---- The page ----
    const ZOOM = 3, LABEL_W = 250, TOP = 150, GAP = 16;
    const g1 = box.grass, g2 = box.dark, z1 = box.grass_zoom, z2 = box.dark_zoom;
    const oneW = Math.max(g1.w, g2.w);
    const bandH = Math.max(g1.h + g2.h + 40, Math.max(z1.h, z2.h) * ZOOM + 20) + 24;
    const width = LABEL_W + oneW + GAP + z1.w * ZOOM + GAP + z2.w * ZOOM + 20;
    const height = TOP + LOOKS.length * (bandH + 16) + 60;
    const items = [];
    items.push({ kind: 'text', text: 'Pops on the mat as one family: pick one option (A, B or C)', x: 20, y: 16, size: 30, bold: true, colour: '#ffe9a8' });
    items.push({ kind: 'text', text: 'Each band: the real game at real size on grass and on a dark ground (the lake), and the four pops on the left 3x bigger (Crit!, Rare!, a heal, +1).\nThe pops are frozen at the same moment. Fights keep their splash and work keeps its rise; only the font sizes, the edge and the gold and green change.', x: 20, y: 56, size: 17, colour: '#d8d0c0' });
    const xOne = LABEL_W, xZ1 = LABEL_W + oneW + GAP, xZ2 = xZ1 + z1.w * ZOOM + GAP;
    items.push({ kind: 'text', text: 'Real size: grass, then the lake', x: xOne, y: TOP - 30, size: 15, bold: true });
    items.push({ kind: 'text', text: '3x: grass', x: xZ1, y: TOP - 30, size: 15, bold: true });
    items.push({ kind: 'text', text: '3x: the lake', x: xZ2, y: TOP - 30, size: 15, bold: true });
    LOOKS.forEach((look, r) => {
        const y = TOP + r * (bandH + 16);
        const isOpt = !!OPTIONS[look.key];
        items.push({ kind: 'rect', x: 8, y: y - 8, w: width - 16, h: bandH, colour: isOpt ? '#2a2219' : '#1d1813' });
        items.push({ kind: 'text', text: look.name, x: 20, y, size: isOpt ? 26 : 22, bold: true, colour: isOpt ? '#ffe9a8' : '#f5f0e6' });
        items.push({ kind: 'text', text: look.short, x: 20, y: y + 34, size: 15, bold: true, colour: '#f5f0e6' });
        const words = look.say.split(' ');
        const lines = [];
        let line = '';
        for (const w of words) { if ((line + ' ' + w).trim().length > 27) { lines.push(line.trim()); line = w; } else line += ' ' + w; }
        lines.push(line.trim());
        items.push({ kind: 'text', text: lines.join('\n'), x: 20, y: y + 62, size: 14, colour: '#cfc6b4' });
        if (isOpt) {
            const o = OPTIONS[look.key];
            const sy = y + 62 + lines.length * 18 + 12;
            items.push({ kind: 'text', text: 'Gold', x: 20, y: sy, size: 14, colour: '#cfc6b4' });
            items.push({ kind: 'rect', x: 62, y: sy - 1, w: 18, h: 18, colour: o.gold });
            items.push({ kind: 'text', text: 'Green', x: 96, y: sy, size: 14, colour: '#cfc6b4' });
            items.push({ kind: 'rect', x: 146, y: sy - 1, w: 18, h: 18, colour: o.green });
        } else {
            items.push({ kind: 'text', text: '(no coin pop today)', x: 20, y: y + 62 + lines.length * 18 + 12, size: 13, colour: '#9c9484' });
        }
        items.push({ kind: 'img', b64: shots[look.key], x: xOne, y, sx: g1.x, sy: g1.y, sw: g1.w, sh: g1.h });
        items.push({ kind: 'img', b64: shots[look.key], x: xOne, y: y + g1.h + 12, sx: g2.x, sy: g2.y, sw: g2.w, sh: g2.h });
        items.push({ kind: 'img', b64: shots[look.key], x: xZ1, y, k: ZOOM, sx: z1.x, sy: z1.y, sw: z1.w, sh: z1.h });
        items.push({ kind: 'img', b64: shots[look.key], x: xZ2, y, k: ZOOM, sx: z2.x, sy: z2.y, sw: z2.w, sh: z2.h });
    });
    items.push({ kind: 'text', text: 'In each grid: Crit!, Rare!, a hit / a heal, +1, a miss / a coin gain, -, Giant!. Made by the game\'s own pop code on a new game\'s mat, every animation paused 720 ms in. The coin icon on the coin gain is a suggestion (no coin pop exists today).', x: 20, y: height - 44, size: 13, colour: '#9c9484' });
    const pageB64 = await drawPage(page, { width, height, items });
    saver(out)('pops_options', pageB64);
    console.log(JSON.stringify(log, null, 1));
    console.log('page', width, 'x', height);
} finally {
    await chrome.close();
}
