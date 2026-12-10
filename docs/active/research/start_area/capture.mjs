// Start area (brief 1230 A1): draws every candidate of a candidates file with the game's own painters, in headless
// Chrome against the harness page on its own dev server (vite.config.mjs here, port 5493), and saves each picture
// as `candidate_<letter>.png` (or `<prefix><letter>.png`) with the sha-256 of its bytes.
//
//     node docs/active/research/start_area/capture.mjs <candidates.json> <out dir> [prefix]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [input, outDir, prefix = 'candidate_'] = process.argv.slice(2);
if (!input || !outDir) throw new Error('usage: node capture.mjs <candidates.json> <out dir> [prefix]');
const url = 'http://localhost:5493/docs/active/research/start_area/harness.html';
mkdirSync(outDir, { recursive: true });
const { candidates } = JSON.parse(readFileSync(input, 'utf8'));
const report = [];
const chrome = await launchChrome({ width: 1000, height: 600 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1000, 600);
    await page.navigate(url);
    await page.waitFor(`document.body.dataset.ready === 'true'`, { timeoutMs: 180000 });
    await sleep(300);
    for (const c of candidates) {
        const r = await page.evaluate(`window.drawCandidate(${JSON.stringify(c)})`, { timeoutMs: 180000 });
        const bytes = Buffer.from(r.url.split(',')[1], 'base64');
        const file = `${prefix}${c.letter}.png`;
        writeFileSync(path.join(outDir, file), bytes);
        const sha = createHash('sha256').update(bytes).digest('hex');
        report.push({ letter: c.letter, file, sha256: sha, shares: r.shares, unit: r.unit, palette: r.palette, looks: r.looks, blendPairs: r.blendPairs });
        console.log(file, sha.slice(0, 16), JSON.stringify(r.shares), r.blendPairs.map(b => `${b.soft}/${b.hard}:${b.style}`).join(' '));
    }
    if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors);
} finally {
    await chrome.close();
}
writeFileSync(path.join(outDir, `${prefix}report.json`), JSON.stringify(report, null, 1));
