
import { ART_PX } from '../../../config/matGeometry.js';
import { boardDeviceSteps } from '../base/TokenSprite.jsx';
import { devicePixelRatioNow } from '../../utils/devicePixel.js';

/**
 * The horizontal hero dock is a strip under the mat with the heroes standing in it. Each hero is drawn
 * at the mat's own art size, idling, with the strip's bottom edge cutting them off at the
 * waist: only the top half of the sprite frame shows. Name and health bar float above the
 * head. Everything here is plain numbers and predicates so the tests can pin them without
 * rendering anything.
 */

/** The strip's height in screen px. Fixed: a height that followed the art size would change the mat's fit and could oscillate. */
export const DOCK_STRIP_PX = 64;

/**
 * A hero's slot at full width, and the narrowest it shrinks to on a small window. This is the
 * bar's spacing: change it here to spread the heroes. Sized so eight heroes (the owner's planned
 * roster cap) fit the bar at the usual window width (at most 175), each with room for a level-up
 * bubble that never reaches a neighbour.
 * ⚠️ Spacing is the slot's width, not a gap between slots: every pixel of the row stays a hero
 * to drop on, so a reorder never lands in a dead strip.
 */
export const DOCK_SLOT_PX = 160;
export const DOCK_SLOT_MIN_PX = 56;

/** The size of a hero's name on the bar: one of the kit's text sizes (UI_STYLE, "Text sizes"). */
export const DOCK_NAME_TEXT_CLASS = 'ui-text-title';

/** Gap between the top of the sprite frame and the bottom of the name/HP block. */
export const DOCK_LABEL_GAP_PX = 2;

/** The name and HP bar's height plus a small gap, so a bubble's tail stops clear of them. */
export const DOCK_LABEL_PX = 46;

/** The Hero drawer's padding above its blocks, in screen px (the skill panel stands clear of it). */
export const HERO_DRAWER_PAD_TOP_PX = 8;

/**
 * How far the names and HP bars stand above the strip's top edge, in screen px: what a panel
 * rising from behind the bar (the Shop) keeps clear at its foot.
 */
export function dockLabelOverhangPx(artPx) {
    return Math.max(0, artPx / 2 + DOCK_LABEL_GAP_PX + DOCK_LABEL_PX - DOCK_STRIP_PX);
}

/**
 * The hero's art size in screen px: the same whole multiple of `ART_PX` the mat lands its
 * heroes on at this fit (`boardArtSteps`), so a hero in the dock is exactly as big as the same
 * hero standing on the mat.
 */
export function dockArtPx(fit = 1, ratio = devicePixelRatioNow()) {
    // Never below two whole steps (128 px): at a small mat fit the heroes shrank to 64 px and
    // only a 32 px sliver of each head showed above the strip's edge. Heroes are shown full
    // size. Whole device pixels a texel, so at 125 % too.
    return (ART_PX * Math.max(2, boardDeviceSteps(fit, ratio))) / ratio;
}

/**
 * How far the art sits below its resting place, in screen px (positive = down): 0, lifted by
 * `lift` while hovered. The name and HP bar never use this: they stay at one height for every
 * hero. Every hero is on the mat, so none sinks or darkens.
 */
export function dockArtOffset(artPx, { hovered = false } = {}) {
    const lift = Math.round(artPx * 0.08);
    return hovered ? -lift : 0;
}

/** HP as a whole percent, 0–100. */
export function hpPercent(hp) {
    const cur = Math.max(0, Number(hp?.current) || 0);
    const max = Math.max(1, Number(hp?.max) || 100);
    return Math.min(100, Math.round((cur / max) * 100));
}

/** The hero's HP bar on the roster: wide enough for its numbers, never wider than a narrow slot. */
export const DOCK_HP_BAR_PX = 88;
export const DOCK_HP_BAR_HEIGHT_PX = 14;
