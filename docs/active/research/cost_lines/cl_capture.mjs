// Captures the cost-line pick page's shots: each look of each line in its panels, at real size.
// Run against a dev server of this branch: node cl_capture.mjs http://localhost:5712/ <this folder>
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const base = (process.argv[2] || 'http://localhost:5712/').replace(/\/$/, '');
const dir = path.resolve(process.argv[3] || '.');
const out = path.join(dir, 'src');
mkdirSync(out, { recursive: true });

const chrome = await launchChrome({ width: 1700, height: 900 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1700, 900);
    const report = {};
    for (const line of ['item', 'skill']) {
        for (const look of ['A', 'B', 'C']) {
            await page.navigate(`${base}/src/ui/dev/picks/costLines/index.html?look=${look}&line=${line}`);
            await page.waitFor(`!!document.querySelector('[data-cl-shot] [data-item-bar]')`, { timeoutMs: 60000 });
            await sleep(1200);
            const r = await page.evaluate(`(() => { const e = document.querySelector('[data-cl-shot]').getBoundingClientRect();
                const u = document.querySelector('[data-cl-under]'); const b = document.querySelector('[data-item-bar]');
                return { x: e.x, y: e.y, w: Math.ceil(e.width), h: Math.ceil(e.height), under: u && getComputedStyle(u).fontSize, bar: Math.round(b.getBoundingClientRect().height) }; })()`);
            const s = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: r.x, y: r.y, width: r.w, height: r.h, scale: 1 } });
            writeFileSync(path.join(out, `${line}_${look}.png`), Buffer.from(s.data, 'base64'));
            report[`${line}_${look}`] = r;
        }
    }
    writeFileSync(path.join(dir, 'cl_report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
} finally {
    await chrome.close();
}
