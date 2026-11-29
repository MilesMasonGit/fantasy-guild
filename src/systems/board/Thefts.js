// a Hideout's finished cycle: the thief's caught roll, the guard a catch sets, and the word of it

import { getTokenType, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS } from './boardEvents.js';
import * as BoardState from './BoardState.js';
import * as TileModifiers from './TileModifiers.js';
import * as Hideouts from './Hideouts.js';

/**
 * The write side of a theft (`Hideouts.js` is the read side), called by `BoardRunner.completeCycle`
 * for a Hideout's cycle only.
 *
 * ⚠️ The bench's work check pins the `Math.random` stream: a Hideout's cycle draws once for the
 * caught roll (after Failure, before its drops), and a catch's guard draws nothing. No other cycle
 * reaches here, so content without a Hideout draws nothing new.
 */

/**
 * Whether `heroId` is caught robbing `theft.campId` from Hideout `hideoutId`: one draw against
 * {@link Hideouts.caughtChanceAt}. A camp gone since the cycle began catches nobody.
 */
export function rollCaught(hideoutId, heroId, theft, random = Math.random) {
    const camp = theft ? BoardState.getTokenById(theft.campId) : null;
    if (!camp) return false;
    const chance = Hideouts.caughtChanceAt(hideoutId, heroId, camp);
    return random() * 100 < chance;
}

/**
 * Put a guard on top of `camp`: one of `enemyTypeId`, standing on the camp's own point, whatever the
 * camp's cap and the mat's Token cap say. The thief robbing the camp stands beside it, so they stand
 * beside the guard too and fight it where they are. It stands still (no tether, so no camp counts it)
 * and carries `guardOf`, the camp's id, saved; it hops up out of the camp as a spawn does. Null with
 * no camp or no such Token type.
 *
 * ⚠️ The one Token that stands on another: nothing searches for room or pushes, so the guard always
 * lands and nothing round the camp moves. Every robbable camp and its enemy are one size, so the guard
 * takes no room the camp did not. Pushes and placement leave an overlap they did not make alone
 * (`MatPlacement`), the hover and the drop take the guard, drawn in front (`Flags.tokenAtPoint`), and a
 * crowded fight steps it off to open space as any (`FightRoom`).
 */
export function setGuard(camp, enemyTypeId) {
    if (!camp || !Number.isFinite(camp.x) || !Number.isFinite(camp.y) || !getTokenType(enemyTypeId)) return null;
    const guard = BoardState.createTokenInstance(
        enemyTypeId, tokenStartingUses(enemyTypeId), null, BoardState.ORIGIN.SPAWNED
    );
    guard.guardOf = camp.id;
    BoardState.addToken(guard, camp.x, camp.y);
    // Tethered to nothing, said outright, so no camp ever adopts it (`EnemyMotion.attachUntethered`).
    BoardState.setTether(guard, null);
    EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: guard.id, typeId: enemyTypeId });
    // No name: the catch is said once, over the camp (`THEFT`), not as a spawn too.
    EventBus.publish(BOARD_EVENTS.TOKEN_SPAWNED, { spawnerId: camp.id, instanceId: guard.id, typeId: enemyTypeId });
    TileModifiers.rebuildAround([{ x: camp.x, y: camp.y }]);
    return guard;
}

/**
 * After a Hideout's cycle: on a catch, a guard on the camp; either way the word of it (`THEFT`),
 * with what landed. A cycle that failed for another reason (a Failure rule) was no theft and says
 * nothing.
 * @param {object} hideout the Hideout on the mat
 * @param {{campId: string, campTypeId: string, enemyTypeId: string}} theft from `effectiveIO`
 * @param {{heroId?: string|null, caught: boolean, items: Array<{itemId: string, quantity: number}>}} result
 */
export function afterTheft(hideout, theft, { heroId = null, caught, items }) {
    const camp = BoardState.getTokenById(theft.campId);
    const guard = caught && camp ? setGuard(camp, theft.enemyTypeId) : null;
    EventBus.publish(BOARD_EVENTS.THEFT, {
        instanceId: hideout.id,
        typeId: hideout.typeId,
        campId: theft.campId,
        campTypeId: theft.campTypeId,
        heroId: heroId || null,
        caught: !!caught,
        guardId: guard?.id ?? null,
        items: caught ? [] : items
    });
    return guard;
}
