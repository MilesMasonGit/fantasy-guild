// node build_page.mjs
// Writes index.html from looks.json and the pictures in looks/ (make_looks.mjs), every picture
// inlined as a data URL, so the page is one file that opens anywhere by double-click.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const { biomes, looks } = JSON.parse(readFileSync(path.join(here, 'looks.json'), 'utf8'));
const img = (name, alt) => `<img src="data:image/png;base64,${readFileSync(path.join(here, 'looks', `${name}.png`)).toString('base64')}" alt="${alt}">`;
const LAND = { highland: 'Highland', woodland: 'Woodland', plains: 'Plains', wetland: 'Wetland', riverside: 'Riverside' };
/** The looks picked (owner via the director, 2026-11-29: the director's recommendations) and the symbol name each got in the painter. */
const PICKED = { flower_meadow: ['A', 'flowers'], cherry_grove: ['B', 'blossom'], yellowstone: ['C', 'pool'], volcano: ['A', 'lava'] };
const swatches = (l) => `${l.tones.map(c => `<span class="sw" style="background:${c}" title="${c}"></span>`).join('')}<span class="sw side" style="background:${l.side}" title="tile side ${l.side}"></span>`;

const sections = biomes.map((b) => {
    const neighbours = b.ring.filter(l => l !== b.id);
    const own = looks.filter(l => l.biome === b.id);
    return `
  <section class="biome" id="${b.id}">
    <h2>${b.name}</h2>
    <p class="muted">Its wedge sits between ${LAND[neighbours[0]]} and ${LAND[neighbours[1]]}; the other wedges are ${neighbours.slice(2).map(l => LAND[l]).join(', ')}.</p>
    <div class="grid">
      <figure class="look today" data-look="${b.id}_today">
        <figcaption><span class="letter">Today</span> no look of its own: the painter draws it as the Plains.</figcaption>
        ${img(`${b.id}_today`, `${b.name} today`)}
      </figure>
      ${own.map(l => `
      <figure class="look${PICKED[b.id]?.[0] === l.letter ? ' picked' : ''}" data-look="${b.id}_${l.letter}">
        <figcaption><span class="letter">${l.letter}</span>${PICKED[b.id]?.[0] === l.letter ? `<span class="badge">Picked</span>` : ''} ${l.line} <span class="swatches">${swatches(l)}</span></figcaption>
        ${img(`${b.id}_${l.letter}`, `${b.name} look ${l.letter}`)}
        <div class="tiles">${img(`${b.id}_${l.letter}_close`, `${b.name} look ${l.letter}: close-up`)}
          <div class="cap">Close-up at 3x just past the tiles in ${b.name}'s wedge, where the painted world and its symbols show before the fog.</div></div>
        <div class="tiles">${img(`${b.id}_${l.letter}_tiles`, `${b.name} look ${l.letter}: the tiles`)}
          <div class="cap">The tiles at 2x: Highland, Woodland, Plains, Wetland, Riverside, then ${b.name} ${l.letter}.</div></div>
      </figure>`).join('')}
    </div>
  </section>`;
}).join('\n');

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>World Map Biomes Pick</title>
<style>
:root { --bg: #121417; --panel: #1a1d24; --ink: #ece7dc; --muted: #a09c93; --gold: #fbbf24; --line: rgba(255,255,255,.13); }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--ink); font: 15px/1.45 system-ui, "Segoe UI", sans-serif; }
main { max-width: 2360px; margin: 0 auto; padding: 16px; }
h1 { font-size: 22px; margin: 0 0 4px; }
h2 { font-size: 19px; margin: 26px 0 2px; color: var(--gold); }
p, li { max-width: 1100px; }
p { margin: 4px 0 10px; }
ul { margin: 4px 0 10px; padding-left: 20px; }
.muted { color: var(--muted); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 560px), 1fr)); gap: 14px; }
.look { margin: 0; background: var(--panel); border: 1px solid var(--line); padding: 10px; }
.look.today { opacity: .9; }
.look.picked { border: 2px solid var(--gold); }
.badge { display: inline-block; background: var(--gold); color: #121417; font-weight: 700; font-size: 12px; padding: 1px 7px; margin-right: 8px; vertical-align: 3px; }
.note { border-left: 3px solid var(--gold); padding: 6px 12px; background: var(--panel); }
.look figcaption { margin-bottom: 8px; min-height: 2.9em; }
.look .letter { font-weight: 700; font-size: 24px; color: var(--gold); margin-right: 8px; }
.look img { display: block; width: 100%; height: auto; image-rendering: pixelated; image-rendering: crisp-edges; border: 1px solid #000; }
.tiles { margin-top: 8px; }
.tiles .cap { font-size: 12px; color: var(--muted); margin-top: 3px; }
.swatches { white-space: nowrap; margin-left: 6px; }
.sw { display: inline-block; width: 14px; height: 14px; border: 1px solid #000; vertical-align: -2px; }
.sw.side { margin-left: 6px; }
</style>
</head>
<body>
<main>
  <h1>The world map's four new biomes: pick a look for each</h1>
  <p class="note"><b>Picked</b> (owner via the director, 2026-11-29, the director's recommendations, chosen so each reads apart
  from its neighbours): Flower meadow A, Cherry grove B, Yellowstone C, Volcano A, marked in gold below. The other eight
  looks are kept here as a palette for new biome types; nothing is deleted from this page.</p>
  <p>The world map's painter knows five lands. Any other kit, which is what the four new biomes (Flower meadow,
  Cherry grove, Yellowstone and Volcano) will be once they are in the world, is painted as the Plains today.
  On the branch, each biome can now carry its own look: three ground tones, the earth on its tiles' sides, and a small
  pixel symbol with how thickly it lies. Today's five lands draw exactly as before.</p>
  <ul>
    <li><b>How to read a picture.</b> Each one is the game's own painter drawing a made-up world (the real game's
    worlds do not hold the new biomes yet): six wedges round the Hall, the new biome in one, sitting between the two
    lands it would most often border, and today's five lands in the others. The board tiles of the three rings shown
    stand on it at the game's 2x, the rope along the ring lines, the fog beyond.</li>
    <li><b>What is not in the picture:</b> the Tokens on the tiles and their plates, and the black and white of cells
    further out, so you see the land itself. A tile row under each look shows the six tiles side by side at 3x.</li>
    <li><b>What to judge:</b> does it read as its biome at a glance, and is it clearly not its neighbours?</li>
    <li>Symbols are drawn in whole art pixels as today's are (trees, peaks, field rows, reeds, ripples); no new art files.
    You can mix: a look's colours with another look's symbol, or tell me a colour to shift.</li>
  </ul>
${sections}
  <h2>How the pick gets built</h2>
  <p class="muted">The picked symbols joined the painter's list of symbols as ${Object.values(PICKED).map(([, s]) => `<code>${s}</code>`).join(', ')}
  (<code>src/config/biomeLook.js</code>, with the CMS card's labels Flowers, Blossom trees, Hot pools, Lava cracks), and the four
  biomes' rows in the CMS world tables get their look (a change pack: three tones, the tile side, the symbol's name and
  how thickly it lies, per biome). The CMS World page's Biome map look card can then tweak any of them, and every
  kit standing on that biome draws in its look.</p>
</main>
</body>
</html>
`;
writeFileSync(path.join(here, 'index.html'), html);
console.log(`index.html: ${biomes.length} biomes, ${looks.length} looks`);
