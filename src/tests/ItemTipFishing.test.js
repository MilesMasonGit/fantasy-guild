// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { itemTipFacts } from '../ui/components/drawer/ItemTip.jsx';
import { ItemInfo } from '../ui/components/drawer/ItemInfo.jsx';

/**
 * ⭐ A fishing tool's tooltip says the Bait it saves each catch, and a lure's says its chance to
 * break each catch it picks (`fishRules.js`); neither says anything when the number is 0.
 */

const rod = (baitSaving) => ({ id: 'itf_rod', name: 'Rod', equipSlot: 'hand', tool: { kind: 'fishing_rod', tier: 2, baitSaving } });
const lure = (breakChance) => ({ id: 'itf_lure', name: 'Lure', equipSlot: 'consumable', lure: { fish: ['itf_fish'], breakChance } });

afterEach(cleanup);

describe('the fishing lines on an item tooltip', () => {
    it('a rod that saves Bait says how much; one that saves none says nothing', () => {
        expect(itemTipFacts(rod(1)).baitSaving).toBe('Saves 1 Bait each catch');
        expect(itemTipFacts(rod(0)).baitSaving).toBeNull();
        const { container } = render(React.createElement(ItemInfo, { item: rod(2) }));
        expect(container.querySelector('[data-item-info-used="bait-saving"]').textContent).toBe('Saves 2 Bait each catch');
    });

    it('a lure that breaks says its chance; one that never breaks says nothing', () => {
        expect(itemTipFacts(lure(10)).breaks).toBe('10% chance to break each catch it picks');
        expect(itemTipFacts(lure(0)).breaks).toBeNull();
        const { container } = render(React.createElement(ItemInfo, { item: lure(5) }));
        expect(container.querySelector('[data-item-info-used="breaks"]').textContent).toBe('5% chance to break each catch it picks');
    });
});
