// The pick's look A beside the built panel, at 1920 x 1080 and 1366 x 768, each half at its real
// pixels. Needs a dev server of this branch with the pick harness still in place for A at 1366 x 768
// (`src/ui/dev/picks/landingPanel`, since deleted); A at 1920 x 1080 is the pick page's own shot.
// Run: node lb_compare.mjs http://localhost:5771/ <this folder>
import { writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const base = (process.argv[2] || 'http://localhost:5771/').replace(/\/$/, '');
const out = path.resolve(process.argv[3] || '.');
const web = '/docs/active/research/landing_panel';

const chrome = await launchChrome({ width: 1920, height: 1080 });
try {
    const page = await chrome.newPage();
    const shot = async (file) => {
        const s = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(file, Buffer.from(s.data, 'base64'));
    };
    // Look A at 1366 x 768, from the pick harness.
    if (!existsSync(path.join(out, 'pick_A_1366x768_rest.png'))) {
        await page.setViewport(1366, 768);
        await page.navigate(`${base}/src/ui/dev/picks/landingPanel/index.html?look=A&view=menu&save=1`);
        await page.waitFor(`!!document.querySelector('[data-lp-panel]') && [...document.images].every(i => i.complete)`, { timeoutMs: 60000 });
        await sleep(1200);
        await shot(path.join(out, 'pick_A_1366x768_rest.png'));
    }
    const pairs = [
        ['1920x1080', `${web}/src/A_rest.png`, `${web}/built/built_1920x1080_rest.png`, 1920, 1080],
        ['1366x768', `${web}/built/pick_A_1366x768_rest.png`, `${web}/built/built_1366x768_rest.png`, 1366, 768],
        ['1920x1080_load', `${web}/src/A_load.png`, `${web}/built/built_1920x1080_load.png`, 1920, 1080]
    ];
    for (const [tag, a, b, w, h] of pairs) {
        const W = w * 2 + 24;
        const H = h + 56;
        await page.setViewport(W, H);
        await page.navigate(`${base}/docs/active/research/landing_panel/built/compare.html?a=${encodeURIComponent(a)}&b=${encodeURIComponent(b)}&w=${w}&h=${h}`);
        await page.waitFor(`[...document.images].length === 2 && [...document.images].every(i => i.complete && i.naturalWidth > 0)`, { timeoutMs: 60000 });
        await sleep(300);
        await shot(path.join(out, `compare_${tag}.png`));
    }
} finally {
    await chrome.close?.();
}
process.exit(0);
