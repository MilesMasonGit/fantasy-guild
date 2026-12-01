// @vitest-environment jsdom
// The Guidebook: a click on the nav Limes with no lesson running opens the help window on the open
// screen's topic (a lesson's bubble takes the click first); topics down the left, the page on the
// right; it closes on its X and Escape.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { GUIDEBOOK_TEXT, GUIDEBOOK_TOPICS } from '../systems/quests/guidebookText.js';
import { Guidebook, GuidebookPage } from '../ui/components/limes/Guidebook.jsx';
import { NavLimes } from '../ui/components/limes/NavLimes.jsx';
import { getGuidebook, openGuidebook, resetGuidebook } from '../ui/components/limes/guidebookStore.js';
import { guidebookTopicFor, limesTipSpot, limesTipWords } from '../ui/components/limes/limesTips.js';
import { LIMES_TEXT } from '../systems/quests/limesText.js';
import { getLimes, openLimesStep, resetLimes } from '../ui/components/limes/limesStore.js';
import { getAllTokenTypes } from '../config/registries/tokenRegistry.js';

const h = React.createElement;
const q = (sel) => document.querySelector(sel);
const types = Object.values(getAllTokenTypes());

beforeEach(() => {
    GameState.initNew();
    resetLimes();
    resetGuidebook();
});
afterEach(() => {
    cleanup();
    resetLimes();
    resetGuidebook();
});

describe('which topic it opens on (pure)', () => {
    it('the open screen\'s topic; Getting started on the mat', () => {
        expect(guidebookTopicFor({ spot: 'mat' })).toBe('start');
        expect(guidebookTopicFor({ spot: 'bank' })).toBe('bank');
        expect(guidebookTopicFor({ spot: 'shop' })).toBe('making');
        expect(guidebookTopicFor({ spot: 'worldMap' })).toBe('atlas');
        expect(guidebookTopicFor({ spot: 'guildHall' })).toBe('hall');
        expect(guidebookTopicFor({ spot: 'hallStar' })).toBe('hall');
        expect(guidebookTopicFor({ spot: 'heroDrawer' })).toBe('gear');
        expect(guidebookTopicFor({ spot: 'fight' })).toBe('combat');
        expect(guidebookTopicFor({ spot: 'encyclopedia' })).toBe('encyclopedia');
        expect(guidebookTopicFor({})).toBe('start');
    });

    it('a card opens on its skill\'s page where there is one, else The mat; an enemy\'s on Combat', () => {
        const tree = types.find(d => d.config?.skill === 'forestry');
        const enemy = types.find(d => d.tokenType === 'enemy');
        expect(guidebookTopicFor(limesTipSpot({ tokenType: tree.id }))).toBe('gathering');
        expect(limesTipSpot({ tokenType: enemy.id })).toEqual({ spot: 'tokenCard', skill: 'enemy' });
        expect(guidebookTopicFor(limesTipSpot({ tokenType: enemy.id }))).toBe('combat');
        expect(guidebookTopicFor({ spot: 'tokenCard', skill: 'faith' })).toBe('mat');
        expect(guidebookTopicFor({ spot: 'tokenCard', skill: null })).toBe('mat');
    });

    it('every topic a screen or skill opens is one the book has', () => {
        const spots = ['mat', 'bank', 'shop', 'worldMap', 'guildHall', 'hallStar', 'heroDrawer', 'tokenCard', 'fight', 'encyclopedia', 'settings'];
        const skills = ['mining', 'forestry', 'fishing', 'farming', 'smithing', 'crafting', 'cooking', 'alchemy', 'construction', 'science', 'enemy'];
        for (const spot of spots) expect(GUIDEBOOK_TOPICS).toContain(guidebookTopicFor({ spot }));
        for (const skill of skills) expect(GUIDEBOOK_TOPICS).toContain(guidebookTopicFor({ spot: 'tokenCard', skill }));
    });
});

describe('the nav Limes opens it', () => {
    it('a click with no lesson running opens it on the open screen\'s topic; a lesson\'s bubble takes the click first', () => {
        const { rerender } = render(h(NavLimes, { screens: { bank: true } }));
        fireEvent.click(q('[data-limes-sprite]'));
        expect(getGuidebook()).toEqual({ open: true, topic: 'bank' });
        act(() => resetGuidebook());
        rerender(h(NavLimes, { screens: {} }));
        act(() => openLimesStep({ id: 'st', lines: ['Hello'] }));
        fireEvent.click(q('[data-limes-sprite]'));
        expect(getLimes().step.collapsed).toBe(true);
        expect(getGuidebook().open).toBe(false);
    });
});

describe('the window (drawn)', () => {
    it('topics down the left, the open one marked; a click turns the page; the X and Escape close it', () => {
        render(h(Guidebook));
        expect(q('[data-guidebook]')).toBeNull();
        act(() => openGuidebook('bank'));
        const topics = document.querySelectorAll('[data-guidebook-topic]');
        expect([...topics].map(b => b.textContent)).toEqual(GUIDEBOOK_TEXT.topics.map(t => t.title));
        expect(q('[data-guidebook-topic="bank"]').getAttribute('aria-current')).toBe('page');
        expect(q('[data-guidebook-page]').dataset.guidebookPage).toBe('bank');
        fireEvent.click(q('[data-guidebook-topic="combat"]'));
        expect(q('[data-guidebook-page]').dataset.guidebookPage).toBe('combat');
        expect(q('[data-guidebook-page] h3').textContent).toBe('Combat');
        fireEvent.click(q('[data-guidebook-close]'));
        expect(q('[data-guidebook]')).toBeNull();
        act(() => openGuidebook('nothing-like-it'));
        expect(q('[data-guidebook-page]').dataset.guidebookPage).toBe(GUIDEBOOK_TOPICS[0]);
        act(() => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
        expect(q('[data-guidebook]')).toBeNull();
    });

    it('a page draws paragraphs, bullets with sub-bullets, numbered steps and **bold** words', () => {
        render(h('div', null, h(GuidebookPage, { page: [
            { p: 'Plain and **bold** words.' },
            { list: ['One', { text: 'Two', sub: ['Two a'] }] },
            { steps: ['First', 'Second'] }
        ] })));
        expect(q('p b').textContent).toBe('bold');
        expect(document.querySelectorAll('ul li')).toHaveLength(3);
        expect(q('ol').textContent).toContain('2.Second');
    });
});

describe('the approved words (docs/active/limes_help_pages.md, draft 2)', () => {
    const pageText = (page) => JSON.stringify(page);
    const tips = () => [...Object.values(LIMES_TEXT.blurbs), ...Object.values(LIMES_TEXT.skillTips)];

    it('every topic has its page, and no writer\'s note reached the player', () => {
        expect(GUIDEBOOK_TOPICS).toHaveLength(18);
        for (const t of GUIDEBOOK_TEXT.topics) {
            expect(t.page.length, t.id).toBeGreaterThan(0);
            expect(pageText(t.page), t.id).not.toMatch(/\[check|\(lifecycle\)|brief \d|\bToken\b/);
        }
        for (const tip of tips()) expect(tip).not.toMatch(/\[check|\(lifecycle\)|\bToken\b/);
    });

    it('a skill tip for every skill with nodes or buildings, and one for every enemy', () => {
        expect(Object.keys(LIMES_TEXT.skillTips).sort()).toEqual(['alchemy', 'construction', 'cooking', 'crafting', 'crime', 'enemy', 'faith', 'farming', 'fishing', 'forestry', 'mining', 'science', 'smithing']);
        const tree = types.find(d => d.config?.skill === 'forestry');
        expect(limesTipWords(limesTipSpot({ tokenType: tree.id }))).toBe(LIMES_TEXT.skillTips.forestry);
        const enemy = types.find(d => d.tokenType === 'enemy');
        expect(limesTipWords(limesTipSpot({ tokenType: enemy.id }))).toBe(LIMES_TEXT.skillTips.enemy);
    });

    it('the Bank page opens with its first line, bold words drawn bold', () => {
        render(h(Guidebook));
        act(() => openGuidebook('bank'));
        const page = q('[data-guidebook-page="bank"]');
        expect(page.querySelector('p').textContent).toBe('All your heroes\' loot lands in the Bank.');
        expect([...page.querySelectorAll('b')].map(b => b.textContent)).toContain('One slot per kind');
    });
});