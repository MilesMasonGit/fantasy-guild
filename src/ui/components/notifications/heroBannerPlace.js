/**
 * Where each hero's banners stand over the mat, pure: a column centred above its hero, nudged in
 * from the sides so no banner is ever cut off, and lifted above a neighbour's column it would
 * otherwise cover.
 */

/** A hero banner's width: narrower than the top-centre ones, so neighbours' columns overlap less. */
export const HERO_BANNER_WIDTH_PX = 320;
/** The least room kept between a column and the side of the screen. */
export const HERO_BANNER_EDGE_PX = 8;
/** The room between a column and what it stands on (the hero's name, bubbles or another column). */
export const HERO_BANNER_GAP_PX = 6;

/**
 * @param {{heroId: string, centreX: number, baseline: number, height: number}[]} columns
 *   `centreX` the hero's middle across the layer, `baseline` how far above the layer's foot the
 *   hero's own things end (the column's lowest place), `height` the column's
 * @param {{boxWidth: number, width?: number, edge?: number, gap?: number}} box
 * @returns {Map<string, {left: number, bottom: number, height: number}>} whole pixels
 */
export function placeHeroColumns(columns, { boxWidth, width = HERO_BANNER_WIDTH_PX, edge = HERO_BANNER_EDGE_PX, gap = HERO_BANNER_GAP_PX }) {
    const out = new Map();
    const placed = [];
    const sorted = [...columns].sort((a, b) => a.centreX - b.centreX || String(a.heroId).localeCompare(String(b.heroId)));
    for (const col of sorted) {
        const left = nudgedLeft(col.centreX, width, boxWidth, edge);
        const height = Math.max(0, Math.round(col.height));
        let bottom = Math.max(0, Math.round(col.baseline));
        // Lift over every column it would cover, until it covers none.
        for (let moved = true; moved;) {
            moved = false;
            for (const p of placed) {
                const across = left < p.left + width && p.left < left + width;
                const upDown = bottom < p.bottom + p.height + gap && p.bottom < bottom + height + gap;
                if (across && upDown) {
                    bottom = p.bottom + p.height + gap;
                    moved = true;
                }
            }
        }
        const place = { left, bottom, height };
        placed.push(place);
        out.set(col.heroId, place);
    }
    return out;
}

/** A column's left edge: centred on `centreX`, then kept `edge` inside the box's sides. */
export function nudgedLeft(centreX, width, boxWidth, edge = HERO_BANNER_EDGE_PX) {
    const centred = Math.round(centreX - width / 2);
    const max = boxWidth - width - edge;
    if (max < edge) return Math.max(0, Math.floor((boxWidth - width) / 2));
    return Math.min(max, Math.max(edge, centred));
}

/** Whether two placings say the same. */
export function samePlaces(a, b) {
    if (a.size !== b.size) return false;
    for (const [id, p] of a) {
        const q = b.get(id);
        if (!q || q.left !== p.left || q.bottom !== p.bottom || q.height !== p.height) return false;
    }
    return true;
}
