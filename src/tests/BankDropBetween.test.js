import { describe, it, expect } from 'vitest';
import { dropIndexAt } from '../ui/components/drawer/bankDropIndex.js';

// ⭐ An item dropped between two Bank tiles lands between them, not at the tab's end: the pointer
// decides the place, in rows as the tiles are laid.

// Three tiles a row, 96 px tiles with 12 px gaps: tiles 0..5 in two rows.
const SIZE = 96;
const GAP = 12;
const rects = Array.from({ length: 6 }, (_, i) => {
    const left = (i % 3) * (SIZE + GAP);
    const top = Math.floor(i / 3) * (SIZE + GAP);
    return { left, top, right: left + SIZE, bottom: top + SIZE };
});

describe('where a drop between tiles lands', () => {
    it('in the gap between the second and third tiles: between them', () => {
        expect(dropIndexAt(rects, { x: SIZE * 2 + GAP + GAP / 2, y: 40 })).toBe(2);
    });

    it('before the first tile of a row, and after a row\'s last', () => {
        expect(dropIndexAt(rects, { x: 2, y: 40 })).toBe(0);
        expect(dropIndexAt(rects, { x: 2, y: SIZE + GAP + 40 })).toBe(3);
        expect(dropIndexAt(rects, { x: 3 * (SIZE + GAP) + 20, y: 40 })).toBe(3);
    });

    it('a tile\'s left half is before it, its right half after it', () => {
        expect(dropIndexAt(rects, { x: SIZE + GAP + 10, y: SIZE + GAP + 40 })).toBe(4);
        expect(dropIndexAt(rects, { x: SIZE + GAP + SIZE - 10, y: SIZE + GAP + 40 })).toBe(5);
    });

    it('in the gap under a row: the next row\'s start', () => {
        expect(dropIndexAt(rects, { x: 150, y: SIZE + GAP / 2 })).toBe(3);
    });

    it('below every row, or with no pointer: the end', () => {
        expect(dropIndexAt(rects, { x: 10, y: 1000 })).toBe(6);
        expect(dropIndexAt(rects, null)).toBe(6);
        expect(dropIndexAt([], { x: 0, y: 0 })).toBe(0);
    });
});
