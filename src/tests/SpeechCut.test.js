// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { sourceCode, setScanTimeout } from './fixtures/sourceScan.js';
import en from '../i18n/en.json';

/**
 * The mat talks less: the speech bubbles the owner cut are gone with their words and the code that
 * said them, and the ones kept read as ruled. The full list is `docs/reference/speech_bubble_lines.md`.
 */
setScanTimeout();

const at = (path) => path.split('.').reduce((node, k) => node?.[k], en);
const code = sourceCode();
const fileCode = (name) => code.find(f => f.file.endsWith(`/${name}`))?.code ?? null;

/** Every line cut, by its strings-file key. */
const CUT_KEYS = [
    'heroSpeech.idleWork', 'heroSpeech.idleFight', 'heroSpeech.waiting', 'heroSpeech.beaten',
    'messages.recovered', 'messages.gearBroke', 'messages.noFishHere', 'messages.usedUp', 'messages.summonSpent',
    'crime.stole', 'crime.stoleNothing', 'crime.caught'
];

describe('the cut speech bubbles are gone', () => {
    it('their words are out of the strings file', () => {
        expect(CUT_KEYS.filter(key => at(key) !== undefined)).toEqual([]);
        expect(en.crime).toBeUndefined();
    });

    it('no game code names their words', () => {
        const named = [];
        for (const { file, code: text } of code) {
            for (const key of CUT_KEYS) if (text.includes(`'${key}'`) || text.includes(`"${key}"`)) named.push(`${file}: ${key}`);
        }
        expect(named).toEqual([]);
    });

    it('the code that said them is gone', () => {
        const heroLayer = fileCode('HeroBubbleLayer.jsx');
        const calloutLayer = fileCode('CalloutLayer.jsx');
        const needs = fileCode('heroNeeds.js');
        const speech = fileCode('heroSpeech.js');
        const callouts = fileCode('callouts.js');
        for (const text of [heroLayer, calloutLayer, needs, speech, callouts]) expect(text).not.toBeNull();
        // A hero: going idle, waiting, a defeat, a break, a recovery, a lure with no fish.
        expect(heroLayer).not.toMatch(/GEAR_BROKE|HERO_RECOVERED|LURE_FISH_ABSENT|TOKEN_DEPLETED|idleMomentOf|wasIdleRef/);
        expect(speech).not.toMatch(/idleMomentOf|BEATEN_TTL_MS|\bbeaten\b|\bwaiting:/);
        expect(needs).not.toMatch(/gearBroke|GEAR_BROKE|recovered|RECOVERED|noFish|saysWhyStopped/);
        // The mat: a Token used up, a Summoned worker spent, a theft.
        expect(calloutLayer).not.toMatch(/TOKEN_DEPLETED|SUMMON_CHANGED|BOARD_EVENTS\.THEFT|usedUp|summonSpent|stole|caught/);
        expect(callouts).not.toMatch(/usedUp|summonSpent|stole|caught/);
    });
});

describe('the kept speech bubbles read as ruled', () => {
    it('their words', () => {
        expect(at('callouts.spawned')).toBe('Spawned {name}!');
        expect(at('callouts.demolished')).toBe('Demolished {name}');
        expect(at('callouts.refunded')).toBe('Refunded {lines}');
        expect(at('messages.exhausted')).toBe('{token} exhausted');
        expect(at('messages.became')).toBe('{token}');
        expect(at('messages.built')).toBe('{token} built');
        expect(at('messages.needsLevel')).toBe('Needs {skill} {level}');
        expect(at('fight.float.lands')).toBe('{status}!');
    });
});
