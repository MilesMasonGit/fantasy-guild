// node capture_page.mjs
// Opens index.html in headless Chrome as a double-click would (a file:// URL), checks every picture
// loaded, and saves a picture of the whole page (page.png) beside it.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const W = 1600;
const chrome = await launchChrome({ width: W, height: 1200 });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, 1200);
    await page.navigate(pathToFileURL(path.join(here, 'index.html')).href);
    await page.waitFor(`[...document.images].every(i => i.complete)`, { timeoutMs: 30000 });
    await sleep(300);
    const check = await page.evaluate(`({ images: document.images.length, broken: [...document.images].filter(i => !i.naturalWidth).length, looks: document.querySelectorAll('[data-look]').length, scrollX: document.documentElement.scrollWidth > innerWidth })`);
    console.log(check);
    const full = await page.evaluate(`({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })`);
    const d = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: full.width, height: full.height, scale: 0.5 } });
    writeFileSync(path.join(here, 'page.png'), Buffer.from(d.data, 'base64'));
    if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors);
} finally {
    await chrome.close();
}
