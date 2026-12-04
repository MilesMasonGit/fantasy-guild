// node cs_capture.mjs <url>
// The combat specials seen in the running game (headless Chrome, a throwaway profile, a new guild),
// each set up by clicking its QA panel button (Combat specials): the fight window with its log open,
// and the moment each special shows itself caught. Saves cs_*.png beside this file and cs_report.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5186/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { shots: [] };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 240000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);
    await page.evaluate(`(async () => { const W = await import('/src/ui/components/combat/fightWatch.js'); W.startFightWatch(); })()`);

    const rect = (sel) => page.evaluate(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const mouse = async (sel, press) => {
        const r = await rect(sel);
        if (!r) { console.log('no', sel); return false; }
        const x = Math.round(r.x + r.w / 2);
        const y = Math.round(r.y + r.h / 2);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
        if (press) {
            await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
            await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
        }
        return true;
    };
    const click = (sel) => mouse(sel, true);
    const hover = (sel) => mouse(sel, false);
    const away = () => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, pointerType: 'mouse' });
    const shoot = async (name, sel = null, pad = 24) => {
        let clip = { x: 0, y: 0, width: W, height: H, scale: 1 };
        if (sel) {
            const r = await rect(sel);
            if (!r) { console.log('no', sel, 'for', name); return; }
            clip = { x: Math.max(0, Math.round(r.x - pad)), y: Math.max(0, Math.round(r.y - pad)), width: Math.round(r.w + 2 * pad), height: Math.round(r.h + 2 * pad), scale: 1 };
        }
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };
    // Step the game until `sel` shows (or `ms` of game time pass), then freeze every splash where it stands.
    const until = (sel, ms = 60000) => page.evaluate(`(async () => {
        for (let t = 0; t < ${ms}; t += 100) {
            if (document.querySelector('${sel}')) break;
            window.Game.GameLoop.runHandlers(100);
            await new Promise(r => setTimeout(r, 15));
        }
        await new Promise(r => setTimeout(r, 90));
        const found = !!document.querySelector('${sel}');
        for (const a of document.getAnimations()) if (a.effect?.target?.closest?.('[data-fight-landed], [data-mat-fx]')) a.pause();
        return found;
    })()`);
    const play = () => page.evaluate(`document.getAnimations().forEach(a => a.play())`);
    const logLines = (match) => page.evaluate(`[...document.querySelectorAll('[data-fight-panel] [data-fight-log-line]')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()).filter(t => ${match}.test(t)).slice(-4)`);

    /** One scene, by its QA button: the hero it adds, its fight window open with the log. */
    async function scene(id, heroName) {
        await click('[aria-label="Open QA Dashboard"]');
        await sleep(600);
        await page.evaluate(`document.querySelector('[data-qa-special-scene="${id}"]')?.click()`);
        await sleep(300);
        const status = await page.evaluate(`document.querySelector('[data-qa-special-status]')?.textContent`);
        // The panel's own close X, in its header.
        await page.evaluate(`document.querySelector('[data-testid="qa-panel"] button')?.click()`);
        await sleep(400);
        const heroId = await page.evaluate(`(async () => {
            const BC = await import('/src/systems/board/BoardCombat.js');
            const W = await import('/src/ui/components/combat/fightWatch.js');
            const hero = window.Game.HeroManager.getAllHeroes().filter(h => h.name === '${heroName}').pop();
            for (let n = 0; n < 1200 && !(W.fightsOf(hero.id).current && BC.tradingBlows(hero.id)); n++) window.Game.GameLoop.runHandlers(50);
            const P = await import('/src/ui/components/combat/fightPanelStore.js');
            P.closeFightPanel();
            P.openFightPanel(hero.id, null, 1);
            return hero.id;
        })()`);
        report[id] = { status, heroId };
        console.log(id, status);
        await sleep(1000);
        report[id].panelClosed = !(await rect('[data-testid="qa-panel"]'));
        await click('[data-fight-log-toggle]');
        await sleep(400);
        return heroId;
    }
    const recall = (heroId) => page.evaluate(`(async () => { const F = await import('/src/systems/board/Flags.js'); F.furl('${heroId}'); })()`);

    // Berserk: the doubled hit and its line; the Post's doubled hits in the log.
    let hero = await scene('berserk', 'QA Berserker');
    report.berserk.splash = await until(`[data-fight-panel] [data-fight-landed="hero"][data-fight-landed-kind="hit"]`);
    report.berserk.hit = await page.evaluate(`document.querySelector('[data-fight-panel] [data-fight-stat="hit"] [data-fight-side="hero"]')?.textContent`);
    report.berserk.log = await logLines('/hits|crits/');
    await shoot('cs_berserk_window', '[data-fight-panel]', 16);
    await play();
    await hover('[data-fight-panel] [data-fight-stat="hit"] [data-fight-side="hero"] .cursor-help');
    await sleep(500);
    await shoot('cs_berserk_hit_tip', '[data-fight-panel]', 140);
    await away();
    await hover('[data-fight-panel] [data-fight-stat="resists"] [data-fight-side="hero"] .cursor-help');
    await sleep(500);
    await shoot('cs_berserk_resists_tip', '[data-fight-panel]', 140);
    await away();
    await recall(hero);

    // Elemental Edge: every hit Fire, Weak!
    hero = await scene('edge', 'QA Flame Blade');
    report.edge.splash = await until(`[data-fight-panel] [data-fight-landed="enemy"] [data-fight-landed-verdict="weak"]`);
    report.edge.log = await logLines('/hits|crits/');
    await shoot('cs_edge_window', '[data-fight-panel]', 16);
    await play();
    await recall(hero);

    // Vampiric: the heal line and the green splash on the hero.
    hero = await scene('vampiric', 'QA Leech');
    // What the window was told, to say why if no heal splash shows.
    await page.evaluate(`(async () => { const W = await import('/src/ui/components/combat/fightWatch.js'); window.__cs = []; W.subscribeMoments((m) => window.__cs.push(m.kind + ':' + m.on)); })()`);
    report.vampiric.splash = await until(`[data-fight-panel] [data-fight-landed="hero"][data-fight-landed-kind="heal"]`);
    report.vampiric.log = await logLines('/Vampiric/');
    report.vampiric.moments = await page.evaluate(`[...new Set(window.__cs)]`);
    report.vampiric.landedNow = await page.evaluate(`[...document.querySelectorAll('[data-fight-panel] [data-fight-landed]')].map(e => e.getAttribute('data-fight-landed') + ':' + e.getAttribute('data-fight-landed-kind'))`);
    await shoot('cs_vampiric_window', '[data-fight-panel]', 16);
    await play();
    await recall(hero);

    // Pickpocket: the bag line; the item beside the enemy on the mat.
    hero = await scene('pickpocket', 'QA Pickpocket');
    await page.evaluate(`(async () => { for (let i = 0; i < 400; i++) { window.Game.GameLoop.runHandlers(100); if ([...document.querySelectorAll('[data-fight-panel] [data-fight-log-line]')].some(e => /takes .+ from/.test(e.textContent))) break; await new Promise(r => setTimeout(r, 10)); } })()`);
    await sleep(400);
    report.pickpocket.log = await logLines('/takes .+ from/');
    await shoot('cs_pickpocket_window', '[data-fight-panel]', 16);
    await recall(hero);

    // Bounty Hunter: the Drops line naming the bounty.
    hero = await scene('bounty', 'QA Bounty Hunter');
    // The Drops line belongs to the fight just won: step until one is won, then open Last fight.
    report.bounty.won = await page.evaluate(`(async () => {
        const W = await import('/src/ui/components/combat/fightWatch.js');
        for (let i = 0; i < 600; i++) {
            window.Game.GameLoop.runHandlers(100);
            if ((W.fightsOf('${hero}').last?.log || []).some(l => l.key === 'drops')) return true;
            await new Promise(r => setTimeout(r, 10));
        }
        return false;
    })()`);
    await sleep(300);
    await click('[data-fight-log-tab="last"]');
    await sleep(400);
    report.bounty.log = await logLines('/Drops/');
    await shoot('cs_bounty_window', '[data-fight-panel]', 16);
    await recall(hero);

    // Antivenom: every Bite lands, its Venom never does.
    hero = await scene('antivenom', 'QA Warded');
    await page.evaluate(`(async () => { for (let i = 0; i < 300; i++) { window.Game.GameLoop.runHandlers(100); if ([...document.querySelectorAll('[data-fight-panel] [data-fight-log-line]')].filter(e => /can.t land/.test(e.textContent)).length >= 2) break; await new Promise(r => setTimeout(r, 10)); } })()`);
    await sleep(400);
    report.antivenom.log = await logLines('/Venom|Bite/');
    await shoot('cs_antivenom_window', '[data-fight-panel]', 16);
    await recall(hero);

    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'cs_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
