import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { reachRadius, centreOf } from '../../../systems/board/nearby.js';
import { reachTargets, reachDotsAt } from '../../../systems/board/reachDisplay.js';
import { pixelRingCells } from './pixelRing.js';
import { isDrawingPaused } from './frameClock.js';
import { prefersReducedMotion } from './fx/pixelSteps.js';
import { ONE_SHOT_SPARE_MS } from './fx/oneShot.js';
import { FLASH_GOLD, FLASH_PALE } from './levelUpFlash.js';

/**
 * A shrine kindled: when an offering lights a shrine that was out (`SHRINE_LIT` with `kindled`), a
 * slow glowing ring grows out from it to its reach, each Token its blessing reaches lights up as
 * the ring passes it (`tokenFx.blessGlow`), and the ring fades. A top-up of a shrine already lit
 * plays nothing: a tended shrine takes an offering every few seconds.
 * The Tokens are the reach dots' (`reachDisplay.reachTargets` within `reachDotsAt`): the engine's
 * own tests of what the shrine's rules reach, read once as it lights.
 * One-shot and UI memory only, drawn by `ShrineRingLayer.jsx`. None while drawing is paused (a
 * minimised window), under reduced motion, or for a shrine lit in time away (a catch-up's quiet bus).
 * Sizes in art pixels, times in ms.
 */

/**
 * The ring: grows in a straight line from the shrine's centre to its reach over `growMs` at full
 * strength, then fades in held `[ms, alpha]` steps at its reach and is gone. `glow`: bands either
 * side of the line, `[art pixels out, share of the line's alpha]`, in the paler gold.
 */
export const SHRINE_RING = Object.freeze({
    growMs: 2400,
    fade: Object.freeze([[150, 1], [120, 0.75], [120, 0.5], [120, 0.25]]),
    glow: Object.freeze([[1, 0.5], [2, 0.2]]),
    colour: FLASH_GOLD,
    glowColour: FLASH_PALE
});

/** When a ring has played out, ms after it starts. */
export const SHRINE_RING_END_MS = SHRINE_RING.growMs + SHRINE_RING.fade.reduce((sum, [ms]) => sum + ms, 0);

/** A Token the ring passed longer ago than this (the window was hidden meanwhile) is not lit late. */
export const SHRINE_LIGHT_LATE_MS = 250;

/** The ring's reach in whole art pixels at `artScale` mat units an art pixel. */
export function ringReachArt(ring, artScale) {
    return Math.max(1, Math.round(ring.reach / (artScale > 0 ? artScale : 1)));
}

/** How far out from the shrine's centre cell a ring of `reachArt` ever draws: its glow and shadow. */
export function shrineRingExtent(reachArt) {
    return reachArt + Math.max(...SHRINE_RING.glow.map(([out]) => out)) + 1;
}

/**
 * What the ring shows `t` ms after it starts, for a reach of `reachArt` art pixels: `{ r, alpha }`,
 * or null before it starts and once it has played out.
 */
export function shrineRingFrame(t, reachArt) {
    if (!(t >= 0) || t >= SHRINE_RING_END_MS) return null;
    const { growMs, fade } = SHRINE_RING;
    if (t < growMs) return { r: Math.round(reachArt * (t / growMs)), alpha: 1 };
    let k = t - growMs;
    for (const [ms, alpha] of fade) {
        if (k < ms) return { r: reachArt, alpha };
        k -= ms;
    }
    return null;
}

/** When the growing ring passes a point `d` mat units from the shrine, of a ring reaching `reach`. */
export function passMs(d, reach) {
    if (!(reach > 0)) return 0;
    return SHRINE_RING.growMs * Math.min(1, Math.max(0, d / reach));
}

/**
 * The ids of `ring`'s Tokens the ring has passed by `t` and not yet lit, in the order it reaches
 * them; `progress.next` moves past them. One passed more than {@link SHRINE_LIGHT_LATE_MS} ago is
 * passed over unlit.
 * @param {{targets: Array<{id: string, d: number}>, reach: number}} ring
 * @param {{next: number}} progress
 * @returns {string[]}
 */
export function lightsDue(ring, progress, t) {
    const out = [];
    while (progress.next < ring.targets.length) {
        const target = ring.targets[progress.next];
        const at = passMs(target.d, ring.reach);
        if (at > t) break;
        progress.next += 1;
        if (t - at <= SHRINE_LIGHT_LATE_MS) out.push(target.id);
    }
    return out;
}

/** The last few radii's cells: a growing ring draws each radius on a few frames running, never again. */
const recentCells = new Map();
function cellsOf(r) {
    let cells = recentCells.get(r);
    if (!cells) {
        cells = pixelRingCells(r);
        recentCells.set(r, cells);
        if (recentCells.size > 8) recentCells.delete(recentCells.keys().next().value);
    }
    return cells;
}

/**
 * Draw `shrineRingFrame`'s frame on a 2D context, one canvas pixel per art pixel, the shrine's
 * centre cell at (`cx`, `cy`): the line over a black copy one art pixel down-right, its glow bands
 * either side.
 */
export function drawShrineRingFrame(g, frame, cx, cy) {
    if (!frame || frame.r < 1) return;
    const { r, alpha } = frame;
    g.globalAlpha = alpha;
    g.fillStyle = '#000';
    for (const [x, y] of cellsOf(r)) g.fillRect(cx + x + 1, cy + y + 1, 1, 1);
    g.fillStyle = SHRINE_RING.glowColour;
    for (const [out, share] of SHRINE_RING.glow) {
        g.globalAlpha = alpha * share;
        for (const rr of [r - out, r + out]) {
            if (rr < 1) continue;
            for (const [x, y] of cellsOf(rr)) g.fillRect(cx + x, cy + y, 1, 1);
        }
    }
    g.globalAlpha = alpha;
    g.fillStyle = SHRINE_RING.colour;
    for (const [x, y] of cellsOf(r)) g.fillRect(cx + x, cy + y, 1, 1);
    g.globalAlpha = 1;
}

let rings = Object.freeze([]);
let seq = 0;
const timers = new Map();
const listeners = new Set();
const emit = () => { for (const l of listeners) l(); };

/** Called whenever a ring starts or is let go. */
export function subscribeShrineRings(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/**
 * Every ring started and not yet let go: `{ id, instanceId, x, y, reach, at, targets }`, the
 * shrine's centre and reach in mat units, `at` on `performance.now()`, `targets` the Tokens it
 * lights as `{ id, d }` (their distance from the shrine), nearest first.
 */
export function currentShrineRings() {
    return rings;
}

/**
 * Start the ring of the shrine `instanceId`, lit just now. None while drawing is paused, under
 * reduced motion, or for a shrine not on the mat. A shrine kindled again while its ring still
 * plays starts it over.
 * @returns the ring started, or null
 */
export function startShrineRing(instanceId, now = performance.now()) {
    if (!instanceId || isDrawingPaused() || prefersReducedMotion()) return null;
    const shrine = BoardState.getTokenById(instanceId);
    const at = centreOf(shrine);
    if (!at) return null;
    const reach = reachRadius();
    const targets = reachDotsAt(at, reachTargets(shrine.typeId, shrine), reach)
        .map(t => Object.freeze({ id: t.id, d: Math.hypot(t.x - at.x, t.y - at.y) }))
        .sort((a, b) => a.d - b.d);
    seq += 1;
    const ring = Object.freeze({ id: seq, instanceId, x: at.x, y: at.y, reach, at: now, targets: Object.freeze(targets) });
    const replaced = rings.filter(r => r.instanceId === instanceId).map(r => r.id);
    for (const id of replaced) forgetTimer(id);
    rings = Object.freeze([...rings.filter(r => r.instanceId !== instanceId), ring]);
    // ⚠️ A hidden window draws no frames, so the layer would never see the ring end: let it go here.
    timers.set(ring.id, setTimeout(() => {
        timers.delete(ring.id);
        dropShrineRings([ring.id]);
    }, SHRINE_RING_END_MS + ONE_SHOT_SPARE_MS));
    emit();
    return ring;
}

function forgetTimer(id) {
    const timer = timers.get(id);
    if (timer !== undefined) clearTimeout(timer);
    timers.delete(id);
}

/** Let go of the rings in `ids` (played out). */
export function dropShrineRings(ids) {
    for (const id of ids) forgetTimer(id);
    const next = rings.filter(r => !ids.includes(r.id));
    if (next.length === rings.length) return;
    rings = Object.freeze(next);
    emit();
}

/** Forget every ring. */
export function clearShrineRings() {
    for (const id of [...timers.keys()]) forgetTimer(id);
    recentCells.clear();
    if (!rings.length) return;
    rings = Object.freeze([]);
    emit();
}

/**
 * Start a ring on each shrine kindled from now on, until the returned function is called (which
 * forgets every ring too). The mat's layer watches while it is drawn.
 * @returns {() => void}
 */
export function watchShrineRings() {
    const off = EventBus.subscribe(BOARD_EVENTS.SHRINE_LIT, (p) => {
        if (p?.lit && p.kindled && p.instanceId) startShrineRing(p.instanceId);
    }, UI_LISTENER);
    return () => {
        off();
        clearShrineRings();
    };
}
