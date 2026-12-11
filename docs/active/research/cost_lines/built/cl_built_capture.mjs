// The built cost lines in the running game, shot at 1:1: node cl_built_capture.mjs <url> <label> [places]
// A new game in a throwaway headless Chrome. In memory only (nothing on disk): items given, hero
// levels set, one frontier place's price rewritten to a mix of met and unmet rows with a long name
// and a large amount. Places: atlas, card, hall, shop, recipe (comma list, default all).
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5743/', label = 'after', which = 'atlas,card,hall,shop,recipe'] = process.argv.slice(2);
const places = new Set(which.split(','));
const W = 1920;
const H = 1080;

const chrome = await launchChrome({ width: W, height: H });
const report = {};
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H, 1);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clickText = (t) => page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(t)})); if (!b) return false; b.click(); return true; })()`);
    await clickText('NEW GAME');
    await sleep(2000);
    await clickText('BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await clickText('CLOSE');
    await sleep(800);

    const run = (body) => page.evaluate(`(async () => { ${body} })()`, { awaitPromise: true });
    const box = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const clickSel = async (sel) => {
        const b = await box(sel);
        if (!b) throw new Error(`nothing at ${sel}`);
        await page.click(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
        return b;
    };
    const rightClickSel = async (sel) => {
        const b = await box(sel);
        if (!b) throw new Error(`nothing at ${sel}`);
        const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2);
        await page.mouse('mouseMoved', x, y);
        await page.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
        await page.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
    };
    const away = async () => { await page.mouse('mouseMoved', W - 5, H - 5); await sleep(500); };
    const shot = async (name, sel, pad = 6) => {
        const b = await box(sel);
        if (!b) throw new Error(`no ${sel} to shoot`);
        const clip = { x: Math.max(0, Math.floor(b.x) - pad), y: Math.max(0, Math.floor(b.y) - pad), width: Math.ceil(b.width) + 2 * pad, height: Math.min(H, Math.ceil(b.height) + 2 * pad), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
        return clip;
    };
    const hoverSel = async (sel) => {
        const b = await box(sel);
        if (!b) return;
        await page.mouse('mouseMoved', Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
        await sleep(700);
    };
    const tipText = () => page.evaluate(`(() => { const t = document.querySelector('[data-tip-layer]'); return t ? t.textContent : null; })()`);
    // Overflow check: any bar or under-line whose content is wider than itself, or a name cut short.
    const fit = (scope) => page.evaluate(`(() => [...document.querySelectorAll(${JSON.stringify(scope)} + ' [data-cost-line]')].map(l => {
        const bar = l.querySelector('[data-item-bar]'); const under = l.querySelector('[data-cost-under]');
        const name = l.querySelector('[data-item-bar-name]');
        const lb = l.getBoundingClientRect();
        return { line: l.getAttribute('data-cost-item') || l.getAttribute('data-cost-skill'), w: Math.round(lb.width), barH: Math.round(bar.getBoundingClientRect().height),
            barOverflows: bar.scrollWidth > bar.clientWidth + 1, underOverflows: under ? under.scrollWidth > under.clientWidth + 1 : null,
            underLines: under ? Math.round(under.getBoundingClientRect().height / parseFloat(getComputedStyle(under).lineHeight || '14')) : null,
            nameLines: Math.round(name.getBoundingClientRect().height / parseFloat(getComputedStyle(name).lineHeight)) };
    }))()`);

    await run(`
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const { GameState } = await import('/src/state/GameState.js');
        InventoryManager.addItem('item_copper_ore', 8);
        InventoryManager.addItem('item_oak_plank', 3);
        InventoryManager.addItem('item_adamantine_prospecting_map', 1034);
        const hero = GameState.state.heroes[0];
        hero.skills.mining = { ...(hero.skills.mining || { xp: 0 }), level: 15 };
        return true;
    `);

    if (places.has('atlas')) {
        const cellId = await run(`
            const World = await import('/src/systems/world/World.js');
            const w = World.currentWorld();
            const states = World.cellStatesNow(w);
            const cell = w.cells.find(c => states.get(c.id) === 'frontier' && c.requires);
            cell.requires = { items: [{ itemId: 'item_copper_ore', qty: 5 }, { itemId: 'item_oak_plank', qty: 12 }, { itemId: 'item_adamantine_prospecting_map', qty: 1250 }],
                skills: [{ skill: 'mining', level: 12 }, { skill: 'smithing', level: 20 }] };
            return cell.id;
        `);
        report.atlasCell = cellId;
        await clickSel('#atlas-bubble-target button');
        await sleep(2500);
        await page.waitFor(`!!document.querySelector('[data-world-cell="${cellId}"]')`, { timeoutMs: 30000 });
        await clickSel(`[data-world-cell="${cellId}"]`);
        await sleep(1500);
        await page.evaluate(`document.querySelector('[data-world-price]').scrollIntoView({ block: 'center' })`);
        await sleep(600);
        await away();
        report.atlasShot = await shot(`${label}_atlas_price_1to1.png`, '[data-world-price]', 10);
        report.atlasFit = await fit('[data-world-price]');
        await hoverSel('[data-world-price-item="item_adamantine_prospecting_map"] [data-cost-under]');
        report.atlasUnderTip = await tipText();
        await hoverSel('[data-world-price-item="item_adamantine_prospecting_map"] [data-item-bar]');
        report.atlasBarTip = (await tipText())?.slice(0, 80);
        await shot(`${label}_atlas_price_hover_1to1.png`, '[data-world-price]', 10);
        await away();
        await page.key('Escape');
        await sleep(600);
        await page.key('Escape');
        await sleep(1000);
    }

    // A station running a three-ingredient recipe, set up in open ground: its card's Requires.
    let station = null;
    if (places.has('card') || places.has('recipe')) {
        station = await run(`
            const { TOKENS } = await import('/src/config/registries/tokenRegistry.js');
            const StationRecipe = await import('/src/systems/board/StationRecipe.js');
            const { getRecipe } = await import('/src/config/registries/recipePoolRegistry.js');
            const BoardState = await import('/src/systems/board/BoardState.js');
            const Placement = await import('/src/systems/board/Placement.js');
            const TileModifiers = await import('/src/systems/board/TileModifiers.js');
            const { tokenStartingUses } = await import('/src/config/registries/tokenRegistry.js');
            const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
            let found = null;
            for (const def of Object.values(TOKENS)) {
                const pool = StationRecipe.poolFor(def) || [];
                const r = pool.map(x => (typeof x === 'string' ? getRecipe(x) : x)).find(r => r && r.id === 'recipe_plain_stew');
                if (r) { found = { def, r }; break; }
            }
            if (!found) return null;
            const t = BoardState.createTokenInstance(found.def.id, tokenStartingUses(found.def.id));
            const placed = Placement.placeTokenAt(t, { x: 900, y: 420 });
            StationRecipe.setSelectedRecipe(t, found.r.id, found.def);
            TileModifiers.rebuildAll();
            InventoryManager.addItem('item_carrot', 12345);
            InventoryManager.addItem('item_water', 1);
            InventoryManager.addItem('item_raw_shrimp', 2500);
            return { id: t.id, typeId: found.def.id, recipe: found.r.id, inputs: found.r.inputs, placed: placed?.success !== false, x: t.x, y: t.y };
        `);
        report.station = station;
        await sleep(1500);
    }
    if (places.has('card') && station) {
        await rightClickSel(`[data-token-id="${station.id}"]`);
        await sleep(1500);
        await away();
        await page.evaluate(`document.querySelector('[data-card-block="requires"]')?.scrollIntoView({ block: 'center' })`);
        await sleep(500);
        report.cardShot = await shot(`${label}_token_card_requires_1to1.png`, '[data-token-card]', 4);
        report.cardFit = await fit('[data-card-block="requires"]');
        await hoverSel('[data-card-block="requires"] [data-cost-line] [data-cost-under]');
        report.cardUnderTip = await tipText();
        await away();
        if (!places.has('recipe')) { await page.key('Escape'); await sleep(800); }
    }
    if (places.has('recipe') && station) {
        if (!(await box('[data-token-card]'))) { await rightClickSel(`[data-token-id="${station.id}"]`); await sleep(1500); }
        await clickSel('[data-card-change-recipe]');
        await sleep(1200);
        const row = await box('[data-recipe-row="recipe_plain_stew"]');
        if (row) { await clickSel('[data-recipe-row="recipe_plain_stew"]'); await sleep(800); }
        await away();
        report.recipeShot = await shot(`${label}_recipe_card_panel_1to1.png`, '[data-token-card]', 4);
        report.recipeFit = await fit('[data-recipe-panel]');
        // A locked recipe: the level line unmet.
        const locked = await page.evaluate(`(() => { const e = document.querySelector('[data-recipe-locked]'); return e ? e.getAttribute('data-recipe-row') : null; })()`);
        report.recipeLocked = locked;
        if (locked) {
            await page.evaluate(`document.querySelector('[data-recipe-locked]').scrollIntoView({ block: 'center' })`);
            await sleep(300);
            await clickSel(`[data-recipe-row="${locked}"]`);
            await sleep(800);
            await away();
            await shot(`${label}_recipe_card_locked_1to1.png`, '[data-token-card]', 4);
            report.recipeLockedFit = await fit('[data-recipe-panel]');
        }
        await page.key('Escape');
        await sleep(600);
        await page.key('Escape');
        await sleep(800);
    }
    if (places.has('hall')) {
        await clickSel('#guild-bubble-target button');
        await sleep(2000);
        const star = await page.evaluate(`(() => { const b = document.querySelector('[data-hall-node][data-node-state="buyable"]'); return b ? b.getAttribute('data-hall-node') : null; })()`);
        report.hallStar = star;
        await clickSel(`[data-hall-node="${star}"]`);
        await sleep(1500);
        await run(`
            const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
            const { GuildUpgradeManager } = await import('/src/systems/progression/GuildUpgradeManager.js');
            const first = GuildUpgradeManager.getRanksCost(${JSON.stringify(star)}, 1).find(p => !p.coins);
            if (first) InventoryManager.addItem(first.itemId, first.quantity + 1500);
            return first || null;
        `);
        await sleep(800);
        // A later rank, then the total over every rank to it while Upgrade is hovered.
        const deep = await page.evaluate(`(() => { const r = [...document.querySelectorAll('[data-rank-row]')]; return r.length ? r[r.length - 1].getAttribute('data-rank-row') : null; })()`);
        if (deep) { await clickSel(`[data-rank-row="${deep}"]`); await sleep(800); }
        await away();
        report.hallShot = await shot(`${label}_guild_hall_upgrade_1to1.png`, '[data-hall-drawer]', 0);
        await hoverSel('[data-upgrade-hover]');
        report.hallTotal = await shot(`${label}_guild_hall_upgrade_total_1to1.png`, '[data-hall-drawer]', 0);
        report.hallFit = await fit('[data-hall-drawer]');
        await away();
        await page.key('Escape');
        await sleep(600);
        await page.key('Escape');
        await sleep(800);
    }
    if (places.has('shop')) {
        await clickSel('#shop-bubble-target button');
        await sleep(2000);
        await away();
        report.shopShot = await shot(`${label}_shop_cards_1to1.png`, '[data-shop-drawer]', 0);
        report.shopCard = await box('[data-shop-row]');
    }
    if (page.consoleErrors.length) report.pageErrors = page.consoleErrors;
} finally {
    writeFileSync(path.join(here, `${label}_report.json`), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 1));
    await chrome.close();
}
