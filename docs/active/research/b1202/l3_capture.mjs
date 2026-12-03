// node l3_capture.mjs <url> [outDir]
// The node lifecycle as the player sees it: a copper vein worked (its count going down), spent and
// recharging (card strip and the mat's countdown), an Oak Stump regrowing, a fishing spot's leave
// timer. Scenes are set from the page; nothing on disk changes.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));

const [url = 'http://localhost:5391/', out = here] = process.argv.slice(2);
const W = 1600;
const H = 1000;
const chrome = await launchChrome({ width: W, height: H });
const report = {};
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clicked = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true; })()`);
    if (!clicked) throw new Error('no New Game button');
    await sleep(2000);
    await page.evaluate(`(() => {
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();
    })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(3000);
    // Limes's welcome: closed, so it covers nothing.
    for (let i = 0; i < 3; i++) {
        await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE'); b?.click(); })()`);
        await sleep(500);
    }

    const grab = async (clip, name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 } });
        writeFileSync(path.join(out, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const close = () => page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
    const open = async (id) => {
        await close();
        await sleep(300);
        const r = await page.evaluate(`(() => {
            const el = document.querySelector('[data-token-id="${id}"]');
            if (!el) return null;
            const b = el.getBoundingClientRect();
            return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        })()`);
        if (!r) return;
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
            await page.send('Input.dispatchMouseEvent', { type, x: r.x, y: r.y, button: type === 'mouseMoved' ? 'none' : 'right', clickCount: 1 });
            await sleep(60);
        }
        await sleep(900);
    };
    const cardShot = async (name) => {
        const info = await page.evaluate(`(() => {
            const c = document.querySelector('[data-token-card]');
            if (!c) return null;
            const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
            return {
                frame: box(c.parentElement || c),
                charges: c.querySelector('[data-card-charges]')?.textContent ?? null,
                strips: [...c.querySelectorAll('[data-card-strip]')].map(s => ({ kind: s.getAttribute('data-card-strip'), state: s.getAttribute('data-card-strip-state'), text: s.textContent }))
            };
        })()`);
        report[name] = info;
        console.log(name, JSON.stringify(info));
        if (info?.frame) await grab({ x: info.frame.x - 12, y: info.frame.y - 12, width: info.frame.width + 24, height: info.frame.height + 24 }, name);
    };
    const matShot = async (id, name) => {
        await close();
        await sleep(400);
        const info = await page.evaluate(`(() => {
            const el = document.querySelector('[data-token-id="${id}"]');
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height,
                timer: document.querySelector('[data-node-timer-time="${id}"]')?.textContent ?? null,
                fill: document.querySelector('[data-node-timer="${id}"]')?.getAttribute('data-work-bar-fill') ?? null,
                work: !!document.querySelector('[data-work-bar="${id}"]') };
        })()`);
        report[name] = info;
        console.log(name, JSON.stringify(info));
        if (info) {
            const cx = info.x + info.width / 2;
            const cy = info.y + info.height / 2;
            await grab({ x: cx - 160, y: cy - 140, width: 320, height: 300 }, name);
        }
    };
    const mods = `const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const O = await import('/src/systems/board/Orders.js');
        const C = await import('/src/systems/board/Charges.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const G = (await import('/src/state/GameState.js')).GameState;`;

    // A copper vein beside the camp, with a hero sent to work it.
    report.vein = await page.evaluate(`(async () => {
        ${mods}
        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        const inst = B.createTokenInstance('token_copper_ore_vein', R.tokenStartingUses('token_copper_ore_vein'));
        let placed = null;
        for (const [dx, dy] of [[260, 160], [-260, 160], [260, -160], [-260, -160], [380, 0], [-380, 0], [0, 300]]) {
            const r = P.placeTokenAt(inst, { x: hall.x + dx, y: hall.y + dy });
            if (r.success) { placed = { x: inst.x, y: inst.y }; break; }
        }
        if (!placed) return { ok: false };
        const heroes = (G.state.heroes || []).map(h => h.id);
        let sent = null;
        const I = (await import('/src/systems/inventory/InventoryManager.js')).InventoryManager;
        const E = await import('/src/systems/equipment/EquipmentManager.js');
        for (const id of heroes) {
            I.addItem('item_copper_pickaxe', 1);
            const eq = E.equipItem(id, 'item_copper_pickaxe');
            if (!eq?.success) E.equipItem(id, 'item_copper_pickaxe', 'hand2');
            const r = O.orderAt(id, { x: inst.x, y: inst.y });
            if (r.success) { sent = id; break; }
            sent = 'refused: ' + r.reason;
        }
        return { ok: true, id: inst.id, uses: inst.usesRemaining, sent, heroes, bodies: [...B.heroBodies()].map(([h]) => h) };
    })()`);
    console.log('vein', report.vein);
    if (!report.vein?.ok) throw new Error('vein not placed');
    const veinId = report.vein.id;
    const uses = () => page.evaluate(`(async () => { ${mods} return B.getTokenById('${veinId}')?.usesRemaining ?? null; })()`);
    // Wait until the hero has worked it once.
    for (let i = 0; i < 60 && (await uses()) === report.vein.uses; i++) await sleep(500);
    await open(veinId);
    await cardShot('l3_vein_worked_a');
    for (let i = 0; i < 40 && (await uses()) === report.l3_vein_worked_a?.charges?.split(' ')[0] * 1; i++) await sleep(500);
    await sleep(400);
    await cardShot('l3_vein_worked_b');
    await matShot(veinId, 'l3_vein_worked_mat');
    // Spent: let the hero finish it (or finish it here if no hero could).
    for (let i = 0; i < 60 && (await uses()) > 0; i++) await sleep(500);
    if ((await uses()) > 0) await page.evaluate(`(async () => { ${mods} const v = B.getTokenById('${veinId}'); C.applyDelta(v, -v.usesRemaining); })()`);
    await sleep(3500);
    await open(veinId);
    await cardShot('l3_vein_refreshing_card');
    await matShot(veinId, 'l3_vein_refreshing_mat');

    // A felled Oak Tree of the starting Forest: its Stump regrowing.
    report.stump = await page.evaluate(`(async () => {
        ${mods}
        const list = [...B.tokens()];
        const forest = list.find(t => t.typeId === 'token_oak_forest');
        const tree = list.find(t => t.typeId === 'token_oak_tree' && (!forest || t.tether === forest.id)) || list.find(t => t.typeId === 'token_oak_tree');
        if (!tree) return { ok: false };
        C.applyDelta(tree, -tree.usesRemaining);
        return { ok: true, treeId: tree.id };
    })()`);
    await sleep(2500);
    const stumpId = await page.evaluate(`(async () => { ${mods} return [...B.tokens()].find(t => t.typeId === 'token_oak_stump')?.id || null; })()`);
    console.log('stump', report.stump, stumpId);
    if (stumpId) {
        await sleep(3000);
        await open(stumpId);
        await cardShot('l3_stump_regrowing_card');
        await matShot(stumpId, 'l3_stump_regrowing_mat');
    }

    // A fishing spot, landed as the clock would land one (on water), else put down by hand.
    report.spot = await page.evaluate(`(async () => {
        ${mods}
        const F = await import('/src/systems/board/FishingSpots.js');
        let landed = null;
        try { landed = F.landNow('token_fishing_spot'); } catch (e) { landed = { error: String(e) }; }
        const spot = [...B.tokens()].find(t => t.typeId === 'token_fishing_spot');
        if (spot) return { ok: true, id: spot.id, how: 'landNow' };
        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        const inst = B.createTokenInstance('token_fishing_spot', null);
        for (const [dx, dy] of [[-300, 260], [300, 260], [0, -320], [-420, -200], [420, -200]]) {
            const r = P.placeTokenAt(inst, { x: hall.x + dx, y: hall.y + dy }, { force: true });
            if (r.success) return { ok: true, id: inst.id, how: 'placed', landed };
        }
        return { ok: false, landed };
    })()`);
    console.log('spot', report.spot);
    if (report.spot?.ok) {
        await sleep(2500);
        await open(report.spot.id);
        await cardShot('l3_spot_leaving_card');
        await matShot(report.spot.id, 'l3_spot_leaving_mat');
    }
    await close();
} finally {
    writeFileSync(path.join(out, 'l3_report.json'), JSON.stringify(report, null, 2));
    await chrome.close();
}
