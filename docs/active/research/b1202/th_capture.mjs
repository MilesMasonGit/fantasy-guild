// node th_capture.mjs <url>
// Thorns seen in the running game (headless Chrome, a throwaway profile, a new guild). No shipped
// content carries Thorns yet, so this script alone registers a Thorns status and lands it by hand:
// fight A, the first hero has Thorns 3 against a Goblin (the Goblin is pricked); fight B, a Goblin
// has Thorns 2 against the same hero, recalled and healed (the hero is pricked). For each: the fight window with its
// status row and its log open, a splash on the striker caught in the window, then on the
// minimised pane, then on the mat. Saves th_*.png beside this file and th_report.json.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5631/'] = process.argv.slice(2);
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

    // The Thorns status, registered for this run only: the shape the content pack authors.
    report.registered = await page.evaluate(`(async () => {
        const R = await import('/src/config/registries/effectRegistry.js');
        const S = await import('/src/systems/effects/statements.js');
        const C = await import('/src/systems/effects/constants.js');
        R.registerEffects({ qa_th_thorns: { id: 'qa_th_thorns', name: 'Thorns', status: { stacks: 3, ticks: 0 },
            statements: [{ ...S.makeStatement(S.KEYWORD.PROVIDES), id: 'stm_qa_th', to: null, payload: { type: C.EFFECT_TYPES.THORNS, bucket: 'flat', value: 1 } }] } });
        const Q = await import('/src/ui/dev/qaTools.js');
        Q.levelAllHeroes(4);
        Q.healEveryone();
        const W = await import('/src/ui/components/combat/fightWatch.js');
        W.startFightWatch();
        return { heroes: window.GameState.state.heroes.map(h => h.id) };
    })()`);
    console.log('registered', report.registered);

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
    const hover = async (sel) => {
        const r = await rect(sel);
        if (!r) return false;
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(r.x + r.w / 2), y: Math.round(r.y + r.h / 2), pointerType: 'mouse' });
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
    // Step the fight until `sel` shows, then freeze every splash where it stands.
    const untilShown = (sel) => page.evaluate(`(async () => {
        for (let i = 0; i < 600; i++) {
            if (document.querySelector('${sel}')) break;
            window.Game.GameLoop.runHandlers(100);
            await new Promise(r => setTimeout(r, 20));
        }
        await new Promise(r => setTimeout(r, 90));
        const found = !!document.querySelector('${sel}');
        for (const a of document.getAnimations()) if (a.effect?.target?.closest?.('[data-fight-landed], [data-mat-fx]')) a.pause();
        return found;
    })()`);
    const play = () => page.evaluate(`document.getAnimations().forEach(a => a.play())`);

    /** One fight: hero `i` sent at a fresh Goblin, Thorns landed on `bearer`, its pieces caught. */
    async function fight(tag, i, bearer, scale) {
        const scene = await page.evaluate(`(async () => {
            const Q = await import('/src/ui/dev/qaTools.js');
            const F = await import('/src/systems/board/Flags.js');
            const B = await import('/src/systems/board/BoardState.js');
            const BC = await import('/src/systems/board/BoardCombat.js');
            const L = await import('/src/systems/effects/LiveEffects.js');
            const W = await import('/src/ui/components/combat/fightWatch.js');
            const heroId = window.GameState.state.heroes[${i}].id;
            const placed = Q.devPlaceToken('token_goblin');
            const enemyId = placed.instance.id;
            F.orderToken(heroId, B.getTokenById(enemyId));
            for (let n = 0; n < 1200 && !(W.fightsOf(heroId).current && BC.tradingBlows(heroId)); n++) window.Game.GameLoop.runHandlers(50);
            const landed = '${bearer}' === 'hero'
                ? L.applyToHero(heroId, { effectId: 'qa_th_thorns', scale: ${scale} })
                : L.applyTo(BC.enemyBearerOfToken(enemyId), { effectId: 'qa_th_thorns', scale: ${scale} });
            const P = await import('/src/ui/components/combat/fightPanelStore.js');
            P.openFightPanel(heroId, null, 1);
            return { heroId, enemyId, landed, engaged: BC.tradingBlows(heroId) };
        })()`);
        console.log(tag, scene);
        report[tag] = { scene };
        const heroId = scene.heroId;
        await sleep(1200);
        await click('[data-fight-log-toggle]');
        await sleep(400);
        // The splash on the striker in the window: the enemy for the hero's Thorns, the hero for the enemy's.
        const struck = bearer === 'hero' ? 'enemy' : 'hero';
        report[tag].windowSplash = await untilShown(`[data-fight-panel] [data-fight-landed="${struck}"][data-fight-landed-kind="thorns"]`);
        report[tag].statusRow = await page.evaluate(`[...document.querySelectorAll('[data-fight-panel] [data-fight-status]')].map(e => e.closest('[data-fight-effects]').getAttribute('data-fight-effects') + ': ' + e.textContent)`);
        report[tag].logLines = await page.evaluate(`[...document.querySelectorAll('[data-fight-panel] [data-fight-log-line]')].map(e => e.textContent.replace(/\\s+/g, ' ').trim()).filter(t => /Thorns/.test(t)).slice(-4)`);
        await shoot(`th_${tag}_window`, '[data-fight-panel]', 16);
        await play();
        // The status row's hover.
        await hover('[data-fight-panel] [data-fight-status]');
        await sleep(500);
        await shoot(`th_${tag}_status_hover`, '[data-fight-panel]', 16);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5, pointerType: 'mouse' });

        // Minimised: the pane's splash on the striker's face.
        await click(`[data-fight-minimize="${heroId}"]`);
        await sleep(600);
        report[tag].paneSplash = await untilShown(`[data-fight-tab="${heroId}"] [data-fight-landed="${struck}"][data-fight-landed-kind="thorns"]`);
        await shoot(`th_${tag}_pane`, `[data-fight-tab="${heroId}"]`, 40);
        await play();

        // Closed: the mat's splash on the striker.
        await click(`[data-fight-tab-close="${heroId}"]`);
        await sleep(600);
        report[tag].matSplash = await untilShown(`[data-mat-fx] [data-fight-float="thorns"][data-fight-float-on="${struck}"]`);
        const pair = await page.evaluate(`(() => { const e = document.querySelector('[data-mat-fx] [data-fight-float="thorns"]'); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y }; })()`);
        if (pair) {
            const clip = { x: Math.max(0, Math.round(pair.x - 220)), y: Math.max(0, Math.round(pair.y - 150)), width: 440, height: 260, scale: 1 };
            const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
            writeFileSync(path.join(here, `th_${tag}_mat.png`), Buffer.from(d.data, 'base64'));
            report.shots.push(`th_${tag}_mat`);
        }
        await play();
        // Recall the hero so the next fight is alone on the screen.
        await page.evaluate(`(async () => { const F = await import('/src/systems/board/Flags.js'); F.furl('${heroId}'); })()`);
        await sleep(400);
    }

    await fight('heroThorns', 0, 'hero', 3);
    await page.evaluate(`(async () => { const Q = await import('/src/ui/dev/qaTools.js'); Q.healEveryone(); })()`);
    await fight('enemyThorns', 0, 'enemy', 2);
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'th_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
