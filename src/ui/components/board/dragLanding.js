import { clampToMat } from '../../../config/matGeometry.js';
import * as MatPlacement from '../../../systems/board/MatPlacement.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { siteTypeOf } from '../../../systems/board/SiteRules.js';
import { DRAG_KIND } from '../../dnd/dragConstants.js';

/**
 * Where the Token in the hand lands, the one answer the ghost, the rings and the drop share.
 * The nearest legal spot to the pointer (`MatPlacement.findSpot`); when none is in reach, the last
 * legal spot this drag found, held until a legal one is in reach again. Before any legal spot has
 * been found (a Shop Token still off the mat) there is none, and the ghost follows the cursor.
 * `free` says the spot is the pointer itself, so the ghost can stay on the cursor.
 */

// One drag's last legal landing, told apart by its payload (a fresh object at every drag start).
let held = null;

/**
 * @param {object} payload the drag in the hand
 * @param {{x:number,y:number}|null} point the pointer on the mat, in mat units
 * @returns {{x:number,y:number,typeId:string,free:boolean}|null}
 */
export function landingFor(payload, point) {
    if (payload?.kind !== DRAG_KIND.TOKEN || !point) return null;
    // Itself excluded, so a Token being moved does not block its own landing.
    const movingId = payload.from?.instanceId || null;
    const spot = MatPlacement.findSpot(payload.typeId, clampToMat(point), {
        excludeId: movingId,
        siteOf: movingId ? siteTypeOf(BoardState.getTokenById(movingId)) : null
    });
    if (spot) {
        const free = spot.x === point.x && spot.y === point.y;
        const landing = { x: spot.x, y: spot.y, typeId: payload.typeId, free };
        held = { session: payload, landing: free ? { ...landing, free: false } : landing };
        return landing;
    }
    return held?.session === payload ? held.landing : null;
}

/**
 * The mat point a Token drop lands at: worked out again from the pointer at the release, so a
 * free spot is exactly where it was let go, and the last legal spot when none is in reach. Before
 * any legal spot was found, and for anything else, the pointer itself.
 */
export function dropPointFor(payload, point) {
    if (payload?.kind !== DRAG_KIND.TOKEN) return point;
    const landing = landingFor(payload, point);
    return landing ? { x: landing.x, y: landing.y } : point;
}

/** A drag ended: nothing is held for the next. */
export function forgetLanding() {
    held = null;
}
