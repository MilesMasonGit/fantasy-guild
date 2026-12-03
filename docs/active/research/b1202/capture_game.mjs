// node capture_game.mjs <url>
// The combat card in the running game (headless Chrome, a throwaway profile, a new guild): a Goblin
// placed by the QA tool, the first hero ordered onto it, the fight window opened. Saves the window
// mid-fight, at an attack row's flash, hovering an attack, and at the result, as PNGs beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5437/'] = process.argv.slice(2);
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
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    report.scene = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        Q.levelAllHeroes(4);
        Q.healEveryone();
        const placed = Q.devPlaceToken('token_goblin');
        const hs = window.GameState.state.heroes;
        const heroId = hs[0]?.id;
        const order = F.orderToken(heroId, B.getTokenById(placed.instance.id));
        return { heroId, enemy: placed?.instance?.id, order: !!order };
    })()`);
    console.log('scene', report.scene);
    const heroId = report.scene.heroId;

    report.engaged = await page.evaluate(`(async () => {
        const W = await import('/src/ui/components/combat/fightWatch.js');
        W.startFightWatch();
        for (let i = 0; i < 1200 && !W.fightsOf('${heroId}').current; i++) window.Game.GameLoop.runHandlers(50);
        const P = await import('/src/ui/components/combat/fightPanelStore.js');
        P.openFightPanel('${heroId}', null, 1);
        // Moments as they come, for the flash.
        window.__swings = 0;
        W.subscribeMoments((m) => { if (m.heroId === '${heroId}' && m.by === 'enemy') window.__swings++; });
        return !!W.fightsOf('${heroId}').current;
    })()`);
    console.log('engaged', report.engaged);
    await sleep(1500);

    const shoot = async (name, pad = { l: 20, r: 20, t: 20, b: 20 }, sel = '[data-fight-panel]') => {
        const r = await page.evaluate(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
        if (!r) { console.log('no', sel, 'for', name); return; }
        const clip = { x: Math.max(0, Math.round(r.x - pad.l)), y: Math.max(0, Math.round(r.y - pad.t)), width: Math.round(r.w + pad.l + pad.r), height: Math.round(r.h + pad.t + pad.b), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };

    // Step the fight a little, not to its swing, for the mid-fight look.
    await page.evaluate(`(() => { for (let i = 0; i < 20; i++) window.Game.GameLoop.runHandlers(50); })()`);
    await sleep(900);
    await shoot('1_mid_fight');
    report.midText = await page.evaluate(`document.querySelector('[data-fight-panel]')?.innerText`);

    // The flash: step until the enemy swings, then hold its first step.
    report.flash = await page.evaluate(`(async () => {
        const before = window.__swings;
        for (let i = 0; i < 400 && window.__swings === before; i++) window.Game.GameLoop.runHandlers(50);
        await new Promise(r => setTimeout(r, 60));
        const anims = document.getAnimations().filter(a => a.animationName === 'gi-fight-move-flash');
        anims.forEach(a => { a.pause(); a.currentTime = 0; });
        const row = document.querySelector('[data-fight-move-flash="true"]');
        return { swung: window.__swings > before, row: row?.getAttribute('data-fight-move') ?? null, anims: anims.length };
    })()`);
    console.log('flash', report.flash);
    await shoot('2_move_flash');

    // Hover an attack: its tooltip names the damage type.
    await sleep(900);
    const row = await page.evaluate(`(() => { const e = document.querySelector('[data-fight-move]'); const b = e.getBoundingClientRect(); return { x: b.x + 30, y: b.y + b.height / 2 }; })()`);
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(row.x), y: Math.round(row.y), pointerType: 'mouse' });
    await sleep(900);
    report.tooltip = await page.evaluate(`(() => [...document.querySelectorAll('[role="tooltip"], [data-tooltip]')].map(e => e.innerText).join(' | '))()`);
    await shoot('3_attack_hover', { l: 260, r: 260, t: 40, b: 60 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W - 20, y: 40, pointerType: 'mouse' });

    // The result: step until the fight ends.
    report.ended = await page.evaluate(`(async () => {
        const W = await import('/src/ui/components/combat/fightWatch.js');
        for (let i = 0; i < 4000 && W.fightsOf('${heroId}').current; i++) window.Game.GameLoop.runHandlers(50);
        return W.fightsOf('${heroId}').last?.outcome ?? null;
    })()`);
    console.log('ended', report.ended);
    await sleep(1200);
    await shoot('4_result');
    report.endText = await page.evaluate(`document.querySelector('[data-fight-panel]')?.innerText`);
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'game_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
