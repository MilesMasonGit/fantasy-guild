// node capture_P3.mjs <url> [width] [height]
// Brief 970 P3 in the running game: the drop bubble and the outlines at rest. A new guild in an
// empty save slot; on its mat a Copper Vein, an Oak Tree, a Redberry Bush worked by the first
// hero, a Field and a Fishing Spot placed as the QA panel places them, and a Furnace with its
// first recipe chosen. Real pointer moves and waits. For each: the bubble's item against the top
// row of the Token's own card, a screenshot (built_P3_<kind>.png), and a sweep. Then every Token
// at rest is read for an outline (`data-outline`, a sprite ring, a CSS filter): built_P3_report.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5411/', W0 = '1920', H0 = '1080'] = process.argv.slice(2);
const W = +W0;
const H = +H0;
const report = { W, H, shots: [], hovers: {} };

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
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    const mouse = async (x, y) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    };
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(700); };
    await away();

    // The outlines on every Token at rest, before anything is placed or worked.
    const restAudit = () => page.evaluate(`(() => {
        const out = [];
        for (const art of document.querySelectorAll('[data-token-art]')) {
            const id = art.getAttribute('data-token-id');
            const ring = art.querySelector('[data-sprite-ring]')?.getAttribute('data-sprite-ring') ?? null;
            const filters = [...art.querySelectorAll('*'), art].map(el => getComputedStyle(el).filter).filter(f => f && f !== 'none');
            const outline = art.getAttribute('data-outline');
            const why = ['data-limes-mark', 'data-summary-highlight', 'data-banner-outline', 'data-banner-pulse', 'data-find']
                .filter(a => art.hasAttribute(a)).map(a => a + '=' + art.getAttribute(a));
            if (ring || outline || filters.length) out.push({ id, type: art.getAttribute('data-token-type'), outline, ring, filters, why, alert: art.getAttribute('data-tile-alert') });
        }
        const heroes = [...document.querySelectorAll('[data-sprite-ring]')].filter(el => !el.closest('[data-token-art]'))
            .map(el => ({ ring: el.getAttribute('data-sprite-ring'), hero: el.closest('[data-hero-id]')?.getAttribute('data-hero-id') ?? null }));
        return { tokens: document.querySelectorAll('[data-token-art]').length, outlined: out, otherRings: heroes };
    })()`);
    report.restBefore = await restAudit();
    console.log('at rest, before:', JSON.stringify(report.restBefore));

    report.scene = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const P = await import('/src/systems/board/Placement.js');
        const SR = await import('/src/systems/board/StationRecipe.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const all = B.tokens();
        const byType = (t) => all.filter(k => k.typeId === t);
        const out = {};
        out.vein = byType('token_copper_ore_vein')[0]?.id;
        out.oak = byType('token_oak_tree').sort((a, b) => b.y - a.y || b.x - a.x)[0]?.id;
        const bush = byType('token_redberry_bush').sort((a, b) => a.y - b.y)[0];
        out.bush = bush?.id;
        const field = Q.devPlaceToken('token_wheat_field');
        out.field = field?.instance?.id ?? null;
        if (out.field) {
            out.fieldMove = P.moveTokenTo(out.field, { x: 420, y: 330 })?.success;
            const fdef = R.getTokenType('token_wheat_field');
            const crop = SR.poolFor(fdef)[0];
            out.crop = crop?.id ?? null;
            if (crop) SR.setSelectedRecipe(B.getTokenById(out.field), crop.id, fdef);
        }
        const spot = Q.devPlaceToken('token_fishing_spot');
        out.spot = spot?.instance?.id ?? spot?.id ?? (B.tokens().find(k => k.typeId === 'token_fishing_spot')?.id ?? null);
        const furnace = Q.devPlaceToken('token_furnace');
        out.furnace = furnace?.instance?.id ?? null;
        if (out.furnace) {
            const inst = B.getTokenById(out.furnace);
            const def = R.getTokenType('token_furnace');
            const first = SR.poolFor(def)[0];
            out.recipe = first?.id ?? null;
            if (first) SR.setSelectedRecipe(inst, first.id, def);
            out.furnaceMove = P.moveTokenTo(out.furnace, { x: 1500, y: 330 })?.success;
        }
        const spawner = all.find(k => R.getTokenType(k.typeId)?.spawner);
        out.spawner = spawner?.id ?? null;
        out.spawnerType = spawner?.typeId ?? null;
        const camp = Q.devPlaceToken('token_logging_camp');
        out.camp = camp?.instance?.id ?? null;
        if (out.camp) out.campMove = P.moveTokenTo(out.camp, { x: 1500, y: 800 })?.success;
        const enemy = Q.devPlaceToken('token_goblin');
        out.enemy = enemy?.instance?.id ?? null;
        if (out.enemy) out.enemyMove = P.moveTokenTo(out.enemy, { x: 1700, y: 600 })?.success;
        const hs = window.GameState.state.heroes;
        const heroId = Array.isArray(hs) ? (hs[0]?.id ?? hs[0]?.heroId) : Object.keys(hs || {})[0];
        out.heroId = heroId;
        if (heroId && bush) out.order = F.orderToken(heroId, B.getTokenById(bush.id));
        return out;
    })()`);
    console.log('scene', report.scene);
    report.work = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        for (let i = 0; i < 600 && B.workerOf('${report.scene.bush}') !== '${report.scene.heroId}'; i++) window.Game.GameLoop.runHandlers(100);
        for (let i = 0; i < 3; i++) window.Game.GameLoop.runHandlers(100);
        return { worker: B.workerOf('${report.scene.bush}') };
    })()`);
    console.log('work', report.work);
    await away();

    const centreOf = (id) => page.evaluate(`(() => { const el = document.querySelector('[data-token-art][data-token-id="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
    const grab = async (name, c, box = { l: 190, r: 190, t: 260, b: 150 }) => {
        const clip = { x: Math.max(0, Math.round(c.x - box.l)), y: Math.max(0, Math.round(c.y - box.t)), width: box.l + box.r, height: box.t + box.b, scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };
    /** The bubble on Token `id`, and the top row of its own card. */
    const probe = (id) => page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const C = await import('/src/ui/components/board/tokenCard.js');
        const o = document.querySelector('[data-token-overlay="${id}"]');
        const drop = o?.querySelector('[data-token-strip] [data-drop-bubble]');
        const t = B.getTokenById('${id}');
        const model = t ? C.tokenCardModel(t.typeId, t.id) : null;
        const recipe = model?.blocks.find(b => b.id === C.CARD_BLOCK.RECIPE);
        let top = null;
        if (recipe?.catches) {
            const { setup, groups } = recipe.catches;
            top = setup ? setup.catches[0]?.itemId ?? null : null;
            if (!setup) outer: for (const g of groups) for (const p of g.pools) if (p.bait || g.tool === 'fishing_trap') { top = p.catches[0]?.itemId ?? null; break outer; }
        } else top = recipe?.makes?.[0]?.itemId ?? null;
        return {
            type: t?.typeId, drop: drop?.getAttribute('data-drop-bubble') ?? null,
            sprites: drop ? drop.querySelectorAll('[data-bubble-sprite]').length : 0,
            cardTop: top, makes: recipe?.makes?.map(m => m.itemId + ':' + m.chance) ?? null,
            name: o?.querySelector('[data-token-name]')?.textContent ?? null,
            worker: B.workerOf('${id}')
        };
    })()`);

    const kinds = [
        ['bush_worked', report.scene.bush], ['vein', report.scene.vein], ['tree', report.scene.oak],
        ['field', report.scene.field], ['spot', report.scene.spot], ['station', report.scene.furnace],
        ['spawner', report.scene.spawner], ['camp', report.scene.camp], ['enemy', report.scene.enemy]
    ];
    for (const [kind, id] of kinds) {
        if (!id) { console.log('missing', kind); continue; }
        await away();
        const c = await centreOf(id);
        if (!c) { console.log('not drawn', kind); continue; }
        await mouse(Math.round(c.x) + 1, Math.round(c.y) + 4);
        await sleep(800);
        report.hovers[kind] = await probe(id);
        console.log(kind, JSON.stringify(report.hovers[kind]));
        await grab(`built_P3_${kind}`, c);
    }

    // A quick sweep across them: no bubble mounts.
    await away();
    let seen = false;
    for (const [, id] of kinds) {
        if (!id) continue;
        const c = await centreOf(id);
        if (!c) continue;
        await mouse(Math.round(c.x), Math.round(c.y));
        await sleep(120);
        seen = seen || !!(await page.evaluate(`!!document.querySelector('[data-drop-bubble]')`));
    }
    report.sweepShowedBubble = seen;
    console.log('sweep showed a bubble:', seen);
    await away();
    await sleep(500);

    report.restAfter = await restAudit();
    console.log('at rest, after:', JSON.stringify(report.restAfter));
    const d = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(here, 'built_P3_mat.png'), Buffer.from(d.data, 'base64'));
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'built_P3_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
