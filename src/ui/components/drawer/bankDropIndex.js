/**
 * Where a drop at `point` lands among the Bank's tiles, laid in rows: the index, in the order of
 * `rects` (`{ left, top, right, bottom }`, reading order), that the dropped item takes. In a row it
 * goes before the first tile whose middle is right of the point, past a row's last tile after it,
 * in the gap under a row at the next row's start, and below every row at the end.
 */
export function dropIndexAt(rects, point) {
    if (!point) return rects.length;
    for (let i = 0; i < rects.length; i++) {
        const r = rects[i];
        if (point.y < r.top) return i;
        if (point.y <= r.bottom && point.x < (r.left + r.right) / 2) return i;
    }
    return rects.length;
}
