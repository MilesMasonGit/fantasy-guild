// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { ITEM_TYPES } from '../../cms/src/utils/constants';
import ItemEditor from '../../cms/src/components/editors/ItemEditor.jsx';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';

/**
 * The CMS Item editor offers the Scroll: the Equip Category list and the item types carry it,
 * picking it writes the type, and the editor says how a scroll is read (its cycles or fights, one at
 * a time beside the drink).
 *
 * ⚠️ No real workspace: the store's persistence is a no-op here (TESTING, "The CMS").
 */

const onWork = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES), id: `stm_${effectId}`, when: { event: 'WORK_START', scope: 'self' }, target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
});
const onFight = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES), id: `stm_f_${effectId}`, when: { event: 'COMBAT_ENGAGED', scope: 'self' },
    payload: { effectId, scale: 1, durationMs: 0, forFight: true, chance: 100 }
});

const workspace = () => ({
    effects: {
        fx_wise: { id: 'fx_wise', name: 'Wise', statements: [{ ...makeStatement(KEYWORD.PROVIDES), id: 'stm_wise', payload: { type: 'XP_BONUS', bucket: 'percentage', value: 10 } }] },
        fx_scroll: { id: 'fx_scroll', name: 'Scroll of Forestry', statements: [onWork('fx_wise')] },
        fx_scroll_fight: { id: 'fx_scroll_fight', name: 'Scroll of Valor', statements: [onFight('fx_wise')] }
    },
    items: {
        cms_scroll: { id: 'cms_scroll', name: 'Scroll of Forestry', type: 'scroll', equipSlot: 'scroll', effects: [{ effectId: 'fx_scroll', scale: 1 }] },
        cms_scroll_fight: { id: 'cms_scroll_fight', name: 'Scroll of Valor', type: 'scroll', equipSlot: 'scroll', effects: [{ effectId: 'fx_scroll_fight', scale: 1 }] },
        cms_paper: { id: 'cms_paper', name: 'Paper', type: 'material' }
    },
    tokens: {},
    recipePools: {}
});

const store = () => useEntityStore.getState();
function openItem(id) {
    store().setActiveEntity(id, 'item');
    return render(React.createElement(ItemEditor)).container;
}
const q = (container, sel) => container.querySelector(sel);

const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
beforeAll(() => useEntityStore.persist.setOptions({ storage: noStorage }));
beforeEach(() => store().hydrate(workspace()));
afterEach(() => cleanup());

describe('the CMS offers the Scroll', () => {
    it('as an item type and an Equip Category, picking it writes the type', () => {
        expect(ITEM_TYPES).toContain('scroll');
        const container = openItem('cms_paper');
        const select = [...container.querySelectorAll('select')].find(s => [...s.options].some(o => o.value === 'hat'));
        const option = [...select.options].find(o => o.value === 'scroll');
        expect(option.textContent).toMatch(/Scroll \(max 1\)/);
        fireEvent.change(select, { target: { value: 'scroll' } });
        expect(store().items.cms_paper).toMatchObject({ equipSlot: 'scroll', type: 'scroll' });
    });

    it('says a work scroll lasts its work cycles, one at a time beside the drink', () => {
        const container = openItem('cms_scroll');
        expect(q(container, '[data-dose="scroll"]').textContent).toContain('lasts 25 work cycles');
        expect(q(container, '[data-dose="one-scroll"]').textContent).toContain('one scroll at a time');
        expect(q(container, '[data-dose="one-drink"]')).toBeNull();
    });

    it('says a combat scroll lasts its fights', () => {
        expect(q(openItem('cms_scroll_fight'), '[data-dose="fight_scroll"]').textContent).toContain('lasts 10 fights');
    });
});
