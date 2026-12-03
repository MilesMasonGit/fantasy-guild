// node capture_f2.mjs <url>
// The minimized fight pane and the damage splashes in the running game (headless Chrome, a
// throwaway profile, a new guild): a Goblin placed by the QA tool, the first hero ordered onto it,
// the fight window opened then minimized. The pane is dragged by the mouse to another spot and
// caught with a splash on it; maximized by its button and caught with a splash over the target in
// the window; then minimized and closed by its X, the fight caught going on on the mat with its
// splash. Saves PNGs beside this file, and f2_report.json with what each step found.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5491/'] = process.argv.slice(2);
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

    report.scene = await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const B = await import('/src/systems/board/BoardState.js');
        Q.levelAllHeroes(4);
        Q.healEveryone();
        // A tough enemy, so one fight lasts the whole check.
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
        return !!W.fightsOf('${heroId}').current;
    })()`);
    console.log('engaged', report.engaged);
    await sleep(1500);

    const rect = (sel) => page.evaluate(`(() => { const e = document.querySelector('${sel}'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const click = async (sel) => {
        const r = await rect(sel);
        if (!r) { console.log('no', sel); return false; }
        const x = Math.round(r.x + r.w / 2);
        const y = Math.round(r.y + r.h / 2);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1, pointerType: 'mouse' });
        return true;
    };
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
    // Step the fight until a splash shows under `sel`, then freeze every splash where it stands.
    // Caught a frame or two in, while its drops fly.
    const untilSplash = (sel) => page.evaluate(`(async () => {
        for (let i = 0; i < 300; i++) {
            if (document.querySelector('${sel}')) break;
            window.Game.GameLoop.runHandlers(100);
            await new Promise(r => setTimeout(r, 20));
        }
        await new Promise(r => setTimeout(r, 90));
        const found = !!document.querySelector('${sel}');
        for (const a of document.getAnimations()) if (a.effect?.target?.closest?.('[data-fight-landed], [data-mat-fx]')) a.pause();
        return found;
    })()`);
    // Where each splash number stands on the screen: whole pixels or not.
    const splashPixels = () => page.evaluate(`(() => [...document.querySelectorAll('[data-fight-landed] [data-fight-landed-number], [data-mat-fx] [data-fight-float]')].map(e => {
        const b = e.getBoundingClientRect();
        return { where: e.closest('[data-fight-tab]') ? 'pane' : e.closest('[data-fight-panel]') ? 'window' : 'mat', text: e.textContent, x: b.x, y: b.y, whole: Number.isInteger(Math.round(b.x * 1000) / 1000) && Number.isInteger(Math.round(b.y * 1000) / 1000) };
    }))()`);

    // 1. Minimize, then drag the pane by its body to the top middle of the mat.
    await click(`[data-fight-minimize="${heroId}"]`);
    await sleep(600);
    const before = await rect(`[data-fight-tab="${heroId}"]`);
    report.paneBefore = before;
    {
        const x0 = Math.round(before.x + 60);
        const y0 = Math.round(before.y + before.h - 20);
        const x1 = 900;
        const y1 = 260;
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0, y: y0, pointerType: 'mouse' });
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', clickCount: 1, pointerType: 'mouse' });
        for (let i = 1; i <= 10; i++) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(x0 + (x1 - x0) * i / 10), y: Math.round(y0 + (y1 - y0) * i / 10), button: 'left', buttons: 1, pointerType: 'mouse' });
            await sleep(30);
        }
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x1, y: y1, button: 'left', clickCount: 1, pointerType: 'mouse' });
    }
    await sleep(600);
    report.paneAfter = await rect(`[data-fight-tab="${heroId}"]`);
    report.paneState = await page.evaluate(`(async () => { const P = await import('/src/ui/components/combat/fightPanelStore.js'); return P.fightWindows().map(w => ({ minimized: w.minimized, tabX: w.tabX, tabY: w.tabY })); })()`);
    console.log('pane', report.paneBefore, report.paneAfter, report.paneState);
    report.paneSplash = await untilSplash('[data-fight-tab] [data-fight-landed]');
    report.panePixels = await splashPixels();
    await shoot('5b_pane_close', `[data-fight-tab="${heroId}"]`, 40);
    await shoot('5_pane_moved_splash');
    await page.evaluate(`document.getAnimations().forEach(a => a.play())`);

    // 2. Maximize by its button: the window, a splash over the target.
    await click(`[data-fight-tab-maximize="${heroId}"]`);
    await sleep(800);
    report.maximized = await page.evaluate(`(async () => { const P = await import('/src/ui/components/combat/fightPanelStore.js'); return P.isFightPanelOpen('${heroId}'); })()`);
    report.windowSplash = await untilSplash('[data-fight-panel] [data-fight-landed]');
    report.windowPixels = await splashPixels();
    await shoot('6_maximized_splash', '[data-fight-panel]');
    await page.evaluate(`document.getAnimations().forEach(a => a.play())`);

    // 3. Minimize again (it goes back where it was put), then close it by its X: the fight goes on.
    await click(`[data-fight-minimize="${heroId}"]`);
    await sleep(600);
    report.paneAgain = await rect(`[data-fight-tab="${heroId}"]`);
    const fightBefore = await page.evaluate(`(async () => { const W = await import('/src/ui/components/combat/fightWatch.js'); const r = W.fightsOf('${heroId}').current; return r ? { id: r.id, lines: r.log.length } : null; })()`);
    await click(`[data-fight-tab-close="${heroId}"]`);
    await sleep(600);
    report.closed = await page.evaluate(`(async () => { const P = await import('/src/ui/components/combat/fightPanelStore.js'); return { windows: P.fightWindows().length, pane: !!document.querySelector('[data-fight-tab]') }; })()`);
    report.matSplash = await untilSplash('[data-mat-fx] [data-fight-float]');
    report.matPixels = await splashPixels();
    // The fighters up close, before the paused splash is taken away.
    const pair = await page.evaluate(`(() => { const e = document.querySelector('[data-mat-fx] [data-fight-float]'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y }; })()`);
    if (pair) {
        const clip = { x: Math.max(0, Math.round(pair.x - 200)), y: Math.max(0, Math.round(pair.y - 140)), width: 400, height: 240, scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, '7b_mat_splash_close.png'), Buffer.from(d.data, 'base64'));
        report.shots.push('7b_mat_splash_close');
    }
    report.fightGoesOn = await page.evaluate(`(async () => { const W = await import('/src/ui/components/combat/fightWatch.js'); const f = W.fightsOf('${heroId}'); const r = f.current?.id === ${fightBefore?.id ?? -1} ? f.current : f.last; return { before: ${JSON.stringify(fightBefore)}, now: r ? { id: r.id, lines: r.log.length, live: !!f.current } : null }; })()`);
    console.log('closed', report.closed, report.fightGoesOn);
    await shoot('7_pane_closed_fight_on');
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'f2_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
