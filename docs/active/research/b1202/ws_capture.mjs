// node ws_capture.mjs <url>
// Brief 1130 S2: the work specials in the running game. No shipped item carries a special or a loot
// link yet (the content pack brings them), so this script alone registers fixture scrolls through the
// dev server's modules (no art: the placeholder icon) and, in memory only, a Refined by link on Copper
// Ore (recipe_copper_ingot). The first hero, Mining set to level 10 and given a Copper Pickaxe, works
// in turn, each on a fresh vein placed in open ground:
//   1. an Iron Ore Vein (level 20) without a scroll, then with a Scroll of Overreach (+10 Mining);
//   2. a Copper Ore Vein with a Scroll of Refine: Copper Ingots arrive;
//   3. a Copper Ore Vein with a Scroll of Golden Touch (+100%): coins arrive;
//   4. a Copper Ore Vein with a Scroll of Treasure Find (100% Mining) and a fixture Mining Chest: a chest
//      drops each cycle.
// Nothing on disk changes.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5647/'] = process.argv.slice(2);
const chrome = await launchChrome({ width: 1920, height: 1080 });
const report = [];
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1080, 1);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    const mouse = async (x, y, type = 'mouseMoved') => { await page.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, pointerType: 'mouse' }); };
    const shot = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    const run = (body) => page.evaluate(`(async () => { ${body} })()`, { awaitPromise: true });

    // The fixture scrolls and chest, the hero's Mining level, the veins.
    const setup = await run(`
        const items = await import('/src/config/registries/itemRegistry.js');
        const fx = await import('/src/config/registries/effectRegistry.js');
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const BoardState = await import('/src/systems/board/BoardState.js');
        const Placement = await import('/src/systems/board/Placement.js');
        const TileModifiers = await import('/src/systems/board/TileModifiers.js');
        const { tokenStartingUses } = await import('/src/config/registries/tokenRegistry.js');
        const { GameState } = await import('/src/state/GameState.js');
        const provides = (id, type, value) => ({ id, keyword: 'provides', payload: { type, bucket: 'flat', value, category: 'mining' }, to: { mode: 'all', value: '' }, target: null, when: null, upkeep: null, chargeDelta: 0 });
        const forCycle = (effectId) => ({ id: 'stm_ws_' + effectId, keyword: 'applies', when: { event: 'WORK_START', scope: 'self', skill: 'mining' }, target: { role: 'actor' },
            payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }, chargeDelta: 0, to: { mode: 'all', value: '' }, upkeep: null });
        const specials = { reach: ['OVERREACH', 10, 'Overreach'], refine: ['REFINE', 1, 'Refine'], gold: ['GOLDEN_TOUCH', 100, 'Golden Touch'], find: ['TREASURE_FIND', 100, 'Treasure Find'] };
        const library = {};
        const scrolls = {};
        for (const [key, [type, value, name]] of Object.entries(specials)) {
            library['effect_ws_' + key] = { id: 'effect_ws_' + key, name, statements: [provides('stm_ws_p_' + key, type, value)] };
            library['effect_ws_scroll_' + key] = { id: 'effect_ws_scroll_' + key, name: 'Scroll of ' + name, statements: [forCycle('effect_ws_' + key)] };
            scrolls['item_ws_scroll_' + key] = { id: 'item_ws_scroll_' + key, name: 'Scroll of ' + name, type: 'scroll', equipSlot: 'scroll', tags: ['Scroll'], stackable: true, effects: [{ effectId: 'effect_ws_scroll_' + key, scale: 1 }] };
        }
        fx.registerEffects(library);
        items.registerItems({
            ...scrolls,
            item_ws_mining_chest: { id: 'item_ws_mining_chest', name: 'Mining Chest', type: 'material', tags: ['Material'], stackable: true, description: '',
                chest: { skill: 'mining', entries: [{ itemId: 'item_quartz', weight: 1, minQty: 1, maxQty: 2 }] } }
        });
        for (const id of Object.keys(scrolls)) InventoryManager.addItem(id, 5);
        const hero = GameState.state.heroes[0];
        hero.skills.mining = { ...(hero.skills.mining || { xp: 0 }), level: 10 };
        const EquipmentManager = await import('/src/systems/equipment/EquipmentManager.js');
        InventoryManager.addItem('item_copper_pickaxe', 1);
        const pickaxe = EquipmentManager.equipItem(hero.id, 'item_copper_pickaxe');
        const spots = { iron: { x: 880, y: 230 }, refine: { x: 1130, y: 230 }, gold: { x: 880, y: 400 }, find: { x: 1250, y: 330 } };
        const placed = {};
        for (const [key, at] of Object.entries(spots)) {
            const typeId = key === 'iron' ? 'token_iron_ore_vein' : 'token_copper_ore_vein';
            const t = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
            const r = Placement.placeTokenAt(t, at);
            placed[key] = { id: t.id, typeId, x: t.x, y: t.y, placed: r?.success !== false };
        }
        TileModifiers.rebuildAll();
        const { EventBus } = await import('/src/systems/core/EventBus.js');
        const { BOARD_EVENTS } = await import('/src/systems/board/boardEvents.js');
        window.__wsCycles = [];
        EventBus.subscribe(BOARD_EVENTS.CYCLE_COMPLETE, (p) => window.__wsCycles.push({ instanceId: p.instanceId, produced: [...(p.produced || [])] }));
        return { heroId: hero.id, name: hero.name, heroes: GameState.state.heroes.length, mining: hero.skills.mining.level, pickaxe, equipment: hero.equipment, placed };
    `);
    report.push({ setup });
    console.log(JSON.stringify(setup));

    const state = () => run(`
        const BoardState = await import('/src/systems/board/BoardState.js');
        const Flags = await import('/src/systems/board/Flags.js');
        const SpriteLayer = await import('/src/systems/board/SpriteLayer.js');
        const hero = window.GameState.state.heroes[0];
        const on = (id) => SpriteLayer.countOnBoard(id);
        return { status: Flags.statusOf(hero.id), works: BoardState.workTokenOf(hero.id), scroll: hero.equipment.find(i => i && i.startsWith('item_ws_scroll_')) || null,
            drinkCycles: hero.drinkCycles || null, mining: hero.skills.mining,
            onBoard: { copperOre: on('item_copper_ore'), ironOre: on('item_iron_ore'), copperIngot: on('item_copper_ingot'), coins: on('item_coins'), chest: on('item_ws_mining_chest') },
            coins: window.GameState.state.progress?.coins ?? null };
    `);
    // Order the hero to a Token, carrying `scroll` (null: none), the floor's loot collected first.
    const scene = (tokenId, scroll) => run(`
        const EquipmentManager = await import('/src/systems/equipment/EquipmentManager.js');
        const Orders = await import('/src/systems/board/Orders.js');
        const BoardState = await import('/src/systems/board/BoardState.js');
        const SpriteLayer = await import('/src/systems/board/SpriteLayer.js');
        SpriteLayer.collectAll();
        const hero = window.GameState.state.heroes[0];
        const slot = hero.equipment.findIndex(i => i && i.startsWith('item_ws_scroll_'));
        if (slot >= 0) hero.equipment[slot] = null;
        const equipped = ${JSON.stringify(scroll)} ? EquipmentManager.equipItem(hero.id, ${JSON.stringify(scroll)}) : null;
        const t = BoardState.getTokenById(${JSON.stringify(tokenId)});
        const order = Orders.orderAt(hero.id, { x: t.x, y: t.y });
        return { equipped, order: order && { success: order.success, reason: order.reason ?? null } };
    `);
    // Play game time at once: the tick handlers, 100 ms at a time, until `n` cycles finish at Token `id` (or `ms` pass).
    const until = (id, n, ms) => run(`
        const start = window.__wsCycles.filter(c => c.instanceId === ${JSON.stringify(id)}).length;
        for (let i = 0; i < ${Math.round(ms / 100)}; i++) {
            window.Game.GameLoop.runHandlers(100);
            if (window.__wsCycles.filter(c => c.instanceId === ${JSON.stringify(id)}).length - start >= ${n}) break;
        }
        return window.__wsCycles.filter(c => c.instanceId === ${JSON.stringify(id)}).slice(start).map(c => c.produced);
    `);
    const P = setup.placed;

    // 1. Overreach: a level-10 hero and a level-20 node, refused without the scroll, worked with it.
    report.push({ overreachWithout: await scene(P.iron.id, null) });
    await until(P.iron.id, 1, 10000);
    await sleep(1200);
    report.push({ overreachWithoutState: await state() });
    await shot('ws_01_overreach_without_scroll.png');
    report.push({ overreachWith: await scene(P.iron.id, 'item_ws_scroll_reach') });
    report.push({ overreachCycles: await until(P.iron.id, 1, 60000) });
    await until(P.iron.id, 99, 1500);
    await sleep(1200);
    report.push({ overreachWithState: await state() });
    await shot('ws_02_overreach_working_level20_node.png');
    // The scroll in the hero drawer, hovered: its lines.
    const scrollSlot = await page.evaluate(`(() => { const s = [...document.querySelectorAll('[data-equip-slot]')].find(e => e.querySelector('[data-slot-kind="scroll"]')); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    if (scrollSlot) {
        await mouse(scrollSlot.x + scrollSlot.w / 2, scrollSlot.y + scrollSlot.h / 2);
        await sleep(800);
        report.push({ scrollTip: await page.evaluate(`(() => { const t = document.querySelector('[data-tip-layer]'); return t ? t.textContent : null; })()`) });
        await shot('ws_02b_overreach_scroll_lines.png');
        await mouse(960, 300);
    }

    // 2. Refine: Copper Ore arrives as Copper Ingots (Copper Ore Refined by recipe_copper_ingot, in memory only).
    report.push({ refineLink: await run(`
        const items = await import('/src/config/registries/itemRegistry.js');
        items.registerItems({ item_copper_ore: { ...items.getItem('item_copper_ore'), refinedBy: 'recipe_copper_ingot' } });
        return items.getItem('item_copper_ore').refinedBy;
    `) });
    report.push({ refine: await scene(P.refine.id, 'item_ws_scroll_refine') });
    report.push({ refineCycles: await until(P.refine.id, 6, 90000) });
    await sleep(1200);
    report.push({ refineState: await state() });
    await shot('ws_03_refine_copper_ingots.png');

    // 3. Golden Touch: the ore comes as coins, twice its Coin worth.
    report.push({ gold: await scene(P.gold.id, 'item_ws_scroll_gold') });
    report.push({ goldCycles: await until(P.gold.id, 6, 90000) });
    await sleep(1200);
    report.push({ goldState: await state() });
    await shot('ws_04_golden_touch_coins.png');

    // 4. Treasure Find: a Mining Chest drops each cycle.
    report.push({ find: await scene(P.find.id, 'item_ws_scroll_find') });
    report.push({ findCycles: await until(P.find.id, 3, 90000) });
    await sleep(1200);
    report.push({ findState: await state() });
    await shot('ws_05_treasure_chest_dropped.png');
    await mouse(960, 540);
} finally {
    await chrome.close();
}
const out = JSON.stringify(report, null, 1);
writeFileSync(path.join(here, 'ws_report.json'), out);
console.log(out);
