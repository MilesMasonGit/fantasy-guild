// where a Token may stand on the free playmat

import { getTokenType, registryVersion, isLandmarkType } from '../../config/registries/tokenRegistry.js';
import { recipesForFoundation, recipePoolsVersion } from '../../config/registries/recipePoolRegistry.js';
import { artRadiusOf, matW, matH, clampToMat, LARGEST_ART_RADIUS } from '../../config/matGeometry.js';
import { matTuning, onMatTuningChanged } from '../../config/matTuning.js';
import { KEYWORD, statementsWith } from '../effects/statements.js';
import { distanceSq, reachRadius } from './nearby.js';
import * as BoardState from './BoardState.js';
import * as Restrictions from './Restrictions.js';
import * as GroundRules from './GroundRules.js';
import * as SiteRules from './SiteRules.js';

/**
 * A Token lands exactly where the player lets go: there are no tiles and nothing snaps. This file
 * is the whole answer to may a Token of this type stand at this point, and if not, where is the
 * nearest place it may?
 *
 * The five rules a spot has to pass, in the order they are asked:
 * 1. It fits on the mat: the room's circle ({@link roomRadiusOf}), not the hitbox, stays fully
 * inside. A Token half off the edge would be half unclickable, and the art is what the player sees.
 * 2. It is not crowding anything: centre to centre, against the invisible hitbox. See {@link
 * minGap}.
 * 3. The ground under its centre is one its "Stands on" allows; with no list, anywhere dry
 * (`GroundRules`). Tokens already standing where a later rule forbids are left there; the rule
 * applies from their next move.
 * 4. It stands within Near of what its "Stands near" asks for, if anything (`SiteRules`).
 * 5. It breaks no `Cannot` rule.
 *
 * A spot that breaks rule 3, 4 or 5 is simply not a spot, so the search carries on past it rather
 * than refusing the drop.
 *
 * ⚠️ This file decides, it does not act. Nothing here moves a Token, publishes an event or
 * transfers a charge. {@link dropAt} returns what should happen; `Placement.js` makes it happen and
 * announces it. That split is what lets the drag preview (`MatRings`) ask where would this land?
 * without placing anything.
 *
 * Mat units: 1 u = one natural board pixel, as everywhere else on the mat.
 */

/**
 * Float slack for a distance comparison, in squared mat units.
 *
 * Gaps are derived from percentages, so `61.2` is really `61.19999999999999`
 * often enough to matter. Without this a spot exactly at the limit would be
 * legal or illegal depending on which multiplication produced it, which is the
 * kind of thing that makes a drop feel random.
 */
const EPS = 1e-6;

/** Ring spacing of the nudge search, in mat units. */
const RING_STEP = 4;

/** Arc between candidates on a ring, in mat units — `n = ceil(2πd / ARC)`. */
const RING_ARC = 6;

/**
 * Every type a Token of `typeId` can become in its own cycle, itself first: what it grows into, on to
 * the end of the chain; what it regrows as once used up; and, for a Foundation, every Token its
 * builds make. A loop in the data stops at the first type seen twice.
 */
function cycleFormsOf(typeId) {
    const forms = new Set();
    const queue = [typeId];
    while (queue.length) {
        const form = queue.pop();
        if (forms.has(form)) continue;
        const def = getTokenType(form);
        // A type with no definition is spaced at a 1×1's size; only the Token's own type counts so.
        if (!def && form !== typeId) continue;
        forms.add(form);
        if (!def) continue;
        if (typeof def.grows?.into === 'string') queue.push(def.grows.into);
        if (def.respawn?.mode === 'regrow' && typeof def.respawn.into === 'string') queue.push(def.respawn.into);
        if (def.foundation) {
            for (const recipe of recipesForFoundation(def)) {
                const built = SiteRules.builtTypeOf(recipe);
                if (built) queue.push(built);
            }
        }
    }
    return forms;
}

/**
 * {@link roomRadiusOf} per type, kept while the Token registry and the recipe pools are as they were
 * (`recipePoolsVersion`: a fixture taking a skill over can change a Foundation's builds and not the
 * recipe count).
 */
let roomMemo = { tokens: -1, recipes: -1, radii: new Map() };

/**
 * The radius of the room a Token of `typeId` takes on the mat: the largest art radius of its whole
 * cycle ({@link cycleFormsOf}). A Foundation takes the room of the largest Token it can build, and
 * a Token that grows into a 2×2 the 2×2's, so nothing can be put down tight against the smaller
 * form and what it becomes stands exactly where it stood. Spacing, the mat edge and every push read
 * this; drawing, clicks and where a hero stands read the drawn body (`artRadiusOf`).
 */
export function roomRadiusOf(typeId) {
    const tokens = registryVersion();
    const recipes = recipePoolsVersion();
    if (roomMemo.tokens !== tokens || roomMemo.recipes !== recipes) {
        roomMemo = { tokens, recipes, radii: new Map() };
    }
    let radius = roomMemo.radii.get(typeId);
    if (radius === undefined) {
        radius = 0;
        for (const form of cycleFormsOf(typeId)) radius = Math.max(radius, artRadiusOf(form));
        roomMemo.radii.set(typeId, radius);
    }
    return radius;
}

/**
 * The invisible collision radius of a Token type: a percentage of its room ({@link roomRadiusOf}),
 * rounded to whole mat units.
 *
 * ⚠️ The rounding is deliberate and load-bearing. Gaps are stated as whole gaps (61 u between two
 * small Tokens), though centres need not be whole (a nudge lands wherever its ring puts it).
 * Unrounded, `64 × 80% = 51.2` makes that gap `61.44`, so two Tokens placed 61.4 u apart would be refused by four hundredths of a pixel nobody can see.
 * Rounded, the small hitbox is 51 u.
 */
export function hitRadiusOf(typeId) {
    return Math.round(roomRadiusOf(typeId) * matTuning('hitboxPct') / 100);
}

/**
 * The smallest centre-to-centre distance two Token types may sit at: both hitboxes, less the
 * overlap the Mat Tuner allows. Read live, every time: a Mat Tuner change has to take effect on the
 * very next drop.
 */
export function minGap(typeA, typeB) {
    return (hitRadiusOf(typeA) + hitRadiusOf(typeB)) * (1 - matTuning('overlapPct') / 100);
}

/** How far a refused drop may be nudged before it flies back instead. */
export function nudgeReach() {
    return matTuning('nudgeReach');
}

/**
 * Whether a Token of `typeId` centred at `point` sits **fully on the mat** — its room's circle
 * ({@link roomRadiusOf}), so nothing is ever drawn half off the edge, and what it becomes would not
 * be either.
 */
export function insideMat(typeId, point) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return false;
    const r = roomRadiusOf(typeId);
    // ⚠️ The mat's size is read LIVE: the mat can be resized while the game runs, and a spot that
    // fitted a moment ago may not now.
    return point.x >= r && point.y >= r && point.x <= matW() - r && point.y <= matH() - r;
}

/**
 * The nearest point to `point` at which a Token of `typeId` sits fully on the mat: its room's circle
 * inside every edge. Says nothing about neighbours.
 *
 * This is the first half of what a shrinking mat does to a stranded Token (`MatResize`): pull it
 * back inside the edge, then ask {@link findSpot} from there where it can actually stand. Rounded to
 * whole mat units.
 */
export function clampInside(typeId, point) {
    const at = clampToMat(point, roomRadiusOf(typeId));
    return { x: Math.round(at.x), y: Math.round(at.y) };
}

/** Whether a Token type carries any `Cannot` rule at all. */
function hasCannot(typeId) {
    return statementsWith(getTokenType(typeId), KEYWORD.CANNOT).length > 0;
}

/**
 * Neighbours too many to scan one by one are bucketed into square cells as wide as the widest gap
 * any of them could have (`largestGap`, already the bound used to prefilter them: no real
 * neighbour's own gap can exceed it). A neighbour closer than its own gap to `point` is therefore
 * never more than one cell away on either axis, so {@link clearOf} only has to look at the 3×3
 * cells round the candidate's own cell: same answer, far fewer comparisons. Below the threshold the
 * plain scan is already cheap, so nothing is bucketed.
 */
const BUCKET_THRESHOLD = 16;

function bucketNeighbours(neighbours, cell) {
    if (neighbours.length < BUCKET_THRESHOLD || !(cell > 0)) return null;
    // Column index → row index → bucket: a lookup builds no string, and every integer index is its
    // own key, so no two cells can collide.
    const cells = new Map();
    for (const n of neighbours) {
        const ix = Math.floor(n.x / cell);
        const iy = Math.floor(n.y / cell);
        let column = cells.get(ix);
        if (!column) cells.set(ix, column = new Map());
        let bucket = column.get(iy);
        if (!bucket) column.set(iy, bucket = []);
        bucket.push(n);
    }
    return cells;
}

/**
 * Everything one drop needs to know, worked out once before the search starts rather than per
 * candidate.
 *
 * A fully blocked drop tries on the order of a thousand candidate points. Doing the two expensive
 * things per candidate, scanning every Token on the mat and building `Restrictions`' projected
 * board view, would turn a crowded drop into a visible stutter. So neighbours are prefiltered once
 * to those close enough to block any candidate (`reach` + the largest gap this type can have), with
 * their gap pre-squared, and `Cannot` is gated once: if neither the Token being placed nor anything
 * within reach of the drop carries a `Cannot`, no candidate can break one, and the projected view
 * is never built at all. The ground is read once too: `ground` is null when the Token may stand on
 * every cell here, so a meadow asks nothing per candidate.
 */
function contextFor(typeId, point, { excludeId = null, plan = null, reach = nudgeReach(), siteOf = null } = {}) {
    const hit = hitRadiusOf(typeId);
    const largestHit = Math.round(LARGEST_ART_RADIUS * matTuning('hitboxPct') / 100);
    const largestGap = (hit + largestHit) * (1 - matTuning('overlapPct') / 100);

    // Anything further than this cannot reach a candidate, so it cannot block one.
    const blockSpan = reach + largestGap;
    const blockSpanSq = blockSpan * blockSpan;

    // The `Cannot` gate looks further: a rule is broken by what is NEAR a
    // candidate, and Near is its own (larger) radius.
    const cannotSpan = reach + reachRadius() + LARGEST_ART_RADIUS;
    const cannotSpanSq = cannotSpan * cannotSpan;

    // The mat edge, read once per search rather than once per candidate: `insideBounds` below uses
    // this instead of `insideMat` recomputing `roomRadiusOf`/`matW`/`matH` every time.
    const bounds = { r: roomRadiusOf(typeId), w: matW(), h: matH() };

    const neighbours = [];
    let cannotMatters = hasCannot(typeId);

    for (const other of BoardState.tokens()) {
        if (other.id === excludeId) continue;
        if (!Number.isFinite(other.x) || !Number.isFinite(other.y)) continue;
        const d2 = distanceSq(point, other);
        if (d2 <= blockSpanSq) {
            const gap = minGap(typeId, other.typeId);
            neighbours.push({ id: other.id, x: other.x, y: other.y, gapSq: gap * gap });
        }
        if (!cannotMatters && d2 <= cannotSpanSq && hasCannot(other.typeId)) cannotMatters = true;
    }

    // An enemy stepping to open space will stand at its spot within the second: nothing may take
    // that room meanwhile, or the two would end closer than their spacing.
    const steps = BoardState.stepPlans();
    if (steps?.size) {
        for (const [id, spot] of steps) {
            if (id === excludeId) continue;
            const enemy = BoardState.getTokenById(id);
            if (!enemy || distanceSq(point, spot) > blockSpanSq) continue;
            const gap = minGap(typeId, enemy.typeId);
            neighbours.push({ id, x: spot.x, y: spot.y, gapSq: gap * gap });
        }
    }

    const buckets = bucketNeighbours(neighbours, largestGap);
    // `siteOf`: a Foundation set to build stands under its build's site rules, and its own ground
    // as well when it has one (`GroundRules.siteRulesFor`).
    const siteType = siteOf || typeId;
    const ground = GroundRules.siteRulesFor(typeId, siteOf);
    const nearRules = SiteRules.nearRulesFor(siteType);
    const near = nearRules ? { ...nearRules, anchors: SiteRules.anchorsFor(nearRules, excludeId), radius: reachRadius() } : null;
    return {
        typeId, neighbours, buckets, cell: largestGap, cannotMatters, ground, near, plan, excludeId, reach, bounds,
        // `clearAt`'s neighbours round the cell it last looked in, and every cell it has looked in.
        aroundX: NaN, aroundY: NaN, around: null, aroundCache: buckets ? new Map() : null
    };
}

/** {@link insideMat}, against bounds already read once for this search. */
function insideBounds(point, { r, w, h }) {
    return point.x >= r && point.y >= r && point.x <= w - r && point.y <= h - r;
}

/** The hot inner test: `point` against the prefiltered neighbour list. */
function clearOf(point, ctx) {
    return clearAt(point.x, point.y, ctx);
}

/** {@link clearOf} on bare coordinates, so a search need not build a point per candidate. */
function clearAt(x, y, ctx) {
    if (!ctx.buckets) {
        for (const n of ctx.neighbours) {
            const dx = x - n.x;
            const dy = y - n.y;
            if (dx * dx + dy * dy < n.gapSq - EPS) return false;
        }
        return true;
    }
    // Exact (see `bucketNeighbours`): only the 3×3 cells round the candidate
    // can hold a neighbour close enough to block it.
    const cx = Math.floor(x / ctx.cell);
    const cy = Math.floor(y / ctx.cell);
    if (cx !== ctx.aroundX || cy !== ctx.aroundY) {
        ctx.around = neighboursAround(ctx, cx, cy);
        ctx.aroundX = cx;
        ctx.aroundY = cy;
    }
    for (const n of ctx.around) {
        const dx = x - n.x;
        const dy = y - n.y;
        if (dx * dx + dy * dy < n.gapSq - EPS) return false;
    }
    return true;
}

/**
 * The neighbours in the 3×3 cells round cell `(cx, cy)`, gathered once per cell and search: a ring
 * walk asks a dozen candidates in a row in the same cell, and a wide search comes back to the same
 * cells ring after ring, so this saves a dozen bucket lookups per candidate.
 */
function neighboursAround(ctx, cx, cy) {
    // Cell indices stay far inside ±2^15 on any mat, so the key never collides.
    const key = (cx + 32768) * 65536 + (cy + 32768);
    let list = ctx.aroundCache.get(key);
    if (list) return list;
    list = [];
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
        const column = ctx.buckets.get(ix);
        if (!column) continue;
        for (let iy = cy - 1; iy <= cy + 1; iy++) {
            const bucket = column.get(iy);
            if (bucket) for (const n of bucket) list.push(n);
        }
    }
    ctx.aroundCache.set(key, list);
    return list;
}

/**
 * Whether a Token of `typeId` may stand at `point`: on the mat, clear of its neighbours, on ground
 * it may stand on, near what it must stand near, and breaking no `Cannot` rule.
 *
 * @param {object} [options]
 * @param {string} [options.excludeId] a Token to ignore — itself, when moving
 * @param {object} [options.plan] what else the placement does (see `Restrictions.project`)
 */
export function isLegal(typeId, point, options = {}) {
    return legalIn(typeId, point, contextFor(typeId, point, { ...options, reach: 0 }));
}

function legalIn(typeId, point, ctx) {
    if (!insideBounds(point, ctx.bounds)) return false;
    if (!clearOf(point, ctx)) return false;
    if (ctx.ground && !GroundRules.allowsAt(ctx.ground, point.x, point.y)) return false;
    if (ctx.near && !SiteRules.nearMetAt(ctx.near.anchors, point.x, point.y, ctx.near.radius)) return false;
    if (!ctx.cannotMatters) return true;

    // ⚠️ Only reached when something in range actually carries a `Cannot`.
    // `checkPlacement` builds a whole projected board, so a drop with no
    // restriction anywhere near it must never get this far.
    const plan = { ...(ctx.plan || {}) };
    if (ctx.excludeId && plan.id == null) plan.id = ctx.excludeId;
    return Restrictions.checkPlacement(point, typeId, plan).ok === true;
}

/**
 * Searches that found nothing, remembered while nothing they read changed.
 *
 * A spawner with nowhere to land, a Foundation with no room to build and a recipe whose Token has
 * nowhere to go all ask the same failing question every tick until room appears. A search reads
 * only the board (which Tokens, where: `BoardState`'s membership counter and move journal; and the
 * spots enemies are stepping to, `BoardState.stepPlansVersion`), the Mat Tuner (any change bumps
 * `tuningGeneration`), the Token registry (`registryVersion`), the recipe pools (a Foundation's room
 * is its largest build: `recipePoolsVersion`) and the ground (`GroundRules.groundVersion`). While all of them are exactly
 * as they were, the same question has the same answer, so a remembered failure is returned without
 * searching again.
 *
 * Only failures are remembered (a success is acted on at once and changes the board), and never for
 * a search that consulted a `Cannot` rule or was given a `plan` (a projected board): those read
 * more than the above. Any change at all forgets everything, so this is exact. A move
 * anywhere forgets: a fallback search reaches far across the mat, so keying by region would rarely
 * keep anything.
 */
let tuningGeneration = 0;
let tuningWatched = false;
let failedSearches = { tokens: null, stamp: '', keys: new Set(), wholeMat: new Set(), builds: new Set() };

/**
 * Everything a search for room reads, as it is now: `{ tokens, stamp }`, the same while no Token has
 * arrived, left or moved, no enemy has started or ended a step, and the Mat Tuner (the mat's size
 * included), the Token registry, the recipe pools and the ground are as they were. A search that
 * found no room finds none again until it changes: the failure memo below.
 */
export function roomVersion() {
    if (!tuningWatched) {
        tuningWatched = true;
        onMatTuningChanged(() => { tuningGeneration++; });
    }
    const { tokens, version } = BoardState.membershipVersion();
    return { tokens, stamp: `${version}|${BoardState.moveCount()}|${tuningGeneration}|${registryVersion()}|${recipePoolsVersion()}|${GroundRules.groundVersion()}|${BoardState.stepPlansVersion()}` };
}

/**
 * The failure memo for the board as it is now, emptied if anything changed: `keys` for
 * {@link findSpot}, `wholeMat` for {@link findSpotAnywhere}'s scan, `builds` for {@link failedBuilds}.
 */
function failureMemo() {
    const { tokens, stamp } = roomVersion();
    if (failedSearches.tokens !== tokens || failedSearches.stamp !== stamp) {
        failedSearches = { tokens, stamp, keys: new Set(), wholeMat: new Set(), builds: new Set() };
    }
    return failedSearches;
}

/**
 * Builds that found no room to stand (`Foundations.hasRoomToBuild`), in the failure memo: its push
 * solver reads what {@link roomVersion} stamps and which Tokens no push may move, which follows from
 * each Token's origin (fixed for its life) and type. ⚠️ A failure may be kept only when
 * {@link cannotOnMat} is false: the push ends in `Restrictions.checkPlacement` whatever is in range.
 */
export function failedBuilds() {
    return failureMemo().builds;
}

/** Whether `typeId` or any Token on the mat carries a `Cannot` rule. */
export function cannotOnMat(typeId) {
    if (hasCannot(typeId)) return true;
    for (const t of BoardState.tokens()) {
        if (hasCannot(t.typeId)) return true;
    }
    return false;
}

/**
 * The nearest point to `point` where a Token of `typeId` may legally stand, or null when there is
 * none within nudge reach (it flies back).
 *
 * The drop point itself is tried first, so a drop with room lands exactly where it was let go and
 * reports a nudge of 0. Otherwise the search walks outward in rings `RING_STEP` apart with
 * `RING_ARC` between candidates around each ring: close enough that the spot it finds is the
 * nearest one to within a few mat units, and far fewer candidates than a finer search would need.
 *
 * Also used by `MatResize`, which clamps the point onto the smaller mat and asks this where it can
 * actually go.
 * @returns {{x: number, y: number, nudge: number}|null}
 */
export function findSpot(typeId, point, options = {}) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;

    // ⚠️ A Token whose type has no definition is placed anyway, at a 1×1's size (warn-only).
    // Refusing it here would turn a renamed CMS id from a Token that sits there doing nothing into
    // a Token that cannot be put down at all, a harder failure to recognise and not this file's
    // call to make.
    const memo = options.plan ? null : failureMemo().keys;
    const key = memo ? `${typeId}|${point.x}|${point.y}|${options.excludeId ?? ''}|${options.reach ?? ''}|${options.siteOf ?? ''}` : null;
    if (memo?.has(key)) return null;

    const ctx = contextFor(typeId, point, options);

    // No cell here this Token may stand on (a boat in a Region with no water), or nothing on the mat
    // it must stand near: no candidate can pass.
    if ((ctx.ground && ctx.ground.allowed === 0) || ctx.near?.anchors.length === 0) {
        if (memo && !ctx.cannotMatters) memo.add(key);
        return null;
    }

    // `candidatesAround`'s walk, inlined: the same candidates in the same order, each put through
    // the same five tests `legalIn` makes, on bare coordinates (`legalAt`). `whyRefused` still walks
    // the generator.
    const at = legalAt(typeId, ctx);

    if (at(point.x, point.y)) return { x: point.x, y: point.y, nudge: 0 };
    for (let d = RING_STEP; d <= ctx.reach; d += RING_STEP) {
        for (const { cos, sin } of ringTrig(d)) {
            const x = point.x + cos * d;
            const y = point.y + sin * d;
            if (at(x, y)) return { x, y, nudge: d };
        }
    }
    if (memo && !ctx.cannotMatters) memo.add(key);
    return null;
}

/**
 * The five tests `legalIn` makes (mat edge, crowding, the ground, what it must stand near, then
 * `Cannot`), on bare
 * coordinates, so a search that fails allocates nothing per candidate. A point object is made only
 * for a candidate that gets as far as `Cannot`.
 */
function legalAt(typeId, ctx) {
    const { r, w, h } = ctx.bounds;
    const ground = ctx.ground;
    const near = ctx.near;
    return (x, y) => x >= r && y >= r && x <= w - r && y <= h - r
        && clearAt(x, y, ctx)
        && (ground === null || GroundRules.allowsAt(ground, x, y))
        && (near === null || SiteRules.nearMetAt(near.anchors, x, y, near.radius))
        && (!ctx.cannotMatters || legalIn(typeId, { x, y }, ctx));
}

/**
 * Whether a Token of `typeId` may stand at `(x, y)`, for a search that tries its own candidates in
 * its own order (a fight's step to open space, `FightRoom`): the rules {@link isLegal} asks, with
 * what is near `point` read once. Exact for any candidate within `reach` of `point`; one further out
 * may be passed wrongly.
 *
 * @param {object} [options]
 * @param {string} [options.excludeId] a Token to ignore — itself, when moving
 * @param {number} [options.reach] how far from `point` the candidates lie
 * @returns {(x: number, y: number) => boolean}
 */
export function spotTester(typeId, point, { excludeId = null, reach = 0 } = {}) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return () => false;
    const ctx = contextFor(typeId, point, { excludeId, reach });
    if ((ctx.ground && ctx.ground.allowed === 0) || ctx.near?.anchors.length === 0) return () => false;
    return legalAt(typeId, ctx);
}

/** Grid spacing of the whole-mat search, in mat units. */
const ANYWHERE_STEP = 8;

/**
 * The nearest legal free spot to `point` anywhere on the mat, or null only when the whole mat has
 * no legal spot for a Token of `typeId`.
 *
 * For arrivals with no hand to fly back to and no reason to push: a Shop purchase, a Token a recipe
 * makes. Tries {@link findSpot} within nudge reach first, so an arrival with room nearby lands
 * exactly where it always did; only when that fails does it scan the whole mat.
 *
 * The scan is a coarse grid sorted nearest first, rather than {@link candidatesAround} out to the
 * mat's diagonal, which would be far more candidates; each is checked by the same {@link legalIn}
 * (mat edge, crowding, the ground, what it must stand near, `Cannot`), so a spot it returns is exactly as legal as a nudge.
 * Nothing is pushed.
 * @param {object} [options] as {@link findSpot} (`excludeId`, `plan`)
 * @returns {{x: number, y: number, nudge: number}|null}
 */
export function findSpotAnywhere(typeId, point, options = {}) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;

    const near = findSpot(typeId, point, options);
    if (near) return near;

    // ⚠️ A station whose recipe makes a boat in a Region with no water asks this every tick: with no
    // cell at all to stand on, the whole-mat scan below (some 30,000 candidates) cannot succeed.
    if (GroundRules.siteRulesFor(typeId, options.siteOf)?.allowed === 0) return null;

    // The scan's own failure goes in the failure memo by the same rules as `findSpot`'s (none with a
    // `plan`, none once a `Cannot` was in range): a station whose Token has nowhere to go asks this
    // every tick, and the scan is the dearest search there is. `options.reach` stays out of the key:
    // only `findSpot` above reads it, and it is asked afresh every time.
    const memo = options.plan ? null : failureMemo().wholeMat;
    const key = memo ? `${typeId}|${point.x}|${point.y}|${options.excludeId ?? ''}|${options.siteOf ?? ''}` : null;
    if (memo?.has(key)) return null;

    const r = roomRadiusOf(typeId);
    const w = matW();
    const h = matH();
    if (w < 2 * r || h < 2 * r) return null;

    const axis = (lo, hi) => {
        const out = [];
        for (let v = lo; v < hi; v += ANYWHERE_STEP) out.push(v);
        out.push(hi);
        return out;
    };
    const xs = axis(r, w - r);
    const ys = axis(r, h - r);

    const candidates = [];
    for (const x of xs) {
        for (const y of ys) {
            const dx = x - point.x;
            const dy = y - point.y;
            candidates.push({ x, y, d2: dx * dx + dy * dy });
        }
    }
    candidates.sort((a, b) => a.d2 - b.d2);

    // Every Token on the mat can block some candidate, so none are prefiltered away.
    const ctx = contextFor(typeId, point, { ...options, reach: Math.hypot(w, h) });
    for (const c of candidates) {
        if (legalIn(typeId, c, ctx)) return { x: c.x, y: c.y, nudge: Math.sqrt(c.d2) };
    }
    if (memo && !ctx.cannotMatters) memo.add(key);
    return null;
}

/**
 * How far an arrival that cannot push looks for free space instead, in mat units: wider than a
 * player's nudge reach, because an arrival has no hand to fly back to, but bounded, since an
 * unbounded ring search on a nearly full mat is a great many candidates.
 */
const ARRIVAL_FALLBACK_REACH = 640;

/** Relaxation passes before a push is given up as unsolvable. */
const PUSH_PASSES = 30;

/** How far past the gap a push shoves — float slack, so a pair just pushed apart is not read as overlapping again. */
const PUSH_MARGIN = 0.5;

/**
 * Where an arrival (a spawn, a transform) lands. Unlike a player's drop, an arrival may push: it
 * stands at `point` and shoves the Tokens it overlaps outward, and they shove theirs.
 *
 * Guard rails:
 * - a pushed Token stays on the mat (clamped to the edge);
 * - nothing is pushed into a spot that breaks a `Cannot` rule, or onto ground it may not stand on;
 * - an arrival aimed at ground it may not stand on does not push at all;
 * - when the push cannot be solved, the arrival lands in the nearest free space instead, and
 * nothing is pushed.
 *
 * Returns null only when there is no free space within {@link ARRIVAL_FALLBACK_REACH} either: the
 * mat is full.
 *
 * Decides only: `BoardState.applyPushes` moves the pushed Tokens.
 *
 * @param {object} [options]
 * @param {string} [options.excludeId] a Token to ignore — the one being replaced
 * @param {string[]} [options.fixedIds] Tokens that must not be pushed. Landmarks never are, named
 * here or not, nor an enemy stepping to open space (`BoardState.stepPlans`), whose spot is held too.
 * @param {boolean} [options.inPlace] the Token already stands at `point` (a transform, a build):
 * `point` is taken as it is, not rounded to whole units.
 * @returns {{x: number, y: number, pushed: {id: string, x: number, y: number}[]}|null}
 */
export function forceSpot(typeId, point, options = {}) {
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    const { excludeId = null, fixedIds = [], inPlace = false } = options;

    // ⚠️ In place, not rounded: a Token growing or regrowing on a fractional point (a planting, a
    // nudge) is tested where it stands, or one just clear of a neighbour would read as too close and hop.
    const at = inPlace ? clampToMat(point, roomRadiusOf(typeId)) : clampInside(typeId, point);
    if (isLegal(typeId, at, { excludeId })) return { x: at.x, y: at.y, pushed: [] };

    const pushed = relax(typeId, at, excludeId, new Set(fixedIds));
    if (pushed) return { x: at.x, y: at.y, pushed };

    const spot = findSpot(typeId, at, { excludeId, reach: ARRIVAL_FALLBACK_REACH });
    return spot ? { x: spot.x, y: spot.y, pushed: [] } : null;
}

/** Whether bodies `a` and a later `b` overlap by more than float slack: {@link relax}'s final check. */
function overlapsAt(a, b, factor) {
    const gap = (a.h + b.h) * factor;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    // Same axis rejection as the pass loop, before `distanceSq`.
    if (dx >= gap || dx <= -gap || dy >= gap || dy <= -gap) return false;
    return distanceSq(a, b) < gap * gap - EPS;
}

/** The position in ascending `list` of its first entry above `i` (`list.length` when none is). */
function firstAbove(list, i) {
    let lo = 0;
    let hi = list.length;
    while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (list[mid] > i) hi = mid;
        else lo = mid + 1;
    }
    return lo;
}

/**
 * What {@link relax} knows of the bodies it has touched: their indices, ascending (`touched`), and a
 * box round their points as they are now, with the largest hit radius among them, so that a body far
 * outside it is known to overlap none of them without trying each.
 */
function touchedBodies(bodies) {
    const chain = { touched: [bodies.length - 1], minX: 0, minY: 0, maxX: 0, maxY: 0, maxH: 0 };
    refitBox(chain, bodies);
    return chain;
}

/** Shrink the box back round the touched bodies' points (it only ever grows between refits). */
function refitBox(chain, bodies) {
    chain.minX = Infinity;
    chain.minY = Infinity;
    chain.maxX = -Infinity;
    chain.maxY = -Infinity;
    chain.maxH = 0;
    for (const k of chain.touched) holdInBox(chain, bodies[k]);
}

/** Grow the box to hold body `t` where it now stands. */
function holdInBox(chain, t) {
    if (t.x < chain.minX) chain.minX = t.x;
    if (t.x > chain.maxX) chain.maxX = t.x;
    if (t.y < chain.minY) chain.minY = t.y;
    if (t.y > chain.maxY) chain.maxY = t.y;
    if (t.h > chain.maxH) chain.maxH = t.h;
}

/**
 * Whether body `a` stands too far from the box for any touched body to overlap it: on some axis it is
 * further than any gap it could have with one of them (plus a unit, so float rounding cannot matter),
 * so every pair with a touched body fails the axis rejection that {@link pushPair} and
 * {@link overlapsAt} start with.
 */
function clearOfTouched(a, chain, factor) {
    const reach = (a.h + chain.maxH) * factor + 1;
    return a.x <= chain.minX - reach || a.x >= chain.maxX + reach || a.y <= chain.minY - reach || a.y >= chain.maxY + reach;
}

/**
 * One pair of {@link relax}'s loop, `bodies[i]` against a later `bodies[j]`: pushed apart when they
 * overlap and the push has touched at least one of them. True when they moved. A body pushed for
 * the first time joins `push.touched` (ascending body indices).
 */
function pushPair(bodies, i, j, newcomer, factor, chain) {
    const a = bodies[i];
    const b = bodies[j];
    if (a.fixed && b.fixed) return false;
    if (a !== newcomer && !a.pushed && b !== newcomer && !b.pushed) return false;
    const gap = (a.h + b.h) * factor;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    // Axis rejection before `hypot`: if either axis is already at or past the gap, the
    // hypot would be too, so the pair is not overlapping.
    if (dx >= gap || dx <= -gap || dy >= gap || dy <= -gap) return false;
    const d = Math.hypot(dx, dy);
    if (d * d >= gap * gap - EPS) return false;

    const push = gap - d + PUSH_MARGIN;
    const nx = d === 0 ? 1 : dx / d;
    const ny = d === 0 ? 0 : dy / d;
    const shareA = a.fixed ? 0 : (b.fixed ? 1 : 0.5);
    const shareB = 1 - shareA;
    a.x -= nx * push * shareA;
    a.y -= ny * push * shareA;
    b.x += nx * push * shareB;
    b.y += ny * push * shareB;
    if (shareA && !a.pushed) {
        a.pushed = true;
        chain.touched.splice(firstAbove(chain.touched, i), 0, i);
    }
    if (shareB && !b.pushed) {
        b.pushed = true;
        chain.touched.splice(firstAbove(chain.touched, j), 0, j);
    }
    // The newcomer never moves; any other touched body is held in the box where it now stands.
    if (a.pushed) holdInBox(chain, a);
    if (b.pushed) holdInBox(chain, b);
    return true;
}

/**
 * One row of {@link relax}'s pair loop: body `i` against every later body, in order. True when a
 * pair moved.
 *
 * A pair moves only when the push has touched one of the two, so while body `i` is untouched only the
 * touched bodies after it are tried, and none at all when it stands clear of their box: the same
 * pairs in the same order that act, without walking the whole mat for each of them. Should one of
 * them push it, the rest of its row is tried in full. On a packed mat a push that cannot be solved
 * runs all its passes, and this is what keeps that cheap.
 *
 * ⚠️ Its own function on purpose: nested inside `relax`, this loop was compiled on-stack and V8 threw
 * that code away each time the loop ended, dozens of times a process, so a push's time swung by a
 * factor of two from run to run.
 */
function pushApartFrom(bodies, i, newcomer, factor, chain) {
    const a = bodies[i];
    let moved = false;
    let j = i + 1;
    if (a !== newcomer && !a.pushed) {
        if (clearOfTouched(a, chain, factor)) return false;
        const touched = chain.touched;
        for (let k = firstAbove(touched, i); k < touched.length; k++) {
            j = touched[k];
            if (pushPair(bodies, i, j, newcomer, factor, chain)) moved = true;
            // Only this pair can have touched body `i` (no other body moved), so `touched` from
            // here on is as it was, bar `i` itself.
            if (a.pushed) break;
        }
        if (!a.pushed) return moved;
        j++;
    }
    for (; j < bodies.length; j++) {
        if (pushPair(bodies, i, j, newcomer, factor, chain)) moved = true;
    }
    return moved;
}

/**
 * Push everything overlapping a newcomer at `at` outward until nothing
 * overlaps, or null when that cannot be done legally.
 *
 * Pairwise relaxation: each overlapping pair is pushed apart along the line
 * between their centres — all of it onto the free one when the other is fixed
 * (the newcomer always is), half each otherwise — then pushed Tokens are
 * clamped back onto the mat. Positions are not rounded (see the loop).
 *
 * Only the newcomer and what it pushes, in a chain, take part: a pair neither of which this push
 * has touched is left as it is, however it overlaps (a pair a mat
 * shrink left crowded).
 */
function relax(typeId, at, excludeId, fixedIds) {
    // The newcomer stands exactly where it aims, so no push can help one aimed at ground it may not
    // stand on, or out of reach of what it must stand near.
    if (SiteRules.siteRefusal(typeId, at, { excludeId })) return null;

    // Hit radius per body, once, and the overlap factor read once for this push (`minGap`'s own
    // expression, hoisted; still read live, so a Mat Tuner change takes effect on the very next
    // push).
    const factor = 1 - matTuning('overlapPct') / 100;
    const steps = BoardState.stepPlans();
    const stepping = steps?.size ? steps : null;
    const bodies = BoardState.tokens()
        .filter(t => t.id !== excludeId && Number.isFinite(t.x) && Number.isFinite(t.y))
        .map(t => ({
            id: t.id, typeId: t.typeId, x: t.x, y: t.y, x0: t.x, y0: t.y,
            h: hitRadiusOf(t.typeId), fixed: fixedIds.has(t.id) || isLandmarkType(t.typeId) || !!stepping?.has(t.id)
        }));
    // A stepping enemy holds where it stands and the spot it walks to: a fixed body at each.
    if (stepping) {
        for (const [id, spot] of stepping) {
            const enemy = id === excludeId ? null : BoardState.getTokenById(id);
            if (!enemy) continue;
            bodies.push({ id: null, typeId: enemy.typeId, x: spot.x, y: spot.y, x0: spot.x, y0: spot.y, h: hitRadiusOf(enemy.typeId), fixed: true });
        }
    }
    const newcomer = { id: null, typeId, x: at.x, y: at.y, h: hitRadiusOf(typeId), fixed: true };
    bodies.push(newcomer);

    // The newcomer and a fixed Token never move, so a newcomer that already overlaps one overlaps it
    // after every pass too and the check at the end refuses the push: refused here without the
    // passes, the same answer. On a packed mat that is most spawns with nowhere to go.
    for (let i = 0; i < bodies.length - 1; i++) {
        if (bodies[i].fixed && overlapsAt(bodies[i], newcomer, factor)) return null;
    }

    // The bodies this push has touched: the newcomer (last), then every one it pushes, in a chain.
    const chain = touchedBodies(bodies);
    for (let pass = 0; pass < PUSH_PASSES; pass++) {
        let moved = false;
        refitBox(chain, bodies);
        for (let i = 0; i < bodies.length; i++) {
            if (pushApartFrom(bodies, i, newcomer, factor, chain)) moved = true;
        }
        // ⚠️ Only Tokens this push has touched, and WITHOUT rounding. Rounding makes pushed Tokens
        // jitter by half a unit every pass so a packed block never settles, and rounding once at
        // the end shrinks a 61.25 u gap. Points stay fractional, as the ones `findSpot` returns
        // already are.
        for (const k of chain.touched) {
            const t = bodies[k];
            if (t.fixed || !t.pushed) continue;
            const c = clampToMat(t, roomRadiusOf(t.typeId));
            t.x = c.x;
            t.y = c.y;
        }
        if (!moved) break;
    }

    // Every pair the push is answerable for must now be clear: the newcomer's, and every moved
    // Token's (`chain.touched`). Two Tokens that were already overlapping before (a mat shrink can
    // leave them so) are not this push's business; counting them would make every push on that mat
    // fail. So an untouched body is checked only against the touched ones after it.
    refitBox(chain, bodies);
    const touched = chain.touched;
    for (let i = 0; i < bodies.length; i++) {
        const a = bodies[i];
        if (a === newcomer || a.pushed) {
            for (let j = i + 1; j < bodies.length; j++) {
                if (overlapsAt(a, bodies[j], factor)) return null;
            }
        } else if (!clearOfTouched(a, chain, factor)) {
            for (let k = firstAbove(touched, i); k < touched.length; k++) {
                if (overlapsAt(a, bodies[touched[k]], factor)) return null;
            }
        }
    }

    const shoved = bodies.filter(t => t.id != null && t.pushed && (t.x !== t.x0 || t.y !== t.y0));

    // ⚠️ A push is a pushed Token's next move, so the ground has its say: a push that would carry
    // one onto a cell it may not stand on (a hut into the sea, a boat up the beach) is not a push.
    for (const t of shoved) {
        if (!GroundRules.mayStandAt(t.typeId, t)) return null;
    }

    const moved = shoved.map(t => ({ id: t.id, x: t.x, y: t.y }));

    // One check on the board as it would be — the newcomer down and every
    // pushed Token at its new point — so a push that carries a Token next to
    // something it Cannot be near is caught wherever that happens. A push is
    // rare (spawns, transforms and builds), so the projected board is affordable here.
    const plan = { move: moved };
    if (excludeId) plan.id = excludeId;
    if (!Restrictions.checkPlacement(at, typeId, plan).ok) return null;

    return moved;
}

/**
 * A ring's unit offsets, `{ cos, sin }` per candidate, worked out once per ring distance and
 * reused. A ring's shape depends only on `d` (and the fixed `RING_ARC`), never on the drop point,
 * so it is identical on every search and safe to cache for the module's lifetime.
 */
const ringTrigCache = new Map();

function ringTrig(d) {
    let table = ringTrigCache.get(d);
    if (!table) {
        const count = Math.ceil(2 * Math.PI * d / RING_ARC);
        table = new Array(count);
        for (let i = 0; i < count; i++) {
            const angle = (i / count) * Math.PI * 2;
            table[i] = { cos: Math.cos(angle), sin: Math.sin(angle) };
        }
        ringTrigCache.set(d, table);
    }
    return table;
}

/**
 * The points a drop is willing to consider, nearest first: the drop point
 * itself, then rings outward to `reach`.
 *
 * One walk, shared by the search and by the diagnosis below, so the two can
 * never disagree about which spots were even on offer.
 */
function* candidatesAround(point, reach) {
    yield { x: point.x, y: point.y, nudge: 0 };
    for (let d = RING_STEP; d <= reach; d += RING_STEP) {
        for (const { cos, sin } of ringTrig(d)) {
            yield { x: point.x + cos * d, y: point.y + sin * d, nudge: d };
        }
    }
}

/**
 * What should happen when `instance` is dropped at `point`: the one decision every drop on the mat
 * goes through. Nothing is moved here; `Placement.placeTokenAt` carries the answer out.
 *
 * A drop onto a copy of itself is no different from any other crowded drop: it lands beside the
 * copy by the ordinary nudge. Tokens never merge.
 *
 * @returns {{status: 'placed'|'nudged'|'full', x?: number, y?: number, nudge?: number, reason?: string}}
 */
export function dropAt(instance, point, options = {}) {
    const typeId = instance?.typeId;
    if (!typeId) return { status: 'full', reason: 'Not a valid Token' };
    if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) {
        return { status: 'full', reason: 'Nowhere to drop that' };
    }

    const spot = findSpot(typeId, point, options);
    if (!spot) return { status: 'full', ...whyRefused(typeId, point, options) };

    return {
        status: spot.nudge > 0 ? 'nudged' : 'placed',
        x: spot.x,
        y: spot.y,
        nudge: spot.nudge
    };
}

/** The note a drop with nowhere to go flies back with. */
export const NO_ROOM = 'No room there.';

/**
 * Why a drop found nowhere to go: run only once the search has already failed, so its cost falls on
 * the rare fly-back and never on a normal drop.
 *
 * Why this is not just No room there: a spot breaking a `Cannot` rule is simply not a spot, so a
 * Token boxed in by a restriction and one boxed in by its neighbours both come back with `findSpot`
 * returning null. They are not the same thing to a player: one is shuffle something along, the
 * other is that rule will never let this sit here. If the drop point itself was physically clear
 * and only the rule refused it, the rule's own sentence is the honest answer, and it is the message
 * `TILE_EVENT_ALERT`'s refused-drop mark was built to carry. The ground is such a rule: a boat
 * dropped on dry land comes back saying "Needs water.", not that there was no room.
 */
function whyRefused(typeId, point, options = {}) {
    const ctx = contextFor(typeId, point, options);

    // No ground rule and no restriction anywhere in range, so crowding is the only thing it can
    // have been — and this never costs an ordinary drop anything.
    if (!ctx.cannotMatters && !ctx.ground && !ctx.near) return { reason: NO_ROOM };

    const plan = { ...(options.plan || {}) };
    if (options.excludeId && plan.id == null) plan.id = options.excludeId;

    // ⚠️ The first spot that was physically fine and refused only by a rule is the honest answer,
    // not merely the drop point. A player aiming at a Token they are not allowed to sit beside hits
    // a spot that is both occupied AND against the rule; reporting on that one point alone would
    // say No room there and hide the rule. The ground is asked before `Cannot`, as the search asks.
    for (const candidate of candidatesAround(point, ctx.reach)) {
        if (!insideBounds(candidate, ctx.bounds) || !clearOf(candidate, ctx)) continue;
        if (ctx.ground && !GroundRules.allowsAt(ctx.ground, candidate.x, candidate.y)) return { reason: ctx.ground.reason };
        if (ctx.near && !SiteRules.nearMetAt(ctx.near.anchors, candidate.x, candidate.y, ctx.near.radius)) return { reason: ctx.near.reason };
        if (!ctx.cannotMatters) continue;
        const verdict = Restrictions.checkPlacement(candidate, typeId, plan);
        if (!verdict.ok) {
            return {
                reason: verdict.reason,
                violatingTypeId: verdict.violatingTypeId,
                rulesText: verdict.rulesText
            };
        }
    }
    return { reason: NO_ROOM };
}

/**
 * What a Token of `typeId` needs, when the ground here has no cell at all it may stand on (a boat
 * in a Region with no water), else null: the honest refusal for an arrival with nowhere to go.
 */
export function groundRefusal(typeId) {
    const rules = GroundRules.rulesFor(typeId);
    return rules && rules.allowed === 0 ? rules.reason : null;
}
