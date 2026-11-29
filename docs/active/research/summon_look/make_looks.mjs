// node make_looks.mjs
// Makes each look's picture of each enemy a summon copies, from the real sprites in public/assets
// (read only), exactly as a build step would precompute them: the art recoloured on its own pixel
// grid, and a hard ring of whole art pixels round it. Every picture is padded by PAD art pixels on
// every side, so a ring fits and every picture lines up with the untinted one. Writes looks/.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const out = path.join(here, 'looks');
mkdirSync(out, { recursive: true });

export const PAD = 2;

/** The enemies the five summons copy (content_summoning.md), three of them on the page. */
export const ENEMIES = {
    slime: { name: 'Small Slime', file: 'public/assets/enemies/slime/e_slime_green_smol.png', note: 'the first summon (Summoning 1)' },
    water: { name: 'Water Elemental', file: 'public/assets/enemies/elemental/e_elemental_water.png', note: 'pale and already blue' },
    fire: { name: 'Fire Elemental', file: 'public/assets/enemies/elemental/e_elemental_fire.png', note: 'the most colourful' },
    thorn: { name: 'Thorn Elemental', file: 'public/assets/enemies/elemental/e_elemental_thorn.png', note: 'the darkest' }
};

const hex = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));

/**
 * The looks. `tint`: `hue` gives every art pixel that hue at its own lightness (its saturation kept,
 * never below `minSat`), mixed in at `strength`; `wash` mixes every art pixel toward one pale
 * colour at `strength`. The art's near-black outline pixels stay as they are. `ring`: a 1-art-pixel
 * ring touching the art edge to edge (the game's own outline rule). `halo`: a second ring outside
 * it, every other pixel only (a checkerboard), so it reads fainter without any soft pixel.
 */
export const LOOKS = {
    A: { title: 'Spectral blue: the art turned blue at 60 %, a pale blue ring', tint: { hue: 200, minSat: 0.45, strength: 0.6 }, ring: '#7dd3fc' },
    B: { title: 'Violet: the art fully recoloured violet, a violet ring', tint: { hue: 275, minSat: 0.45, strength: 0.9 }, ring: '#c084fc' },
    C: { title: 'Faint: a light pale-cyan wash (25 %), a stepped cyan halo', tint: { wash: '#e8fcff', strength: 0.25 }, ring: '#a5f3fc', halo: '#a5f3fc' },
    D: { title: 'Its own colours: only a stepped teal halo', tint: null, ring: '#5eead4', halo: '#5eead4' }
};

function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    return [0, l > 0.5 ? d / (2 - max - min) : d / (max + min), l];
}

function hslToRgb(h, s, l) {
    const k = (n) => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = (n) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return [f(0), f(8), f(4)].map(v => Math.round(v * 255));
}

const CARDINAL = [[0, -1], [-1, 0], [1, 0], [0, 1]];

function grow(mask, w, h) {
    const ring = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            if (mask[y * w + x]) continue;
            for (const [dx, dy] of CARDINAL) {
                const nx = x + dx;
                const ny = y + dy;
                if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx]) { ring[y * w + x] = 1; break; }
            }
        }
    }
    return ring;
}

async function padded(file) {
    const img = sharp(path.join(root, file)).ensureAlpha();
    const { data, info } = await img.extend({ top: PAD, bottom: PAD, left: PAD, right: PAD, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        .raw().toBuffer({ resolveWithObject: true });
    return { rgba: Buffer.from(data), w: info.width, h: info.height };
}

function applyLook({ rgba, w, h }, look) {
    const px = Buffer.from(rgba);
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = px[i * 4 + 3] > 0 ? 1 : 0;
    if (look.tint) {
        const { hue, minSat = 0, wash, strength } = look.tint;
        const washRgb = wash ? hex(wash) : null;
        for (let i = 0; i < w * h; i++) {
            if (!mask[i]) continue;
            const src = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]];
            const [, sat, l] = rgbToHsl(...src);
            if (l < 0.1) continue;
            const target = washRgb || hslToRgb(hue, Math.max(sat, minSat), l);
            for (let c = 0; c < 3; c++) px[i * 4 + c] = Math.round(src[c] * (1 - strength) + target[c] * strength);
        }
    }
    const paint = (ring, colour, every = false) => {
        const [r, g, b] = hex(colour);
        for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
                const i = y * w + x;
                if (!ring[i] || (every && (x + y) % 2)) continue;
                px[i * 4] = r; px[i * 4 + 1] = g; px[i * 4 + 2] = b; px[i * 4 + 3] = 255;
            }
        }
    };
    if (look.ring) {
        const ring = grow(mask, w, h);
        paint(ring, look.ring);
        if (look.halo) {
            const both = mask.map((m, i) => m | ring[i]);
            paint(grow(both, w, h), look.halo, true);
        }
    }
    return px;
}

const save = (px, w, h, name) => sharp(px, { raw: { width: w, height: h, channels: 4 } }).png().toFile(path.join(out, `${name}.png`));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    const sizes = {};
    for (const [key, enemy] of Object.entries(ENEMIES)) {
        const art = await padded(enemy.file);
        sizes[key] = { w: art.w, h: art.h };
        await save(art.rgba, art.w, art.h, `base_${key}`);
        for (const [letter, look] of Object.entries(LOOKS)) await save(applyLook(art, look), art.w, art.h, `look_${letter}_${key}`);
    }
    writeFileSync(path.join(out, 'sizes.json'), JSON.stringify(sizes, null, 1));
    console.log('looks written', sizes);
}
