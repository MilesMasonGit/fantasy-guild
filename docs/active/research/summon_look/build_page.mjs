// Puts every picture in shots/ (capture_game.mjs) and looks/ (make_looks.mjs) into index.html as data
// URLs, between the ASSETS-BEGIN and ASSETS-END lines, so the page is one file that opens anywhere by
// double-click. Run again after a new capture:
//   node build_page.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(here, 'index.html');
const assets = {};
for (const dir of ['shots', 'looks']) {
    for (const f of readdirSync(path.join(here, dir)).filter(f => f.endsWith('.png')).sort()) {
        assets[f.slice(0, -4)] = 'data:image/png;base64,' + readFileSync(path.join(here, dir, f)).toString('base64');
    }
}
const json = JSON.stringify(assets, null, 0).replace(/","/g, '",\n"');
const html = readFileSync(page, 'utf8');
const next = html.replace(/\/\/ ASSETS-BEGIN\r?\n[\s\S]*?\/\/ ASSETS-END/, () => `// ASSETS-BEGIN\nconst ASSETS = ${json};\n// ASSETS-END`);
if (next === html) console.log('index.html unchanged');
else { writeFileSync(page, next); console.log(`index.html: ${Object.keys(assets).length} pictures inlined`); }
