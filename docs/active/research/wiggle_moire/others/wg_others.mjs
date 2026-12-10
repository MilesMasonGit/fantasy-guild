// The other work animations, today vs taken one device pixel at a time (the sway's treatment), drawn
// side by side for the owner's pick. Research only: nothing here changes the game.
//
//   node docs/active/research/wiggle_moire/others/wg_others.mjs
//
// For each entry of `HIT_ANIMATIONS`: a shipped Token that plays it, its art at 2 device px a texel
// (nearest) over ground captured in the game under a Token (`wg_capture.mjs`: the Oak Tree's and the
// Copper Ore Vein's own ground, the Redberry Bush's for the rest), one 1000 ms loop from the strike.
//   today        the poses as the game plays them (`hitPoses` without a device step)
//   device px    the same path and times one device px at a time (`hitPoses` as if the animation were
//                marked `devicePixelSteps`, the way the sway now plays)
//   mixed        not built: device px only where each step of a jump would last a 60 Hz frame
//                (16.7 ms), today's art-pixel jump where it would not; drawn (`<animation>_mixed_3x.gif`,
//                the three side by side) only where it is neither of the other two
// Drawn like this today's frames are the game's own to the pixel (the capture measured every pose of
// the sway, the shake and the jitter exact), so `today` is what the screen shows.
// Per version, over one loop: the steps, the largest jump, the steps that move by an odd number of art
// px (a one-texel pattern turns inside out), the mean share of the picture's pixels that change colour
// a step (what flickers) and that summed over a loop, the shortest pose, and, sampled as a 60 Hz screen
// shows it (16.7 ms frames at 17 phases), how often a shown frame jumps more than one device px.
// Writes `<animation>_1x.gif`, `<animation>_3x.gif` (20 ms a frame, the shortest a GIF plays) and
// `others.json` here. Reads the art from `public/assets/` (never writes there) and `data/tokens.json`.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const research = path.resolve(here, '..');
const root = path.resolve(here, '..', '..', '..', '..', '..');
const require = createRequire(path.join(root, 'package.json'));
const sharp = require('sharp');
const { HIT_ANIMATIONS, SKILL_HIT, HIT_PERIOD_MS, hitPoses } = await import(pathToFileURL(path.join(root, 'src/ui/components/board/hitAnimations.js')).href);

const STEP = 2;
const PAD = 16;
const PERIOD = HIT_PERIOD_MS;

/** Per animation: the Token shown, its art, and the capture whose ground it stands on. */
const SAMPLES = {
    sway: { token: 'Redberry Bush', art: 'tokens/farm/t_bush_redberry.png', ground: 'before_1920x1017_1' },
    shake: { token: 'Oak Tree', art: 'tokens/forest/t_tree_oak.png', ground: 'other_oak_tree_1920x1017_1' },
    jitter: { token: 'Copper Ore Vein', art: 'tokens/ore/t_ore_vein_copper.png', ground: 'other_copper_ore_vein_1920x1017_1' },
    bob: { token: 'Fishing Spot', art: 'tokens/fish/t_fish_spot.png', ground: 'before_1920x1017_1' },
    squash: { token: 'Blacksmith', art: 'tokens/smith/t_smelter.png', ground: 'before_1920x1017_1' },
    hop: { token: 'Workshop', art: 'tokens/craft/t_workbench.png', ground: 'before_1920x1017_1' },
    pulse: { token: 'Kitchen', art: 'tokens/cook/t_cooking_pot.png', ground: 'before_1920x1017_1' },
    thump: { token: 'Wood Foundation', art: 'tokens/foundation/t_foundation_wood.png', ground: 'before_1920x1017_1' },
    rustle: { token: 'Redberry Bush (nobody plays it)', art: 'tokens/farm/t_bush_redberry.png', ground: 'before_1920x1017_1' },
    knockback: { token: 'Goblin', art: 'enemies/goblin/e_goblin.png', ground: 'before_1920x1017_1' }
};

/** Who plays each animation: its skills, and the shipped Tokens of those skills. */
function playersOf(name) {
    const skills = Object.entries(SKILL_HIT).filter(([, a]) => a === name).map(([s]) => s);
    const raw = JSON.parse(fs.readFileSync(path.join(root, 'data', 'tokens.json'), 'utf8'));
    const all = Array.isArray(raw) ? raw : Object.values(raw.tokens || raw);
    const skillOf = (t) => (t.enemy ? 'combat' : t.foundation?.skill || t.config?.skill || (t.statements || []).find(s => s.keyword === 'station')?.payload?.skill || null);
    const tokens = all.filter(t => skills.includes(skillOf(t))).map(t => t.name || t.id);
    return { skills, tokens };
}

const art = {};
async function artOf(file) {
    if (!art[file]) {
        const { data, info } = await sharp(path.join(root, 'public', 'assets', file)).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
        art[file] = { data, w: info.width, h: info.height };
    }
    return art[file];
}

const grounds = {};
async function groundOf(from) {
    if (!grounds[from]) {
        const meta = JSON.parse(fs.readFileSync(path.join(research, `${from}.json`), 'utf8'));
        const { data, info } = await sharp(path.join(research, `${from}_ground.png`))
            .extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, extendWith: 'mirror' })
            .raw().ensureAlpha().toBuffer({ resolveWithObject: true });
        grounds[from] = { data, w: info.width, h: info.height, ox: meta.groundArtAt[0] + PAD, oy: meta.groundArtAt[1] + PAD };
    }
    return grounds[from];
}

/** The art over the ground, moved `off` device px, each texel `STEP` px square, blended by its alpha. */
function render(g, a, off) {
    const buf = Buffer.from(g.data);
    for (let ty = 0; ty < a.h; ty++) for (let tx = 0; tx < a.w; tx++) {
        const q = (ty * a.w + tx) * 4;
        const al = a.data[q + 3] / 255;
        if (!al) continue;
        for (let sy = g.oy + ty * STEP + off.y; sy < g.oy + (ty + 1) * STEP + off.y; sy++) {
            for (let sx = g.ox + tx * STEP + off.x; sx < g.ox + (tx + 1) * STEP + off.x; sx++) {
                if (sx < 0 || sy < 0 || sx >= g.w || sy >= g.h) continue;
                const p = (sy * g.w + sx) * 4;
                for (let c = 0; c < 3; c++) buf[p + c] = Math.round(a.data[q + c] * al + buf[p + c] * (1 - al));
                buf[p + 3] = 255;
            }
        }
    }
    return buf;
}

/** Share of the picture's pixels (where either frame draws the art) that change colour between two frames. */
function changed(g, a, imgA, imgB, offA, offB) {
    const mask = new Uint8Array(g.w * g.h);
    for (const off of [offA, offB]) for (let ty = 0; ty < a.h; ty++) for (let tx = 0; tx < a.w; tx++) {
        if (!a.data[(ty * a.w + tx) * 4 + 3]) continue;
        for (let sy = g.oy + ty * STEP + off.y; sy < g.oy + (ty + 1) * STEP + off.y; sy++) {
            for (let sx = g.ox + tx * STEP + off.x; sx < g.ox + (tx + 1) * STEP + off.x; sx++) {
                if (sx >= 0 && sy >= 0 && sx < g.w && sy < g.h) mask[sy * g.w + sx] = 1;
            }
        }
    }
    let n = 0, d = 0;
    for (let i = 0; i < mask.length; i++) {
        if (!mask[i]) continue;
        n++;
        const p = i * 4;
        if (imgA[p] !== imgB[p] || imgA[p + 1] !== imgB[p + 1] || imgA[p + 2] !== imgB[p + 2]) d++;
    }
    return n ? d / n : 0;
}

const FRAME_60 = 1000 / 60;

/**
 * Not built, only drawn here: device px only where every step of a jump would last a 60 Hz frame,
 * the art-pixel jump as today where they would not (the way home likewise).
 */
function mixedPoses(anim) {
    const out = [];
    let at = { x: 0, y: 0 };
    let pace = 0;
    for (const p of anim.poses) {
        const to = { x: (p.x || 0) * STEP, y: (p.y || 0) * STEP };
        const n = Math.max(1, Math.abs(to.x - at.x), Math.abs(to.y - at.y));
        if (p.ms / n >= FRAME_60) {
            pace = p.ms / n;
            for (let k = 1; k <= n; k++) out.push({ ms: pace, x: at.x + Math.round(k * (to.x - at.x) / n) + 0, y: at.y + Math.round(k * (to.y - at.y) / n) + 0 });
        } else {
            pace = 0;
            out.push({ ms: p.ms, ...to });
        }
        at = to;
    }
    const back = Math.max(Math.abs(at.x), Math.abs(at.y));
    const rest = PERIOD - anim.ms;
    if (back > 1 && pace >= FRAME_60) {
        const ms = Math.min(pace, rest / back);
        for (let k = 1; k < back; k++) out.push({ ms, x: at.x - Math.round(k * at.x / back) + 0, y: at.y - Math.round(k * at.y / back) + 0 });
    }
    return out;
}

/** One loop as frames `{ms, x, y}` in device px, the rest home last. `how`: today, device or mixed. */
function loopFrames(anim, how) {
    let frames;
    if (how === 'mixed') {
        frames = mixedPoses(anim);
    } else {
        const deviceSteps = how === 'device';
        const a = { ...anim, devicePixelSteps: deviceSteps };
        const { poses, per } = hitPoses(a, { step: deviceSteps ? STEP : null, periodMs: PERIOD });
        const k = STEP / per;
        frames = poses.map(p => ({ ms: p.ms, x: p.x * k, y: p.y * k }));
    }
    const moving = frames.reduce((t, f) => t + f.ms, 0);
    if (PERIOD > moving) frames.push({ ms: PERIOD - moving, x: 0, y: 0 });
    return frames;
}

const poseAt = (frames, t) => {
    let s = 0;
    for (const [i, f] of frames.entries()) { s += f.ms; if (t < s - 1e-9) return i; }
    return frames.length - 1;
};

/** As a 60 Hz screen shows the loop: at 17 phases, how many shown changes jump more than one device px. */
function at60(frames) {
    const FRAME = 1000 / 60;
    let changes = 0, big = 0, skipped = 0;
    for (let ph = 0; ph < 17; ph++) {
        let last = null;
        const shown = new Set();
        for (let t = ph; t < PERIOD + ph; t += FRAME) {
            const i = poseAt(frames, t % PERIOD);
            shown.add(i);
            if (last !== null && i !== last) {
                changes++;
                const j = Math.max(Math.abs(frames[i].x - frames[last].x), Math.abs(frames[i].y - frames[last].y));
                if (j > 1) big++;
            }
            last = i;
        }
        skipped += frames.length - shown.size;
    }
    return { changesPerLoop: +(changes / 17).toFixed(1), bigJumpsPerLoop: +(big / 17).toFixed(2), posesNeverShownPerLoop: +(skipped / 17).toFixed(2) };
}

async function measure(name, how) {
    const s = SAMPLES[name];
    const g = await groundOf(s.ground);
    const a = await artOf(s.art);
    const frames = loopFrames(HIT_ANIMATIONS[name], how);
    const imgs = frames.map(f => render(g, a, f));
    const steps = [];
    for (let i = 0; i < frames.length; i++) {
        const j = (i + 1) % frames.length;
        const dx = frames[j].x - frames[i].x, dy = frames[j].y - frames[i].y;
        const jump = Math.max(Math.abs(dx), Math.abs(dy));
        if (!jump) continue;
        const odd = (v) => Number.isInteger(v / STEP) && Math.abs(v / STEP) % 2 === 1;
        steps.push({ jump, inverts: odd(dx) || odd(dy), changed: changed(g, a, imgs[i], imgs[j], frames[i], frames[j]) });
    }
    const movingPoses = frames.slice(0, -1);
    return {
        frames, imgs, g,
        report: {
            steps: steps.length,
            largestJumpDevicePx: Math.max(...steps.map(q => q.jump)),
            oneTexelSteps: steps.filter(q => q.inverts).length,
            meanChanged: +(steps.reduce((t, q) => t + q.changed, 0) / steps.length).toFixed(3),
            changedPerLoop: +steps.reduce((t, q) => t + q.changed, 0).toFixed(2),
            shortestPoseMs: +Math.min(...movingPoses.map(f => f.ms)).toFixed(1),
            reachDevicePx: [Math.min(0, ...frames.map(f => f.x)), Math.max(0, ...frames.map(f => f.x)), Math.min(0, ...frames.map(f => f.y)), Math.max(0, ...frames.map(f => f.y))],
            at60Hz: at60(frames),
            frames: frames.map(f => [`${f.x}/${f.y}`, +f.ms.toFixed(2)])
        }
    };
}

const TICK = 20;
const sameFrames = (p, q) => p.length === q.length && p.every((f, i) => f.x === q[i].x && f.y === q[i].y && Math.abs(f.ms - q[i].ms) < 1e-6);

/** One loop on a 20 ms tick, the versions side by side, labelled. */
async function drawGif(file, z, versions) {
    const g = versions[0].m.g;
    const gap = 6 * z, head = 22;
    const W = versions.length * (g.w * z + gap) + gap, H = g.h * z + head + gap;
    const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${head}">${versions.map((v, i) => `<text x="${gap + i * (g.w * z + gap) + 2}" y="16" font-family="Consolas, monospace" font-size="${z === 1 ? 11 : 16}" fill="#fff">${v.label}</text>`).join('')}</svg>`);
    const pngs = [];
    for (let t = 0; t < PERIOD; t += TICK) {
        const comps = [{ input: label, left: 0, top: 0 }];
        for (const [i, v] of versions.entries()) {
            const img = await sharp(v.m.imgs[poseAt(v.m.frames, t)], { raw: { width: g.w, height: g.h, channels: 4 } }).resize({ width: g.w * z, height: g.h * z, kernel: 'nearest' }).png().toBuffer();
            comps.push({ input: img, left: gap + i * (g.w * z + gap), top: head });
        }
        pngs.push(await sharp({ create: { width: W, height: H, channels: 4, background: { r: 24, g: 24, b: 28, alpha: 1 } } }).composite(comps).png().toBuffer());
    }
    await sharp(pngs, { join: { animated: true } }).gif({ delay: pngs.map(() => TICK), loop: 0, effort: 10, dither: 0 }).toFile(file);
}

const out = {};
const row = (name, label, r) => console.log(`${name.padEnd(10)} ${label.padEnd(10)} ${String(r.steps).padStart(6)}  ${String(r.largestJumpDevicePx).padStart(5)} px  ${String(r.oneTexelSteps).padStart(9)}  ${(r.meanChanged * 100).toFixed(1).padStart(10)} %  ${String(r.changedPerLoop).padStart(8)}  ${String(r.shortestPoseMs).padStart(6)} ms  ${String(r.at60Hz.bigJumpsPerLoop).padStart(16)}  ${String(r.at60Hz.posesNeverShownPerLoop).padStart(11)}`);
console.log('animation  version     steps  largest  one-texel  mean changed  per loop  shortest  60 Hz: big jumps  never shown');
for (const name of Object.keys(SAMPLES)) {
    const today = await measure(name, 'today');
    const dev = await measure(name, 'device');
    const mixed = await measure(name, 'mixed');
    // The middle way is worth a look only where it is neither of the other two.
    const mixedIs = sameFrames(mixed.frames, today.frames) ? 'today' : sameFrames(mixed.frames, dev.frames) ? 'device px' : null;
    const who = playersOf(name);
    out[name] = {
        token: SAMPLES[name].token, ground: SAMPLES[name].ground, skills: who.skills, tokens: who.tokens,
        today: today.report, devicePx: dev.report, mixed: mixedIs ? { same: mixedIs } : mixed.report
    };
    row(name, 'today', today.report);
    row(name, 'device px', dev.report);
    if (mixedIs) console.log(`${name.padEnd(10)} mixed      = ${mixedIs}`);
    else row(name, 'mixed', mixed.report);
    for (const z of [1, 3]) await drawGif(path.join(here, `${name}_${z}x.gif`), z, [{ label: `${name}: today`, m: today }, { label: 'device px', m: dev }]);
    if (!mixedIs) await drawGif(path.join(here, `${name}_mixed_3x.gif`), 3, [{ label: `${name}: today`, m: today }, { label: 'device px', m: dev }, { label: 'mixed', m: mixed }]);
}
fs.writeFileSync(path.join(here, 'others.json'), JSON.stringify({ step: STEP, periodMs: PERIOD, tickMs: TICK, animations: out }, null, 2));
console.log(`wrote the GIFs and others.json to ${here}`);
