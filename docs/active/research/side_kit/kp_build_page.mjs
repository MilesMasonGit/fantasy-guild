// node kp_build_page.mjs
// Crops sources/ by boxes.json (kp_capture_kit.mjs) into cells/: each panel at real size, and its
// title, tabs, search box and scroll control at 2x, nearest-neighbour (a piece wider than 250 px
// keeps its left 250 px). Writes index.html and renders it to side_kit_options.png in headless Chrome.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const cells = path.join(here, 'cells');
mkdirSync(cells, { recursive: true });
const boxes = JSON.parse(readFileSync(path.join(here, 'boxes.json'), 'utf8'));
const ZOOM = 2;
const PIECE_MAX = 250;
const PIECES = ['title', 'tabs', 'search', 'scroll'];

async function crop(srcName, r, out, { zoom = 1, maxW = Infinity } = {}) {
    const src = path.join(here, 'sources', srcName);
    const meta = await sharp(src).metadata();
    const left = Math.max(0, Math.floor(r.x));
    const top = Math.max(0, Math.floor(r.y));
    const width = Math.min(meta.width - left, Math.ceil(r.w + (r.x - left)), maxW);
    const height = Math.min(meta.height - top, Math.ceil(r.h + (r.y - top)));
    const buf = await sharp(src).extract({ left, top, width, height }).png().toBuffer();
    await sharp(buf).resize(width * zoom, height * zoom, { kernel: 'nearest' }).png().toFile(path.join(cells, out));
    return out;
}

const made = {};
for (const [key, b] of Object.entries(boxes)) {
    made[key] = {};
    if (b.panel) made[key].panel = await crop(`${key}.png`, b.panel, `${key}_panel.png`);
    for (const p of PIECES) {
        if (!b[p]) continue;
        // The browser scrollbar's strip: its top 100 px is enough to show the bar.
        const r = p === 'scroll' && b.scrollKind === 'scrollbar' ? { ...b[p], h: Math.min(b[p].h, 100) } : b[p];
        made[key][p] = await crop(p === 'scroll' ? b.scrollFrom : `${key}.png`, r, `${key}_${p}.png`, { zoom: ZOOM, maxW: PIECE_MAX });
    }
}

const SCREEN = { bank: 'Bank', shop: 'Shop', atlas: 'Atlas', encyclopedia: 'Encyclopedia', hall: 'Guild Hall (a star picked)', guidebook: 'Guidebook' };

// What each screen does today, piece by piece, in plain words.
const TODAY = {
    bank: { title: 'small white title on a strip with a line under it', tabs: 'square slots with the first item\'s picture; the open one has a gold edge', search: 'small box in the toolbar row', scroll: 'the browser\'s own scrollbar (thin bar on the right)' },
    shop: { title: 'same as the Bank', tabs: 'none', search: 'none', scroll: 'the game\'s arrows, left and right (only when the row is longer than the screen)' },
    atlas: { title: 'the place\'s name in white with its flag and kind under it', tabs: 'none', search: 'none', scroll: 'the game\'s arrows (only when the list is long; not here)' },
    encyclopedia: { title: 'white title, no strip', tabs: 'word chips; the one on has a gold edge and gold words', search: 'wide box on its own row', scroll: 'the game\'s arrows, thin bars' },
    hall: { title: 'big white name, centred, under the star\'s picture', tabs: 'none', search: 'none', scroll: 'the game\'s arrows, thin bars' },
    guidebook: { title: 'gold capitals, spaced out, beside Limes, on a darker strip', tabs: 'a list down the left; the open one filled gold', search: 'none', scroll: 'the browser\'s own scrollbar (in the topic list)' }
};

const KITS = {
    A: {
        name: 'A: the Bank\'s look on every screen',
        pieces: [
            ['Title', 'the Bank\'s: small white title on a strip with a line under it, X at the right'],
            ['Tabs', 'the Bank\'s square slots (40 px tall), the open one with a gold edge; word tabs (Encyclopedia) sit in the same slot boxes'],
            ['Search', 'the Bank\'s small box, in the row with the tabs'],
            ['Scrolling', 'the game\'s arrows, in their thicker bars']
        ]
    },
    B: {
        name: 'B: the Encyclopedia\'s look on every screen',
        pieces: [
            ['Title', 'the Encyclopedia\'s: white title, no strip or line under it'],
            ['Tabs', 'the Encyclopedia\'s chips: dark boxes, the open one with a gold edge and gold words; the Bank\'s tabs become chips with the item picture'],
            ['Search', 'the Encyclopedia\'s wide box, on its own row under the title'],
            ['Scrolling', 'the game\'s arrows, in their thin bars']
        ]
    },
    C: {
        name: 'C: a blend (recommended)',
        pieces: [
            ['Title', 'the Guidebook\'s gold spaced capitals, on the Bank\'s strip with the line under it'],
            ['Tabs', 'the Encyclopedia\'s chip shape, the open one filled gold like the Guidebook\'s open topic'],
            ['Search', 'the Bank\'s small box, moved up into the title strip beside the X, so it sits in the same corner on every screen'],
            ['Scrolling', 'the game\'s arrows, in their thin bars']
        ]
    }
};

const img = (f) => f ? `<img src="cells/${f}">` : '<span class="none">none on this screen</span>';

const pieceTable = (kit, screens, notes) => `
<table class="pieces">
  <tr><th></th>${PIECES.map(p => `<th>${{ title: 'Title', tabs: 'Tabs', search: 'Search', scroll: 'Scrolling' }[p]}</th>`).join('')}</tr>
  ${screens.map(s => {
        const m = made[`${kit}_${s}`] || {};
        const b = boxes[`${kit}_${s}`] || {};
        return `<tr><td class="rowname">${SCREEN[s]}</td>${PIECES.map(p => {
            let cap = notes?.[s]?.[p] || '';
            if (cap === 'none') cap = '';
            if (p === 'scroll' && b.scrollFrom?.includes('1024')) cap = (cap ? cap + '. ' : '') + 'Shown from a 1024-wide window: at 1366 the six cards fit, so no arrows';
            return `<td>${img(m[p])}${cap ? `<div class="cap">${cap}</div>` : ''}</td>`;
        }).join('')}</tr>`;
    }).join('')}
</table>`;

const kitBlock = (kit) => {
    const k = KITS[kit];
    const m = (s) => made[`${kit}_${s}`] || {};
    return `
<section class="kit" data-look="${kit}">
  <h2><span class="letter">${kit}</span> ${k.name.replace(/^[ABC]: /, '')}</h2>
  <ul>${k.pieces.map(([a, b]) => `<li><b>${a}:</b> ${b}</li>`).join('')}</ul>
  <div class="screens">
    <figure><figcaption>Bank, real size</figcaption><img src="cells/${m('bank').panel}"></figure>
    <figure><figcaption>Encyclopedia (left page), real size</figcaption><img src="cells/${m('encyclopedia').panel}"></figure>
  </div>
  <div class="screens">
    <figure><figcaption>Shop, real size</figcaption><img src="cells/${m('shop').panel}"></figure>
  </div>
  <h3>The four pieces, 2x</h3>
  ${pieceTable(kit, ['bank', 'shop', 'encyclopedia'])}
</section>`;
};

const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"><title>Side screens: one kit</title>
<style>
  body { margin: 0; padding: 28px 32px; background: #15120d; color: #eee6d2; font: 18px/1.45 'Segoe UI', Arial, sans-serif; width: 2240px; }
  h1 { font-size: 34px; margin: 0 0 6px; }
  .lead { font-size: 20px; color: #cfc4a8; margin: 0 0 22px; max-width: 1900px; }
  section { border: 3px solid #5a4a2a; padding: 18px 22px 22px; margin: 0 0 30px; background: #1d1912; }
  h2 { font-size: 28px; margin: 0 0 8px; display: flex; align-items: center; gap: 14px; }
  h3 { font-size: 20px; margin: 18px 0 8px; color: #e8c766; }
  .letter { display: inline-block; background: #e8c766; color: #1a1206; width: 46px; height: 46px; text-align: center; line-height: 46px; font-size: 32px; font-weight: 800; }
  ul { margin: 0 0 14px; padding-left: 22px; } li { margin: 2px 0; }
  .screens { display: flex; gap: 22px; align-items: flex-start; margin: 8px 0; }
  figure { margin: 0; } figcaption { font-size: 16px; color: #cfc4a8; margin-bottom: 4px; }
  img { display: block; image-rendering: pixelated; }
  table.pieces { border-collapse: collapse; }
  .pieces th { text-align: left; font-size: 18px; color: #e8c766; padding: 4px 12px; }
  .pieces td { vertical-align: top; padding: 8px 12px; border-top: 1px solid #3a3020; }
  .pieces td.rowname { font-weight: 700; width: 190px; }
  .pieces td:not(.rowname) { width: 500px; }
  .cap { font-size: 15px; color: #cfc4a8; margin-top: 5px; max-width: 500px; }
  .none { color: #8a7f68; font-style: italic; }
  .today h2 { color: #f0a080; }
</style></head>
<body>
<h1>Side screens: one kit. Pick A, B or C</h1>
<p class="lead">The ruling: every side screen gets one title style, one tab style, one search box, and the game's own scroll arrows (the Bank's browser scrollbar goes).
Each kit below is made only of looks the game already has, shown in the real game on the Bank, the Shop and the Encyclopedia at 1366 x 768 (a small laptop screen, where the lists overflow so the scrolling shows).
Once you pick, the same kit goes on the Atlas, the Guild Hall and the Guidebook too. The item tiles, the cards and the page backgrounds do not change.</p>

<section class="today" data-look="today">
  <h2>Today: six screens, each its own way (2x)</h2>
  ${pieceTable('today', ['bank', 'shop', 'atlas', 'encyclopedia', 'hall', 'guidebook'], TODAY)}
</section>
${['A', 'B', 'C'].map(kitBlock).join('')}
<section data-look="why">
  <h2>Recommendation: C</h2>
  <ul>
    <li>The gold spaced title is the most "game" of the three and reads at once as "this is a screen's name"; white titles look like any other line.</li>
    <li>A gold-filled open tab is the clearest "you are here" of the three (A and B only change the edge).</li>
    <li>The search sits in the same top-right corner on every screen, beside the X, instead of moving between rows.</li>
    <li>B is closest to the Encyclopedia as it is and costs least to build; A changes the least on the Bank. Either is a fine second choice.</li>
  </ul>
</section>
</body></html>`;

writeFileSync(path.join(here, 'index.html'), html);

const chrome = await launchChrome({ width: 2304, height: 1400 });
try {
    const page = await chrome.newPage();
    await page.setViewport(2304, 1400);
    await page.navigate(pathToFileURL(path.join(here, 'index.html')).href);
    await sleep(1500);
    const full = await page.evaluate(`({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })`);
    const d = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: full.width, height: full.height, scale: 1 } });
    writeFileSync(path.join(here, 'side_kit_options.png'), Buffer.from(d.data, 'base64'));
    console.log('page', full);
} finally {
    await chrome.close();
}
