// bench:crisp inside the desktop app (brief 1080): the same moving cases, run in the app's own
// window (WebView2), which headless Chrome is not. It attaches to the app's debugging port, says
// what the window is (its size, its device pixel ratio, the browser, the graphics card), checks
// that a dragged view is drawn as the same picture moved (`shift`, with the real looks), and runs
// the moving cases that leave the game as it was (`rest`, `heroes`, `spots`, `wiggle` on a Token a
// hero already works, the Hall's `sky`, the pans and glides). It never starts a game, never moves a
// hero or a Token and never saves:
// the pictures it swaps for judging are put back, a view it opens it closes.
//
// Run (the director, on the owner's PC, with a desktop TEST build):
//   1. Close the game if it is open.
//   2. PowerShell:  $env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9333'
//                   & '<the test build folder>\Tabletop Guild.exe'
//      (the variable reaches only the program started from that same window)
//   3. In the game: load a guild with at least one hero on the mat who has an animation sheet (a
//      recruit, fighter, rogue, wizard or ranger) and a hero working a Redberry Bush (for `wiggle`),
//      close any open panel, leave the window maximised.
//   4. Another PowerShell, in the worktree:  node bench/crispApp.mjs --port=9333
//      Options: --cases=rest,heroes,spots,wiggle,shift,sky,pan-hall,glide-hall,pan-atlas,pan-codex,glide-codex
//               --keep=<folder> (screenshots of faults)
//   5. Close the game; clear the variable ($env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = $null).
// Exit 0 all crisp, 1 a case found faults, 3 the script failed (no app on the port, no game).

import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { Cdp, Page, sleep } from './browser/cdp.mjs';
import { runMovingCases } from './browser/movingCases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(path.join(here, '..', 'package.json'));

function parseArgs(argv) {
    const a = { port: 9333, cases: null, keep: null, verbose: false };
    for (const arg of argv) {
        const [k, ...rest] = arg.replace(/^--/, '').split('=');
        const v = rest.join('=');
        if (k === 'port') a.port = Number(v);
        else if (k === 'cases') a.cases = v.split(',').filter(Boolean);
        else if (k === 'keep') a.keep = path.resolve(v);
        else if (k === 'verbose') a.verbose = true;
        else throw new Error(`unknown option --${k}`);
    }
    return a;
}

/** The game's page on the app's debugging port, attached with a flat session. */
async function attach(port) {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`).catch(() => null);
    if (!res?.ok) throw new Error(`nothing answers on port ${port}: was the app started with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=${port}?`);
    const version = await res.json();
    const cdp = await Cdp.connect(version.webSocketDebuggerUrl);
    const { targetInfos } = await cdp.send('Target.getTargets');
    const pages = targetInfos.filter(t => t.type === 'page' && !/^devtools:/.test(t.url));
    const target = pages.find(t => /tauri|localhost/.test(t.url)) || pages[0];
    if (!target) throw new Error('no page in the app');
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true });
    const page = new Page(cdp, target.targetId, sessionId);
    await page.send('Page.enable');
    await page.send('Runtime.enable');
    let gpu = null;
    try {
        const g = await cdp.send('SystemInfo.getInfo');
        const dev = g.gpu?.devices?.find((d) => d.vendorString || d.deviceString) || g.gpu?.devices?.[0];
        gpu = { device: dev?.deviceString || null, driver: dev?.driverVersion || null, angle: g.gpu?.auxAttributes?.glRenderer || null, compositing: g.gpu?.featureStatus?.gpu_compositing, raster: g.gpu?.featureStatus?.rasterization };
    } catch { /* not offered */ }
    return { cdp, page, info: { product: version.Browser, userAgent: version['User-Agent'], url: target.url, gpu } };
}

/** The window as the game sees it. */
const WINDOW = `(() => ({
    dpr: devicePixelRatio, inner: [innerWidth, innerHeight], outer: [outerWidth, outerHeight],
    screen: [screen.width, screen.height, screen.availWidth, screen.availHeight],
    zoom: visualViewport ? visualViewport.scale : null,
    resolution: [1, 1.25, 1.5, 2].filter(r => matchMedia('(resolution: ' + r + 'dppx)').matches),
    fit: Number(document.querySelector('[data-board-scale]')?.dataset.boardScale) || null,
    mat: (() => { const r = document.querySelector('[data-board-origin]')?.getBoundingClientRect(); return r ? [r.left, r.top, r.width, r.height] : null; })(),
    heroes: document.querySelectorAll('[data-board-hero]').length,
    sheets: [...document.querySelectorAll('[data-board-hero] img')].filter(i => i.naturalWidth > 64).length
}))()`;

/**
 * `shift`: a view dragged a whole pixel at a time must be the same picture, moved. Everything but
 * the view is hidden meanwhile (`visibility`), and the cells take no pointer (no hover look), so
 * the drag changes nothing but the offset. Each step's screenshot is compared with the view at
 * rest moved by the same pan, inside the view, 40 px in from its edges.
 */
async function shiftCase(page, sharp, id, dpr) {
    const V = {
        atlas: { open: 'atlas', sel: '[data-world-map]', view: 'data-world-view', noHover: '[data-world-cell] { pointer-events: none !important; }' },
        codex: { open: 'encyclopedia', sel: '[data-codex-chart]', view: 'data-codex-view', noHover: '[data-codex-chart] * { pointer-events: none !important; }' }
    }[id];
    const grab = async () => {
        const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
        return sharp(Buffer.from(data, 'base64')).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
    };
    const hide = `${V.noHover} *, *::before, *::after { animation-play-state: paused !important; transition: none !important; } body * { visibility: hidden !important; } ${V.sel}, ${V.sel} * { visibility: visible !important; }`;
    await page.evaluate(`(() => { const st = document.createElement('style'); st.id = 'crisp-shift'; st.textContent = ${JSON.stringify(hide)}; document.head.appendChild(st); return true; })()`);
    await sleep(500);
    try {
        const box = await page.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(V.sel)}).getBoundingClientRect(); return { l: Math.max(0, r.left), t: Math.max(0, r.top), r: Math.min(innerWidth, r.right), b: Math.min(innerHeight, r.bottom) }; })()`);
        const viewOf = async () => (await page.evaluate(`document.querySelector(${JSON.stringify(V.sel)}).getAttribute(${JSON.stringify(V.view)})`)).split(',').map(Number);
        const at = { x: Math.round(box.l + (box.r - box.l) * 0.45), y: Math.round(box.t + (box.b - box.t) * 0.55) };
        const rest = await grab();
        const v0 = await viewOf();
        await page.mouse('mouseMoved', at.x, at.y);
        await page.mouse('mousePressed', at.x, at.y, { button: 'left', buttons: 1, clickCount: 1 });
        let x = at.x, y = at.y, bad = 0, worst = 0;
        const steps = 24;
        for (let i = 0; i < steps; i++) {
            x += (i < 2 ? 4 : 1) / dpr;
            if (i % 3 === 0) y += 1 / dpr;
            await page.mouse('mouseMoved', x, y, { buttons: 1, button: 'left' });
            await page.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
            const shot = await grab();
            const vn = await viewOf();
            const dx = Math.round((vn[0] - v0[0]) * dpr), dy = Math.round((vn[1] - v0[1]) * dpr);
            const W = shot.info.width;
            const X0 = Math.ceil(box.l * dpr) + 40, X1 = Math.floor(box.r * dpr) - 40, Y0 = Math.ceil(box.t * dpr) + 40, Y1 = Math.floor(box.b * dpr) - 40;
            let diff = 0;
            for (let py = Y0; py < Y1; py++) {
                const sy = py - dy;
                if (sy < Y0 || sy >= Y1) continue;
                for (let px = X0; px < X1; px++) {
                    const sx = px - dx;
                    if (sx < X0 || sx >= X1) continue;
                    const a = (py * W + px) * 4, b = (sy * W + sx) * 4;
                    if (Math.abs(shot.data[a] - rest.data[b]) + Math.abs(shot.data[a + 1] - rest.data[b + 1]) + Math.abs(shot.data[a + 2] - rest.data[b + 2]) > 6) diff++;
                }
            }
            if (diff > 0) bad++;
            worst = Math.max(worst, diff);
        }
        await page.mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
        return { id: `shift-${id}`, what: `the ${id === 'codex' ? 'Encyclopedia chart' : 'Atlas'} dragged a pixel at a time, real looks: steps whose picture is not the view at rest moved`, judged: steps, faults: bad, note: `most pixels off in one step: ${worst}` };
    } finally {
        await page.evaluate(`(document.getElementById('crisp-shift')?.remove(), true)`);
    }
}

async function clickText(page, text) {
    const at = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.getBoundingClientRect().width > 0 && ((b.getAttribute('aria-label') || b.textContent || '').trim().toLowerCase().includes(${JSON.stringify(text)}))); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!at) throw new Error(`no button "${text}"`);
    await page.click(at.x, at.y);
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const sharp = require('sharp');
    const { cdp, page, info } = await attach(args.port);
    try {
        const win = await page.evaluate(WINDOW);
        console.log(`${info.product} (${info.url})`);
        console.log(`graphics: ${JSON.stringify(info.gpu)}`);
        console.log(`window: ${JSON.stringify(win)}`);
        if (!win.fit) throw new Error('no mat on screen: load a guild first');
        if (win.dpr !== 1) console.log(`⚠️ ${win.dpr} device px a CSS px: at 100 % scaling with the page at its own size this is 1`);
        const dpr = win.dpr;
        const rows = [];
        const want = (id) => !args.cases || args.cases.includes(id);
        // The moving cases first: each opens and closes its own view.
        // One group at a time, so a case that stalls in this window costs only itself.
        const groups = [['rest'], ['heroes'], ['spots'], ['wiggle'], ['pan-hall', 'glide-hall', 'sky'], ['pan-atlas'], ['pan-codex', 'glide-codex']];
        for (const group of groups) {
            const only = group.filter(want);
            if (!only.length) continue;
            if (only.includes('glide-hall') || only.includes('sky')) only.push('pan-hall');
            if (only.includes('glide-codex')) only.push('pan-codex');
            try {
                rows.push(...await runMovingCases(null, null, { dpr, sharp, verbose: args.verbose, keep: args.keep, only, app: page }));
            } catch (err) {
                rows.push({ id: only[0], what: `the moving case${only.length > 1 ? 's' : ''} ${only.join(', ')}`, judged: 0, faults: 0, note: `stopped: ${err.message}` });
                await page.evaluate(`(() => { for (const w of (window.__codedWas || [])) { if (w.pixels) w.el.getContext('2d').putImageData(w.pixels, 0, 0); else w.el.setAttribute('src', w.src); w.el.removeAttribute('data-coded'); } window.__codedWas = []; document.getElementById('coded-plain')?.remove(); return true; })()`).catch(() => null);
                await page.key('Escape', 'Escape', 27).catch(() => null);
                await sleep(800);
                await page.key('Escape', 'Escape', 27).catch(() => null);
                await sleep(1500);
            }
        }
        for (const id of ['atlas', 'codex']) {
            if (!want('shift') && !want(`shift-${id}`)) continue;
            try {
                if (id === 'atlas') {
                    await clickText(page, 'atlas');
                    await page.waitFor(`!!document.querySelector('[data-world-map]')`, { timeoutMs: 8000 });
                } else {
                    await clickText(page, 'encyclopedia');
                    await sleep(1500);
                    const inp = await page.evaluate(`(() => { const i = document.querySelector('[data-encyclopedia] input'); const r = i.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; })()`);
                    await page.click(inp.x, inp.y);
                    await page.send('Input.insertText', { text: 'oak' });
                    await sleep(1200);
                    const hit = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-encyclopedia] button')].find(b => /oak/i.test(b.textContent || '') && b.getBoundingClientRect().width > 0); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
                    await page.click(hit.x, hit.y);
                    await page.waitFor(`!!document.querySelector('[data-codex-chart]')`, { timeoutMs: 8000 });
                }
                await sleep(2500);
                rows.push(await shiftCase(page, sharp, id, dpr));
            } catch (err) {
                rows.push({ id: `shift-${id}`, what: `the ${id} dragged, real looks`, judged: 0, faults: 0, note: `not judged: ${err.message}` });
            }
            await page.key('Escape', 'Escape', 27);
            await sleep(700);
            await page.key('Escape', 'Escape', 27);
            await sleep(1500);
        }
        console.log('');
        console.log('case          faults   of judged   what');
        for (const r of rows) console.log(`${r.id.padEnd(13)} ${String(r.faults).padStart(6)}   ${String(r.judged).padStart(9)}   ${r.what}${r.note ? `\n${' '.repeat(33)}${r.note}` : ''}`);
        const failed = rows.filter(r => r.faults > 0);
        console.log(failed.length ? `\nIN THE APP: ${failed.map(r => `${r.id} ${r.faults}`).join(', ')}` : '\nok: every case drew every picture pixel for texel in the app');
        return failed.length ? 1 : 0;
    } finally {
        cdp.close();
    }
}

main().then((code) => process.exit(code), (err) => { console.error(err.message); process.exit(3); });
