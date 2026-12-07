// node hh_capture.mjs <url>
// Heroes hover like Tokens, a hurt enemy's bar at rest, the card's small fixes, in the running
// game (headless Chrome, a throwaway profile, a new guild). Saves PNGs beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5404/'] = process.argv.slice(2);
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
    const union = async (sels) => {
        const bs = (await Promise.all(sels.map(boxOf))).filter(Boolean);
        if (!bs.length) return null;
        const x = Math.min(...bs.map(b => b.x)), y = Math.min(...bs.map(b => b.y));
        return { x, y, w: Math.max(...bs.map(b => b.x + b.w)) - x, h: Math.max(...bs.map(b => b.y + b.h)) - y };
    };
    const shoot = async (name, sel, pad = 40, scale = 2) => {
        const r = typeof sel === 'string' ? await boxOf(sel) : sel;
        if (!r) { console.log('no', sel, 'for', name); return; }
        const clip = { x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)), width: Math.round(r.w + 2 * pad), height: Math.round(r.h + 2 * pad), scale };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const centre = async (sel) => { const r = await boxOf(sel); return r ? { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2) } : null; };
    const away = () => page.mouse('mouseMoved', 5, H - 5);
    const tick = (n) => page.evaluate(`(() => { for (let i = 0; i < ${n}; i++) window.Game.GameLoop.runHandlers(100); })()`);
    const heroSel = (id) => `[data-board-hero="${id}"]`;
    const doing = (id) => page.evaluate(`document.querySelector('[data-hero-doing="${id}"]')?.textContent ?? null`);
    /** Rest the pointer on a hero's figure; a hero's box is wider than the art, so aim a little high of centre. */
    const restOn = async (id) => {
        const c = await centre(heroSel(id));
        await page.mouse('mouseMoved', c.x, c.y - 10);
        await sleep(700);
    };

    // The heroes first; their level-ups' floats fade in about 30 s before anything is shot.
    await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        Q.levelAllHeroes(10);
        Q.healEveryone();
        Q.devFillBank();
        Q.giveOldKitAndSay();
        Q.spawnParty();
    })()`);
    await sleep(32000);

    // The scene: the first hero works a Tree; a party of four: one fights a Goblin Chief, one stands
    // idle at a spot (and is later knocked out); the last two stand well away.
    report.scene = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        const ids = window.GameState.state.heroes.map(h => h.id);
        const worker = ids[0];
        let tree = null;
        for (const typeId of ['token_oak_tree', 'token_redberry_bush', 'token_wheat_field']) {
            tree = Q.devPlaceToken(typeId)?.instance;
            if (F.orderToken(worker, B.getTokenById(tree.id))?.success !== false) break;
        }
        const enemy = Q.devPlaceToken('token_goblin_chief')?.instance || Q.devPlaceToken('token_goblin')?.instance;
        const fighter = ids[1];
        const fight = F.orderToken(fighter, B.getTokenById(enemy.id));
        const idler = ids[2];
        const c = { x: 700, y: 650 };
        F.orderSpot(idler, c);
        // The rest of the party stands well away, so their bubbles keep clear of the shots.
        F.orderSpot(ids[3], { x: 250, y: 250 });
        F.orderSpot(ids[4], { x: 330, y: 250 });
        return { ids, worker, tree: tree?.id, treeType: tree?.typeId, enemy: enemy?.id, enemyType: enemy?.typeId, fighter, fight, idler };
    })()`);
    console.log('scene', report.scene);
    const { worker, tree, enemy, fighter, idler, ids } = report.scene;
    const treeSel = `[data-token-art][data-token-id="${tree}"]`;
    const enemySel = `[data-token-art][data-token-id="${enemy}"]`;
    await tick(150);
    await sleep(1500);

    // 1. A working hero, rested on.
    await restOn(worker);
    report.working = await doing(worker);
    await shoot('1_hovered_working_hero', await union([heroSel(worker), `${heroSel(worker)} [data-hero-doing]`, treeSel]), 40);
    await away();
    await sleep(500);

    // 2. A fighting hero, rested on.
    report.fightState = await page.evaluate(`(async () => { const F = await import('/src/systems/board/Flags.js'); return F.statusOf(${JSON.stringify(fighter)}); })()`);
    await restOn(fighter);
    // A callout or a bubble passing over the line: wait for it to go (they are brief).
    for (let i = 0; i < 12; i++) {
        const covered = await page.evaluate(`(() => {
            const d = document.querySelector('[data-hero-doing="${fighter}"]');
            if (!d) return false;
            const a = d.getBoundingClientRect();
            return [...document.querySelectorAll('[data-callout-group], [data-hero-bubble-stack]')].some(e => {
                const b = e.getBoundingClientRect();
                return b.width > 0 && b.left < a.right && b.right > a.left && b.top < a.bottom && b.bottom > a.top;
            });
        })()`);
        report.fightCoveredTries = i;
        if (!covered) break;
        await sleep(1500);
    }
    report.fighting = await doing(fighter);
    await shoot('2_hovered_fighting_hero', await union([heroSel(fighter), `${heroSel(fighter)} [data-hero-doing]`, enemySel]), 50);
    await away();
    await sleep(500);

    // 3. An idle hero at a spot, rested on.
    await restOn(idler);
    report.idle = await doing(idler);
    await shoot('3_hovered_idle_hero', await union([heroSel(idler), `${heroSel(idler)} [data-hero-doing]`]), 50);
    await away();
    await sleep(500);

    // 4. A sweep: the name does not come at the old 150 ms rest.
    {
        const c = await centre(heroSel(idler));
        await page.mouse('mouseMoved', c.x, c.y - 10);
        await sleep(200);
        report.nameAt200ms = await page.evaluate(`!!document.querySelector('${heroSel(idler)} [data-token-name]')`);
        await sleep(400);
        report.nameAt600ms = await page.evaluate(`!!document.querySelector('${heroSel(idler)} [data-token-name]')`);
        await away();
        await sleep(400);
    }

    // 5. The fight goes on a while, then the hero is called home: the enemy is hurt, at rest.
    for (let i = 0; i < 40; i++) {
        const hp = await page.evaluate(`(async () => { const C = await import('/src/systems/board/BoardCombat.js'); const B = await import('/src/systems/board/BoardState.js'); const t = B.getTokenById(${JSON.stringify(enemy)}); return t ? C.enemyHealthOf(t) : null; })()`);
        report.enemyHp = hp;
        if (!hp || hp.current < hp.max * 0.7) break;
        await tick(10);
        await sleep(50);
    }
    await page.evaluate(`(async () => { const F = await import('/src/systems/board/Flags.js'); F.sendHome(${JSON.stringify(fighter)}); })()`);
    await sleep(1200);
    await away();
    report.hurtBar = await page.evaluate(`document.querySelector('[data-health-bar="enemy"][data-health-of="${enemy}"]')?.getAttribute('data-health-text') ?? null`);
    await shoot('4_hurt_enemy_at_rest_bar', enemySel, 50);

    // 7. The enemy's card: the health bar as every other, no bomb.
    {
        const c = await centre(enemySel);
        if (c) {
            await page.mouse('mouseMoved', c.x, c.y);
            await page.mouse('mousePressed', c.x, c.y, { button: 'right', buttons: 2, clickCount: 1 });
            await page.mouse('mouseReleased', c.x, c.y, { button: 'right', buttons: 0, clickCount: 1 });
            await sleep(900);
            await away();
            await sleep(400);
            report.enemyCard = await page.evaluate(`(() => { const c = document.querySelector('[data-token-card]'); if (!c) return null; return { kind: c.getAttribute('data-token-card'), bomb: !!c.querySelector('[data-demolish], [data-demolish-refusal]'), hp: c.querySelector('[data-card-hp] [data-hp-numbers]')?.textContent ?? null, tone: c.querySelector('[data-card-hp]')?.getAttribute('data-hp-tone') ?? null }; })()`);
            await shoot('6_enemy_card_health_bar_no_bomb', '[data-token-card]', 10, 2);
            await page.key('Escape');
            await sleep(500);
        }
    }

    // 8. A Token's card keeps its bomb.
    {
        const r = await boxOf(treeSel);
        const c = { x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h * 0.4) };
        await page.mouse('mouseMoved', c.x, c.y);
        await page.mouse('mousePressed', c.x, c.y, { button: 'right', buttons: 2, clickCount: 1 });
        await page.mouse('mouseReleased', c.x, c.y, { button: 'right', buttons: 0, clickCount: 1 });
        await sleep(900);
        await away();
        await sleep(400);
        report.treeCard = await page.evaluate(`(() => { const c = document.querySelector('[data-token-card]'); if (!c) return null; return { badges: [...c.querySelectorAll('[data-effect-badge]')].map(e => e.getAttribute('data-effect-badge')), heroChip: !!c.querySelector('[data-effect-badge="hero"]'), bomb: !!c.querySelector('[data-demolish], [data-demolish-refusal]') }; })()`);
        await shoot('8_token_card_keeps_bomb', '[data-token-card]', 10, 2);
        await page.key('Escape');
        await sleep(300);
    }
    // 6. A knocked-out hero, limping home, then healing; rested on.
    // The idle hero, knocked out as a lost fight does.
    report.ko = await page.evaluate(`(async () => {
        const C = await import('/src/systems/board/BoardCombat.js');
        const h = window.GameState.state.heroes.find(x => x.id === ${JSON.stringify(idler)});
        h.hp.current = 0;
        C.resolveStatusDefeat(h.id);
        return h.status;
    })()`);
    const koId = await page.evaluate(`window.GameState.state.heroes.find(h => h.status === 'wounded')?.id ?? null`);
    report.koId = koId;
    if (koId) {
        await sleep(600);
        if (await boxOf(heroSel(koId))) {
            await restOn(koId);
            report.limping = await doing(koId);
            await shoot('5a_hovered_limping_hero', await union([heroSel(koId), `${heroSel(koId)} [data-hero-doing]`]), 50);
            await away();
        }
        await tick(300);
        await sleep(1500);
        if (await boxOf(heroSel(koId))) {
            await restOn(koId);
            report.healing = await doing(koId);
            await sleep(1100);
            report.healingLater = await doing(koId);
            await shoot('5b_hovered_healing_hero', await union([heroSel(koId), `${heroSel(koId)} [data-hero-doing]`]), 50);
            await away();
        } else {
            report.healing = 'no body on the mat';
        }
    }
    await sleep(400);

    report.heroIds = ids;
} finally {
    console.log(JSON.stringify(report, null, 1));
    writeFileSync(path.join(here, 'hh_report.json'), JSON.stringify(report, null, 1));
    await chrome.close?.();
}
