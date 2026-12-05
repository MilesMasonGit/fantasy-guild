import * as BoardState from '../../../../systems/board/BoardState.js';
import * as HeroMotion from '../../../../systems/board/HeroMotion.js';
import { isDrawn } from '../../../dev/perf/drawSwitches.js';
import { heldPoses } from './pixelSteps.js';
import { playAt, placeAt, playPlaced, fxArtUnit, fxSnap, fxFit } from './matFx.js';
import { placeSplashBatch } from '../../combat/splashPlace.js';
import { isDrawingPaused, onFrame } from '../frameClock.js';
import { startFightWatch, subscribeMoments, MOMENT } from '../../combat/fightWatch.js';
import { glyphSrc } from '../../combat/combatGlyphs.js';
import {
    LANDED_MS, LANDED_TONE, SPLASH_POSES, SPLASH_DROP_PX,
    landedDelayMs, landedIcon, landedToneName, splashDropPoses
} from '../../combat/hitLook.js';
import { t } from '../../../../i18n/index.js';

/**
 * A fight's numbers on the mat (owner's pick, 2026-11-05, "fewer floats"): every hit both ways, a
 * gold "Crit!" over a big number, "Miss", green heals, the red poison and burn ticks with their
 * drop or flame, and Thorns with its thorn on the striker it pricked. Each splashes over the middle of the fighter it lands on and stays still, with the
 * fight window's colours, icons and timing (`hitLook.js`): white on the enemy, red on the hero. A
 * hit's damage types, "Weak!" and "Resisted" are the fight window's and the log's; an enemy's move
 * by name is said in a bubble over its bar (`CalloutLayer`). Built from the fight watch's moments
 * (`fightWatch.js`), drawn in the mat's effect layer (`MatFxLayer`), sized in its `--fx-scale` (one
 * screen pixel at the mat's 2×).
 */

/**
 * Where a splash stands from its fighter's middle, in art pixels: the first in the middle, one
 * that comes while another still shows below it, a third above.
 */
const LANE_ART_PX = Object.freeze([0, 12, -12]);
/** A lane is taken for as long as its splash shows. */
const LANE_MS = LANDED_MS;

/** The moments that float: an enemy's move alone (`MOVE`) is a bubble, not a float. */
const FLOATS = new Set([MOMENT.HIT, MOMENT.CRIT, MOMENT.MISS, MOMENT.HEAL, MOMENT.TICK, MOMENT.THORNS]);

/** `instanceId|side` → `{ at, lane }`: the last float's start on that fighter. */
const lanes = new Map();

/** The element of one float: what it says and its colours, nothing placed yet. Null for a moment that does not float. */
export function buildFloat(m) {
    if (!FLOATS.has(m?.kind)) return null;
    const el = document.createElement('div');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('data-fight-float', m.kind);
    el.setAttribute('data-fight-float-on', m.on);
    const span = (cls, text) => {
        const s = document.createElement('span');
        s.className = cls;
        s.textContent = text;
        return s;
    };
    const look = LANDED_TONE[landedToneName(m)];
    const tone = look.cls;
    switch (m.kind) {
        case MOMENT.CRIT:
            el.className = `gi-fight-float gi-fight-float-crit ${tone}`;
            el.append(span('gi-ff-crit-word', t('fight.float.crit')), span('gi-ff-crit-number', String(m.amount)));
            break;
        case MOMENT.MISS:
            el.className = `gi-fight-float gi-fight-float-miss ${tone}`;
            el.appendChild(span('gi-ff-word', t('fight.float.miss')));
            break;
        case MOMENT.HEAL:
            el.className = `gi-fight-float ${tone}`;
            el.appendChild(span('gi-ff-number', `+${m.amount}`));
            break;
        case MOMENT.TICK:
        case MOMENT.THORNS: {
            el.className = `gi-fight-float ${tone}`;
            const icon = document.createElement('img');
            const name = landedIcon(m);
            icon.src = glyphSrc(name, look.glyph, true);
            icon.alt = '';
            icon.draggable = false;
            icon.className = 'gi-ff-icon';
            icon.setAttribute('data-glyph', name);
            el.appendChild(icon);
            el.appendChild(span('gi-ff-number', String(m.amount)));
            break;
        }
        default:
            el.className = `gi-fight-float ${tone}`;
            el.appendChild(span('gi-ff-number', String(m.amount)));
    }
    el.style.visibility = 'hidden';
    return el;
}

/**
 * Where a splash about `m` lands, in mat units: the middle of the fighter it lands on (`m.on`,
 * `'enemy'` or `'hero'`), whoever dealt it. Null when either fighter is not on the mat.
 */
export function floatPoint(m) {
    const enemy = BoardState.getTokenById(m.instanceId);
    const body = HeroMotion.bodyView(m.heroId);
    if (!enemy || !body || ![enemy.x, enemy.y, body.x, body.y].every(Number.isFinite)) return null;
    return m.on === 'enemy' ? { x: enemy.x, y: enemy.y } : { x: body.x, y: body.y };
}

/** A splash's drop: a square of its colour with the numbers' hard black edge. */
function buildDrop(css, unit) {
    const el = document.createElement('span');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('data-fight-splash-drop', '');
    const px = SPLASH_DROP_PX * unit;
    Object.assign(el.style, {
        width: `${px}px`,
        height: `${px}px`,
        marginLeft: `${-px / 2}px`,
        marginTop: `${-px / 2}px`,
        background: css,
        boxShadow: '0 0 0 calc(var(--fx-px, 1px) * 2) #000',
        visibility: 'hidden',
        pointerEvents: 'none'
    });
    return el;
}

/** How many drops fly off a splash: one a corner, whatever its size. */
const DROP_COUNT = splashDropPoses(1, 1).length;

/** Splashes played since the last frame, measured and placed in the next ({@link placeWaiting}). */
let waiting = [];
let stopWaiting = null;

/**
 * Size and centre every splash played since the last frame, all measured before any is written
 * (`placeSplashBatch`), then start each one's drops. In the frame that first draws them, so no
 * splash is ever drawn unplaced, and its drops start with it: an animation made in a task and one
 * made in the next frame's callbacks both start at that frame's time.
 * ⚠️ Not in the tick that plays them: a moment comes from inside the engine's tick, and a size read
 * there laid the whole page out on top of the frame's own layout (1 to 3 ms a hit at 1× on the busy
 * boards, 10 to 30 ms at 4×).
 */
function placeWaiting() {
    stopWaiting?.();
    stopWaiting = null;
    const batch = [];
    for (const p of waiting) {
        if (p.el.isConnected) batch.push(p);
        else forgetDrops(p);
    }
    waiting = [];
    if (!batch.length) return;
    const sizes = placeSplashBatch(batch);
    batch.forEach((p, i) => {
        const { w, h, dx, dy } = sizes[i];
        p.el.style.translate = `${dx}px ${dy}px`;
        splashDropPoses(w / 2 / p.unit, h / 2 / p.unit).forEach((poses, n) => {
            const el = p.drops[n];
            if (!el?.isConnected) return;
            const drop = heldPoses(poses, { unit: p.unit, rest: { visibility: 'hidden' } });
            playPlaced(el, drop.keyframes, drop.duration, p.delay);
        });
    });
}

/** A waiting splash's drops that will never play, taken off the layer. */
function forgetDrops(p) {
    for (const el of p.drops) el.remove();
}

/**
 * Play one moment's splash on the fighter it lands on: dropped onto their middle, a one-pixel
 * bounce, four drops off its corners (none for a miss: nothing landed), then still until
 * `LANDED_MS` is up. Its middle and every
 * step on whole screen pixels (`fxSnap`, the art unit). Its size, its centring and its drops come
 * in the next frame ({@link placeWaiting}).
 * @returns {Animation|null}
 */
export function playFloat(m, now = performance.now()) {
    if (!m || !FLOATS.has(m.kind) || (m.amount == null && m.kind !== MOMENT.MISS)) return null;
    const unit = fxArtUnit();
    const at = floatPoint(m);
    if (!at) return null;
    const delay = landedDelayMs(m);
    const key = `${m.instanceId}|${m.on}`;
    const start = now + delay;
    const prev = lanes.get(key);
    const lane = prev && start - prev.at < LANE_MS ? (prev.lane + 1) % LANE_ART_PX.length : 0;
    lanes.set(key, { at: start, lane });
    const el = buildFloat(m);
    const x = fxSnap(at.x);
    const y = fxSnap(at.y + LANE_ART_PX[lane] * unit);
    const { keyframes, duration } = heldPoses(
        SPLASH_POSES.map(p => ({ ...p, visibility: 'visible' })),
        { unit, rest: { visibility: 'hidden' } }
    );
    const anim = playAt(el, x, y, keyframes, duration, delay);
    if (!anim) return null;
    // The drops go on the layer now, hidden, so they stand just after their splash as before; they
    // play once the splash is measured.
    const drops = [];
    if (m.kind !== MOMENT.MISS) {
        const css = LANDED_TONE[landedToneName(m)].css;
        for (let n = 0; n < DROP_COUNT; n++) {
            const drop = buildDrop(css, unit);
            if (placeAt(drop, x, y)) drops.push(drop);
        }
    }
    waiting.push({ el, fit: fxFit(), column: m.kind === MOMENT.CRIT, unit, delay, drops });
    if (!stopWaiting) stopWaiting = onFrame(placeWaiting);
    return anim;
}

/**
 * Draw every fight's floats from now on.
 * @returns {() => void} stop
 */
export function watchFightFloats() {
    const stopWatch = startFightWatch();
    const off = subscribeMoments((m) => {
        // ⚠️ None while drawing is paused: each would stay on the page until the window came back.
        if (isDrawn('matFx') && !isDrawingPaused()) playFloat(m);
    });
    return () => {
        off();
        stopWatch();
        lanes.clear();
        stopWaiting?.();
        stopWaiting = null;
        waiting.forEach(forgetDrops);
        waiting = [];
    };
}
