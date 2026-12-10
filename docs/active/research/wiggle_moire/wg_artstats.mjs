// How fine a Token's art is along the wiggle's direction (brief 1210 Q5, T-942), read from the
// pictures alone:
//   node docs/active/research/wiggle_moire/wg_artstats.mjs [sprite ids or token type ids…]
// Per picture, over its opaque texels, moved sideways as the hit loops move it:
//   step1   share of texels whose colour differs from the texel one to the left: what changes in place
//           when the art moves one art pixel (the wiggle's every step)
//   step2   the same, two texels
//   period2 share of texels equal to the texel two to the left but not to the one beside: texture
//           that repeats every second texel (dither, one-pixel stripes), which a one-texel move
//           turns inside out rather than visibly moves
//   lone    share of texels unlike both side neighbours (single-texel detail)
// With no ids, every Token that wiggles (its skill names a hit animation that moves sideways) and the
// worked Tokens of a new guild.

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..', '..');
const require = createRequire(path.join(root, 'package.json'));
const sharp = require('sharp');

const tokens = JSON.parse(fs.readFileSync(path.join(root, 'data', 'tokens.json'), 'utf8'));
const list = Array.isArray(tokens) ? tokens : (tokens.tokens || Object.values(tokens));

function spriteFile(sprite) {
    const hits = [];
    const walk = (dir) => {
        for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
            const p = path.join(dir, e.name);
            if (e.isDirectory()) walk(p);
            else if (e.name === `${sprite}.png`) hits.push(p);
        }
    };
    walk(path.join(root, 'public', 'assets', 'tokens'));
    return hits[0] || null;
}

async function stats(file) {
    const { data, info } = await sharp(file).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
    const W = info.width, H = info.height;
    const at = (x, y) => {
        if (x < 0 || y < 0 || x >= W || y >= H) return null;
        const q = (y * W + x) * 4;
        return data[q + 3] < 255 ? null : (data[q] << 16) | (data[q + 1] << 8) | data[q + 2];
    };
    let n = 0, d1 = 0, d2 = 0, p2 = 0, lone = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const c = at(x, y);
        if (c === null) continue;
        n++;
        const l1 = at(x - 1, y), l2 = at(x - 2, y), r1 = at(x + 1, y);
        if (l1 !== c) d1++;
        if (l2 !== c) d2++;
        if (l2 === c && l1 !== c) p2++;
        if (l1 !== c && r1 !== c) lone++;
    }
    return { texels: n, step1: d1 / n, step2: d2 / n, period2: p2 / n, lone: lone / n, size: `${W}x${H}` };
}

const want = process.argv.slice(2);
const SIDEWAYS = { forestry: 'shake', mining: 'jitter', farming: 'sway' };
const picks = want.length
    ? want.map(id => list.find(t => t.id === id) || { id, sprite: id })
    : list.filter(t => SIDEWAYS[String(t.config?.skill || '').toLowerCase()] && !t.enemy);
const seen = new Set();
const rows = [];
for (const t of picks) {
    if (!t.sprite || seen.has(t.sprite)) continue;
    seen.add(t.sprite);
    const file = spriteFile(t.sprite);
    if (!file) continue;
    const s = await stats(file);
    rows.push({ id: t.id, sprite: t.sprite, skill: t.config?.skill || '', ...s });
}
rows.sort((a, b) => b.period2 - a.period2);
console.log('sprite                          skill      size    step1    step2   period2    lone');
for (const r of rows) console.log(`${r.sprite.padEnd(31)} ${String(r.skill).padEnd(10)} ${r.size.padEnd(6)} ${(r.step1 * 100).toFixed(1).padStart(6)} % ${(r.step2 * 100).toFixed(1).padStart(6)} % ${(r.period2 * 100).toFixed(1).padStart(7)} % ${(r.lone * 100).toFixed(1).padStart(6)} %`);
fs.writeFileSync(path.join(here, 'artstats.json'), JSON.stringify(rows, null, 2));
