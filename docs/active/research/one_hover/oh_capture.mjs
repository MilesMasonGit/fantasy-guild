// node oh_capture.mjs [url]
// Brief 1210 Q6 (T-946): one hover at a time, in the running game. A new guild; loot dropped on a
// Redberry Bush and hovered (only the loot's title); a hero working a Token and hovered (only the
// hero); and the still-pointer rule: the pointer rests on a Token, a hero walks under it and stands
// there, the Token keeps the hover; one pixel of pointer move and the hero has it. Writes the shots
// and oh_report.json beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5414/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { shots: [] };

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
    for (let i = 0; i < 3; i++) {
        await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
        await sleep(400);
    }

    const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    const boxOf = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const union = async (sels) => {
        const bs = (await Promise.all(sels.map(boxOf))).filter(Boolean);
        if (!bs.length) return null;
        const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
        return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
    };
    const shoot = async (name, r, pad = 60, scale = 2) => {
        if (!r) { console.log('no box for', name); return; }
        const clip = { x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)), width: Math.round(r.w + 2 * pad), height: Math.round(r.h + 2 * pad), scale };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(700); };
    const tick = (n) => page.evaluate(`(() => { for (let i = 0; i < ${n}; i++) window.Game.GameLoop.runHandlers(100); })()`);
    const tokenSel = (id) => `[data-token-art][data-token-id="${id}"]`;
    const heroSel = (id) => `[data-board-hero="${id}"]`;
    /** What the mat shows as hovered now: each Token raised (its badges over the heroes) or named, each hero outlined or named, each pile. */
    const hoverState = () => page.evaluate(`(async () => {
        const { MAT_Z } = await import('/src/ui/components/board/matLayers.js');
        const raised = [...document.querySelectorAll('[data-token-overlay]')].filter(e => e.style.zIndex === String(MAT_Z.HOVERED_BADGES)).map(e => e.getAttribute('data-token-overlay'));
        const tokenNamed = [...document.querySelectorAll('[data-token-overlay]')].filter(e => e.querySelector('[data-token-name]')).map(e => e.getAttribute('data-token-overlay'));
        const heroHovered = [...document.querySelectorAll('[data-board-hero]')].filter(e => e.getAttribute('data-outline') === 'hover').map(e => e.getAttribute('data-board-hero'));
        const heroNamed = [...document.querySelectorAll('[data-board-hero]')].filter(e => e.querySelector('[data-token-name]')).map(e => e.getAttribute('data-board-hero'));
        const lootHovered = [...document.querySelectorAll('[data-loot-hovered="true"]')].map(e => e.getAttribute('data-loot-id'));
        const lootNamed = [...document.querySelectorAll('[data-loot-name]')].map(e => e.textContent);
        return { raised, tokenNamed, heroHovered, heroNamed, lootHovered, lootNamed };
    })()`);

    // Heroes for the scene.
    await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        Q.levelAllHeroes(10);
        Q.healEveryone();
        Q.devFillBank();
        Q.giveOldKitAndSay();
        Q.spawnParty();
    })()`);
    // Their level-ups' floats fade first.
    await sleep(30000);

    // 1. Loot lying on a Redberry Bush, hovered: only the loot's title.
    report.bush = await page.evaluate(`(async () => {
        const S = await import('/src/systems/board/SpriteLayer.js');
        const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const { EventBus } = await import('/src/systems/core/EventBus.js');
        const { BOARD_EVENTS } = await import('/src/systems/board/boardEvents.js');
        const hall = B.tokens().find(t => t.typeId === 'token_guild_hall') || B.tokens()[0];
        // A Bush on open ground, nothing else near it.
        const inst = B.createTokenInstance('token_redberry_bush', R.tokenStartingUses('token_redberry_bush'));
        let bush = null;
        for (let r = 420; r <= 900 && !bush; r += 60) for (let a = 0; a < 16 && !bush; a++) {
            const p = { x: hall.x + Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), y: hall.y + Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.5) };
            if (B.tokens().some(t => Math.hypot(t.x - p.x, t.y - p.y) < 260)) continue;
            if (P.placeTokenAt(inst, p).success) bush = inst;
        }
        if (!bush) return null;
        const pile = S.addSprite('item', 'item_copper_ore', 3, { centre: { x: bush.x, y: bush.y } });
        // Lying on the Bush itself, a little above its middle (the drop scatters it).
        const rec = S.getSprites().find(x => x.id === pile.id);
        rec.x = bush.x; rec.y = bush.y - 10; rec.fromX = rec.x; rec.fromY = rec.y;
        EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, {});
        return { bush: bush.id, pile: pile?.id ?? null, at: { x: bush.x, y: bush.y } };
    })()`);
    console.log('bush', report.bush);
    await sleep(2500);
    {
        const { bush, pile } = report.bush;
        const lb = await boxOf(`[data-loot-id="${pile}"]`);
        await away();
        await mouse(Math.round(lb.x + lb.w / 2), Math.round(lb.y + lb.h / 2));
        await sleep(1000);
        report.lootOnBush = await hoverState();
        report.lootOnBush.bushSpeech = await page.evaluate(`!!document.querySelector('[data-token-speech="${bush}"]')`);
        await shoot('1_loot_on_bush_hovered', await union([tokenSel(bush), `[data-loot-id="${pile}"]`, `[data-loot-id="${pile}"] [data-loot-name]`]), 50);
        // Off the pile onto the bush: the pile flies to the Bank, the bush takes the hover.
        const q = await page.evaluate(`(() => {
            const b = document.querySelector('${tokenSel(bush)}').getBoundingClientRect();
            for (const fy of [0.6, 0.7, 0.5, 0.4, 0.8]) for (const fx of [0.5, 0.35, 0.65, 0.25, 0.75]) {
                const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
                const e = document.elementFromPoint(x, y);
                if (!e?.closest('[data-board-hero], [data-loot-id]')) return { x, y };
            }
            return null;
        })()`);
        report.offPileOntoBush_point = q;
        await mouse(q.x, q.y);
        await sleep(1000);
        report.offPileOntoBush = await hoverState();
        report.offPileOntoBush.pileGone = !(await boxOf(`[data-loot-id="${pile}"]`));
        await away();
    }

    // 2. A hero sent to a spot on open ground; a Token is then set under their figure, so the hero
    // stands in front of it. The pointer on the hero (and on that Token): only the hero.
    report.work = await page.evaluate(`(async () => {
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        const ids = window.GameState.state.heroes.map(h => h.id);
        const hall = B.tokens().find(t => t.typeId === 'token_guild_hall') || B.tokens()[0];
        let spot = null;
        for (let r = 420; r <= 900 && !spot; r += 60) for (let a = 8; a < 24 && !spot; a++) {
            const p = { x: hall.x + Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), y: hall.y + Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.5) };
            if (B.tokens().every(t => Math.hypot(t.x - p.x, t.y - p.y) > 320)) spot = p;
        }
        const r = F.orderSpot(ids[0], spot);
        return { hero: ids[0], spot, ordered: r?.success !== false, ids };
    })()`);
    console.log('work', report.work);
    await tick(250);
    await sleep(2500);
    const walker = report.work.hero;
    report.work.status = await page.evaluate(`(async () => { const F = await import('/src/systems/board/Flags.js'); return F.statusOf(${JSON.stringify(walker)}).state; })()`);
    // A Token set under the hero's figure: tried at points down the figure until one is allowed.
    report.still = await page.evaluate(`(async () => {
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const { pointerToMat } = await import('/src/ui/components/board/matPoint.js');
        const mat = document.querySelector('[data-mat-board]').getBoundingClientRect();
        const b = document.querySelector('${heroSel(walker)}').getBoundingClientRect();
        for (const typeId of ['token_oak_tree', 'token_redberry_bush']) {
            for (let fy = 0.85; fy >= 0.3; fy -= 0.05) for (const fx of [0.5, 0.4, 0.6]) {
                const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
                const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
                const at = pointerToMat({ x, y }, mat);
                if (!P.placeTokenAt(inst, { x: Math.round(at.x), y: Math.round(at.y) }).success) continue;
                return { token: inst.id, typeId, placedAt: { x, y } };
            }
        }
        return { token: null };
    })()`);
    console.log('still', report.still);
    if (!report.still.token) throw new Error('no Token set under the hero');
    await sleep(1500);
    const { token } = report.still;
    const find = () => page.evaluate(`(async () => {
        const F = await import('/src/systems/board/Flags.js');
        const { pointerToMat } = await import('/src/ui/components/board/matPoint.js');
        const mat = document.querySelector('[data-mat-board]').getBoundingClientRect();
        const b = document.querySelector('${heroSel(walker)}').getBoundingClientRect();
        for (let fy = 0.85; fy >= 0.2; fy -= 0.05) for (let fx = 0.2; fx <= 0.8; fx += 0.1) {
            const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
            if (document.elementFromPoint(x, y)?.closest('[data-board-hero]')?.getAttribute('data-board-hero') !== ${JSON.stringify(walker)}) continue;
            if (F.tokenAtPoint(pointerToMat({ x, y }, mat))?.id === ${JSON.stringify(token)}) return { x, y };
        }
        return null;
    })()`);
    const p = await find();
    report.still.point = p;
    if (!p) throw new Error('no point on both the hero and the Token');
    await away();
    await mouse(p.x, p.y);
    await sleep(1000);
    report.heroOnToken = await hoverState();
    await shoot('2_hero_in_front_of_token_hovered', await union([tokenSel(token), heroSel(walker), `${heroSel(walker)} [data-token-name]`]), 50);
    await away();

    // 3. The still-pointer rule: the hero is sent away; the pointer rests on that point, on the
    // Token; the hero walks back to work under the still pointer and stands there. The Token keeps
    // the hover; one pixel of move gives it to the hero.
    {
        // Sent away, out of the way.
        await page.evaluate(`(async () => { const F = await import('/src/systems/board/Flags.js'); F.orderSpot(${JSON.stringify(walker)}, { x: ${report.work.spot.x} - 600, y: ${report.work.spot.y} }); })()`);
        await tick(200);
        await sleep(1500);
        report.still.walkerGoneFromPoint = await page.evaluate(`document.elementFromPoint(${p.x}, ${p.y})?.closest('[data-board-hero]') == null`);
        await away();
        await mouse(p.x, p.y);
        await sleep(1000);
        report.still.beforeWalk = await hoverState();
        // Back to the same spot under the still pointer, walked in real time.
        await page.evaluate(`(async () => {
            const F = await import('/src/systems/board/Flags.js');
            const B = await import('/src/systems/board/BoardState.js');
            F.orderSpot(${JSON.stringify(walker)}, ${JSON.stringify(report.work.spot)});
        })()`);
        const samples = [];
        for (let i = 0; i < 240; i++) {
            await sleep(150);
            const s = await hoverState();
            s.heroUnderPointer = await page.evaluate(`document.elementFromPoint(${p.x}, ${p.y})?.closest('[data-board-hero]')?.getAttribute('data-board-hero') ?? null`);
            samples.push(s);
            if (s.heroUnderPointer === walker && samples.filter(x => x.heroUnderPointer === walker).length > 8) break;
        }
        await sleep(600);
        report.still.samples = samples.length;
        report.still.heroWasUnderPointer = samples.some(s => s.heroUnderPointer === walker);
        report.still.walkerEverHovered = samples.some(s => s.heroHovered.includes(walker));
        report.still.tokenKeptHover = samples.every(s => s.raised.includes(token));
        report.still.afterWalk = await hoverState();
        report.still.afterWalk.heroUnderPointer = await page.evaluate(`document.elementFromPoint(${p.x}, ${p.y})?.closest('[data-board-hero]')?.getAttribute('data-board-hero') ?? null`);
        await shoot('3a_still_pointer_token_keeps_hover', await union([tokenSel(token), heroSel(walker), `[data-token-overlay="${token}"] [data-token-name]`]), 60);
        // One pixel of move: the hero under the pointer takes it.
        await mouse(p.x + 1, p.y);
        await sleep(1000);
        report.still.afterMove = await hoverState();
        await shoot('3b_moved_one_pixel_hero_takes_hover', await union([tokenSel(token), heroSel(walker), `${heroSel(walker)} [data-token-name]`]), 60);
    }
    report.consoleErrors = page.consoleErrors;
} finally {
    writeFileSync(path.join(here, 'oh_report.json'), JSON.stringify(report, null, 2));
    await chrome.close();
}
