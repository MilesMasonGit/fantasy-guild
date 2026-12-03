// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, fireEvent, cleanup } from '@testing-library/react';
import { EncyclopediaScreen, PAGE, bookLayout } from '../ui/components/encyclopedia/EncyclopediaScreen.jsx';
import { TOME_SCALE, spreadSize } from '../ui/components/atlas/tomeArt.js';
import { clearViewed } from '../ui/components/encyclopedia/encyclopediaRecent.js';
import { lookUp, takeLookUp } from '../ui/components/encyclopedia/encyclopediaLink.js';
import { itemKey, tokenKey } from '../systems/progression/ledger/engine.js';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { ItemInfo } from '../ui/components/drawer/ItemInfo.jsx';
import { getItem } from '../config/registries/itemRegistry.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { xpForMasteryLevel } from '../config/registries/mastery.js';

/**
 * ⭐ The Encyclopedia's inspection pane (owner 2026-11-30): selecting an item, a Token or an enemy
 * opens it on the chart's left, as the mat shows it: an item's info as the Item drawer's, a
 * Token's card with its skill's sections, an enemy's card. Its X closes it; the next selection
 * opens it again, and another selection replaces what it shows. A recipe has no pane.
 */

const FX = 'fixture_pane_speed';
const CURVE = { firstLevelXp: 10, stepPct: 0 };

beforeAll(() => {
    registerEffects({
        [FX]: { id: FX, name: 'Quick Study', statements: [{ id: 'stm_pane', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.01 } }] }
    });
    registerMasteryLadder({ curve: CURVE, ladder: [{ level: 5, effectId: FX, scale: 1 }] });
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

const q = (c, sel) => c.querySelector(sel);
const qa = (c, sel) => [...c.querySelectorAll(sel)];
const pageOf = (c) => q(c, '[data-encyclopedia]').getAttribute('data-codex-page');
const pane = (c) => q(c, '[data-codex-pane]');
const paneKey = (c) => pane(c)?.getAttribute('data-codex-pane-key') ?? null;
const nodeOf = (c, key, side) => qa(c, `[data-codex-key="${key}"]`).find(n => !side || n.getAttribute('data-codex-side') === side);
const openAt = (key) => {
    lookUp(key);
    return render(React.createElement(EncyclopediaScreen, { onClose: () => {} }));
};
/** The card's sections in order, as `data-card-block` names them. */
const sectionsOf = (el) => qa(el, '[data-card-block]').map(s => s.getAttribute('data-card-block'));
/** The same Token's card as the mat opens it, on its own. */
const matCard = (typeId) => {
    const { container, unmount } = render(React.createElement(TokenCard, { typeId, onClose: () => {} }));
    const out = { sections: sectionsOf(container), text: q(container, '[data-token-card]').textContent, kind: q(container, '[data-token-card]').getAttribute('data-token-card') };
    unmount();
    return out;
};

describe('the pane shows what was selected, as the mat shows it', () => {
    it('an item: its name, the close X and the Item drawer\'s item info, with the Bank\'s count', () => {
        InventoryManager.addItem('item_iron_ingot', 3);
        const { container } = openAt(itemKey('item_iron_ingot'));
        expect(pageOf(container)).toBe(PAGE.CHART);
        expect(pane(container).getAttribute('data-codex-pane')).toBe('items');
        expect(paneKey(container)).toBe(itemKey('item_iron_ingot'));
        expect(q(pane(container), '[data-codex-pane-name]').textContent).toBe('Iron Ingot');
        expect(q(pane(container), '[data-codex-pane-close]')).not.toBeNull();
        const shown = q(pane(container), '[data-item-info]');
        const drawer = render(React.createElement(ItemInfo, { item: getItem('item_iron_ingot'), count: 3, name: false, full: true, hover: true, details: true }));
        expect(shown.textContent).toBe(q(drawer.container, '[data-item-info]').textContent);
        expect(q(shown, '[data-item-info-count]').textContent).toMatch(/3/);
    });

    it('a Token of one skill and of another: each its own card, as the mat opens it', () => {
        const oak = openAt(tokenKey('token_oak_tree')).container;
        expect(pane(oak).getAttribute('data-codex-pane')).toBe('tokens');
        const oakCard = q(pane(oak), '[data-token-card]');
        expect(oakCard.getAttribute('data-token-card')).toBe('token');
        expect(sectionsOf(oakCard)).toEqual(matCard('token_oak_tree').sections);
        expect(oakCard.textContent).toBe(matCard('token_oak_tree').text);
        expect(q(oakCard, '[data-card-skill]').getAttribute('data-card-skill')).toBe('forestry');
        cleanup();

        const spot = openAt(tokenKey('token_fishing_spot')).container;
        const spotCard = q(pane(spot), '[data-token-card]');
        expect(sectionsOf(spotCard)).toEqual(matCard('token_fishing_spot').sections);
        expect(q(spotCard, '[data-card-skill]').getAttribute('data-card-skill')).toBe('fishing');
        // A fishing spot's card says what it catches; a tree's does not.
        expect(sectionsOf(spotCard)).not.toEqual(sectionsOf(oakCard));
    });

    it('an enemy: its card as on the mat, the enemy\'s face', () => {
        const { container } = openAt(tokenKey('token_goblin'));
        expect(pane(container).getAttribute('data-codex-pane')).toBe('enemies');
        const card = q(pane(container), '[data-token-card]');
        expect(card.getAttribute('data-token-card')).toBe('enemy');
        expect(sectionsOf(card)).toEqual(matCard('token_goblin').sections);
        expect(sectionsOf(card)).toContain('stats');
    });

    it('the card has the book and the X, never Demolish: no Token of the mat stands behind it', () => {
        const card = q(pane(openAt(tokenKey('token_oak_tree')).container), '[data-card-block="name"]');
        expect(q(card, '[data-card-look-up]')).not.toBeNull();
        expect(q(card, '[data-card-close]')).not.toBeNull();
        expect(q(card, '[data-demolish]')).toBeNull();
    });
});

describe('selecting, closing and selecting again', () => {
    it('selecting another box replaces what the pane shows', () => {
        const { container } = openAt(itemKey('item_iron_ingot'));
        expect(paneKey(container)).toBe(itemKey('item_iron_ingot'));
        fireEvent.click(nodeOf(container, itemKey('item_iron_ore'), 'in'));
        expect(paneKey(container)).toBe(itemKey('item_iron_ore'));
        expect(qa(container, '[data-codex-pane]')).toHaveLength(1);
        // Iron Ore grew its vein: a Token now replaces the item.
        fireEvent.click(nodeOf(container, tokenKey('token_iron_ore_vein')));
        expect(paneKey(container)).toBe(tokenKey('token_iron_ore_vein'));
        expect(q(pane(container), '[data-token-card]')).not.toBeNull();
        expect(q(pane(container), '[data-item-info]')).toBeNull();
    });

    it('the X closes it, and it stays closed until the next selection', () => {
        const { container } = openAt(itemKey('item_iron_ingot'));
        fireEvent.click(q(pane(container), '[data-codex-pane-close]'));
        expect(pane(container)).toBeNull();
        fireEvent.click(q(container, '[data-codex-home]'));
        expect(pane(container)).toBeNull();
        fireEvent.click(nodeOf(container, itemKey('item_iron_ore'), 'in'));
        expect(paneKey(container)).toBe(itemKey('item_iron_ore'));
    });

    it('a Token card\'s own X closes the pane too', () => {
        const { container } = openAt(tokenKey('token_oak_tree'));
        fireEvent.click(q(pane(container), '[data-card-close]'));
        expect(pane(container)).toBeNull();
    });

    it('an entry picked from the opening page opens the pane again', () => {
        const { container } = openAt(itemKey('item_iron_ingot'));
        fireEvent.click(q(pane(container), '[data-codex-pane-close]'));
        fireEvent.click(q(container, '[data-codex-contents]'));
        fireEvent.change(q(container, '[data-codex-search]'), { target: { value: 'iron ore vein' } });
        fireEvent.click(q(container, `[data-codex-row="${tokenKey('token_iron_ore_vein')}"]`));
        expect(pageOf(container)).toBe(PAGE.CHART);
        expect(paneKey(container)).toBe(tokenKey('token_iron_ore_vein'));
    });

    it('a recipe or a station type in focus has no pane', () => {
        const { container } = openAt(itemKey('item_iron_ingot'));
        const station = qa(container, '[data-codex-key^="station:"]')[0];
        expect(station).toBeTruthy();
        fireEvent.click(station);
        expect(pane(container)).toBeNull();
        // The next item selected shows again: the pane was never closed.
        fireEvent.click(nodeOf(container, itemKey('item_iron_ore'), 'in'));
        expect(paneKey(container)).toBe(itemKey('item_iron_ore'));
    });
});

describe('where the pane stands', () => {
    it('at the chart window\'s left end, under the bar, never past the chart\'s foot', () => {
        const { w, h } = spreadSize(TOME_SCALE);
        for (const visible of [null, { left: 0, top: 0, width: w, height: h }, { left: 341, top: 187, width: 1366, height: 650 }]) {
            for (const k of [1, 1.25]) {
                const at = bookLayout(visible, k);
                expect(at.pane).toEqual({ left: at.chart.left, top: at.chart.top, maxHeight: at.chart.height });
                expect(at.pane.top).toBeGreaterThan(at.toolbar.top + at.toolbar.height - 1);
            }
        }
    });
});

describe('the chart keeps its focus clear of the pane', () => {
    let paneW = 0;
    let restore;
    beforeEach(() => {
        // jsdom lays nothing out: the pane reports a width, everything else none.
        const own = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
        Object.defineProperty(HTMLElement.prototype, 'offsetWidth', {
            configurable: true,
            get() { return this.hasAttribute?.('data-codex-pane') ? paneW : 0; }
        });
        restore = () => Object.defineProperty(HTMLElement.prototype, 'offsetWidth', own);
    });
    afterEach(() => restore());

    /** Where a box's left edge stands in the chart's window, from its place on the chart and the pan. */
    const inWindow = (c, node) => {
        const [x] = q(c, '[data-codex-chart]').getAttribute('data-codex-view').split(',').map(Number);
        return x + parseFloat(node.style.left);
    };
    const start = (c) => q(c, '[data-codex-node][data-codex-side="start"]');

    it('a card-wide pane: the start stays centred in the whole window, as with no pane', () => {
        paneW = 332;
        const { container } = openAt(itemKey('item_iron_ingot'));
        const chartW = parseFloat(q(container, '[data-codex-chart]').style.width);
        expect(inWindow(container, start(container)) + parseFloat(start(container).style.width) / 2).toBeCloseTo(chartW / 2, -1);
    });

    it('a pane over the start moves it out from under; a box selected then stands clear of it too', () => {
        // Wide enough to cover the middle: without its room kept, both would stand under it.
        paneW = 800;
        const { container } = openAt(itemKey('item_iron_ingot'));
        expect(inWindow(container, start(container))).toBeGreaterThanOrEqual(paneW);
        fireEvent.click(nodeOf(container, itemKey('item_iron_ore'), 'in'));
        expect(paneKey(container)).toBe(itemKey('item_iron_ore'));
        expect(inWindow(container, nodeOf(container, itemKey('item_iron_ore'), 'in'))).toBeGreaterThanOrEqual(paneW);
    });
});

describe('mastery shows once beside the pane', () => {
    it('the Oak\'s mastery: on the toolbar and in the pane\'s card, not again in its box\'s hover card; with the pane shut the hover card has it', () => {
        GameState.state.progress.mastery.token_oak_tree = xpForMasteryLevel(3, CURVE);
        const { container } = openAt(tokenKey('token_oak_tree'));
        expect(q(container, '[data-codex-toolbar] [data-codex-entry-mastery="token_oak_tree"]')).not.toBeNull();
        expect(q(pane(container), '[data-card-block="mastery"]')).not.toBeNull();
        const box = q(container, '[data-codex-node][data-codex-side="start"]');
        fireEvent.pointerEnter(box, { pointerType: 'mouse', buttons: 0, clientX: 10, clientY: 10 });
        expect(document.body.querySelector('[role="tooltip"] [data-codex-card]')).not.toBeNull();
        expect(document.body.querySelector('[role="tooltip"] [data-card-block="mastery"]')).toBeNull();
        fireEvent.pointerLeave(box);
        fireEvent.click(q(pane(container), '[data-card-close]'));
        fireEvent.pointerEnter(box, { pointerType: 'mouse', buttons: 0, clientX: 10, clientY: 10 });
        expect(document.body.querySelector('[role="tooltip"] [data-card-block="mastery"]')).not.toBeNull();
    });

    it('with no step on the ladder the card shows no dial, so the box\'s hover card keeps its own', () => {
        resetMasteryLadder();
        try {
            GameState.state.progress.mastery.token_oak_tree = xpForMasteryLevel(3, CURVE);
            const { container } = openAt(tokenKey('token_oak_tree'));
            expect(paneKey(container)).toBe(tokenKey('token_oak_tree'));
            expect(q(pane(container), '[data-card-block="mastery"]')).toBeNull();
            const box = q(container, '[data-codex-node][data-codex-side="start"]');
            fireEvent.pointerEnter(box, { pointerType: 'mouse', buttons: 0, clientX: 10, clientY: 10 });
            expect(document.body.querySelector('[role="tooltip"] [data-card-block="mastery"]')).not.toBeNull();
        } finally {
            registerMasteryLadder({ curve: CURVE, ladder: [{ level: 5, effectId: FX, scale: 1 }] });
        }
    });
});
