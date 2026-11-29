// node capture_game.mjs <url>
// The running game (a dev server's), with the QA panel's Science scene: the "+1 mastery" popup over
// a studied Oak, the banner only at 25, the Encyclopedia's mastery page, and today's Token cards of
// an Oak and a Wolf (the dial mock-ups in index.html are drawn into them). Saves PNGs and
// game_report.json beside this file. Nothing under src/ or data/ changes; it is gone on reload.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5297/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;

const chrome = await launchChrome({ width: W, height: H });
const report = {};
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    const clicked = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true; })()`);
    if (!clicked) throw new Error('no New Game button');
    await sleep(2000);
    // The new guild form: Limes's lessons off (its tips would stand over the mat), then Begin.
    await page.evaluate(`(() => {
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();
    })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(3000);

    const grab = async (clip, name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 } } : {}) });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };

    // The scene, the Oak picked, and a study run until one lands.
    report.scene = await page.evaluate(`(async () => {
        const S = await import('/src/ui/dev/scienceScene.js');
        const L = await import('/src/systems/board/Laboratories.js');
        const B = await import('/src/systems/board/BoardState.js');
        const { EventBus } = await import('/src/systems/core/EventBus.js');
        const { BOARD_EVENTS } = await import('/src/systems/board/boardEvents.js');
        const { ENGINE_EVENTS } = await import('/src/systems/core/engineEvents.js');
        const r = S.setUpScienceScene();
        if (!r.ok) return r;
        L.setStudyKind(B.getTokenById(r.labId), S.QA_OAK);
        window.__md = { studied: [], banners: [] };
        EventBus.subscribe(BOARD_EVENTS.STUDIED, (p) => window.__md.studied.push({ nodeId: p.nodeId, kindName: p.kindName, gained: p.gained, level: p.level }));
        EventBus.subscribe(ENGINE_EVENTS.NOTIFICATION_ADDED || 'notification_added', (p) => window.__md.banners.push(p));
        window.__md.scene = r;
        return r;
    })()`);
    console.log('scene', report.scene);
    if (!report.scene?.ok) throw new Error('scene failed');

    const runUntilStudy = (n) => page.evaluate(`(() => {
        const before = window.__md.studied.length;
        for (let i = 0; i < 400 && window.__md.studied.length < before + ${n}; i++) window.Game.GameLoop.runHandlers(100);
        return window.__md.studied.slice(before);
    })()`);
    report.firstStudies = await runUntilStudy(1);
    await sleep(150);
    report.popup = await page.evaluate(`(() => [...document.querySelectorAll('[data-callout-group]')].map(g => ({ group: g.getAttribute('data-callout-group'), texts: [...g.querySelectorAll('[data-callout]')].map(c => c.textContent) })))()`);
    const oakId = report.firstStudies[0]?.nodeId;
    const oakRect = await page.evaluate(`(() => { const el = document.querySelector('[data-token-id="${oakId}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    report.oakRect = oakRect;
    if (oakRect) await grab({ x: oakRect.x - 150, y: oakRect.y - 130, width: oakRect.width + 300, height: oakRect.height + 170 }, 'game_popup');

    // The banner: none at the small step of 5, one at 25.
    const bannerTexts = () => page.evaluate(`(async () => {
        const Banners = await import('/src/systems/notifications/banners.js');
        return {
            state: Banners.getAll().filter(b => b.kind === 'mastery').map(b => b.line),
            dom: [...document.querySelectorAll('[data-banner]')].map(b => b.textContent.trim()).filter(t => /mastery/i.test(t))
        };
    })()`);
    report.bannersBefore = await bannerTexts();
    await page.evaluate(`(async () => { const S = await import('/src/ui/dev/scienceScene.js'); return S.setMasteryLevel(S.QA_OAK, 4); })()`);
    report.studyTo5 = await runUntilStudy(1);
    await sleep(300);
    report.bannersAt5 = await bannerTexts();
    await page.evaluate(`(async () => { const S = await import('/src/ui/dev/scienceScene.js'); return S.setMasteryLevel(S.QA_OAK, 24); })()`);
    report.studyTo25 = await runUntilStudy(1);
    await sleep(300);
    report.bannersAt25 = await bannerTexts();
    await grab({ x: 0, y: 0, width: W, height: H }, 'game_banner_25');

    // Today's cards: the Oak at 37 and the Wolf.
    await page.evaluate(`(async () => { const S = await import('/src/ui/dev/scienceScene.js'); S.setMasteryLevel(S.QA_OAK, 37); S.setMasteryLevel('token_wolf', 37); })()`);
    const card = async (id, name) => {
        await page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
        await sleep(300);
        const ok = await page.evaluate(`(() => { const el = [...document.querySelectorAll('[data-token-id="${id}"]')].find(e => e.oncontextmenu !== undefined); if (!el) return false; el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); return true; })()`);
        await sleep(900);
        const info = await page.evaluate(`(() => {
            const c = document.querySelector('[data-token-card]');
            if (!c) return null;
            const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
            const frame = c.closest('[data-pixel-frame], [class*="ui-frame"]') || c.parentElement;
            const blocks = [...c.querySelectorAll('[data-card-block]')].map(b => ({ id: b.getAttribute('data-card-block'), ...box(b), text: b.textContent.slice(0, 120) }));
            const cs = getComputedStyle(c);
            return { kind: c.getAttribute('data-token-card'), card: box(c), frame: box(frame), blocks, bg: cs.backgroundColor, frameBg: getComputedStyle(frame).backgroundColor, font: cs.fontFamily, color: cs.color };
        })()`);
        report[name] = { opened: ok, ...info };
        if (info?.frame) await grab({ x: info.frame.x - 8, y: info.frame.y - 8, width: info.frame.width + 16, height: info.frame.height + 16 }, name);
    };
    await card(oakId, 'card_oak');
    await card(report.scene.wolfId, 'card_wolf');
    await page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);

    // The Encyclopedia's mastery page.
    await page.evaluate(`(async () => { const { EventBus } = await import('/src/systems/core/EventBus.js'); const { UI_EVENTS } = await import('/src/systems/core/engineEvents.js'); EventBus.publish(UI_EVENTS.OPEN_ENCYCLOPEDIA, {}); })()`);
    await sleep(1500);
    report.masteryButton = await page.evaluate(`(() => { const b = document.querySelector('button[data-codex-open-mastery]'); if (!b) return false; b.click(); return true; })()`);
    await sleep(800);
    report.masteryPage = await page.evaluate(`(() => ({
        page: document.querySelector('[data-encyclopedia]')?.getAttribute('data-codex-page'),
        nodes: [...document.querySelectorAll('[data-codex-mastery-list="nodes"] [data-codex-mastery]')].slice(0, 4).map(r => r.textContent),
        nodeCount: document.querySelectorAll('[data-codex-mastery-list="nodes"] [data-codex-mastery]').length,
        enemies: [...document.querySelectorAll('[data-codex-mastery-list="enemies"] [data-codex-mastery]')].slice(0, 3).map(r => r.textContent),
        enemyCount: document.querySelectorAll('[data-codex-mastery-list="enemies"] [data-codex-mastery]').length
    }))()`);
    await grab({ x: 0, y: 0, width: W, height: H }, 'game_encyclopedia_mastery');
    report.errors = page.consoleErrors;
} finally {
    writeFileSync(path.join(here, 'game_report.json'), JSON.stringify(report, null, 2));
    await chrome.close();
}
console.log(JSON.stringify(report, null, 2).slice(0, 6000));
