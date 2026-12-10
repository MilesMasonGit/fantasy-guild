// The drag-reliability bench (`npm run bench:drag`): N real drags of each kind on a busy
// S2 mat, in the installed Chrome, headless. The drags are REAL browser input
// (`Input.dispatchMouseEvent`: press, stepped moves, release), never JavaScript-made events, so
// the browser's own hit-testing decides what the press lands on; that is where "something is
// blocking the drag" bugs live.
//
//   npm run bench:drag                  perf build, 50 drags per kind, plain pass + overlay pass
//   npm run bench:drag -- --n=20        drags per kind and pass
//   npm run bench:drag -- --kinds=token,flag
//   npm run bench:drag -- --no-overlays skip the pass with speech bubbles showing
//   npm run bench:drag -- --dev         the dev build instead (React component names for blockers)
//   npm run bench:drag -- --no-build    reuse dist-perf/
//   npm run bench:drag -- --cpu=4       CPU slowdown
//   npm run bench:drag -- --cpu=3.2 --slowdown-target=4   ask Chrome for one, judge what it delivers against the other
//   npm run bench:drag -- --board=S3    the torture board instead of S2 (also camp128 and any
//                                       envelope scene: cap<N>, heroes<N>, floor<N>, ...)
//
// Exit codes: 0 every kind 100 % · 1 any kind below 100 % · 3 the bench failed.
// It reports drag bugs; it does not fix them.

import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, runCleanups } from './browser/cdp.mjs';
import { startDevServer, startPerfServer, buildPerf, perfBuildInfo } from './browser/servers.mjs';
import { sceneFor, sceneUrl, openBoard, clickUntil, BANK_OPEN, SHOP_OPEN, deliveredSlowdown, envelopeNote } from './browser/scenes.mjs';
import { installDragKit } from './browser/dragKit.mjs';
import { parseArgs, KINDS, summarise, exitCode, dragPath, EXIT, PHASES, STALL_MS, stallCells } from './browser/dragLib.mjs';
import { table } from './browser/drawLib.mjs';
import { slowdownNote, slowdownsOff } from './browser/slowdown.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const resultsDir = path.join(here, 'results', 'drag');

const STEP_MS = 16;          // one pointer move per frame, roughly
const HOVER_MS = 80;         // the pointer rests on the source before the press, as a hand does
const QUIET_MS = 50;         // still, between the bench's reads and the release, so the drop's frames are the game's
const SETTLE_MS = 450;       // after the release: the drop handler, the state, the re-render
const REVEAL_MS = 300;       // on a hero's figure before picking their flag: the flag shows (it fades out in 700 ms)
// The Hero drawer (`HeroDrawer.jsx`): its box takes presses only while a hero is shown.
const HERO_SHEET_OPEN = `[...document.querySelectorAll('[data-hero-panel] [data-dnd-region]')].some(e => getComputedStyle(e).pointerEvents !== 'none')`;

function gitInfo() {
    const run = (cmd) => execSync(cmd, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    try {
        return {
            commit: run('git rev-parse --short HEAD'),
            branch: run('git rev-parse --abbrev-ref HEAD'),
            dirty: { src: run('git status --porcelain -- src').length > 0, bench: run('git status --porcelain -- bench').length > 0 }
        };
    } catch { return { commit: 'unknown', branch: 'unknown', dirty: null }; }
}

/**
 * One real drag: hover, press, stepped moves past the activation distance, release. Returns what
 * the browser hit at the press (read after the hover, since hovering can change what is on top)
 * and what was in the hand just before the release.
 */
async function realDrag(page, from, to, via = null, beforeRelease = null) {
    await page.mouse('mouseMoved', from.x, from.y);
    await sleep(HOVER_MS);
    const under = await page.evaluate(`window.__dragKit.describeAt(${from.x}, ${from.y}, ${JSON.stringify(from.heroId ?? null)})`);
    await page.evaluate('window.__dragKit.resetProbe()');
    await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
    await sleep(STEP_MS);
    if (via) {
        // A target inside a pop-out sidebar: go to its edge first, wait for it to open, then on in.
        for (const p of dragPath(from, via)) {
            await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 });
            await sleep(STEP_MS);
        }
        await sleep(250);
        from = via;
    }
    for (const p of dragPath(from, to)) {
        await page.mouse('mouseMoved', p.x, p.y, { button: 'left', buttons: 1 });
        await sleep(STEP_MS);
    }
    await sleep(40);
    const inHand = await page.evaluate('window.__dragKit.inHand()');
    const underTarget = await page.evaluate(`({ ...window.__dragKit.describeAt(${to.x}, ${to.y}), droppables: window.__dragKit.droppablesAt(${to.x}, ${to.y}) })`);
    // A Token in the hand: whether the game still has room for it at the target (`dragKit.roomAtAim`).
    const roomAtRelease = beforeRelease ? await page.evaluate(beforeRelease) : undefined;
    await sleep(QUIET_MS);
    await page.mouse('mouseReleased', to.x, to.y, { button: 'left', buttons: 0, clickCount: 1 });
    await sleep(SETTLE_MS);
    return { under, inHand, underTarget, roomAtRelease };
}

/** Bring the UI a kind needs: everything closed (mat), the Shop open, or the Bank open. */
async function arrange(page, needs) {
    const isOpen = async (expr) => !!(await page.evaluate(expr));
    const closed = (expr) => `!(${expr})`;
    // Close any hero sheet a previous kind opened (an equip drop opens the hero's sheet) first.
    // ⚠️ Only while one is open: Escape closes the top-most layer, which is otherwise the drawer.
    for (let i = 0; i < 3 && await isOpen(HERO_SHEET_OPEN); i++) {
        await page.key('Escape', 'Escape', 27);
        await sleep(400);
    }
    if (needs !== 'shop' && await isOpen(SHOP_OPEN)) await clickUntil(page, 'button[aria-label="Shop"]', closed(SHOP_OPEN), 'the Shop to close');
    if (needs !== 'bank' && await isOpen(BANK_OPEN)) await clickUntil(page, 'button[aria-label="Item Bank"]', closed(BANK_OPEN), 'the Bank to close');
    if (needs === 'shop' && !await isOpen(SHOP_OPEN)) await clickUntil(page, 'button[aria-label="Shop"]', SHOP_OPEN, 'the Shop to open');
    if (needs === 'bank' && !await isOpen(BANK_OPEN)) await clickUntil(page, 'button[aria-label="Item Bank"]', BANK_OPEN, 'the Bank to open');
    if (needs === 'shop') {
        await page.evaluate('window.__dragKit.ensureShopFunds()');
        await sleep(300);
    }
    if (needs === 'bank') {
        await page.waitFor(`!!document.querySelector('button[data-bank-item]')`, { timeoutMs: 8000, what: 'the Bank to show items' });
    }
    await sleep(300);
}

async function attempt(page, kind) {
    // The pointer rests between drags on the screen's top right corner: right of the mat's top bar,
    // clear of the mat, the drawers and the Bank's hero tabs.
    await page.mouse('mouseMoved', 1586, 12);
    await sleep(250);
    // How many Tokens stand on the mat: room for the drops shrinks as it fills.
    const tokens = await page.evaluate('window.__perf.game.BoardState.tokens().length');
    let pick = await page.evaluate(`window.__dragKit.pick.${kind.id}()`);
    if (pick.reveal) {
        // A flag shows only while its hero is hovered: the pointer rests on the hero's figure in
        // the hero bar first, as a player's does, and the flag is picked while it shows.
        await page.mouse('mouseMoved', pick.reveal.x, pick.reveal.y);
        await sleep(REVEAL_MS);
        pick = await page.evaluate(`window.__dragKit.pick.${kind.id}(${JSON.stringify(pick.reveal.heroId)})`);
    }
    if (pick.skip) return { skipped: pick.skip, tokens, ...(pick.why ? { why: pick.why } : {}) };
    if (pick.hoverFirst) {
        // A source inside a pop-out sidebar: open the sidebar with the pointer first.
        await page.mouse('mouseMoved', pick.hoverFirst.x, pick.hoverFirst.y);
        await sleep(300);
    }
    const placesToken = pick.expect?.kind === 'shop' || pick.expect?.kind === 'token';
    const roomProbe = placesToken ? `window.__dragKit.roomAtAim(${JSON.stringify(pick.expect)}, ${JSON.stringify({ x: pick.target.x, y: pick.target.y })})` : null;
    const { under, inHand, underTarget, roomAtRelease } = await realDrag(page, pick.source, pick.target, pick.via, roomProbe);
    let probe = await page.evaluate('window.__dragKit.readProbe()');
    let stuck = false;
    if (probe.stillDragging) {
        // A drag that did not end: release again and wait, so it cannot spoil the next one.
        await page.mouse('mouseReleased', pick.target.x, pick.target.y, { button: 'left', buttons: 0, clickCount: 1 });
        await sleep(SETTLE_MS);
        stuck = true;
        probe = await page.evaluate('window.__dragKit.readProbe()');
    }
    const check = await page.evaluate(`window.__dragKit.check(${JSON.stringify(pick.expect)})`);
    return {
        source: pick.source, target: roomAtRelease === undefined ? pick.target : { ...pick.target, roomAtRelease }, tokens, under, inHand, wrongThing: !!inHand && inHand !== pick.source.hand,
        pickedUp: probe.pickedUp, pressedOn: probe.pressedOn, pressToStartMs: probe.pressToStartMs, thresholdToStartMs: probe.thresholdToStartMs, frames: probe.frames,
        notes: probe.notes, stuck, dropSound: probe.dropSound, underTarget, msSinceOverlayBurst: probe.msSinceOverlayBurst,
        ok: !!check.ok && probe.pickedUp && inHand === pick.source.hand, detail: check.detail
    };
}

async function main() {
    const args = parseArgs(process.argv.slice(2));
    const started = Date.now();
    const meta = { ...gitInfo(), date: new Date().toISOString(), node: process.version, machine: os.hostname(), cpu: os.cpus()[0]?.model?.trim(), args };
    const kinds = KINDS.filter(k => !args.kinds || args.kinds.includes(k.id));
    const passes = args.overlays ? ['plain', 'overlays'] : ['plain'];
    const target = args.slowdownTarget ?? args.cpu;
    console.log(`Tabletop Guild drag bench — ${meta.commit} on ${meta.branch} · ${args.board} board · ${args.build} build · CPU ${args.cpu}× · ${args.n} drags per kind and pass · ${meta.machine}`);

    let server = null;
    let chrome = null;
    let failed = false;
    const results = {};      // pass → kind → attempts
    try {
        if (args.build === 'perf') {
            if (args.buildFirst) { console.log('Building the perf build (vite build --mode perf)…'); meta.perfBuildS = buildPerf(); }
            else meta.perfBuiltAt = perfBuildInfo()?.builtAt ?? null;
            server = await startPerfServer({ port: args.port });
        } else {
            server = await startDevServer({ port: args.port });
        }
        chrome = await launchChrome({ width: 1600, height: 1000 });
        meta.chrome = { product: chrome.info.product, gpu: chrome.info.gpu };
        const scene = sceneFor(args.board);
        const page = await openBoard(chrome, sceneUrl(server.url, scene), { cpu: args.cpu, stress: scene.stress, stressId: scene.stressId });
        try {
            const how = scene.ui ? await scene.ui(page) : null;
            if (how) console.log(`  ${how}`);
            await sleep(5000);
            // The Perf HUD is the harness's own overlay (bottom left), not part of the game: it would
            // block presses on the Shop's lower rows.
            await page.evaluate('window.__perf.hideHud(), true');
            await page.evaluate(`(${installDragKit.toString()})()`);
            meta.equipStock = await page.evaluate('window.__dragKit.ensureEquipStock()');
            // Whether the board stands on a stored ground map (water and land rules), or the plain meadow.
            meta.ground = await page.evaluate('(() => { const a = window.__perf.game.GameState.state.atlas; const t = a?.regions?.[a?.activeRegionId]?.terrain; return t ? { cols: t.cols, rows: t.rows } : null; })()');
            // Its trial equips open a hero sheet a moment later; the first `arrange` closes it.
            await sleep(600);
            if (scene.probe) await page.evaluate('window.__envWindowStart = performance.now(), true');
            for (const pass of passes) {
                results[pass] = {};
                if (pass === 'overlays') {
                    const c = await page.evaluate('window.__dragKit.startOverlays()');
                    await sleep(800);
                    meta.overlays = { ...c, after: await page.evaluate('window.__dragKit.overlayCounts()') };
                    console.log(`\nPass: overlays (speech bubbles re-raised every 2.5 s on every hero; ${meta.overlays.after.alerts} callouts on the mat)`);
                } else {
                    console.log(`\nPass: plain (${scene.name} as it is)`);
                }
                for (const kind of kinds) {
                    await arrange(page, kind.needs);
                    // What stands on the mat before and after each kind: room for the drops shrinks as it fills.
                    const countsBefore = await page.evaluate('window.__dragKit.tokenCounts()');
                    const list = [];
                    process.stdout.write(`  ${kind.label.padEnd(22)} `);
                    for (let i = 0; i < args.n; i++) {
                        let a;
                        try {
                            a = await attempt(page, kind);
                        } catch (err) {
                            a = { error: err.message.split('\n')[0] };
                        }
                        list.push(a);
                        process.stdout.write(a.skipped ? 's' : a.error ? 'E' : a.ok ? '.' : 'x');
                    }
                    const s = summarise(list);
                    ((meta.tokenCounts ||= {})[pass] ||= {})[kind.id] = { before: countsBefore, after: await page.evaluate('window.__dragKit.tokenCounts()') };
                    // ⚠️ A throttled run: the slowdown Chrome delivered may not be the one asked (bench/README.md).
                    const slowdown = args.cpu === 1 ? null : await deliveredSlowdown(page, args.cpu);
                    if (slowdown) ((meta.slowdown ||= {})[pass] ||= {})[kind.id] = slowdown;
                    if (slowdownsOff([slowdown], target).length) (meta.slowdownOff ||= []).push(`${pass}/${kind.id}: ${slowdown}×`);
                    console.log(` ${s.successes}/${s.attempts}${s.skipped ? ` (${s.skipped} skipped)` : ''}${slowdownNote(slowdown ? [slowdown] : null, target)}`);
                    results[pass][kind.id] = list;
                }
                if (pass === 'overlays') await page.evaluate('window.__dragKit.stopOverlays()');
            }
            if (meta.slowdownOff) console.log(`⚠ Delivered more than 25 % off the ${target}× wanted, so these ran on a different machine: ${meta.slowdownOff.join(', ')}`);
            if (scene.probe) {
                meta.envelope = await page.evaluate(scene.probe);
                console.log(`\nThe board over the drags${envelopeNote(meta)}`);
            }
            meta.pageErrors = page.consoleErrors.slice(0, 10);
            if (page.navigations > 1) { console.log(`⚠ the page reloaded during the run (${page.navigations} loads)`); failed = true; }
        } finally {
            await page.close();
        }
    } catch (err) {
        console.error(`\n✗ The bench failed: ${err?.stack || err}`);
        failed = true;
    } finally {
        if (chrome) {
            const c = await chrome.close();
            meta.chromeClosed = c;
            if (!c.exited || !c.profileRemoved) console.log(`⚠ Chrome cleanup: exited ${c.exited}, profile removed ${c.profileRemoved} (${c.profileDir})`);
        }
        if (server) await server.close();
    }

    // ---- Report ----
    const summaries = {};
    const ms = (v) => (Number.isFinite(v) ? v.toFixed(0) : '—');
    for (const [pass, byKind] of Object.entries(results)) {
        const lines = [];
        for (const kind of kinds) {
            if (!byKind[kind.id]) continue;
            const s = summarise(byKind[kind.id]);
            summaries[`${pass}/${kind.id}`] = s;
            lines.push([kind.label, s.attempts, s.successes, s.successPct === null ? '—' : `${s.successPct.toFixed(1)} %`,
                `${ms(s.pickupP50)} / ${ms(s.pickupP95)}`, `${ms(s.thresholdP50)} / ${ms(s.thresholdP95)}`, s.skipped || '']);
        }
        console.log(`\n${pass}\n${table(['kind', 'attempts', 'ok', 'success', 'press→start p50/p95 ms', '8px move→start p50/p95 ms', 'skipped'], lines)}`);
        const stallLines = kinds.filter(k => summaries[`${pass}/${k.id}`]).map(k => {
            const st = summaries[`${pass}/${k.id}`].stalls;
            return [k.label, ...PHASES.flatMap(p => stallCells(st[p]))];
        });
        console.log(`\n${pass}: frames per drag phase (longest / median drag's longest, ms · frames over ${STALL_MS} ms / frames (drags))\n${table(['kind', ...PHASES.flatMap(p => [`${p} ms`, `${p} >${STALL_MS}`])], stallLines)}`);
        for (const kind of kinds) {
            const s = summaries[`${pass}/${kind.id}`];
            if (!s?.failures.length) continue;
            console.log(`  ${kind.label}:`);
            for (const f of s.failures) {
                const ex = f.example;
                const where = ex?.source ? ` (e.g. ${ex.source.what} pressed at ${ex.source.x},${ex.source.y}${ex.inHand ? `; in hand: ${ex.inHand}` : ''}${ex.under?.react?.length ? `; React: ${ex.under.react.join(' < ')}` : ''})` : '';
                console.log(`    ${String(f.count).padStart(3)} × ${f.cause}${where}`);
            }
        }
    }
    console.log(`\npress→start includes the bench's own ${STEP_MS} ms wait and two pointer moves before the 8 px threshold is crossed; 8px move→start is the game's own pickup delay after it is crossed.`);
    console.log('Frames are animation-frame intervals. pickup: the press to 100 ms after the drag starts; carry: from then to the last move; drop: the release to 300 ms after it.');

    const elapsedS = (Date.now() - started) / 1000;
    fs.mkdirSync(resultsDir, { recursive: true });
    const file = path.join(resultsDir, `drag-${meta.date.replace(/[:.]/g, '-')}-${meta.commit}.json`);
    fs.writeFileSync(file, JSON.stringify({ meta: { ...meta, elapsedS }, summaries, attempts: results }, null, 2));
    console.log(`\nWrote ${path.relative(root, file)} (${elapsedS.toFixed(0)} s).`);
    process.exit(exitCode(summaries, failed || !Object.keys(summaries).length));
}

main().catch(err => {
    console.error(err?.stack || err);
    runCleanups();
    process.exit(EXIT.BENCH_FAILED);
});
