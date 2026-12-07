// node ol_capture.mjs <url>
// Outlines mean one thing each, in the running game (headless Chrome, a throwaway profile, a new
// guild). Saves PNGs beside this file: a hovered Token (white); a hovered hero with its Token
// (white); an open card's Token (gold); an open hero (gold); a picked Bank tile and a picked map
// place (gold); Search with matches bright and the rest dimmed; the Token Summary's "look here";
// a finished cycle with no blink (two frames around it).
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5402/', only = ''] = process.argv.slice(2);
const W = 1600;
const H = 1000;
const report = {};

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
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    const boxOf = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const shoot = async (name, sel, pad = 40) => {
        const r = typeof sel === 'string' ? await boxOf(sel) : sel;
        if (!r) { console.log('no', sel, 'for', name); return; }
        const clip = { x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)), width: Math.round(r.w + 2 * pad), height: Math.round(r.h + 2 * pad), scale: name.startsWith('5') ? 1 : 3 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const centre = async (sel) => { const r = await boxOf(sel); return r ? { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) } : null; };
    const away = () => page.mouse('mouseMoved', 5, H - 5);
    const outlineOf = (sel) => page.evaluate(`document.querySelector(${JSON.stringify(sel)})?.getAttribute('data-outline') ?? null`);

    // The scene: an Oak Tree the first hero works, a Copper vein beside it, one Goblin.
    report.scene = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        Q.levelAllHeroes(10);
        Q.healEveryone();
        Q.devFillBank();
        Q.giveOldKitAndSay();
        const heroId = window.GameState.state.heroes[0]?.id;
        let tree = null, order = null;
        for (const typeId of ['token_redberry_bush', 'token_oak_tree', 'token_wheat_field']) {
            tree = Q.devPlaceToken(typeId)?.instance;
            order = F.orderToken(heroId, B.getTokenById(tree.id));
            if (order?.success !== false) break;
        }
        const vein = Q.devPlaceToken('token_copper_ore_vein')?.instance;
        return { heroId, tree: tree?.id, treeType: tree?.typeId, vein: vein?.id, order };
    })()`);
    console.log('scene', report.scene);
    const { heroId, tree, vein, treeType } = report.scene;
    const treeSel = `[data-token-art][data-token-id="${tree}"]`;
    const veinSel = `[data-token-art][data-token-id="${vein}"]`;
    const heroSel = `[data-board-hero="${heroId}"]`;

    // 7. A finished cycle: no blink. Step one tick at a time, a picture before each; when the cycle
    // ends, keep the last picture before it and take one straight after.
    await page.evaluate(`(() => {
        window.__cycles = 0;
        window.__rings = 0;
        window.Game.EventBus.subscribe('board:cycle_complete', (p) => { if (p?.instanceId === ${JSON.stringify(tree)}) window.__cycles++; });
        const obs = new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && n.matches?.('[data-fx-ring]')) window.__rings++; });
        obs.observe(document.body, { childList: true, subtree: true });
    })()`);
    {
        const clipOf = async () => { const r = await boxOf(treeSel); return { x: Math.round(r.x - 40), y: Math.round(r.y - 40), width: Math.round(r.w + 80), height: Math.round(r.h + 80), scale: 3 }; };
        let last = null;
        let ended = false;
        for (let i = 0; i < 600 && !ended; i++) {
            const staffed = await page.evaluate(`document.querySelector(${JSON.stringify(treeSel)})?.getAttribute('data-tile-staffed') === 'true'`);
            if (staffed) last = (await page.send('Page.captureScreenshot', { format: 'png', clip: await clipOf() })).data;
            await page.evaluate(`window.Game.GameLoop.runHandlers(100)`);
            await sleep(30);
            ended = (await page.evaluate(`window.__cycles`)) > 0;
            report.cycleStep = i;
        }
        if (ended) {
            writeFileSync(path.join(here, '7a_cycle_before_end.png'), Buffer.from(last, 'base64'));
            await sleep(16);
            writeFileSync(path.join(here, '7b_cycle_just_ended_no_blink.png'), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png', clip: await clipOf() })).data, 'base64'));
            await sleep(200);
            console.log('saved 7a, 7b');
        }
        report.afterEnd = { ended, fxRings: await page.evaluate(`window.__rings`), outline: await outlineOf(treeSel) };
    }

    // 1. A hovered Token: white.
    let c = await centre(veinSel);
    await page.mouse('mouseMoved', c.x, c.y);
    await sleep(700);
    report.hoverToken = await outlineOf(veinSel);
    await shoot('1_hovered_token_white', veinSel);
    await away();
    await sleep(500);

    // 2. A hovered hero: the hero and their Token white.
    c = await centre(heroSel);
    await page.mouse('mouseMoved', c.x, c.y - 10);
    await sleep(700);
    report.hoverHero = { hero: await outlineOf(heroSel), token: await outlineOf(treeSel) };
    {
        const a = await boxOf(heroSel);
        const b = await boxOf(treeSel);
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        await shoot('2_hovered_hero_and_token_white', { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y });
    }
    await away();
    await sleep(500);

    // 3. An open card's Token: gold (the pointer moved off it).
    c = await centre(veinSel);
    await page.mouse('mouseMoved', c.x, c.y);
    await page.mouse('mousePressed', c.x, c.y, { button: 'right', buttons: 2, clickCount: 1 });
    await page.mouse('mouseReleased', c.x, c.y, { button: 'right', buttons: 0, clickCount: 1 });
    await sleep(600);
    await away();
    await sleep(700);
    report.openCard = await outlineOf(veinSel);
    await shoot('3_open_card_token_gold', veinSel);
    await page.key('Escape');
    await sleep(500);

    // 4. An open hero: gold, and their Token not lit.
    await page.evaluate(`window.Game.EventBus.publish('inspect_hero', { heroId: ${JSON.stringify(heroId)} })`);
    await sleep(900);
    await away();
    await sleep(500);
    report.openHero = { hero: await outlineOf(heroSel), token: await outlineOf(treeSel) };
    {
        const a = await boxOf(heroSel);
        const b = await boxOf(treeSel);
        const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y);
        await shoot('4_open_hero_gold', { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y });
    }
    await page.key('Escape');
    await sleep(600);

    // 5. Search: Nodes; matches as they are, the rest dimmed, no outline.
    await page.evaluate(`(async () => { const F = await import('/src/ui/hooks/useMatFind.js'); F.setFindCategory(F.FIND_CATEGORY.NODES); })()`);
    await sleep(700);
    report.search = await page.evaluate(`(() => [...document.querySelectorAll('[data-token-art]')].map(e => [e.getAttribute('data-token-type'), e.getAttribute('data-find'), e.getAttribute('data-outline')].join(' ')).join(' | '))()`);
    await shoot('5_search_nodes_dimmed', { x: 0, y: 0, w: W, h: H }, 0);
    await page.evaluate(`(async () => { const F = await import('/src/ui/hooks/useMatFind.js'); F.clearMatFind(); })()`);
    await sleep(500);

    // 6. Look here: hover the Token Summary's row for the Oak Tree.
    const badge = await centre('[data-mat-cap-badge], [data-token-summary]');
    report.badge = badge;
    if (badge) {
        await page.mouse('mouseMoved', badge.x, badge.y);
        await sleep(600);
        const row = await centre(`[data-token-summary-row="${treeType}"]`);
        report.row = row;
        if (row) {
            await page.mouse('mouseMoved', row.x, row.y);
            await sleep(600);
        }
    }
    report.look = await outlineOf(treeSel);
    if (report.look !== 'look') {
        // Fall back to the same call the row makes.
        await page.evaluate(`(async () => { const T = await import('/src/ui/components/board/tokenHighlight.js'); T.highlightType(${JSON.stringify(treeType)}); })()`);
        await sleep(500);
        report.lookFallback = await outlineOf(treeSel);
    }
    report.lookCopies = await page.evaluate(`document.querySelectorAll(${JSON.stringify(treeSel + ' [data-sprite-ring="look"] [data-ring-copy]')}).length`);
    report.lookCopyStyle = await page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(treeSel + ' [data-ring-copy]')}); if (!e) return null; const s = getComputedStyle(e); return { bg: s.backgroundImage.slice(0, 80), pos: s.backgroundPosition, size: s.backgroundSize, left: s.left, top: s.top }; })()`);
    await shoot('6_look_here_summary_row', treeSel);
    await page.evaluate(`(async () => { const T = await import('/src/ui/components/board/tokenHighlight.js'); T.highlightType(null); })()`);
    await away();
    await sleep(500);

    // 6b. A hovered banner about the working hero: look here on the hero (a sheet: the copies follow its frame).
    await page.evaluate(`(async () => { const H = await import('/src/ui/components/notifications/bannerHighlight.js'); H.outlineSubjects([{ type: 'hero', id: ${JSON.stringify(heroId)} }]); })()`);
    await sleep(500);
    report.bannerHero = await outlineOf(heroSel);
    await shoot('6b_look_here_banner_hero', heroSel);
    await page.evaluate(`(async () => { const H = await import('/src/ui/components/notifications/bannerHighlight.js'); H.outlineSubjects([]); })()`);
    await sleep(300);

    // 8. The Bank: a picked tile is gold.
    await page.evaluate(`[...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click()`);
    await sleep(400);
    report.bankButton = await centre('[id="bank-bubble-target"]');
    if (report.bankButton) await page.click(report.bankButton.x, report.bankButton.y);
    await sleep(2500);
    report.bankItems = await page.evaluate(`document.querySelectorAll('[data-bank-item]').length`);
    const tile = await centre('[data-bank-item]');
    report.bankTile = tile;
    if (tile) {
        await page.click(tile.x, tile.y);
        await sleep(700);
        await away();
        await sleep(400);
        report.bankPicked = await page.evaluate(`(() => { const e = document.querySelector('[data-bank-item-inspected]'); return e ? { id: e.getAttribute('data-bank-item'), border: getComputedStyle(e).borderTopColor } : null; })()`);
        const sel = report.bankPicked ? `[data-bank-item="${report.bankPicked.id}"]` : '[data-bank-item]';
        const b = await boxOf(sel);
        await shoot('8_bank_tile_picked_gold', b ? { x: b.x - 80, y: b.y - 80, w: b.w + 160, h: b.h + 160 } : null, 0);
    }
    await page.key('Escape');
    await sleep(600);

    // 9. The World Map: a picked place is gold.
    report.atlasButton = await centre('[id="atlas-bubble-target"]');
    if (report.atlasButton) await page.click(report.atlasButton.x, report.atlasButton.y);
    await sleep(2000);
    const cell = await page.evaluate(`(() => { const e = [...document.querySelectorAll('[data-world-cell], [data-cell-id]')][3]; if (!e) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), id: e.getAttribute('data-world-cell') || e.getAttribute('data-cell-id') }; })()`);
    report.cell = cell;
    if (cell) {
        await page.click(cell.x, cell.y);
        await sleep(800);
        await away();
        await sleep(500);
        report.mapOutline = await page.evaluate(`(() => [...document.querySelectorAll('[data-world-outline]')].map(e => [e.getAttribute('data-world-outline'), e.getAttribute('data-world-outline-kind'), e.getAttribute('stroke')].join(' ')).join(' | '))()`);
        await shoot('9_map_place_picked_gold', { x: cell.x - 140, y: cell.y - 110, w: 280, h: 220 }, 0);
    }
} finally {
    console.log(JSON.stringify(report, null, 1));
    await chrome.close?.();
}
