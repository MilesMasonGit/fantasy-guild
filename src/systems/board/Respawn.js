// respawning fixtures: Tokens that rest and come back

import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS } from './boardEvents.js';
import { getTokenType, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { respawnOf as respawnBlockOf, RESPAWN_MIN_MS, chargesOf, returnsToFoundation } from '../../config/registries/tokenConstants.js';
import * as BoardState from './BoardState.js';
import { growTimeOf, withAbundance } from './TileModifiers.js';
import { ownGateMet, untied } from './Groves.js';
import { returnsHome, foundationUnder } from './plantingState.js';
import { isEnemyDef } from '../../config/registries/isEnemyDef.js';

/**
 * A Token type with a `respawn` block does not leave the mat when its charges run out: it rests.
 * - **refill**: it stays where it stands at 0 charges, nobody can work it, and after its rest
 *   ({@link restMsOf}) it refills to all its charges at once, the Abundance in reach among them
 *   ({@link fullChargesOf}). A refill may need its owner
 *   ({@link refillOwnersOf}, {@link gateMet}): without it its rest stands still (a Bare apple tree
 *   whose Orchard is gone stays Bare). A tree its mat laid before its kind had an Orchard needs none.
 * - **regrow**: at 0 it becomes its `into` Token (an Oak Tree becomes an Oak Stump), whose own
 *   `grows` block brings it back.
 *
 * It holds charges (`tokenConstants.chargesOf`): each cycle spends one, and a refill gives them all
 * back.
 *
 * Resting is not a state of its own: a Token rests while it holds 0 charges and its type
 * respawns ({@link isResting}). Where a Token would be removed for running out
 * (`Charges.destroyToken`, a support worn out by a kill in `BoardCombat`), {@link restInstead}
 * keeps it. The way back is two rows of `TimedChanges.HANDLERS` on one clock
 * (`clocks.respawnMs`), so a catch-up plays it with every other clock, and a regrow, which puts
 * a new instance in the Token's place, waits while the Token is in the player's hand.
 *
 * A resting Token is never depleted: no `TOKEN_DEPLETED`, no red alert, nothing for the catch-up
 * summary to count as used up. Its hero lets go on the next flag pass (`Flags`) and works the
 * next thing; `WorkCheck` says `resting`, which is not a problem the player fixes, so it raises
 * no badge.
 *
 * ⚠️ What a resting Token offers by standing on the mat (context tags, a buff's aura) it still
 * offers: only working it and spending its charges stop.
 */

/** The clock a rest counts on, in `instance.clocks`. */
export const CLOCK = 'respawnMs';

/**
 * The respawn a Token type runs, or null. The authored block through its one reader
 * (`tokenConstants.respawnOf`), minus the types the engine never lets respawn whatever is
 * authored: an enemy (its spawner replaces it), a spawner and a Foundation. The content audit
 * reports those as errors.
 */
export function respawnOf(def) {
    if (!def?.respawn || isEnemyDef(def) || def.spawner || def.foundation) return null;
    return respawnBlockOf(def);
}

/**
 * How long a resting Token rests before it refills, in ms: the authored rest with the Grow Time
 * that reaches it (`TileModifiers.growTimeOf`, floored: a Hall star on its kind, a building in
 * reach), and never under the engine's shortest rest. A fruit tree its Orchard brings back reads
 * it the same way; its Orchard only decides whether it comes back. The one reader of the time. A
 * regrow's time is its `into` Token's growth.
 */
export function restMsOf(instance, def = getTokenType(instance?.typeId)) {
    const afterMs = respawnOf(def)?.afterMs;
    if (afterMs == null) return 0;
    return Math.max(RESPAWN_MIN_MS, growTimeOf(instance, afterMs));
}

const NO_OWNERS = Object.freeze([]);

/**
 * The owner types a refill's rest needs standing (an apple tree's Orchard); empty for a regrow, a
 * refill that needs none, and a Token whose type does not respawn. The same array each ask.
 *
 * ⚠️ A bridge: it reads the refill's authored `respawn.needsNearby` until every fruit tree regrows
 * into a Bare Token its Orchard owns (`tokenConstants.groveTieOf`).
 */
export function ownersOfRefill(def) {
    const respawn = respawnOf(def);
    return respawn?.mode === 'refill' ? respawn.needsNearby : NO_OWNERS;
}

/**
 * The owner types this Token's refill waits for: its type's ({@link ownersOfRefill}), or none for a
 * tree its mat laid that no grove ever tied (`Groves.untied`): it stood there before its kind had an
 * Orchard, and comes back by itself as it always did.
 */
export function refillOwnersOf(instance, def = getTokenType(instance?.typeId)) {
    const owners = ownersOfRefill(def);
    return owners.length && untied(instance) ? NO_OWNERS : owners;
}

/**
 * Whether a refill's rest may run: it needs no owner ({@link refillOwnersOf}), or its own one stands
 * (an apple tree's Orchard, `Groves.ownGateMet`). Always true for a regrow, and for a Token whose
 * type does not respawn.
 */
export function gateMet(instance, def = getTokenType(instance?.typeId)) {
    return ownGateMet(instance, refillOwnersOf(instance, def));
}

/**
 * Whether a resting Token will come back by itself: a regrow always does; a refill does when its
 * rest may run ({@link gateMet}). A Bare tree with no Orchard of its own is resting but not coming
 * back, so a hero has nothing to wait for. False for a Token that is not resting.
 */
export function isComingBack(instance, def = getTokenType(instance?.typeId)) {
    const mode = restingMode(instance, def);
    if (!mode) return false;
    return mode !== 'refill' || gateMet(instance, def);
}

/**
 * Whether this Token is resting: out of charges, of a type that comes back, or a Field standing on
 * its Farmland about to become it again (`plantingState.returnsHome`).
 */
export function isResting(instance, def) {
    const left = instance?.usesRemaining;
    if (left == null || left > 0) return false;
    const type = def ?? getTokenType(instance.typeId);
    return respawnOf(type) != null || returnsHome(instance, type);
}

/**
 * How a resting Token comes back (`'refill'` or `'regrow'`), or `'return'` for a Field going back to
 * its Farmland on the next tick (`TimedChanges`' `return` row); null when it is not resting.
 */
export function restingMode(instance, def) {
    if (!isResting(instance, def)) return null;
    const type = def ?? getTokenType(instance.typeId);
    return returnsHome(instance, type) ? RETURN : respawnOf(type).mode;
}

/** The resting mode of a Field about to become its Farmland again. */
export const RETURN = 'return';

/**
 * The picture a resting Token is drawn as, or null to draw its own art greyed: a refill's
 * `respawn.restingSprite`, while it rests. A vein names none, so a resting vein is its own ore's
 * art greyed, with its countdown, until it gets a spent-vein picture of its own. A regrow has
 * none: it becomes another Token with its own art.
 */
export function restingSpriteOf(instance, def = getTokenType(instance?.typeId)) {
    if (restingMode(instance, def) !== 'refill') return null;
    const sprite = def.respawn.restingSprite;
    return typeof sprite === 'string' && sprite.trim() ? sprite.trim() : null;
}

/**
 * Put a Token that has just run out to rest, instead of removing it. Called where it would be
 * removed; returns true when it rests (the caller must not remove it), false when its type does
 * not respawn or it is not on the mat (the caller goes on as before).
 */
export function restInstead(instance, { heroId = null, exhaustedBy = heroId } = {}) {
    if (!instance?.id || !instance.typeId) return false;
    const def = getTokenType(instance.typeId);
    const respawn = respawnOf(def);
    const home = returnsHome(instance, def);
    if (!respawn && !home) return false;
    const token = BoardState.getTokenById(instance.id);
    if (!token) return false;
    // Every rest starts its clock from nothing: a charge given back mid-rest ends a
    // rest without the clock finishing.
    if (token.clocks && CLOCK in token.clocks) delete token.clocks[CLOCK];
    EventBus.publish(BOARD_EVENTS.TOKEN_RESTING, {
        instanceId: token.id, typeId: token.typeId, mode: home ? RETURN : respawn.mode,
        x: token.x, y: token.y, heroId, exhaustedBy
    });
    return true;
}

/**
 * A rest that began `overMs` before the end of the tick it began in (the cycle that used the Token
 * up ended part-way through the tick) has already run that long. The clocks advance a whole tick at
 * the start of the next one, so without this every rest would start at a tick's end: up to a second
 * late in a catch-up's steps, and a resting vein would give less in a catch-up than played live.
 */
export function restBeganEarlier(instance, overMs) {
    if (!(overMs > 0) || !isResting(instance)) return;
    const clocks = instance.clocks && typeof instance.clocks === 'object' ? instance.clocks : (instance.clocks = {});
    clocks[CLOCK] = overMs;
}

/**
 * The charges a Token holds when it comes back full here: its type's starting charges, and, for one
 * that comes back (`tokenConstants.chargesOf`), the Abundance that reaches it
 * (`TileModifiers.withAbundance`). Read as a refill or a regrowth fills it, and by the card's
 * "of N"; a brand-new Token starts at its type's plain charges. Draws nothing.
 */
export function fullChargesOf(instance, def = getTokenType(instance?.typeId)) {
    const base = tokenStartingUses(instance?.typeId);
    if (!instance?.id || !(base > 0) || (chargesOf(def) == null && !returnsToFoundation(def))) return base;
    return withAbundance(instance.id, base, def);
}

/** A refill falls due: back to all its charges ({@link fullChargesOf}). `TimedChanges`' handler; returns the Token. */
export function refill(instance) {
    const full = fullChargesOf(instance);
    const delta = (full ?? 0) - (instance.usesRemaining ?? 0);
    instance.usesRemaining = full;
    EventBus.publish(BOARD_EVENTS.TOKEN_CHARGES_CHANGED, {
        instanceId: instance.id, delta, remaining: instance.usesRemaining, typeId: instance.typeId
    });
    EventBus.publish(BOARD_EVENTS.TOKEN_RESPAWNED, {
        instanceId: instance.id, typeId: instance.typeId, mode: 'refill', x: instance.x, y: instance.y
    });
    return instance;
}

/** A regrow happened: `from` (now off the mat) became `into`, which grows back. */
export function regrown(from, into) {
    EventBus.publish(BOARD_EVENTS.TOKEN_RESPAWNED, {
        instanceId: into.id, fromInstanceId: from.id, fromTypeId: from.typeId,
        typeId: into.typeId, mode: 'regrow', x: into.x, y: into.y
    });
}

/**
 * What the inspection says about a Token's respawn: `{ mode, into, afterMs, resting, inMs,
 * totalMs, restingSprite, paused, owners }`, its type's way back and, while it rests, how long a
 * refill has left of how long (`inMs` and `totalMs`, null otherwise), the picture it is drawn as
 * ({@link restingSpriteOf}) and whether its rest stands still for want of its owner
 * ({@link refillOwnersOf}). A Field standing on its Farmland says it goes back to it instead
 * (`mode` {@link RETURN}, `into` the Farmland's type), whatever its type's own way back. Null for a
 * Token whose type never respawns.
 */
export function respawnState(instance) {
    const def = getTokenType(instance?.typeId);
    if (returnsHome(instance, def)) {
        const resting = isResting(instance, def);
        return {
            mode: RETURN, into: foundationUnder(instance), afterMs: 0, resting, inMs: resting ? 0 : null, totalMs: resting ? 0 : null,
            restingSprite: null, paused: false, owners: NO_OWNERS
        };
    }
    const respawn = respawnOf(def);
    if (!respawn) return null;
    const next = nextRespawn(instance);
    return {
        mode: respawn.mode, into: respawn.into, afterMs: restMsOf(instance, def),
        resting: !!next, inMs: next ? next.inMs : null, totalMs: next ? next.totalMs : null,
        restingSprite: restingSpriteOf(instance, def),
        paused: !!next?.paused, owners: refillOwnersOf(instance, def)
    };
}

/**
 * A resting Token's way back, for the countdown bubble and the inspection lines: `{ mode, inMs,
 * totalMs, into, paused, owners }`. A refill counts down its rest; a regrow happens on the next tick
 * (`inMs` 0), or on the drop while it is in the player's hand. `paused`: a refill that needs its own
 * one of `owners` ({@link refillOwnersOf}) and has none standing, so its clock stands still. Null
 * for a Token that is not resting.
 */
export function nextRespawn(instance) {
    if (!instance) return null;
    const def = getTokenType(instance.typeId);
    const mode = restingMode(instance, def);
    if (!mode) return null;
    if (mode === RETURN) return { mode, inMs: 0, totalMs: 0, into: foundationUnder(instance), paused: false, owners: NO_OWNERS };
    const respawn = respawnOf(def);
    if (respawn.mode === 'regrow') return { mode: 'regrow', inMs: 0, totalMs: 0, into: respawn.into, paused: false, owners: NO_OWNERS };
    const totalMs = restMsOf(instance, def);
    const clockMs = Number(instance.clocks?.[CLOCK]) || 0;
    return {
        mode: 'refill', inMs: Math.max(0, totalMs - clockMs), totalMs, into: null,
        paused: !gateMet(instance, def), owners: refillOwnersOf(instance, def)
    };
}
