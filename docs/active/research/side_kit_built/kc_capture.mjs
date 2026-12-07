// node kc_capture.mjs [url]
// The picked side kit (C) as built (brief 1180 K4): a new guild in headless Chrome at 1366 x 768,
// each side screen opened by the game's own navigation and saved here as <screen>.png; a close-up
// of a selected tab beside unselected ones (4x, nearest-neighbour); then kc_sheet.png, each built
// screen beside kit C from the pick page (../side_kit/cells/C_*).
import { writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { startGame, openScreen, closeAll, shot, W, H } from '../side_kit/kp_open_screens.mjs';
import { sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const pick = path.join(here, '..', 'side_kit', 'cells');
const [url = 'http://localhost:5405/'] = process.argv.slice(2);

const rect = (page, sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
const zoomShot = async (page, file, r, pad = 6, scale = 4) => {
    const clip = { x: Math.max(0, Math.floor(r.x - pad)), y: Math.max(0, Math.floor(r.y - pad)), width: Math.ceil(r.width + 2 * pad), height: Math.ceil(r.height + 2 * pad) };
    const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale } });
    writeFileSync(file, Buffer.from(d.data, 'base64'));
};
const union = (page, sel, n) => page.evaluate(`(() => { const rs = [...document.querySelectorAll(${JSON.stringify(sel)})].slice(0, ${n}).map(e => e.getBoundingClientRect());
    if (!rs.length) return null; const x = Math.min(...rs.map(r => r.x)), y = Math.min(...rs.map(r => r.y));
    return { x, y, width: Math.max(...rs.map(r => r.right)) - x, height: Math.max(...rs.map(r => r.bottom)) - y }; })()`);

const shots = [];
const { chrome, page } = await startGame(url);
try {
    for (const screen of ['bank', 'shop', 'atlas', 'encyclopedia', 'hall', 'guidebook']) {
        await openScreen(page, screen);
        if (screen === 'bank') {
            // The open tab on the second one, so a picked tab shows beside unpicked ones on both sides.
            await page.evaluate(`document.querySelectorAll('[data-bank-tab]')[1]?.click()`);
            await sleep(600);
        }
        if (screen === 'guidebook') {
            await page.evaluate(`document.querySelectorAll('[data-guidebook-topic]')[1]?.click()`);
            await sleep(500);
        }
        await shot(page, path.join(here, `${screen}.png`));
        shots.push(screen);
        if (screen === 'bank') {
            const tabs = await union(page, '[data-bank-tab]', 3);
            if (tabs) await zoomShot(page, path.join(here, 'closeup_bank_tabs.png'), tabs);
        }
        if (screen === 'encyclopedia') {
            const chips = await union(page, '[data-codex-chip]', 3);
            if (chips) await zoomShot(page, path.join(here, 'closeup_encyclopedia_chips.png'), chips);
        }
        if (screen === 'guidebook') {
            const topics = await union(page, '[data-guidebook-topic]', 3);
            if (topics) await zoomShot(page, path.join(here, 'closeup_guidebook_topics.png'), topics, 6, 3);
        }
        if (screen === 'shop') {
            await page.setViewport(1024, H);
            await sleep(1200);
            await shot(page, path.join(here, 'shop_1024.png'), { x: 0, y: 0, width: 1024, height: H });
            await page.setViewport(W, H);
            await sleep(800);
        }
    }

    // Settings, by its nav bubble (the last one, under Limes).
    await closeAll(page);
    const r = await page.evaluate(`(() => { const b = [...document.querySelectorAll('nav button')].pop(); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    await page.click(Math.round(r.x), Math.round(r.y));
    await sleep(1500);
    await page.evaluate(`document.querySelector('[data-settings-tab="game"]')?.click()`);
    await sleep(500);
    await shot(page, path.join(here, 'settings.png'));
    shots.push('settings');
    const st = await union(page, '[data-settings-tab]', 3);
    if (st) await zoomShot(page, path.join(here, 'closeup_settings_tabs.png'), st, 6, 3);

    // The away summary, as the engine announces a finished catch-up.
    await closeAll(page);
    await page.evaluate(`(async () => {
        const { EventBus } = await import('/src/systems/core/EventBus.js');
        const { ENGINE_EVENTS } = await import('/src/systems/core/engineEvents.js');
        const MIN = 60000;
        EventBus.publish(ENGINE_EVENTS.CATCH_UP_FINISHED, { awayMs: 95 * MIN, simulatedMs: 95 * MIN, droppedMs: 0, steps: 5700, wallMs: 400, show: true,
            summary: { items: { gained: { item_coins: 240 }, spent: {}, net: { item_coins: 240 }, floor: {} },
                levelUps: [], depleted: { total: 0, byType: {} }, wounded: [], fightsWon: { total: 0, byEnemy: {} } } });
    })()`);
    await sleep(1200);
    await shot(page, path.join(here, 'away_summary.png'));
    shots.push('away_summary');
    if (page.consoleErrors?.length) console.log('page errors:', page.consoleErrors.slice(0, 5));
} finally {
    await chrome.close();
}

// The sheet: kit C as picked (left) beside each screen as built (right).
const img = (p, w) => `<img src="${pathToFileURL(p).href}" style="width:${w}px">`;
const pickOf = (s) => ['bank', 'shop', 'encyclopedia'].includes(s) && existsSync(path.join(pick, `C_${s}_panel.png`)) ? path.join(pick, `C_${s}_panel.png`) : null;
const rows = shots.map(s => `<tr><td class="n">${s}</td><td>${pickOf(s) ? img(pickOf(s), 560) : '<span class="none">not on the pick page</span>'}</td><td>${img(path.join(here, `${s}.png`), 1100)}</td></tr>`).join('');
const closeups = ['closeup_bank_tabs', 'closeup_encyclopedia_chips', 'closeup_guidebook_topics', 'closeup_settings_tabs']
    .filter(f => existsSync(path.join(here, `${f}.png`)))
    .map(f => `<figure><figcaption>${f}</figcaption><img src="${pathToFileURL(path.join(here, `${f}.png`)).href}"></figure>`).join('');
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
  body { margin: 0; padding: 24px; background: #15120d; color: #eee6d2; font: 18px/1.4 'Segoe UI', Arial, sans-serif; width: 1760px; }
  h1 { font-size: 30px; margin: 0 0 14px; } td { vertical-align: top; padding: 8px; border-top: 1px solid #3a3020; }
  td.n { font-weight: 700; width: 70px; } th { text-align: left; color: #e8c766; }
  img { display: block; image-rendering: pixelated; } .none { color: #8a7f68; font-style: italic; }
  figure { margin: 0 20px 20px 0; display: inline-block; vertical-align: top; } figcaption { color: #cfc4a8; }
</style></head><body><h1>Kit C as picked (left) and as built (right), 1366 x 768</h1>
<table><tr><th></th><th>Picked (pick page, kit C)</th><th>Built</th></tr>${rows}</table>
<h1>Close-ups: the open tab beside closed ones</h1>${closeups}</body></html>`;
writeFileSync(path.join(here, 'kc_sheet.html'), html);
const { chrome: c2, page: p2 } = await (async () => {
    const { launchChrome } = await import('../../../../bench/browser/cdp.mjs');
    const chrome2 = await launchChrome({ width: 1808, height: 1400 });
    const pg = await chrome2.newPage();
    return { chrome: chrome2, page: pg };
})();
try {
    await p2.setViewport(1808, 1400);
    await p2.navigate(pathToFileURL(path.join(here, 'kc_sheet.html')).href);
    await sleep(1500);
    const full = await p2.evaluate(`({ width: document.documentElement.scrollWidth, height: document.documentElement.scrollHeight })`);
    const d = await p2.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width: full.width, height: full.height, scale: 1 } });
    writeFileSync(path.join(here, 'kc_sheet.png'), Buffer.from(d.data, 'base64'));
    console.log('sheet', full, shots.join(' '));
} finally {
    await c2.close();
}
