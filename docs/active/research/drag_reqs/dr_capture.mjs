// node dr_capture.mjs [url]
// Brief 1210 Q4 (T-943, T-944): drag requirements in one place, in the running game. A new guild with
// three heroes (one a good miner with a pickaxe, one a weak miner with a pickaxe, one a good miner with
// no tool and little Smithing); on its mat a copper vein, a vein that asks a higher Mining level, and a
// station set on a recipe asking more than its Token does. Each hero is carried over a Token and held
// there past the 0.4 s rest. Writes the shots and dr_report.json beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5407/'] = process.argv.slice(2);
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
        const SR = await import('/src/systems/board/StationRecipe.js');
        const IR = await import('/src/config/registries/itemRegistry.js');
        const TK = await import('/src/config/registries/toolKinds.js');
        const HM = await import('/src/systems/hero/HeroManager.js');
        const EM = await import('/src/systems/equipment/EquipmentManager.js');
        const I = (await import('/src/systems/inventory/InventoryManager.js')).InventoryManager;
        const G = (await import('/src/state/GameState.js')).GameState;`;

    report.scene = await page.evaluate(`(async () => {
        ${mods}
        const out = {};
        if (G.progress) G.progress.rosterLimit = Math.max(3, G.progress.rosterLimit || 0);
        while (G.heroes.length < 3) { if (!HM.createHero({}, true)) break; }
        await new Promise(r => setTimeout(r, 1500));
        const heroes = G.heroes.slice(0, 3);
        out.heroes = heroes.map(h => ({ id: h.id, name: h.name }));
        const lv = (h, skill, level) => { h.skills[skill] = { ...(h.skills[skill] || {}), level, xp: 0 }; };
        const [good, weak, bare] = heroes;
        // Their own tools off first, so only the pickaxes given below count.
        for (const h of heroes) h.equipment = (h.equipment || []).map(id => (id && TK.toolOf(IR.getItem(id)) ? null : id));
        lv(good, 'mining', 60); lv(weak, 'mining', 4); lv(bare, 'mining', 60);
        lv(good, 'smithing', 30); lv(weak, 'smithing', 2); lv(bare, 'smithing', 3);
        const pick = TK.toolItemFor({ kind: 'pickaxe', minTier: 1 }, IR.getAllItems());
        out.pick = pick;
        I.addItem(pick, 4);
        out.equipGood = EM.equipItem(good.id, pick).success;
        out.equipWeak = EM.equipItem(weak.id, pick).success;

        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        out.hall = hall.id;
        const all = Object.values(R.getAllTokenTypes());
        const spots = [];
        for (let r = 280; r <= 900; r += 70) for (let a = 0; a < 24; a++) spots.push([Math.round(Math.cos(a / 24 * 2 * Math.PI) * r), -Math.abs(Math.round(Math.sin(a / 24 * 2 * Math.PI) * r * 0.55)) - 40]);
        const free = (typeId) => {
            const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
            for (const [dx, dy] of spots) {
                const p = { x: hall.x + dx, y: hall.y + dy };
                if (B.tokens().some(t => Math.hypot(t.x - p.x, t.y - p.y) < 210)) continue;
                if (P.placeTokenAt(inst, p).success) return inst;
            }
            return null;
        };
        const copper = free('token_copper_ore_vein');
        out.copper = copper?.id;
        const gatedDef = all.filter(d => d.needsTool?.kind === 'pickaxe' && (d.needsTool.minTier || 1) <= 1 && d.config?.skill === 'mining'
            && (d.config.skillRequired || 0) >= 10 && (d.config.skillRequired || 0) <= 55)
            .sort((a, b) => a.config.skillRequired - b.config.skillRequired)[0];
        const gated = gatedDef && free(gatedDef.id);
        out.gated = gated?.id; out.gatedType = gatedDef?.id; out.gatedLevel = gatedDef?.config?.skillRequired;
        // A station whose chosen recipe asks more than the Token itself, and more than the weak hero has.
        let station = null;
        out.candidates = 0;
        const TC = await import('/src/config/registries/tokenConstants.js');
        const order = (d) => (SR.workConfigOf(d, null)?.skill === 'smithing' ? 0 : 1);
        for (const d of [...all].sort((a, b) => order(a) - order(b))) {
            if (d.foundation || !SR.workConfigOf(d, null)?.skill || d.needsTool || d.spawner || TC.fieldOf(d) != null) continue;
            const pool = SR.poolFor(d);
            const recipe = pool.filter(r => (r.levelRequirement || 0) >= 10 && (r.levelRequirement || 0) > (SR.workConfigOf(d, null).skillRequired || 0))
                .sort((a, b) => a.levelRequirement - b.levelRequirement)[0];
            if (!recipe) continue;
            out.candidates++;
            const inst = free(d.id);
            if (!inst) { out.noRoom = (out.noRoom || 0) + 1; continue; }
            if (!SR.setSelectedRecipe(inst, recipe.id, d)) { out.noSet = (out.noSet || 0) + 1; continue; }
            if (SR.workConfigOf(d, inst)?.skillRequired !== recipe.levelRequirement) continue;
            station = inst;
            out.station = inst.id; out.stationType = d.id; out.stationSkill = SR.workConfigOf(d, null).skill; out.stationTokenLevel = SR.workConfigOf(d, null).skillRequired || 0;
            out.recipe = recipe.id; out.recipeLevel = recipe.levelRequirement;
            lv(weak, out.stationSkill, 3);
            out.weakStationLevel = weak.skills[out.stationSkill].level;
            break;
        }
        out.ok = !!(copper && gated && station && out.equipGood && out.equipWeak);
        return out;
    })()`);
    console.log('scene', JSON.stringify(report.scene));
    if (!report.scene?.ok) throw new Error('scene not set');
    const { copper, gated, station, heroes } = report.scene;
    const [good, weak, bare] = heroes.map(h => h.id);
    await sleep(2500);

    const box = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const tokenBox = async (id) => (await box(`[data-token-art][data-token-id="${id}"]`)) || box(`[data-token-id="${id}"]`);
    const shot = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots[name] = c;
        console.log('shot', name);
    };
    const read = (tokenId, heroId) => page.evaluate(`(() => {
        const txt = (sel) => [...document.querySelectorAll(sel)].map(e => e.textContent.trim());
        return {
            req: txt('[data-order-req="${tokenId}"]'),
            reason: txt('[data-order-reason="${tokenId}"]'),
            heroBubbles: [...document.querySelectorAll('[data-drag-marks]')].map(e => e.getAttribute('data-drag-marks')),
            heroLevel: txt('[data-drag-marks="${heroId}"] [data-drag-mark-level]'),
            heroMarks: [...document.querySelectorAll('[data-drag-marks="${heroId}"] [data-drag-mark]')].map(e => e.getAttribute('data-drag-mark') + ':' + e.getAttribute('data-drag-mark-pass')),
            bubblesInHero: document.querySelectorAll('[data-drag-marks="${heroId}"] [data-drag-bubble]').length,
            bar: [...document.querySelectorAll('[data-bar-mark]')].map(e => ({ hero: e.getAttribute('data-bar-mark'), pass: e.getAttribute('data-bar-mark-pass'), text: e.textContent.trim() }))
        };
    })()`);

    // Carry `heroId` from their figure onto Token `tokenId` and hold: reads before and after the rest.
    async function carry(heroId, tokenId, name) {
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(400);
        const heroEl = await box(`[data-dock-hero="${heroId}"]`);
        const tb = await tokenBox(tokenId);
        if (!heroEl || !tb) { report[name] = { missing: { hero: !!heroEl, token: !!tb } }; return; }
        const hx = Math.round(heroEl.x + heroEl.width / 2), hy = Math.round(heroEl.y + heroEl.height * 0.75);
        const tx = Math.round(tb.x + tb.width / 2), ty = Math.round(tb.y + tb.height * 0.55);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx, y: hy, button: 'none' });
        await sleep(100);
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hx, y: hy, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 20; i++) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(hx + (tx - hx) * i / 20), y: Math.round(hy + (ty - hy) * i / 20), button: 'left', buttons: 1 });
            await sleep(30);
        }
        await sleep(150);
        const early = await read(tokenId, heroId);
        await sleep(700);
        const rested = await read(tokenId, heroId);
        report[name] = { early, rested };
        const hb = (await box(`[data-board-hero="${heroId}"]`)) || tb;
        const left = Math.min(tb.x, hb.x) - 160, top = Math.min(tb.y, hb.y) - 200;
        const right = Math.max(tb.x + tb.width, hb.x + hb.width) + 160, bottom = Math.max(tb.y + tb.height, hb.y + hb.height) + 40;
        await shot({ x: left, y: top, width: right - left, height: bottom - top }, `${name}_mat`);
        const dock = await box('[data-dock-hero]');
        if (dock) await shot({ x: 0, y: Math.max(0, dock.y - 170), width: W, height: H - Math.max(0, dock.y - 170) }, `${name}_bar`);
        await shot({ x: 0, y: 0, width: W, height: H }, `${name}_full`);
        // Let go back where the hero was: no order given.
        for (let i = 19; i >= 0; i--) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(hx + (tx - hx) * i / 20), y: Math.round(hy + (ty - hy) * i / 20), button: 'left', buttons: 1 });
            await sleep(15);
        }
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hx, y: hy, button: 'left', clickCount: 1 });
        await sleep(400);
        report[name].after = await read(tokenId, heroId);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W - 30, y: Math.round(H * 0.55), button: 'none' });
        await sleep(900);
    }

    await carry(good, gated, '1_qualifies');
    await carry(weak, gated, '2_level_too_low');
    await carry(bare, copper, '3_needs_tool');
    await carry(weak, station, '4_recipe_level');

    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    await page.close();
} finally {
    writeFileSync(path.join(here, 'dr_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
