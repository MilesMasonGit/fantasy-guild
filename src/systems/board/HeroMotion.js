// heroes walk the mat

import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS } from './boardEvents.js';
import { artRadius, artRadiusOf, clampToMat, matH } from '../../config/matGeometry.js';
import { matTuning } from '../../config/matTuning.js';
import { GameState } from '../../state/GameState.js';
import * as BoardState from './BoardState.js';
import { isGuildHall } from './MatCap.js';
import { ARRIVE_EPS, stepToward, randomOffset, randomPauseMs } from './walking.js';
import { STAND_GAP, standingSpot } from './standing.js';
import * as FightRoom from './FightRoom.js';
import { walkFactorOf } from '../hero/doseSpecials.js';

/**
 * Heroes live on the mat. `Flags.js` decides what a hero works; this file decides where the hero
 * is, and walks them there.
 *
 * Where a hero is heading: holding a claim, beside that Token on the side they approached from,
 * facing it (the Token itself never moves to make room), or beside where its work is done (a
 * Hideout's thief by the camp it robs, the claim's `siteId`); otherwise beside their flag (`idleSpot`),
 * where they potter: a pause of a few seconds, a short stroll to a random spot close by, another
 * pause. Strolls are measured from the flag's idle spot, so they stay within easy sight of it and
 * move with it. The destination is worked out afresh every tick, so a hero follows a Token that is
 * moved or pushed while they walk.
 *
 * Walking costs work time: a hero claims a Token when they set off (so no two heroes race for it),
 * but counts as working it only once they arrive. `BoardState`'s seam (`workerOf`, `workTokenOf`)
 * answers null until then, so the Token's cycle does not run. Arriving publishes one `HERO_MOVED`,
 * which switches on anything that cares who works a Token (buffs, statuses). A hero reaching an
 * enemy whose fight would crowd another fight or a hero waits while it steps to open space
 * (`FightRoom`), walking beside it, and arrives once it has.
 *
 * Straight lines, over Tokens: no pathfinding. The screen draws a walking hero above the Tokens.
 *
 * ⚠️ Steps are not `HERO_MOVED`, which rebuilds neighbourhoods. A step publishes only
 * `HEROES_WALKED`, once per tick, for the screen.
 *
 * Home: a hero with no order waits at the Guild Hall, standing in a row in front of it (`homeSpot`)
 * and pottering there. Sent out, they set off from where they stand; sent home (or defeated), the
 * order is gone at once and they walk back to their place by the Hall (`sendHome`), a defeated
 * hero limping at half speed and standing still, greyed, until healed. Sent out again on the way,
 * they simply turn around. With no Guild Hall on the mat (a hand-built test board), or with
 * instant arrival (the tests' switch), a hero at home has no body: they appear beside their
 * order and vanish when sent home.
 *
 * ⚠️ Pottering at home draws from each body's own seeded stream (`homeRandom`), never the game's
 * `Math.random`, so heroes waiting at the Hall change no roll anywhere else.
 *
 * Settling a place ({@link walkIn}): the heroes with no order there step onto the mat at its foot
 * below the Hall one after another, the first a moment after the guild arrives, and walk up to
 * their places by it. Until their turn they are not on the mat; one sent out before it sets off
 * from the Hall, as any hero sent out. Only a settle does this: travel and a load stand them at
 * home at once.
 *
 * Offline catch-up: one very long tick covers the whole walk in one step: the hero simply arrives,
 * rather than walking in fast-forward.
 */

export { STAND_GAP, standingSpot };

/**
 * Where an idle hero stands relative to their flag's pole base, in mat units: just right of the
 * pole and up by half a hero, so they stand in front of the cloth rather than on the pole.
 */
export const IDLE_SPOT = Object.freeze({ dx: 72, dy: -72 });

/**
 * The point an idle hero stands at beside `flag`. A Token order stands on its Token's centre, so
 * its idle hero waits where they would work it (beside the Token, on the right, or on the side the
 * hero working it is not) rather than on top of it.
 */
export function idleSpot(flag) {
    const pinned = typeof flag?.pinnedTo === 'string' ? BoardState.getTokenById(flag.pinnedTo) : null;
    if (pinned) {
        const worker = BoardState.heroOfInstance(pinned.id);
        const workerSide = worker ? BoardState.heroBodyOf(worker)?.side : null;
        return standingSpot(pinned.typeId, pinned, workerSide === 1 ? -1 : 1);
    }
    return { x: flag.x + IDLE_SPOT.dx, y: flag.y + IDLE_SPOT.dy };
}

/**
 * Where an idle hero may stand: far enough in from every edge that their whole art is on the mat
 * (a hero is drawn at a standard 1×1 Token's size). Only idling is held in: a hero walks right up
 * to work a Token, whose centre may lie nearer the edge than this.
 */
function onMatIdle(point) {
    return clampToMat(point, artRadius(1));
}

/** Walking speed in mat units a second (Mat Tuner Walk speed). */
export function walkSpeed() {
    return matTuning('walkSpeed');
}

/** A defeated hero limps home at this fraction of walking speed. */
export const LIMP_FACTOR = 0.5;

/** An idle hero strolls at this fraction of walking speed. */
export const STROLL_FACTOR = 0.5;

/** An idle hero pauses between strolls for this long, in game ms. */
export const POTTER_PAUSE_MS = Object.freeze({ min: 2000, max: 6000 });

/**
 * How far from the idle spot a hero may stroll, in mat units (Mat Tuner Idle wander; 0 = stand
 * still).
 */
export function potterRadius() {
    return matTuning('potterRadius');
}

/** Random source for pottering — replaceable so tests can be exact. */
let random = Math.random;

/** Tests only: make pottering predictable. Pass nothing to restore `Math.random`. */
export function setRandomForTests(fn = Math.random) {
    random = fn;
}

/** The Guild Hall's point, where heroes come from and go home to, or null. */
export function guildHallPoint() {
    const hall = BoardState.tokens().find(isGuildHall);
    return hall ? { x: hall.x, y: hall.y } : null;
}

/** Heroes at home stand this far apart in their row, in mat units. */
export const HOME_GAP = 56;

/** How far below the Hall's art the row stands, in mat units: their heads level with its foot. */
export const HOME_DROP = 40;

/** How far a hero at home strolls from their place in the row, in mat units. */
export const HOME_POTTER = 24;

/**
 * Settling's walk in, in game ms: the first hero steps onto the mat this long after the guild
 * arrives (the gold banner and the place's title come first), each next one this much later.
 */
export const WALK_IN = Object.freeze({ firstMs: 1400, gapMs: 450 });

/** Heroes waiting for their turn to walk in, by the flag runtime of the board they are walking onto: heroId → game ms left. */
const walkIns = new WeakMap();

function waitingOf() {
    const rt = BoardState.flagRuntime();
    return rt ? walkIns.get(rt) || null : null;
}

/** Whether `heroId` is waiting for their turn to walk onto the mat after a settle. */
export function isWaitingToWalkIn(heroId) {
    return !!waitingOf()?.has(heroId);
}

/**
 * Where heroes walking in step onto the mat: its foot, straight below the Guild Hall, their whole
 * art on the mat. Null with no Hall.
 */
export function walkInPoint() {
    const hall = guildHallPoint();
    if (!hall) return null;
    return clampToMat({ x: hall.x, y: matH() - artRadius(1) }, artRadius(1));
}

/**
 * The place just settled: every hero on the roster with no order here walks in from the mat's
 * foot ({@link walkInPoint}), in roster order, {@link WALK_IN} apart, to their place by the Hall.
 * Nothing with no Hall, or where heroes at home have no body (instant arrival, the tests' switch).
 *
 * @returns {string[]} the heroes who will walk in, in order
 */
export function walkIn() {
    const rt = BoardState.flagRuntime();
    if (!rt || !homesShown() || !walkInPoint()) return [];
    const flags = BoardState.getFlags();
    const queue = new Map();
    let wait = WALK_IN.firstMs;
    for (const hero of GameState.state?.heroes || []) {
        if (!hero?.id || flags[hero.id]) continue;
        const body = BoardState.heroBodyOf(hero.id);
        if (body && !body.home) continue;
        BoardState.setHeroBody(hero.id, null);
        queue.set(hero.id, wait);
        wait += WALK_IN.gapMs;
    }
    walkIns.set(rt, queue);
    return [...queue.keys()];
}

/** A hero whose turn has come steps onto the mat at its foot, heading home. */
function stepOnto(heroId) {
    const at = walkInPoint();
    if (!at || !onRoster(heroId)) return false;
    BoardState.setHeroBody(heroId, {
        x: at.x, y: at.y, targetId: null, side: -1, atWork: null, moving: true, facing: 1,
        homeward: true, seed: seedOf(heroId), ...(isWounded(heroId) ? { limp: true } : {})
    });
    return true;
}

/** Whether heroes at home stand on the mat: not with instant arrival (the tests' switch). */
function homesShown() {
    return !BoardState.isInstantArrival();
}

/**
 * Where `heroId` stands at home: a row in front of the Guild Hall, one place per hero in roster
 * order, centred on the Hall. Null with no Hall on the mat.
 */
export function homeSpot(heroId) {
    const hall = BoardState.tokens().find(isGuildHall);
    if (!hall) return null;
    const roster = (GameState.state?.heroes || []).map(h => h?.id).filter(Boolean);
    const n = Math.max(1, roster.length);
    const i = Math.max(0, roster.indexOf(heroId));
    return clampToMat({ x: hall.x + (i - (n - 1) / 2) * HOME_GAP, y: hall.y + artRadiusOf(hall.typeId) + HOME_DROP });
}

/** Whether a hero is healing from a defeat (read straight from state, never rehydrated). */
function isWounded(heroId) {
    const hero = (GameState.state?.heroes || []).find(h => h?.id === heroId);
    return !!hero && hero.status === 'wounded';
}

/** Whether `heroId` is on the roster. */
function onRoster(heroId) {
    return (GameState.state?.heroes || []).some(h => h?.id === heroId);
}

/** A hero's own stream for pottering at home: seeded from their id, one number per draw. */
function seedOf(heroId) {
    let h = 2166136261;
    for (let i = 0; i < heroId.length; i++) h = Math.imul(h ^ heroId.charCodeAt(i), 16777619);
    return h >>> 0;
}

function homeRandom(body) {
    let t = (body.seed = (body.seed + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** Where `heroId` is on the mat, or null (in the Dock). */
export function heroPointOf(heroId) {
    const body = BoardState.heroBodyOf(heroId);
    return body ? { x: body.x, y: body.y } : null;
}

/**
 * What a hero's body is doing, for the screen: `{ x, y, moving, facing }`
 * (`facing` −1 left, 1 right), or null in the Dock.
 */
export function bodyView(heroId) {
    const body = BoardState.heroBodyOf(heroId);
    if (!body) return null;
    return {
        x: body.x, y: body.y, moving: !!body.moving, facing: body.facing || 1,
        homeward: !!body.homeward, limp: !!body.limp, home: !!body.home
    };
}

/** Whether a hero with no flag is still on the mat, walking (or limping) home. */
export function isReturning(heroId) {
    return !!BoardState.heroBodyOf(heroId)?.homeward;
}

/** Whether a hero with no order is standing at home by the Guild Hall. */
export function isHome(heroId) {
    return !!BoardState.heroBodyOf(heroId)?.home;
}

/** Whether a hero walking home is limping (defeated). */
export function isLimping(heroId) {
    return !!BoardState.heroBodyOf(heroId)?.limp;
}

/** Whether the hero is on their way somewhere (not yet at their destination). */
export function isWalking(heroId) {
    return !!BoardState.heroBodyOf(heroId)?.moving;
}

/** Whether an idle hero is out on a stroll near their flag: still idle. */
export function isPottering(heroId) {
    return !!BoardState.heroBodyOf(heroId)?.potter;
}

/** Forget any stroll in progress — work or the walk home comes first. */
function stopPottering(body) {
    body.potter = null;
    body.pauseLeft = null;
}

/** A random stroll offset from the idle spot, uniform over a disc of `potterRadius`. */
function strollOffset() {
    return randomOffset(potterRadius(), random);
}

/** A pause between strolls, in game ms. */
function pauseMs() {
    return randomPauseMs(POTTER_PAUSE_MS, random);
}

/** The side a hero coming from `body` arrives on: the side they are already on. */
function sideFor(body, centre) {
    return body.x > centre.x ? 1 : -1;
}

/**
 * The side `heroId` takes beside `siteId`, a Token they stand by but do not hold (a Hideout's camp):
 * the side they come from, unless another hero already stands by it there, then the other. Two thieves
 * robbing one camp stand either side of it.
 */
function freeSideAt(heroId, body, siteId, centre) {
    const side = sideFor(body, centre);
    for (const [otherId, other] of BoardState.heroBodies()) {
        if (otherId !== heroId && other.targetId && other.siteId === siteId && other.side === side) return -side;
    }
    return side;
}

/**
 * The Token `claim`'s hero stands beside: where its work is done (`claim.siteId`, a Hideout's camp),
 * else the claimed Token itself, while either stands on the mat.
 */
function siteOf(claim) {
    return BoardState.getTokenById(claim.siteId) || BoardState.getTokenById(claim.instanceId);
}

/**
 * Where `heroId` is heading right now, updating the body's target bookkeeping
 * when the target changes. Null with no flag.
 */
function destinationOf(heroId, body) {
    // Walking home: to their place by the Hall, wherever it stands now.
    if (body.homeward) {
        stopPottering(body);
        return (homesShown() && homeSpot(heroId)) || guildHallPoint();
    }
    // At home: their place in the row, or out on a short stroll from it.
    if (body.home) {
        const spot = homeSpot(heroId);
        if (!spot) return null;
        return onMatIdle(body.potter ? { x: spot.x + body.potter.dx, y: spot.y + body.potter.dy } : spot);
    }

    const claim = BoardState.claimOfHero(heroId);
    if (claim) {
        stopPottering(body);
        const site = siteOf(claim);
        const centre = site ? { x: site.x, y: site.y } : { x: claim.x, y: claim.y };
        // Only a job done beside another Token (a Hideout's camp) is written on the body: every
        // other body stays field for field as it was (the bench's hero hash reads it whole).
        const away = site && site.id !== claim.instanceId ? site.id : undefined;
        if (body.targetId !== claim.instanceId || body.siteId !== away) {
            // A new job, or the same one now done elsewhere (a Hideout's thief sent to its camp, or
            // back from a guarded one): they walk there and work only once they arrive.
            body.targetId = claim.instanceId;
            if (away) body.siteId = away;
            else delete body.siteId;
            body.side = away ? freeSideAt(heroId, body, away, centre) : sideFor(body, centre);
            body.atWork = null;
        }
        return standingSpot(site?.typeId ?? claim.typeId, centre, body.side);
    }

    // Idle: beside the flag, or out on a stroll near it.
    if (body.targetId) stopPottering(body);      // just came off work
    body.targetId = null;
    body.atWork = null;
    delete body.siteId;
    const flag = BoardState.flagOf(heroId);
    if (!flag) return null;
    const home = idleSpot(flag);
    return onMatIdle(body.potter ? { x: home.x + body.potter.dx, y: home.y + body.potter.dy } : home);
}

/**
 * Move one hero `delta` game ms toward their destination.
 * @returns {boolean} whether they moved
 */
function step(heroId, body, delta) {
    const dest = destinationOf(heroId, body);
    if (!dest) {
        // Walking home to a Hall that is no longer there, or at home with none: just gone.
        if (body.homeward || body.home) {
            BoardState.setHeroBody(heroId, null);
            return true;
        }
        return false;
    }

    let speed = walkSpeed() * (body.limp ? LIMP_FACTOR : body.potter ? STROLL_FACTOR : 1);
    const instant = BoardState.isInstantArrival();
    // Swift Feet speeds the plain walk alone, never a limp or a stroll. ⚠️ Read only for a hero with
    // somewhere to go, and a factor of exactly 1 is skipped: a body's position is in the bench's hash.
    if (!instant && !body.limp && !body.potter && (body.x !== dest.x || body.y !== dest.y)) {
        const factor = walkFactorOf(heroId);
        if (factor !== 1) speed *= factor;
    }
    const reach = instant ? Infinity : speed * Math.max(0, delta) / 1000;
    // The step itself is shared with enemies (`walking.js`).
    const moved = stepToward(body, dest, reach);

    // Home: they take their place by the Hall (or, with no place to stand, go in and are gone).
    if (body.homeward) {
        if (!body.moving) {
            if (homesShown() && homeSpot(heroId)) {
                delete body.homeward;
                body.home = true;
            } else {
                BoardState.setHeroBody(heroId, null);
            }
        }
        return true;
    }

    // At home: a defeated hero stands still, greyed, until healed; then they potter by the Hall on
    // their own stream.
    if (body.home) {
        const wounded = isWounded(heroId);
        if (body.limp && !wounded) body.limp = false;
        if (!body.moving && !wounded) {
            if (body.pauseLeft == null) body.pauseLeft = randomPauseMs(POTTER_PAUSE_MS, () => homeRandom(body));
            body.pauseLeft -= Math.max(0, delta);
            if (body.pauseLeft <= 0) {
                body.potter = body.potter ? null : randomOffset(HOME_POTTER, () => homeRandom(body));
                body.pauseLeft = null;
            }
        }
        return moved;
    }

    // Standing beside their Token (or the camp a Hideout robs): face it. Usually the way
    // they walked in anyway; not when the mat's edge sent them round to the far
    // side, or when they were already standing there.
    const claim = BoardState.claimOfHero(heroId);
    if (!body.moving && body.targetId) {
        const target = claim ? siteOf(claim) : null;
        if (target && Math.abs(target.x - body.x) > ARRIVE_EPS) body.facing = target.x < body.x ? -1 : 1;
    }

    // Idle and standing still: count the pause down, then set off on a stroll. Idle means no claim,
    // not walking home.
    if (!body.moving && !body.targetId && !claim && potterRadius() > 0) {
        if (body.pauseLeft == null) body.pauseLeft = pauseMs();
        body.pauseLeft -= Math.max(0, delta);
        if (body.pauseLeft <= 0) {
            body.potter = strollOffset();
            body.pauseLeft = null;
        }
    }

    // Arrived at a claimed Token: from now on they are working it, and the save remembers it. A
    // fight that would crowd another, or a hero, first steps to open space with them
    // (`FightRoom`), and they arrive once it has.
    if (!body.moving && claim && body.atWork !== claim.instanceId
        && body.targetId === claim.instanceId && BoardState.getTokenById(claim.instanceId)
        && !FightRoom.holdsArrival(heroId, BoardState.getTokenById(claim.instanceId), body.side)) {
        body.atWork = claim.instanceId;
        BoardState.recordWorkClaim(heroId, claim.instanceId, body.side);
        announceArrival(heroId);
    }
    return moved;
}

function announceArrival(heroId) {
    // With instant arrival (tests) the claim's own `HERO_MOVED` already said
    // everything; a second one would double every count.
    if (BoardState.isInstantArrival()) return;
    const point = BoardState.displayPointOf(heroId);
    EventBus.publish(BOARD_EVENTS.HERO_MOVED, {
        heroId,
        instanceId: BoardState.workTokenOf(heroId),
        ...(point ? { x: point.x, y: point.y } : {}),
        reason: 'arrived'
    });
}

/**
 * A hero's body, made if they have a flag and none yet: at the Guild Hall, or beside the flag when
 * there is no Hall. A hero still walking home who is sent out again keeps their body and turns
 * around.
 */
function ensureBody(heroId) {
    const flag = BoardState.flagOf(heroId);
    let body = BoardState.heroBodyOf(heroId);
    if (body) {
        if (flag && (body.homeward || body.home)) {
            delete body.homeward;
            delete body.home;
            delete body.limp;
            stopPottering(body);
            body.targetId = null;
            delete body.siteId;
        }
        return body;
    }
    if (!flag) return ensureHomeBody(heroId);
    waitingOf()?.delete(heroId);
    const at = guildHallPoint() || idleSpot(flag);
    body = { x: at.x, y: at.y, targetId: null, side: -1, atWork: null, moving: false, facing: 1 };
    BoardState.setHeroBody(heroId, body);
    return body;
}

/**
 * A body for a hero with no order, standing at their place by the Hall (greyed while healing), or
 * null when heroes at home are not on the mat (no Hall, instant arrival) or they are not on the
 * roster.
 */
function ensureHomeBody(heroId) {
    const existing = BoardState.heroBodyOf(heroId);
    if (existing) return existing;
    if (!homesShown() || !onRoster(heroId) || isWaitingToWalkIn(heroId)) return null;
    const at = homeSpot(heroId);
    if (!at) return null;
    const body = {
        x: at.x, y: at.y, targetId: null, side: -1, atWork: null, moving: false, facing: 1,
        home: true, seed: seedOf(heroId), ...(isWounded(heroId) ? { limp: true } : {})
    };
    BoardState.setHeroBody(heroId, body);
    return body;
}

/**
 * After a load: stand `heroId` back beside `token`, on `side`, already working it: no walk from the
 * Guild Hall, no walk at all. `site` is where its work is done when that is not the Token (a
 * Hideout's camp, `Flags.siteIdOf`): they stand beside that. `Flags` then restores the claim itself.
 */
export function restoreAtWork(heroId, token, side, site = token) {
    const by = site || token;
    const at = standingSpot(by.typeId, by, side);
    BoardState.setHeroBody(heroId, {
        x: at.x, y: at.y, targetId: token.id, side, atWork: token.id,
        moving: false, facing: by.x < at.x ? -1 : 1,
        ...(by.id !== token.id ? { siteId: by.id } : {})
    });
}

/**
 * After a load: a hero with a flag and no restored work starts beside their flag, not at the Guild
 * Hall, which is for heroes newly sent out.
 */
export function placeAtFlag(heroId) {
    if (BoardState.heroBodyOf(heroId)) return;
    const flag = BoardState.flagOf(heroId);
    if (!flag) return;
    const at = idleSpot(flag);
    BoardState.setHeroBody(heroId, { x: at.x, y: at.y, targetId: null, side: -1, atWork: null, moving: false, facing: 1 });
}

/**
 * A Summoned worker just called: its body appears where it will idle by the spot order `flag` it is
 * about to be given, not at the Guild Hall, so it stands by its Circle from the first moment. Called
 * before the order, which then finds the body there and keeps it.
 */
export function appearFor(heroId, flag) {
    if (!heroId || !flag || BoardState.heroBodyOf(heroId)) return;
    const at = onMatIdle(idleSpot(flag));
    BoardState.setHeroBody(heroId, { x: at.x, y: at.y, targetId: null, side: -1, atWork: null, moving: false, facing: 1 });
}

/**
 * A hero is being sent out: their body appears (at the Hall), or, still on their way home, turns
 * around. A new order (`Flags.orderToken`, `orderSpot`) calls this BEFORE choosing, so nearest is
 * measured from where they really are.
 */
export function enter(heroId) {
    const body = ensureBody(heroId);
    // A new order is a walk, not a stroll: at full speed, and the roster says walking.
    if (body) stopPottering(body);
    return body;
}

/**
 * Their flag is down: recalled, or defeated (`limp`). Their figure walks back into the Guild Hall
 * and disappears there. With no Hall on the mat, or instant arrival (tests), they are simply gone.
 */
export function sendHome(heroId, { limp = false } = {}) {
    const body = BoardState.heroBodyOf(heroId);
    if (!body) return;
    if (BoardState.isInstantArrival() || !guildHallPoint()) {
        BoardState.setHeroBody(heroId, null);
        return;
    }
    stopPottering(body);
    delete body.home;
    if (body.seed == null) body.seed = seedOf(heroId);
    body.homeward = true;
    body.limp = !!limp;
    body.targetId = null;
    delete body.siteId;
    body.atWork = null;
    body.moving = true;
}

/**
 * Bring one hero's body up to date right now, without walking: made if
 * missing, heading set, and — if they are already standing there (or arrival
 * is instant, in tests) — arrived. `Flags.js` calls this after every claim
 * change, so a job starts the same tick when no walk is needed.
 */
export function settle(heroId) {
    if (!BoardState.flagOf(heroId)) {
        // No order: on their way home, or at home by the Hall (where the mat shows homes).
        if (isReturning(heroId) || isHome(heroId)) return;
        BoardState.setHeroBody(heroId, null);
        ensureHomeBody(heroId);
        return;
    }
    const body = ensureBody(heroId);
    if (body) step(heroId, body, 0);
}

/**
 * Walk every hero on the mat `delta` game ms. Run once per engine tick, right
 * after `Flags.assign` (which may have given them somewhere new to go) and
 * before any Token ticks (which ask whether they have arrived).
 */
export function tick(delta = 0) {
    const flags = BoardState.getFlags();
    let anyMoved = false;

    for (const heroId of Object.keys(flags)) {
        const body = ensureBody(heroId);
        if (body && step(heroId, body, delta)) anyMoved = true;
    }
    // Heroes with no order: walking home, at home, or a leftover to clear.
    for (const [heroId, body] of BoardState.heroBodies()) {
        if (flags[heroId]) continue;
        if (body.homeward || (body.home && homesShown() && onRoster(heroId))) {
            if (step(heroId, body, delta)) anyMoved = true;
        } else {
            BoardState.setHeroBody(heroId, null);
            anyMoved = true;
        }
    }
    // Everyone else on the roster takes their place by the Hall, or after a settle walks in to it
    // when their turn comes.
    if (homesShown()) {
        const waiting = waitingOf();
        for (const hero of GameState.state?.heroes || []) {
            if (!hero?.id || flags[hero.id] || BoardState.heroBodyOf(hero.id)) continue;
            if (waiting?.has(hero.id)) {
                const left = waiting.get(hero.id) - Math.max(0, delta);
                if (left > 0) {
                    waiting.set(hero.id, left);
                    continue;
                }
                waiting.delete(hero.id);
                if (stepOnto(hero.id)) anyMoved = true;
                continue;
            }
            if (ensureHomeBody(hero.id)) anyMoved = true;
        }
    }

    if (anyMoved) EventBus.publish(BOARD_EVENTS.HEROES_WALKED);
}
