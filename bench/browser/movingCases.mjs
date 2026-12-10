// bench:crisp's moving cases (brief 1080): pictures judged texel by texel, in device pixels, while
// they move. They run on a new guild made by real clicks (the shipped mat, at the window's own fit),
// in a tab of their own:
//   rest        every picture on the mat at rest (Tokens, heroes, the ground and life canvases)
//   spots       the hero set down on 256 spots through the engine (sub-pixel phases, halves
//               included), with an animation sheet and with a still portrait
//   walk        the hero really walking (the game running, its own glide), for 4 s of frames
// The hero cases draw the first hero with an animation sheet (the new guild's is a portrait).
//   drag        a Token carried across the mat one device pixel a step (the carried ghost)
//   wiggle      a worked Token's hit loop (the Redberry Bush's sway), the game running
//   pan-hall    the Guild Hall's star map dragged one device pixel a step; `sky` its drifting stars;
//               `glide-hall` the glide onto a picked star
//   pan-atlas   the Atlas dragged one device pixel a step
//   pan-codex   the Encyclopedia's chart dragged one device pixel a step; `glide-codex` its glide
//               onto a picked box
// Each gives a count of faults the later phases of brief 1080 drive to zero: a picture drawn with a
// texel thin or thick (`uneven`: always a fault; a size that is not a whole number of device pixels
// cannot be anything else) or resampled (`blended`: a fault where the same picture was drawn exact at
// rest, since a translucent layer over a picture reads as a blend too).
// ⚠️ Pixels compare only within one run. Not a timing tool.

import { sleep } from './cdp.mjs';
import { CODED_ON, CODED_OFF, CODED_BOXES, judgeCoded, tally } from './pixelKit.mjs';

const frame = (page) => page.evaluate('new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');

/** A screenshot as raw RGBA in device pixels; `clip` in CSS px. Carries its corner (`x0`, `y0`). */
async function grab(page, sharp, dpr, clip = null) {
    const params = { format: 'png' };
    if (clip) params.clip = { ...clip, scale: 1 };
    const { data } = await page.send('Page.captureScreenshot', params);
    const png = Buffer.from(data, 'base64');
    const { data: raw, info } = await sharp(png).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
    return { raw, width: info.width, height: info.height, x0: clip ? Math.round(clip.x * dpr) : 0, y0: clip ? Math.round(clip.y * dpr) : 0, png };
}

async function clickText(page, text) {
    const at = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.getBoundingClientRect().width > 0 && ((b.getAttribute('aria-label') || b.textContent || '').trim().toLowerCase().includes(${JSON.stringify(text)}))); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    if (!at) throw new Error(`no button "${text}"`);
    await page.click(at.x, at.y);
    return at;
}

/** A new guild by real clicks, as the owner starts one: slot 1, Limes's lessons off, Begin. */
export async function newGuild(page, url) {
    await page.navigate(`${url}/`);
    await page.waitFor(`[...document.querySelectorAll('button')].some(b => /new game/i.test(b.textContent || ''))`, { timeoutMs: 60000, what: 'the slot screen' });
    await sleep(800);
    await clickText(page, 'new game');
    await page.waitFor(`[...document.querySelectorAll('button')].some(b => /begin/i.test(b.textContent || ''))`, { timeoutMs: 30000, what: 'the new guild screen' });
    await sleep(800);
    const lessons = await page.evaluate(`(() => { const s = document.querySelector('[role="switch"]'); if (!s) return null; const r = s.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, on: s.getAttribute('aria-checked') }; })()`);
    if (lessons?.on === 'true') { await page.click(lessons.x, lessons.y); await sleep(300); }
    await clickText(page, 'begin');
    await page.waitFor(`!!document.querySelector('[data-board-scale]') && document.querySelectorAll('[data-token-art="true"]').length > 3`, { timeoutMs: 60000, what: 'the mat' });
    await sleep(4000);
}

const VIEWS = {
    hall: {
        scope: '[data-guild-hall-board]', pan: '[data-hall-sky-view]', pick: '[data-guild-hall-board] button',
        open: async (page) => { await clickText(page, 'guild hall'); await page.waitFor(`!!document.querySelector('[data-guild-hall-board]')`, { timeoutMs: 8000, what: 'the Guild Hall' }); },
        close: async (page) => { await clickText(page, 'guild hall'); }
    },
    atlas: {
        scope: '[data-world-map]', pan: '[data-world-map]',
        open: async (page) => { await clickText(page, 'atlas'); await page.waitFor(`!!document.querySelector('[data-world-map]')`, { timeoutMs: 8000, what: 'the Atlas' }); },
        close: async (page) => { await page.key('Escape', 'Escape', 27); }
    },
    codex: {
        // The chart glides on a pick only when the box is out of sight: its glide is "Back to start"
        // after the chart is dragged away (`home`).
        scope: '[data-codex-chart]', pan: '[data-codex-chart]', pick: '[data-codex-chart] button', home: '[data-codex-home]',
        open: async (page) => {
            await clickText(page, 'encyclopedia');
            await sleep(1500);
            const at = await page.evaluate(`(() => { const i = document.querySelector('[data-encyclopedia] input'); if (!i) return null; const r = i.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 }; })()`);
            if (!at) throw new Error('no Encyclopedia search');
            await page.click(at.x, at.y);
            await page.send('Input.insertText', { text: 'oak' });
            await sleep(1200);
            const hit = await page.evaluate(`(() => { const b = [...document.querySelectorAll('[data-encyclopedia] button')].find(b => /oak/i.test(b.textContent || '') && b.getBoundingClientRect().width > 0); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
            if (!hit) throw new Error('no Oak entry to open a chart from');
            await page.click(hit.x, hit.y);
            await page.waitFor(`!!document.querySelector('[data-codex-chart]')`, { timeoutMs: 8000, what: 'the Encyclopedia chart' });
        },
        close: async (page) => { await page.key('Escape', 'Escape', 27); await sleep(600); await page.key('Escape', 'Escape', 27); }
    }
};

/**
 * Faults among one shot's verdicts: every `uneven`, and a `blended` picture that was not blended at
 * rest (`rest`: verdict by blue value; none for a picture with no rest to compare with).
 */
function faultsOf(verdicts, rest = null) {
    let n = 0;
    for (const v of verdicts) {
        if (v.verdict === 'uneven') n++;
        else if (v.verdict === 'blended' && (!rest || rest.get(v.b) !== 'blended')) n++;
    }
    return n;
}

/**
 * Run every moving case in a fresh tab of `chrome` on the server at `url`. Returns rows
 * `{ id, what, judged, faults, note }`; `judged` counts picture-frames (or shots, or spots).
 * `app`: a page already open on a game in play (the desktop app, `bench/crispApp.mjs`): no new
 * guild, the game left running, nothing that would change the game itself (no walk, no carried
 * Token); every picture swapped for the judging is put back.
 */
export async function runMovingCases(chrome, url, { dpr = 1, sharp, verbose = false, keep = null, only = null, log = console.log, app = null } = {}) {
    const rows = [];
    const want = (id) => (!only || only.includes(id)) && !(app && (id === 'walk' || id === 'drag'));
    const page = app || await chrome.newPage();
    const judgeAll = async (shot, margin = 2) => {
        const boxes = await page.evaluate(CODED_BOXES);
        return boxes.map(box => ({ b: box.b, box, ...judgeCoded(shot, box, { dpr, margin }) }));
    };
    try {
        if (!app) await newGuild(page, url);
        const fit = await page.evaluate(`Number(document.querySelector('[data-board-scale]').dataset.boardScale)`);
        log(`moving cases: ${app ? 'the game in play' : 'a new guild'}, the mat at fit ${fit}, ${dpr} device px a CSS px`);
        if (!app) await page.evaluate('(window.__perf.game.GameLoop.stop(), true)');
        await page.send('LayerTree.enable');
        let layers = 0;
        page.on('LayerTree.layerTreeDidChange', (p) => { layers = (p.layers || []).filter(l => l.drawsContent).length; });
        await sleep(1500);
        // The hero cases draw a hero with an animation sheet, as most of a grown roster has.
        if (!app && await heroLook(page, HERO_LOOKS.sheet)) log('moving cases: the first hero given an animation sheet (a fighter)');

        // rest: every picture on the mat.
        if (want('rest')) {
            const before = layers;
            await page.evaluate(CODED_ON({ scope: '[data-board-origin]', selector: 'img, canvas', canvases: true }));
            await sleep(400);
            const vs = await judgeAll(await grab(page, sharp, dpr));
            const t = tally(vs);
            const steps = [...new Set(vs.filter(v => v.verdict !== 'unseen').map(v => v.step))].sort((a, b) => a - b);
            rows.push({ id: 'rest', what: 'every picture on the mat at rest (Tokens, heroes, ground and life canvases): uneven counts, blended is said (a layer over the ground reads as one)', judged: t.judged, faults: t.uneven, note: `${t.exact} exact, ${t.uneven} uneven, ${t.blended} blended; device px a texel ${steps.join(', ')}; composited layers ${before} (${layers} coded)` });
            await page.evaluate(CODED_OFF);
            await sleep(400);
        }

        // heroes: every hero on the mat where it stands now, its art judged (nothing moved).
        if (want('heroes')) {
            await page.evaluate(CODED_ON({ scope: '[data-board-origin]', selector: '[data-board-hero] img' }));
            await sleep(400);
            const vs = await judgeAll(await grab(page, sharp, dpr), 0);
            const t = tally(vs);
            const at = await page.evaluate(`[...document.querySelectorAll('[data-board-hero]')].map(h => { const r = h.getBoundingClientRect(); return (r.left * devicePixelRatio % 1).toFixed(3) + ',' + (r.top * devicePixelRatio % 1).toFixed(3); })`);
            rows.push({ id: 'heroes', what: 'every hero on the mat where it stands (nothing moved): uneven counts, blended is said (a name or a mark over a figure reads as one)', judged: t.judged, faults: t.uneven, note: `${t.exact} exact, ${t.uneven} uneven, ${t.blended} blended; their boxes' device-px fractions ${at.join(' ')}` });
            await page.evaluate(CODED_OFF);
            await sleep(400);
        }

        // spots: the hero set down on 64 spots, as the game sets a hero down: its body moved in the
        // engine, so the game's own drawing places it. 16 phases a sixteenth of a device px apart
        // (the half included) on each axis, from four places, once with an animation sheet and once
        // with a still portrait. ⚠️ The sheet is what goes uneven: its frame is moved inside the box
        // by a transform of its own, and a box on a half device px puts the texel edges on the
        // pixel centres (2026-12-03: rows of 1 and 3 px). The new guild's first hero is a portrait.
        if (want('spots')) {
            const spotRow = await spotsCase(page, sharp, dpr, fit, { judgeAll, log, verbose, keep, app: !!app });
            rows.push(spotRow);
        }

        // walk: the hero dropped on far bare ground walks there, the game running.
        if (want('walk')) {
            await page.evaluate(CODED_ON({ scope: '[data-board-hero]', selector: 'img' }));
            await sleep(400);
            // The figure's middle: its box, not the picture (a sheet's picture is every frame at once).
            const hero = await page.evaluate(`(() => { const h = document.querySelector('[data-board-hero]'); const r = h.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height * 0.6 }; })()`);
            // The farthest bare ground on the mat: the hero's flag is planted there and it walks to it.
            const target = await page.evaluate(`(() => {
                const m = document.querySelector('[data-board-origin]').getBoundingClientRect();
                let best = null;
                for (let y = m.top + m.height * 0.15; y < m.bottom - m.height * 0.15; y += m.height / 14) for (let x = m.left + m.width * 0.1; x < m.right - m.width * 0.1; x += m.width / 20) {
                    const el = document.elementFromPoint(x, y);
                    if (!el || !m || el.closest('[data-token-art], [data-board-hero], [data-flag], button')) continue;
                    const d = Math.hypot(x - ${hero.x}, y - ${hero.y});
                    if (!best || d > best.d) best = { x, y, d };
                }
                return best;
            })()`);
            const restShot = await grab(page, sharp, dpr);
            const rest = new Map((await judgeAll(restShot)).map(v => [v.b, v.verdict]));
            await page.evaluate('(window.__perf.game.GameLoop.start(), true)');
            await page.mouse('mouseMoved', hero.x, hero.y);
            await page.mouse('mousePressed', hero.x, hero.y, { button: 'left', buttons: 1, clickCount: 1 });
            for (let i = 1; i <= 20; i++) { await page.mouse('mouseMoved', hero.x + (target.x - hero.x) * i / 20, hero.y + (target.y - hero.y) * i / 20, { buttons: 1, button: 'left' }); await sleep(30); }
            await sleep(200);
            await page.mouse('mouseReleased', target.x, target.y, { button: 'left', buttons: 0, clickCount: 1 });
            // A drop that gave no order (it landed on something): the same order through the engine,
            // as the drop gives it (`Orders.orderAt`), where the engine is reachable.
            await sleep(300);
            await page.evaluate(`(() => {
                const g = window.__perf?.game; const h = g?.GameState?.heroes?.[0];
                if (!g?.Orders || !h || /steps/.test(document.querySelector('[data-board-hero]')?.style.transition || '')) return false;
                const m = document.querySelector('[data-board-origin]'); const r = m.getBoundingClientRect(); const k = Number(m.dataset.naturalWidth) / r.width;
                g.Orders.orderAt(h.id, { x: (${target.x} - r.left) * k, y: (${target.y} - r.top) * k });
                return true;
            })()`);
            // From its first step (a stepped glide on its box), for 3 s.
            await page.waitFor(`/steps/.test(document.querySelector('[data-board-hero]')?.style.transition || '')`, { timeoutMs: 6000, intervalMs: 50, what: 'the hero to start walking' }).catch(() => null);
            let judged = 0, faults = 0, moved = 0, last = null;
            const until = Date.now() + 4000;
            while (Date.now() < until) {
                const cell = await page.evaluate(`(() => { const h = document.querySelector('[data-board-hero]'); if (!h) return null; const r = h.getBoundingClientRect(); return { x: r.left - 80, y: r.top - 80, width: r.width + 160, height: r.height + 160, at: r.left + ',' + r.top }; })()`);
                if (!cell) break;
                const vs = await judgeAll(await grab(page, sharp, dpr, cell), 2);
                judged++;
                if (last && cell.at !== last) moved++;
                last = cell.at;
                if (faultsOf(vs, rest)) faults++;
            }
            await page.evaluate('(window.__perf.game.GameLoop.stop(), true)');
            await page.evaluate(CODED_OFF);
            rows.push({ id: 'walk', what: 'the hero walking to far bare ground it was dropped on (the game running, its own glide), 4 s: frames with its art not exact', judged, faults, note: `it had moved since the frame before in ${moved} of them` });
        }

        // drag: a Token carried across the mat, one device pixel a step.
        if (want('drag')) {
            const tokens = await page.evaluate(`[...document.querySelectorAll('[data-token-art="true"]')].map(el => { const i = el.querySelector('img'); const r = (i || el).getBoundingClientRect(); return { type: el.dataset.tokenType, x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).filter(t => t.x > 0 && t.y > 0 && t.x < innerWidth && t.y < innerHeight)`);
            let picked = null;
            for (const t of tokens) {
                await page.mouse('mouseMoved', t.x, t.y);
                await page.mouse('mousePressed', t.x, t.y, { button: 'left', buttons: 1, clickCount: 1 });
                for (let i = 1; i <= 4; i++) { await page.mouse('mouseMoved', t.x + 4 * i, t.y + 3 * i, { buttons: 1, button: 'left' }); await sleep(40); }
                await sleep(300);
                if (await page.evaluate(`!!document.querySelector('[data-carried-ghost] img')`)) { picked = { ...t, x: t.x + 16, y: t.y + 12 }; break; }
                await page.mouse('mouseReleased', t.x + 16, t.y + 12, { button: 'left', buttons: 0, clickCount: 1 });
                await sleep(500);
            }
            if (!picked) {
                rows.push({ id: 'drag', what: 'a Token carried across the mat', judged: 0, faults: 0, note: 'no Token could be picked up: not judged' });
            } else {
                await page.evaluate(CODED_ON({ scope: '[data-carried-ghost]', selector: 'img' }));
                await sleep(300);
                let x = picked.x, y = picked.y, judged = 0, faults = 0, jumps = 0, last = null;
                for (let i = 0; i < 32; i++) {
                    x += (i < 16 ? 1 : -1) / dpr;
                    if (i % 4 === 0) y += 1 / dpr;
                    await page.mouse('mouseMoved', x, y, { buttons: 1, button: 'left' });
                    await frame(page);
                    const vs = await judgeAll(await grab(page, sharp, dpr), 3);
                    judged++;
                    if (faultsOf(vs)) faults++;
                    const g = vs[0]?.box;
                    if (g) {
                        const at = { x: g.left * dpr, y: g.top * dpr };
                        if (last && Math.hypot(at.x - last.x, at.y - last.y) > 2.5) jumps++;
                        last = at;
                    }
                }
                await page.mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
                await page.evaluate(CODED_OFF);
                rows.push({ id: 'drag', what: `a ${picked.type} carried across the mat one device pixel a step: frames with the carried ghost not exact`, judged, faults, note: `the ghost jumped more than 2 px in ${jumps} of ${judged - 1} one-pixel moves (its landing; said, not judged: being reworked)` });
            }
            await sleep(1200);
        }

        // wiggle: a worked Token's hit loop, the game running.
        if (want('wiggle')) rows.push(await wiggleCase(page, sharp, dpr, { judgeAll, app: !!app }));

        // The pannable views.
        for (const id of ['hall', 'atlas', 'codex']) {
            if (!want(`pan-${id}`)) continue;
            const v = VIEWS[id];
            try {
                await v.open(page);
            } catch (err) {
                rows.push({ id: `pan-${id}`, what: `the ${id} dragged`, judged: 0, faults: 0, note: `did not open (${err.message}): not judged` });
                continue;
            }
            await sleep(2500);
            if (id === 'hall') rows.push(await skyCase(page, sharp, dpr));
            await page.evaluate(CODED_ON({ scope: v.scope, selector: 'img, canvas', canvases: true, plain: true }));
            await sleep(500);
            const rest = new Map((await judgeAll(await grab(page, sharp, dpr))).map(q => [q.b, q.verdict]));
            const at = await page.evaluate(`(() => {
                const pan = document.querySelector(${JSON.stringify(v.pan)});
                const r = pan.getBoundingClientRect();
                const x0 = Math.max(r.left, 0), y0 = Math.max(r.top, 0), x1 = Math.min(r.right, innerWidth), y1 = Math.min(r.bottom, innerHeight);
                for (let y = y0 + (y1 - y0) * 0.3; y < y1 - 40; y += 17) for (let x = x0 + (x1 - x0) * 0.3; x < x1 - 40; x += 23) {
                    const el = document.elementFromPoint(x, y);
                    if (el && pan.contains(el) && !el.closest('button') && el.tagName !== 'IMG') return { x: Math.round(x), y: Math.round(y) };
                }
                return null;
            })()`);
            if (!at) {
                rows.push({ id: `pan-${id}`, what: `the ${id} dragged`, judged: 0, faults: 0, note: 'no background to press: not judged' });
            } else {
                let x = at.x, y = at.y, judged = 0, faults = 0;
                await page.mouse('mouseMoved', x, y);
                await page.mouse('mousePressed', x, y, { button: 'left', buttons: 1, clickCount: 1 });
                x += 8; y += 6;
                await page.mouse('mouseMoved', x, y, { buttons: 1, button: 'left' });
                for (let i = 0; i < 16; i++) {
                    x += 1 / dpr;
                    if (i % 3 === 0) y += 1 / dpr;
                    await page.mouse('mouseMoved', x, y, { buttons: 1, button: 'left' });
                    const vs = await judgeAll(await grab(page, sharp, dpr));
                    judged += vs.filter(q => q.verdict !== 'unseen').length;
                    faults += faultsOf(vs, rest);
                }
                await page.mouse('mouseReleased', x, y, { button: 'left', buttons: 0, clickCount: 1 });
                const pictures = [...rest.values()].filter(q => q !== 'unseen').length;
                rows.push({ id: `pan-${id}`, what: `the ${id === 'codex' ? 'Encyclopedia chart' : id === 'hall' ? 'Guild Hall star map' : 'Atlas'} dragged one device pixel a step, 16 steps: picture-frames not exact`, judged, faults, note: `${pictures} pictures judged at rest, ${[...rest.values()].filter(q => q === 'uneven').length} uneven there` });
            }
            if (v.pick) rows.push(await glideCase(page, sharp, dpr, id, v, rest, judgeAll, at, { verbose, log }));
            await page.evaluate(CODED_OFF);
            await v.close(page);
            await sleep(1500);
        }
    } finally {
        if (!app) await page.close();
    }
    if (verbose) for (const r of rows) log(JSON.stringify(r));
    return rows;
}

/**
 * The wiggle case (brief 1210 Q5): the first hero ordered onto a Redberry Bush (its farming sway,
 * the finest art that wiggles) through the engine and the game run until the bush's hit loop is
 * live; in the app, whichever Token a hero already works. Its picture is coded and shot as fast as
 * shots come for 4 s, the game running (the hero swinging, chips flying): a shot is a fault when the
 * picture is not drawn pixel for texel. The poses seen are counted, so a run that never caught the
 * Token mid-wiggle says so.
 */
async function wiggleCase(page, sharp, dpr, { judgeAll, app = false }) {
    const none = (note) => ({ id: 'wiggle', what: 'a worked Token wiggling', judged: 0, faults: 0, note });
    if (!app) {
        const ordered = await page.evaluate(`(() => {
            const g = window.__perf?.game; const h = g?.GameState?.heroes?.[0];
            const el = document.querySelector('[data-token-art="true"][data-token-type="token_redberry_bush"]');
            if (!g?.Orders || !h || !el) return false;
            const t = g.BoardState.getTokenById(el.dataset.tokenId);
            return !!g.Orders.orderAt(h.id, { x: t.x, y: t.y }).success;
        })()`);
        if (!ordered) return none('no Redberry Bush the first hero could be ordered onto: not judged');
        await page.evaluate('(window.__perf.game.GameLoop.start(), true)');
        const live = await page.waitFor(`!!document.querySelector('[data-hit-art][data-token-hit-live="true"]')`, { timeoutMs: 30000, intervalMs: 100, what: 'the bush to be worked' }).catch(() => false);
        if (!live) {
            await page.evaluate('(window.__perf.game.GameLoop.stop(), true)');
            return none('the hero never started work on the bush: not judged');
        }
    }
    const worked = await page.evaluate(`(() => { const el = document.querySelector('[data-hit-art][data-token-hit-live="true"]'); return el ? { id: el.dataset.hitArt, hit: el.dataset.tokenHit, type: el.closest('[data-token-type]')?.dataset.tokenType } : null; })()`);
    if (!worked) return none('no Token is being worked: not judged');
    const wrap = `document.querySelector('[data-hit-art="${worked.id}"]')`;
    await page.evaluate(CODED_ON({ scope: `[data-hit-art="${worked.id}"]`, selector: 'img' }));
    await sleep(300);
    let judged = 0, faults = 0;
    const poses = new Set();
    try {
        const until = Date.now() + 4000;
        while (Date.now() < until) {
            const cell = await page.evaluate(`(() => { const el = ${wrap}; const r = el.querySelector('img').getBoundingClientRect(); return { x: r.left - 16, y: r.top - 16, width: r.width + 32, height: r.height + 32, pose: el.style.transform }; })()`);
            const vs = await judgeAll(await grab(page, sharp, dpr, cell), 2);
            judged++;
            poses.add(cell.pose);
            if (faultsOf(vs)) faults++;
        }
    } finally {
        await page.evaluate(CODED_OFF);
        if (!app) await page.evaluate('(window.__perf.game.GameLoop.stop(), true)');
    }
    return { id: 'wiggle', what: `a worked ${worked.type} wiggling (${worked.hit}), the game running, 4 s: shots with its art not exact`, judged, faults, note: `${poses.size} poses seen (${[...poses].map(p => p || 'none').join(' | ')})` };
}

/** A hero's still portrait and one with an animation sheet (`AssetManager.ANIMATION_MAP`). */
const HERO_LOOKS = { sheet: 'hm_fighter_por', portrait: 'hn_adventure_por' };

/**
 * Give the first hero `sprite` (an engine field, so the game draws it as it draws any hero) and
 * wait for the figure. False where the engine is not reachable (`__perf.game`: the perf build).
 */
async function heroLook(page, sprite) {
    const done = await page.evaluate(`(() => {
        const g = window.__perf?.game; const h = g?.GameState?.heroes?.[0];
        if (!h) return false;
        h.spriteId = ${JSON.stringify(sprite)};
        g.EventBus.publish('heroes_updated', {});
        return true;
    })()`);
    if (done) await sleep(1200);
    return done;
}

/**
 * The spots case (see the call). Moves the first hero's body in the engine and lets the game draw
 * it; where the engine is not reachable (the desktop app), writes the box's transform instead,
 * which judges the renderer but not the game's own placing (said in the note).
 */
async function spotsCase(page, sharp, dpr, fit, { judgeAll, log, verbose, keep, app = false }) {
    const viaEngine = !app && await page.evaluate('!!window.__perf?.game?.BoardState');
    const id = viaEngine ? await page.evaluate('window.__perf.game.GameState.heroes[0].id') : null;
    // The box's corner in mat units, read from its style (a translate, or across and down apart).
    const box = await page.evaluate(`(() => {
        const h = document.querySelector('[data-board-hero]');
        const n = (s) => (s || '').match(/-?[\\d.]+(?=px)/g)?.map(Number) || [];
        const t = n(h.style.transform), d = n(h.style.translate);
        return { w: h.offsetWidth, h: h.offsetHeight, x: (t[0] || 0) + (d[0] || 0), y: (t[1] || 0) + (d[1] || 0), transform: h.style.transform, translate: h.style.translate };
    })()`);
    const perUnit = fit * dpr;
    const half = { x: box.w / 2, y: box.h / 2 };
    // Where the box stands, in whole device px from the mat's corner: the phases below are then
    // exact fractions of a device px, the half among them, whatever spot the guild started on.
    const whole = { x: Math.floor(box.x * perUnit), y: Math.floor(box.y * perUnit) };
    // Box corner (device px from the mat's corner) in, hero set down there.
    const put = async (bx, by) => {
        if (viaEngine) {
            await page.evaluate(`(() => { const g = window.__perf.game; const b = g.BoardState.heroBodyOf(${JSON.stringify(id)}); b.x = ${bx / perUnit + half.x}; b.y = ${by / perUnit + half.y}; g.EventBus.publish('board:heroes_walked', {}); return true; })()`);
        } else {
            await page.evaluate(`(() => { const h = document.querySelector('[data-board-hero]'); h.style.transition = 'none'; h.style.translate = 'none'; h.style.transform = 'translate(' + ${bx / perUnit} + 'px, ' + ${by / perUnit} + 'px)'; return true; })()`);
        }
        await frame(page);
        await frame(page);
    };
    let judged = 0, faults = 0;
    const bad = [];
    const looks = viaEngine ? Object.entries(HERO_LOOKS) : [['as it is', null]];
    for (const [look, sprite] of looks) {
        if (sprite) await heroLook(page, sprite);
        await page.evaluate(CODED_ON({ scope: '[data-board-hero]', selector: 'img' }));
        await sleep(400);
        const rest = new Map((await judgeAll(await grab(page, sharp, dpr))).map(v => [v.b, v.verdict]));
        for (const [bx, by] of [[0, 0], [37, -23], [-51, 14], [83, 41]]) {
            for (const axis of ['x', 'y']) {
                for (let k = 0; k < 16; k++) {
                    const ph = k / 16;
                    await put(whole.x + bx + (axis === 'x' ? ph : 0), whole.y + by + (axis === 'y' ? ph : 0));
                    const cell = await page.evaluate(`(() => { const h = document.querySelector('[data-board-hero]'); const r = h.getBoundingClientRect(); return { x: r.left - 80, y: r.top - 80, width: r.width + 160, height: r.height + 160 }; })()`);
                    const shot = await grab(page, sharp, dpr, cell);
                    const vs = await judgeAll(shot, 0);
                    judged++;
                    if (verbose && vs.some(q => q.verdict === 'uneven')) log(`spots: ${look} ${axis} +${ph}: ${JSON.stringify(vs.map(q => [q.verdict, q.step, q.lengths]))}`);
                    if (faultsOf(vs, rest)) {
                        faults++;
                        if (bad.length < 4) bad.push(`${look} ${axis} +${ph}`);
                        if (keep && bad.length === 1) (await import('node:fs')).writeFileSync(`${keep}/spots-bad.png`, shot.png);
                    }
                }
            }
        }
        await page.evaluate(CODED_OFF);
    }
    if (viaEngine) {
        await put(box.x * perUnit, box.y * perUnit);
        await heroLook(page, HERO_LOOKS.sheet);
    } else {
        await page.evaluate(`(() => { const h = document.querySelector('[data-board-hero]'); h.style.transform = ${JSON.stringify(box.transform || '')}; h.style.translate = ${JSON.stringify(box.translate || '')}; return true; })()`);
    }
    const how = viaEngine ? 'set down through the engine, with an animation sheet and with a still portrait' : 'its box moved by the bench past the game\'s own placing (no engine here): this judges the window\'s drawing, the halves expected to fault as in headless Chrome; the game itself never stands a hero there now (see heroes)';
    return { id: 'spots', what: `the hero on ${judged} spots, 16 phases a sixteenth of a device px apart on each axis from four places, ${how}`, judged, faults, note: bad.length ? `not exact at ${bad.join(', ')}` : '' };
}

/**
 * The Hall's drifting star sky: the star layer alone (the map and the clouds hidden), 8 shots a
 * quarter second apart, each judged by the share of its pixels in the star tile's own colours: drawn
 * pixel for texel every pixel is; resampled between whole pixels, a star's edge blends into new ones.
 */
async function skyCase(page, sharp, dpr) {
    const src = await page.evaluate(`(() => { const l = document.querySelector('[data-hall-sky-layer="stars"]'); return l ? new URL(getComputedStyle(l).backgroundImage.replace(/^url\\("?|"?\\)$/g, ''), location.href).href : null; })()`);
    if (!src) return { id: 'sky', what: 'the Hall sky drifting', judged: 0, faults: 0, note: 'no star layer: not judged' };
    // The tile's own colours: fetched here, or read in the page where this side cannot reach the
    // picture (the desktop app), given 5 s.
    let colours;
    try {
        const res = await fetch(src);
        const { data } = await sharp(Buffer.from(await res.arrayBuffer())).raw().ensureAlpha().toBuffer({ resolveWithObject: true });
        const set = new Set();
        for (let q = 0; q < data.length; q += 4) set.add((data[q] << 16) | (data[q + 1] << 8) | data[q + 2]);
        colours = [...set];
    } catch {
        colours = await page.evaluate(`Promise.race([new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
                const g = c.getContext('2d'); g.drawImage(img, 0, 0);
                const d = g.getImageData(0, 0, c.width, c.height).data; const set = new Set();
                for (let q = 0; q < d.length; q += 4) set.add((d[q] << 16) | (d[q + 1] << 8) | d[q + 2]);
                resolve([...set]);
            };
            img.onerror = () => resolve(null);
            img.src = ${JSON.stringify(src)};
        }), new Promise((resolve) => setTimeout(() => resolve(null), 5000))])`, { timeoutMs: 15000 }).catch(() => null);
    }
    if (!colours) return { id: 'sky', what: 'the Hall sky drifting', judged: 0, faults: 0, note: 'its tile could not be read: not judged' };
    const palette = new Set(colours);
    await page.evaluate(`(() => { const st = document.createElement('style'); st.id = 'crisp-sky-only'; st.textContent = '[data-guild-hall-board], [data-hall-sky-layer="clouds"] { visibility: hidden !important; }'; document.head.appendChild(st); return true; })()`);
    await sleep(600);
    const sky = await page.evaluate(`(() => { const r = document.querySelector('[data-hall-sky]').getBoundingClientRect(); return { x: Math.round(r.left + r.width * 0.3), y: Math.round(r.top + r.height * 0.2), width: 400, height: 300 }; })()`);
    let faults = 0, worst = 1;
    for (let i = 0; i < 8; i++) {
        const s = await grab(page, sharp, dpr, sky);
        let inPal = 0, total = 0;
        for (let p = 0; p < s.raw.length; p += 4) { total++; if (palette.has((s.raw[p] << 16) | (s.raw[p + 1] << 8) | s.raw[p + 2])) inPal++; }
        const share = inPal / total;
        worst = Math.min(worst, share);
        if (share < 0.995) faults++;
        await sleep(250);
    }
    await page.evaluate(`(document.getElementById('crisp-sky-only')?.remove(), true)`);
    return { id: 'sky', what: 'the Hall star sky drifting, 8 shots: shots with its stars resampled (under 99.5 % of pixels in the tile\'s own colours)', judged: 8, faults, note: `worst ${(100 * worst).toFixed(1)} % in its own colours` };
}

/** A picked star or chart box glides into view: every picture judged in the shots taken mid-glide. */
async function glideCase(page, sharp, dpr, id, v, rest, judgeAll, ground, { verbose = false, log = console.log } = {}) {
    const targets = await page.evaluate(`[...document.querySelectorAll(${JSON.stringify(v.pick)})].map(b => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }).filter(p => p.x > 150 && p.x < innerWidth - 150 && p.y > 150 && p.y < innerHeight - 150)`);
    // The view dragged well away from where it starts, so the way back is a long glide.
    const dragAway = async (k) => {
        if (!ground) return;
        const dx = (k % 2 ? -1 : 1) * 230, dy = 120;
        await page.mouse('mouseMoved', ground.x, ground.y);
        await page.mouse('mousePressed', ground.x, ground.y, { button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 12; i++) { await page.mouse('mouseMoved', ground.x + dx * i / 12, ground.y + dy * i / 12, { buttons: 1, button: 'left' }); await sleep(20); }
        await page.mouse('mouseReleased', ground.x + dx, ground.y + dy, { button: 'left', buttons: 0, clickCount: 1 });
        await sleep(400);
    };
    let judged = 0, faults = 0;
    // The two farthest from the middle: the longest glides.
    const mid = await page.evaluate('({ x: innerWidth / 2, y: innerHeight / 2 })');
    targets.sort((a, b) => Math.hypot(b.x - mid.x, b.y - mid.y) - Math.hypot(a.x - mid.x, a.y - mid.y));
    // The glide in slow motion (its own path and easing, ten times as long), so shots land in it:
    // every animation started in the view plays at a tenth of its rate, a CSS transition (heard as it
    // is made) or a script's Web Animation alike.
    await page.evaluate(`(() => {
        const inView = (el) => !!el?.closest?.(${JSON.stringify(v.scope)});
        const slow = (a) => { try { a.playbackRate = 0.1; window.__crispSlow.n++; } catch { /* finished */ } };
        const animate = Element.prototype.animate;
        window.__crispSlow = { n: 0, animate, run: (e) => { if (inView(e.target)) for (const a of e.target.getAnimations()) slow(a); } };
        Element.prototype.animate = function (...args) { const a = animate.apply(this, args); if (inView(this)) slow(a); return a; };
        document.addEventListener('transitionrun', window.__crispSlow.run, true);
        return true;
    })()`);
    const home = v.home ? await page.evaluate(`(() => { const b = document.querySelector(${JSON.stringify(v.home)}); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`) : null;
    for (const [k, t] of (home ? [home, home] : targets.slice(0, 2)).entries()) {
        if (home) await dragAway(k);
        await page.click(t.x, t.y);
        await sleep(150);
        const t0 = Date.now();
        while (Date.now() - t0 < 1500) {
            const vs = await judgeAll(await grab(page, sharp, dpr), 40);
            judged += vs.filter(q => q.verdict !== 'unseen').length;
            faults += faultsOf(vs, rest);
            if (verbose && faultsOf(vs, rest)) log(`glide-${id}: ${JSON.stringify(vs.filter(q => q.verdict === 'uneven' || (q.verdict === 'blended' && rest.get(q.b) !== 'blended')).map(q => [q.verdict, q.blendShare, Math.round(q.box.left), Math.round(q.box.top), Math.round(q.box.width)]))} drawer ${await page.evaluate(`(() => { const d = [...document.querySelectorAll('aside, [role=dialog], [data-drawer]')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0)[0]; return d ? Math.round(d.left) + '..' + Math.round(d.right) : 'none'; })()`)}`);
        }
        await sleep(2000);
    }
    const glides = await page.evaluate(`(() => { const s = window.__crispSlow; if (!s) return 0; Element.prototype.animate = s.animate; document.removeEventListener('transitionrun', s.run, true); delete window.__crispSlow; return s.n; })()`);
    const what = home ? 'the chart gliding back to its start after a drag away (twice' : 'the star map gliding onto a picked star (two picks';
    return { id: `glide-${id}`, what: `${what}, the glide slowed tenfold): picture-frames not exact mid-glide`, judged, faults, note: home || targets.length ? `${glides} glide${glides === 1 ? '' : 's'} played` : 'nothing to pick: not judged' };
}
