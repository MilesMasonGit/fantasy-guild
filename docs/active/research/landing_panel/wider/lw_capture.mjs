// node lw_capture.mjs <url> <outDir> <prefix>
// The title's menu and Load views (T-990) with long guild names, at 1366 x 768 and 1920 x 1080, in
// headless Chrome: a New Game's save copied into the three slots under three names (a typical long
// one, the field's 24-letter maximum in words, and 24 wide letters), saved 20 s, 3h 12m and 30 h ago.
//   <prefix>_menu_<w>.png / <prefix>_load_<w>.png
// It prints as JSON the panel's width and height in each view, and for each slot the name's width
// against the room it has (cut when it needs more), plus what a few names need.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const [url, out, prefix = 'shot'] = process.argv.slice(2);
if (!url || !out) throw new Error('usage: node lw_capture.mjs <url> <outDir> <prefix>');
mkdirSync(out, { recursive: true });

const NAMES = ['The Lantern Company', 'Brotherhood of the Ember', 'WWWWWWWWWWWWWWWWWWWWWWWW'];
const MEASURE = ['The Guild', 'Old Road Guild', 'The Lantern Company', 'Wardens of the Old Road', 'Brotherhood of the Ember', 'WWWWWWWWWWWWWWWWWWWWWWWW'];
const SIZES = [[1366, 768], [1920, 1080]];
const shot = async (page) => (await page.send('Page.captureScreenshot', { format: 'png' })).data;

const readPanel = (page) => page.evaluate(`(() => {
    const p = document.querySelector('[data-landing-panel]');
    const r = p.getBoundingClientRect();
    const out = { view: p.getAttribute('data-landing-view'), width: r.width, height: r.height, left: r.left, top: r.top, bottom: r.bottom, fits: r.bottom <= innerHeight };
    const rows = [1, 2, 3].map(n => document.querySelector('[data-save-slot="' + n + '"]')).filter(Boolean);
    if (rows.length) {
        out.slots = rows.map(row => {
            const name = row.querySelector('[data-slot-guild-name]');
            const line = name?.parentElement;
            return name && { name: name.textContent, needs: Math.ceil(name.scrollWidth), room: Math.floor(line.clientWidth), cut: line.scrollWidth > line.clientWidth };
        });
        const line = rows[0].querySelector('[data-slot-guild-name]')?.parentElement;
        if (line) {
            const probe = line.cloneNode(false);
            probe.style.cssText = 'position:absolute;visibility:hidden;width:auto;max-width:none;overflow:visible';
            document.body.appendChild(probe);
            out.namesNeed = Object.fromEntries(${JSON.stringify(MEASURE)}.map(n => { probe.textContent = n; return [n + ' (' + n.length + ')', Math.ceil(probe.getBoundingClientRect().width)]; }));
            probe.remove();
        }
    }
    return out;
})()`);

const log = {};
const chrome = await launchChrome({ width: 1366, height: 768 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1366, 768);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await page.evaluate(`localStorage.clear(); sessionStorage.clear(); true`);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    const begun = await page.evaluate(`(async () => {
        const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === 'NEW GAME');
        if (!b) return false;
        b.click();
        await new Promise(r => setTimeout(r, 1500));
        document.querySelector('[data-new-game-begin]')?.click();
        return true;
    })()`);
    if (!begun) throw new Error('no New Game button');
    await page.waitFor(`!!document.querySelector('[data-board-origin]')`, { timeoutMs: 60000 });
    await sleep(4000);
    await page.evaluate(`(() => {
        const G = window.Game;
        G.SaveManager.save(false);
        const json = localStorage.getItem(G.SaveManager.getSlotKey(G.SaveManager.getCurrentSlot()));
        const ages = [20e3, 3 * 3600e3 + 12 * 60e3, 30 * 3600e3];
        const names = ${JSON.stringify(NAMES)};
        ages.forEach((ago, i) => {
            const d = JSON.parse(json);
            const at = Date.now() - ago;
            d.savedAt = at;
            d.state.meta.lastSavedAt = at;
            d.state.meta.guildName = names[i];
            localStorage.setItem(G.SaveManager.getSlotKey(i), JSON.stringify(d));
        });
        G.SaveManager.isResetting = true;
        location.reload();
        return true;
    })()`).catch(() => {});
    await sleep(1500);
    await page.waitFor('!!window.Game && !!document.querySelector(\'[data-landing-item="load"]\')', { timeoutMs: 120000 });
    await sleep(2500);

    for (const [w, h] of SIZES) {
        await page.setViewport(w, h);
        await sleep(900);
        await page.mouse('mouseMoved', w - 2, h - 2);
        await sleep(200);
        log[`menu_${w}`] = await readPanel(page);
        writeFileSync(path.join(out, `${prefix}_menu_${w}.png`), Buffer.from(await shot(page), 'base64'));
    }
    const c = await page.evaluate(`(() => { const r = document.querySelector('[data-landing-item="load"]').getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`);
    await page.click(c[0], c[1]);
    await sleep(800);
    for (const [w, h] of SIZES) {
        await page.setViewport(w, h);
        await sleep(900);
        await page.mouse('mouseMoved', w - 2, h - 2);
        await sleep(200);
        log[`load_${w}`] = await readPanel(page);
        writeFileSync(path.join(out, `${prefix}_load_${w}.png`), Buffer.from(await shot(page), 'base64'));
    }
    console.log(JSON.stringify(log, null, 1));
} finally {
    await chrome.close();
}
