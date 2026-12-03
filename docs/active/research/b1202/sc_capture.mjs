// node sc_capture.mjs <url>
// Brief 1130 S1: the Scroll slot in the running game. No shipped item is a scroll yet (the content
// pack brings them), so this script alone registers a fixture scroll through the dev server's
// modules: a Scroll of Forestry (XP in Forestry for the cycle, no art: the placeholder icon). The
// first hero carries it beside a shipped drink (Water) and works a Forestry node; the shots are the
// hero bar's equip bubble, the hero drawer's loadout, the slot's hover before and after cycles, and a
// second scroll refused.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5537/'] = process.argv.slice(2);
const chrome = await launchChrome({ width: 1920, height: 1080 });
const report = [];
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1080, 1);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    const mouse = async (x, y, type = 'mouseMoved') => { await page.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, pointerType: 'mouse' }); };
    const rect = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const shot = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, name), Buffer.from(d.data, 'base64'));
    };
    const run = (body) => page.evaluate(`(async () => { ${body} })()`, { awaitPromise: true });

    // The fixture scroll, the Bank's stock, the loadout and the order, through the dev modules.
    const setup = await run(`
        const items = await import('/src/config/registries/itemRegistry.js');
        const fx = await import('/src/config/registries/effectRegistry.js');
        const { InventoryManager } = await import('/src/systems/inventory/InventoryManager.js');
        const EquipmentManager = await import('/src/systems/equipment/EquipmentManager.js');
        const { equipOrAnnounce } = await import('/src/ui/components/dock/dockEquip.js');
        const BoardState = await import('/src/systems/board/BoardState.js');
        const Orders = await import('/src/systems/board/Orders.js');
        const { getTokenType } = await import('/src/config/registries/tokenRegistry.js');
        const { GameState } = await import('/src/state/GameState.js');
        const forCycle = (effectId) => ({ id: 'stm_sc_' + effectId, keyword: 'applies', when: { event: 'WORK_START', scope: 'self', skill: 'forestry' }, target: { role: 'actor' },
            payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }, chargeDelta: 0, to: { mode: 'all', value: '' }, upkeep: null });
        fx.registerEffects({
            effect_sc_studious: { id: 'effect_sc_studious', name: 'Studious', statements: [{ id: 'stm_sc_xp', keyword: 'provides', payload: { type: 'XP_BONUS', bucket: 'percentage', value: 0.5 }, to: { mode: 'all', value: '' }, target: null, when: null, upkeep: null, chargeDelta: 0 }] },
            effect_sc_scroll_forestry: { id: 'effect_sc_scroll_forestry', name: 'Scroll of Forestry', statements: [forCycle('effect_sc_studious')] }
        });
        items.registerItems({
            item_sc_scroll_forestry: { id: 'item_sc_scroll_forestry', name: 'Scroll of Forestry', type: 'scroll', equipSlot: 'scroll', tags: ['Scroll'], stackable: true, effects: [{ effectId: 'effect_sc_scroll_forestry', scale: 1 }] },
            item_sc_scroll_mining: { id: 'item_sc_scroll_mining', name: 'Scroll of Mining', type: 'scroll', equipSlot: 'scroll', tags: ['Scroll'], stackable: true }
        });
        InventoryManager.addItem('item_water', 6);
        InventoryManager.addItem('item_sc_scroll_forestry', 5);
        InventoryManager.addItem('item_sc_scroll_mining', 3);
        InventoryManager.addItem('item_copper_woodaxe', 1);
        const hero = GameState.state.heroes[0];
        const axe = EquipmentManager.equipItem(hero.id, 'item_copper_woodaxe');
        const drink = equipOrAnnounce(EquipmentManager, hero.id, 'item_water', null, null);
        const scroll = equipOrAnnounce(EquipmentManager, hero.id, 'item_sc_scroll_forestry', null, null);
        const node = BoardState.tokens().find(t => getTokenType(t.typeId)?.config?.skill === 'forestry');
        const order = node ? Orders.orderAt(hero.id, { x: node.x, y: node.y }) : null;
        return { heroId: hero.id, name: hero.name, axe: axe.success, drink, scroll, node: node ? node.typeId : null, order: order && { success: order.success, reason: order.reason }, equipment: hero.equipment };
    `);
    report.push({ setup });
    console.log(JSON.stringify(setup));
    await sleep(600);
    await shot('sc_01_bar_equipped_bubble.png');

    // Open the hero drawer from the bar.
    const figure = await rect(`[data-dock-hero="${setup.heroId}"]`);
    await mouse(figure.x + figure.w / 2, figure.y + figure.h - 20, 'mousePressed');
    await mouse(figure.x + figure.w / 2, figure.y + figure.h - 20, 'mouseReleased');
    await sleep(1500);
    const kinds = await page.evaluate(`[...document.querySelectorAll('[data-slot-kind]')].map(n => n.getAttribute('data-slot-kind'))`);
    report.push({ drawerMarks: kinds });
    await mouse(1000, 200);
    await sleep(400);
    await shot('sc_02_drawer_scroll_beside_drink.png');

    const hoverScroll = async (file) => {
        const slot = await page.evaluate(`(() => { const s = [...document.querySelectorAll('[data-equip-slot]')].find(e => e.querySelector('[data-slot-kind="scroll"]')); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
        await mouse(1000, 200);
        await sleep(300);
        await mouse(slot.x + slot.w / 2, slot.y + slot.h / 2);
        await sleep(700);
        const tip = await page.evaluate(`(() => { const t = document.querySelector('[data-tip-layer]'); return t ? t.textContent : null; })()`);
        const left = await page.evaluate(`window.GameState.state.heroes[0].drinkCycles || null`);
        const bank = await page.evaluate(`window.GameState.state.inventory.items.item_sc_scroll_forestry?.quantity ?? 0`);
        const xp = await page.evaluate(`window.GameState.state.heroes[0].skills.forestry?.xp ?? null`);
        report.push({ file, tip, drinkCycles: left, scrollsInBank: bank, forestryXp: xp });
        await shot(file);
    };

    // Let the hero walk there and work a few cycles.
    await page.waitFor(`!!(window.GameState.state.heroes[0].drinkCycles || {}).item_sc_scroll_forestry`, { timeoutMs: 120000, what: 'the first cycle with the scroll' });
    await sleep(500);
    await hoverScroll('sc_03_hover_scroll_after_first_cycle.png');
    await page.waitFor(`((window.GameState.state.heroes[0].drinkCycles || {}).item_sc_scroll_forestry || 99) <= ${await page.evaluate('(window.GameState.state.heroes[0].drinkCycles || {}).item_sc_scroll_forestry')} - 3`, { timeoutMs: 180000 });
    await sleep(500);
    await hoverScroll('sc_04_hover_scroll_after_more_cycles.png');

    // A second scroll, dropped on the bar's hero: refused, said in the bar's bubble.
    await mouse(1000, 200);
    const refused = await run(`
        const EquipmentManager = await import('/src/systems/equipment/EquipmentManager.js');
        const { equipOrAnnounce } = await import('/src/ui/components/dock/dockEquip.js');
        const hero = window.GameState.state.heroes[0];
        return equipOrAnnounce(EquipmentManager, hero.id, 'item_sc_scroll_mining', null, null);
    `);
    report.push({ secondScrollEquipped: refused, bubble: await page.evaluate(`(() => { const b = document.querySelector('[data-dock-equip-bubble]'); return b ? b.textContent : null; })()`) });
    await sleep(400);
    await shot('sc_05_bar_second_scroll_refused.png');
} finally {
    await chrome.close();
}
console.log(JSON.stringify(report, null, 1));
