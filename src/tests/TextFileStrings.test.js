// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { listFiles, readSource, codeOf, SRC, setScanTimeout } from './fixtures/sourceScan.js';
import en from '../i18n/en.json';

/**
 * The words the mat and the card say live in `src/i18n/en.json`: these files read them through
 * `t()` and type none of them, so the writer can reword a line in one place.
 */
setScanTimeout();

const FILES = [
    'hoverMoment.js', 'problemMark.js', 'tokenTimers.js', 'tokenCard.js', 'TokenCard.jsx', 'HideoutCard.jsx',
    'LaboratoryCard.jsx', 'callouts.js', 'heroSpeech.js', 'BankTab.jsx', 'BankDrawer.jsx', 'SpriteLayerView.jsx'
];
const GROUPS = [
    'hoverMoment', 'problemMark', 'tokenTimers', 'tokenCard', 'tokenCardView', 'hideoutCard', 'laboratoryCard',
    'callouts', 'heroSpeech', 'bankDrawer', 'bank'
];

const sources = FILES.map(name => {
    const path = listFiles(`${SRC}/ui`, { ext: /\.jsx?$/ }).find(p => p.endsWith(`/${name}`));
    return { name, code: path ? codeOf(readSource(path)) : null };
});

const leaves = (node, prefix, out = []) => {
    if (typeof node === 'string') out.push([prefix, node]);
    else for (const [k, v] of Object.entries(node)) leaves(v, `${prefix}.${k}`, out);
    return out;
};

describe('the mat and card words are in the strings file', () => {
    it('finds every file', () => {
        expect(sources.filter(s => !s.code).map(s => s.name)).toEqual([]);
    });

    it('every key a file names is in en.json', () => {
        const known = new Set(GROUPS.flatMap(g => leaves(en[g], g).map(([key]) => key)));
        const plural = (key) => key.replace(/\.(one|other)$/, '');
        const keys = new Set([...known].map(plural));
        const shape = new RegExp('[\'"`]((?:' + GROUPS.join('|') + ')\\.[\\w.]+)[\'"`]', 'g');
        const missing = [];
        for (const { name, code } of sources) {
            for (const m of code.matchAll(shape)) if (!keys.has(m[1])) missing.push(`${name}: ${m[1]}`);
        }
        expect(missing).toEqual([]);
    });

    it('none of the moved words is typed in these files again', () => {
        const typed = [];
        const chunks = GROUPS.flatMap(g => leaves(en[g], g))
            .flatMap(([key, text]) => text.split(/\{\w+\}/).map(chunk => [key, chunk.trim()]))
            .filter(([, chunk]) => chunk.length >= 12);
        for (const { name, code } of sources) {
            for (const [key, chunk] of chunks) if (code.includes(chunk)) typed.push(`${name}: ${chunk} (${key})`);
        }
        expect(typed).toEqual([]);
    });
});
