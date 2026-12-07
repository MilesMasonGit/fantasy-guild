// node it_capture.mjs <url>
// Brief 1170 O4 in the running game (headless Chrome, a throwaway profile, a new guild): the full
// item tooltip on a hero's drink slot (cycles left), a card's Loot row, a Shop price, the fight
// window and a recipe list; a new game's Encyclopedia with every chip on; an unfought enemy's card
// and the fight window it opens. PNGs and a report beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5398/'] = process.argv.slice(2);
const W = 1920;
const H = 1017;
const report = { shots: [], checks: {} };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clickText = (text, ends = false) => page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => { const t = b.textContent.trim().toUpperCase(); return ${ends} ? t.endsWith('${text}') : t === '${text}'; }); b?.click(); return !!b; })()`);
    await clickText('NEW GAME');
    await sleep(2000);
    await clickText('BEGIN', true);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await clickText('CLOSE');
    await sleep(800);

    const rectOf = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const moveTo = async (sel) => {
        const r = await rectOf(sel);
        if (!r) return null;
        const x = Math.round(r.x + Math.min(r.w / 2, 20));
        const y = Math.round(r.y + r.h / 2);
        await page.mouse('mouseMoved', x - 3, y - 3);
        await page.mouse('mouseMoved', x, y);
        await sleep(700);
        return r;
    };
    const away = () => page.mouse('mouseMoved', W - 10, H - 10);
    // A clip round the hovered element and the tooltip together.
    const shoot = async (name, sels, pad = 16) => {
        const rects = (await Promise.all(sels.map(rectOf))).filter(Boolean);
        if (!rects.length) { console.log('nothing to shoot for', name); return; }
        const x0 = Math.max(0, Math.min(...rects.map(r => r.x)) - pad);
        const y0 = Math.max(0, Math.min(...rects.map(r => r.y)) - pad);
        const x1 = Math.min(W, Math.max(...rects.map(r => r.x + r.w)) + pad);
        const y1 = Math.min(H, Math.max(...rects.map(r => r.y + r.h)) + pad);
        const clip = { x: Math.round(x0), y: Math.round(y0), width: Math.round(x1 - x0), height: Math.round(y1 - y0), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };
    const tipText = () => page.evaluate(`document.querySelector('[data-item-tip-layer]')?.textContent ?? null`);
    const tipItem = () => page.evaluate(`document.querySelector('[data-item-tip-layer]')?.getAttribute('data-item-tip-layer') ?? null`);

    // 1. A new game's Encyclopedia: every chip on lists the whole book.
    report.checks.encyclopedia = await page.evaluate(`(async () => {
        const L = await import('/src/ui/components/encyclopedia/encyclopediaLink.js');
        L.openEncyclopedia();
        await new Promise(r => setTimeout(r, 1200));
        for (const c of document.querySelectorAll('[data-codex-chip]')) c.click();
        await new Promise(r => setTimeout(r, 800));
        const M = await import('/src/ui/components/encyclopedia/encyclopediaModel.js');
        const book = M.encyclopedia();
        const total = Object.values(book.byKind).reduce((n, l) => n + l.length, 0);
        const rows = document.querySelectorAll('[data-codex-list] [data-codex-row]').length;
        return { rows, total, collectedItems: Object.keys(window.GameState.state.collection.discoveredItems || {}).length, hidden: document.body.textContent.includes('???') };
    })()`);
    console.log('encyclopedia', report.checks.encyclopedia);
    {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, '1_encyclopedia_new_game.png'), Buffer.from(d.data, 'base64'));
        report.shots.push('1_encyclopedia_new_game');
    }
    await page.key('Escape', 'Escape', 27);
    await sleep(800);
    await page.evaluate(`(() => { document.querySelector('[data-codex-close]')?.click(); })()`);
    await sleep(800);

    // 2. A hero's drink slot with cycles left: Limeade equipped, a dose under way, the hero drawer open.
    report.checks.slotSetup = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        Q.giveAndSay('item_limeade', 5);
        Q.giveAndSay('item_elixir_of_valor', 3);
        const hero = window.GameState.state.heroes[0];
        const E = window.Game.EquipmentManager;
        const a = E.equipItem(hero.id, 'item_limeade');
        const b = E.equipItem(hero.id, 'item_elixir_of_valor');
        hero.drinkCycles = { ...(hero.drinkCycles || {}), item_limeade: 4 };
        hero.elixirFights = { ...(hero.elixirFights || {}), item_elixir_of_valor: 6 };
        window.Game.EventBus.publish('hero_updated', { heroId: hero.id });
        document.querySelector('[data-dock-hero="' + hero.id + '"]')?.click();
        return { heroId: hero.id, drink: !!a, elixir: !!b, equipment: hero.equipment };
    })()`);
    console.log('slot setup', report.checks.slotSetup);
    await sleep(1500);
    const drinkSlot = await page.evaluate(`(() => { const e = document.querySelector('[data-equip-slot][data-item-tip="item_limeade"]'); return e ? e.getAttribute('data-equip-slot') : null; })()`);
    if (drinkSlot != null) {
        await moveTo(`[data-equip-slot="${drinkSlot}"][data-item-tip="item_limeade"]`);
        report.checks.drinkSlot = { item: await tipItem(), text: await tipText() };
        await shoot('2_hero_drink_slot', [`[data-equip-slot="${drinkSlot}"][data-item-tip="item_limeade"]`, '[data-item-tip-layer]']);
    } else console.log('no drink slot');
    await away();
    await page.key('Escape', 'Escape', 27);
    await sleep(800);

    // 3. An unfought Wolf (an enemy with kinds): its card (kinds shown, Fight stats button), its Loot row's tooltip, the window it opens.
    report.checks.goblin = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        const placed = Q.devPlaceToken('token_wolf');
        return { id: placed?.instance?.id, fought: !!window.GameState.state.collection.discoveredEnemies?.token_wolf };
    })()`);
    await sleep(1200);
    {
        const r = await rectOf(`[data-token-id="${report.checks.goblin.id}"]`);
        const x = Math.round(r.x + r.w / 2);
        const y = Math.round(r.y + r.h / 2);
        await page.mouse('mouseMoved', x, y);
        await page.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
        await page.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
        await sleep(1500);
    }
    report.checks.card = await page.evaluate(`(() => ({
        kinds: document.querySelector('[data-card-kinds]')?.textContent ?? null,
        button: !!document.querySelector('[data-card-fight-stats]'),
        loot: [...document.querySelectorAll('[data-card-block="drops"] [data-item-bar]')].map(e => e.getAttribute('data-item-tip'))
    }))()`);
    console.log('card', report.checks.card);
    await away();
    await sleep(500);
    await shoot('3_unfought_enemy_card', ['[data-token-card]', '[data-card-block="name"]', '[data-card-block="stats"]', '[data-card-block="drops"]']);
    await moveTo('[data-card-block="drops"] [data-item-bar]');
    report.checks.lootRow = { item: await tipItem(), text: await tipText() };
    await shoot('4_card_loot_row', ['[data-card-block="drops"] [data-item-bar]', '[data-item-tip-layer]']);
    await away();
    {
        const r = await rectOf('[data-card-fight-stats]');
        if (r) await page.click(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2));
        await sleep(1500);
    }
    report.checks.inspect = await page.evaluate(`(() => { const p = document.querySelector('[data-fight-inspect]'); return p ? {
        typeId: p.getAttribute('data-fight-inspect'), title: p.querySelector('[data-fight-title]')?.textContent,
        hero: !!p.querySelector('[data-fight-fighter="hero"]'), log: !!p.querySelector('[data-fight-log-toggle]'),
        kinds: [...p.querySelectorAll('[data-fight-kind]')].map(e => e.textContent)
    } : null; })()`);
    console.log('inspect', report.checks.inspect);
    await shoot('5_enemy_inspection_panel', ['[data-fight-inspect]']);
    await page.evaluate(`(() => { document.querySelector('[data-fight-inspect] [data-fight-close]')?.click(); })()`);
    await sleep(600);

    // 4. The fight window: the hero fights the Wolf with an Elixir of Valor; hover the elixir.
    report.checks.fight = await page.evaluate(`(async () => {
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        const W = await import('/src/ui/components/combat/fightWatch.js');
        const P = await import('/src/ui/components/combat/fightPanelStore.js');
        const Q = await import('/src/ui/dev/qaTools.js');
        Q.levelAllHeroes(10);
        Q.healEveryone();
        const heroId = window.GameState.state.heroes[0].id;
        // One drink at a time, elixirs included: the Limeade comes off for the elixir.
        const E = window.Game.EquipmentManager;
        const hero = window.GameState.state.heroes[0];
        const drinkSlot = Object.keys(hero.equipment || {}).find(k => hero.equipment[k] === 'item_limeade');
        const off = drinkSlot != null ? E.unequipItem(heroId, drinkSlot) : null;
        const on = E.equipItem(heroId, 'item_elixir_of_valor');
        F.orderToken(heroId, B.getTokenById('${report.checks.goblin.id}'));
        W.startFightWatch();
        for (let i = 0; i < 1500 && !W.fightsOf(heroId).current; i++) window.Game.GameLoop.runHandlers(50);
        P.openFightPanel(heroId, null, 1);
        return { heroId, off, on, equipment: hero.equipment, fighting: !!W.fightsOf(heroId).current };
    })()`);
    console.log('fight', report.checks.fight);
    await sleep(1500);
    if (await rectOf('[data-fight-elixir]')) {
        await moveTo('[data-fight-elixir]');
        report.checks.elixir = { item: await tipItem(), text: await tipText() };
        await shoot('6_fight_window_elixir', ['[data-fight-panel]', '[data-item-tip-layer]']);
    } else console.log('no elixir chip in the fight window');
    await away();
    await page.evaluate(`(async () => { const P = await import('/src/ui/components/combat/fightPanelStore.js'); P.closeFightPanel(); })()`);
    await sleep(600);

    // 5. A Shop price.
    {
        // A real click on the Shop bubble's button, as a player would.
        const r = await rectOf('#shop-bubble-target button') || await rectOf('#shop-bubble-target');
        if (r) await page.click(Math.round(r.x + r.w / 2), Math.round(r.y + r.h / 2));
        await sleep(2000);
    }
    if (await rectOf('[data-shop-pill]')) {
        await moveTo('[data-shop-pill]');
        report.checks.shopPill = { item: await tipItem(), text: await tipText() };
        await shoot('7_shop_price', ['[data-shop-pill]', '[data-item-tip-layer]'], 40);
    } else console.log('no shop pill', await page.evaluate(`(() => ({ bubble: !!document.getElementById('shop-bubble-target'), tag: document.getElementById('shop-bubble-target')?.outerHTML.slice(0, 200), shop: document.querySelector('[data-shop-drawer]')?.getAttribute('data-shop-drawer-state'), rows: document.querySelectorAll('[data-shop-item]').length, more: !!document.querySelector('[data-shop-more]') }))()`));
    await away();
    await page.key('Escape', 'Escape', 27);
    await sleep(800);

    // 6. A recipe list: a cooking station with nothing chosen opens on its list.
    report.checks.station = await page.evaluate(`(async () => {
        const R = await import('/src/config/registries/tokenRegistry.js');
        const S = await import('/src/systems/board/StationRecipe.js');
        const st = await import('/src/systems/effects/statements.js');
        const def = Object.values(R.getAllTokenTypes()).find(d => st.stationSkillOf(d) === 'cooking' && S.poolFor(d).length > 3);
        const Q = await import('/src/ui/dev/qaTools.js');
        const placed = def ? Q.devPlaceToken(def.id) : null;
        Q.giveAndSay('item_wheat', 3);
        return { typeId: def?.id ?? null, id: placed?.instance?.id ?? null };
    })()`);
    console.log('station', report.checks.station);
    await sleep(1200);
    if (report.checks.station.id) {
        const r = await rectOf(`[data-token-id="${report.checks.station.id}"]`);
        const x = Math.round(r.x + r.w / 2);
        const y = Math.round(r.y + r.h / 2);
        await page.mouse('mouseMoved', x, y);
        await page.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
        await page.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
        await sleep(1500);
        if (!(await rectOf('[data-recipe-input]'))) {
            await page.evaluate(`(() => { document.querySelector('[data-card-change-recipe], [data-card-recipe-change]')?.click(); })()`);
            await sleep(1200);
        }
        report.checks.recipeList = await page.evaluate(`(() => ({
            rows: document.querySelectorAll('[data-recipe-id]').length,
            locked: [...document.querySelectorAll('[data-recipe-locked]')].map(e => e.textContent)
        }))()`);
        if (await rectOf('[data-recipe-input]')) {
            await moveTo('[data-recipe-input]');
            report.checks.recipeInput = { item: await tipItem(), text: await tipText() };
            await shoot('8_recipe_list_ingredient', ['[data-recipe-input]', '[data-item-tip-layer]', '[data-recipe-id]'], 24);
        } else console.log('no recipe input');
        await away();
        await sleep(400);
        if (await rectOf('[data-recipe-locked]')) await shoot('9_recipe_list_locked_rows', ['[data-recipe-locked]', '[data-recipe-id]'], 24);
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'it_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
