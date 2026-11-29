import { nameFootOf, barNameDrop } from './matMarks.js';

/**
 * The hover moment's geometry, pure: where the lifted art, its footprint, the badge frame and the
 * name below stand in a Token's box, in mat units. Everything is in whole art pixels of the Token's
 * own art (`unit` mat units each), so the art and what stands on it stay crisp.
 */

/** How far a rested Token's art rises, in its art pixels. */
export const LIFT_ART_PX = 4;

/**
 * Where the footprint left on the ground starts, as a share of the art's rows from its top: the
 * bottom part of the silhouette, its foot, squashed onto the ground.
 */
export const FOOTPRINT_FROM = 0.78;

/** How dark the footprint is. */
export const FOOTPRINT_OPACITY = 0.4;

/** The badges in the frame, top to bottom: the owner's vertical badge bar. */
export const STRIP_FLOW = 'flex-col';

/** A badge (the gear, a skill icon) in the Token's art pixels. */
export const BADGE_ART_PX = 16;

/** The gap between the frame's rows, in the Token's art pixels. */
export const STRIP_GAP_ART_PX = 2;

/** How far a frame with no tail stands off the art's top edge, in plate pixels. */
export const STRIP_LIFT_PLATE_PX = 2;

/** The skill a Token's badge shows: its work's, or the skill a Foundation builds with. */
export function stripSkillOf(def) {
    return def?.config?.skill || def?.foundation?.skill || null;
}

/**
 * The art's drawn edges in its box: its first and last opaque rows (`bounds`, `opaqueBoundsOf`'s
 * fractions; the art's whole box while they are not known), in mat units from the box's top.
 */
export function drawnEdges({ boxPx, artPx, unit, bounds = null }) {
    const rows = Math.max(1, Math.round(artPx / unit));
    const boxTop = (boxPx - artPx) / 2;
    const top = bounds ? Math.round(bounds.top * rows) : 0;
    const foot = bounds ? Math.round(bounds.bottom * rows) : rows;
    return { top: boxTop + top * unit, foot: boxTop + foot * unit, boxTop, rows };
}

/**
 * Where the name's top stands in the box, in mat units: under the art's drawn foot; a Token with a
 * work bar under it, under the bar, a strip's height clear of it.
 */
export function nameTopOf({ boxPx, foot, barred = false, typeId, fit = 1, unit }) {
    if (!barred) return foot;
    return boxPx / 2 + nameFootOf(typeId, fit) + barNameDrop(fit) + 2 * unit;
}
