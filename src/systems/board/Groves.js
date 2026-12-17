// trees that belong to a Forest: whose a tree is, and an older save's trees joining one

import { GameState } from '../../state/GameState.js';
import { getTokenType, getAllTokenTypes, registryVersion } from '../../config/registries/tokenRegistry.js';
import { groveTieOf, respawnOf } from '../../config/registries/tokenConstants.js';
import * as BoardState from './BoardState.js';
import { neighbourIds, distanceSq, centreOf } from './nearby.js';

/**
 * A tree belongs to the Forest that planted it, a fruit tree to its Orchard: `instance.tether` is
 * that owner's instance id, written by `SpawnerSystem` when it plants one (a new Region's map lays
 * the Forests, and its trees grow in from them), and carried through every change of the tree (a
 * Tree to its Stump and back, `EffectActions.transformInstance`). Which types own which is worked out from
 * the spawners (`tokenConstants.groveTieOf`), and what a tree needs to come back is asked of its
 * owner alone: a Stump regrows only while its own Forest stands, wherever it stands, and never for
 * another Forest of its species. A demolished Forest's trees keep a tether to nothing, so their
 * Stumps never regrow.
 *
 * A tree its mat laid that no grove ever tied holds no `tether` at all ({@link untied}): a map lays
 * a grove's trees only by laying the grove (`Cartography.withGroves`), so such a tree was laid
 * before its kind had one, and a fruit tree of them comes back by itself (`Respawn.refillOwnersOf`).
 *
 * ⚠️ A leaf for `Growth`, `Respawn`, `TimedChanges` and `SpawnerSystem`: it must not import them.
 */

/** Whether a Token is one its mat laid (a map's or the Starter Camp's) that no grove has ever tied. */
export function untied(instance) {
    return BoardState.isFixture(instance) && !('tether' in instance);
}

/** Whether `instance`'s owner is one of `typeIds`, standing on the mat; true when it needs none. */
export function ownGateMet(instance, typeIds) {
    if (!typeIds?.length) return true;
    const owner = typeof instance?.tether === 'string' ? BoardState.getTokenById(instance.tether) : null;
    return !!owner && typeIds.includes(owner.typeId);
}

/** The game's grove tie ({@link groveTieOf}), made once per registry version. */
let tie = { version: -1, of: null };

/** The grove tie of the game's Token types: who owns which, and which spawners are groves. */
export function groveTie() {
    const version = registryVersion();
    if (tie.version !== version) {
        const types = getAllTokenTypes();
        tie = { version, of: groveTieOf(Object.keys(types), getTokenType) };
    }
    return tie.of;
}

/** The grove types that own a Token type (a tree, its Stump: its Forest); empty when none does. The same array each ask. */
export function ownersOf(typeId) {
    return groveTie().ownersOf(typeId);
}

/** Whether a Token type is what a regrow leaves behind (a Stump): it grows only while its own grove stands, and never when none plants its tree. */
export function needsGrove(typeId) {
    return groveTie().needsGrove(typeId);
}

/** Whether a spawner type is a grove, a Forest or an Orchard: it owns what it plants. */
export function isGroveType(typeId) {
    return groveTie().isGrove(typeId);
}

/**
 * An older save's trees, Stumps and fruit trees join a Forest, once per board (`board.groveTethers`):
 * each one with no `tether` that a grove owns ({@link ownersOf}) takes the nearest Token of those types in
 * its reach (Near), as it would have regrown beside it, and one with none in reach belongs to none
 * (`tether: null`). The Starter Camp's trees join its Forest the same way on a new game's first tick.
 * A fruit tree its mat laid with no grove of its kind anywhere on that mat stays {@link untied}: it
 * was laid before its kind had one (a Region settled then and entered only now).
 *
 * @returns {number} how many joined one (tests)
 */
export function attachUntethered() {
    const board = GameState.state?.board;
    if (!board || board.groveTethers === 1) return 0;
    let attached = 0;
    let standing = null;
    for (const t of BoardState.tokens()) {
        if ('tether' in t) continue;
        const types = ownersOf(t.typeId);
        if (!types.length) continue;
        const here = centreOf(t);
        let best = null;
        let bestD = Infinity;
        for (const id of neighbourIds(t.id)) {
            const other = BoardState.getTokenById(id);
            if (!other || !types.includes(other.typeId)) continue;
            const d = distanceSq(here, centreOf(other));
            if (d < bestD) { best = other; bestD = d; }
        }
        if (!best && BoardState.isFixture(t) && respawnOf(getTokenType(t.typeId))?.mode === 'refill') {
            standing ??= new Set(BoardState.tokens().map(o => o.typeId));
            if (!types.some(type => standing.has(type))) continue;
        }
        BoardState.setTether(t, best ? best.id : null);
        if (best) attached++;
    }
    board.groveTethers = 1;
    return attached;
}
