// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Mastery from '../systems/progression/Mastery.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { xpForMasteryLevel } from '../config/registries/mastery.js';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { dialRuns, dialProgress, litPixels, DIAL_ART, DIAL_COLOUR } from '../ui/components/board/masteryDial.js';
import { clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));

/**
 * The mastery dial on a Token's card (the owner's pick A): the level in the middle of a pixel ring
 * that fills with gold clockwise from the top as the next level nears; the kind's name, the XP and
 * the next boost beside it; all gold and Fully mastered at 99. A node's card and an enemy's card
 * both show it, and neither does before the ladder has a step.
 */

const FX = 'fixture_md_speed';
/** Ten XP a level, every level. */
const CURVE = { firstLevelXp: 10, stepPct: 0 };
const LADDER = { curve: CURVE, ladder: [{ level: 5, effectId: FX, scale: 1 }, { level: 40, effectId: FX, scale: 1 }] };
const OAK = 'token_oak_tree';
const WOLF = 'token_wolf';

beforeAll(() => {
    registerEffects({
        [FX]: { id: FX, name: 'Quick Study', statements: [{ id: 'stm_md', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.01 } }] }
    });
});
afterAll(() => resetMasteryLadder());

beforeEach(() => {
    registerMasteryLadder(LADDER);
    GameState.initNew();
    InventoryManager.init();
    clearMat();
});
afterEach(() => {
    cleanup();
    clearMat();
});

const place = (typeId, x, y) => BoardState.addToken(BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)), x, y);
const setLevel = (kind, level, extra = 0) => {
    GameState.state.progress.mastery[kind] = xpForMasteryLevel(level, CURVE) + extra;
    Mastery.apply();
};
const card = (typeId, id) => render(React.createElement(TokenCard, { typeId, instanceId: id })).container;
const q = (c, sel) => c.querySelector(sel);

describe('the dial\'s pixels', () => {
    it('lit by the XP into the level; all lit once mastered; none at no XP', () => {
        expect(dialProgress({ intoLevel: 4, levelXp: 10 })).toBeCloseTo(0.4);
        expect(dialProgress({ intoLevel: 0, levelXp: 0, mastered: true })).toBe(1);
        expect(litPixels(0)).toBe(0);
        const ring = litPixels(1);
        expect(ring).toBeGreaterThan(100);
        expect(litPixels(0.1)).toBeGreaterThan(0);
        expect(litPixels(0.4)).toBeGreaterThan(litPixels(0.1));
        expect(litPixels(0.4)).toBeLessThan(ring);
    });

    it('whole art pixels inside the dial, a black edge round the outside, the ring lit from the top', () => {
        const runs = dialRuns(0.1);
        for (const r of runs) {
            expect(Number.isInteger(r.x) && Number.isInteger(r.y) && Number.isInteger(r.w)).toBe(true);
            expect(r.x >= 0 && r.x + r.w <= DIAL_ART && r.y >= 0 && r.y < DIAL_ART).toBe(true);
        }
        const gold = new Set([DIAL_COLOUR.gold, DIAL_COLOUR.goldLight, DIAL_COLOUR.goldDark]);
        const lit = runs.filter(r => gold.has(r.colour));
        // A tenth of the way round: only right of the top, in the dial's upper half.
        expect(lit.every(r => r.x >= DIAL_ART / 2 - 1 && r.y < DIAL_ART / 2)).toBe(true);
        expect(runs.some(r => r.colour === DIAL_COLOUR.edge && r.y === 0)).toBe(true);
    });
});

describe('⭐ the dial on a Token\'s card', () => {
    it('a node partway: its level in the dial, the ring part lit, the kind, the XP and the next boost', () => {
        const oak = place(OAK, 800, 500);
        setLevel(OAK, 37, 4);
        const c = card(OAK, oak.id);
        const section = q(c, '[data-card-block="mastery"]');
        expect(section).not.toBeNull();
        expect(q(section, '[data-mastery-dial]').getAttribute('data-mastery-dial')).toBe('37');
        expect(q(section, '[data-dial-level]').textContent).toBe('37');
        expect(q(section, '[data-mastery-dial]').getAttribute('data-dial-progress')).toBe('40');
        expect(q(section, '[data-mastery-dial]').hasAttribute('data-dial-mastered')).toBe(false);
        expect(q(section, '[data-mastery-name]').textContent).toBe('Oak Tree mastery');
        expect(q(section, '[data-mastery-xp]').textContent).toBe('4/10 XP');
        expect(q(section, '[data-mastery-next]').textContent).toBe('Next, level 40: Quick Study');
        // The old text block is gone.
        expect(section.textContent).not.toMatch(/37\/99/);
    });

    it('an enemy\'s card shows it too, under its drops', () => {
        const wolf = place(WOLF, 800, 500);
        setLevel(WOLF, 1, 1);
        const model = tokenCardModel(WOLF, wolf.id);
        expect(model.enemy).toBe(true);
        const ids = model.blocks.map(b => b.id);
        expect(ids).toContain(CARD_BLOCK.MASTERY);
        if (ids.includes(CARD_BLOCK.DROPS)) expect(ids.indexOf(CARD_BLOCK.MASTERY)).toBeGreaterThan(ids.indexOf(CARD_BLOCK.DROPS));
        const c = card(WOLF, wolf.id);
        const dial = q(c, '[data-card-block="mastery"] [data-mastery-dial]');
        expect(dial.getAttribute('data-mastery-dial')).toBe('1');
        expect(dial.getAttribute('data-dial-progress')).toBe('10');
        expect(q(c, '[data-mastery-name]').textContent).toBe('Wolf mastery');
        expect(q(c, '[data-mastery-next]').textContent).toBe('Next, level 5: Quick Study');
    });

    it('at 99: the ring all gold, the level gold, Fully mastered and no XP or next line', () => {
        const oak = place(OAK, 800, 500);
        setLevel(OAK, 99);
        const c = card(OAK, oak.id);
        const dial = q(c, '[data-mastery-dial]');
        expect(dial.getAttribute('data-mastery-dial')).toBe('99');
        expect(dial.getAttribute('data-dial-progress')).toBe('100');
        expect(dial.getAttribute('data-dial-mastered')).toBe('true');
        expect(q(c, '[data-mastery-full]').textContent).toBe('Fully mastered');
        expect(q(c, '[data-mastery-xp]')).toBeNull();
        expect(q(c, '[data-mastery-next]')).toBeNull();
    });

    it('nothing before the ladder has a step, on a node or an enemy', () => {
        registerMasteryLadder({ curve: CURVE, ladder: [] });
        const oak = place(OAK, 800, 500);
        const wolf = place(WOLF, 1100, 500);
        setLevel(OAK, 37);
        setLevel(WOLF, 37);
        expect(q(card(OAK, oak.id), '[data-card-block="mastery"]')).toBeNull();
        cleanup();
        expect(q(card(WOLF, wolf.id), '[data-card-block="mastery"]')).toBeNull();
    });
});
