// The rivers as built: draws each place of a list with built.html (vite.built.config.mjs's server) in headless
// Chrome, saving each picture and what it cost. With `--time N` each is drawn N more times without saving and the
// median of each stage kept.
//
//     node docs/active/research/rivers/capture_built.mjs <places.json> <out dir> [--time 5] [url]
// places.json: [{key, biome, seed}]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const args = process.argv.slice(2);
const timeAt = args.indexOf('--time');
const repeats = timeAt >= 0 ? Number(args.splice(timeAt, 2)[1]) : 0;
const [input, outDir, url = 'http://localhost:5498/docs/active/research/rivers/built.html'] = args;
if (!input || !outDir) throw new Error('usage: node capture_built.mjs <places.json> <out dir> [--time N] [url]');
mkdirSync(outDir, { recursive: true });
const entries = JSON.parse(readFileSync(input, 'utf8'));
const median = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)];
const report = [];
const chrome = await launchChrome({ width: 1100, height: 700 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1100, 700);
    await page.navigate(url);
    await page.waitFor(`document.body.dataset.ready === 'true'`, { timeoutMs: 180000 });
    await sleep(300);
    // A first picture, not kept, so no timing below is the page's first compile.
    await page.evaluate(`window.drawPlace(${JSON.stringify({ ...entries[0], noPicture: true })}).planMs`, { timeoutMs: 120000 });
    for (const e of entries) {
        const r = await page.evaluate(`window.drawPlace(${JSON.stringify(e)})`, { timeoutMs: 120000 });
        const name = `${e.key}.png`;
        writeFileSync(path.join(outDir, name), Buffer.from(r.url.split(',')[1], 'base64'));
        const row = { ...e, file: name, ...r };
        delete row.url;
        if (repeats) {
            const times = { prepMs: [r.prepMs], planMs: [r.planMs], screenMs: [r.screenMs] };
            for (let k = 0; k < repeats; k++) {
                const q = await page.evaluate(`(() => { const r = window.drawPlace(${JSON.stringify({ ...e, noPicture: true })}); return { prepMs: r.prepMs, planMs: r.planMs, screenMs: r.screenMs }; })()`, { timeoutMs: 120000 });
                for (const key of Object.keys(times)) times[key].push(q[key]);
            }
            for (const key of Object.keys(times)) row[key] = median(times[key]);
            row.samples = repeats + 1;
        }
        report.push(row);
        console.log(name, `layout ${r.layoutMs.toFixed(0)} prep ${row.prepMs.toFixed(1)} plan ${row.planMs.toFixed(0)} screen ${row.screenMs.toFixed(0)} ms`,
            `v${r.recipe?.v} rivers ${r.rivers} bars ${r.bars} bytes ${r.bytes}`);
    }
    if (page.consoleErrors?.length) console.log('page errors:', page.consoleErrors.slice(0, 10));
} finally {
    await chrome.close();
}
writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
