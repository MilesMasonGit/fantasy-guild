import { describe, it, expect } from 'vitest';
import { countdownText, elapsedText, lengthText, countdownWords, lengthWords } from '../utils/Formatters.js';

const S = 1000;
const M = 60 * S;
const H = 60 * M;
const D = 24 * H;

// One row per case in the owner's rule (docs/active/audit/topic_time_display.md, "The rule").
describe('a live countdown: whole seconds rounded up, zero parts kept', () => {
    it.each([
        ['34s', 34 * S],
        ['34s', 33.2 * S],
        ['1s', 1],
        ['1s', 0.4 * S],
        ['0s', 0],
        ['0s', -5],
        ['0s', null],
        ['59s', 59 * S],
        ['1m 0s', 59.2 * S],
        ['4m 57s', 4 * M + 56.1 * S],
        ['5m 0s', 5 * M],
        ['4m 59s', 4 * M + 59 * S],
        ['59m 59s', H - S],
        ['1h 0m', H - 0.5 * S],
        ['1h 0m', H],
        ['1h 15m', H + 15 * M],
        ['1h 15m', H + 14 * M + 1 * S],
        ['23h 59m', D - M],
        ['1d 0h', D - 30 * S],
        ['1d 0h', D],
        ['1d 4h', D + 3 * H + 10 * M],
        ['3d 7h', 3 * D + 7 * H]
    ])('reads %s', (text, ms) => {
        expect(countdownText(ms)).toBe(text);
    });
});

describe('a fixed length: one decimal under a minute, zero parts dropped', () => {
    it.each([
        ['2.5s', 2.5 * S],
        ['4s', 4 * S],
        ['4s', 4.04 * S],
        ['10.8s', 10.8 * S],
        ['2.4s', 2.4 * S],
        ['0.5s', 500],
        ['0s', 0],
        ['59.9s', 59.9 * S],
        ['1m', 59.96 * S],
        ['1m 5s', 65 * S],
        ['8m', 8 * M],
        ['10m', 10 * M],
        ['1h', H],
        ['1h 15m', H + 15 * M],
        ['1h', H + 20 * S],
        ['1d 0h', D],
        ['3d 7h', 3 * D + 7 * H]
    ])('reads %s', (text, ms) => {
        expect(lengthText(ms)).toBe(text);
    });

    it('reads like the timer it starts: grows for 8m, then 8m 0s ticking', () => {
        expect(lengthText(8 * M)).toBe('8m');
        expect(countdownText(8 * M)).toBe('8m 0s');
    });
});

describe('counting up: rounded down like a stopwatch', () => {
    it.each([
        ['12s', 12.9 * S],
        ['0s', 0.9 * S],
        ['42s', 42 * S],
        ['59s', 59.99 * S],
        ['1m 0s', M],
        ['1m 5s', 65.7 * S],
        ['59m 59s', H - 1],
        ['2h 5m', 2 * H + 5 * M + 59 * S],
        ['1h 0m', H],
        ['23h 59m', D - 1],
        ['1d 0h', D],
        ['1d 4h', D + 4 * H + 59 * M]
    ])('reads %s', (text, ms) => {
        expect(elapsedText(ms)).toBe(text);
    });
});

describe('in a sentence: the terms guide, units after a space, zero parts dropped', () => {
    it.each([
        ['34 s', 34 * S],
        ['9 s', 8.1 * S],
        ['1 s', 1],
        ['0 s', 0],
        ['1 min', 59.2 * S],
        ['4 min 57 s', 4 * M + 56.1 * S],
        ['5 min', 5 * M],
        ['1 h', H],
        ['1 h 15 min', H + 15 * M],
        ['1 d', D],
        ['1 d 4 h', D + 3 * H + 10 * M]
    ])('a countdown reads %s', (text, ms) => {
        expect(countdownWords(ms)).toBe(text);
    });

    it.each([
        ['2.5 s', 2.5 * S],
        ['0.5 s', 500],
        ['9.9 s', 9.9 * S],
        ['4 s', 4 * S],
        ['54 s', 54 * S],
        ['2 min', 2 * M],
        ['1 min 30 s', 90 * S],
        ['1 h', H],
        ['1 h 15 min', H + 15 * M],
        ['3 d 7 h', 3 * D + 7 * H]
    ])('a length reads %s', (text, ms) => {
        expect(lengthWords(ms)).toBe(text);
    });

    it('never the compact spelling', () => {
        for (const ms of [500, 34 * S, 4 * M + 57 * S, 2 * H]) {
            for (const write of [countdownWords, lengthWords]) expect(write(ms)).not.toMatch(/\d[smhd]\b/);
        }
    });
});

describe('no clock is left in the game\'s code', () => {
    it('no source file writes a clock (m:ss) or keeps a clock writer', async () => {
        const fs = await import('fs');
        const path = await import('path');
        const root = path.resolve(__dirname, '..');
        const files = [];
        const walk = (dir) => {
            for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
                const at = path.join(dir, e.name);
                if (e.isDirectory()) { if (e.name !== 'tests') walk(at); } else if (/\.(js|jsx)$/.test(e.name)) files.push(at);
            }
        };
        walk(root);
        expect(files.length).toBeGreaterThan(100);
        const clockish = [
            /\bclockText\b/,
            // `${m}:${s}` with a padded seconds part: a clock's spelling.
            /\}:\$\{[^}]*padStart\(2/,
            /:\$\{String\([^)]*%\s*60\)/
        ];
        const found = [];
        for (const f of files) {
            const text = fs.readFileSync(f, 'utf8');
            for (const re of clockish) if (re.test(text)) found.push(`${path.relative(root, f)}: ${re}`);
        }
        expect(found).toEqual([]);
        const strings = fs.readFileSync(path.join(root, 'i18n', 'en.json'), 'utf8');
        expect(strings).not.toMatch(/\{\w+\}:\{\w+\}/);
    });
});

describe('no clock is left in player text', () => {
    it('no writer ever writes m:ss', () => {
        const samples = [0, 999, 34 * S, 4 * M + 57 * S, 75 * M, H + 4 * M + 5 * S, 2 * D];
        for (const ms of samples) {
            for (const write of [countdownText, elapsedText, lengthText, countdownWords, lengthWords]) expect(write(ms)).not.toMatch(/\d:\d/);
        }
    });
});
