import { describe, it, expect } from 'vitest';
import { formatCompact } from '../utils/Formatters.js';
import { DEFAULT_MAX_STACK } from '../config/registries/itemRegistry.js';

// Economic values are authored and tuned freely, so the display and
// storage layers must cope with whatever the designer writes rather than
// assuming a range.

describe('formatCompact — the suffix ladder', () => {
    it('leaves small numbers alone', () => {
        expect(formatCompact(0)).toBe('0');
        expect(formatCompact(999)).toBe('999');
    });

    it('covers the familiar rungs', () => {
        expect(formatCompact(1_500)).toBe('1.5k');
        expect(formatCompact(2_400_000)).toBe('2.4m');
        expect(formatCompact(7_000_000_000)).toBe('7b');
        expect(formatCompact(1.2e12)).toBe('1.2t');
    });

    it('keeps going past a trillion', () => {
        // The old ladder stopped at 't' and printed raw digits above it — a
        // 16-digit wall of numbers in the UI.
        expect(formatCompact(3.4e15)).toBe('3.4qa');
        expect(formatCompact(5e18)).toBe('5qi');
        expect(formatCompact(1.1e21)).toBe('1.1sx');
        expect(formatCompact(9e33)).toBe('9dc');
    });

    it('falls back to exponential rather than printing 40 digits', () => {
        expect(formatCompact(5e40)).toMatch(/e\+?40/);
    });

    it('handles negatives and infinities without crashing', () => {
        expect(formatCompact(-2500)).toBe('-2.5k');
        expect(formatCompact(Infinity)).toBe('0');
        expect(formatCompact(NaN)).toBe('0');
    });
});

describe('Precision ceiling (W-7)', () => {
    it('keeps the stack ceiling well inside the exact range', () => {
        // Room for the sums and multiplications layered on top of a full stack.
        expect(DEFAULT_MAX_STACK).toBeGreaterThan(1e9);
        expect(DEFAULT_MAX_STACK * 1000).toBeLessThan(Number.MAX_SAFE_INTEGER);
    });
});
