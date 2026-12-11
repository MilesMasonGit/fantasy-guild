// The built landing panel in the running game, at 1920 x 1080 and 1366 x 768: no save, New game
// begun, Settings' Main menu back to the title, the panel with a save, a button hovered, Load,
// Settings from the title, Continue and a slot's Load opening the save. Shots and a report here.
// Run against a dev server of this branch: node lb_capture.mjs http://localhost:5771/ <this folder>
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../../bench/browser/cdp.mjs';

const base = (process.argv[2] || 'http://localhost:5771/').replace(/\/$/, '');
const out = path.resolve(process.argv[3] || '.');
mkdirSync(out, { recursive: true });

const PANEL = `!!document.querySelector('[data-landing-panel]')`;
const MAT_DRAWN = `(() => { const f = document.querySelector('[data-landing-frame]'); return !!f && f.style.opacity === '1'; })()`;
const IN_GAME = `!document.querySelector('[data-title-screen]') && !!document.querySelector('[data-bubble-menu-side]')`;

const report = {};
const chrome = await launchChrome({ width: 1920, height: 1080 });
try {
    const page = await chrome.newPage();
    const shot = async (name) => {
        const s = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(out, `${name}.png`), Buffer.from(s.data, 'base64'));
    };
    const clickSel = async (sel) => {
        const at = await page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`);
        if (!at) throw new Error(`nothing to click: ${sel}`);
        await page.click(at.x, at.y);
        return at;
    };
    const title = async () => {
        await page.waitFor(PANEL, { timeoutMs: 60000, what: 'the panel' });
        await page.waitFor(MAT_DRAWN, { timeoutMs: 90000, what: 'the live mat drawn' });
        await sleep(1500);
    };
    const measure = () => page.evaluate(`(() => {
        const r = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; };
        const fs = (s) => { const e = document.querySelector(s); return e ? getComputedStyle(e).fontSize : null; };
        return { panel: r('[data-landing-panel]'), logo: r('[data-landing-logo]'), logoFont: fs('[data-title-name]'),
            button: r('button[data-landing-item="load"]'), buttonFont: fs('button[data-landing-item="load"]'),
            items: [...document.querySelectorAll('button[data-landing-item]')].map(b => b.getAttribute('data-landing-item')),
            scrolls: document.querySelector('[data-title-screen]').scrollHeight > innerHeight,
            wholePixelTop: Number.isInteger(document.querySelector('[data-landing-panel]').getBoundingClientRect().y) };
    })()`);

    for (const [w, h] of [[1920, 1080], [1366, 768]]) {
        const tag = `${w}x${h}`;
        const r = report[tag] = {};
        await page.setViewport(w, h);
        await page.navigate(base + '/');
        await page.evaluate('localStorage.clear(); true');
        await page.navigate(base + '/');
        await title();
        r.nosave = await measure();
        await shot(`built_${tag}_nosave`);

        // New game: today's new-game screen, then Begin opens the slot.
        await clickSel('button[data-landing-item="new"]');
        await page.waitFor(`!!document.querySelector('[data-new-game-screen]')`, { what: 'the new-game screen' });
        await sleep(800);
        await shot(`built_${tag}_newgame`);
        await clickSel('button[data-new-game-begin]');
        await page.waitFor(IN_GAME, { timeoutMs: 60000, what: 'the game open after Begin' });
        r.newGameOpened = true;
        r.frameGoneInGame = await page.evaluate(`!document.querySelector('[data-landing-frame]')`);
        await sleep(2000);

        // Settings' Main menu: back to this title, a fresh mat under it.
        await clickSel('nav[data-bubble-menu-side] button[aria-label="Settings"]');
        await page.waitFor(`!!document.querySelector('[data-settings-main-menu]')`, { what: 'Settings in game' });
        await clickSel('[data-settings-main-menu]');
        await title();
        r.mainMenuBack = await measure();
        await shot(`built_${tag}_rest`);

        // Hover Load.
        const at = await page.evaluate(`(() => { const b = document.querySelector('button[data-landing-item="load"]').getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; })()`);
        await page.mouse('mouseMoved', at.x - 3, at.y);
        await page.mouse('mouseMoved', at.x, at.y);
        await sleep(500);
        await shot(`built_${tag}_hover`);

        // Load view, and Escape back.
        await clickSel('button[data-landing-item="load"]');
        await page.waitFor(`!!document.querySelector('[data-landing-view="load"]')`, { what: 'the Load view' });
        await sleep(400);
        r.load = await page.evaluate(`(() => ({ rows: [...document.querySelectorAll('[data-save-slot]')].map(e => e.getAttribute('data-slot-state')), panelH: document.querySelector('[data-landing-panel]').getBoundingClientRect().height, scrolls: document.querySelector('[data-title-screen]').scrollHeight > innerHeight }))()`);
        await shot(`built_${tag}_load`);
        await page.key('Escape', 'Escape', 27);
        await sleep(300);
        r.escapeBack = await page.evaluate(`!!document.querySelector('[data-landing-view="menu"]')`);

        // Settings from the title.
        await clickSel('button[data-landing-item="settings"]');
        await page.waitFor(`!!document.querySelector('[data-settings-tab]')`, { what: 'Settings from the title' });
        await sleep(700);
        r.settingsOnTop = await page.evaluate(`(() => { const t = document.querySelector('[data-settings-tab="game"]').getBoundingClientRect(); const e = document.elementFromPoint(t.x + 5, t.y + 5); return !!e?.closest('[data-settings-tab]'); })()`);
        r.settingsCoversPanel = await page.evaluate(`(() => { const b = document.querySelector('button[data-landing-item="load"]').getBoundingClientRect(); const e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !e?.closest('button[data-landing-item]'); })()`);
        await shot(`built_${tag}_settings`);
        await page.key('Escape', 'Escape', 27);
        await page.waitFor(`!document.querySelector('[data-settings-tab]')`, { what: 'Settings closed' });
        await sleep(500);

        // Continue opens the save.
        await clickSel('button[data-landing-item="continue"]');
        await page.waitFor(IN_GAME, { timeoutMs: 60000, what: 'the game open after Continue' });
        r.continueOpened = await page.evaluate(`!document.querySelector('[data-landing-frame]')`);
        await sleep(1500);
        await shot(`built_${tag}_continued`);

        // A slot's Load opens it too (after a reload back to the title).
        await page.navigate(base + '/');
        await title();
        await clickSel('button[data-landing-item="load"]');
        await page.waitFor(`!!document.querySelector('[data-landing-view="load"]')`);
        await page.evaluate(`[...document.querySelector('[data-save-slot="1"]').querySelectorAll('button')].find(b => /load/i.test(b.textContent)).click(); true`);
        await page.waitFor(IN_GAME, { timeoutMs: 60000, what: 'the game open after Load' });
        r.loadOpened = await page.evaluate(`!document.querySelector('[data-landing-frame]')`);
    }
} finally {
    writeFileSync(path.join(out, 'lb_report.json'), JSON.stringify(report, null, 2));
    await chrome.close?.();
}
console.log(JSON.stringify(report, null, 2));
process.exit(0);
