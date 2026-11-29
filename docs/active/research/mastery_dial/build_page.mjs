// Puts the two card pictures (card_oak.png, card_wolf.png, from capture_game.mjs) and the font in
// `fonts/` (a copy of the game's) into index.html as data URLs, between the ASSETS-BEGIN and
// ASSETS-END lines, so the page is one file that opens anywhere by double-click. Run again after a
// new capture:
//   node build_page.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'index.html');
const dataUrl = (file, mime) => `data:${mime};base64,` + readFileSync(file).toString('base64');
const assets = {};
for (const name of ['card_oak', 'card_wolf']) assets[name] = dataUrl(path.join(here, `${name}.png`), 'image/png');
const fonts = {};
for (const f of readdirSync(path.join(here, 'fonts')).filter(f => f.endsWith('.woff2')).sort()) {
    fonts[f.slice(0, -'.woff2'.length)] = dataUrl(path.join(here, 'fonts', f), 'font/woff2');
}
const json = (o) => JSON.stringify(o, null, 0).replace(/","/g, '",\n"');
const html = readFileSync(page, 'utf8');
const next = html.replace(/\/\/ ASSETS-BEGIN\r?\n[\s\S]*?\/\/ ASSETS-END/,
    `// ASSETS-BEGIN\nconst ASSETS = ${json(assets)};\nconst FONTS = ${json(fonts)};\n// ASSETS-END`);
if (next === html) console.log('index.html unchanged');
else { writeFileSync(page, next); console.log(`index.html: ${Object.keys(assets).length} pictures, ${Object.keys(fonts).length} fonts inlined`); }
