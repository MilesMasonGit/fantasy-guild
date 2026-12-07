// node bp_capture_bars.mjs [url]
// Brief 1160 P1 (T-915): the bar style pick page. A new guild in the running game; on its mat a
// Copper Vein worked by the first hero (the work bar), a second Copper Vein spent and recharging
// (a wait), and a Copper Comet landed as an event (a wait until it leaves). The waits are moved on
// to part run (`DEMO`), then the game loop is stopped so nothing moves between shots.
// Each option is drawn by restyling the game's own bar in the page (nothing in src/ changes): the
// bar's strip is emptied and the option's bar put in its place, at the game's own art pixel and
// type size. Every cell is a crop of the real screen (saved in sources/) plus its bar; the page is
// laid out in the same Chrome from those crops, bars at 3x nearest-neighbour, and saved as
// bar_styles_options.png.
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { WORK_OPTIONS, WAIT_OPTIONS, WAIT_BAR, DEMO } from './bp_options.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const srcDir = path.join(here, 'sources');
mkdirSync(srcDir, { recursive: true });
const [url = 'http://localhost:5392/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { cells: {} };

/** Runs in the page: the option bars, put in place of the game's own. */
function install() {
    const st = document.createElement('style');
    st.textContent = '[data-bp-hide]{display:none!important}';
    document.head.appendChild(st);
    const stepped = (s) => `polygon(${s}px 0, calc(100% - ${s}px) 0, calc(100% - ${s}px) ${s}px, 100% ${s}px, 100% calc(100% - ${s}px), calc(100% - ${s}px) calc(100% - ${s}px), calc(100% - ${s}px) 100%, ${s}px 100%, ${s}px calc(100% - ${s}px), 0 calc(100% - ${s}px), 0 ${s}px, ${s}px ${s}px)`;
    const saved = [];
    const keep = (el) => saved.push([el, el.style.cssText]);
    const INK = '#1a120b';

    /**
     * One bar: `a` px an art pixel, `cells` art pixels wide inside (null: as wide as its box), `spec`
     * `{ h, bands?, bandArt?, fill?, light?, dark?, text }`, `frac` how full, `label` the time,
     * `font` the label's CSS font size, `cls` its classes.
     */
    function makeBar({ a, w, spec, frac, label, font, cls }) {
        const outer = document.createElement('div');
        outer.setAttribute('data-bp-bar', '');
        Object.assign(outer.style, {
            position: 'relative', flexShrink: '0', height: `${spec.h * a}px`, background: '#000',
            clipPath: stepped(a), width: w ? `${w * a}px` : '100%'
        });
        const inner = document.createElement('div');
        Object.assign(inner.style, { position: 'absolute', inset: `${a}px`, background: '#0d0a08', overflow: 'hidden' });
        outer.appendChild(inner);
        const fill = document.createElement('div');
        inner.appendChild(fill);
        const labels = [];
        const mkLabel = () => {
            const s = document.createElement('span');
            s.className = cls;
            s.textContent = label;
            Object.assign(s.style, {
                position: 'absolute', inset: '0', display: 'flex', alignItems: 'center', justifyContent: 'center',
                whiteSpace: 'nowrap', color: '#fff', fontSize: font, lineHeight: '1'
            });
            outer.appendChild(s);
            labels.push(s);
            return s;
        };
        const white = mkLabel();
        const ink = spec.text === 'ink' ? mkLabel() : null;
        // Laid out once in the page, so a box-wide bar knows its width in art pixels.
        outer._paint = () => {
            if (w) {
                const rg = document.createRange();
                rg.selectNodeContents(white);
                const scale = outer.getBoundingClientRect().width / outer.offsetWidth || 1;
                const need = Math.ceil((rg.getBoundingClientRect().width / scale + 6 * a) / a);
                if (need > w) outer.style.width = `${need * a}px`;
            }
            const cells = w ? Math.round(parseFloat(outer.style.width) / a) - 2 : Math.floor((outer.offsetWidth - 2 * a) / a + 1e-6);
            const fillPx = Math.round(frac * cells) * a;
            Object.assign(fill.style, {
                position: 'absolute', left: '0', top: '0', bottom: '0', width: `${fillPx}px`,
                background: spec.bands
                    ? `repeating-linear-gradient(90deg, ${spec.bands.map((c, i) => `${c} ${i * spec.bandArt * a}px ${(i + 1) * spec.bandArt * a}px`).join(', ')})`
                    : spec.fill,
                boxShadow: spec.bands
                    ? `inset 0 ${a}px 0 rgba(255,255,255,0.7), inset 0 -${a}px 0 rgba(0,0,0,0.22)`
                    : `inset 0 ${a}px 0 ${spec.light}, inset 0 -${a}px 0 ${spec.dark}`
            });
            if (ink) {
                const edge = a + fillPx;
                ink.style.color = INK;
                ink.style.setProperty('text-shadow', 'none', 'important');
                ink.style.clipPath = `inset(0 calc(100% - ${edge}px) 0 0)`;
                white.style.clipPath = `inset(0 0 0 ${edge}px)`;
            }
            return { cells, fillCells: fillPx / a };
        };
        return outer;
    }

    window.__bp = {
        reset() {
            document.querySelectorAll('[data-bp-bar]').forEach(e => e.remove());
            document.querySelectorAll('[data-bp-hide]').forEach(e => e.removeAttribute('data-bp-hide'));
            for (const [el, css] of saved) el.style.cssText = css;
            saved.length = 0;
        },
        /** The mat strip of Token `id` emptied and `spec`'s bar put in it. */
        mat(id, spec, frac, label) {
            const strip = document.querySelector(`[data-work-strip="${id}"]`);
            if (!strip) return { error: 'no strip' };
            const outline = strip.querySelector('[data-work-bar-outline]');
            const a = parseFloat(outline.style.padding);
            const span = strip.querySelector('span');
            const font = span.style.fontSize;
            for (const c of strip.children) c.setAttribute('data-bp-hide', '');
            keep(strip);
            strip.style.background = 'transparent';
            strip.style.padding = '0';
            const bar = makeBar({ a, w: spec.w, spec, frac, label, font, cls: 'font-bold tabular-nums' });
            strip.appendChild(bar);
            const m = bar._paint();
            return { a, font, ...m };
        },
        /** The open card's first status strip: its bar and time row emptied and `spec`'s bar put there. */
        card(spec, frac, label, a = 2) {
            const strip = document.querySelector('[data-token-card] [data-card-strip]');
            if (!strip) return { error: 'no card strip' };
            const row = strip.children[1];
            row.setAttribute('data-bp-hide', '');
            const probe = row.querySelector('[data-card-strip-time]');
            const fontPx = parseFloat(getComputedStyle(probe).fontSize);
            const h = Math.max(spec.h, Math.ceil((fontPx + 2 * a) / a));
            const bar = makeBar({ a, w: null, spec: { ...spec, h }, frac, label, font: `${fontPx}px`, cls: 'font-bold tabular-nums' });
            strip.appendChild(bar);
            const m = bar._paint();
            return { a, h, fontPx, ...m };
        },
        box(sel) {
            const el = document.querySelector(sel);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { x: r.x, y: r.y, width: r.width, height: r.height };
        }
    };
    return true;
}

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
        const G = (await import('/src/state/GameState.js')).GameState;`;

    // The scene: two veins right of the Guild Hall, the comet wherever it lands.
    report.scene = await page.evaluate(`(async () => {
        ${mods}
        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        const put = (typeId, spots) => {
            const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
            for (const [dx, dy] of spots) {
                const r = P.placeTokenAt(inst, { x: hall.x + dx, y: hall.y + dy });
                if (r.success) return inst;
            }
            return null;
        };
        const worked = put('token_copper_ore_vein', [[-320, -170], [320, -170], [-440, -40], [440, -40], [-300, 120]]);
        const spent = put('token_copper_ore_vein', [[0, -250], [200, -280], [-200, -280], [560, -200], [-560, -200]]);
        if (!worked || !spent) return { ok: false };
        const I = (await import('/src/systems/inventory/InventoryManager.js')).InventoryManager;
        const E = await import('/src/systems/equipment/EquipmentManager.js');
        const heroes = (G.state.heroes || []).map(h => h.id);
        let sent = null;
        for (const id of heroes) {
            I.addItem('item_copper_pickaxe', 1);
            const eq = E.equipItem(id, 'item_copper_pickaxe');
            if (!eq?.success) E.equipItem(id, 'item_copper_pickaxe', 'hand2');
            const r = O.orderAt(id, { x: worked.x, y: worked.y });
            if (r.success) { sent = id; break; }
            sent = 'refused: ' + r.reason;
        }
        C.applyDelta(spent, -spent.usesRemaining);
        const landed = EC.landNow('event_copper_comet');
        let cometMoved = null;
        if (landed?.instance) {
            for (const [dx, dy] of [[320, -170], [440, -40], [560, -200], [-440, -40]]) {
                const r = P.moveTokenTo(landed.instance.id, { x: hall.x + dx, y: hall.y + dy });
                if (r?.success) { cometMoved = [dx, dy]; break; }
            }
        }
        return { ok: true, worked: worked.id, spent: spent.id, comet: landed?.instance?.id ?? null, why: landed?.reason ?? null, cometMoved, sent, hall: { x: hall.x, y: hall.y } };
    })()`);
    console.log('scene', report.scene);
    if (!report.scene?.ok || !report.scene.comet) throw new Error('scene not set');
    const { worked, spent, comet } = report.scene;

    await page.waitFor(`!!document.querySelector('[data-work-bar="${worked}"]')`, { timeoutMs: 60000 });
    await sleep(1500);

    // The waits moved on to DEMO's time left, then the loop stopped.
    report.clocks = await page.evaluate(`(async () => {
        ${mods}
        const N = await import('/src/ui/components/board/nodeCountdown.js');
        const v = B.getTokenById('${spent}');
        const c = B.getTokenById('${comet}');
        const vAt = N.nodeCountdownOf(v);
        const cAt = N.nodeCountdownOf(c);
        v.clocks.respawnMs = vAt.totalMs - ${DEMO.veinLeftMs};
        c.clocks.eventMs = cAt.totalMs - ${DEMO.cometLeftMs};
        window.Game.GameLoop.runHandlers(16);
        window.Game.GameLoop.stop();
        return { vein: N.nodeCountdownOf(v), comet: N.nodeCountdownOf(c) };
    })()`);
    console.log('clocks', JSON.stringify(report.clocks));
    await sleep(2500);
    await page.evaluate(`(${install.toString()})()`);
    const texts = await page.evaluate(`(async () => {
        const F = await import('/src/utils/Formatters.js');
        return {
            work: document.querySelector('[data-work-cycle="${worked}"]')?.textContent ?? null,
            vein: F.countdownText(${report.clocks.vein?.inMs ?? 0}),
            comet: F.countdownText(${report.clocks.comet?.inMs ?? 0})
        };
    })()`);
    report.texts = texts;
    console.log('texts', texts);
    const veinFrac = report.clocks.vein.inMs / report.clocks.vein.totalMs;
    const cometFrac = report.clocks.comet.inMs / report.clocks.comet.totalMs;

    const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(700); };
    const tokenBox = (id) => page.evaluate(`window.__bp.box('[data-token-art][data-token-id="${id}"]') || window.__bp.box('[data-token-id="${id}"]')`);
    const hover = async (id) => {
        const b = await tokenBox(id);
        await mouse(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2));
        await sleep(900);
    };
    const escape = () => page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
    const openCard = async (id) => {
        await escape();
        await sleep(300);
        const b = await tokenBox(id);
        const x = b.x + b.width / 2;
        const y = b.y + b.height / 2;
        for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) {
            await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'right', clickCount: 1 });
            await sleep(60);
        }
        await sleep(1200);
    };
    const shot = async (clip, file) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(file, Buffer.from(d.data, 'base64'));
    };
    /** The bar padded 3 px, at most ZOOM_MAX wide about its middle (the page shows it at 3x). */
    const ZOOM_MAX = 124;
    const zoomClip = (r) => {
        const p = pad(r, 3);
        if (p.width <= ZOOM_MAX) return p;
        return { ...p, x: p.x + (p.width - ZOOM_MAX) / 2, width: ZOOM_MAX };
    };
    const pad = (r, p) => ({ x: r.x - p, y: r.y - p, width: r.width + 2 * p, height: r.height + 2 * p });
    /** A cell: `ctx` a crop around `centre`, `bar` the bar's own box padded, `source` a wide crop. */
    const cell = async (name, centre, barSel, size = { w: 376, h: 240 }) => {
        await sleep(250);
        const bar = await page.evaluate(`window.__bp.box(${JSON.stringify(barSel)})`);
        if (!bar) throw new Error(`${name}: no bar at ${barSel}`);
        const cx = centre.x;
        const cy = centre.y;
        await shot({ x: cx - size.w / 2, y: cy - size.h / 2, width: size.w, height: size.h }, path.join(srcDir, `${name}_ctx.png`));
        await shot(zoomClip(bar), path.join(srcDir, `${name}_bar.png`));
        await shot({ x: Math.min(W - 640, Math.max(0, cx - 320)), y: Math.min(H - 420, Math.max(0, cy - 210)), width: 640, height: 420 }, path.join(srcDir, `${name}_source.png`));
        report.cells[name] = { bar };
        console.log('cell', name);
    };
    /** Where a mat cell centres: between the Token's middle and its bar. */
    const matCentre = async (id, barSel) => {
        const t = await tokenBox(id);
        const b = await page.evaluate(`window.__bp.box(${JSON.stringify(barSel)})`);
        return { x: t.x + t.width / 2, y: (t.y + t.height / 2 + b.y + b.height) / 2 };
    };

    // --- The work bar ---
    await away();
    {
        const sel = `[data-work-strip="${worked}"]`;
        await cell('work_today', await matCentre(worked, sel), sel);
    }
    for (const o of WORK_OPTIONS) {
        await page.evaluate('window.__bp.reset()');
        const m = await page.evaluate(`window.__bp.mat(${JSON.stringify(worked)}, ${JSON.stringify(o)}, ${DEMO.workFill}, ${JSON.stringify(texts.work)})`);
        report.cells[`work_${o.letter}`] = m;
        const sel = `[data-work-strip="${worked}"] [data-bp-bar]`;
        await cell(`work_${o.letter}`, await matCentre(worked, sel), sel);
        report.cells[`work_${o.letter}`].made = m;
    }
    await page.evaluate('window.__bp.reset()');

    // --- The wait bar on the mat: the spent vein and the comet, hovered ---
    for (const [what, id, frac, label] of [['vein', spent, veinFrac, texts.vein], ['comet', comet, cometFrac, texts.comet]]) {
        await away();
        await hover(id);
        const strip = `[data-work-strip="${id}"]`;
        await cell(`${what}_today`, await matCentre(id, strip), strip);
        for (const o of WAIT_OPTIONS) {
            await page.evaluate('window.__bp.reset()');
            const spec = { ...WAIT_BAR, ...o };
            const m = await page.evaluate(`window.__bp.mat(${JSON.stringify(id)}, ${JSON.stringify(spec)}, ${frac}, ${JSON.stringify(label)})`);
            const sel = `${strip} [data-bp-bar]`;
            await cell(`${what}_${o.letter}`, await matCentre(id, sel), sel);
            report.cells[`${what}_${o.letter}`].made = m;
        }
        await page.evaluate('window.__bp.reset()');
    }

    // --- The wait bar on the card: the spent vein's card, its status strip ---
    await away();
    await openCard(spent);
    const cardCell = async (name) => {
        const blk = await page.evaluate(`window.__bp.box('[data-token-card] [data-card-block="status"]')`);
        const card = await page.evaluate(`window.__bp.box('[data-token-card]')`);
        if (!blk) throw new Error('no status block on the card');
        await sleep(200);
        const sel = `[data-token-card] [data-card-strip] ${name.endsWith('today') ? '> :nth-child(2)' : '[data-bp-bar]'}`;
        const bar = await page.evaluate(`window.__bp.box(${JSON.stringify(sel)})`);
        const w = 376;
        await shot({ x: blk.x + blk.width / 2 - w / 2, y: blk.y - 14, width: w, height: blk.height + 28 }, path.join(srcDir, `${name}_ctx.png`));
        const z = zoomClip(bar);
        if (name.endsWith('today')) z.x = bar.x + bar.width + 3 - z.width;
        await shot(z, path.join(srcDir, `${name}_bar.png`));
        await shot(pad(card, 10), path.join(srcDir, `${name}_source.png`));
        report.cells[name] = { bar, blk };
        console.log('cell', name);
    };
    await cardCell('card_today');
    for (const o of WAIT_OPTIONS) {
        await page.evaluate('window.__bp.reset()');
        const m = await page.evaluate(`window.__bp.card(${JSON.stringify({ ...WAIT_BAR, ...o })}, ${veinFrac}, ${JSON.stringify(texts.vein)})`);
        await cardCell(`card_${o.letter}`);
        report.cells[`card_${o.letter}`].made = m;
    }
    await page.evaluate('window.__bp.reset()');
    await escape();
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);

    // --- The page ---
    const img = (f) => 'data:image/png;base64,' + readFileSync(path.join(srcDir, f)).toString('base64');
    const dims = (f) => { const b = readFileSync(path.join(srcDir, f)); return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; };
    const cellHtml = (name, tag, caption, today) => {
        const z = dims(`${name}_bar.png`);
        return `<div class="cell${today ? ' today' : ''}">
            <div class="tag">${tag}</div>
            <div class="cap">${caption}</div>
            <img class="ctx" src="${img(`${name}_ctx.png`)}">
            <div class="zl">bar at 3x (middle of the bar where it is wider than the cell)</div>
            <img class="zoom" src="${img(`${name}_bar.png`)}" style="width:${z.w * 3}px;height:${z.h * 3}px">
        </div>`;
    };
    const row = (title, cells) => `<h2>${title}</h2><div class="row">${cells.join('')}</div>`;
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        body { margin: 0; padding: 28px 32px; background: #1c1814; color: #f3ead8; font: 17px 'Segoe UI', Arial, sans-serif; width: max-content; }
        h1 { font-size: 30px; margin: 0 0 4px; }
        .lede { color: #cbbfa8; margin: 0 0 18px; max-width: 1500px; }
        h2 { font-size: 21px; margin: 22px 0 10px; color: #fde68a; }
        .row { display: flex; gap: 14px; align-items: flex-start; }
        .cell { background: #2b251f; border: 2px solid #4a4037; padding: 10px; width: 400px; box-sizing: border-box; }
        .cell.today { border-color: #7a6f63; background: #24201b; }
        .tag { font-size: 34px; font-weight: 800; line-height: 1; color: #fff; }
        .today .tag { font-size: 22px; color: #cbbfa8; padding: 6px 0 6px; }
        .cap { font-size: 15px; min-height: 40px; margin: 4px 0 8px; color: #e8dcc4; }
        img { display: block; image-rendering: pixelated; }
        .ctx { border: 1px solid #000; max-width: 378px; }
        .zl { font-size: 12px; color: #a89c86; margin: 8px 0 3px; }
        .zoom { border: 1px solid #000; max-width: none; }
    </style></head><body>
        <h1>Bar styles: pick one work bar (A, B or C) and one wait colour (D, E, F or G)</h1>
        <p class="lede">Real game screenshots: the real art, mat and card, with the bar redrawn in each option. Each cell shows the bar at its real size, then the bar alone at 3x (whole pixels, no smoothing). "Today" is the game as it is now. The times are written in the new short spelling (${texts.work}, ${texts.vein}, ${texts.comet}).</p>
        ${row('1. The work bar: a hero working a Copper Vein (fills as the hero works; the time is one cycle)', [
            cellHtml('work_today', 'Today', `Green bar, the cycle time beside it (${texts.work})`, true),
            ...WORK_OPTIONS.map(o => cellHtml(`work_${o.letter}`, o.letter, o.caption))])}
        ${row(`2. The wait bar on a spent Copper Vein recharging, on hover (drains as the time runs out: ${texts.vein} left)`, [
            cellHtml('vein_today', 'Today', 'Green bar filling, a clock beside it', true),
            ...WAIT_OPTIONS.map(o => cellHtml(`vein_${o.letter}`, o.letter, `${o.caption}, draining, time on the bar`))])}
        ${row(`3. The same wait bar on an event, a Copper Comet until it leaves (${texts.comet} left)`, [
            cellHtml('comet_today', 'Today', 'Green bar filling, a clock beside it', true),
            ...WAIT_OPTIONS.map(o => cellHtml(`comet_${o.letter}`, o.letter, `${o.caption}`))])}
        ${row('4. The same wait bar on the vein\'s card, in its status strip', [
            cellHtml('card_today', 'Today', 'Thin gold bar filling, a clock beside it (3x: its right end)', true),
            ...WAIT_OPTIONS.map(o => cellHtml(`card_${o.letter}`, o.letter, `${o.caption}`))])}
    </body></html>`;
    const pageFile = path.join(srcDir, 'bp_page.html');
    writeFileSync(pageFile, html);
    await page.close();
    const sheet = await chrome.newPage();
    await sheet.setViewport(1800, 1000);
    await sheet.navigate(pathToFileURL(pageFile).href);
    await sheet.waitFor(`document.readyState === 'complete' && !!document.querySelector('.row')`, { timeoutMs: 30000 });
    await sleep(500);
    const size = await sheet.evaluate(`({ w: Math.ceil(document.body.scrollWidth), h: Math.ceil(document.body.scrollHeight) })`);
    await sheet.setViewport(size.w, size.h);
    await sleep(300);
    const d = await sheet.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: size.w, height: size.h, scale: 1 }, captureBeyondViewport: true });
    writeFileSync(path.join(here, 'bar_styles_options.png'), Buffer.from(d.data, 'base64'));
    report.page = size;
    console.log('page', size);
} finally {
    writeFileSync(path.join(here, 'bp_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
