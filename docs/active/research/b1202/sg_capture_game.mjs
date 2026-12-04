// A newly settled place opens grown and spaced: a new guild settles four ring-1 places one after
// another from the World Map (the QA panel's settle scene meets each price first), and each is
// photographed a few seconds after the guild first arrives, with what stands on it. Headless
// Chrome's throwaway profile on this worktree's own dev server (its own port and Vite cache), both
// closed when the script ends. The game is not driven forward.
//
//     node docs/active/research/b1202/sg_capture_game.mjs <out dir> [port]
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';

const [outDir, portArg] = process.argv.slice(2);
if (!outDir) throw new Error('usage: node sg_capture_game.mjs <out dir> [port]');
mkdirSync(outDir, { recursive: true });
const W = 1920;
const H = 1080;
const PLACES = 4;
const report = { shots: [] };
const server = await startDevServer({ port: Number(portArg) || 5643 });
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

/** What stands on the mat now: by type, each spawner's count against its allowance, and the closest two Tokens the map laid. */
const board = (page) => page.evaluate(`(async () => {
    const B = await import('/src/systems/board/BoardState.js');
    const A = await import('/src/systems/atlas/Atlas.js');
    const S = await import('/src/systems/board/SpawnerSystem.js');
    const R = await import('/src/config/registries/tokenRegistry.js');
    const tokens = B.tokens();
    const byType = {};
    for (const t of tokens) byType[t.typeId] = (byType[t.typeId] || 0) + 1;
    const spawners = tokens.filter(t => S.isSpawner(R.getTokenType(t.typeId))).map(t => {
        const c = S.spawnerCounts(t.id);
        return t.typeId.replace('token_', '') + ' ' + c.count + '/' + c.cap;
    });
    const fixtures = tokens.filter(t => t.fixture);
    let closest = Infinity;
    for (let i = 0; i < fixtures.length; i++) for (let j = i + 1; j < fixtures.length; j++) {
        closest = Math.min(closest, Math.hypot(fixtures[i].x - fixtures[j].x, fixtures[i].y - fixtures[j].y));
    }
    const region = A.activeRegion();
    return { region: region.id, name: region.flavourName, cellId: region.cellId, unopened: region.unopened,
        count: tokens.length, laid: fixtures.length, closestLaid: Math.round(closest), spawners, byType };
})()`);

async function shot(page, name) {
    const info = await board(page);
    const data = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(outDir, `${name}.png`), Buffer.from(data.data, 'base64'));
    report.shots.push({ name, ...info });
    console.log(name, info.name, info.count, 'laid', info.laid, 'closest', info.closestLaid, info.spawners.join(', '));
}

async function newGame(page) {
    await page.navigate(server.url);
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

/** The ring-1 places still to settle, those laying the most Forests, Orchards and camps first. */
const places = (page) => page.evaluate(`(async () => {
    const W = await import('/src/systems/world/World.js');
    const P = await import('/src/systems/world/placeGround.js');
    const S = await import('/src/systems/board/SpawnerSystem.js');
    const R = await import('/src/config/registries/tokenRegistry.js');
    const states = W.cellStatesNow();
    const cells = W.currentWorld().cells.filter(c => c.ring === 1 && states.get(c.id) === 'frontier');
    const score = (c) => (P.placePlan(c.id)?.layout.nodes || []).filter(n => S.isSpawner(R.getTokenType(n.typeId))).length;
    return cells.map(c => [c.id, score(c)]).sort((a, b) => b[1] - a[1]).map(([id]) => id);
})()`);

/** Settle place `id` from the World Map, as a player would, after the QA panel's scene meets its price. */
async function settle(page, id) {
    report.scenes = report.scenes || [];
    report.scenes.push(await page.evaluate(`(async () => (await import('/src/ui/dev/settleScene.js')).setUpSettleScene())()`));
    await sleep(800);
    await clickMiddle(page, '#atlas-bubble-target button');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 60000 });
    await sleep(1800);
    await page.evaluate(`(() => { document.querySelector('[data-world-cell="${id}"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()`);
    await sleep(2500);
    const pressed = await page.evaluate(`(() => { const b = document.querySelector('[data-world-settle="${id}"]'); if (b) b.click(); return !!b; })()`);
    if (!pressed) throw new Error(`no Settle button for ${id}`);
    await page.waitFor(`(() => !document.querySelector('[data-world-map]'))()`, { timeoutMs: 60000 }).catch(() => {});
    await sleep(6000);
    await clickButton(page, 'CLOSE');
    await sleep(1500);
}

try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await newGame(page);
    const order = await places(page);
    report.order = order;
    for (let k = 0; k < Math.min(PLACES, order.length); k++) {
        await settle(page, order[k]);
        await shot(page, `sg_0${k + 1}_place_${order[k].replace(',', '_')}`);
    }
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(outDir, 'sg_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
    await server.close();
}
