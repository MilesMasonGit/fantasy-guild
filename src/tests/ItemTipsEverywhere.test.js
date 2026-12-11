// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { registerItems } from '../config/registries/itemRegistry.js';
import { TipLayer, itemTipProps, tipOwner } from '../ui/components/base/Tooltip.jsx';
import { ItemIcon } from '../ui/components/base/ItemIcon.jsx';
import { EntityRibbon } from '../ui/components/base/EntityRibbon.jsx';
import { ItemHoverTip } from '../ui/components/drawer/ItemHoverTip.jsx';

/**
 * The Bank tile's tooltip on every item icon in a panel or card (brief 1170, ruling 4): one shared
 * way to attach it (`itemTipProps`), drawn by the root's tip layer as the item's own layout
 * (`ItemInfo`) with the place's note under it. The places are checked in their own files: a hero's
 * slots (ScrollSlotUi), recipe lists' outputs and pills (RecipeList), the fight window
 * (CombatScreenUi). An item bar (a cost line, a card's Loot and Requires rows, a Shop or Hall
 * price, the away summary's rows) is the exception: it has no tooltip at all (owner 2026-12-10).
 */

registerItems({
    itx_ale: { id: 'itx_ale', name: 'Tip Ale', type: 'drink', equipSlot: 'drink', stackable: true, tags: ['Drink'] },
    itx_ore: { id: 'itx_ore', name: 'Tip Ore', type: 'material', stackable: true, tags: ['Ore'] }
});

const h = React.createElement;
afterEach(cleanup);

const shown = () => document.querySelector('[data-tip-layer]');
const hover = (el) => fireEvent.pointerOver(el);

describe('the shared way to attach it', () => {
    it('itemTipProps names the item, and its note lines when there are any', () => {
        expect(itemTipProps('itx_ale')).toEqual({ 'data-item-tip': 'itx_ale' });
        expect(itemTipProps('itx_ale', '3 cycles left')).toEqual({ 'data-item-tip': 'itx_ale', 'data-item-note': '3 cycles left' });
        expect(itemTipProps('itx_ale', ['Have 1, need 3', null, 'Click to look it up'])['data-item-note']).toBe('Have 1, need 3\nClick to look it up');
        expect(itemTipProps(null)).toEqual({});
    });

    it('⭐ the tip layer draws the item\'s full tooltip, the Bank tile\'s layout, with the note under it', () => {
        const { container } = render(h(React.Fragment, null,
            h(TipLayer, { itemTip: ItemHoverTip }),
            h('span', { ...itemTipProps('itx_ale', ['Tip Ale: 3 cycles left', 'Second line']), 'data-here': '' }, h('b', { 'data-inner': '' }, 'x'))));
        hover(container.querySelector('[data-inner]'));
        const tip = shown();
        expect(tip.getAttribute('role')).toBe('tooltip');
        expect(tip.getAttribute('data-item-tip-layer')).toBe('itx_ale');
        expect(tip.querySelector('[data-item-info]')).not.toBeNull();
        expect(tip.querySelector('[data-item-info-name]').textContent).toBe('Tip Ale');
        expect(tip.querySelector('[data-item-info-type]').textContent).toBe('Drink');
        expect([...tip.querySelectorAll('[data-item-tip-note] > div')].map(d => d.textContent)).toEqual(['Tip Ale: 3 cycles left', 'Second line']);
    });

    it('the nearest tip speaks: a plain data-tip inside an item\'s element shows its own line', () => {
        const { container } = render(h(React.Fragment, null,
            h(TipLayer, { itemTip: ItemHoverTip }),
            h('div', itemTipProps('itx_ore'),
                h('span', { 'data-tip': 'Just this', 'data-plain': '' }, 'p'),
                h('span', { 'data-bare': '' }, 'b'))));
        hover(container.querySelector('[data-plain]'));
        expect(shown().textContent).toBe('Just this');
        hover(container.querySelector('[data-bare]'));
        expect(shown().getAttribute('data-item-tip-layer')).toBe('itx_ore');
        expect(tipOwner(container.querySelector('[data-bare]')).getAttribute('data-item-tip')).toBe('itx_ore');
    });

    it('an item the game no longer has shows its id, not nothing', () => {
        const { container } = render(h(React.Fragment, null,
            h(TipLayer, { itemTip: ItemHoverTip }),
            h('span', { ...itemTipProps('itx_gone'), 'data-gone': '' }, 'g')));
        hover(container.querySelector('[data-gone]'));
        expect(shown().textContent).toBe('itx_gone');
    });
});

describe('an item icon and an item row', () => {
    it('⭐ an item icon carries its item\'s full tooltip by default; null leaves it to what holds it; a sentence is a plain line', () => {
        const icon = (props) => render(h(ItemIcon, { item: 'itx_ore', ...props })).container.firstChild;
        expect(icon({}).getAttribute('data-item-tip')).toBe('itx_ore');
        expect(icon({}).hasAttribute('data-tip')).toBe(false);
        cleanup();
        expect(icon({ title: null }).hasAttribute('data-item-tip')).toBe(false);
        expect(icon({ title: null }).hasAttribute('data-tip')).toBe(false);
        cleanup();
        expect(icon({ title: 'A sentence' }).getAttribute('data-tip')).toBe('A sentence');
        cleanup();
        // Not an item (a hero portrait's sprite): no item tooltip.
        expect(render(h(ItemIcon, { item: { sprite: 'x' } })).container.firstChild.hasAttribute('data-item-tip')).toBe(false);
    });

    it('⭐ an item bar has no tooltip at all, not its item\'s and not its name; a sentence given is a plain line', () => {
        const row = (props) => render(h(React.Fragment, null, h(TipLayer, { itemTip: ItemHoverTip }), h(EntityRibbon, props)))
            .container.querySelector('[data-item-bar]');
        const plain = row({ kind: 'item', id: 'itx_ore', quantity: 3 });
        expect(plain.hasAttribute('data-item-tip')).toBe(false);
        // An empty tip, so a tip on what holds the bar does not show over it either.
        expect(plain.getAttribute('data-tip')).toBe('');
        expect(plain.querySelectorAll('[data-item-tip]')).toHaveLength(0);
        hover(plain.querySelector('[data-item-bar-name]'));
        expect(shown()).toBeNull();
        cleanup();
        // A Token's row and a top-bar row do not repeat their names either.
        expect(row({ kind: 'token', id: 'no_such_token', name: 'Goblin' }).getAttribute('data-tip')).toBe('');
        cleanup();
        expect(row({ name: 'Coins', icon: h('i'), countText: '5' }).getAttribute('data-tip')).toBe('');
        cleanup();
        // Inside something that has a tip of its own, the bar still shows none.
        const { container } = render(h(React.Fragment, null,
            h(TipLayer, { itemTip: ItemHoverTip }),
            h('div', { 'data-tip': 'The holder' }, h(EntityRibbon, { kind: 'item', id: 'itx_ore', quantity: 3 }))));
        hover(container.querySelector('[data-item-bar-name]'));
        expect(shown()).toBeNull();
        cleanup();
        // A sentence the bar cannot show (a click's hint) is its plain line; lines join.
        expect(row({ kind: 'item', id: 'itx_ore', title: 'Needs a Pick nearby' }).getAttribute('data-tip')).toBe('Needs a Pick nearby');
        cleanup();
        expect(row({ kind: 'item', id: 'itx_ore', title: ['One', null, 'Two'] }).getAttribute('data-tip')).toBe('One Two');
    });
});
