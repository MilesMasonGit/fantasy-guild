// node wb_capture.mjs [url]
// Brief 1160 P3 (T-913, T-914): the work bar B and the violet wait bar, in the running game. A new
// guild; on its mat a Copper Vein worked by a hero (bar B with its cycle time on it), a second Copper
// Vein spent and recharging (34s left), a Copper Comet landed as an event, a Wild Wheat Patch with a
// crop growing, an Oak Forest spawning, the Guild Hall, and a Copper Vein marked for demolition.
// Each wait is shot at rest and hovered; then two cards: a running wait and a held one. Writes the
// shots beside this file, and wb_sheet.png with the bars at 3x (nearest neighbour).
import { writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5396/'] = process.argv.slice(2);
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
        const O = await import('/src/systems/board/Orders.js');
        const C = await import('/src/systems/board/Charges.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const EC = await import('/src/systems/events/EventClock.js');
        const D = await import('/src/systems/board/Demolition.js');
        const F = await import('/src/systems/board/Fields.js');
        const G = (await import('/src/state/GameState.js')).GameState;`;

    report.scene = await page.evaluate(`(async () => {
        ${mods}
        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        const ring = [];
        // Above the Hall only: the mat's foot is under the skills panel at this window size.
        for (let r = 240; r <= 700; r += 110) for (let a = 10; a <= 14; a++) ring.push([Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.62)]);
        const put = (typeId) => {
            const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
            for (const [dx, dy] of ring) {
                const r = P.placeTokenAt(inst, { x: hall.x + dx, y: hall.y + dy });
                if (r.success) return inst;
            }
            return null;
        };
        const worked = put('token_copper_ore_vein');
        const spent = put('token_copper_ore_vein');
        const field = put('token_wild_wheat_patch');
        const forest = put('token_oak_forest');
        const marked = put('token_copper_ore_vein');
        if (!worked || !spent || !field || !forest || !marked) return { ok: false, worked: !!worked, spent: !!spent, field: !!field, forest: !!forest, marked: !!marked };
        const I = (await import('/src/systems/inventory/InventoryManager.js')).InventoryManager;
        const E = await import('/src/systems/equipment/EquipmentManager.js');
        let sent = null;
        for (const h of (G.state.heroes || [])) {
            I.addItem('item_copper_pickaxe', 1);
            const eq = E.equipItem(h.id, 'item_copper_pickaxe');
            if (!eq?.success) E.equipItem(h.id, 'item_copper_pickaxe', 'hand2');
            const r = O.orderAt(h.id, { x: worked.x, y: worked.y });
            if (r.success) { sent = h.id; break; }
        }
        C.applyDelta(spent, -spent.usesRemaining);
        // The wild patch starts ripe: sow its own crop again, growing from nothing.
        const crop = F.plantedCrop(field);
        field.field = { cropId: crop.id, ripe: false };
        field.clocks = { ...(field.clocks || {}), fieldMs: 0 };
        D.mark(marked.id);
        const landed = EC.landNow('event_copper_comet');
        const cometId = landed?.instance?.id;
        // Away from the worked vein, where its hero would stand over it.
        if (cometId) for (const [dx, dy] of [...ring].reverse()) { const m = P.moveTokenTo(cometId, { x: hall.x + dx, y: hall.y + dy }); if (m?.success || m === true) break; }
        return { ok: true, worked: worked.id, spent: spent.id, field: field.id, forest: forest.id, marked: marked.id, hall: hall.id, comet: landed?.instance?.id ?? null, sent };
    })()`);
    console.log('scene', report.scene);
    if (!report.scene?.ok || !report.scene.comet || !report.scene.sent) throw new Error('scene not set');
    const { worked, spent, field, forest, marked, hall, comet } = report.scene;

    await page.waitFor(`!!document.querySelector('[data-work-bar="${worked}"]')`, { timeoutMs: 60000 });
    // The vein's rest moved on to 34s left (the brief's example); the crop part grown.
    report.clocks = await page.evaluate(`(async () => {
        ${mods}
        const N = await import('/src/ui/components/board/nodeCountdown.js');
        const v = B.getTokenById('${spent}');
        const at = N.nodeWaitOf(v);
        v.clocks.respawnMs = at.totalMs - 34500;
        const f = B.getTokenById('${field}');
        const fAt = N.nodeWaitOf(f);
        if (fAt) f.clocks.fieldMs = Math.round(fAt.totalMs * 0.4);
        return { vein: N.nodeWaitOf(v), field: N.nodeWaitOf(f), forest: N.nodeWaitOf(B.getTokenById('${forest}')), hall: N.nodeWaitOf(B.getTokenById('${hall}')), comet: N.nodeWaitOf(B.getTokenById('${comet}')) };
    })()`);
    console.log('clocks', JSON.stringify(report.clocks));
    await sleep(2500);

    const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    const box = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const tokenBox = async (id) => (await box(`[data-token-art][data-token-id="${id}"]`)) || box(`[data-token-id="${id}"]`);
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(800); };
    const hover = async (id) => {
        const b = await tokenBox(id);
        // A point the Token itself is top at: a hero working it may stand over its middle.
        const p = await page.evaluate(`(() => {
            const b = ${JSON.stringify(b)};
            for (const fy of [0.35, 0.5, 0.25, 0.6, 0.45]) for (const fx of [0.5, 0.65, 0.35, 0.75, 0.25]) {
                const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
                if (document.elementFromPoint(x, y)?.closest('[data-token-id]')?.getAttribute('data-token-id') === '${id}') return { x, y };
            }
            return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height * 0.35) };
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
    const around = async (id, name, w = 420, h = 300) => {
        const t = await tokenBox(id);
        await shot({ x: t.x + t.width / 2 - w / 2, y: t.y + t.height / 2 - h / 2 + 30, width: w, height: h }, name);
    };
    const barShot = async (sel, name) => {
        const b = await box(sel);
        if (!b) throw new Error(`${name}: no ${sel}`);
        await shot({ x: b.x - 4, y: b.y - 4, width: b.width + 8, height: b.height + 8 }, name);
        return b;
    };
    const read = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? null`);

    // 1. A hero working: bar B with the cycle time on it.
    await away();
    // The order opened the hero's panel over the mat's foot: close it.
    report.panelClosed = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => /close/i.test((b.getAttribute('aria-label') || '') + ' ' + (b.title || ''))); b?.click(); return !!b; })()`);
    await sleep(800);
    await shot({ x: 0, y: 0, width: W, height: H }, 'scene_full');
    await around(worked, 'work_bar');
    report.work = { time: await read(`[data-work-cycle="${worked}"]`), bar: await barShot(`[data-work-strip="${worked}"] .gi-bar`, 'work_bar_crop') };
    await sleep(450);
    await barShot(`[data-work-strip="${worked}"] .gi-bar`, 'work_bar_crop_later');
    // A variant for the owner to compare, not built: the inside's dark under the digits, the
    // smallest change that keeps white time readable over the pale bands.
    await page.evaluate(`(() => { const s = document.createElement('style'); s.id = 'wb-variant'; s.textContent = '.gi-bar-work .gi-bar-time > span { background: #0d0a08; padding: 0 var(--bar-u); line-height: calc(var(--bar-u) * 5); }'; document.head.appendChild(s); })()`);
    await sleep(400);
    await around(worked, 'work_bar_variant_plate');
    await barShot(`[data-work-strip="${worked}"] .gi-bar`, 'work_bar_variant_plate_crop');
    await page.evaluate(`document.getElementById('wb-variant')?.remove()`);
    await sleep(300);

    // 2. The resting vein: nothing at rest; hovered, the violet bar with its time.
    await around(spent, 'vein_rest');
    report.veinAtRest = await page.evaluate(`!!document.querySelector('[data-wait-bar="${spent}"]')`);
    const waits = [['vein', spent], ['comet', comet], ['field', field], ['spawner', forest], ['hall', hall]];
    for (const [what, id] of waits) {
        await away();
        await hover(id);
        await around(id, `${what}_hover`);
        const has = await page.evaluate(`!!document.querySelector('[data-wait-bar="${id}"]')`);
        report[what] = { bar: has, time: await read(`[data-wait-time="${id}"]`) };
        if (has) await barShot(`[data-wait-bar-slot="${id}"] .gi-bar`, `${what}_bar_crop`);
    }

    // 3. Cards: a running wait (the vein recharging) and a held one (demolition waiting for a hero).
    const openCard = async (id) => {
        await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        await sleep(300);
        const b = await tokenBox(id);
        const x = b.x + b.width / 2;
        // Below the middle: a marked Token's demolition mark sits on its middle.
        const y = b.y + b.height * 0.62;
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
            await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'right', clickCount: 1 });
            await sleep(60);
        }
        await sleep(1400);
    };
    for (const [what, id] of [['card_held', marked], ['card_running', spent]]) {
        await away();
        await openCard(id);
        const card = await box('[data-token-card]');
        if (!card) {
            report.debug = await page.evaluate(`(async () => { ${mods}
                const at = (id) => { const t = B.getTokenById(id); const el = document.querySelector('[data-token-id="' + id + '"]'); const r = el?.getBoundingClientRect(); return t ? { x: t.x, y: t.y, typeId: t.typeId, box: r ? [r.x, r.y, r.width, r.height] : null } : null; };
                return { target: at('${id}'), comet: at('${comet}'), hall: at('${hall}') };
            })()`);
            throw new Error(`${what}: no card ${JSON.stringify(report.debug)}`);
        }
        await shot({ x: card.x - 8, y: card.y - 8, width: card.width + 16, height: Math.min(card.height + 16, H - card.y + 8) }, what);
        await barShot('[data-token-card] [data-card-strip-bar]', `${what}_bar_crop`);
        report[what] = await page.evaluate(`[...document.querySelectorAll('[data-token-card] [data-card-strip]')].map(s => ({ kind: s.dataset.cardStrip, held: s.dataset.cardStripHeld || null, line: s.querySelector('[data-card-strip-line]')?.textContent, time: s.querySelector('[data-card-strip-time]')?.textContent, colour: s.querySelector('[data-card-strip-time]')?.style.color || null }))`);
    }
    report.clockOnScreen = await page.evaluate(`/\\b\\d{1,2}:\\d\\d\\b/.test(document.body.innerText)`);
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    await page.close();

    // The sheet: each shot, and each bar crop at 3x nearest neighbour.
    const img = (n) => 'data:image/png;base64,' + readFileSync(path.join(here, `${n}.png`)).toString('base64');
    const dims = (n) => { const b = readFileSync(path.join(here, `${n}.png`)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
    const cell = (n, caption, zoom = null) => `<div class="cell"><div class="cap">${caption}</div><img src="${img(n)}">${zoom ? `<div class="zl">the bar at 3x</div><img class="z" src="${img(zoom)}" style="width:${dims(zoom).w * 3}px;height:${dims(zoom).h * 3}px">` : ''}</div>`;
    const has = (n) => !!report.shots[n];
    const cells = [
        cell('work_bar', `A hero working a Copper Vein: bar B, ${report.work.time} on it`, 'work_bar_crop'),
        cell('work_bar_variant_plate', 'Variant to compare (not built): a dark plate under the digits', 'work_bar_variant_plate_crop'),
        cell('vein_rest', 'The spent vein at rest: no bar'),
        cell('vein_hover', `Hovered: the wait bar, ${report.vein.time}`, has('vein_bar_crop') ? 'vein_bar_crop' : null),
        cell('comet_hover', `An event hovered: ${report.comet.time}`, has('comet_bar_crop') ? 'comet_bar_crop' : null),
        cell('field_hover', `A Field growing, hovered: ${report.field.time}`, has('field_bar_crop') ? 'field_bar_crop' : null),
        cell('spawner_hover', `An Oak Forest, hovered: ${report.spawner.time}`, has('spawner_bar_crop') ? 'spawner_bar_crop' : null),
        cell('hall_hover', `The Guild Hall, hovered: ${report.hall.time}`, has('hall_bar_crop') ? 'hall_bar_crop' : null),
        cell('card_running', 'A card: a running wait', 'card_running_bar_crop'),
        cell('card_held', 'A card: a held wait', 'card_held_bar_crop')
    ];
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        body { margin: 0; padding: 24px; background: #1c1814; color: #f3ead8; font: 16px 'Segoe UI', Arial, sans-serif; width: 1880px; }
        .grid { display: flex; flex-wrap: wrap; gap: 14px; align-items: flex-start; }
        .cell { background: #2b251f; border: 2px solid #4a4037; padding: 10px; }
        .cap { margin: 0 0 6px; }
        img { display: block; image-rendering: pixelated; border: 1px solid #000; }
        .zl { font-size: 12px; color: #a89c86; margin: 8px 0 3px; }
        .z { max-width: none; }
    </style></head><body><h2>Work bar B and the violet wait bar, in the game</h2><div class="grid">${cells.join('')}</div></body></html>`;
    const pageFile = path.join(here, 'wb_sheet.html');
    writeFileSync(pageFile, html);
    const sheet = await chrome.newPage();
    await sheet.setViewport(1928, 1000);
    await sheet.navigate(pathToFileURL(pageFile).href);
    await sheet.waitFor(`document.readyState === 'complete' && !!document.querySelector('.grid')`, { timeoutMs: 30000 });
    await sleep(500);
    const size = await sheet.evaluate(`({ w: Math.ceil(document.body.scrollWidth), h: Math.ceil(document.body.scrollHeight) })`);
    await sheet.setViewport(size.w, size.h);
    await sleep(300);
    const d = await sheet.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 }, captureBeyondViewport: true });
    writeFileSync(path.join(here, 'wb_sheet.png'), Buffer.from(d.data, 'base64'));
} finally {
    writeFileSync(path.join(here, 'wb_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
