// node capture_game.mjs <url> [width] [height]
// The running game (a dev server's, an empty save slot in headless Chrome's throwaway profile): a
// new guild, a Furnace placed (no recipe yet), Jorah sent to a Redberry Bush. For each state it
// saves today's look at rest and hovered, then each look's mock-up (mockup.js: drawn in the page,
// nothing under src/ or data/ changes) as PNGs in shots/. At a small window (1280 x 720) it does
// the oak grove only, where a lifted Token and its strip meet the neighbours 128 u away.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
mkdirSync(shots, { recursive: true });
const [url = 'http://localhost:5391/', W0 = '1920', H0 = '1080'] = process.argv.slice(2);
const W = +W0;
const H = +H0;
const small = W < 1600;
const tag = small ? 's' : 'l';
const LOOKS = ['A', 'B', 'C'];
const report = { W, H, shots: [] };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    // Limes's first line: closed, so its bubble stands over nothing.
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);
    console.log(await page.evaluate(readFileSync(path.join(here, 'mockup.js'), 'utf8')));

    const mouse = async (x, y) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    };
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(700); };
    await away();

    // The scene.
    report.scene = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const T = await import('/src/config/registries/tokenRegistry.js');
        const Fi = await import('/src/systems/board/Fishing.js');
        const all = B.tokens();
        const byType = (t) => all.filter(k => k.typeId === t);
        const out = {};
        out.vein = byType('token_copper_ore_vein')[0]?.id;
        out.oak = byType('token_oak_tree').sort((a, b) => b.y - a.y || b.x - a.x)[0]?.id;
        const P = await import('/src/systems/board/Placement.js');
        const fd = Q.devPlaceToken('token_wood_foundation')?.instance?.id ?? null;
        out.foundationMove = fd ? P.moveTokenTo(fd, { x: 300, y: 400 })?.success : null;
        out.foundation = fd;
        out.pond = all.find(k => Fi.isWater(T.getTokenType(k.typeId)))?.id;
        const bush = byType('token_redberry_bush').sort((a, b) => a.y - b.y)[0];
        out.bush = bush?.id;
        ${small ? '' : `const placed = Q.devPlaceToken('token_furnace'); out.furnace = placed?.instance?.id ?? null;`}
        const hs = window.GameState.state.heroes;
        const heroId = Array.isArray(hs) ? (hs[0]?.id ?? hs[0]?.heroId) : Object.keys(hs || {})[0];
        out.heroId = heroId;
        ${small ? '' : `if (heroId && bush) out.order = F.orderToken(heroId, B.getTokenById(bush.id));`}
        return out;
    })()`);
    console.log('scene', report.scene);
    if (!small) {
        report.work = await page.evaluate(`(async () => {
            const B = await import('/src/systems/board/BoardState.js');
            for (let i = 0; i < 600 && B.workerOf('${report.scene.bush}') !== '${report.scene.heroId}'; i++) window.Game.GameLoop.runHandlers(100);
            for (let i = 0; i < 40; i++) window.Game.GameLoop.runHandlers(100);
            return { worker: B.workerOf('${report.scene.bush}') };
        })()`);
        console.log('work', report.work);
        await sleep(1500);
    }

    // The z the lifted Token and the strip take, the bubble's frame, the badges' art.
    report.setup = await page.evaluate(`(async () => {
        const { MAT_Z } = await import('/src/ui/components/board/matLayers.js');
        const arts = [...document.querySelectorAll('[data-token-art]')].map(e => +e.style.zIndex || 0);
        window.__hv.setZ(Math.max(...arts) + 2, MAT_Z.HOVERED_BADGES);
        const { speechTailDrop } = await import('/src/ui/components/board/SpeechFrame.jsx');
        const { plateUnit } = await import('/src/ui/components/board/matMarks.js');
        const art = document.querySelector('[data-token-art]');
        const fit = art.getBoundingClientRect().width / art.offsetWidth;
        window.__hv.bubbleDrop = speechTailDrop(plateUnit(fit));
        return { fit, zTop: Math.max(...arts) + 2, hb: MAT_Z.HOVERED_BADGES };
    })()`);
    console.log('setup', report.setup);

    const centreOf = (id) => page.evaluate(`(() => { const el = document.querySelector('[data-token-art][data-token-id="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
    const hover = async (id) => {
        const c = await centreOf(id);
        await mouse(Math.round(c.x) + 1, Math.round(c.y) + 4);
        await sleep(650);
        return c;
    };
    const grab = async (name, c, box = small ? { l: 150, r: 150, t: 175, b: 110 } : { l: 190, r: 190, t: 235, b: 140 }) => {
        const clip = { x: Math.max(0, Math.round(c.x - box.l)), y: Math.max(0, Math.round(c.y - box.t)), width: box.l + box.r, height: box.t + box.b, scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(shots, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };

    // The recipe bubble, copied once as the template every drop bubble is drawn from: a recipe is
    // chosen on a Furnace for the copy, then cleared again.
    {
        const sid = report.scene.furnace || (await page.evaluate(`(async () => (await import('/src/ui/dev/qaTools.js')).devPlaceToken('token_furnace')?.instance?.id)()`));
        report.bubbleFrom = sid;
        await page.evaluate(`(async () => {
            const B = await import('/src/systems/board/BoardState.js');
            const R = await import('/src/systems/board/StationRecipe.js');
            const T = await import('/src/config/registries/tokenRegistry.js');
            const t = B.getTokenById('${sid}');
            const def = T.getTokenType(t.typeId);
            const pool = R.poolFor(def) || [];
            const first = pool[0]?.id ?? pool[0];
            return R.setSelectedRecipe(t, first, def);
        })()`);
        await sleep(400);
        await hover(sid);
        report.bubble = await page.evaluate(`(() => { const b = document.querySelector('[data-recipe-bubble]'); if (!b) return false; window.__hv.bubbleTemplate = b.outerHTML.replace('data-recipe-bubble', 'data-hv-bubble'); return true; })()`);
        await away();
        await page.evaluate(`(async () => {
            const B = await import('/src/systems/board/BoardState.js');
            const R = await import('/src/systems/board/StationRecipe.js');
            const { EventBus } = await import('/src/systems/core/EventBus.js');
            const { BOARD_EVENTS } = await import('/src/systems/board/boardEvents.js');
            const t = B.getTokenById('${sid}');
            R.clearSelection(t);
            EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: t.id, typeId: t.typeId });
            for (let i = 0; i < 20; i++) window.Game.GameLoop.runHandlers(100);
        })()`);
        if (small) await page.evaluate(`(async () => { const B = await import('/src/systems/board/BoardState.js'); const P = await import('/src/systems/board/Placement.js'); (P.removeToken || B.removeToken)('${sid}'); })()`);
        await sleep(400);
        console.log('bubble', report.bubble);
    }

    // What each Token's strip and bubble hold.
    const kit = (id) => page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const T = await import('/src/config/registries/tokenRegistry.js');
        const I = await import('/src/config/registries/itemRegistry.js');
        const A = await import('/src/utils/AssetManager.js');
        const { skillArt } = await import('/src/ui/components/base/SkillIcon.jsx');
        const t = B.getTokenById('${id}');
        const def = T.getTokenType(t.typeId);
        const outs = (def.config?.outputs || []).slice().sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0));
        const main = outs[0]?.itemId || null;
        const skill = def.config?.skill || def.foundation?.skill || null;
        const sp = skill ? skillArt(skill).spritePath : null;
        return {
            name: T.tokenName(t.typeId),
            skillSrc: sp ? (sp.startsWith('data:') || sp.startsWith('/') ? sp : '/' + sp) : null,
            dropSrc: main ? '/' + String(A.resolveSpritePath(I.getItem(main))).replace(/^\\//, '') : null,
            main
        };
    })()`);

    const barFoot = (id) => page.evaluate(`(() => {
        const bar = document.querySelector('[data-work-strip="${id}"]');
        const art = document.querySelector('[data-token-art][data-token-id="${id}"]');
        if (!bar || !art) return null;
        const fit = art.getBoundingClientRect().width / art.offsetWidth;
        const br = bar.getBoundingClientRect();
        const ar = art.getBoundingClientRect();
        return (br.bottom - (ar.top + ar.height / 2)) / fit;
    })()`);

    const draw = (id, look, opts) => page.evaluate(`window.__hv.draw('${id}', '${look}', ${JSON.stringify(opts)})`);
    const clear = () => page.evaluate('window.__hv.clear()');

    const states = small
        ? [{ key: 'oak', id: report.scene.oak, gear: false }, { key: 'foundation', id: report.scene.foundation, gear: true, noBubble: true }]
        : [
            { key: 'foundation', id: report.scene.foundation, gear: true, noBubble: true },
            { key: 'vein', id: report.scene.vein, gear: false },
            { key: 'furnace', id: report.scene.furnace, gear: true },
            { key: 'bush', id: report.scene.bush, gear: false, worked: true }
        ];
    const baseGrab = grab;
    for (const st of states) {
        if (!st.id) { console.log('missing', st.key); continue; }
        // A Token with a reach ring: a wider picture, so the whole ring shows.
        const wide = st.key === 'foundation' ? (small ? { l: 170, r: 170, t: 170, b: 150 } : { l: 290, r: 290, t: 280, b: 250 }) : undefined;
        const grab = (name, c) => baseGrab(name, c, wide);
        const k = await kit(st.id);
        report[st.key] = k;
        await away();
        let c = await centreOf(st.id);
        await grab(`${tag}_${st.key}_today_rest`, c);
        await hover(st.id);
        await grab(`${tag}_${st.key}_today_hover`, c);
        const nameBelowY = st.worked ? await barFoot(st.id) : null;
        const hoverBadges = [...(st.gear ? [{ src: '/assets/ui/u_gear.png', alert: true }] : []), ...(k.skillSrc ? [{ src: k.skillSrc }] : [])];
        for (const L of LOOKS) {
            // Hovered: the pointer stays on the Token (its outline, reach ring and dots are the game's).
            await draw(st.id, L, { lifted: true, badges: hoverBadges, name: k.name, nameBelowY, bubbleSrc: st.gear || st.noBubble ? null : k.dropSrc, hideToday: true });
            await sleep(120);
            await grab(`${tag}_${st.key}_${L}_hover`, c);
            await clear();
        }
        // In-between frames of the lift, for the sequence strip (the large window's vein only).
        if (st.key === 'vein') {
            for (const L of LOOKS) {
                const rise = { A: 2, B: 4, C: 3 }[L];
                for (let f = 1; f < rise; f++) {
                    await draw(st.id, L, { lifted: true, liftFrac: f / rise, badges: hoverBadges, name: k.name, bubbleSrc: k.dropSrc, hideToday: true });
                    await sleep(80);
                    await grab(`${tag}_${st.key}_${L}_rise${f}`, c);
                    await clear();
                }
            }
        }
        await away();
        if (st.gear) {
            // At rest: only the gear, in the strip, while the pick is missing; today's centre '!' goes.
            c = await centreOf(st.id);
            for (const L of LOOKS) {
                await draw(st.id, L, { lifted: false, badges: [{ src: '/assets/ui/u_gear.png', alert: true }], hideToday: true });
                await sleep(120);
                await grab(`${tag}_${st.key}_${L}_rest`, c);
                await clear();
            }
        }
    }
    // A wide view of the large window for the page's header.
    if (!small) {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(shots, 'l_mat.png'), Buffer.from(d.data, 'base64'));
    } else {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(shots, 's_mat.png'), Buffer.from(d.data, 'base64'));
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, `game_report_${tag}.json`), JSON.stringify(report, null, 1));
    await chrome.close();
}
