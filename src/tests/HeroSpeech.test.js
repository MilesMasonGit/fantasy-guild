import { describe, it, expect } from 'vitest';
import { addMoment, liveMoments, stackOf, momentText, MAX_BUBBLES, MOMENT_TTL_MS, speaksMoment, MOMENT_SPOKEN, splitNumbers } from '../ui/components/board/heroSpeech.js';

describe('A hero’s stack of speech bubbles', () => {
    it('keeps a moment until its time is up, then lets it go', () => {
        const list = addMoment([], { key: 'a', text: 'A' }, 1000);
        expect(liveMoments(list, 1000 + MOMENT_TTL_MS - 1)).toHaveLength(1);
        expect(liveMoments(list, 1000 + MOMENT_TTL_MS)).toHaveLength(0);
    });

    it('replaces a repeat of the same moment instead of stacking it', () => {
        let list = addMoment([], { key: 'level:Mining', text: 'Mining is now level 2.' }, 0);
        list = addMoment(list, { key: 'level:Mining', text: 'Mining is now level 3.' }, 100);
        expect(list.map(m => m.text)).toEqual(['Mining is now level 3.']);
    });

    it('puts the newest moment nearest the head', () => {
        let list = addMoment([], { key: 'a', text: 'A' }, 0);
        list = addMoment(list, { key: 'b', text: 'B' }, 1);
        expect(stackOf(list, 2).map(b => b.text)).toEqual(['A', 'B']);
    });

    it('never shows more than three: the oldest moment gives way', () => {
        let list = [];
        ['a', 'b', 'c', 'd'].forEach((k, i) => { list = addMoment(list, { key: k, text: k }, i); });
        const stack = stackOf(list, 10);
        expect(stack).toHaveLength(MAX_BUBBLES);
        expect(stack.map(b => b.text)).toEqual(['b', 'c', 'd']);
        expect(stack.every(b => b.kind === 'moment')).toBe(true);
    });

    it('has no stack when there is nothing to say', () => {
        expect(stackOf([], 0)).toEqual([]);
    });

    it('words the moments plainly', () => {
        expect(momentText.arrived('Campfire')).toBe('Working at Campfire.');
        expect(momentText.idle()).toBe('Nothing to work here.');
        expect(momentText.beaten('Goblin')).toBe('Goblin Defeated');
        expect(momentText.waiting('Goblin')).toBe('Waiting for Goblin.');
    });

    it('says only unusual moments: arriving at a job is routine and silent (FB-21)', () => {
        expect(speaksMoment('arrived')).toBe(false);
        expect(speaksMoment('idle')).toBe(true);
        // A level-up is not a spoken line any more: it floats as an icon and number.
        expect(speaksMoment('levelUp')).toBe(false);
        expect(momentText.levelUp).toBeUndefined();
        expect(speaksMoment('depleted')).toBe(false);
        expect(speaksMoment('gearBroke')).toBe(false);
        expect(speaksMoment('something_new')).toBe(false);
        expect(Object.keys(MOMENT_SPOKEN).sort()).toEqual(Object.keys(momentText).sort());
    });
});

describe('bubble numbers', () => {
    it('cuts a level-up line into words and numbers, the merged count as one number', () => {
        expect(splitNumbers('LVL UP! 50 Melee! (+49)')).toEqual([
            { text: 'LVL UP! ', num: false },
            { text: '50', num: true },
            { text: ' Melee! ', num: false },
            { text: '(+49)', num: true }
        ]);
        expect(splitNumbers('Nothing to work here.')).toEqual([{ text: 'Nothing to work here.', num: false }]);
    });
});

describe('the hero speech words live in the strings file', () => {
    it('Defeated and Waiting for are read from en.json, their text kept', async () => {
        const { setLanguage, registerLanguage } = await import('../i18n/index.js');
        const en = (await import('../i18n/en.json')).default;
        expect(en.heroSpeech).toMatchObject({ beaten: '{enemy} Defeated', waiting: 'Waiting for {enemy}.' });
        registerLanguage('xx', { ...en, heroSpeech: { beaten: 'B {enemy}', waiting: 'W {enemy}' } });
        try {
            setLanguage('xx');
            expect(momentText.beaten('Goblin')).toBe('B Goblin');
            expect(momentText.waiting('Goblin')).toBe('W Goblin');
        } finally {
            setLanguage('en');
        }
        expect(momentText.beaten('Goblin')).toBe('Goblin Defeated');
        expect(momentText.waiting('Goblin')).toBe('Waiting for Goblin.');
    });
});
