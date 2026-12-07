// node lh_capture.mjs [url]
// Brief 1160 P4 (T-912, T-922): floor loot on hover, what a Token works toward, bubbles kept clear,
// in the running game. A new guild; on its mat a pile of loot (hovered: outline, then its name, then
// left: it flies), a pile the full Bank refuses ("Bank full"), a Hideout set on a camp, a Laboratory
// set on a kind, a Foundation set on a building, a shrine set on a prayer (each rested on), and a
// callout said over a Token wearing its "Pick ..." bubble, a hover bubble coming up under a callout,
// and the drag marks of a carried hero over a Token wearing its "Pick ...". Writes the shots beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5401/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { shots: {} };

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
        const S = await import('/src/systems/board/SpriteLayer.js');
        const SR = await import('/src/systems/board/StationRecipe.js');
        const HO = await import('/src/systems/board/Hideouts.js');
        const LA = await import('/src/systems/board/Laboratories.js');
        const I = (await import('/src/systems/inventory/InventoryManager.js')).InventoryManager;
        const G = (await import('/src/state/GameState.js')).GameState;`;

    report.scene = await page.evaluate(`(async () => {
        ${mods}
        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        const all = Object.values(R.getAllTokenTypes());
        const spots = [];
        for (let r = 260; r <= 760; r += 100) for (let a = 9; a <= 15; a++) spots.push([Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.62)]);
        const free = (typeId, near = null) => {
            const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
            const tries = near ? [[110, 0], [-110, 0], [0, 110], [130, 60], [-130, 60], [0, -110], [150, -40], [-150, -40]].map(([dx, dy]) => ({ x: near.x + dx, y: near.y + dy }))
                : spots.map(([dx, dy]) => ({ x: hall.x + dx, y: hall.y + dy }));
            for (const p of tries) { const r = P.placeTokenAt(inst, p); if (r.success) return inst; }
            return null;
        };
        const out = { hall: hall.id };
        // A Hideout and a camp it may rob, the camp chosen.
        const hideoutDef = all.find(d => HO.isHideout(d));
        const campDef = all.find(d => d.spawner && !HO.isBossCampType(d.id) && HO.robbedEnemyOfType(d.id));
        const hideout = hideoutDef && free(hideoutDef.id);
        const camp = hideout && campDef && free(campDef.id, hideout);
        out.hideout = hideout?.id; out.camp = camp?.id; out.campType = campDef?.id;
        out.hideoutSet = !!(hideout && camp && HO.setTarget(hideout, camp.id));
        // A Laboratory with a vein beside it, the vein's kind chosen.
        const labDef = all.find(d => LA.isLaboratory(d));
        const lab = labDef && free(labDef.id);
        const vein = lab && free('token_copper_ore_vein', lab);
        const kind = lab ? LA.kindsInReach(lab)[0] : null;
        out.lab = lab?.id; out.kind = kind; out.labSet = !!(kind && LA.setStudyKind(lab, kind));
        // A Foundation with its first building chosen.
        const foundationDef = all.find(d => d.foundation && SR.poolFor(d).length);
        const foundation = foundationDef && free(foundationDef.id);
        if (foundation) SR.setSelectedRecipe(foundation, SR.poolFor(foundationDef)[0].id, foundationDef);
        out.foundation = foundation?.id; out.building = foundation ? SR.poolFor(foundationDef)[0].outputs?.[0]?.tokenId : null;
        // A shrine with its first prayer chosen.
        const shrineDef = all.find(d => SR.poolFor(d).some(r => r.skill === 'faith'));
        const shrine = shrineDef && free(shrineDef.id);
        const prayer = shrineDef ? SR.poolFor(shrineDef).find(r => r.skill === 'faith') : null;
        if (shrine) SR.setSelectedRecipe(shrine, prayer.id, shrineDef);
        out.shrine = shrine?.id; out.prayer = prayer?.id;
        // A station with nothing chosen: its "Pick Recipe" at rest, for the callout.
        const stationDef = all.find(d => !d.foundation && !HO.isHideout(d) && !LA.isLaboratory(d) && SR.poolFor(d).length && !SR.poolFor(d).some(r => r.skill === 'faith') && d.id.includes('workbench'))
            || all.find(d => !d.foundation && !HO.isHideout(d) && !LA.isLaboratory(d) && SR.poolFor(d).length > 1 && !SR.poolFor(d).some(r => r.skill === 'faith'));
        const station = stationDef && free(stationDef.id);
        out.station = station?.id; out.stationType = stationDef?.id;
        out.ok = !!(out.hideoutSet && out.labSet && foundation && shrine && station);
        return out;
    })()`);
    console.log('scene', JSON.stringify(report.scene));
    if (!report.scene?.ok) throw new Error('scene not set');
    const { hideout, lab, foundation, shrine, station, hall } = report.scene;
    await sleep(2500);

    const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    const box = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const tokenBox = async (id) => (await box(`[data-token-art][data-token-id="${id}"]`)) || box(`[data-token-id="${id}"]`);
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(800); };
    const hover = async (id) => {
        const b = await tokenBox(id);
        const p = await page.evaluate(`(() => {
            const b = ${JSON.stringify(b)};
            for (const fy of [0.5, 0.35, 0.6, 0.45, 0.25]) for (const fx of [0.5, 0.65, 0.35, 0.75, 0.25]) {
                const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
                if (document.elementFromPoint(x, y)?.closest('[data-token-id]')?.getAttribute('data-token-id') === '${id}') return { x, y };
            }
            return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height * 0.5) };
        })()`);
        await mouse(p.x, p.y);
        await sleep(1100);
    };
    const shot = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots[name] = c;
        console.log('shot', name);
    };
    const around = async (b, name, w = 420, h = 320) => {
        await shot({ x: b.x + b.width / 2 - w / 2, y: b.y + b.height / 2 - h / 2 - 40, width: w, height: h }, name);
    };

    await away();
    report.panelClosed = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.title || ''))); b?.click(); return !!b; })()`);
    await sleep(600);
    await shot({ x: 0, y: 0, width: W, height: H }, 'scene_full');

    // 1. What each works toward, rested on.
    for (const [what, id] of [['hideout', hideout], ['lab', lab], ['foundation', foundation], ['shrine', shrine]]) {
        await away();
        await hover(id);
        await around(await tokenBox(id), `toward_${what}`);
        report[what] = await page.evaluate(`document.querySelector('[data-token-speech="${id}"] [data-drop-bubble]')?.getAttribute('data-drop-bubble') ?? null`);
    }
    await away();

    // 2. Loot: hovered (outline at once), rested (its name), left (it flies).
    // Dropped on open ground: a Token under the pile would come up on the same hover.
    const drop = async (itemId, qty) => page.evaluate(`(async () => {
        ${mods}
        const hall = B.getTokenById('${hall}');
        const toks = B.tokens();
        let at = null;
        for (let r = 200; r <= 700 && !at; r += 60) for (let a = 0; a < 16 && !at; a++) {
            const p = { x: hall.x + Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), y: hall.y - Math.abs(Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.5)) };
            if (toks.every(t => Math.hypot(t.x - p.x, t.y - p.y) > 150) && S.getSprites().every(s => Math.hypot(s.x - p.x, s.y - p.y) > 120)) at = p;
        }
        const s = S.addSprite('item', ${JSON.stringify(itemId)}, ${qty}, { centre: at || { x: hall.x + 260, y: hall.y + 40 } });
        return s?.id ?? null;
    })()`);
    const lootId = await drop('item_copper_ore', 3);
    report.lootId = lootId;
    await sleep(2500);
    const lootBox = () => box(`[data-loot-id="${lootId}"]`);
    const lb = await lootBox();
    if (!lb) throw new Error('no loot drawn');
    await mouse(Math.round(lb.x + lb.width / 2), Math.round(lb.y + lb.height / 2));
    await sleep(120);
    await around(lb, 'loot_hover_outline', 260, 200);
    report.lootOutline = await page.evaluate(`document.querySelector('[data-loot-id="${lootId}"]')?.getAttribute('data-loot-hovered')`);
    report.lootNameEarly = await page.evaluate(`!!document.querySelector('[data-loot-id="${lootId}"] [data-loot-name]')`);
    await sleep(700);
    await around(lb, 'loot_hover_name', 260, 200);
    report.lootName = await page.evaluate(`document.querySelector('[data-loot-id="${lootId}"] [data-loot-name]')?.textContent ?? null`);
    report.stillOnFloor = !!(await lootBox());
    await away();
    await sleep(300);
    report.goneAfterLeave = !(await lootBox());

    // 3. The Bank full: a new kind of item has no slot.
    // A kind the Bank does not hold yet, and no slot left for it.
    const newKind = await page.evaluate(`(async () => {
        ${mods}
        const IR = await import('/src/config/registries/itemRegistry.js');
        G.state.inventory.maxSlots = Object.keys(G.state.inventory.items || {}).length;
        const held = new Set(Object.keys(G.state.inventory.items || {}));
        return Object.values(IR.getAllItems()).find(i => !held.has(i.id) && /ingot|bar$/.test(i.id) && I.refusalOf(i.id))?.id
            || Object.values(IR.getAllItems()).find(i => !held.has(i.id) && I.refusalOf(i.id))?.id;
    })()`);
    report.fullItem = newKind;
    const fullId = await drop(newKind, 2);
    report.fullId = fullId;
    await sleep(2500);
    const fb = await box(`[data-loot-id="${fullId}"]`);
    if (!fb) throw new Error('no full loot drawn');
    await mouse(Math.round(fb.x + fb.width / 2), Math.round(fb.y + fb.height / 2));
    await sleep(900);
    await around(fb, 'loot_bank_full', 300, 240);
    report.bankFull = await page.evaluate(`document.querySelector('[data-loot-bank-full]')?.textContent ?? null`);
    await away();
    await sleep(300);
    report.fullStays = !!(await box(`[data-loot-id="${fullId}"]`));

    // 4. A callout over a Token wearing its "Pick ..." bubble: above the bubble, not on it.
    await page.evaluate(`(async () => {
        const { EventBus } = await import('/src/systems/core/EventBus.js');
        const { BOARD_EVENTS } = await import('/src/systems/board/boardEvents.js');
        EventBus.publish(BOARD_EVENTS.EFFECT_FIRED, { instanceId: '${station}', title: 'Lucky Strike' });
    })()`);
    await sleep(350);
    await around(await tokenBox(station), 'callout_over_pick', 360, 300);
    report.callout = await page.evaluate(`(() => {
        const pick = document.querySelector('[data-token-speech="${station}"]')?.getBoundingClientRect();
        const c = document.querySelector('[data-callout]')?.getBoundingClientRect();
        return pick && c ? { pickTop: pick.top, calloutBottom: c.bottom, clear: c.bottom <= pick.top } : { pick: !!pick, callout: !!c };
    })()`);
    // 5. A hover bubble coming up under a callout already showing lifts it.
    await away();
    await sleep(2600);
    const vein = await page.evaluate(`(async () => {
        ${mods}
        const hall = B.getTokenById('${hall}');
        const toks = B.tokens();
        const inst = B.createTokenInstance('token_copper_ore_vein', R.tokenStartingUses('token_copper_ore_vein'));
        for (let r = 220; r <= 760; r += 60) for (let a = 0; a < 16; a++) {
            const p = { x: hall.x + Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), y: hall.y - Math.abs(Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.5)) - 60 };
            if (toks.some(t => Math.hypot(t.x - p.x, t.y - p.y) < 220)) continue;
            if (P.placeTokenAt(inst, p).success) return inst.id;
        }
        return null;
    })()`);
    if (!vein) throw new Error('no spot for the vein');
    await sleep(1200);
    const fire = (id) => page.evaluate(`(async () => {
        const { EventBus } = await import('/src/systems/core/EventBus.js');
        const { BOARD_EVENTS } = await import('/src/systems/board/boardEvents.js');
        EventBus.publish(BOARD_EVENTS.EFFECT_FIRED, { instanceId: '${id}', title: 'Lucky Strike' });
    })()`);
    const calloutVsSpeech = (id) => page.evaluate(`(() => {
        const s = document.querySelector('[data-token-speech="${id}"]')?.getBoundingClientRect();
        const c = document.querySelector('[data-callout="Lucky Strike"]')?.getBoundingClientRect();
        return { calloutBottom: c ? c.bottom : null, speechTop: s ? s.top : null, clear: !!(c && (!s || c.bottom <= s.top)) };
    })()`);
    await fire(vein);
    await sleep(250);
    const vb = await tokenBox(vein);
    report.beforeHover = await calloutVsSpeech(vein);
    await around(vb, 'callout_before_hover', 360, 320);
    await hover(vein);
    report.afterHover = await calloutVsSpeech(vein);
    await around(vb, 'callout_lifted_by_hover', 360, 320);
    await away();

    // 6. The drag marks over a Token wearing its "Pick ..." bubble: a hero carried onto the station.
    await sleep(2600);
    const heroEl = await box('[data-board-hero]');
    const sb = await tokenBox(station);
    report.drag = { hero: !!heroEl };
    if (heroEl) {
        const hx = Math.round(heroEl.x + heroEl.width / 2), hy = Math.round(heroEl.y + heroEl.height * 0.6);
        const tx = Math.round(sb.x + sb.width / 2), ty = Math.round(sb.y + sb.height * 0.55);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx, y: hy, button: 'none' });
        await sleep(100);
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hx, y: hy, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 20; i++) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(hx + (tx - hx) * i / 20), y: Math.round(hy + (ty - hy) * i / 20), button: 'left', buttons: 1 });
            await sleep(40);
        }
        await sleep(900);
        report.drag = await page.evaluate(`(() => {
            const s = document.querySelector('[data-token-speech="${station}"]')?.getBoundingClientRect();
            const m = document.querySelector('[data-order-aim="${station}"] > div')?.getBoundingClientRect();
            return { marksBottom: m ? m.bottom : null, speechTop: s ? s.top : null, clear: !!(m && s && m.bottom <= s.top) };
        })()`);
        await around(sb, 'drag_marks_over_pick', 360, 340);
        // Let go back where the hero was: no order given.
        for (let i = 19; i >= 0; i--) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(hx + (tx - hx) * i / 20), y: Math.round(hy + (ty - hy) * i / 20), button: 'left', buttons: 1 });
            await sleep(15);
        }
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hx, y: hy, button: 'left', clickCount: 1 });
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    await page.close();
} finally {
    writeFileSync(path.join(here, 'lh_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
