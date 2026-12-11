// Catching up: playing the time the game was not running, fast, through the real engine.

import { GameState } from '../../state/GameState.js';
import { GameLoop } from './GameLoop.js';
import { EventBus } from './EventBus.js';
import * as GameClock from './GameClock.js';
import * as NotificationSystem from './NotificationSystem.js';
import { AudioSystem } from './AudioSystem.js';
import { SaveManager } from './SaveManager.js';
import { ENGINE_EVENTS, HEARD_WHILE_QUIET } from './engineEvents.js';
import { BOARD_EVENTS } from '../board/boardEvents.js';
import { startNewsCollector, hasNews } from '../notifications/catchUpNews.js';
import { fingerprint } from './unansweredSummary.js';
import { CATCH_UP } from '../../config/loopConstants.js';
import { getCoins } from '../inventory/Coins.js';
import { COIN_ITEM_ID } from '../../config/registries/coinCosts.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../../config/registries/enemyProfile.js';
import { logger } from '../../utils/Logger.js';

/**
 * A catch-up runs the same tick handlers live play runs, in `CATCH_UP.STEP_MS` steps, with:
 * - the game clock (`GameClock`) starting where the save was written and moving with the steps;
 * - the bus quiet (every `UI_LISTENER` skipped), no toasts, no sounds;
 * - saving suspended (the autosave timer and the save on closing the window), so the slot keeps the
 *   pre-catch-up save byte for byte until the one save at the end: a crash or a closed window
 *   loses nothing, and the next load starts the same catch-up again. On a load that is the save it
 *   read; for a gap in live play (a sleeping PC) the game as it stood is written first;
 * - slices of about `CATCH_UP.SLICE_MS` of work with a yield between them, so the page can draw a
 *   progress bar.
 * Everything is restored in a `finally`.
 *
 * It plays `min(time away, CATCH_UP.CAP_MS)`, re-reading the clock between slices so the time the
 * catch-up itself takes is played too; what lies past the cap is dropped and reported.
 *
 * The summary (`result.summary`), counted from the engine's own events while it runs:
 * - `items`: `{ gained, spent, net, floor }`, each `{ itemId: quantity }`. `gained` / `spent` are
 *   what the Bank took in and paid out; `net` is the Bank before against after (two Bank paths
 *   announce no amounts, so it is the one to trust for "how much more do I have"); `floor` is the
 *   loot lying on the mat before against after. ⚠️ With auto-collect off (the default) loot waits
 *   on the mat for the player, so a long catch-up's production is mostly in `floor`, not `gained`.
 *   Coins are not a Bank item, so they join each of the three under `COIN_ITEM_ID` (the guild's
 *   count, before against after), added once the news has its own copies.
 * - `levelUps`: `[{ heroId, heroName, skillId, skillName, from, to }]`, one per hero and skill.
 * - `depleted`: `{ total, byType: { typeId: count } }`: Tokens that ran out of charges. Never an
 *   enemy: a kill uses its enemy up, and it is listed once, under `fightsWon`.
 * - `wounded`: `[{ heroId, heroName, times }]`: heroes defeated and carried home.
 * - `broken`: `[{ heroId, heroName, itemId, times }]`: tools and weapons that broke in a hero's
 *   hands (`Breakage.js`), in the order they broke; each such hero stopped there.
 * - `fightsWon`: `{ total, byEnemy: { enemyId: count }, byHero: [{ heroId, heroName, byEnemy }] }`,
 *   `byHero` in the order each hero first won (every fight is one hero's).
 * - `combat`: `{ food, elixirs, poisons, ammo, drops }`, each `{ itemId: count }`: meals eaten in
 *   fights, elixirs drunk and poisons taken as fights started, the arrows, Motes and Kunai spent
 *   (Preservation's kept ones not counted), and what kills dropped (fights lost are `wounded`).
 * - `events`: `[{ instanceId, eventId, typeId, name, kind, landed, ended }]`, one per event Token
 *   that landed or left while away, in the order first heard: `landed` true when it came during the
 *   catch-up, `ended` how it left (`EventTokens.ENDED`) or null while it still stands.
 * - `news`: what the quiet bus kept from the banners and stubs (`catchUpNews.js`): recipes
 *   unlocked, first finds, items a full Bank refused, heroes knocked out. The notifications hand
 *   it over once the summary closes (`routing.js`). Null when `news: false`.
 *
 * A summary that can be turned down stays unanswered until the player presses one of its buttons:
 * closing the game is not an answer. Its mark goes into every save of the slot
 * (`unansweredSummary.js`), the slot's backup keeps the game as left, and the next start offers
 * the summary again (`slotLoaded`).
 */

let running = false;
let last = null;
/**
 * The save to go back to if the player turns the last shown catch-up down: `{ slot, json, savedAt,
 * check, backup }`, `savedAt` when that game was left (epoch ms), `check` its fingerprint once
 * taken, `backup` the slot's backup as the load found it (null if none was known), which the X
 * puts back.
 */
let undo = null;
/**
 * The summary on screen and not yet answered: `{ result, earlier }`, `earlier` the news of the
 * summaries it replaced (`unansweredSummary.js`); null when there is none.
 */
let unanswered = null;
/** "Load as I left it" writing the save back, until the write is known (`undoLast`). */
let restoring = null;
let initialized = false;
/** Overflow the live loop handed over that is still less than one step. */
let pendingMs = 0;

/** Whether a catch-up is playing right now. */
export function isRunning() {
    return running;
}

/** The last catch-up that played anything (its result, summary included), or null. */
export function lastResult() {
    return last;
}

/** Whether the last shown catch-up can still be turned down ("Load as I left it"). */
export function canUndo() {
    return undo !== null;
}

/**
 * When the game "Load as I left it" goes back to was left (epoch ms), or null. Earlier than the
 * summary's own time away began when a second absence came while the summary was open: the undo
 * still goes back past both.
 */
export function undoSince() {
    return undo ? undo.savedAt : null;
}

/**
 * Turn the last shown catch-up down: write the save from before it back to its slot and reload
 * (`SaveManager.restoreAndReload`), so the game opens as the player left it. Resolves true once it
 * is written (the page is reloading), false when there is nothing to go back to or the write failed.
 * The save is let go only once written, so a failed write can be tried again; a call while one is
 * being written gets that one's answer.
 * @returns {Promise<boolean>}
 */
export function undoLast() {
    if (!restoring) restoring = writeUndoBack(() => SaveManager.restoreAndReload(undo.slot, undo.json)).finally(() => { restoring = null; });
    return restoring;
}

/**
 * Leave the last shown catch-up for later (the summary's X): the save from before it goes back to
 * its slot as it was stored, date and all, and the page reloads to the title, so loading the slot
 * again plays the time away again (`SaveManager.restoreAndReturnToTitle`). With nothing to put
 * back, the catch-up is kept and saved, and the page still goes to the title. Resolves true once
 * the page is reloading, false when the write failed (it can be tried again); a call while one is
 * being written gets that one's answer.
 * @returns {Promise<boolean>}
 */
export function leaveForLater() {
    if (!restoring) {
        restoring = (undo
            ? writeUndoBack(() => SaveManager.restoreAndReturnToTitle(undo.slot, undo.json, { backup: undo.backup }))
            : keepAndLeave()
        ).finally(() => { restoring = null; });
    }
    return restoring;
}

async function keepAndLeave() {
    keepCatchUp();
    return SaveManager.saveAndReturnToTitle();
}

async function writeUndoBack(write) {
    if (!undo) return false;
    const written = await write();
    if (written) forgetUndo();
    return written;
}

/**
 * Let the save kept for an undo go, and the unanswered summary with it, in memory only: the slot's
 * saves stop carrying its mark from the next one on.
 */
export function forgetUndo() {
    undo = null;
    unanswered = null;
    SaveManager.clearUnanswered();
}

/**
 * The player kept the catch-up ("Return to the Guild"): the save kept for an undo is let go, and
 * the slot is saved at once without the mark, rolling the copy out of the backup, so the next start
 * does not offer the summary again.
 */
export function keepCatchUp() {
    const marked = SaveManager.hasUnanswered();
    forgetUndo();
    if (marked) SaveManager.save(false);
}

/**
 * A save was loaded: the undo and the unanswered summary are the ones it carried, if any
 * (`SaveManager.takeLoadedUnanswered`). A summary left unanswered when the game closed is offered
 * again (`CATCH_UP_OFFERED_AGAIN`), with "Load as I left it" when its copy was found. Called before
 * the load's own catch-up, so a new time away keeps this undo, as one while the summary is open does.
 * @param {{ slot: number, mark: object, copy: string|null }|null} loaded
 */
export function slotLoaded(loaded) {
    undo = null;
    unanswered = null;
    if (!loaded?.mark) return;
    const { slot, mark, copy } = loaded;
    if (copy != null) undo = { slot, json: copy, savedAt: mark.since, check: mark.check };
    unanswered = { result: mark.result, earlier: mark.earlier };
    EventBus.publish(ENGINE_EVENTS.CATCH_UP_OFFERED_AGAIN, {
        result: mark.result,
        news: [...mark.earlier, mark.result.summary?.news].filter(hasNews)
    });
}

/**
 * The mark for the summary `result` shown now, going back to `undo`: every summary before it that
 * was left open adds its news to `earlier`.
 */
function markFor(result) {
    const earlier = unanswered
        ? [...unanswered.earlier, unanswered.result?.summary?.news].filter(hasNews)
        : [];
    unanswered = { result, earlier };
    if (undo.check === undefined) undo.check = fingerprint(undo.json);
    return { since: undo.savedAt, check: undo.check, result, earlier };
}

/**
 * Time the live loop could not deliver (`TIME_OVERFLOW`: a sleeping PC, a stalled frame, a
 * background browser tab woken once a minute) is caught up here, through `run` like a load.
 * A gap of `CATCH_UP.SHOW_GAP_MS` or more pauses the loop and plays with the loading bar and the
 * summary (`show`); a shorter one plays at once, inside the tick that found it, before that tick's
 * own step; less than a step waits for the next overflow.
 */
function onOverflow({ overflowMs, deltaMs = 0 } = {}) {
    if (running || !(overflowMs > 0)) return;
    pendingMs += overflowMs;
    const now = Date.now();
    if (pendingMs >= CATCH_UP.SHOW_GAP_MS) {
        const savedAt = now - deltaMs - pendingMs;
        pendingMs = 0;
        // Stopped before the catch-up starts, so the tick that found the gap does not also run its
        // own step: the catch-up plays that second too, up to the real time it finishes at.
        GameLoop.stop();
        run({ savedAt })
            .catch(err => logger.error('CatchUp', `catching up a ${Math.round((now - savedAt) / 1000)} s gap failed`, err))
            .finally(() => { if (!GameLoop.getIsRunning()) GameLoop.start(); });
        return;
    }
    if (pendingMs < CATCH_UP.STEP_MS) return;
    const play = pendingMs - (pendingMs % CATCH_UP.STEP_MS);
    const start = now - deltaMs - pendingMs;
    pendingMs -= play;
    // One slice, so it runs to the end synchronously: the tick carries on with its own step after.
    run({ savedAt: start, now: start + play, sliceMs: Infinity, save: false });
}

/** Catch up the gaps the live loop reports. Idempotent. */
export function init() {
    if (initialized) return;
    initialized = true;
    EventBus.subscribe(ENGINE_EVENTS.TIME_OVERFLOW, onOverflow);
}

/**
 * Hand the event loop a turn, so the page can draw. A `MessageChannel` message, because a hidden
 * window never fires `requestAnimationFrame` and `setTimeout` is clamped to 4 ms.
 */
export function yieldToEventLoop() {
    if (typeof MessageChannel !== 'function') return new Promise(resolve => setTimeout(resolve, 0));
    return new Promise(resolve => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
        };
        channel.port2.postMessage(null);
    });
}

function bankSnapshot() {
    const out = {};
    for (const [itemId, entry] of Object.entries(GameState.state?.inventory?.items || {})) {
        out[itemId] = Number(entry?.quantity) || 0;
    }
    return out;
}

function floorSnapshot() {
    const out = {};
    for (const sprite of GameState.state?.board?.sprites || []) {
        if (sprite?.refId) out[sprite.refId] = (out[sprite.refId] || 0) + (Number(sprite.quantity) || 0);
    }
    return out;
}

/** `after − before` per key, leaving out what did not change. */
function change(before, after) {
    const out = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        const diff = (after[key] || 0) - (before[key] || 0);
        if (diff) out[key] = diff;
    }
    return out;
}

const heroName = (heroId) => (GameState.state?.heroes || []).find(h => h.id === heroId)?.name || heroId;

/** Listen to the engine's events for the summary. `stop()` unsubscribes and returns it. */
function startSummary({ news: withNews = true } = {}) {
    const news = withNews ? startNewsCollector() : null;
    const bankBefore = bankSnapshot();
    const floorBefore = floorSnapshot();
    const coinsBefore = getCoins();
    const coinFlow = { gained: 0, spent: 0 };
    const gained = {};
    const spent = {};
    const levels = new Map();
    const depleted = { total: 0, byType: {} };
    const wounded = new Map();
    /** `heroId|itemId` → row, in the order they broke. */
    const broken = new Map();
    const fightsWon = { total: 0, byEnemy: {} };
    /** heroId → { enemyId: count }, in the order first heard. */
    const winsByHero = new Map();
    const combat = { food: {}, elixirs: {}, poisons: {}, ammo: {}, drops: {} };
    /** instanceId → row, in the order first heard. */
    const events = new Map();
    const eventRow = ({ instanceId, eventId, typeId, name, kind } = {}) => {
        let row = events.get(instanceId);
        if (!row) {
            row = { instanceId, eventId, typeId, name: name || typeId, kind, landed: false, ended: null };
            events.set(instanceId, row);
        }
        return row;
    };
    const add = (map, key, n = 1) => { map[key] = (map[key] || 0) + n; };

    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.INVENTORY_UPDATED, ({ itemId, added, removed } = {}) => {
            if (!itemId) return;
            if (added > 0) add(gained, itemId, added);
            if (removed > 0) add(spent, itemId, removed);
        }),
        EventBus.subscribe(ENGINE_EVENTS.COINS_UPDATED, ({ added, spent } = {}) => {
            if (added > 0) coinFlow.gained += added;
            if (spent > 0) coinFlow.spent += spent;
        }),
        EventBus.subscribe(ENGINE_EVENTS.HERO_LEVELED, ({ heroId, heroName: name, skillId, skillName, oldLevel, newLevel } = {}) => {
            const key = `${heroId}|${skillId}`;
            const row = levels.get(key);
            if (row) row.to = Math.max(row.to, newLevel);
            else levels.set(key, { heroId, heroName: name || heroId, skillId, skillName: skillName || skillId, from: oldLevel, to: newLevel });
        }),
        EventBus.subscribe(BOARD_EVENTS.TOKEN_DEPLETED, ({ typeId } = {}) => {
            if (isEnemyDef(getTokenType(typeId))) return;
            depleted.total++;
            add(depleted.byType, typeId || 'unknown');
        }),
        // With the news on, its knock-outs are the one tally (read back in `stop`).
        ...(news ? [] : [EventBus.subscribe(BOARD_EVENTS.HERO_DEFEATED, ({ heroId } = {}) => {
            if (heroId) wounded.set(heroId, (wounded.get(heroId) || 0) + 1);
        })]),
        EventBus.subscribe(BOARD_EVENTS.GEAR_BROKE, ({ heroId, heroName: name, itemId } = {}) => {
            if (!heroId || !itemId) return;
            const key = `${heroId}|${itemId}`;
            const row = broken.get(key);
            if (row) row.times++;
            else broken.set(key, { heroId, heroName: name || heroName(heroId), itemId, times: 1 });
        }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_VICTORY, ({ enemyId, heroId } = {}) => {
            fightsWon.total++;
            add(fightsWon.byEnemy, enemyId || 'unknown');
            if (!heroId) return;
            if (!winsByHero.has(heroId)) winsByHero.set(heroId, {});
            add(winsByHero.get(heroId), enemyId || 'unknown');
        }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATE, ({ itemId } = {}) => {
            if (itemId) add(combat.food, itemId);
        }),
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, ({ ammoId, ammoKept } = {}) => {
            if (ammoId && !ammoKept) add(combat.ammo, ammoId);
        }),
        EventBus.subscribe(ENGINE_EVENTS.HERO_CONSUMED, ({ itemId, elixir, poison } = {}) => {
            if (elixir && itemId) add(combat.elixirs, itemId);
            if (poison && itemId) add(combat.poisons, itemId);
        }),
        EventBus.subscribe(ENGINE_EVENTS.LOOT_GENERATED, ({ drops } = {}) => {
            for (const d of drops || []) {
                const n = Number(d?.quantity) || 0;
                if (d?.itemId && n > 0) add(combat.drops, d.itemId, n);
            }
        }),
        EventBus.subscribe(BOARD_EVENTS.EVENT_LANDED, (p = {}) => {
            if (p.instanceId) eventRow(p).landed = true;
        }),
        EventBus.subscribe(BOARD_EVENTS.EVENT_ENDED, (p = {}) => {
            if (p.instanceId) eventRow(p).ended = p.reason || 'gone';
        })
    ];

    return {
        stop() {
            for (const off of offs) off();
            const net = change(bankBefore, bankSnapshot());
            const heard = news ? news.stop({ gained, net }) : null;
            if (heard) for (const { heroId, times } of heard.knockouts) wounded.set(heroId, times);
            const coinNet = getCoins() - coinsBefore;
            return {
                items: {
                    gained: coinFlow.gained ? { ...gained, [COIN_ITEM_ID]: coinFlow.gained } : gained,
                    spent: coinFlow.spent ? { ...spent, [COIN_ITEM_ID]: coinFlow.spent } : spent,
                    net: coinNet ? { ...net, [COIN_ITEM_ID]: coinNet } : net,
                    floor: change(floorBefore, floorSnapshot())
                },
                levelUps: [...levels.values()],
                depleted,
                wounded: [...wounded.entries()].map(([heroId, times]) => ({ heroId, heroName: heroName(heroId), times })),
                broken: [...broken.values()],
                fightsWon: {
                    ...fightsWon,
                    byHero: [...winsByHero.entries()].map(([heroId, byEnemy]) => ({ heroId, heroName: heroName(heroId), byEnemy }))
                },
                combat,
                events: [...events.values()],
                news: heard
            };
        }
    };
}

/** Put the game into catch-up mode; the returned function puts it back. */
function enterQuiet(startMs) {
    GameClock.begin(startMs);
    EventBus.setQuiet(true, { except: HEARD_WHILE_QUIET });
    NotificationSystem.setQuiet(true);
    AudioSystem.setSilenced(true);
    SaveManager.suspendSaving();
    return () => {
        SaveManager.resumeSaving();
        AudioSystem.setSilenced(false);
        NotificationSystem.setQuiet(false);
        EventBus.setQuiet(false);
        GameClock.end();
    };
}

/**
 * Play the time since `savedAt`.
 *
 * @param {object} options
 * @param {number} options.savedAt  epoch ms the game stopped (the save's `savedAt`)
 * @param {number|(() => number)} [options.now]  the real time now; a function is re-read between
 *        slices, so the catch-up plays its own duration too. A number fixes the target.
 * @param {number} [options.capMs]
 * @param {number} [options.stepMs]
 * @param {number} [options.sliceMs]
 * @param {(fraction: number, progress: {playedMs: number, targetMs: number}) => void} [options.onProgress]
 *        called with 0 before the first slice, between slices, and with 1 at the end
 * @param {boolean} [options.save]   save once at the end (the bench passes false)
 * @param {boolean} [options.reset]  announce at the end what a load does (`GAME_RESET`, then the
 *        broad updates), once, for everything that was quiet
 * @param {string} [options.before]  the save "Load as I left it" goes back to (a load passes the one
 *        it read). Without it, the game as it stands before playing, which is then written to the
 *        slot first, dated `savedAt`. Kept, and written, only for a catch-up that shows and saves,
 *        in a game with a slot.
 * @param {string|null} [options.backupBefore]  the slot's backup as the load found it, put back by
 *        the away page's X (`leaveForLater`)
 * @param {() => Promise<void>} [options.yieldFn]
 * @param {boolean} [options.news]  hear the news for the banners and stubs (`summary.news`); a test
 *        turns it off to show the game plays the same either way
 * @param {number} [options.minAwayMs]  time away shorter than this plays nothing (a load passes
 *        `CATCH_UP.SHOW_GAP_MS`: back within a minute, the game resumes exactly as saved)
 * @returns {Promise<{awayMs: number, simulatedMs: number, droppedMs: number, steps: number,
 *          wallMs: number, show: boolean, savedAt: number, summary: object|null}>} `savedAt` as given
 */
export async function run({
    savedAt,
    now = () => Date.now(),
    capMs = CATCH_UP.CAP_MS,
    stepMs = CATCH_UP.STEP_MS,
    sliceMs = CATCH_UP.SLICE_MS,
    onProgress = null,
    save = true,
    reset = true,
    before = null,
    backupBefore = null,
    yieldFn = yieldToEventLoop,
    news = true,
    minAwayMs = 0
} = {}) {
    const readNow = typeof now === 'function' ? now : () => now;
    const wallStart = performance.now();
    const startAway = readNow() - Number(savedAt);
    const result = {
        awayMs: Math.max(0, startAway || 0), simulatedMs: 0, droppedMs: 0, steps: 0, wallMs: 0,
        show: startAway >= CATCH_UP.SHOW_GAP_MS, savedAt: Number(savedAt), summary: null
    };
    // Under one step or `minAwayMs`, a savedAt in the future (the clock moved back), or already
    // running: nothing.
    if (running || !GameState.getIsInitialized() || !Number.isFinite(startAway)
        || startAway < Math.max(stepMs, minAwayMs)) return result;

    // Taken before anything plays: on a sleeping PC the slot holds an older autosave, not this.
    const slot = SaveManager.currentSlot;
    let keep = null;
    if (save && result.show && slot !== null && slot !== undefined) {
        keep = { slot, json: before ?? GameState.serializeJson(result.savedAt), savedAt: result.savedAt, backup: backupBefore };
        // ⚠️ From the live game (a sleeping PC) the slot holds only the last autosave, and nothing
        // is saved until the end: written now, a window closed while this plays keeps what was done
        // since. Dated when the time away began; dated now, the next load would play none of it.
        if (before == null) SaveManager.save(false, { json: keep.json });
    }

    running = true;
    // The live loop is paused while the catch-up plays, and picks up from the real clock after.
    const wasLooping = GameLoop.getIsRunning();
    if (wasLooping) GameLoop.stop();
    const summary = startSummary({ news });
    const leave = enterQuiet(savedAt);
    let played = 0;
    let steps = 0;
    let target = Math.min(startAway, capMs);
    let away;
    const progress = (fraction) => {
        const payload = { fraction, playedMs: played, targetMs: target };
        onProgress?.(fraction, payload);
        EventBus.publish(ENGINE_EVENTS.CATCH_UP_PROGRESS, { ...payload, show: result.show });
    };

    try {
        EventBus.publish(ENGINE_EVENTS.CATCH_UP_STARTED, { awayMs: startAway, playMs: target, show: result.show });
        progress(0);
        for (;;) {
            const sliceStart = performance.now();
            while (target - played >= stepMs) {
                GameClock.advance(stepMs);
                GameLoop.runHandlers(stepMs);
                played += stepMs;
                steps++;
                if (performance.now() - sliceStart >= sliceMs) break;
            }
            away = readNow() - Number(savedAt);
            target = Math.min(Math.max(target, away), capMs);
            if (target - played < stepMs) break;
            progress(played / target);
            await yieldFn();
        }
        // The last part of a step, so the game clock ends exactly where the real one is.
        const rest = target - played;
        if (rest > 0) {
            GameClock.advance(rest);
            GameLoop.runHandlers(rest);
            played += rest;
            steps++;
        }
    } finally {
        leave();
        result.summary = summary.stop();
        running = false;
        if (wasLooping) GameLoop.start();
    }

    result.awayMs = away;
    result.simulatedMs = played;
    result.droppedMs = Math.max(0, away - capMs);
    result.steps = steps;
    progress(1);
    // A summary still open was never accepted: its save stays the one "as I left it" goes back to.
    if (keep && !undo) undo = keep;
    // Unanswered from the end save on: it carries the mark, and rolls the game as left into the
    // backup unless an earlier summary's copy is already kept there.
    if (keep) SaveManager.holdUnanswered(undo.slot, markFor(result));
    if (save) SaveManager.save(false);
    result.wallMs = performance.now() - wallStart;
    last = result;
    logger.info('CatchUp', `Played ${Math.round(played / 1000)} s of game in ${Math.round(result.wallMs)} ms`
        + `${result.droppedMs > 0 ? `, dropped ${Math.round(result.droppedMs / 1000)} s past the cap` : ''}`,
    result.summary);
    EventBus.publish(ENGINE_EVENTS.CATCH_UP_FINISHED, result);
    if (reset) {
        // What a load announces once it has booted: the UI heard nothing while this played.
        EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'catch_up' });
        EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED);
        EventBus.publish(ENGINE_EVENTS.INVENTORY_UPDATED);
    }
    return result;
}
