// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { EncyclopediaScreen, PAGE } from '../ui/components/encyclopedia/EncyclopediaScreen.jsx';
import { entryMasteryOf } from '../ui/components/encyclopedia/encyclopediaMastery.js';
import { KIND } from '../ui/components/encyclopedia/encyclopediaModel.js';
import { clearViewed } from '../ui/components/encyclopedia/encyclopediaRecent.js';
import { lookUp, takeLookUp } from '../ui/components/encyclopedia/encyclopediaLink.js';
import { itemKey, tokenKey } from '../systems/progression/ledger/engine.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { xpForMasteryLevel } from '../config/registries/mastery.js';

/**
 * Mastery on the Encyclopedia's entry: a node's or enemy's chart shows its kind's mastery by the
 * toolbar (the cards' dial, the kind's name, its XP into the level and the next boost, or Fully
 * mastered), and a box's card shows the same dial. There is no Mastery button and no list of
 * every kind.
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
const q = (c, sel) => c.querySelector(sel);
const pageOf = (c) => q(c, '[data-encyclopedia]').getAttribute('data-codex-page');
const openAt = (key) => {
    lookUp(key);
    return render(React.createElement(EncyclopediaScreen, { onClose: () => {} }));
};

describe('the entry\'s mastery reading', () => {
    const views = { oak: { kind: 'oak' }, wolf: { kind: 'wolf' }, wheat: { kind: 'wheat' } };
    const view = (k) => views[k] || null;

    it('a node\'s, an enemy\'s and a crop\'s entry read their kind; an item and a kind with no mastery none', () => {
        expect(entryMasteryOf({ kind: KIND.TOKEN, id: 'oak' }, view)).toEqual({ kind: 'oak' });
        expect(entryMasteryOf({ kind: KIND.ENEMY, id: 'wolf' }, view)).toEqual({ kind: 'wolf' });
        expect(entryMasteryOf({ kind: KIND.RECIPE, id: 'wheat' }, view)).toEqual({ kind: 'wheat' });
        expect(entryMasteryOf({ kind: KIND.ITEM, id: 'oak' }, view)).toBeNull();
        expect(entryMasteryOf({ kind: KIND.TOKEN, id: 'hall' }, view)).toBeNull();
        expect(entryMasteryOf(null, view)).toBeNull();
    });
});

describe('⭐ mastery on the Encyclopedia entry, no Mastery list', () => {
    it('the opening page has no Mastery button, and the book no mastery page', () => {
        const { container } = render(React.createElement(EncyclopediaScreen, { onClose: () => {} }));
        expect(pageOf(container)).toBe(PAGE.OPENING);
        expect(q(container, '[data-codex-open-mastery]')).toBeNull();
        expect(q(container, '[data-codex-mastery-list]')).toBeNull();
        expect(Object.values(PAGE)).toEqual([PAGE.OPENING, PAGE.CHART]);
        expect(q(container, '[data-codex-opening="search"]').textContent).not.toMatch(/^Mastery$/m);
    });

    it('an Oak partway: its chart shows the dial at its level, the XP into the level and the next boost', () => {
        setLevel(OAK, 7, 4);
        const { container } = openAt(tokenKey(OAK));
        expect(pageOf(container)).toBe(PAGE.CHART);
        const shown = q(container, `[data-codex-toolbar] [data-codex-entry-mastery="${OAK}"]`);
        expect(shown).not.toBeNull();
        expect(q(shown, '[data-mastery-dial]').getAttribute('data-mastery-dial')).toBe('7');
        expect(q(shown, '[data-mastery-dial]').getAttribute('data-dial-progress')).toBe('40');
        expect(q(shown, '[data-codex-entry-mastery-name]').textContent).toBe('Oak Tree mastery');
        expect(q(shown, '[data-codex-entry-mastery-xp]').textContent).toBe('4/10 XP');
        expect(q(shown, '[data-codex-entry-mastery-next]').textContent).toBe(' · Next, level 25: Quick Study II');
        // White words with the hard outline, as the chart's marks on the parchment.
        expect(shown.className.split(' ')).toEqual(expect.arrayContaining(['text-white', 'ui-text-outline-2']));
    });

    it('a Wolf\'s chart shows the Wolf\'s mastery: an enemy\'s entry has it too', () => {
        setLevel(WOLF, 3);
        const { container } = openAt(tokenKey(WOLF));
        const shown = q(container, `[data-codex-entry-mastery="${WOLF}"]`);
        expect(q(shown, '[data-mastery-dial]').getAttribute('data-mastery-dial')).toBe('3');
        expect(q(shown, '[data-codex-entry-mastery-next]').textContent).toBe(' · Next, level 5: Quick Study');
    });

    it('a kind at 99 reads as fully mastered, the dial all gold', () => {
        setLevel(OAK, 99);
        const { container } = openAt(tokenKey(OAK));
        const shown = q(container, `[data-codex-entry-mastery="${OAK}"]`);
        expect(q(shown, '[data-mastery-dial]').getAttribute('data-dial-mastered')).toBe('true');
        expect(q(shown, '[data-codex-entry-mastery-full]').textContent).toBe('Fully mastered');
        expect(q(shown, '[data-codex-entry-mastery-xp]')).toBeNull();
    });

    it('a Stump counts as its tree; a building and an item show no mastery', () => {
        setLevel(OAK, 4);
        const stump = openAt(tokenKey('token_oak_stump')).container;
        expect(q(stump, `[data-codex-entry-mastery="${OAK}"] [data-mastery-dial]`).getAttribute('data-mastery-dial')).toBe('4');
        cleanup();
        expect(q(openAt(tokenKey('token_guild_hall')).container, '[data-codex-entry-mastery]')).toBeNull();
        cleanup();
        expect(q(openAt(itemKey('item_iron_ore')).container, '[data-codex-entry-mastery]')).toBeNull();
    });

    it('resting on the Oak\'s box shows its card with the same dial (with the pane shut: open, the pane shows it)', () => {
        setLevel(OAK, 7);
        const { container } = openAt(tokenKey(OAK));
        fireEvent.click(q(container, '[data-codex-pane] [data-card-close]'));
        const box = q(container, '[data-codex-node][data-codex-side="start"]');
        fireEvent.pointerEnter(box, { pointerType: 'mouse', buttons: 0, clientX: 10, clientY: 10 });
        const card = document.body.querySelector(`[role="tooltip"] [data-card-block="mastery"][data-mastery-kind="${OAK}"]`);
        expect(card).not.toBeNull();
        expect(card.querySelector('[data-mastery-dial]').getAttribute('data-mastery-dial')).toBe('7');
        // The old text lines are gone.
        expect(document.body.querySelector('[role="tooltip"]').textContent).not.toMatch(/level 7 of 99/);
    });
});
