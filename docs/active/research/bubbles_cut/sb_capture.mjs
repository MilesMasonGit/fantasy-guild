// node sb_capture.mjs [url]
// Brief 1210 Q1 and Q7 (T-941, T-947) in the running game: the speech bubbles cut to the owner's
// keep list, and no reach ring on a Foundation. A new guild with five heroes on a busy mat: a miner
// working a vein, a fighter on an enemy, one sent to bare ground (idle), a smith on a station short
// of its input (the stuck Token), a fisher at a water above them. Then each kept bubble once, and a
// hovered Foundation beside a hovered work camp. Writes the shots and sb_report.json beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5410/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { shots: {}, said: {} };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(3000);
    for (let i = 0; i < 3; i++) {
        await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
        await sleep(500);
    }

    const mods = `const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const SR = await import('/src/systems/board/StationRecipe.js');
        const IR = await import('/src/config/registries/itemRegistry.js');
        const TK = await import('/src/config/registries/toolKinds.js');
        const TC = await import('/src/config/registries/tokenConstants.js');
        const HM = await import('/src/systems/hero/HeroManager.js');
        const EM = await import('/src/systems/equipment/EquipmentManager.js');
        const FI = await import('/src/systems/board/Fishing.js');
        const I = (await import('/src/systems/inventory/InventoryManager.js')).InventoryManager;
        const G = (await import('/src/state/GameState.js')).GameState;
        const Game = window.Game;`;

    const place = `const list0 = [...B.tokens()];
        const hall = list0.find(t => t.typeId === 'token_guild_hall') || list0[0];
        const spots = [];
        for (let r = 260; r <= 1000; r += 60) for (let a = 0; a < 28; a++) spots.push([Math.round(Math.cos(a / 28 * 2 * Math.PI) * r), Math.round(Math.sin(a / 28 * 2 * Math.PI) * r * 0.5)]);
        const free = (typeId, gap = 190) => {
            const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
            for (const [dx, dy] of spots) {
                const p = { x: hall.x + dx, y: hall.y + dy };
                if (B.tokens().some(t => Math.hypot(t.x - p.x, t.y - p.y) < gap)) continue;
                if (P.placeTokenAt(inst, p).success) return inst;
            }
            return null;
        };`;

    report.scene = await page.evaluate(`(async () => {
        ${mods}
        ${place}
        const out = {};
        if (G.progress) G.progress.rosterLimit = Math.max(5, G.progress.rosterLimit || 0);
        while (G.heroes.length < 5) { if (!HM.createHero({}, true)) break; }
        await new Promise(r => setTimeout(r, 1500));
        const heroes = G.heroes.slice(0, 5);
        out.heroes = heroes.map(h => ({ id: h.id, name: h.name }));
        const lv = (h, skill, level) => { h.skills[skill] = { ...(h.skills[skill] || {}), level, xp: 0 }; };
        const [miner, fighter, idler, smith, fisher] = heroes;
        for (const h of heroes) h.equipment = (h.equipment || []).map(id => (id && TK.toolOf(IR.getItem(id)) ? null : id));
        lv(miner, 'mining', 30); lv(fisher, 'fishing', 1);
        for (const s of ['melee', 'defence', 'hitpoints']) lv(fighter, s, 40);
        const all = Object.values(R.getAllTokenTypes());
        const pick = TK.toolItemFor({ kind: 'pickaxe', minTier: 1 }, IR.getAllItems());
        I.addItem(pick, 2);
        out.equipMiner = EM.equipItem(miner.id, pick).success;
        const rod = TK.toolItemFor({ kind: 'fishing_rod', minTier: 1 }, IR.getAllItems());
        if (rod) { I.addItem(rod, 2); out.equipFisher = EM.equipItem(fisher.id, rod).success; }

        // The miner on a copper vein.
        const vein = free('token_copper_ore_vein');
        out.vein = vein?.id;
        if (vein) Game.Orders.orderAt(miner.id, { x: vein.x, y: vein.y });
        // The fighter on a weak enemy.
        const enemyDef = all.filter(d => d.enemy && !d.spawner && !TC.campOf(d)).sort((a, b) => (a.enemy?.level || a.level || 0) - (b.enemy?.level || b.level || 0))[0];
        const enemy = enemyDef && free(enemyDef.id);
        out.enemy = enemy?.id; out.enemyType = enemyDef?.id;
        if (enemy) Game.Orders.orderAt(fighter.id, { x: enemy.x, y: enemy.y });
        // The idler on bare ground.
        out.idleSpot = { x: hall.x - 520, y: hall.y + 330 };
        Game.Orders.orderAt(idler.id, out.idleSpot);
        // The smith on a station whose recipe needs an input the Bank lacks: the stuck Token.
        const order = (d) => (SR.workConfigOf(d, null)?.skill === 'smithing' ? 0 : 1);
        for (const d of [...all].sort((a, b) => order(a) - order(b))) {
            if (d.foundation || !SR.workConfigOf(d, null)?.skill || d.needsTool || d.spawner || TC.fieldOf(d) != null || TC.campOf(d)) continue;
            const recipe = SR.poolFor(d).find(r => (r.levelRequirement || 1) <= 1 && (r.inputs || []).length > 0);
            if (!recipe) continue;
            const inst = free(d.id);
            if (!inst) continue;
            if (!SR.setSelectedRecipe(inst, recipe.id, d)) { P.removePlacedToken?.(inst.id); continue; }
            lv(smith, SR.workConfigOf(d, null).skill, 10);
            out.station = inst.id; out.stationType = d.id; out.recipe = recipe.id;
            Game.Orders.orderAt(smith.id, { x: inst.x, y: inst.y });
            break;
        }
        // The fisher at a water whose fish are above Fishing 1.
        for (const d of all.filter(d => TC.campOf(d) == null && d.config?.skill === 'fishing' && !d.foundation)) {
            const inst = free(d.id);
            if (!inst) continue;
            if (FI.levelNeededOf(d, fisher.id, inst)) { out.water = inst.id; out.waterType = d.id; out.waterLevel = FI.levelNeededOf(d, fisher.id, inst); Game.Orders.orderAt(fisher.id, { x: inst.x, y: inst.y }); break; }
            Game.BoardPlacement.removePlacedToken(inst.id);
        }
        for (let i = 0; i < 80; i++) Game.GameLoop.runHandlers(100);
        out.ok = !!(vein && enemy && out.station);
        return out;
    })()`);
    console.log('scene', JSON.stringify(report.scene));
    if (!report.scene?.ok) throw new Error('scene not set');
    await sleep(2500);

    const shot = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots[name] = c;
        console.log('shot', name);
    };
    const full = (name) => shot({ x: 0, y: 0, width: W, height: H }, name);
    const box = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const tokenBox = async (id) => (await box(`[data-token-art][data-token-id="${id}"]`)) || box(`[data-token-id="${id}"]`);
    const around = async (id, name, pad = 220) => {
        const b = await tokenBox(id);
        if (!b) return full(name);
        return shot({ x: b.x - pad, y: b.y - pad, width: b.width + 2 * pad, height: b.height + pad + 80 }, name);
    };
    const said = () => page.evaluate(`(() => ({
        hero: [...document.querySelectorAll('[data-hero-bubble]')].map(e => e.getAttribute('data-hero-bubble') + '=' + e.textContent.trim()),
        callouts: [...document.querySelectorAll('[data-callout]')].map(e => e.textContent.trim()),
        reasons: [...document.querySelectorAll('[data-problem-mark]')].map(e => e.textContent.trim()),
        rings: document.querySelectorAll('[data-near-ring]').length
    }))()`);
    const run = (ms) => page.evaluate(`(() => { for (let i = 0; i < ${Math.round(ms / 100)}; i++) window.Game.GameLoop.runHandlers(100); })()`);
    const pub = (expr) => page.evaluate(`(async () => { ${mods} ${expr} })()`);
    const away = async () => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W - 20, y: 20, button: 'none' }); await sleep(300); };

    const esc = async () => {
        for (let i = 0; i < 2; i++) {
            await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
            await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
            await sleep(250);
        }
    };
    await esc();
    await away();
    // 1. The busy mat: working, fighting, idle, stuck.
    report.said.busy = await said();
    await full('1_busy_mat');

    const { vein, enemy, station, heroes } = report.scene;
    const [miner, fighter] = heroes.map(h => h.id);

    // 2. A fight's lines: a status on the hero, a status on the enemy.
    await pub(`const E = (await import('/src/systems/core/engineEvents.js')).ENGINE_EVENTS;
        const { EFFECTS } = await import('/src/config/registries/effectRegistry.js');
        const statuses = Object.entries(EFFECTS).filter(([, e]) => e?.status && e.name).map(([id]) => id);
        Game.EventBus.publish(E.STATUS_APPLIED, { targetType: 'hero', targetId: '${fighter}', statusId: statuses[0], stacks: 1 });
        Game.EventBus.publish(E.STATUS_APPLIED, { targetType: 'enemy', targetId: '${enemy}', statusId: statuses[1] || statuses[0], stacks: 1 });`);
    await sleep(200);
    report.said.fight = await said();
    await around(enemy, '2_fight_lines');

    // 3. Spawned {name}!: an enemy camp run until it spawns.
    report.spawn = await page.evaluate(`(async () => {
        ${mods}
        ${place}
        const BE = (await import('/src/systems/board/boardEvents.js')).BOARD_EVENTS;
        const all = Object.values(R.getAllTokenTypes());
        const camps = all.filter(d => d.spawner && (d.spawner.spawns || []).some(s => R.getTokenType(s.typeId)?.enemy));
        let seen = null;
        const off = Game.EventBus.subscribe(BE.TOKEN_SPAWNED, (p) => { if (p?.name && !seen) seen = p; });
        let campId = null;
        for (const d of camps) {
            const inst = free(d.id, 230);
            if (!inst) continue;
            campId = inst.id;
            for (let i = 0; i < 3000 && !seen; i++) Game.GameLoop.runHandlers(100);
            if (seen) break;
        }
        off();
        return { campId, seen };
    })()`);
    await sleep(1300);
    report.said.spawn = await said();
    if (report.spawn?.seen?.spawnerId) await around(report.spawn.seen.spawnerId, '3_spawned');

    // 4. {token} exhausted: the miner's vein run dry.
    report.rest = await page.evaluate(`(async () => {
        const BE = (await import('/src/systems/board/boardEvents.js')).BOARD_EVENTS;
        let rested = null;
        const off = window.Game.EventBus.subscribe(BE.TOKEN_RESTING, (p) => { if (!rested) rested = p; });
        for (let i = 0; i < 3000 && !rested; i++) window.Game.GameLoop.runHandlers(100);
        off();
        return rested && { instanceId: rested.instanceId, typeId: rested.typeId };
    })()`);
    await sleep(250);
    report.said.exhausted = await said();
    if (report.rest) await around(report.rest.instanceId, '4_exhausted');
    await sleep(2500);

    // 5. A Token's new name and "built", "Demolished", "Refunded", an effect's name, as the engine says them.
    await pub(`const BE = (await import('/src/systems/board/boardEvents.js')).BOARD_EVENTS;
        const E = (await import('/src/systems/core/engineEvents.js')).ENGINE_EVENTS;
        const st = B.getTokenById('${station}');
        const v = B.getTokenById('${vein}');
        Game.EventBus.publish(BE.TOKEN_TRANSFORMED, { instanceId: st.id, typeId: st.typeId, cause: 'build' });
        Game.EventBus.publish(BE.TOKEN_TRANSFORMED, { instanceId: v.id, typeId: v.typeId, cause: 'grow' });
        Game.EventBus.publish(BE.TOKEN_DEMOLISHED, { typeId: st.typeId, x: st.x + 260, y: st.y });
        Game.EventBus.publish(E.TOKEN_REFUNDED, { typeId: st.typeId, x: st.x - 260, y: st.y + 40, price: [{ itemId: 'item_oak_wood', quantity: 2 }] });
        Game.EventBus.publish(BE.EFFECT_FIRED, { instanceId: v.id, title: 'Bountiful' });`);
    await sleep(250);
    report.said.popups = await said();
    await full('5_popups');
    await sleep(2500);

    // 6. The equip lines on the hero bar: one equipped, one refused.
    report.equip = await page.evaluate(`(async () => {
        ${mods}
        const D = await import('/src/ui/components/dock/dockEquip.js');
        const items = IR.getAllItems();
        const list = Array.isArray(items) ? items : Object.values(items);
        const hat = list.find(i => i.equipSlot === 'hat' && !(i.requirements && Object.keys(i.requirements).length));
        const [a, b] = G.heroes;
        const V = await import('/src/systems/equipment/EquipmentValidator.js');
        const heavy = list.find(i => i.equipSlot && V.canHeroEquip(b.id, i.id).canEquip === false && V.canHeroEquip(b.id, i.id).need);
        if (hat) I.addItem(hat.id, 1);
        if (heavy) I.addItem(heavy.id, 1);
        const okA = hat ? D.equipOrAnnounce(EM, a.id, hat.id) : null;
        const okB = heavy ? D.equipOrAnnounce(EM, b.id, heavy.id) : null;
        return { hat: hat?.id, heavy: heavy?.id, okA, okB };
    })()`);
    await sleep(300);
    report.said.equip = await page.evaluate(`[...document.querySelectorAll('[data-equip-bubble], [data-dock-equip-bubble]')].map(e => e.textContent.trim())`);
    const dock = await box('[data-dock-hero]');
    await shot({ x: 0, y: Math.max(0, (dock?.y ?? H - 200) - 170), width: W, height: H - Math.max(0, (dock?.y ?? H - 200) - 170) }, '6_equip_lines');

    await esc();
    // 7. A hovered Foundation shows no ring; a hovered work camp still does.
    report.hover = await page.evaluate(`(async () => {
        ${mods}
        ${place}
        const all = Object.values(R.getAllTokenTypes());
        const fDef = all.find(d => d.foundation);
        const cDef = all.find(d => TC.campOf(d) && !d.spawner);
        const f = fDef && free(fDef.id, 260);
        const c = cDef && free(cDef.id, 260);
        return { foundation: f?.id, foundationType: fDef?.id, camp: c?.id, campType: cDef?.id };
    })()`);
    await sleep(800);
    const hoverOn = async (id) => {
        const b = await tokenBox(id);
        if (!b) return null;
        const x = Math.round(b.x + b.width / 2), y = Math.round(b.y + b.height / 2);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x - 3, y, button: 'none' });
        await sleep(60);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none' });
        await sleep(1200);
        return b;
    };
    if (report.hover.foundation) {
        await hoverOn(report.hover.foundation);
        report.said.hoverFoundation = await said();
        await around(report.hover.foundation, '7_foundation_hovered_no_ring', 260);
        await away();
    }
    if (report.hover.camp) {
        await hoverOn(report.hover.camp);
        report.said.hoverCamp = await said();
        await around(report.hover.camp, '8_camp_hovered_ring', 300);
        await away();
    }
    await full('9_mat_after');

    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    await page.close();
} finally {
    writeFileSync(path.join(here, 'sb_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
