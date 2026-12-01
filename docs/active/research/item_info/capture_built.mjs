// node docs/active/research/item_info/capture_built.mjs [port] [cacheDir]
// The built item-info layout (brief 1040 I1 and I2) in the running game: its own dev server and a
// throwaway headless Chrome, a new guild in an empty save, at 1366 x 768. Five items (a drink, a
// tool, a sword, an ore, a food) hovered in the Bank and opened in the Item drawer, then the drawer
// with a hero's panel open over it. Saves built_tooltips.png and built_drawers.png beside this
// file, and built_report.json with what each one read. Nothing under src/ or data/ changes.
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, onCleanup } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const [port0 = '5463', cacheDir = path.join(os.tmpdir(), 'fg-vite-item-info')] = process.argv.slice(2);
const PORT = Number(port0);
const W = 1366;
const H = 768;
const ITEMS = [
    { id: 'item_limeade', count: 12, what: 'a drink' },
    { id: 'item_master_rod', count: 1, what: 'a tool' },
    { id: 'item_copper_sword', count: 2, what: 'a sword' },
    { id: 'item_copper_ore', count: 140, what: 'an ore' },
    { id: 'item_apple_pie', count: 9, what: 'a food' }
];

const { createServer } = await import('vite');
const server = await createServer({
    root, configFile: path.join(root, 'vite.config.js'), cacheDir,
    server: { port: PORT, strictPort: true, host: 'localhost', open: false }, logLevel: 'warn', clearScreen: false
});
await server.listen();
onCleanup(() => { server.close(); });

const report = { items: {} };
const shots = {};
const chrome = await launchChrome({ width: W, height: H });
const ev = (page, js) => page.evaluate(`(async () => { ${js} })()`, { timeoutMs: 120000 });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(`http://localhost:${PORT}/`);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await ev(page, `[...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click();`);
    await sleep(2000);
    await ev(page, `
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click();`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    await ev(page, `[...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click();`);
    await sleep(500);
    await ev(page, `window.Game.GameLoop.stop();`);
    await ev(page, `
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        for (const { id, count } of ${JSON.stringify(ITEMS)}) InventoryManager.addItem(id, count);`);
    const rectOf = (sel) => ev(page, `const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`);
    const grab = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        shots[name] = d.data;
    };
    const readInfo = (scope) => ev(page, `
        const el = document.querySelector(${JSON.stringify(scope)} + ' [data-item-info]');
        if (!el) return null;
        const q = (s) => el.querySelector(s)?.textContent ?? null;
        return {
            name: q('[data-item-info-name]'), count: q('[data-item-info-count]'), type: q('[data-item-info-type]'),
            worth: q('[data-item-info-worth]'),
            used: [...el.querySelectorAll('[data-item-info-used]')].map(n => n.textContent),
            needs: q('[data-item-info-needs]'),
            effects: [...el.querySelectorAll('[data-item-info-effect]')].map(n => n.textContent),
            hasTags: /·/.test(el.textContent), clickForDetails: /Click for details/i.test(el.textContent)
        };`);

    const orb = await rectOf('#bank-bubble-target button');
    await page.click(orb.x + orb.width / 2, orb.y + orb.height / 2);
    await sleep(1200);
    for (const item of ITEMS) {
        const key = item.id.replace(/^item_/, '');
        await ev(page, `document.querySelector('button[data-bank-item="${item.id}"]')?.click();`);
        await sleep(500);
        await page.mouse('mouseMoved', W - 5, 5);
        await sleep(400);
        const drawer = await rectOf('[data-item-drawer]');
        await grab(drawer, `drawer_${key}`);
        const inDrawer = await readInfo('[data-item-drawer]');
        const tile = await rectOf(`button[data-bank-item="${item.id}"]`);
        await page.mouse('mouseMoved', tile.x + tile.width / 2 - 2, tile.y + tile.height / 2 - 2);
        await sleep(200);
        await page.mouse('mouseMoved', tile.x + tile.width / 2, tile.y + tile.height / 2);
        await sleep(1100);
        const tip = await rectOf('[data-tooltip]');
        if (tip) await grab({ x: tip.x - 6, y: tip.y - 6, width: tip.width + 12, height: tip.height + 12 }, `tip_${key}`);
        report.items[item.id] = { tooltip: await readInfo('[data-tooltip]'), drawer: inDrawer };
        await page.mouse('mouseMoved', W - 5, 5);
        await sleep(300);
    }

    // A hero's panel open over the drawer: the foot stays in sight.
    await ev(page, `document.querySelector('button[data-bank-item="item_copper_sword"]')?.click();`);
    await sleep(400);
    const heroAt = await ev(page, `
        const el = document.querySelector('[data-bottom-hero-dock]')?.querySelector('[data-dock-hero], button, [role="button"]');
        if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
    if (heroAt) {
        await page.click(heroAt.x, heroAt.y);
        await sleep(1200);
        report.cover = await ev(page, `
            const panel = document.querySelector('[data-hero-panel-body]')?.closest('aside') || document.querySelector('[data-hero-panel-body]');
            const foot = document.querySelector('[data-item-drawer] footer');
            const collected = document.querySelector('[data-item-drawer-collected]');
            const sell = document.querySelector('[data-item-drawer-sell]');
            const top = panel ? panel.getBoundingClientRect().top : null;
            return { panelTop: top, footMargin: foot ? getComputedStyle(foot).marginBottom : null,
                collectedBottom: collected?.getBoundingClientRect().bottom ?? null, sellBottom: sell?.getBoundingClientRect().bottom ?? null,
                footAbovePanel: top != null && collected ? collected.getBoundingClientRect().bottom <= top : null };`);
        const drawer = await rectOf('[data-item-drawer]');
        await grab({ x: drawer.x, y: 0, width: drawer.width, height: H }, 'cover');
    }
    report.consoleErrors = (page.consoleErrors || []).slice(0, 5);

    const compose = async (file, title, cells) => {
        await page.navigate('about:blank');
        const size = await ev(page, `
            const d = ${JSON.stringify({ title, cells: cells.map(c => ({ label: c.label, b64: shots[c.key] || null })) })};
            document.body.style.cssText = 'margin:0;background:#1b1712;color:#f2e6cf;font:16px system-ui,sans-serif;';
            const wrap = document.createElement('div'); wrap.style.cssText = 'display:inline-block;padding:24px 28px;';
            wrap.innerHTML = '<div style="font-size:28px;font-weight:700;color:#f0c050;margin-bottom:16px">' + d.title + '</div>';
            const row = document.createElement('div'); row.style.cssText = 'display:flex;gap:22px;align-items:flex-start;';
            for (const c of d.cells) {
                const cell = document.createElement('div');
                cell.innerHTML = '<div style="font-size:17px;font-weight:700;margin-bottom:8px">' + c.label + '</div>' + (c.b64 ? '<img style="display:block;image-rendering:pixelated" src="data:image/png;base64,' + c.b64 + '">' : '(no shot)');
                row.appendChild(cell);
            }
            wrap.appendChild(row); document.body.appendChild(wrap);
            await Promise.all([...document.images].map(i => i.decode().catch(() => null)));
            const r = wrap.getBoundingClientRect(); return { w: Math.ceil(r.width), h: Math.ceil(r.height) };`);
        await page.setViewport(size.w, size.h);
        await sleep(300);
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 }, captureBeyondViewport: true });
        writeFileSync(path.join(here, file), Buffer.from(d.data, 'base64'));
    };
    const label = (it) => `${it.what}<br><span style="font-weight:400;color:#c9b99a">${it.id.replace(/^item_/, '').replace(/_/g, ' ')} ×${it.count}</span>`;
    await compose('built_tooltips.png', 'Built: the item tooltip (Look B)', ITEMS.map(it => ({ label: label(it), key: `tip_${it.id.replace(/^item_/, '')}` })));
    await compose('built_drawers.png', 'Built: the Item drawer (Look B), and with a hero’s panel open',
        [...ITEMS.map(it => ({ label: label(it), key: `drawer_${it.id.replace(/^item_/, '')}` })), { label: 'hero’s panel open<br><span style="font-weight:400;color:#c9b99a">copper sword</span>', key: 'cover' }]);
} catch (e) {
    report.error = String(e?.stack || e);
} finally {
    writeFileSync(path.join(here, 'built_report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 1));
    await chrome.close();
    await server.close();
}
