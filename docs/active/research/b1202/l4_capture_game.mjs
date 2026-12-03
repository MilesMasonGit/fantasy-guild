// Maps lay Forests and Orchards: a new guild's Starter Camp, a ring-1 place freshly settled (its
// Forests, no planted trees yet), the same place once its Forests have planted, a tree felled to its
// Stump and the Stump regrown; and a save whose place was settled by the older code (a Forest with
// its map trees tied to it), loaded on this code. Headless Chrome's throwaway profile on this
// worktree's own dev server. The board clock is run forward with `BoardRunner.tick`.
//
//     node docs/active/research/b1202/l4_capture_game.mjs <out dir> <url> new|old|load-old <save json>
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [outDir, url, mode, saveFile] = process.argv.slice(2);
if (!outDir || !url || !mode) throw new Error('usage: node l4_capture_game.mjs <out dir> <url> new|old|load-old <save json>');
mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const report = { mode, shots: [] };
const chrome = await launchChrome({ width: W, height: H });

const clickButton = (page, text) => page.evaluate(`(() => {
    const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === ${JSON.stringify(text)} || b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(text)}));
    if (b) b.click();
    return !!b;
})()`);

async function clickMiddle(page, selector) {
    const at = await page.evaluate(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
    })()`);
    if (!at) throw new Error(`nothing at ${selector}`);
    await page.click(at.x, at.y);
}

/** What stands on the mat now: Tokens by type, and the map's trees and their Forests. */
const board = (page) => page.evaluate(`(async () => {
    const B = await import('/src/systems/board/BoardState.js');
    const A = await import('/src/systems/atlas/Atlas.js');
    const G = await import('/src/systems/board/Groves.js');
    const tokens = B.tokens();
    const byType = {};
    for (const t of tokens) byType[t.typeId] = (byType[t.typeId] || 0) + 1;
    const trees = tokens.filter(t => G.ownersOf(t.typeId).length).map(t => ({
        id: t.id, typeId: t.typeId, fixture: !!t.fixture, tether: t.tether ?? '(none)', uses: t.usesRemaining,
        owner: t.tether ? (B.getTokenById(t.tether)?.typeId ?? 'gone') : null
    }));
    return { region: A.activeRegionId(), count: tokens.length, byType, trees };
})()`);

async function shot(page, name) {
    const info = await board(page);
    const data = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data.data, 'base64'));
    report.shots.push({ name, ...info });
    console.log(name, info.count, JSON.stringify(info.byType));
}

const runClock = (page, ms) => page.evaluate(`(async () => {
    const R = await import('/src/systems/board/BoardRunner.js');
    for (let t = 0; t < ${ms}; t += 100) R.tick(100);
    return true;
})()`);

async function newGame(page) {
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await clickButton(page, 'NEW GAME');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 90000 });
    await sleep(1500);
    await clickButton(page, 'BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(3000);
    await clickButton(page, 'CLOSE');
    await sleep(800);
}

/** Meet every ring-1 price (the QA panel's button), then settle the ring-1 place laying the most Forests. */
async function settleForestPlace(page) {
    // The QA panel's "Meet a ring-1 place's price" button's own call.
    report.scene = await page.evaluate(`(async () => (await import('/src/ui/dev/settleScene.js')).setUpSettleScene())()`);
    await sleep(800);
    const id = await page.evaluate(`(async () => {
        const W = await import('/src/systems/world/World.js');
        const P = await import('/src/systems/world/placeGround.js');
        const G = await import('/src/systems/board/Groves.js');
        const cells = W.currentWorld().cells.filter(c => c.ring === 1);
        const score = (c) => (P.placePlan(c.id)?.layout.nodes || []).filter(n => G.isGroveType(n.typeId)).length;
        return cells.map(c => [c.id, score(c)]).sort((a, b) => b[1] - a[1])[0][0];
    })()`);
    report.place = id;
    await clickMiddle(page, '#atlas-bubble-target button');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 60000 });
    await sleep(1800);
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="${id}"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(2500);
    await page.evaluate(`(() => { document.querySelector('[data-world-settle="${id}"]')?.click(); })()`);
    await page.waitFor(`(() => { const b = document.querySelector('[data-world-map]'); return !b; })()`, { timeoutMs: 60000 }).catch(() => {});
    await sleep(6000);
    await clickButton(page, 'CLOSE');
    await sleep(1500);
}

try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    if (mode === 'new') {
        await newGame(page);
        await shot(page, 'l4_01_starter_camp');
        await settleForestPlace(page);
        await shot(page, 'l4_02_settled_place_forests');
        await runClock(page, 300000);
        await sleep(1500);
        await shot(page, 'l4_03a_trees_grown_in');
        report.felled = await page.evaluate(`(async () => {
            const B = await import('/src/systems/board/BoardState.js');
            const C = await import('/src/systems/board/Charges.js');
            const tree = B.tokens().find(t => typeof t.tether === 'string' && /_tree$/.test(t.typeId));
            if (!tree) return null;
            C.spendAll(tree);
            return { id: tree.id, typeId: tree.typeId, x: tree.x, y: tree.y };
        })()`);
        await runClock(page, 1000);
        await sleep(1500);
        await shot(page, 'l4_03b_tree_felled_stump');
        report.afterFell = await page.evaluate(`(async () => (await import('/src/systems/board/BoardState.js')).getTokenById(${JSON.stringify(report.felled?.id ?? '')})?.typeId ?? null)()`);
        await runClock(page, 65000);
        await sleep(1500);
        await shot(page, 'l4_03c_stump_regrew');
        report.afterRegrow = await page.evaluate(`(async () => (await import('/src/systems/board/BoardState.js')).getTokenById(${JSON.stringify(report.felled?.id ?? '')})?.typeId ?? null)()`);
    } else if (mode === 'old') {
        await newGame(page);
        await settleForestPlace(page);
        await shot(page, 'l4_04a_old_code_settled_place');
        await page.evaluate(`(async () => { const { SaveManager } = await import('/src/systems/core/SaveManager.js'); SaveManager.save(false); })()`);
        await sleep(1500);
        const store = await page.evaluate(`JSON.stringify(Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])))`);
        writeFileSync(saveFile, store);
    } else if (mode === 'load-old') {
        await page.navigate(url);
        await page.waitFor('!!window.Game', { timeoutMs: 180000 });
        const store = readFileSync(saveFile, 'utf8');
        await page.evaluate(`(() => { const s = ${store}; for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); return Object.keys(s).length; })()`);
        await page.navigate(url);
        await page.waitFor('!!window.Game', { timeoutMs: 180000 });
        await sleep(2500);
        await clickButton(page, 'LOAD');
        await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
        await sleep(4000);
        await clickButton(page, 'CLOSE');
        await sleep(1000);
        await shot(page, 'l4_04b_old_save_on_new_code');
        await runClock(page, 300000);
        await sleep(1500);
        await shot(page, 'l4_04c_old_save_five_minutes_on');
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, `l4_report_${mode}.json`), JSON.stringify(report, null, 1));
    await chrome.close();
}
