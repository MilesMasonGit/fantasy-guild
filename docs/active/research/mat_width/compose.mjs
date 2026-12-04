// Brief 1070 W0: lays the shots from capture.mjs into one pick page, each at 100 % with no scaling.
//   node docs/active/research/mat_width/compose.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
const M = JSON.parse(fs.readFileSync(path.join(here, 'measures.json'), 'utf8'));
const W = 1920;

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** One option's plain line at a window, from the measures. */
function line(key, win) {
    const m = M[key][win];
    const steps = parseFloat(key);
    const fit = m.scale;
    const art = Object.entries(m.tokenSizes).find(([k]) => k.startsWith('64->'))?.[0].split('->')[1];
    const artPx = Math.round(Number(art));
    const spacing = 128 * fit;
    const overlap = artPx - spacing;
    const wood = Math.round(m.column.clientW - m.mat.w);
    const woodV = Math.round(m.column.clientH - m.mat.h);
    return [`${steps} steps, ${steps * 160} x 1040 u: the mat ${Math.round(m.mat.w)} x ${Math.round(m.mat.h)} px at fit ${fit.toFixed(2)}. `
        + `A Token ${artPx} px on ${spacing.toFixed(0)} px spacing: neighbours edge to edge overlap ${overlap > 0 ? `${overlap.toFixed(0)} px` : 'not at all'}.`,
        `Hovered orb slides ${Math.round(m.hover.slide)} px. Wood beside the mat ${Math.round(wood / 2)} px a side`
        + (woodV > 12 ? `, ${Math.round(woodV / 2)} px above and below.` : '.')];
}

function band(text, sub, h = 110, big = false) {
    const svg = `<svg width="${W}" height="${h}" xmlns="http://www.w3.org/2000/svg">
<rect width="100%" height="100%" fill="#1d1a17"/>
<text x="24" y="${big ? 62 : 46}" font-family="Segoe UI, Arial" font-size="${big ? 44 : 34}" font-weight="700" fill="#ffd77a">${esc(text)}</text>
${(Array.isArray(sub) ? sub : sub ? [sub] : []).map((t, i) => `<text x="24" y="${(big ? 100 : 84) + i * 32}" font-family="Segoe UI, Arial" font-size="24" fill="#f2ece2">${esc(t)}</text>`).join('')}
</svg>`;
    return { input: Buffer.from(svg), h };
}

const OPTIONS = [
    { key: '12', label: 'Today: 12 steps' },
    { key: '13', label: 'A: 13 steps (fills the column at your maximised window)' },
    { key: '14', label: 'B: 14 steps' },
    { key: '15_keepart', label: 'C: 15 steps (art kept at today\'s size)' }
];

const parts = [];
parts.push(band('Brief 1070 W0: how wide should the mat be?', ['The real game, a new guild on the Starter Camp, the Atlas orb hovered. Each shot at 100 %, no scaling.', 'The mat keeps its height (6.5 steps); only the width changes. Art at today\'s size (a Token 128 px).'], 150, true));
for (const win of ['1920x1017', '1920x1080']) {
    parts.push(band(win === '1920x1017' ? 'Strip 1: 1920 x 1017, your window maximised' : 'Strip 2: 1920 x 1080, full screen', null, 70));
    for (const o of OPTIONS) {
        parts.push(band(o.label, line(o.key, win), 136));
        parts.push({ file: path.join(shots, `steps_${o.key.replace('_keepart', '')}_${win}${o.key.endsWith('_keepart') ? '_keepart' : ''}.png`) });
    }
}
parts.push(band('Note on C', ['At 15 steps today\'s art rule (round 2 x fit) would draw every Token at 64 px (fit 0.74); this shot holds 128 px as ruled, which needs that rule changed.', '13 and 14 keep 128 px without it. The pond and bushes move between shots: the Starter Camp rolls them for each new guild.'], 136));

let y = 0;
const layers = [];
for (const p of parts) {
    if (p.file) {
        const meta = await sharp(p.file).metadata();
        if (meta.width !== W) throw new Error(`${p.file} is ${meta.width} wide, not ${W}`);
        layers.push({ input: p.file, top: y, left: 0 });
        y += meta.height;
    } else {
        layers.push({ input: p.input, top: y, left: 0 });
        y += p.h;
    }
}
await sharp({ create: { width: W, height: y, channels: 3, background: '#1d1a17' } })
    .composite(layers).png({ compressionLevel: 9 }).toFile(path.join(here, 'mat_width_options.png'));
console.log('page', W, 'x', y);
