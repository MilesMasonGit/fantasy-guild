// node docs/active/research/b1202/capture_game.mjs <before|after>
// The star chart's clip and the picked star (brief 1070 S1): a dev server of this checkout on its
// own port, headless Chrome, a new guild. Opens the Guild Hall and shoots the glide, then clicks a
// star far from the middle and shoots the chart. Both servers stop at the end.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';

const tag = process.argv[2] || 'after';
const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(here, { recursive: true });
const W = 1600;
const H = 760;
const server = await startDevServer({ port: 5497 });
const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(server.url + '/');
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const click = (label, ends = false) => page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => { const t = b.textContent.trim().toUpperCase(); return ${ends} ? t.endsWith('${label}') : t === '${label}'; })?.click(); })()`);
    await click('NEW GAME');
    await sleep(2000);
    await click('BEGIN', true);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    for (let i = 0; i < 3; i++) { await click('CLOSE'); await sleep(500); }
    const shoot = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, `${tag}_${name}.png`), Buffer.from(d.data, 'base64'));
    };
    const bub = await page.evaluate(`(() => { const r = document.getElementById('guild-bubble-target').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await page.click(bub.x, bub.y);
    // Mid-glide: shots every 120 ms from the click until the camera rests.
    for (let i = 0; i < 9; i++) {
        await sleep(120);
        const ph = await page.evaluate(`document.querySelector('[data-hall-camera]')?.getAttribute('data-hall-camera')`);
        if (ph === 'to-sky' || i === 0) await shoot('glide' + i + '_' + ph);
    }
    await page.waitFor(`!!document.querySelector('[data-hall-camera="sky"]')`, { timeoutMs: 15000 });
    await sleep(800);
    await shoot('hall');
    const info = await page.evaluate(`(() => {
        const v = document.querySelector('[data-hall-sky-view]').getBoundingClientRect();
        const stars = [...document.querySelectorAll('[data-hall-node]')].filter(n => n.dataset.hallNode !== 'guild_hall' && n.getBoundingClientRect().width > 0);
        stars.sort((a, b) => Math.abs(b.getBoundingClientRect().x - (v.x + v.width / 2)) - Math.abs(a.getBoundingClientRect().x - (v.x + v.width / 2)));
        const s = stars[0];
        s.click();
        return { id: s.dataset.hallNode, view: [v.x, v.y, v.width, v.height], pannable: document.querySelector('[data-hall-sky-view]').dataset.skyPannable };
    })()`);
    await sleep(900);
    const after = await page.evaluate(`(() => {
        const r = document.querySelector('[data-hall-node="${'${'}ID}"]').getBoundingClientRect();
        const v = document.querySelector('[data-hall-sky-view]').getBoundingClientRect();
        return { star: [r.x + r.width / 2, r.y + r.height / 2], viewCentre: [v.x + v.width / 2, v.y + v.height / 2], ring: !!document.querySelector('[data-star-ring]') };
    })()`.replace('${ID}', info.id));
    await shoot('picked');
    console.log(JSON.stringify({ tag, info, after }));
} finally {
    await chrome.close();
    await server.close();
}
