
/**
 * The mat's shared clocks: one loop for many subscribers, instead of one loop each.
 * - {@link onFrame}: every animation frame.
 * - {@link onStep}: {@link STEP_MS} apart, every subscriber in the same frame. The work bars
 * (`workBar.js`) step here.
 * - {@link onDue}: each subscriber at times of its own, every one due by a frame called in that
 * frame. The hero and enemy sprites step here.
 * - {@link onFrameAt}: each subscriber in the first frame whose own time reaches its due time, to
 * the frame. The names' rainbow sweep steps here (`nameSweep.js`).
 * - {@link onPoll}: every `everyMs`, on one timer for all pollers and no animation frame: the
 * readouts that re-read the game.
 * Each runs only while something is subscribed: the last unsubscribe cancels what is pending,
 * and the next subscribe starts it again. While drawing is paused ({@link setDrawingPaused}: a
 * hidden or minimised window) none of them asks for a frame, and the poll clock sets no timer.
 */

let paused = false;

/**
 * The longest wait {@link onStep} and {@link onFrameAt} leave to one timer, ms. ⚠️ On Windows the
 * browser times a wait of 32 ms or more only to the system's tick, so it fires up to 16 ms late
 * (measured: half of them over 5 ms late), a frame or two past the one it was for; a shorter wait
 * it times to the millisecond. A longer wait is a first timer to this far out, then a second.
 * {@link onDue} keeps one timer (see `scheduleDue`).
 */
export const PRECISE_WAIT_MS = 30;

/**
 * What to set a timer for, to wake `wait` ms from now (`wait` > 0): all of it when the browser times
 * that to the millisecond, else to {@link PRECISE_WAIT_MS} short of it. Rounded up, as a timeout is
 * whole milliseconds. ⚠️ Whoever wakes reads the time again and sets another timer if it is not
 * there yet, so a timer that fires early (or is the first of two) asks for no frame.
 */
const timerDelay = (wait) => Math.ceil(wait <= PRECISE_WAIT_MS ? wait : wait - PRECISE_WAIT_MS);

const subs = new Set();
let raf = null;

function run(now) {
    raf = null;
    // A copy: a subscriber may unsubscribe itself, or another, mid-frame.
    for (const fn of [...subs]) {
        if (subs.has(fn)) fn(now);
    }
    if (subs.size && raf === null && !paused) raf = requestAnimationFrame(run);
}

/**
 * Call `fn(now)` on every animation frame until the returned function is
 * called. Subscribing the same function twice is one subscription. `now` is the frame's
 * timestamp, exactly what its own `requestAnimationFrame` would pass it.
 * @param {(now: number) => void} fn
 * @returns {() => void} unsubscribe
 */
export function onFrame(fn) {
    subs.add(fn);
    if (raf === null && !paused) raf = requestAnimationFrame(run);
    return () => {
        subs.delete(fn);
        if (!subs.size && raf !== null) {
            cancelAnimationFrame(raf);
            raf = null;
        }
    };
}

/** How far apart the stepped clock's steps are: 10 a second. */
export const STEP_MS = 100;

const stepSubs = new Set();
let stepTimer = null;
let stepRaf = null;
/** The step the pending timer or frame is for (`performance.now()` ms, on the grid). */
let stepAt = Infinity;

/** The first step on the grid after `now`. */
const nextStep = (now) => (Math.floor(now / STEP_MS) + 1) * STEP_MS;

/**
 * Wait for step `at`, then draw it in the frame after. Steps fall on one grid of {@link STEP_MS}
 * (`performance.now()`), so a step drawn late does not push the next one back.
 * ⚠️ A timer, not a frame loop: between steps nothing is scheduled, so a page that is otherwise
 * still draws no frame for the work bars.
 */
function scheduleStep(at = nextStep(performance.now())) {
    if (paused || stepTimer !== null || stepRaf !== null || !stepSubs.size) return;
    stepAt = at;
    const wait = at - performance.now();
    if (wait <= 0) stepRaf = requestAnimationFrame(runStep);
    else stepTimer = setTimeout(wakeStep, timerDelay(wait));
}

function wakeStep() {
    stepTimer = null;
    // The same step, not the next on the grid: a first timer that wakes past it draws it at once.
    scheduleStep(stepAt);
}

function runStep() {
    stepRaf = null;
    // One `now` for the whole step, so two drawings of the same cycle agree exactly.
    const now = performance.now();
    try {
        for (const fn of [...stepSubs]) {
            if (stepSubs.has(fn)) fn(now);
        }
    } finally {
        // One subscriber that throws must not stop the steps.
        scheduleStep();
    }
}

/**
 * Call `fn(now)` once a step ({@link STEP_MS}) until the returned function is called. Every
 * subscriber is called in the same animation frame, so what they draw changes together, at
 * most 1000 / STEP_MS times a second. `now` is `performance.now()` at the step, the same for
 * every subscriber. Subscribing the same function twice is one subscription.
 * @param {(now: number) => void} fn
 * @returns {() => void} unsubscribe
 */
export function onStep(fn) {
    stepSubs.add(fn);
    scheduleStep();
    return () => {
        stepSubs.delete(fn);
        if (stepSubs.size) return;
        if (stepTimer !== null) clearTimeout(stepTimer);
        if (stepRaf !== null) cancelAnimationFrame(stepRaf);
        stepTimer = null;
        stepRaf = null;
    };
}

/** Subscriber → when it is next due (`performance.now()` ms; `Infinity`: waiting for nothing). */
const dueSubs = new Map();
let dueTimer = null;
let dueTimerAt = Infinity;
let dueRaf = null;

/**
 * One timer, for the soonest due time; when it fires, one animation frame for everyone due by
 * then. ⚠️ While that frame is pending nothing else is scheduled: a hidden tab, which runs no
 * frames, holds one callback, not a queue of them.
 * ⚠️ One timer even for a wait over {@link PRECISE_WAIT_MS}, unlike the other clocks: a timer the
 * system's tick holds back gathers every sprite due by then into its frame. Timed to the
 * millisecond, sprites a few ms apart drew in frames of their own: measured on S2, 29.5 frames a
 * second on a still mat where there were 21.2, and 31.6 on the World Map where there were 23.8,
 * for steps at most 10 ms late instead of up to 24.
 */
function scheduleDue() {
    if (paused || dueRaf !== null) return;
    let at = Infinity;
    for (const t of dueSubs.values()) if (t < at) at = t;
    if (dueTimer !== null) {
        if (dueTimerAt === at) return;
        clearTimeout(dueTimer);
        dueTimer = null;
    }
    dueTimerAt = at;
    if (at === Infinity) return;
    // Rounded up: a timeout is whole milliseconds, and one that fired early would find nobody due.
    dueTimer = setTimeout(wakeDue, Math.max(0, Math.ceil(at - performance.now())));
}

function wakeDue() {
    dueTimer = null;
    dueTimerAt = Infinity;
    dueRaf = requestAnimationFrame(runDue);
}

function runDue() {
    dueRaf = null;
    const now = performance.now();
    try {
        for (const fn of [...dueSubs.keys()]) {
            const at = dueSubs.get(fn);
            if (at === undefined || at > now) continue;
            // Parked first, so a subscriber that throws waits for nothing instead of every frame.
            dueSubs.set(fn, Infinity);
            const next = fn(now);
            if (dueSubs.get(fn) === Infinity && typeof next === 'number' && !Number.isNaN(next)) dueSubs.set(fn, next);
        }
    } finally {
        scheduleDue();
    }
}

/**
 * Call `fn(now)` once `dueAt` has passed, in the first animation frame after it, together with
 * every other subscriber due by that frame; `fn` returns when it is next due (`Infinity` for
 * never), and is called again then. Nobody is called before their time, so a subscriber due
 * rarely costs nothing between. `now` is `performance.now()` in that frame, the same for every
 * subscriber. Subscribing the same function twice is one subscription (the later `dueAt` wins).
 * @param {(now: number) => number} fn
 * @param {number} dueAt `performance.now()` ms
 * @returns {() => void} unsubscribe
 */
export function onDue(fn, dueAt) {
    dueSubs.set(fn, dueAt);
    scheduleDue();
    return () => {
        if (!dueSubs.delete(fn)) return;
        if (dueSubs.size) {
            scheduleDue();
            return;
        }
        if (dueTimer !== null) clearTimeout(dueTimer);
        if (dueRaf !== null) cancelAnimationFrame(dueRaf);
        dueTimer = null;
        dueTimerAt = Infinity;
        dueRaf = null;
    };
}


/**
 * How long before a {@link onFrameAt} subscriber is due its clock starts asking for frames, ms: a
 * timer that fires a little late still asks before the frame it must land in has begun.
 */
export const FRAME_AT_LEAD_MS = 6;

/** Subscriber → the frame time it waits for (`Infinity`: waiting for nothing). */
const atSubs = new Map();
let atTimer = null;
let atTimerAt = Infinity;
let atRaf = null;

/**
 * A timer for {@link FRAME_AT_LEAD_MS} before the soonest subscriber is due, then frame after frame
 * until it is. ⚠️ Frame by frame, not one frame after the timer: the frame a subscriber must land in
 * is the first whose own time reaches its due time, and only a request made before that frame
 * begins is sure to be in it.
 */
function scheduleAt() {
    if (paused || atRaf !== null) return;
    let at = Infinity;
    for (const t of atSubs.values()) if (t < at) at = t;
    const wake = at - FRAME_AT_LEAD_MS;
    if (atTimer !== null) {
        if (atTimerAt === wake) return;
        clearTimeout(atTimer);
        atTimer = null;
        atTimerAt = Infinity;
    }
    if (at === Infinity) return;
    const wait = wake - performance.now();
    if (wait <= 0) {
        atRaf = requestAnimationFrame(runAt);
        return;
    }
    atTimerAt = wake;
    atTimer = setTimeout(wakeAt, timerDelay(wait));
}

function wakeAt() {
    atTimer = null;
    atTimerAt = Infinity;
    scheduleAt();
}

function runAt(frameTime) {
    atRaf = null;
    try {
        for (const fn of [...atSubs.keys()]) {
            const at = atSubs.get(fn);
            if (at === undefined || at > frameTime) continue;
            // Parked first, so a subscriber that throws waits for nothing instead of every frame.
            atSubs.set(fn, Infinity);
            const next = fn(frameTime);
            if (atSubs.get(fn) === Infinity && typeof next === 'number' && !Number.isNaN(next)) atSubs.set(fn, next);
        }
    } finally {
        scheduleAt();
    }
}

/**
 * Call `fn(frameTime)` in the first animation frame whose own time (`frameTime`, the time
 * `requestAnimationFrame` hands its callbacks, which is also `document.timeline`'s time in that
 * frame) is at or after `at`; `fn` returns the next such time (`Infinity` for none), and is called
 * again then. For what must change in exactly the frame a CSS animation would change it in:
 * {@link onDue} wakes on `performance.now()`, which can be a frame either side. The clock asks
 * for frames from {@link FRAME_AT_LEAD_MS} before the soonest subscriber is due, so a subscriber
 * costs a frame or two a call. Paused ({@link setDrawingPaused}) it asks for nothing; resumed,
 * every subscriber whose time has passed is called in the first frame. Subscribing the same
 * function twice is one subscription (the later `at` wins).
 * @param {(frameTime: number) => number} fn
 * @param {number} at the frame time (ms, `performance.now()`'s clock) to call `fn` at or after
 * @returns {() => void} unsubscribe
 */
export function onFrameAt(fn, at) {
    atSubs.set(fn, at);
    scheduleAt();
    return () => {
        if (!atSubs.delete(fn)) return;
        if (atSubs.size) {
            scheduleAt();
            return;
        }
        if (atTimer !== null) clearTimeout(atTimer);
        if (atRaf !== null) cancelAnimationFrame(atRaf);
        atTimer = null;
        atTimerAt = Infinity;
        atRaf = null;
    };
}


/** Subscriber → `{ every, next }`: its period, and when it is next due (`Date.now()` ms). */
const pollSubs = new Map();
let pollTimer = null;
let pollTimerAt = Infinity;

/** The first multiple of `every` after `now`: pollers of one period fall due together. */
const nextOnGrid = (now, every) => (Math.floor(now / every) + 1) * every;

function callPoll(fn, now) {
    try {
        fn(now);
    } catch (err) {
        // One poller that throws must not stop the others.
        console.error('[frameClock] poll subscriber threw', err);
    }
}

/** One timer, for the soonest poller due. */
function schedulePoll() {
    if (paused) return;
    let at = Infinity;
    for (const s of pollSubs.values()) if (s.next < at) at = s.next;
    if (pollTimer !== null) {
        if (pollTimerAt === at) return;
        clearTimeout(pollTimer);
        pollTimer = null;
    }
    pollTimerAt = at;
    if (at === Infinity) return;
    pollTimer = setTimeout(runPoll, Math.max(0, Math.ceil(at - Date.now())));
}

function runPoll() {
    // One `now` for the whole poll, so two readouts of the same clock agree. Never before the time
    // the timer was set for: a clock that reads a hair early must not find nobody due and re-arm.
    const now = Math.max(Date.now(), pollTimerAt);
    pollTimer = null;
    pollTimerAt = Infinity;
    for (const [fn, s] of [...pollSubs]) {
        if (pollSubs.get(fn) !== s || s.next > now) continue;
        s.next = nextOnGrid(now, s.every);
        callPoll(fn, now);
    }
    schedulePoll();
}

/**
 * Call `fn(now)` every `everyMs` until the returned function is called, on the clock every other
 * poller shares: one timer for all of them, set for whoever is due soonest, and no animation
 * frame (a poll re-reads the game; React draws what changed). Due times fall on a grid of
 * `everyMs` (`Date.now()`), so pollers of the same period are called together; the first
 * call is within `everyMs` of subscribing, not on it, so read once yourself when you mount.
 * `now` is `Date.now()` at the poll, the same for every subscriber called in it: the wall clock,
 * which the readouts that poll count their timers in, and which tests fake with the timers.
 * While drawing is paused nobody is called; on resume every subscriber is called once at once,
 * so what was on screen is current the moment the window is back. Subscribing the same function
 * twice is one subscription (the later `everyMs` wins).
 * @param {(now: number) => void} fn
 * @param {number} everyMs
 * @returns {() => void} unsubscribe
 */
export function onPoll(fn, everyMs) {
    const every = Math.max(1, Number(everyMs) || 0);
    pollSubs.set(fn, { every, next: nextOnGrid(Date.now(), every) });
    schedulePoll();
    return () => {
        if (!pollSubs.delete(fn)) return;
        schedulePoll();
    };
}

/** Every poller, once, now; then each on its grid again. */
function resumePolls() {
    const now = Date.now();
    for (const [fn, s] of [...pollSubs]) {
        if (pollSubs.get(fn) !== s) continue;
        s.next = nextOnGrid(now, s.every);
        callPoll(fn, now);
    }
    schedulePoll();
}


/**
 * Stop every clock asking for frames (`true`), or start them again (`false`). Paused, whatever
 * is pending is cancelled and nothing is scheduled; subscribing and unsubscribing still work.
 * Resumed, each clock asks for one frame: {@link onFrame}'s subscribers run in it, a step is drawn
 * in it (then on the grid of {@link STEP_MS} as usual), and every {@link onDue} and {@link onFrameAt} subscriber due
 * by then is called once in it, so the window coming back draws one frame, not the ones it missed; every
 * {@link onPoll} subscriber is called once at once, so the readouts are current.
 * ⚠️ Only drawing: the game's tick (`GameLoop`) is a timer of its own and keeps running.
 * @param {boolean} on
 */
export function setDrawingPaused(on) {
    on = !!on;
    if (on === paused) return;
    paused = on;
    if (paused) {
        if (raf !== null) cancelAnimationFrame(raf);
        if (stepTimer !== null) clearTimeout(stepTimer);
        if (stepRaf !== null) cancelAnimationFrame(stepRaf);
        if (dueTimer !== null) clearTimeout(dueTimer);
        if (dueRaf !== null) cancelAnimationFrame(dueRaf);
        if (atTimer !== null) clearTimeout(atTimer);
        if (atRaf !== null) cancelAnimationFrame(atRaf);
        if (pollTimer !== null) clearTimeout(pollTimer);
        raf = stepTimer = stepRaf = dueTimer = dueRaf = atTimer = atRaf = pollTimer = null;
        dueTimerAt = atTimerAt = pollTimerAt = Infinity;
        return;
    }
    if (subs.size && raf === null) raf = requestAnimationFrame(run);
    // ⚠️ Now, not the next step on the grid: the work bars filled on while nothing was drawn, and
    // the restored window's first frame must show where they are.
    scheduleStep(performance.now());
    scheduleDue();
    scheduleAt();
    resumePolls();
}

/** Whether drawing is paused ({@link setDrawingPaused}). */
export function isDrawingPaused() {
    return paused;
}
