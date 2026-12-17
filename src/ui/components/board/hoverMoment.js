import { nameFootOf, barNameDrop } from './matMarks.js';
import { BOB_STOPS } from './lootBob.js';
import { t } from '../../../i18n/index.js';

/**
 * The hover moment's geometry and words, pure: where the speech over a Token and the name below
 * stand in its box, in mat units, and what a Token still waiting for a choice says. Everything is
 * in whole art pixels of the Token's own art (`unit` mat units each), so what stands on it stays
 * crisp.
 */

/**
 * How far a rested Token's art floats at most, in its art pixels: the loot bob's top. The speech
 * over a floating Token stands this much higher, so the art never rises into its tail.
 */
export const FLOAT_PEAK_ART_PX = Math.max(...BOB_STOPS);

/** The skill a Token works with: its work's, or the skill a Foundation builds with. */
export function tokenSkillOf(def) {
    return def?.config?.skill || def?.foundation?.skill || null;
}

/**
 * What a Token still waiting for a choice says at rest, by what it waits for (`gear`, as
 * `MatToken` builds it; `skill`, the Token's skill).
 */
export function pickWordsOf(gear, skill = null) {
    if (!gear) return null;
    if (gear.isPlanting) return t('planting.pick');
    if (gear.isFoundation) return t('hoverMoment.pick.building');
    if (gear.isField) return t('hoverMoment.pick.crop');
    if (gear.isLaboratory) return t('hoverMoment.pick.research');
    if (gear.isHideout) return t('hoverMoment.pick.target');
    if (skill === 'faith') return t('hoverMoment.pick.prayer');
    return t('hoverMoment.pick.recipe');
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
 * work bar under it, under the bar, a bar's height clear of it.
 */
export function nameTopOf({ boxPx, foot, barred = false, typeId, fit = 1, unit }) {
    if (!barred) return foot;
    return boxPx / 2 + nameFootOf(typeId, fit) + barNameDrop(fit) + 2 * unit;
}
