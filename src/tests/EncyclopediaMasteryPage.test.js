// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { EncyclopediaScreen, PAGE } from '../ui/components/encyclopedia/EncyclopediaScreen.jsx';
import { masteryPageOf } from '../ui/components/encyclopedia/encyclopediaMastery.js';
import { KIND } from '../ui/components/encyclopedia/encyclopediaModel.js';
import { clearViewed } from '../ui/components/encyclopedia/encyclopediaRecent.js';
import { takeLookUp } from '../ui/components/encyclopedia/encyclopediaLink.js';
import { tokenKey } from '../systems/progression/ledger/engine.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { xpForMasteryLevel } from '../config/registries/mastery.js';

/**
 * The Encyclopedia's mastery page: every kind with mastery, nodes on the left page and enemies on
 * the right, each with its level, a bar of its progress to the next level and the next boost (the
 * next ladder step and its level); a kind at 99 reads as fully mastered.
 */

const FX = 'fixture_emp_speed';
/** Ten XP a level, every level: a level's XP is easy to aim at. */
const CURVE = { firstLevelXp: 10, stepPct: 0 };
const LADDER = { curve: CURVE, ladder: [{ level: 5, effectId: FX, scale: 1 }, { level: 25, effectId: FX, scale: 2 }] };

beforeAll(() => {
    registerEffects({
        [FX]: { id: FX, name: 'Quick Study', statements: [{ id: 'stm_emp', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.01 } }] }
    });
    registerMasteryLadder(LADDER);
});
afterAll(() => resetMasteryLadder());

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    clearViewed();
});
afterEach(() => {
    cleanup();
    takeLookUp();
});

const OAK = 'token_oak_tree';
const WOLF = 'token_wolf';
const setLevel = (kind, level, extra = 0) => { GameState.state.progress.mastery[kind] = xpForMasteryLevel(level, CURVE) + extra; };

describe('the mastery page model', () => {
    const entry = (kind, id, name) => ({ key: `${kind}:${id}`, kind, id, name });
    const book = {
        byKind: {
            [KIND.TOKEN]: [entry(KIND.TOKEN, 'oak', 'Oak'), entry(KIND.TOKEN, 'hall', 'Guild Hall'), entry(KIND.TOKEN, 'vein', 'Vein')],
            [KIND.RECIPE]: [entry(KIND.RECIPE, 'wheat', 'Wheat')],
            [KIND.ENEMY]: [entry(KIND.ENEMY, 'wolf', 'Wolf')],
            [KIND.ITEM]: [entry(KIND.ITEM, 'log', 'Log')]
        }
    };
    const views = {
        oak: { name: 'Oak', level: 37, maxLevel: 99, xp: 900, intoLevel: 4, levelXp: 10, mastered: false, next: { level: 40, buff: 'Lucky' } },
        vein: { name: 'Vein', level: 99, maxLevel: 99, xp: 9999, intoLevel: 0, levelXp: 0, mastered: true, next: null },
        wheat: { name: 'Wheat', level: 1, maxLevel: 99, xp: 0, intoLevel: 0, levelXp: 10, mastered: false, next: { level: 5, buff: 'Skill XP' } },
        wolf: { name: 'Wolf', level: 2, maxLevel: 99, xp: 12, intoLevel: 2, levelXp: 10, mastered: false, next: { level: 5, buff: 'Skill XP' } }
    };
    const page = masteryPageOf(book, { view: (k) => views[k] || null, isKind: (k) => k in views });

    it('nodes (crops among them) and enemies, kinds with no mastery left out, furthest first', () => {
        expect(page.nodes.map(r => r.kind)).toEqual(['vein', 'oak', 'wheat']);
        expect(page.enemies.map(r => r.kind)).toEqual(['wolf']);
    });

    it('a row says its level, its progress to the next level and the next boost', () => {
        const oak = page.nodes.find(r => r.kind === 'oak');
        expect(oak).toMatchObject({ level: 37, intoLevel: 4, levelXp: 10, mastered: false, next: { level: 40, buff: 'Lucky' } });
        expect(oak.levelText).toBe('Level 37');
        expect(oak.progressText).toBe('4/10 XP to level 38');
        expect(oak.nextText).toBe('Next boost at 40: Lucky');
        expect(page.enemies[0].nextText).toBe('Next boost at 5: Skill XP');
    });

    it('a kind at 99 reads as fully mastered', () => {
        const vein = page.nodes.find(r => r.kind === 'vein');
        expect(vein).toMatchObject({ mastered: true, levelText: 'Level 99', next: null });
        expect(vein.nextText).toBe('Fully mastered');
        expect(vein.progressText).toBe('Fully mastered');
    });
});

describe('⭐ the Encyclopedia opens a mastery page', () => {
    const open = () => render(React.createElement(EncyclopediaScreen, { onClose: () => {} }));
    const q = (c, sel) => c.querySelector(sel);
    const pageOf = (c) => q(c, '[data-encyclopedia]').getAttribute('data-codex-page');
    const toMastery = (c) => fireEvent.click(q(c, '[data-codex-open-mastery] button') || q(c, '[data-codex-open-mastery]'));

    it('the opening page\'s Mastery button turns to it; nodes on the left, enemies on the right; Contents goes back', () => {
        const { container } = open();
        toMastery(container);
        expect(pageOf(container)).toBe(PAGE.MASTERY);
        expect(q(container, `[data-codex-mastery-list="nodes"] [data-codex-mastery="${OAK}"]`)).not.toBeNull();
        expect(q(container, `[data-codex-mastery-list="enemies"] [data-codex-mastery="${WOLF}"]`)).not.toBeNull();
        expect(q(container, `[data-codex-mastery-list="nodes"] [data-codex-mastery="${WOLF}"]`)).toBeNull();
        // A Stump counts as its tree: it has no row of its own; nor does a building.
        expect(q(container, '[data-codex-mastery="token_oak_stump"]')).toBeNull();
        expect(q(container, '[data-codex-mastery="token_guild_hall"]')).toBeNull();
        fireEvent.click(q(container, '[data-codex-contents] button') || q(container, '[data-codex-contents]'));
        expect(pageOf(container)).toBe(PAGE.OPENING);
    });

    it('an Oak partway and a Wolf: level, progress bar and next boost, studied kinds first', () => {
        setLevel(OAK, 7, 4);
        setLevel(WOLF, 3);
        const { container } = open();
        toMastery(container);
        const oak = q(container, `[data-codex-mastery="${OAK}"]`);
        expect(oak.getAttribute('data-level')).toBe('7');
        expect(q(oak, '[data-codex-mastery-level]').textContent).toBe('Level 7');
        expect(q(oak, '[data-progress-fill]')).not.toBeNull();
        expect(q(oak, '[data-codex-mastery-next]').textContent).toBe('Next boost at 25: Quick Study II');
        expect(q(container, '[data-codex-mastery-list="nodes"] [data-codex-mastery]').getAttribute('data-codex-mastery')).toBe(OAK);
        const wolf = q(container, `[data-codex-mastery="${WOLF}"]`);
        expect(q(wolf, '[data-codex-mastery-level]').textContent).toBe('Level 3');
        expect(q(wolf, '[data-codex-mastery-next]').textContent).toBe('Next boost at 5: Quick Study');
    });

    it('a kind at 99 reads as fully mastered; picking a row opens its chart', () => {
        setLevel(OAK, 99);
        const { container } = open();
        toMastery(container);
        const oak = q(container, `[data-codex-mastery="${OAK}"]`);
        expect(oak.getAttribute('data-mastered')).toBe('true');
        expect(q(oak, '[data-codex-mastery-level]').textContent).toBe('Level 99');
        expect(q(oak, '[data-codex-mastery-next]').textContent).toBe('Fully mastered');
        fireEvent.click(oak);
        expect(pageOf(container)).toBe(PAGE.CHART);
        expect(q(container, `[data-codex-node][data-focus="true"]`).getAttribute('data-codex-key')).toBe(tokenKey(OAK));
    });
});
