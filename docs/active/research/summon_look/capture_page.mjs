// node capture_page.mjs
// Renders index.html in headless Chrome and saves a picture of each look (look_A.png, look_B.png,
// look_C.png, look_D.png, look_today.png (the Today row)) and of the whole page (page.png) beside it.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = 1660;
const chrome = await launchChrome({ width: W, height: 1400 });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, 1400);
    await page.navigate(pathToFileURL(path.join(here, 'index.html')).href);
    await page.waitFor(`document.body.dataset.ready === 'true'`, { timeoutMs: 30000 });
    await sleep(300);
    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...clip, scale: 1 } });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const boxes = await page.evaluate(`[...document.querySelectorAll('[data-look]')].map(s => { const r = s.getBoundingClientRect(); return { look: s.dataset.look, x: r.x + scrollX, y: r.y + scrollY, width: r.width, height: r.height }; })`);
    for (const b of boxes) await shot(`look_${b.look}`, { x: b.x, y: b.y, width: b.width, height: b.height });
    const full = await page.evaluate(`({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })`);
    await shot('page', { x: 0, y: 0, width: full.width, height: full.height });
    if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors);
} finally {
    await chrome.close();
}
