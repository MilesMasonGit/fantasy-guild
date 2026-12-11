// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render, cleanup } from '@testing-library/react';
import { getItem } from '../config/registries/itemRegistry.js';
import { SKILLS } from '../config/registries/skillRegistry.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { CELL_STATE } from '../systems/world/frontier.js';
import { ItemCostLine, SkillNeedLine, COST_NUMBER, SHOW_BEST_HERO } from '../ui/components/base/CostLine.jsx';
import { PriceRows, CellTip } from '../ui/components/atlas/WorldPrice.jsx';

/**
 * Every full cost list reads its costs the same way: an item-cost line (the amount needed on the
 * shared item bar, outlined green or red by the Bank, "In bank: 1k" under it) and a skill line (the
 * level needed, outlined blue when a hero meets it, grey when not). Every number is white.
 */

const h = React.createElement;
afterEach(cleanup);

const one = (el) => render(el).container;
const read = (p) => readFileSync(path.resolve(__dirname, '../ui/components', p), 'utf8');

describe('the item-cost line', () => {
    it('outlines green when the Bank has enough and red when not', () => {
        const ok = one(h(ItemCostLine, { itemId: 'item_copper_ore', need: 5, have: 8 }));
        const okBar = ok.querySelector('[data-item-bar]');
        expect(ok.querySelector('[data-cost-line]').getAttribute('data-cost-enough')).toBe('true');
        expect(okBar.style.borderColor).toBe('var(--color-ui-green)');
        expect(okBar.style.boxShadow).toContain('var(--color-ui-green)');
        expect(okBar.style.background).toBe('rgb(14, 29, 20)');
        cleanup();
        const short = one(h(ItemCostLine, { itemId: 'item_copper_ore', need: 12, have: 3 }));
        const shortBar = short.querySelector('[data-item-bar]');
        expect(short.querySelector('[data-cost-line]').getAttribute('data-cost-enough')).toBe('false');
        expect(shortBar.style.borderColor).toBe('var(--color-ui-red)');
        expect(shortBar.style.background).toBe('rgb(34, 14, 19)');
    });

    it('shows the item, its registry name and the amount needed, short on the bar and exact on hover', () => {
        const c = one(h(ItemCostLine, { itemId: 'item_cut_stone', need: 1250, have: 1034 }));
        const bar = c.querySelector('[data-item-bar]');
        expect(bar.querySelector('[data-item-bar-name]').textContent).toBe(getItem('item_cut_stone').name);
        expect(bar.querySelector('[data-item-bar-count]').textContent).toBe('×1.2k');
        expect(bar.querySelector('[data-item-bar-count-exact]').textContent).toBe('×1,250');
        // A cost line is an item bar: no tooltip of its own, not even its item's.
        expect(bar.hasAttribute('data-item-tip')).toBe(false);
        expect(bar.getAttribute('data-tip')).toBe('');
    });

    it('writes In bank under the bar in short form, with no tooltip and never a browser title', () => {
        const c = one(h(ItemCostLine, { itemId: 'item_cut_stone', need: 1250, have: 1034 }));
        const under = c.querySelector('[data-cost-under="bank"]');
        expect(under.textContent).toBe('In bank: 1k');
        // An empty tip: nothing shows, and a tip on what holds the line does not reach it.
        expect(under.getAttribute('data-tip')).toBe('');
        expect(c.querySelector('[data-tip]:not([data-tip=""]), [data-item-tip], [title]')).toBeNull();
    });

    it('keeps every number white, on a red line too', () => {
        const c = one(h(ItemCostLine, { itemId: 'item_oak_plank', need: 1250, have: 3 }));
        expect(COST_NUMBER).toBe('var(--color-ui-white)');
        for (const sel of ['[data-item-bar-count]', '[data-item-bar-count-exact]']) {
            expect(c.querySelector(sel).className).toContain('text-[var(--color-ui-white)]');
            expect(c.querySelector(sel).className).not.toMatch(/danger|red/);
        }
        expect(c.querySelector('[data-cost-under-number]').style.color).toBe(COST_NUMBER);
        cleanup();
        const still = one(h(ItemCostLine, { itemId: 'item_oak_plank', need: 12, have: 3 }));
        expect(still.querySelector('[data-item-bar-count]').className).toContain('text-[var(--color-ui-white)]');
    });

    it('an amount whose short and exact forms read the same stands still: one number, no swap on hover', () => {
        const c = one(h(ItemCostLine, { itemId: 'item_oak_plank', need: 12, have: 3 }));
        const counts = c.querySelectorAll('[data-item-bar-count], [data-item-bar-count-exact]');
        expect(counts).toHaveLength(1);
        expect(counts[0].textContent).toBe('×12');
        expect(counts[0].className).not.toMatch(/group-hover|transition|opacity/);
        cleanup();
        // A long one still turns exact on hover.
        const long = one(h(ItemCostLine, { itemId: 'item_oak_plank', need: 1250, have: 3 }));
        expect(long.querySelector('[data-item-bar-count]').textContent).toBe('×1.2k');
        expect(long.querySelector('[data-item-bar-count-exact]').textContent).toBe('×1,250');
        expect(long.querySelector('[data-item-bar-count]').className).toContain('group-hover:opacity-0');
    });

    it('reads coins as an item like any other', () => {
        const c = one(h(ItemCostLine, { itemId: COIN_ITEM_ID, need: 300, have: 2450 }));
        expect(c.querySelector('[data-item-bar-name]').textContent).toBe(getItem(COIN_ITEM_ID).name);
        expect(c.querySelector('[data-item-bar-count]').textContent).toBe('×300');
        expect(c.querySelector('[data-cost-under="bank"]').textContent).toBe('In bank: 2.4k');
    });
});

describe('the skill-requirement line', () => {
    it('outlines blue when a hero meets it and greys it when not, the level white either way', () => {
        const met = one(h(SkillNeedLine, { skillId: 'mining', need: 12, best: 15 }));
        const metBar = met.querySelector('[data-item-bar]');
        expect(met.querySelector('[data-cost-line]').getAttribute('data-cost-met')).toBe('true');
        expect(metBar.style.borderColor).toBe('rgb(77, 124, 255)');
        expect(metBar.querySelector('[data-item-bar-name]').textContent).toBe(SKILLS.mining.name);
        expect(metBar.querySelector('[data-item-bar-count]').textContent).toBe('Lv 12');
        expect(metBar.querySelector('[data-item-bar-count] span').style.color).toBe(COST_NUMBER);
        expect(metBar.querySelector('[data-grey]')).toBeNull();
        cleanup();
        const unmet = one(h(SkillNeedLine, { skillId: 'mining', need: 20, best: 12 }));
        const unmetBar = unmet.querySelector('[data-item-bar]');
        expect(unmet.querySelector('[data-cost-line]').getAttribute('data-cost-met')).toBe('false');
        expect(unmetBar.style.borderColor).toBe('rgb(66, 78, 91)');
        // The skill's icon takes the owner's off grey; the bar itself is not filtered, so the level stays white.
        expect(unmetBar.querySelector('[data-grey="off"]').style.filter).toBe('var(--grey-off)');
        expect(unmetBar.style.filter).toBe('');
        expect(unmetBar.querySelector('[data-item-bar-count] span').style.color).toBe(COST_NUMBER);
    });

    it('writes the best hero under the bar while the switch is on', () => {
        const c = one(h(SkillNeedLine, { skillId: 'mining', need: 20, best: 12 }));
        const under = c.querySelector('[data-cost-under="best"]');
        if (!SHOW_BEST_HERO) {
            expect(under).toBeNull();
            return;
        }
        expect(under.textContent).toBe('Best hero: 12');
        expect(c.querySelector('[data-cost-under-number]').style.color).toBe(COST_NUMBER);
    });

    it('has no tooltips: not its name on the bar, not the exact number under it', () => {
        const c = one(h(SkillNeedLine, { skillId: 'mining', need: 20, best: 1234 }));
        expect(c.querySelector('[data-item-bar]').getAttribute('data-tip')).toBe('');
        expect(c.querySelector('[data-tip]:not([data-tip=""]), [data-item-tip], [title]')).toBeNull();
    });
});

describe('every full cost list uses the shared lines', () => {
    const price = {
        items: [{ itemId: 'item_copper_ore', need: 5, have: 8, short: false }, { itemId: 'item_cut_stone', need: 1250, have: 1034, short: true }],
        skills: [{ skill: 'mining', need: 12, have: 15, short: false }, { skill: 'smithing', need: 20, have: 12, short: true }],
        coins: { need: 300, have: 2450, short: false },
        dropped: [],
        met: false
    };

    it('the Atlas side panel Price: items, skills and coins', () => {
        const c = one(h(PriceRows, { price }));
        expect(c.querySelectorAll('[data-cost-line="item"]')).toHaveLength(3);
        expect(c.querySelectorAll('[data-cost-line="skill"]')).toHaveLength(2);
        expect(c.querySelector('[data-world-price-item="item_cut_stone"]').getAttribute('data-cost-enough')).toBe('false');
        expect(c.querySelector('[data-world-price-skill="smithing"]').getAttribute('data-cost-met')).toBe('false');
        expect(c.querySelector('[data-world-price-coins]').getAttribute('data-cost-item')).toBe(COIN_ITEM_ID);
    });

    it('the hex hover box: its skills as skill lines with no hovers, its costs and yields as sprites', () => {
        const cell = { id: 'c1', state: CELL_STATE.FRONTIER, terrain: 'Meadow', outputs: ['item_copper_ore'], price };
        const c = one(h(CellTip, { cell }));
        expect(c.querySelector('[data-cost-line="item"]')).toBeNull();
        expect([...c.querySelectorAll('[data-cost-line="skill"]')].map(el => el.getAttribute('data-cost-met'))).toEqual(['true', 'false']);
        expect(c.querySelector('[data-tip]:not([data-tip=""]), [data-item-tip]')).toBeNull();
        expect(c.querySelectorAll('[data-world-tip-sprite]')).toHaveLength(2 + 1 + 1);
    });

    it.each([
        ['board/TokenCard.jsx', 'ItemCostLine'],
        ['drawer/GuildUpgradeInspection.jsx', 'ItemCostLine'],
        ['atlas/WorldPrice.jsx', 'SkillNeedLine'],
        ['board/RecipeList.jsx', 'ItemCostLine'],
        ['board/RecipeList.jsx', 'SkillNeedLine']
    ])('%s builds its costs from %s', (file, line) => {
        expect(read(file)).toContain(`<${line}`);
    });
});
