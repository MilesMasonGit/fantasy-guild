// Takes the landing-panel pick page's shots: each look at 1920 x 1080 at rest with a save, with no
// save, one button hovered, the Load view, and a small crop with Credits added.
// Run against a dev server of this branch: node lp_capture.mjs http://localhost:5833/ <this folder>
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const base = (process.argv[2] || 'http://localhost:5833/').replace(/\/$/, '');
const out = path.join(path.resolve(process.argv[3] || '.'), 'src');
mkdirSync(out, { recursive: true });

const chrome = await launchChrome({ width: 1920, height: 1080 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1080);
    const open = async (q) => {
        await page.navigate(`${base}/src/ui/dev/picks/landingPanel/index.html?${q}`);
        await page.waitFor(`!!document.querySelector('[data-lp-panel]') && [...document.images].every(i => i.complete)`, { timeoutMs: 60000 });
        await sleep(1200);
    };
    const shot = async (name, clip) => {
        const s = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
        writeFileSync(path.join(out, `${name}.png`), Buffer.from(s.data, 'base64'));
    };
    const report = {};
    for (const look of ['A', 'B', 'C']) {
        await open(`look=${look}&view=menu&save=1`);
        await shot(`${look}_rest`);
        await open(`look=${look}&view=menu&save=0`);
        await shot(`${look}_nosave`);
        await open(`look=${look}&view=menu&save=1`);
        const at = await page.evaluate(`(() => { const r = document.querySelector('[data-lp-item="load"]').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`);
        await page.mouse('mouseMoved', at.x - 3, at.y);
        await page.mouse('mouseMoved', at.x, at.y);
        await sleep(500);
        await shot(`${look}_hover`);
        await open(`look=${look}&view=load&save=1`);
        await shot(`${look}_load`);
        await open(`look=${look}&view=menu&save=1&credits=1`);
        const r = await page.evaluate(`(() => { const e = document.querySelector('[data-lp-panel]').getBoundingClientRect(); return { x: Math.max(0, Math.floor(e.x) - 8), y: Math.max(0, Math.floor(e.y)), w: Math.ceil(e.width) + 24, h: Math.ceil(e.height) + 12, bottom: Math.round(e.bottom), vh: innerHeight }; })()`);
        await shot(`${look}_credits`, { x: r.x, y: r.y, width: Math.min(r.w, 1920 - r.x), height: Math.min(r.h, 1080 - r.y) });
        report[look] = r;
    }
    writeFileSync(path.join(path.resolve(process.argv[3] || '.'), 'lp_report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
} finally {
    await chrome.close();
}
