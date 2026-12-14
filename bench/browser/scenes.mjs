// Scene set-up for the drawing bench: which stress board, and what is done to the UI on top of
// it. Opening things uses REAL input (`Input.dispatchMouseEvent` on the button the player
// clicks); bursts call the game's own functions from a timer inside the page, so they keep
// coming through the settle and the measured window.

import { sleep } from './cdp.mjs';

/** Centre of the first visible element matching `selector`, or null. */
export async function centreOf(page, selector) {
    return page.evaluate(`(() => {
        for (const el of document.querySelectorAll(${JSON.stringify(selector)})) {
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth) {
                return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + Math.min(r.height, innerHeight - r.top) / 2) };
            }
        }
        return null;
    })()`);
}

async function clickSelector(page, selector, { double = false } = {}) {
    const at = await centreOf(page, selector);
    if (!at) throw new Error(`nothing to click: ${selector}`);
    if (double) await page.doubleClick(at.x, at.y);
    else await page.click(at.x, at.y);
    return at;
}

/**
 * Click until `opened` holds: a click that lands while the page is still busy settling the
 * board can be lost, so it is retried, but only while the thing is still shut (a second click
 * on an open toggle would close it).
 */
export async function clickUntil(page, selector, opened, what, tries = 3, { double = false } = {}) {
    for (let i = 1; i <= tries; i++) {
        await clickSelector(page, selector, { double });
        try {
            await page.waitFor(opened, { timeoutMs: 4000, what });
            return i;
        } catch (err) {
            if (i === tries) throw err;
        }
    }
    return tries;
}

// The hero panel is a drawer region too, and it stays open beside the Bank: not the Bank.
export const BANK_OPEN = `!!document.querySelector('[data-dnd-region="drawer"]:not([data-shop-drawer]):not([data-bottom-hero-dock]):not([data-hero-panel] *)')`;
export const SHOP_OPEN = `document.querySelector('[data-shop-drawer]')?.getAttribute('data-shop-drawer-state') === 'open'`;

async function openBank(page) {
    const n = await clickUntil(page, 'button[aria-label="Item Bank"]', BANK_OPEN, 'the Bank drawer');
    return `clicked the Item Bank button (real input${n > 1 ? `, ${n} clicks` : ''})`;
}

async function openShop(page) {
    const n = await clickUntil(page, 'button[aria-label="Shop"]', SHOP_OPEN, 'the Shop drawer');
    return `clicked the Shop button (real input${n > 1 ? `, ${n} clicks` : ''})`;
}

async function openInspect(page) {
    // The dock figure's strip sits at the bottom edge; its visible part is the target. A single
    // click only selects the hero; a double-click opens the sheet.
    const n = await clickUntil(page, '[data-dock-hero]', `!!document.querySelector('[data-dock-selected="true"]')`, 'the hero inspection sheet', 3, { double: true });
    await sleep(300);
    return `double-clicked the first dock hero (real input${n > 1 ? `, ${n} tries` : ''})`;
}

/**
 * The Guild Hall in place of the mat, its roster upgrade picked: on a board still at the
 * recruit-hero step the tutorial's two standing beacons are showing (on the roster node and on
 * the inspection's upgrade button), so their cost is measured with a target, not only looking
 * for one.
 */
async function openHall(page) {
    const n = await clickUntil(page, '#guild-bubble-target', `!!document.querySelector('[data-guild-roster-upgrade="true"]')`, 'the Guild Hall');
    await sleep(500);
    const beacons = await page.evaluate(`document.querySelectorAll('.rounded-full.border-yellow-400').length`);
    return `clicked the Guild Hall bubble (real input${n > 1 ? `, ${n} clicks` : ''}); ${beacons} tutorial beacon(s) showing`;
}

/**
 * The world the Atlas shows, made as a new game makes it (`EngineBootstrap.createDefaultGameData`):
 * the Starter Camp's Region, then the world. A stress board is built without either, and the
 * Atlas then shows its "no world" page, which is not the map. On a board already laid out the
 * Region lays nothing on the mat; it only becomes the Region the guild is in, so the map has a
 * "you are here" cell. ⚠️ The seed is fixed rather than the new game's (the time the game was made),
 * so every run, and both sides of an A/B, draw the same map. Only this tab's game is touched.
 */
const MAKE_WORLD = `(() => {
    const G = window.__perf.game;
    if (G.GameState.state?.world) return 'had a world';
    G.Atlas.createStarterRegion();
    const world = G.World.createWorld({ seed: 1 });
    return world ? 'made the Starter Camp and world ' + world.seed + ' (' + world.cells.length + ' cells) first' : null;
})()`;

/**
 * The Atlas opened and closed over the busy mat every 1.5 s from a page timer: a click at the
 * centre of the Atlas bubble (it takes a click only inside its circle). Each open glides the
 * camera out to the world map, the mat leaving the page, and each close glides back, the mat
 * mounting again.
 */
async function atlasToggle(page) {
    const world = await page.evaluate(MAKE_WORLD);
    if (!world) throw new Error('could not make a world for the Atlas to show');
    const ok = await page.evaluate(`(() => {
        const button = document.querySelector('#atlas-bubble-target button');
        if (!button) return false;
        const press = () => {
            const r = button.getBoundingClientRect();
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
        };
        press();
        window.__benchTimer = setInterval(press, 1500);
        return true;
    })()`);
    if (!ok) throw new Error('no Atlas bubble to click');
    try {
        await page.waitFor(`!!document.querySelector('[data-atlas-screen]')`, { timeoutMs: 4000, what: 'the Atlas' });
    } catch (err) {
        // The page the Atlas shows without a world names itself, so say which page it was.
        const shown = await page.evaluate(`document.querySelector('[data-world-page]')?.getAttribute('data-world-page') ?? 'none in the page'`).catch(() => '?');
        throw new Error(`${err.message} (the world page shown: ${shown})`, { cause: err });
    }
    return `${world}; the Atlas bubble clicked every 1.5 s from a page timer (open, close, open…)`;
}

/**
 * The Guild Hall opened and closed over the busy mat every 1.5 s from a page timer: a click at the
 * centre of the Guild Hall bubble (it takes a click only inside its circle). Where the build has
 * the camera glide, each open and close glides between the mat and the night sky; before it, a
 * swap.
 */
async function hallToggle(page) {
    const ok = await page.evaluate(`(() => {
        const button = document.querySelector('#guild-bubble-target button');
        if (!button) return false;
        const press = () => {
            const r = button.getBoundingClientRect();
            button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 }));
        };
        press();
        window.__benchTimer = setInterval(press, 1500);
        return true;
    })()`);
    if (!ok) throw new Error('no Guild Hall bubble to click');
    await page.waitFor(`!!document.querySelector('[data-guild-hall-board]')`, { timeoutMs: 4000, what: 'the Guild Hall' });
    return 'the Guild Hall bubble clicked every 1.5 s from a page timer (open, close, open…)';
}

/**
 * The title at rest: the game loaded with no save open (no `?stress`), its live mat playing in a
 * frame behind the title's menu. Ready when that frame is shown: `landingSceneHost.js` fades it in
 * once the frame's page says its mat is drawn. The frame is a page of its own on the same thread,
 * so its work shows in this page's frames; the main page's own mat sits hidden beneath.
 */
async function titleAtRest(page) {
    await page.waitFor(`document.querySelector('[data-landing-frame]')?.style.opacity === '1'`,
        { timeoutMs: 120000, intervalMs: 250, what: 'the title\'s live mat (its frame shown)' });
    const at = await page.evaluate(`(() => {
        const frame = document.querySelector('[data-landing-frame]');
        let built = null;
        try { built = frame.contentWindow.__landingScene?.buildMs ?? null; } catch { built = null; }
        return { ms: Math.round(performance.now()), built, menu: !!document.querySelector('[data-landing-panel]') };
    })()`);
    if (!at.menu) throw new Error('the live mat is shown but the title menu is not');
    return `the title with no save open, its live mat shown by ${at.ms} ms after the load (its scene built in ${at.built ?? '?'} ms)`;
}

// --- The pointer sweeping the mat (`hoversweep`) -------------------------------------------------

/**
 * The sweep's path: a Lissajous figure over a box, its two sides on co-prime periods so the path
 * crosses the whole box and does not retrace itself within a window. A point is a function of the
 * time since the sweep started, so a page that answers moves slowly gets fewer of them along the
 * same path, never a different path.
 */
export const SWEEP = Object.freeze({ periodXMs: 3100, periodYMs: 2300, phaseY: Math.PI / 3, stepMs: 16, insetX: 0.15, insetY: 0.18 });

/** Where the pointer is `tMs` into the sweep, in CSS px. */
export function sweepPoint(box, tMs) {
    const x = box.x + box.w * (0.5 + 0.5 * Math.sin((2 * Math.PI * tMs) / SWEEP.periodXMs));
    const y = box.y + box.h * (0.5 + 0.5 * Math.sin((2 * Math.PI * tMs) / SWEEP.periodYMs + SWEEP.phaseY));
    return { x: Math.round(x), y: Math.round(y) };
}

/** The part of the mat on screen, inset from its edges, as the box the sweep stays inside; null with no mat in view. */
export function sweepBox(rect, view) {
    const left = Math.max(rect.left, 0);
    const top = Math.max(rect.top, 0);
    const w = Math.min(rect.right, view.w) - left;
    const h = Math.min(rect.bottom, view.h) - top;
    if (!(w >= 100 && h >= 100)) return null;
    return { x: left + SWEEP.insetX * w, y: top + SWEEP.insetY * h, w: (1 - 2 * SWEEP.insetX) * w, h: (1 - 2 * SWEEP.insetY) * h };
}

/** The sweeps running, by page: the scene's stop and its after-window note find theirs here. */
const sweeps = new WeakMap();

/**
 * Move the pointer along the sweep with real input (`Input.dispatchMouseEvent`, no button held)
 * from Node, about every `SWEEP.stepMs`, until it is stopped or the page goes. Each move waits for
 * the browser to take it, as a mouse does not, so a busy page gets fewer moves, never a queue.
 */
function startSweep(page, box) {
    const state = { box, sent: 0, atWindow: 0, windowAt: 0, stopped: false, error: null };
    const t0 = Date.now();
    state.done = (async () => {
        while (!state.stopped) {
            const t = Date.now() - t0;
            const p = sweepPoint(box, t);
            try {
                await page.mouse('mouseMoved', p.x, p.y);
            } catch (err) {
                state.error = err.message;
                break;
            }
            state.sent++;
            const wait = SWEEP.stepMs - (Date.now() - t0 - t);
            if (wait > 0) await sleep(wait);
        }
    })();
    sweeps.set(page, state);
    return state;
}

/**
 * `hoversweep`: the pointer sweeping across the busy mat without pressing, as a player looking
 * over their board: every move runs the mat's pointer handling, and the Tokens, heroes and loot
 * it passes over take their hover as for a player (a loot pile, for one, is collected as the
 * pointer moves off it: `SpriteLayerView.jsx`).
 */
async function hoverSweep(page) {
    const box = await page.evaluate(`(() => {
        const mat = document.querySelector('[data-board-origin]');
        if (!mat) return null;
        const r = mat.getBoundingClientRect();
        return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: innerWidth, h: innerHeight };
    })()`);
    const inside = box && sweepBox(box, { w: box.w, h: box.h });
    if (!inside) throw new Error('no mat in view to sweep the pointer across');
    // How much of the path lands on the mat rather than on something drawn over it (the dock, a
    // bubble, the Perf HUD): read once, before the pointer moves.
    const samples = Array.from({ length: 64 }, (_, i) => sweepPoint(inside, (i * 20000) / 64));
    const onMat = await page.evaluate(`(${JSON.stringify(samples)}).filter(p => document.elementFromPoint(p.x, p.y)?.closest('[data-mat-board]')).length`);
    if (onMat < samples.length / 2) throw new Error(`only ${onMat} of ${samples.length} points of the sweep are on the mat: something covers it`);
    // One listener that goes with the first move: proof the moves reach the mat, at no cost after.
    await page.evaluate(`(() => {
        window.__benchSweepSeen = false;
        document.querySelector('[data-mat-board]').addEventListener('pointermove', () => { window.__benchSweepSeen = true; }, { once: true, passive: true });
        return true;
    })()`);
    const state = startSweep(page, inside);
    try {
        await page.waitFor('window.__benchSweepSeen === true', { timeoutMs: 5000, what: 'a pointer move on the mat' });
    } catch (err) {
        state.stopped = true;
        throw new Error(`${err.message}${state.error ? ` (the sweep stopped: ${state.error})` : ''}`, { cause: err });
    }
    return `the pointer sweeping a ${Math.round(inside.w)} × ${Math.round(inside.h)} px box over the mat (real input, no button, a move about every ${SWEEP.stepMs} ms along a ${SWEEP.periodXMs} × ${SWEEP.periodYMs} ms Lissajous path; ${Math.round((100 * onMat) / samples.length)} % of it on the mat)`;
}

/** The window starts: count the moves from here. */
function sweepWindowStart(page) {
    const state = sweeps.get(page);
    if (!state) return;
    state.atWindow = state.sent;
    state.windowAt = Date.now();
}

/** The moves the window saw, as a line's tail and as numbers of the run. */
function sweepAfter(page) {
    const state = sweeps.get(page);
    if (!state) return null;
    const moves = state.sent - state.atWindow;
    const seconds = (Date.now() - state.windowAt) / 1000;
    const perS = seconds > 0 ? Math.round((10 * moves) / seconds) / 10 : null;
    return {
        note: `${moves} pointer moves in the window (${perS}/s)${state.error ? `; the sweep stopped: ${state.error}` : ''}`,
        values: { pointerMoves: moves, pointerMovesPerS: perS }
    };
}

async function stopSweep(page) {
    const state = sweeps.get(page);
    if (!state) return;
    state.stopped = true;
    await state.done;
    sweeps.delete(page);
}

/** 20 notifications every 4 s (each lives 5 s, so the column stays full and keeps changing). */
async function notifyBurst(page) {
    const n = await page.evaluate(`(() => {
        const N = window.__perf.game.NotificationSystem;
        let k = 0;
        const burst = () => { for (let i = 0; i < 20; i++) N.info('Bench notification ' + (++k), { groupable: false }); };
        burst();
        window.__benchTimer = setInterval(burst, 4000);
        return N.getQueue().length;
    })()`);
    if (!n) throw new Error('the notification burst produced no notifications');
    return `NotificationSystem.info × 20 every 4 s from a page timer (queue ${n})`;
}

/** 30 loot sprites every 3 s, scattered over the mat (as the QA panel's Scatter Loot does). */
async function lootBurst(page) {
    const n = await page.evaluate(`(() => {
        const G = window.__perf.game;
        const items = Object.values(G.getAllItems()).filter(i => i && i.id && !i.equipSlot).slice(0, 4).map(i => i.id);
        if (!items.length) return 0;
        const mat = document.querySelector('[data-board-origin]');
        const w = Number(mat.dataset.naturalWidth);
        const h = mat.getBoundingClientRect().height / Number(mat.dataset.boardScale);
        const burst = () => {
            for (let i = 0; i < 30; i++) {
                const from = { centre: { x: w * (0.15 + 0.7 * Math.random()), y: h * (0.15 + 0.7 * Math.random()) } };
                G.SpriteLayer.addSprite('item', items[i % items.length], 1 + Math.floor(Math.random() * 5), from);
            }
        };
        burst();
        window.__benchTimer = setInterval(burst, 3000);
        return G.SpriteLayer.getSprites().length;
    })()`);
    if (!n) throw new Error('the loot burst produced no sprites');
    return `SpriteLayer.addSprite × 30 every 3 s from a page timer (${n} sprites after the first)`;
}

// A fixed piece of JavaScript, timed in the page: the same work at 1× and at the throttle says what
// slowdown Chrome actually delivered. The best of three, so a task that slipped in between does
// not count.
const FIXED_WORK = `(() => { let best = Infinity, x = 0; for (let r = 0; r < 3; r++) { const t0 = performance.now(); for (let i = 0; i < 2e6; i++) x += Math.sqrt(i); best = Math.min(best, performance.now() - t0); } return [best, x]; })()`;

/**
 * The slowdown Chrome is delivering right now: the fixed work at `cpu` over the same at 1×.
 * ⚠️ Not always what was asked (bench/README.md, "Chrome's CPU throttle").
 */
export async function deliveredSlowdown(page, cpu) {
    if (cpu === 1) return 1;
    await page.setCpuThrottling(1);
    const [full] = await page.evaluate(FIXED_WORK);
    await page.setCpuThrottling(cpu);
    const [slowed] = await page.evaluate(FIXED_WORK);
    return full > 0 ? Math.round((slowed / full) * 100) / 100 : null;
}

export const SCENES = {
    S1: { id: 'S1', name: 'S1 quiet', stress: 'quiet' },
    S2: { id: 'S2', name: 'S2 realistic', stress: 'realistic' },
    S3: { id: 'S3', name: 'S3 torture', stress: 'torture' },
    bank: { id: 'bank', name: 'S2 + Bank open', stress: 'realistic', ui: openBank },
    shop: { id: 'shop', name: 'S2 + Shop open', stress: 'realistic', ui: openShop },
    notify: { id: 'notify', name: 'S2 + notification burst', stress: 'realistic', ui: notifyBurst },
    loot: { id: 'loot', name: 'S2 + loot burst', stress: 'realistic', ui: lootBurst },
    inspect: { id: 'inspect', name: 'S2 + hero sheet open', stress: 'realistic', ui: openInspect },
    // Not in the default run (`--only=cap128,camp128,cap256`): S2's mix filled to the Token cap.
    cap128: { id: 'cap128', name: 'S2 mix at cap 128', stress: 'cap128' },
    camp128: { id: 'camp128', name: 'Starter Camp at 128', stress: 'camp128' },
    cap256: { id: 'cap256', name: 'S2 mix at cap 256', stress: 'cap256' },
    // Not in the default run either (`--only=hall`, `--only=atlas`, `--only=hallglide`).
    hall: { id: 'hall', name: 'S2 + Guild Hall (beacons)', stress: 'realistic', ui: openHall },
    atlas: { id: 'atlas', name: 'S2 + Atlas open/close every 1.5 s', stress: 'realistic', ui: atlasToggle },
    hallglide: { id: 'hallglide', name: 'S2 + Guild Hall open/close every 1.5 s', stress: 'realistic', ui: hallToggle },
    // No stress board: the page as a player first sees it (`--only=title`). Its line also says
    // what ground the page built since it loaded, behind the title.
    title: { id: 'title', name: 'Title at rest (no save open)', stress: null, stressId: 'live', ui: titleAtRest, groundSinceLoad: true },
    // `--only=hoversweep`. `windowStart`, `after` and `stop` are the bench's hooks around the
    // window (`bench/draw.mjs`): the sweep runs in Node, so it is counted and stopped from there.
    hoversweep: {
        id: 'hoversweep', name: 'cap128 + pointer sweeping the mat', stress: 'cap128', ui: hoverSweep,
        windowStart: sweepWindowStart, after: sweepAfter, stop: stopSweep
    }
};

const STRESS_IDS = { quiet: 'S1', realistic: 'S2', torture: 'S3', cap128: 'C128', camp128: 'K128', cap256: 'C256' };

// --- The Performance Envelope's scenes (brief 90) ------------------------------------------------
//
// Named with a number, any number, so a limit can be swept (`--only=cap96,cap128,cap160`):
//   cap<N> heroes<N> enemies<N> fights<N>   the boards of `bench/scenarios/envelope.mjs`
//   floor<N>    cap128 with N loot piles resting on the floor: auto-collect off and the game's own
//               pile cap (`gameplay.maxItemStacks`, 40 shipped) set to N, the floor filled to it
//               first; the board's own drops then keep it at N, the oldest pile flying to the Bank
//   floorstill<N>  the same with the piles' hover animation stopped: what the hover costs
//   notify<N>   cap128 with N notifications a minute on top of the board's own: every tenth a
//               banner (the oldest on screen dismissed when three show, as a player clicking), the
//               rest item flows into the Bank (`InventoryManager.addItem`), which the item stubs
//               show, over 24 items in turn (`notify<N>i<K>`: over K items, so K stub rows)
// Each also samples what is on the mat every 500 ms (Tokens, enemies, fights going on, loot piles,
// stub rows, banners) and counts the item flows and banners the window saw: the scene's `probe`,
// kept in the results JSON as `envelope` and printed.

const ENVELOPE_BOARD = /^(cap|heroes|enemies|fights)(\d+)$/;
const ENVELOPE_ID = { cap: 'C', heroes: 'H', enemies: 'E', fights: 'F' };
// ⚠️ Kept equal to `MAX_FIGHTS` in `bench/scenarios/envelope.mjs` by hand: that module loads game
// code, which plain Node cannot import.
const MAX_FIGHTS = 80;
const ENVELOPE_LABEL = {
    cap: (n) => `S2 mix at cap ${n}`,
    heroes: (n) => `cap128, ${n} heroes`,
    enemies: (n) => `cap128, room for ${n} goblins`,
    fights: (n) => `cap128, ${n} heroes fighting`
};

/** What is on the mat, every 500 ms, and the notifications the window sees. */
const SAMPLER = `(() => {
    const G = window.__perf.game;
    const S = window.__envSamples = [];
    window.__envFlows = []; window.__envBanners = window.__envBanners || [];
    G.EventBus.subscribe('inventory_updated', (p) => { if (p && p.itemId && (p.added > 0 || p.removed > 0)) window.__envFlows.push(performance.now()); });
    window.__envSampler = setInterval(() => {
        const tokens = G.BoardState.tokens();
        let enemies = 0;
        for (const t of tokens) if (G.BoardCombat.isEnemyToken(t)) enemies++;
        let fights = 0;
        for (const h of G.GameState.heroes || []) if (h && G.BoardCombat.fightOfHero(h.id)) fights++;
        S.push({ t: performance.now(), tokens: tokens.length, enemies, fights, heroes: (G.GameState.heroes || []).length,
            piles: G.SpriteLayer.getSprites().length, stubs: G.ItemStubs.getStubs().length, banners: G.Banners.getView().shown.length });
    }, 500);
    return true;
})()`;

/** The samples since the window started, summarised (mean, min, max) per count, and the flows a minute. */
export const ENVELOPE_PROBE = `(() => {
    const from = window.__envWindowStart || 0, now = performance.now();
    const S = (window.__envSamples || []).filter(s => s.t >= from);
    const out = { samples: S.length };
    for (const k of ['tokens', 'enemies', 'fights', 'heroes', 'piles', 'stubs', 'banners']) {
        const v = S.map(s => s[k]);
        out[k] = v.length ? { mean: Math.round(10 * v.reduce((a, b) => a + b, 0) / v.length) / 10, min: Math.min(...v), max: Math.max(...v) } : null;
    }
    const minutes = (now - from) / 60000;
    out.flowsPerMin = Math.round((window.__envFlows || []).filter(t => t >= from).length / minutes);
    out.bannersPerMin = Math.round((window.__envBanners || []).filter(t => t >= from).length / minutes);
    return out;
})()`;

/**
 * The mat's ground builds the page has timed (`groundBuilds.js`: a `performance.measure` per
 * build in the dev and perf builds), in the window and since the page loaded, per stage: the plan
 * and the screen pass. A build that does not mark them reads as none. Only this page's own: a
 * frame's page (the title's live mat) keeps its own timeline.
 */
export const GROUND_PROBE = `(() => {
    const from = window.__envWindowStart || 0;
    const sum = (list) => list.reduce((a, e) => a + e.duration, 0);
    const out = {};
    for (const stage of ['plan', 'screen']) {
        const all = performance.getEntriesByName('fg-perf:ground-' + stage, 'measure');
        const win = all.filter(e => e.startTime >= from);
        out[stage] = { load: all.length, loadMs: sum(all), window: win.length, windowMs: sum(win), windowMaxMs: Math.max(0, ...win.map(e => e.duration)) };
    }
    return out;
})()`;

/** An envelope scene's counts (mean, and the range when it moved), as a line's tail. */
export function envelopeNote({ envelope: e }) {
    if (!e) return '';
    const v = (k) => (e[k] ? `${e[k].mean}${e[k].min !== e[k].max ? ` (${e[k].min}–${e[k].max})` : ''}` : '?');
    return ` · Tokens ${v('tokens')}, enemies ${v('enemies')}, fights ${v('fights')}, heroes ${v('heroes')}, piles ${v('piles')}, stubs ${v('stubs')}, banners ${v('banners')}, flows ${e.flowsPerMin}/min, banners ${e.bannersPerMin}/min`;
}

async function startSampler(page) {
    await page.evaluate(SAMPLER);
}

/** floor<N>: the floor kept at N resting loot piles. */
async function floorPiles(page, n) {
    await startSampler(page);
    const made = await page.evaluate(`(() => {
        const G = window.__perf.game;
        G.SettingsManager.set('gameplay.autoCollectLoot', false);
        G.SettingsManager.set('gameplay.maxItemStacks', ${n});
        // Distinct items, on a grid over the mat, so no two piles merge (same item within 2¼ steps).
        const items = Object.values(G.getAllItems()).filter(i => i && i.id && !i.equipSlot).map(i => i.id);
        const mat = document.querySelector('[data-board-origin]');
        const w = Number(mat.dataset.naturalWidth);
        const h = mat.getBoundingClientRect().height / Number(mat.dataset.boardScale);
        const cols = Math.ceil(Math.sqrt(${n} * w / h));
        const rows = Math.ceil(${n} / cols);
        for (let i = 0; i < ${n}; i++) {
            const c = i % cols, r = Math.floor(i / cols);
            const at = { centre: { x: w * (0.06 + 0.88 * (c + 0.5) / cols), y: h * (0.08 + 0.84 * (r + 0.5) / rows) } };
            G.SpriteLayer.addSprite('item', items[i % items.length], 1 + (i % 4), at);
        }
        return G.SpriteLayer.getSprites().length;
    })()`);
    return `auto-collect off, maxItemStacks ${n}, ${made} piles scattered (then the board's own drops)`;
}

/**
 * floorstill<N>: the same floor with the piles' hover (`gi-sprite-hover`, a stepped transform on
 * each pile's picture, `TokenSprite.jsx`) stopped by a page style: what the hover itself costs.
 */
async function stillPiles(page) {
    await page.evaluate(`(() => {
        const st = document.createElement('style');
        st.textContent = '.gi-sprite-hover { animation: none !important; }';
        document.head.appendChild(st);
        return true;
    })()`);
    return 'the piles hover animation stopped (a page style)';
}

/** notify<N>: N notifications a minute, every tenth a banner. */
async function notifyRate(page, n, itemCount = 24) {
    await startSampler(page);
    await page.evaluate(`(() => {
        const G = window.__perf.game;
        const items = Object.values(G.getAllItems()).filter(i => i && i.id && !i.equipSlot).slice(0, ${itemCount}).map(i => i.id);
        let k = 0;
        const one = () => {
            k++;
            if (k % 10 === 0) {
                const view = G.Banners.getView();
                if (view.shown.length >= G.Banners.MAX_SHOWN) G.Banners.dismiss(view.shown[view.shown.length - 1].id);
                G.Banners.push({ kind: 'save', groupKey: 'env' + k, parts: { title: 'Bench banner ' + k, message: 'A banner from the envelope bench' } });
                window.__envBanners.push(performance.now());
            } else {
                G.InventoryManager.addItem(items[k % items.length], 1, 'bench');
            }
        };
        // At most every 50 ms; faster rates send several at once.
        const every = Math.max(50, 60000 / ${n});
        const per = Math.max(1, Math.round(${n} * every / 60000));
        window.__benchTimer = setInterval(() => { for (let i = 0; i < per; i++) one(); }, every);
        return true;
    })()`);
    return `${n} notifications a minute from a page timer (every tenth a banner, the rest item flows over ${itemCount} items)`;
}

/** The scene an id names: one of `SCENES`, or an envelope scene with a number. Null if none. */
export function sceneFor(id) {
    if (SCENES[id]) return SCENES[id];
    const key = String(id || '').trim().toLowerCase();
    const known = Object.keys(SCENES).find(k => k.toLowerCase() === key);
    if (known) return SCENES[known];
    let m = ENVELOPE_BOARD.exec(key);
    if (m) {
        const n = Number(m[2]);
        // ⚠️ A board the page cannot build is only seen as a 180 s wait for it, so refuse it here.
        if (m[1] === 'fights' && n > MAX_FIGHTS) throw new Error(`${key}: the fights boards hold up to ${MAX_FIGHTS} fights (MAX_FIGHTS in bench/scenarios/envelope.mjs)`);
        return {
            id: `${m[1]}${n}`, name: ENVELOPE_LABEL[m[1]](n), stress: `${m[1]}${n}`, stressId: `${ENVELOPE_ID[m[1]]}${n}`,
            ui: async (page) => { await startSampler(page); return null; }, probe: ENVELOPE_PROBE
        };
    }
    m = /^floor(still)?(\d+)$/.exec(key);
    if (m) {
        const n = Number(m[2]);
        if (m[1]) {
            return {
                id: `floorstill${n}`, name: `cap128, ${n} loot piles, not hovering`, stress: 'cap128', probe: ENVELOPE_PROBE,
                ui: async (page) => `${await floorPiles(page, n)}; ${await stillPiles(page)}`
            };
        }
        return { id: `floor${n}`, name: `cap128, ${n} loot piles on the floor`, stress: 'cap128', ui: (page) => floorPiles(page, n), probe: ENVELOPE_PROBE };
    }
    m = /^notify(\d+)(?:i(\d+))?$/.exec(key);
    if (m) {
        const n = Number(m[1]);
        const items = m[2] ? Math.max(1, Number(m[2])) : 24;
        const id = `notify${n}${m[2] ? `i${items}` : ''}`;
        return { id, name: `cap128, ${n} notifications a minute over ${items} items`, stress: 'cap128', ui: (page) => notifyRate(page, n, items), probe: ENVELOPE_PROBE };
    }
    return null;
}


/** The page a scene loads: its stress board, or with none (the title) the game as it opens, measuring. */
export function sceneUrl(base, scene, offSwitches = []) {
    const q = new URLSearchParams(scene.stress ? { stress: scene.stress } : { perf: '1' });
    if (offSwitches.length) q.set('off', offSwitches.join(','));
    return `${base}/?${q.toString()}`;
}

/**
 * Load a stress board in a fresh tab and wait until it is built and measuring. Returns the page.
 * `cpu` is set before the load, so the build itself runs at that speed too.
 */
export async function openBoard(chrome, url, { cpu = 1, stress = 'realistic', stressId = null, timeoutMs = 180000 } = {}) {
    const page = await chrome.newPage();
    try {
        await page.setCpuThrottling(cpu);
        await page.navigate(url);
        const id = stressId || STRESS_IDS[stress] || 'S2';
        await page.waitFor(`window.__perf?.running === true && window.__perf.report().scenario?.id === ${JSON.stringify(id)}`,
            { timeoutMs, intervalMs: 500, what: stress ? `the ${id} board` : 'the Perf HUD measuring the page as it opened' });
        return page;
    } catch (err) {
        await page.close();
        throw err;
    }
}
