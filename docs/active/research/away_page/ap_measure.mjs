// node ap_measure.mjs <url>: the title's Load view (saves left by ap_capture are not kept: a fresh
// profile), lists the elements in the Load panel whose height is not a whole pixel.
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
const [url] = process.argv.slice(2);
const chrome = await launchChrome({ width: 1366, height: 768 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1366, 768);
    await page.navigate(url);
    await page.waitFor('!!window.Game && !!document.querySelector(\'[data-landing-item="load"]\')', { timeoutMs: 120000 });
    await page.evaluate(`(() => {
        const d = { version: '0.8.2', savedAt: Date.now() - 3 * 3600e3, state: { heroes: [{ id: 'h' }], meta: { totalPlaytime: 4000, guildName: 'Lantern Company', lastSavedAt: Date.now() - 3 * 3600e3 } } };
        localStorage.setItem('tabletop_guild_slot_1', JSON.stringify(d));
        localStorage.setItem('tabletop_guild_last_slot', '1');
        return true;
    })()`);
    await page.navigate(url);
    await page.waitFor('!!window.Game && !!document.querySelector(\'[data-landing-item="load"]\')', { timeoutMs: 120000 });
    await sleep(1500);
    await page.evaluate(`document.querySelector('[data-landing-item="load"]').click(); true`);
    await sleep(800);
    console.log(JSON.stringify(await page.evaluate(`(() => {
        const p = document.querySelector('[data-landing-panel]');
        const out = { panel: p.getBoundingClientRect().height, odd: [] };
        for (const el of p.querySelectorAll('*')) {
            const h = el.getBoundingClientRect().height;
            if (Math.abs(h - Math.round(h)) > 0.01) out.odd.push({ h, tag: el.tagName, cls: String(el.className?.baseVal ?? el.className).slice(0, 90), lh: getComputedStyle(el).lineHeight, fs: getComputedStyle(el).fontSize });
        }
        out.odd = out.odd.slice(0, 25);
        return out;
    })()`), null, 1));
} finally {
    await chrome.close();
}
