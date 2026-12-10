// The wiggle's moiré (brief 1210 Q5, T-942): the Redberry Bush, worked, captured through its sway
// and compared against its resting sprite.
//
//   node docs/active/research/wiggle_moire/wg_capture.mjs --window=1920x1017 --label=before
//   node docs/active/research/wiggle_moire/wg_capture.mjs --window=1536x813 --dpr=1.25 --label=before
//
// A new guild by real clicks (the shipped mat at the window's own fit, `bench/browser/movingCases.mjs`),
// its first hero ordered onto a Redberry Bush through the engine, the game left running until the
// bush's hit loop is live. The transforms the game writes on the bush's hit wrapper over 3 s are
// recorded (`loopPoses`). Then the game and the drawing clocks stop, and each of those transforms is
// written back on the same wrapper, one at a time, and the screen captured:
//   * real art: each pose's clip against the art's own picture, at the best whole-pixel placement
//     (`exact`: the share of the art's opaque pixels drawn in their texel's own colour) and the
//     pose's offset from rest;
//   * coded art (`bench/browser/pixelKit.mjs`): every texel the same whole number of device px
//     (`exact`), or not (`uneven`: runs of other lengths), or resampled (`blended`).
// The box is then stood on 16 phases a sixteenth of a device px apart across (and 16 down), as a
// Token's fractional place on the mat puts it, and every pose judged again.
// Before that, `live`: the coded bush shot as fast as shots come for 4 s with the game running.
// `--fits=WxH,…` then resizes the window to each size and judges every pose again at that fit.
// `--type=token_oak_tree --tool=item_copper_woodaxe`: another Token, the hero given the tool first.
// `--no-phases` skips the phases. `--out=<dir>` writes there instead of here.
// Also measured: the transforms written one after another (how far each moved from the last, in
// device px, and the shortest pose), and round one captured loop, frame to frame, how far the
// picture moved and the share of its pixels that changed colour (as `wg_options.mjs` measures).
// Heroes, the work bar, the chips and the bush's bubbles are hidden while capturing (they stand over
// the bush's edges); the ambient sky and loot on the floor (a leaf, or a pile the bush dropped, can
// lie on the art) are hidden throughout, the live shots too. Writes here:
// `<label>_<window>_<dpr>_strip.png` (rest and each pose, 4x, nearest), `_wiggle_1x.gif` / `_4x.gif`
// (one loop of the captured frames at the game's timing), `_rest.png`, `_ground.png` (the bush
// hidden) and `.json`.
// Inside the desktop app: `node bench/crispApp.mjs --cases=wiggle` (its `wiggle` case).
// ⚠️ Pixels compare only within one run. Starts its own dev server (port 5409) and headless Chrome,
// and stops both on any way out.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';
import { newGuild } from '../../../../bench/browser/movingCases.mjs';
import { CODED_ON, CODED_OFF, CODED_BOXES, judgeCoded } from '../../../../bench/browser/pixelKit.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', '..');
const require = createRequire(path.join(root, 'package.json'));
const sharp = require('sharp');

function parseArgs(argv) {
    const a = { width: 1920, height: 1017, dpr: 1, label: 'run', type: 'token_redberry_bush', phases: true, port: 5409, keepHero: false, fits: [] };
    for (const arg of argv) {
        const [k, ...rest] = arg.replace(/^--/, '').split('=');
        const v = rest.join('=');
        if (k === 'window') { const [w, h] = v.split('x').map(Number); a.width = w; a.height = h; }
        else if (k === 'dpr') a.dpr = Number(v);
        else if (k === 'label') a.label = v;
        else if (k === 'type') a.type = v;
        else if (k === 'no-phases') a.phases = false;
        else if (k === 'port') a.port = Number(v);
        else if (k === 'keep-hero') a.keepHero = true;
        else if (k === 'fits') a.fits = v.split(',').filter(Boolean);
        else if (k === 'tool') a.tool = v;
        else if (k === 'out') a.out = path.resolve(v);
        else throw new Error(`unknown option --${k}`);
    }
    return a;
}

const frames = (page, n = 2) => page.evaluate(`new Promise(r => { let k = ${n}; const f = () => (--k ? requestAnimationFrame(f) : r(true)); requestAnimationFrame(f); })`);

/** A screenshot clip as raw RGBA in device px; `clip` in CSS px. */
async function grab(page, dpr, clip) {
    const { data } = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
    const png = Buffer.from(data, 'base64');
    const { data: raw, info } = await sharp(png).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
    return { raw, width: info.width, height: info.height, x0: Math.round(clip.x * dpr), y0: Math.round(clip.y * dpr), png };
}

/** The art's own picture: RGBA texels. */
async function artPicture(file) {
    const { data, info } = await sharp(file).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
    return { data, w: info.width, h: info.height };
}

/**
 * Where the art is drawn in `shot` (step device px a texel) and how exactly: tries every whole-pixel
 * origin in `[ox0 - reach, ox0 + reach]` (and y) and keeps the one where most opaque texel pixels show
 * their texel's colour. Returns `{ ox, oy, exact, opaque }` (origin in shot px).
 */
function placeArt(shot, art, step, ox0, oy0, reach) {
    const tol = 2;
    // Every device pixel of every opaque texel, nearest-neighbour from origin (ox, oy). ⚠️ Not only
    // each texel's middle: at 2 px a texel a middle pixel matches at two origins a pixel apart.
    const score = (ox, oy) => {
        let hit = 0, n = 0;
        for (let ty = 0; ty < art.h; ty++) for (let tx = 0; tx < art.w; tx++) {
            const q = (ty * art.w + tx) * 4;
            if (art.data[q + 3] < 255) continue;
            const sx0 = ox + Math.round(tx * step), sx1 = ox + Math.round((tx + 1) * step);
            const sy0 = oy + Math.round(ty * step), sy1 = oy + Math.round((ty + 1) * step);
            for (let sy = sy0; sy < sy1; sy++) for (let sx = sx0; sx < sx1; sx++) {
                if (sx < 0 || sy < 0 || sx >= shot.width || sy >= shot.height) continue;
                n++;
                const p = (sy * shot.width + sx) * 4;
                if (Math.abs(shot.raw[p] - art.data[q]) <= tol && Math.abs(shot.raw[p + 1] - art.data[q + 1]) <= tol && Math.abs(shot.raw[p + 2] - art.data[q + 2]) <= tol) hit++;
            }
        }
        return { hit, n };
    };
    let best = null;
    for (let oy = oy0 - reach; oy <= oy0 + reach; oy++) {
        for (let ox = ox0 - reach; ox <= ox0 + reach; ox++) {
            const s = score(ox, oy);
            if (!best || s.hit > best.hit) best = { ox, oy, ...s };
        }
    }
    return { ox: best.ox, oy: best.oy, exact: best.n ? best.hit / best.n : 0, opaque: best.n, off: best.n - best.hit };
}

/**
 * Over the art's opaque pixels where `a` drew it (origin `at`): how many differ in `b` read `dx`,
 * `dy` px away. `dx = dy = 0` is what the eye sees change in place between the two frames.
 */
function diffOverArt(a, b, art, step, at, dx, dy) {
    let n = 0, off = 0;
    for (let ty = 0; ty < art.h; ty++) for (let tx = 0; tx < art.w; tx++) {
        if (art.data[(ty * art.w + tx) * 4 + 3] < 255) continue;
        for (let sy = at.oy + Math.round(ty * step); sy < at.oy + Math.round((ty + 1) * step); sy++) {
            for (let sx = at.ox + Math.round(tx * step); sx < at.ox + Math.round((tx + 1) * step); sx++) {
                const bx = sx + dx, by = sy + dy;
                if (sx < 0 || sy < 0 || sx >= a.width || sy >= a.height || bx < 0 || by < 0 || bx >= b.width || by >= b.height) continue;
                const p = (sy * a.width + sx) * 4, q = (by * b.width + bx) * 4;
                n++;
                if (a.raw[p] !== b.raw[q] || a.raw[p + 1] !== b.raw[q + 1] || a.raw[p + 2] !== b.raw[q + 2]) off++;
            }
        }
    }
    return { n, off, share: n ? off / n : 0 };
}

const parseTranslate = (s) => {
    const m = /translate\(\s*(-?[\d.e+-]+)px(?:,\s*(-?[\d.e+-]+)px)?\)/.exec(s || '');
    return m ? { x: Number(m[1]), y: Number(m[2] || 0) } : { x: 0, y: 0 };
};

/**
 * The transforms the loop wrote, one after another (`{t, v}`, the first one where the recording
 * began): each in device px (`perUnit` a mat unit), how far each write moved from the one before,
 * and how long the shortest pose stood. Each write is drawn in a frame of its own.
 */
function timelineJumps(seen, perUnit) {
    const px = seen.filter(s => s.v).map(s => ({ t: s.t, ...parseTranslate(s.v) })).map(s => ({ t: s.t, x: s.x * perUnit, y: s.y * perUnit }));
    const offGrid = px.filter(p => Math.abs(p.x - Math.round(p.x)) > 1e-3 || Math.abs(p.y - Math.round(p.y)) > 1e-3).length;
    const jumps = [];
    for (let i = 1; i < px.length; i++) jumps.push(Math.max(Math.abs(Math.round(px[i].x - px[i - 1].x)), Math.abs(Math.round(px[i].y - px[i - 1].y))));
    const held = [];
    for (let i = 1; i < px.length - 1; i++) held.push(px[i + 1].t - px[i].t);
    const tally = {};
    for (const j of jumps) tally[j] = (tally[j] || 0) + 1;
    return { writes: px.length, offGrid, largestJumpDevicePx: jumps.length ? Math.max(...jumps) : 0, jumps: tally, shortestHeldMs: held.length ? Math.min(...held) : null };
}

/**
 * Share of the art's pixels (where either shot draws it, `atA` / `atB` its origins) that hold
 * another colour in `b` than in `a`, read in place: what the eye sees change between two frames.
 */
function changedBetween(a, b, art, step, atA, atB) {
    const mask = new Uint8Array(a.width * a.height);
    for (const at of [atA, atB]) {
        for (let ty = 0; ty < art.h; ty++) for (let tx = 0; tx < art.w; tx++) {
            if (art.data[(ty * art.w + tx) * 4 + 3] < 255) continue;
            for (let sy = at.oy + Math.round(ty * step); sy < at.oy + Math.round((ty + 1) * step); sy++) {
                for (let sx = at.ox + Math.round(tx * step); sx < at.ox + Math.round((tx + 1) * step); sx++) {
                    if (sx >= 0 && sy >= 0 && sx < a.width && sy < a.height) mask[sy * a.width + sx] = 1;
                }
            }
        }
    }
    let n = 0, d = 0;
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        n++;
        const p = i * 4;
        if (a.raw[p] !== b.raw[p] || a.raw[p + 1] !== b.raw[p + 1] || a.raw[p + 2] !== b.raw[p + 2]) d++;
    }
    return n ? d / n : 0;
}

/**
 * The mat's ambient sky (leaves, petals, birds, cloud shadows: `AmbientLife`) and the loot on the
 * floor hidden: both are drawn over Tokens, and a leaf or a dropped pile standing on the art reads as
 * a fault of the art's drawing.
 */
const SKY_OFF = `(() => { if (!document.getElementById('wg-sky')) { const st = document.createElement('style'); st.id = 'wg-sky'; st.textContent = '[data-ambient-sky], [data-loot-id] { visibility: hidden !important; }'; document.head.appendChild(st); } return true; })()`;

/**
 * Live: the game running as the player sees it (hero swinging, chips flying), the worked Token's
 * picture coded, shot as fast as shots come for `ms`; each shot judged, with the pose read just
 * before it. The picture is put back after. Reads the page only: works inside the desktop app.
 */
async function liveShots(page, dpr, id, ms = 4000) {
    const wrap = `document.querySelector('[data-hit-art="${id}"]')`;
    await page.evaluate(SKY_OFF);
    await page.evaluate(CODED_ON({ scope: `[data-hit-art="${id}"]`, selector: 'img' }));
    await sleep(200);
    const tally = {};
    const byPose = {};
    let shots = 0;
    try {
        const until = Date.now() + ms;
        while (Date.now() < until) {
            const at = await page.evaluate(`(() => { const r = ${wrap}.querySelector('img').getBoundingClientRect(); return { x: r.left - 16, y: r.top - 16, width: r.width + 32, height: r.height + 32, v: ${wrap}.style.transform }; })()`);
            const s = await grab(page, dpr, at);
            const boxes = await page.evaluate(CODED_BOXES);
            const v = judgeCoded(s, boxes[0], { dpr, margin: 2 });
            shots++;
            tally[v.verdict] = (tally[v.verdict] || 0) + 1;
            const k = `x${parseTranslate(at.v).x.toFixed(3)}`;
            byPose[k] = byPose[k] || {};
            byPose[k][v.verdict] = (byPose[k][v.verdict] || 0) + 1;
        }
    } finally {
        await page.evaluate(CODED_OFF);
    }
    return { shots, tally, byPose };
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const tag = `${args.label}_${args.width}x${args.height}_${args.dpr}`;
    const outDir = args.out || here;
    fs.mkdirSync(outDir, { recursive: true });
    let server = null, chrome = null;
    const out = { args, tag };
    try {
        server = await startDevServer({ port: args.port });
        chrome = await launchChrome({ width: args.width, height: args.height, dpr: args.dpr });
        out.chrome = chrome.info.product;
        console.log(`${tag}: ${chrome.info.product}, dev server ${server.url}`);
        const page = await chrome.newPage();
        await newGuild(page, server.url);
        await page.mouse('mouseMoved', 2, 2);
        let fit = await page.evaluate(`Number(document.querySelector('[data-board-scale]').dataset.boardScale)`);
        const pick = await page.evaluate(`(() => {
            const g = window.__perf.game;
            const els = [...document.querySelectorAll('[data-token-art="true"][data-token-type=${JSON.stringify(args.type)}]')];
            if (!els.length) return null;
            const id = els[0].dataset.tokenId;
            const t = g.BoardState.getTokenById(id);
            const hero = g.GameState.heroes[0];
            ${args.tool ? `g.InventoryManager.addItem(${JSON.stringify(args.tool)}, 1); g.EquipmentManager.equipItem(hero.id, ${JSON.stringify(args.tool)});` : ''}
            const r = g.Orders.orderAt(hero.id, { x: t.x, y: t.y });
            return { id, x: t.x, y: t.y, hero: hero.id, order: r };
        })()`);
        if (!pick) throw new Error(`no ${args.type} on the new guild's mat`);
        console.log(`fit ${fit}; ${args.type} ${pick.id} at (${pick.x}, ${pick.y}); ${pick.hero} ordered: ${JSON.stringify(pick.order)}`);
        const wrap = `document.querySelector('[data-hit-art="${pick.id}"]')`;
        await page.waitFor(`${wrap}?.dataset.tokenHitLive === 'true'`, { timeoutMs: 60000, intervalMs: 100, what: 'the bush to be worked' });
        // What the game writes: every transform on the wrapper over 3 s, with when.
        const live = await page.evaluate(`new Promise((resolve) => {
            const el = ${wrap};
            const seen = [];
            const t0 = performance.now();
            seen.push({ t: 0, v: el.style.transform });
            const mo = new MutationObserver(() => { const v = el.style.transform; if (v !== seen[seen.length - 1].v) seen.push({ t: Math.round(performance.now() - t0), v }); });
            mo.observe(el, { attributes: true, attributeFilter: ['style'] });
            setTimeout(() => { mo.disconnect(); resolve({ seen, willChange: el.style.willChange, hit: el.dataset.tokenHit, unit: null }); }, 3000);
        })`, { timeoutMs: 20000 });
        out.live = live;
        const distinct = [...new Set(live.seen.map(s => s.v))];
        console.log(`hit loop "${live.hit}", will-change ${live.willChange}; transforms written: ${distinct.join(' | ')}`);
        console.log(`timeline (ms): ${live.seen.map(s => `${s.t}:${parseTranslate(s.v).x.toFixed(3)}`).join(' ')}`);
        out.liveJumps = timelineJumps(live.seen, fit * args.dpr);
        console.log(`written one after another: ${JSON.stringify(out.liveJumps)}`);

        out.liveShots = await liveShots(page, args.dpr, pick.id);
        console.log(`live, the game running (hero, chips): ${out.liveShots.shots} shots of the coded bush: ${JSON.stringify(out.liveShots.tally)}; by the pose read before each: ${JSON.stringify(out.liveShots.byPose)}`);

        // Freeze: the game, then every drawing clock, so nothing writes the wrapper but us.
        await page.evaluate(`(async () => {
            window.__perf.game.GameLoop.stop();
            const fc = await import('/src/ui/components/board/frameClock.js');
            fc.setDrawingPaused(true);
            return true;
        })()`);
        await page.evaluate(`(() => { const st = document.createElement('style'); st.id = 'wg-hide'; st.textContent = '${args.keepHero ? '' : '[data-board-hero], '}[data-work-bars], [data-work-bar-slot], [data-fx-chip], [data-token-overlay="${pick.id}"] { visibility: hidden !important; }'; document.head.appendChild(st); return true; })()`);
        await sleep(600);

        // Poses: no transform at all (the bush at rest, unworked), then each transform the loop wrote,
        // ordered by its x.
        let poses = [{ name: 'rest', v: '' }, ...distinct.filter(v => v).sort((p, q) => parseTranslate(p).x - parseTranslate(q).x).map(v => ({ name: `x${parseTranslate(v).x.toFixed(3)}`, v }))];
        const setPose = async (v) => { await page.evaluate(`(${wrap}.style.transform = ${JSON.stringify(v)}, true)`); await frames(page, 3); };
        const geom = async () => page.evaluate(`(() => {
            const img = ${wrap}.querySelector('img:not([data-sprite-shadow])');
            const r = img.getBoundingClientRect();
            const box = document.querySelector('[data-token-art="true"][data-token-id="${pick.id}"]');
            return { left: r.left, top: r.top, width: r.width, height: r.height, nw: img.naturalWidth, src: img.getAttribute('src'), boxLeft: box.style.left, boxTop: box.style.top, frac: ((box.getBoundingClientRect().left * devicePixelRatio) % 1 + 1) % 1, fracY: ((box.getBoundingClientRect().top * devicePixelRatio) % 1 + 1) % 1 };
        })()`);
        const g0 = await geom();
        let step = g0.width * args.dpr / g0.nw;
        out.fit = fit;
        out.step = step;
        out.art = g0;
        console.log(`art ${g0.src} ${g0.width}x${g0.height} CSS px at (${g0.left.toFixed(3)}, ${g0.top.toFixed(3)}), ${step} device px a texel; box at device-px fraction ${g0.frac.toFixed(3)}, ${g0.fracY.toFixed(3)}`);
        const artFile = path.join(root, 'public', decodeURIComponent(g0.src.replace(/^\//, '').split('?')[0]));
        const art = await artPicture(artFile);
        const pad = 12;
        let clip = { x: Math.floor(g0.left - pad), y: Math.floor(g0.top - pad), width: Math.ceil(g0.width + 2 * pad), height: Math.ceil(g0.height + 2 * pad) };
        let reach = Math.ceil(3 * step) + 4;

        // One pass: every pose captured as it is (real art), then coded.
        const pass = async (label) => {
            await setPose('');
            const g = await geom();
            const shots = [];
            const realRows = [];
            for (const p of poses) {
                await setPose(p.v);
                const s = await grab(page, args.dpr, clip);
                const want = parseTranslate(p.v);
                const exp = { x: Math.round((g.left * args.dpr) - s.x0), y: Math.round((g.top * args.dpr) - s.y0) };
                const placed = placeArt(s, art, step, exp.x + Math.round(want.x * fit * args.dpr), exp.y + Math.round(want.y * fit * args.dpr), reach);
                shots.push({ pose: p, shot: s, placed });
                realRows.push({ pose: p.name, transform: p.v, devicePx: +(want.x * fit * args.dpr).toFixed(4), exact: +placed.exact.toFixed(4), off: placed.off, opaque: placed.opaque, at: [placed.ox, placed.oy] });
            }
            const rest = shots[0];
            for (const [k, s] of shots.entries()) {
                const dx = s.placed.ox - rest.placed.ox, dy = s.placed.oy - rest.placed.oy;
                realRows[k].movedPx = [dx, dy];
                // Rest moved by the pose's whole-pixel offset, against the pose: what changed apart from moving.
                realRows[k].diffFromRestMoved = diffOverArt(rest.shot, s.shot, art, step, rest.placed, dx, dy).off;
                // What the eye sees change in place: the art's pixels that hold another colour in this pose.
                realRows[k].changedInPlace = +diffOverArt(rest.shot, s.shot, art, step, rest.placed, 0, 0).share.toFixed(4);
            }
            // Coded: the same poses with the picture swapped for a coded one.
            await page.evaluate(CODED_ON({ scope: `[data-hit-art="${pick.id}"]`, selector: 'img' }));
            await sleep(200);
            const codedRows = [];
            for (const p of poses) {
                await setPose(p.v);
                const s = await grab(page, args.dpr, clip);
                const boxes = await page.evaluate(CODED_BOXES);
                const v = judgeCoded(s, boxes[0], { dpr: args.dpr, margin: 2 });
                codedRows.push({ pose: p.name, verdict: v.verdict, runs: v.runs, faults: v.faults, blendShare: v.blendShare, lengths: v.lengths });
            }
            await page.evaluate(CODED_OFF);
            await setPose(poses[0].v);
            return { label, frac: [+g.frac.toFixed(4), +g.fracY.toFixed(4)], boxLeft: g.boxLeft, real: realRows, coded: codedRows, shots };
        };

        const natural = await pass('natural place');
        out.natural = { ...natural, shots: undefined };
        console.log(`\nat its own place (box device-px fraction ${natural.frac.join(', ')}):`);
        console.log('pose            device px   real exact   off px   moved   off rest moved   changed in place   coded verdict  runs  faults  lengths');
        for (const [k, r] of natural.real.entries()) {
            const c = natural.coded[k];
            console.log(`${r.pose.padEnd(15)} ${String(r.devicePx).padStart(9)}   ${(r.exact * 100).toFixed(2).padStart(9)} %  ${String(r.off).padStart(6)}   ${r.movedPx.join(',').padStart(5)}   ${String(r.diffFromRestMoved).padStart(14)}   ${(r.changedInPlace * 100).toFixed(1).padStart(14)} %   ${c.verdict.padEnd(13)} ${String(c.runs).padStart(5)} ${String(c.faults).padStart(6)}  ${JSON.stringify(c.lengths)}`);
        }
        // Each pose drawn exactly where its transform says, and as the art moved whole (nothing else changed).
        out.naturalSummary = {
            poses: natural.real.length,
            notExact: natural.real.filter(q => q.exact < 0.995).length,
            codedNotExact: natural.coded.filter(q => q.verdict !== 'exact').length,
            notWhereWritten: natural.real.filter(q => q.movedPx[0] !== Math.round(q.devicePx) || q.movedPx[1] !== 0).length,
            changedApartFromMoving: natural.real.reduce((t, q) => t + q.diffFromRestMoved, 0)
        };
        console.log(`natural place: ${JSON.stringify(out.naturalSummary)}`);

        // The strip: each pose's clip, 4x nearest, side by side, labelled.
        const Z = 4;
        const tiles = [];
        for (const s of natural.shots) {
            const png = await sharp(s.shot.png).resize({ width: s.shot.width * Z, height: s.shot.height * Z, kernel: 'nearest' }).png().toBuffer();
            tiles.push({ png, w: s.shot.width * Z, h: s.shot.height * Z, name: s.pose.name });
        }
        const gap = 8, head = 28;
        const W = tiles.reduce((t, x) => t + x.w + gap, gap), H = Math.max(...tiles.map(t => t.h)) + head + gap;
        const comps = [];
        let x = gap;
        for (const t of tiles) {
            comps.push({ input: t.png, left: x, top: head });
            comps.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${t.w}" height="${head}"><text x="4" y="20" font-family="Consolas, monospace" font-size="18" fill="#fff">${t.name}</text></svg>`), left: x, top: 0 });
            x += t.w + gap;
        }
        fs.writeFileSync(path.join(outDir, `${tag}_rest.png`), natural.shots[0].shot.png);
        const stripFile = path.join(outDir, `${tag}_strip.png`);
        await sharp({ create: { width: W, height: H, channels: 4, background: { r: 24, g: 24, b: 28, alpha: 1 } } }).composite(comps).png().toFile(stripFile);
        console.log(`\nstrip: ${stripFile}`);

        // The wiggle as the game plays it: one loop of the recorded timeline (from one rest to the
        // next), each pose its captured frame, at 1x (as the screen shows it) and 4x. A rest is a pose
        // at home held long: a wiggle may also pass home on its way across.
        const zeros = live.seen.map((s, i) => {
            const p = parseTranslate(s.v);
            const held = i + 1 < live.seen.length ? live.seen[i + 1].t - s.t : 0;
            return p.x === 0 && p.y === 0 && s.v && held >= 150 ? i : -1;
        }).filter(i => i >= 0);
        if (zeros.length >= 2) {
            // The last whole loop recorded: the first can carry a stall from just before recording.
            const [i0, i1] = zeros.slice(-2);
            const seq = [];
            for (let k = i0; k < i1; k++) seq.push({ v: live.seen[k].v, ms: live.seen[k + 1].t - live.seen[k].t });
            const shotOf = (v) => natural.shots.find(s => s.pose.v === v) || natural.shots[0];
            for (const z of [1, 4]) {
                const pngs = await Promise.all(seq.map(q => { const s = shotOf(q.v).shot; return sharp(s.png).resize({ width: s.width * z, height: s.height * z, kernel: 'nearest' }).png().toBuffer(); }));
                const gif = path.join(outDir, `${tag}_wiggle_${z}x.gif`);
                await sharp(pngs, { join: { animated: true } }).gif({ delay: seq.map(q => q.ms), loop: 0, effort: 10, dither: 0 }).toFile(gif);
                console.log(`gif: ${gif} (${seq.map(q => `${parseTranslate(q.v).x.toFixed(2)}:${q.ms}ms`).join(' ')})`);
            }
            out.loop = seq;
            // Frame to frame round the loop, as captured: how far the picture moved (its measured
            // place, device px), whether by an odd number of art px (a one-texel pattern turns
            // inside out), and the share of its pixels that changed colour in place.
            const steps = [];
            for (let k = 0; k < seq.length; k++) {
                const a = shotOf(seq[k].v), b = shotOf(seq[(k + 1) % seq.length].v);
                const dx = b.placed.ox - a.placed.ox, dy = b.placed.oy - a.placed.oy;
                const jump = Math.max(Math.abs(dx), Math.abs(dy));
                if (!jump) continue;
                const art2 = jump / step;
                steps.push({ from: a.pose.name, to: b.pose.name, moved: [dx, dy], jump, oneTexel: Math.abs(art2 - Math.round(art2)) < 1e-6 && Math.round(art2) % 2 === 1, changed: +changedBetween(a.shot, b.shot, art, step, a.placed, b.placed).toFixed(4) });
            }
            out.steps = {
                steps: steps.length,
                largestJumpDevicePx: Math.max(...steps.map(s => s.jump)),
                oneTexelSteps: steps.filter(s => s.oneTexel).length,
                meanChanged: +(steps.reduce((t, s) => t + s.changed, 0) / steps.length).toFixed(3),
                changedPerLoop: +steps.reduce((t, s) => t + s.changed, 0).toFixed(2),
                each: steps
            };
            console.log(`frame to frame round one loop: ${steps.length} steps, largest ${out.steps.largestJumpDevicePx} device px, ${out.steps.oneTexelSteps} one-texel steps, mean ${(out.steps.meanChanged * 100).toFixed(1)} % of the picture changes colour a step, ${out.steps.changedPerLoop} pictures a loop`);
        }

        // The ground under the bush with the bush hidden, for drawing other wiggles over it.
        await page.evaluate(`(${wrap}.style.visibility = 'hidden', true)`);
        await frames(page, 3);
        const ground = await grab(page, args.dpr, clip);
        fs.writeFileSync(path.join(outDir, `${tag}_ground.png`), ground.png);
        await page.evaluate(`(${wrap}.style.visibility = '', true)`);
        await frames(page, 2);
        out.groundArtAt = [natural.shots[0].placed.ox, natural.shots[0].placed.oy];

        // Phases: the box stood a sixteenth of a device px at a time across, then down.
        if (args.phases) {
            const box = `document.querySelector('[data-token-art="true"][data-token-id="${pick.id}"]')`;
            const base = await page.evaluate(`(() => { const b = ${box}; b.style.transition = 'none'; const r = b.getBoundingClientRect(); return { left: parseFloat(b.style.left), top: parseFloat(b.style.top), dl: r.left * devicePixelRatio, dt: r.top * devicePixelRatio }; })()`);
            const perUnit = fit * args.dpr;
            const rows = [];
            for (const axis of ['x', 'y']) {
                for (let k = 0; k < 16; k++) {
                    // From the whole device px at or below where it stands, plus k/16.
                    const wantX = axis === 'x' ? Math.floor(base.dl) + k / 16 : base.dl;
                    const wantY = axis === 'y' ? Math.floor(base.dt) + k / 16 : base.dt;
                    await page.evaluate(`(() => { const b = ${box}; b.style.left = '${base.left + (wantX - base.dl) / perUnit}px'; b.style.top = '${base.top + (wantY - base.dt) / perUnit}px'; return true; })()`);
                    await frames(page, 2);
                    const r = await pass(`${axis} +${k}/16`);
                    const realBad = r.real.filter(q => q.exact < 0.995).map(q => q.pose);
                    const codedBad = r.coded.filter(q => q.verdict !== 'exact').map(q => `${q.pose}:${q.verdict}`);
                    rows.push({ axis, k, frac: r.frac, realBad, codedBad, real: r.real.map(q => q.exact), coded: r.coded.map(q => [q.verdict, q.lengths]) });
                    console.log(`${axis} +${String(k).padStart(2)}/16 (frac ${r.frac.join(', ')}): real not exact ${realBad.length}/${poses.length} ${realBad.join(' ')}; coded faults ${codedBad.length}/${poses.length} ${codedBad.join(' ')}`);
                }
            }
            await page.evaluate(`(() => { const b = ${box}; b.style.left = '${base.left}px'; b.style.top = '${base.top}px'; return true; })()`);
            out.phases = rows;
            const posesBad = rows.reduce((t, r) => t + r.codedBad.length, 0);
            const realBad = rows.reduce((t, r) => t + r.realBad.length, 0);
            out.phaseSummary = { placements: rows.length, poseFrames: rows.length * poses.length, codedFaults: posesBad, realNotExact: realBad };
            console.log(`\nphases: ${rows.length} placements x ${poses.length} poses: coded faults ${posesBad}, real art not exact ${realBad}`);
        }

        // Other fits: the window resized (the mat refits, the loop restarts with its new unit); the
        // transforms the loop writes recorded with the clocks running for 1.2 s, then every pose judged.
        if (args.fits.length) {
            out.fits = [];
            for (const wh of args.fits) {
                const [w, h] = wh.split('x').map(Number);
                await page.setViewport(w, h, args.dpr);
                await sleep(1500);
                fit = await page.evaluate(`Number(document.querySelector('[data-board-scale]').dataset.boardScale)`);
                const timeline = await page.evaluate(`(async () => {
                    const fc = await import('/src/ui/components/board/frameClock.js');
                    const el = ${wrap};
                    const t0 = performance.now();
                    const seen = [{ t: 0, v: el.style.transform }];
                    const mo = new MutationObserver(() => { const v = el.style.transform; if (v !== seen[seen.length - 1].v) seen.push({ t: Math.round(performance.now() - t0), v }); });
                    mo.observe(el, { attributes: true, attributeFilter: ['style'] });
                    fc.setDrawingPaused(false);
                    await new Promise(r => setTimeout(r, 2200));
                    fc.setDrawingPaused(true);
                    mo.disconnect();
                    return seen;
                })()`);
                const seen = [...new Set(timeline.map(s => s.v))];
                const jumps = timelineJumps(timeline.slice(1), fit * args.dpr);
                poses = [{ name: 'rest', v: '' }, ...seen.filter(v => v).sort((p, q) => parseTranslate(p).x - parseTranslate(q).x).map(v => ({ name: `x${parseTranslate(v).x.toFixed(3)}`, v }))];
                await setPose('');
                const g = await geom();
                step = g.width * args.dpr / g.nw;
                clip = { x: Math.floor(g.left - pad), y: Math.floor(g.top - pad), width: Math.ceil(g.width + 2 * pad), height: Math.ceil(g.height + 2 * pad) };
                reach = Math.ceil(3 * step) + 4;
                const r = await pass(`${wh}`);
                const realBad = r.real.filter(q => q.exact < 0.995).map(q => `${q.pose}:${(q.exact * 100).toFixed(1)}%`);
                const codedBad = r.coded.filter(q => q.verdict !== 'exact').map(q => `${q.pose}:${q.verdict}${JSON.stringify(q.lengths)}`);
                const misplaced = r.real.filter(q => q.movedPx[0] !== Math.round(q.devicePx) || q.movedPx[1] !== 0).map(q => q.pose);
                out.fits.push({ window: wh, fit, step, frac: r.frac, poses: poses.map(p => p.v), real: r.real.map(q => q.exact), coded: r.coded.map(q => [q.verdict, q.lengths]), changedInPlace: r.real.map(q => q.changedInPlace), moved: r.real.map(q => q.movedPx), misplaced, jumps });
                console.log(`${wh}: fit ${fit}, ${step.toFixed(4)} device px a texel, box frac ${r.frac.join(', ')}, ${poses.length - 1} poses: real not exact ${realBad.length} ${realBad.join(' ')}; coded faults ${codedBad.length} ${codedBad.join(' ')}; not where written ${misplaced.length}; written one after another ${JSON.stringify(jumps)}`);
            }
        }
        fs.writeFileSync(path.join(outDir, `${tag}.json`), JSON.stringify(out, (k, v) => (k === 'shots' ? undefined : v), 2));
        await page.close();
    } finally {
        if (chrome) await chrome.close();
        if (server) await server.close();
    }
}

main().then((code) => process.exit(code || 0), (err) => { console.error(err); process.exit(3); });
