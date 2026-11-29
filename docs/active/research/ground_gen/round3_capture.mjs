// Ground round 3 (brief 980 G3): draws every entry of round3.mjs's output with the game's own painters, in
// headless Chrome against the harness page on the round's own dev server (round3_vite.config.mjs, port 5491),
// saving each picture and timing the plan and the screen pass.
//
//     node docs/active/research/ground_gen/round3_capture.mjs <round3.json> <out dir> [url]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [input, outDir, url = 'http://localhost:5491/docs/active/research/ground_gen/round3_harness.html'] = process.argv.slice(2);
if (!input || !outDir) throw new Error('usage: node round3_capture.mjs <round3.json> <out dir> [url]');
mkdirSync(outDir, { recursive: true });
const data = JSON.parse(readFileSync(input, 'utf8'));
const report = [];
const chrome = await launchChrome({ width: 1100, height: 700 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1100, 700);
    await page.navigate(url);
    await page.waitFor(`document.body.dataset.ready === 'true'`, { timeoutMs: 180000 });
    await sleep(300);
    // A first picture, not kept, so the timings below are not the page's first compile.
    await page.evaluate(`window.drawEntry(${JSON.stringify(data.entries[0])}).planMs`);
    for (const e of data.entries) {
        const r = await page.evaluate(`window.drawEntry(${JSON.stringify(e)})`, { timeoutMs: 120000 });
        const name = `${e.key}_${e.kind}_${e.treatment}.png`;
        writeFileSync(path.join(outDir, name), Buffer.from(r.url.split(',')[1], 'base64'));
        report.push({ key: e.key, kind: e.kind, treatment: e.treatment, file: name, planMs: r.planMs, screenMs: r.screenMs, prepMs: e.prepMs,
            cols: r.cols, rows: r.rows, unit: r.unit, planW: r.planW, looks: r.looks, palette: r.palette, blendPairs: r.blendPairs });
        console.log(name, `plan ${r.planMs.toFixed(0)} ms, screen ${r.screenMs.toFixed(0)} ms`);
    }
    if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors);
} finally {
    await chrome.close();
}
writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 1));
