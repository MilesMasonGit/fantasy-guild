// node capture_guidebook.mjs <url>
// The Guidebook's screenshot page (brief 1050 L2): the running game (a dev server's, a new guild in
// headless Chrome's throwaway profile) with the Bank open, and each of the three looks drawn over
// it (mockup.js: in the page only, nothing under src/ or data/ changes), opened on The Bank as
// clicking Limes there would. Saves shots/look_A.png .. look_C.png and the labelled page
// guidebook_looks.png beside this script.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
mkdirSync(shots, { recursive: true });
const [url = 'http://localhost:5417/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;

const CAPTIONS = {
    A: 'A. The book window: a large window in the middle of the screen over a dimmed game, topics down the left, the page on the right. Easiest to read; covers the game while open.',
    B: 'B. The side drawer: a tall panel beside the navigation bar, on Limes\'s side, like the Bank and hero drawers. The game stays in view to the right; narrower page.',
    C: 'C. Limes\'s speech window: the Guidebook as Limes\'s own green bubble rising from him, topics as tabs across the top. Most clearly Limes\'s voice; the busiest to read.'
};

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    // The lessons off for the picture, so only the Guidebook speaks.
    await page.evaluate(`(async () => (await import('/src/systems/quests/LimesGuide.js')).setLessons(false))()`);
    await sleep(500);
    const bank = await page.evaluate(`(() => { const r = document.querySelector('#bank-bubble-target button').getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`);
    await page.click(bank.x, bank.y);
    await sleep(1500);
    await page.mouse('mouseMoved', Math.round(W * 0.6), Math.round(H * 0.6));
    await sleep(500);
    console.log(await page.evaluate(readFileSync(path.join(here, 'mockup.js'), 'utf8')));

    const files = {};
    for (const look of ['A', 'B', 'C']) {
        await page.evaluate(`window.__gb.draw('${look}')`);
        await sleep(400);
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        files[look] = path.join(shots, `look_${look}.png`);
        writeFileSync(files[look], Buffer.from(d.data, 'base64'));
        console.log('saved', look);
    }
    await page.evaluate('window.__gb.clear()');

    // The labelled page: the three shots one under the other, each with its caption.
    const SHOT_W = 1280;
    const SHOT_H = 720;
    const PAGE_W = SHOT_W + 80;
    const PAGE_H = 150 + 3 * (SHOT_H + 110);
    await page.setViewport(PAGE_W, PAGE_H);
    const parts = ['A', 'B', 'C'].map(l => ({ l, src: `data:image/png;base64,${readFileSync(files[l]).toString('base64')}`, caption: CAPTIONS[l] }));
    await page.evaluate(`(() => {
        const parts = ${JSON.stringify(parts)};
        document.documentElement.innerHTML = '<head></head><body></body>';
        const b = document.body;
        b.style.cssText = 'margin:0;background:#16181d;color:#f8fafc;font:18px/1.4 Segoe UI, Arial, sans-serif;padding:30px 40px;width:${PAGE_W - 80}px';
        b.innerHTML = '<div style="font-size:30px;font-weight:700;margin-bottom:6px">The Guidebook: three looks</div>'
            + '<div style="color:#a8a29e;margin-bottom:30px">Clicking Limes in the navigation bar opens it on the topic of the screen you are on (here the Bank, so The Bank). Words are the planning agent\\'s draft. Pick one look; the colours and sizes can still change.</div>'
            + parts.map(p => '<div style="margin-bottom:34px"><div style="font-size:21px;font-weight:600;margin-bottom:10px">' + p.caption + '</div><img src="' + p.src + '" style="display:block;width:${SHOT_W}px;height:${SHOT_H}px;border:2px solid #44403c"></div>').join('');
        return true;
    })()`);
    await sleep(800);
    const d = await page.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
    writeFileSync(path.join(here, 'guidebook_looks.png'), Buffer.from(d.data, 'base64'));
    console.log('saved page');
} finally {
    await chrome.close();
}
