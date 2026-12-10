// Ways the Redberry Bush could wiggle (brief 1210 Q5, T-942), drawn side by side for the owner's pick.
//
//   node docs/active/research/wiggle_moire/wg_options.mjs [--from=before_1920x1017_1]
//
// Drawn here, not in the game: the art at 2 device px a texel (nearest) over the ground captured
// under the bush in the game (`<from>_ground.png`, `wg_capture.mjs`), where the game draws it
// (`groundArtAt`). Today's wiggle drawn this way is the game's own frames to the pixel (the capture
// measured every pose exact), so A is what the screen shows; B to D are not built.
//   A  today: the whole picture held at 1, 2, 1, -1, -2, -1 art px (100/150/100/100/150/100 ms), rest 300 ms
//   B  rooted: the same poses, the top third of the picture moves the whole way, the middle third
//      half of it (whole art px, toward rest), the base stays
//   C  device-pixel steps: the same path and times, each art-pixel step taken as two device-pixel
//      steps of half its time (mid-step the picture stands half an art pixel off its grid)
//   D  two-pixel steps: rest, 2, rest... the reach without the 1 art px poses: 0 (300), 2 (350), -2 (350)
// Per option, over one loop: the steps, the largest jump, and per step the share of the picture's
// pixels that change colour (what flickers); and the steps that move fine detail by exactly one art
// pixel (a one-texel dither moved one texel turns inside out rather than visibly moves).
// Writes `options_1x.gif`, `options_3x.gif` (one loop, 25 ms ticks) and `options.json` here.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', '..');
const require = createRequire(path.join(root, 'package.json'));
const sharp = require('sharp');

const from = (process.argv.find(a => a.startsWith('--from=')) || '--from=before_1920x1017_1').slice(7);
const meta = JSON.parse(fs.readFileSync(path.join(here, `${from}.json`), 'utf8'));
const STEP = Math.round(meta.step);
const [OX, OY] = meta.groundArtAt;
const ground = await sharp(path.join(here, `${from}_ground.png`)).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
const artFile = path.join(root, 'public', meta.art.src.replace(/^\//, '').split('?')[0]);
const art = await sharp(artFile).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
const AW = art.info.width, AH = art.info.height, GW = ground.info.width, GH = ground.info.height;

// The picture's opaque rows, split in thirds for B.
let top = AH, bottom = -1;
for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) if (art.data[(y * AW + x) * 4 + 3] === 255) { top = Math.min(top, y); bottom = Math.max(bottom, y); }
const third = (bottom - top + 1) / 3;
const bandOf = (ty) => (ty < top + third ? 0 : ty < top + 2 * third ? 1 : 2);

/** A frame: per band, the x offset in DEVICE px. */
const whole = (x) => [x * STEP, x * STEP, x * STEP];
const rooted = (x) => [x * STEP, Math.trunc(x / 2) * STEP, 0];

const TODAY = [[0, 300], [1, 100], [2, 150], [1, 100], [-1, 100], [-2, 150], [-1, 100]];
const OPTIONS = {
    A: { name: 'A today', frames: TODAY.map(([x, ms]) => ({ ms, off: whole(x) })) },
    B: { name: 'B rooted', frames: TODAY.map(([x, ms]) => ({ ms, off: rooted(x) })) },
    C: {
        name: 'C device px',
        frames: (() => {
            const out = [];
            let at = 0;
            for (const [x, ms] of TODAY.slice(1)) {
                const to = x * STEP;
                const n = Math.abs(to - at);
                for (let k = 1; k <= n; k++) out.push({ ms: ms / n, off: [0, 0, 0].map(() => at + Math.sign(to - at) * k) });
                at = to;
            }
            // Back to rest a device px at a time too, out of the rest's own time.
            const back = Math.abs(at);
            for (let k = 1; k < back; k++) out.push({ ms: 50, off: [0, 0, 0].map(() => at - Math.sign(at) * k) });
            return [{ ms: 300 - 50 * Math.max(0, back - 1), off: [0, 0, 0] }, ...out];
        })()
    },
    D: { name: 'D two px', frames: [[0, 300], [2, 350], [-2, 350]].map(([x, ms]) => ({ ms, off: whole(x) })) }
};

function render(off) {
    const buf = Buffer.from(ground.data);
    for (let ty = 0; ty < AH; ty++) for (let tx = 0; tx < AW; tx++) {
        const q = (ty * AW + tx) * 4;
        if (art.data[q + 3] < 255) continue;
        const dx = off[bandOf(ty)];
        for (let sy = OY + ty * STEP; sy < OY + (ty + 1) * STEP; sy++) for (let sx = OX + tx * STEP + dx; sx < OX + (tx + 1) * STEP + dx; sx++) {
            if (sx < 0 || sy < 0 || sx >= GW || sy >= GH) continue;
            const p = (sy * GW + sx) * 4;
            buf[p] = art.data[q]; buf[p + 1] = art.data[q + 1]; buf[p + 2] = art.data[q + 2]; buf[p + 3] = 255;
        }
    }
    return buf;
}

/** Share of the picture's pixels (where either frame draws the art) that change colour between two frames. */
function changed(a, b, offA, offB) {
    const mask = new Uint8Array(GW * GH);
    for (const off of [offA, offB]) for (let ty = 0; ty < AH; ty++) for (let tx = 0; tx < AW; tx++) {
        if (art.data[(ty * AW + tx) * 4 + 3] < 255) continue;
        const dx = off[bandOf(ty)];
        for (let sy = OY + ty * STEP; sy < OY + (ty + 1) * STEP; sy++) for (let sx = OX + tx * STEP + dx; sx < OX + (tx + 1) * STEP + dx; sx++) if (sx >= 0 && sy >= 0 && sx < GW && sy < GH) mask[sy * GW + sx] = 1;
    }
    let n = 0, d = 0;
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        n++;
        const p = i * 4;
        if (a[p] !== b[p] || a[p + 1] !== b[p + 1] || a[p + 2] !== b[p + 2]) d++;
    }
    return d / n;
}

const report = {};
const rendered = {};
for (const [k, o] of Object.entries(OPTIONS)) {
    const imgs = o.frames.map(f => render(f.off));
    rendered[k] = { imgs, frames: o.frames };
    const steps = [];
    for (let i = 0; i < o.frames.length; i++) {
        const j = (i + 1) % o.frames.length;
        const a = o.frames[i].off, b = o.frames[j].off;
        const jump = Math.max(...a.map((v, n) => Math.abs(b[n] - v)));
        if (!jump) continue;
        // A band moved by an odd number of art px: its one-texel detail turned inside out.
        const inverts = a.some((v, n) => (Math.abs(b[n] - v) / STEP) % 2 === 1);
        steps.push({ jump, inverts, changed: changed(imgs[i], imgs[j], a, b) });
    }
    const loopMs = o.frames.reduce((t, f) => t + f.ms, 0);
    report[k] = {
        name: o.name,
        loopMs,
        steps: steps.length,
        largestJumpDevicePx: Math.max(...steps.map(s => s.jump)),
        oneTexelSteps: steps.filter(s => s.inverts).length,
        meanChanged: +(steps.reduce((t, s) => t + s.changed, 0) / steps.length).toFixed(3),
        changedPerLoop: +steps.reduce((t, s) => t + s.changed, 0).toFixed(2),
        frames: o.frames.map(f => [f.off.join('/'), f.ms])
    };
}
console.log('option        loop ms  steps  largest jump  one-texel steps  mean changed a step  changed in a loop (pictures)');
for (const r of Object.values(report)) console.log(`${r.name.padEnd(13)} ${String(r.loopMs).padStart(7)}  ${String(r.steps).padStart(5)}  ${String(r.largestJumpDevicePx).padStart(9)} px  ${String(r.oneTexelSteps).padStart(15)}  ${(r.meanChanged * 100).toFixed(1).padStart(18)} %  ${String(r.changedPerLoop).padStart(10)}`);
fs.writeFileSync(path.join(here, 'options.json'), JSON.stringify({ from, step: STEP, report }, null, 2));

// One loop on a 25 ms tick, the four side by side, labelled.
const TICK = 25;
const loop = Math.max(...Object.values(report).map(r => r.loopMs));
const at = (k, t) => {
    let s = 0;
    for (const [i, f] of rendered[k].frames.entries()) { s += f.ms; if (t < s) return rendered[k].imgs[i]; }
    return rendered[k].imgs[0];
};
const keys = Object.keys(OPTIONS);
for (const z of [1, 3]) {
    const gap = 6 * z, head = 22;
    const W = keys.length * (GW * z + gap) + gap, H = GH * z + head + gap;
    const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${head}">${keys.map((k, i) => `<text x="${gap + i * (GW * z + gap) + 2}" y="16" font-family="Consolas, monospace" font-size="${z === 1 ? 11 : 16}" fill="#fff">${OPTIONS[k].name}</text>`).join('')}</svg>`);
    const pngs = [];
    for (let t = 0; t < loop; t += TICK) {
        const comps = [{ input: label, left: 0, top: 0 }];
        for (const [i, k] of keys.entries()) {
            const img = await sharp(at(k, t), { raw: { width: GW, height: GH, channels: 4 } }).resize({ width: GW * z, height: GH * z, kernel: 'nearest' }).png().toBuffer();
            comps.push({ input: img, left: gap + i * (GW * z + gap), top: head });
        }
        pngs.push(await sharp({ create: { width: W, height: H, channels: 4, background: { r: 24, g: 24, b: 28, alpha: 1 } } }).composite(comps).png().toBuffer());
    }
    const file = path.join(here, `options_${z}x.gif`);
    await sharp(pngs, { join: { animated: true } }).gif({ delay: pngs.map(() => TICK), loop: 0, effort: 10, dither: 0 }).toFile(file);
    console.log(`gif: ${file} (${pngs.length} frames)`);
    if (z === 3) {
        // A still: each option at its widest pose.
        const comps = [{ input: label, left: 0, top: 0 }];
        for (const [i, k] of keys.entries()) {
            const f = rendered[k].frames.reduce((b, q, n) => (q.off[0] > rendered[k].frames[b].off[0] ? n : b), 0);
            const img = await sharp(rendered[k].imgs[f], { raw: { width: GW, height: GH, channels: 4 } }).resize({ width: GW * z, height: GH * z, kernel: 'nearest' }).png().toBuffer();
            comps.push({ input: img, left: gap + i * (GW * z + gap), top: head });
        }
        await sharp({ create: { width: W, height: H, channels: 4, background: { r: 24, g: 24, b: 28, alpha: 1 } } }).composite(comps).png().toFile(path.join(here, 'options_widest_3x.png'));
    }
}
