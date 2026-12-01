// node docs/active/research/item_info/capture_item_info.mjs [port] [cacheDir]
// The item-info screenshot page (brief 1040, I1): five items (a drink, a tool, a sword, an ore, a
// food) as the Bank's tooltip and as the Item drawer, today's and the prototype's looks A, B and C
// (`src/ui/components/drawer/ItemInfo.jsx`, switched by `itemInfoLook.js`). Its own dev server and
// a throwaway headless Chrome, a new guild in an empty save, at 1366 x 768. The shots are composed
// into two labelled PNG pages beside this file (tooltips.png, drawers.png) in the same Chrome, and
// the raw shots go to ./shots. Nothing under src/ or data/ changes.
// ⚠️ Runs only at commit 7afd71e9c: the look switch was removed once the owner picked Look B.
// The built layout's check is capture_built.mjs.
import { writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, onCleanup } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const shotsDir = path.join(here, 'shots');
mkdirSync(shotsDir, { recursive: true });
const [port0 = '5463', cacheDir = path.join(os.tmpdir(), 'fg-vite-item-info')] = process.argv.slice(2);
const PORT = Number(port0);
const W = 1366;
const H = 768;

const ITEMS = [
    { id: 'item_mead', count: 12, what: 'a drink' },
    { id: 'item_master_rod', count: 1, what: 'a tool' },
    { id: 'item_copper_sword', count: 2, what: 'a sword' },
    { id: 'item_copper_ore', count: 140, what: 'an ore' },
    { id: 'item_apple_pie', count: 9, what: 'a food' }
];
const LOOKS = [null, 'A', 'B', 'C'];
const lookName = (l) => (l ? `Look ${l}` : 'Today');

const { createServer } = await import('vite');
const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.js'),
    cacheDir,
    server: { port: PORT, strictPort: true, host: 'localhost', open: false },
    logLevel: 'warn',
    clearScreen: false
});
await server.listen();
onCleanup(() => { server.close(); });

const report = { shots: [] };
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

    report.given = await ev(page, `
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const out = {};
        for (const { id, count } of ${JSON.stringify(ITEMS)}) { InventoryManager.addItem(id, count); out[id] = InventoryManager.getItemCount(id); }
        return out;`);
    const rectOf = (sel) => ev(page, `const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height };`);
    const grab = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(path.join(shotsDir, `${name}.png`), Buffer.from(d.data, 'base64'));
        shots[name] = d.data;
        report.shots.push({ name, ...c });
    };
    const setLook = (look) => ev(page, `const m = await import('/src/ui/components/drawer/itemInfoLook.js'); m.setItemInfoLook(${JSON.stringify(look)});`);

    const orb = await rectOf('#bank-bubble-target button');
    await page.click(orb.x + orb.width / 2, orb.y + orb.height / 2);
    await sleep(1200);
    report.bankOpen = await ev(page, `return !!document.querySelector('[data-item-drawer]');`);
    // Every item the shots need, in sight in the open tab.
    report.tiles = await ev(page, `return ${JSON.stringify(ITEMS.map(i => i.id))}.map(id => !!document.querySelector('button[data-bank-item="' + id + '"]'));`);

    for (const look of LOOKS) {
        await setLook(look);
        await sleep(300);
        for (const item of ITEMS) {
            const key = `${look || 'today'}_${item.id.replace(/^item_/, '')}`;
            // The drawer: pick the item, then photograph the whole drawer.
            await ev(page, `document.querySelector('button[data-bank-item="${item.id}"]')?.click();`);
            await sleep(500);
            await page.mouse('mouseMoved', W - 5, 5);
            await sleep(400);
            const drawer = await rectOf('[data-item-drawer]');
            await grab(drawer, `drawer_${key}`);
            // The tooltip: rest the pointer on the tile.
            const tile = await rectOf(`button[data-bank-item="${item.id}"]`);
            await page.mouse('mouseMoved', tile.x + tile.width / 2 - 2, tile.y + tile.height / 2 - 2);
            await sleep(200);
            await page.mouse('mouseMoved', tile.x + tile.width / 2, tile.y + tile.height / 2);
            await sleep(1100);
            const tip = await rectOf('[data-tooltip]');
            if (tip) await grab({ x: tip.x - 6, y: tip.y - 6, width: tip.width + 12, height: tip.height + 12 }, `tip_${key}`);
            else report.shots.push({ name: `tip_${key}`, missing: true });
            await page.mouse('mouseMoved', W - 5, 5);
            await sleep(300);
        }
    }

    // The hero's panel open over the drawer: today's foot and the prototype's (look A).
    await ev(page, `document.querySelector('button[data-bank-item="item_copper_sword"]')?.click();`);
    await sleep(400);
    const heroAt = await ev(page, `
        const dock = document.querySelector('[data-bottom-hero-dock]');
        const el = dock?.querySelector('[data-dock-hero], button, [role="button"]');
        if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 };`);
    report.heroAt = heroAt;
    if (heroAt) {
        await page.click(heroAt.x, heroAt.y);
        await sleep(1200);
        report.heroPanel = await rectOf('[data-hero-panel-body]');
        for (const look of [null, 'A']) {
            await setLook(look);
            await sleep(500);
            report[`coverPad_${look || 'today'}`] = await ev(page, `const f = document.querySelector('[data-item-drawer] footer'); return f ? getComputedStyle(f).marginBottom : null;`);
            const drawer = await rectOf('[data-item-drawer]');
            await grab({ x: drawer.x, y: 0, width: Math.min(W - drawer.x, drawer.width + 260), height: H }, `cover_${look || 'today'}`);
        }
    }

    // Compose the two pages in a blank tab.
    const compose = async (file, title, sub, rows, cols) => {
        const data = { title, sub, rows, cols, shots };
        await page.navigate('about:blank');
        const size = await ev(page, `
            const d = ${JSON.stringify(data)};
            document.body.style.cssText = 'margin:0;background:#1b1712;color:#f2e6cf;font:16px system-ui,sans-serif;';
            const wrap = document.createElement('div'); wrap.style.cssText = 'display:inline-block;padding:24px 28px;';
            wrap.innerHTML = '<div style="font-size:30px;font-weight:700;color:#f0c050">' + d.title + '</div><div style="font-size:17px;margin:6px 0 18px;max-width:1500px;line-height:1.4">' + d.sub + '</div>';
            const grid = document.createElement('div');
            grid.style.cssText = 'display:grid;grid-template-columns:150px repeat(' + d.cols.length + ', max-content);gap:14px 22px;align-items:start;';
            grid.appendChild(document.createElement('div'));
            for (const c of d.cols) { const h = document.createElement('div'); h.innerHTML = c.label; h.style.cssText = 'font-size:20px;font-weight:700;color:#f0c050;line-height:1.25'; grid.appendChild(h); }
            for (const r of d.rows) {
                const l = document.createElement('div'); l.innerHTML = r.label; l.style.cssText = 'font-size:17px;font-weight:700;padding-top:8px;line-height:1.3'; grid.appendChild(l);
                for (const c of d.cols) {
                    const cell = document.createElement('div');
                    const b64 = d.shots[r.keys[c.id]];
                    cell.innerHTML = b64 ? '<img style="display:block;image-rendering:pixelated" src="data:image/png;base64,' + b64 + '">' : '<div style="color:#a99">(no shot)</div>';
                    grid.appendChild(cell);
                }
            }
            wrap.appendChild(grid); document.body.appendChild(wrap);
            await Promise.all([...document.images].map(i => i.decode().catch(() => null)));
            const r = wrap.getBoundingClientRect(); return { w: Math.ceil(r.width), h: Math.ceil(r.height) };`);
        await page.setViewport(size.w, Math.min(size.h, 16000));
        await sleep(300);
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 }, captureBeyondViewport: true });
        writeFileSync(path.join(here, file), Buffer.from(d.data, 'base64'));
        report[file] = size;
    };
    const cols = LOOKS.map(l => ({ id: l || 'today', label: lookName(l) + (l ? '' : ' (for comparison)') }));
    const label = (it) => `${it.what}<br><span style="font-weight:400;color:#c9b99a">${it.id.replace(/^item_/, '').replace(/_/g, ' ')} ×${it.count}</span>`;
    await compose('tooltips.png', 'Item tooltip: hovering an item in the Bank',
        'Each row is one item; each column a look. A: plain lines, the coin and number last. B: the coin and number in the title row, the type word as a small heading, thin rules between parts. C: the item’s picture beside its name, the Used in lines softer, effect lines marked, the coin and number on a foot line at the right. All three drop the tags line, the effect’s own name, “Click for details” and the explanation line. Effect lines are shown as today’s sentence maker writes them (it is being rewritten separately).',
        ITEMS.map(it => ({ label: label(it), keys: Object.fromEntries(LOOKS.map(l => [l || 'today', `tip_${l || 'today'}_${it.id.replace(/^item_/, '')}`])) })), cols);
    const coverRow = { label: 'The hero’s panel open over the drawer<br><span style="font-weight:400;color:#c9b99a">copper sword</span>', keys: { today: 'cover_today', A: 'cover_A' } };
    await compose('drawers.png', 'Item drawer: clicking an item in the Bank',
        'The drawer shows the same parts as the tooltip under the big picture (the name is in the drawer’s header), then the item’s details (a weapon’s stats, its description), then Use, Sell and Lifetime Collected at the foot. The tag pills are gone. The last row: with a hero’s panel open, today it covers the foot; the new layout lifts the foot above it (the same in every look).',
        [...ITEMS.map(it => ({ label: label(it), keys: Object.fromEntries(LOOKS.map(l => [l || 'today', `drawer_${l || 'today'}_${it.id.replace(/^item_/, '')}`])) })), coverRow], cols);
} catch (e) {
    report.error = String(e?.stack || e);
} finally {
    writeFileSync(path.join(here, 'report.json'), JSON.stringify({ ...report, shots: report.shots }, null, 2));
    console.log(JSON.stringify({ ...report, shots: report.shots.length }, null, 2));
    await chrome.close();
    await server.close();
}
