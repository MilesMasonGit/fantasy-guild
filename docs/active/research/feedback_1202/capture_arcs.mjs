// Drags a Token slowly past another in a running dev server and records what the drag draws:
//   node docs/active/research/feedback_1202/capture_arcs.mjs <url> <outDir> <label>
// At 1920 x 1080, on a New Game, it picks a Token the player may move and a neighbour, then drags
// the first in small steps along a line just off the neighbour's centre, from well clear of it,
// across it and out the other side, sampling the carried ghost's middle on every animation frame.
// Saves <label>_far.png (well clear: no arc), <label>_near.png (pressed against the neighbour: the
// arc over the carried sprite) and <label>_near_zoom.png, and prints the trace's numbers as JSON:
// frames the ghost moved, how often it reversed along the line, its largest one-frame step.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [url = 'http://localhost:5291', out = '.', label = 'shot'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const W = 1920;
const H = 1080;
const save = (name, b64) => writeFileSync(path.join(out, name), Buffer.from(b64, 'base64'));
const TO_SCREEN = `(p) => { const b = document.querySelector('[data-board-origin]'); const r = b.getBoundingClientRect(); const s = r.width / b.offsetWidth; return { x: r.left + p.x * s, y: r.top + p.y * s, s }; }`;

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(3000);
    const clickText = (t) => page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === ${JSON.stringify(t)}); if (!b) return false; b.click(); return true; })()`);
    if (!(await clickText('NEW GAME'))) throw new Error('no New Game button');
    await sleep(3000);
    await clickText('BEGIN');
    await page.waitFor(`!!document.querySelector('[data-board-origin]')`, { timeoutMs: 60000 });
    await sleep(6000);

    // The carried Token and the neighbour it passes: two movable Tokens, the pair closest together.
    const plan = await page.evaluate(`(async () => {
        const FT = await import('/src/systems/board/FixedTokens.js');
        const MP = await import('/src/systems/board/MatPlacement.js');
        const MG = await import('/src/config/matGeometry.js');
        const TR = await import('/src/config/registries/tokenRegistry.js');
        // A New Game's mat is empty: lay down two plain 1×1 Tokens (no ground or neighbour rule, art
        // drawn), one to carry and one to pass, well apart.
        if (Game.BoardState.tokens().length < 2) {
            const ids = Object.keys(TR.getAllTokenTypes());
            const spotFree = (id) => MP.isLegal(id, { x: 960, y: 300 }) && MP.isLegal(id, { x: 960, y: 620 });
            const plain = ids.filter(id => MP.roomRadiusOf(id) === 64 && !TR.isLandmarkType(id) && spotFree(id));
            if (!plain.length) return { error: 'no plain Token type among ' + ids.length };
            const type = plain[0];
            const add = (x, y) => Game.BoardState.addToken(Game.BoardState.createTokenInstance(type, TR.tokenStartingUses(type)), x, y);
            add(960, 300);
            add(960, 620);
        }
        const toks = Game.BoardState.tokens().filter(t => Number.isFinite(t.x) && !FT.isFixed(t));
        const all = Game.BoardState.tokens().filter(t => Number.isFinite(t.x));
        const to = (${TO_SCREEN});
        let best = null;
        for (const a of toks) for (const b of all) {
            if (a === b) continue;
            // A line through b, 30 u below its centre, from 2.5 gaps left to 2.5 gaps right of it, must
            // be clear of every other Token, so the only crowd met is b.
            const gap = MP.minGap(a.typeId, b.typeId);
            const y = b.y + 30;
            const x0 = b.x - 2.5 * gap, x1 = b.x + 2.5 * gap;
            if (x0 < 200 || x1 > MG.matW() - 200) continue;
            const clear = all.every(o => o === a || o === b || Math.abs(o.y - y) > MP.minGap(a.typeId, o.typeId) + 60 || o.x < x0 - 200 || o.x > x1 + 200);
            if (!clear) continue;
            const d = Math.hypot(a.x - x0, a.y - y);
            if (!best || d < best.d) best = { a, b, gap, y, x0, x1, d };
        }
        if (!best) return { error: 'no clear pair', tokens: all.map(t => [t.typeId, t.x, t.y, FT.isFixed(t)]) };
        return { carried: best.a.typeId, neighbour: best.b.typeId, gap: best.gap, from: to(best.a), start: to({ x: best.x0, y: best.y }), end: to({ x: best.x1, y: best.y }), near: to({ x: best.b.x - best.gap + 2, y: best.y }), centre: to(best.b) };
    })()`);
    console.log(label, 'plan', JSON.stringify(plan));
    if (plan.error) throw new Error(plan.error);
    const { from, start, end, near } = plan;
    const move = (x, y) => page.mouse('mouseMoved', x, y, { button: 'left', buttons: 1 });

    await page.mouse('mouseMoved', from.x, from.y);
    await sleep(300);
    await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
    await sleep(60);
    for (let i = 1; i <= 20; i++) {
        const k = i / 20;
        await move(from.x + (start.x - from.x) * k, from.y + (start.y - from.y) * k);
        await sleep(25);
    }
    await sleep(500);
    save(`${label}_far.png`, (await page.send('Page.captureScreenshot', { format: 'png', clip: { x: start.x - 220, y: start.y - 180, width: 640, height: 360, scale: 1 } })).data);
    const farRings = await page.evaluate(`document.querySelectorAll('[data-hitbox-rings] path').length`);

    // Every animation frame: the ghost's middle on screen, and how many arc paths are drawn.
    await page.evaluate(`(() => {
        window.__trace = [];
        const tick = () => {
            const g = document.querySelector('[data-carried-ghost]');
            if (g) { const r = g.getBoundingClientRect(); window.__trace.push({ t: performance.now(), x: r.left + r.width / 2, y: r.top + r.height / 2, arcs: document.querySelectorAll('[data-hitbox-rings] path').length }); }
            if (window.__tracing) requestAnimationFrame(tick);
        };
        window.__tracing = true;
        requestAnimationFrame(tick);
    })()`);
    // The slow pass: 1.5 screen px a step, about 60 steps a second.
    const steps = Math.round(Math.abs(end.x - start.x) / 1.5);
    let nearShot = false;
    for (let i = 1; i <= steps; i++) {
        const x = start.x + (end.x - start.x) * (i / steps);
        await move(x, start.y);
        await sleep(16);
        if (!nearShot && x >= near.x) {
            nearShot = true;
            await sleep(400);
            save(`${label}_near.png`, (await page.send('Page.captureScreenshot', { format: 'png', clip: { x: near.x - 320, y: near.y - 180, width: 640, height: 360, scale: 1 } })).data);
            save(`${label}_near_zoom.png`, (await page.send('Page.captureScreenshot', { format: 'png', clip: { x: near.x - 120, y: near.y - 90, width: 240, height: 180, scale: 3 } })).data);
        }
    }
    const trace = await page.evaluate(`(() => { window.__tracing = false; return window.__trace; })()`);
    // Back where it came from, and let go: nothing moves.
    await move(from.x, from.y);
    await sleep(200);
    await page.mouse('mouseReleased', from.x, from.y, { button: 'left', buttons: 0, clickCount: 1 });

    // Only the stretch where the pointer was beside the neighbour matters: drop the frames where the
    // ghost was on the cursor (it then moves every frame with it, by design).
    let moved = 0;
    let reversals = 0;
    let maxStep = 0;
    let lastSign = 0;
    const steps2 = [];
    for (let i = 1; i < trace.length; i++) {
        const dx = trace[i].x - trace[i - 1].x;
        const dy = trace[i].y - trace[i - 1].y;
        const d = Math.hypot(dx, dy);
        steps2.push(Math.round(d * 10) / 10);
        if (d > 0.5) {
            moved++;
            maxStep = Math.max(maxStep, d);
            const sign = Math.abs(dx) > 0.5 ? Math.sign(dx) : 0;
            if (sign && lastSign && sign !== lastSign) reversals++;
            if (sign) lastSign = sign;
        }
    }
    const result = { label, frames: trace.length, moved, reversals, maxStep: Math.round(maxStep * 10) / 10, farArcPaths: farRings, arcFrames: trace.filter(f => f.arcs > 0).length, offLine: trace.filter(f => Math.abs(f.y - start.y) > 2).length };
    console.log('RESULT ' + JSON.stringify(result));
    writeFileSync(path.join(out, `${label}_trace.json`), JSON.stringify({ plan, result, trace }, null, 1));
    if (page.consoleErrors.length) console.log(label, 'page errors:', page.consoleErrors.slice(0, 5));
} finally {
    await chrome.close();
}
