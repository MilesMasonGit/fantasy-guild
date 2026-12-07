// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { KitTab, kitTabClass } from '../ui/components/base/KitTab.jsx';
import { KitSearch } from '../ui/components/base/KitSearch.jsx';
import { PanelHeader, PANEL_TITLE_CLASS } from '../ui/components/base/CloseX.jsx';
import { GIModal } from '../ui/components/base/GIModal.jsx';
import { BankTab } from '../ui/components/drawer/BankTab.jsx';
import { Guidebook } from '../ui/components/limes/Guidebook.jsx';
import { openGuidebook, resetGuidebook } from '../ui/components/limes/guidebookStore.js';

vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **One kit on every side screen** (the owner's pick, kit C, with one change): the gold spaced
 * title on a strip with a line under it, chip tabs whose open one is filled gold with dark words
 * that have NO outline, a small search box in the title strip just left of the X, and the game's
 * thin scroll arrows instead of a scrollbar.
 */

const h = React.createElement;
const SRC = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const classes = (el) => el.className.split(/\s+/);

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    resetGuidebook();
});
afterEach(() => {
    cleanup();
    resetGuidebook();
});

describe('the kit pieces', () => {
    it('the open tab is filled gold with dark words and drops the text outline; a closed tab keeps it', () => {
        const { container } = render(h('div', null,
            h(KitTab, { on: true, 'data-t': 'on' }, 'Items'),
            h(KitTab, { on: false, 'data-t': 'off' }, 'Nodes')));
        const on = container.querySelector('[data-t="on"]');
        const off = container.querySelector('[data-t="off"]');
        expect(classes(on)).toEqual(expect.arrayContaining(['ui-pixel-edge', 'ui-kit-tab-on', 'bg-gi-gold', 'text-[#1a1206]', 'border-[var(--color-ui-gold)]']));
        expect(on.getAttribute('aria-pressed')).toBe('true');
        expect(on.dataset.kitTab).toBe('on');
        expect(classes(off)).toEqual(expect.arrayContaining(['ui-pixel-edge', 'bg-black/40', 'text-white']));
        expect(classes(off)).not.toContain('ui-kit-tab-on');
        expect(classes(off)).not.toContain('bg-gi-gold');
        expect(off.getAttribute('aria-pressed')).toBe('false');
        expect(kitTabClass(true)).toContain('ui-kit-tab-on');
    });

    it('a list of topics marks the open one as the page shown', () => {
        const { container } = render(h(KitTab, { on: true, current: true }, 'Bank'));
        expect(container.firstElementChild.getAttribute('aria-current')).toBe('page');
        expect(container.firstElementChild.hasAttribute('aria-pressed')).toBe(false);
    });

    it('the stylesheet takes the outline off the open tab\'s words, and only there', () => {
        const css = read('tailwind.css');
        const rule = css.match(/\.ui-kit-tab-on,\s*\.ui-kit-tab-on \*\s*\{([^}]*)\}/);
        expect(rule).not.toBeNull();
        expect(rule[1]).toMatch(/text-shadow:\s*none\s*!important/);
        // The global outline it beats (a class outranks `body *:not(...)`), still there for every other text.
        expect(css).toMatch(/body \*:not\(input\):not\(textarea\):not\(code\)\s*\{\s*text-shadow: var\(--text-outline-dark\) !important;/);
        // Unlayered, as the global outline is: a layered `!important` would turn the cascade around.
        const before = css.slice(0, rule.index).replace(/\/\*[\s\S]*?\*\//g, '');
        const depth = (before.match(/\{/g) || []).length - (before.match(/\}/g) || []).length;
        expect(depth).toBe(0);
    });

    it('the title strip: gold spaced capitals, a line under it, the search box just left of the X', () => {
        const onChange = vi.fn();
        const { container } = render(h(PanelHeader, { title: 'Item Bank', onClose: () => {} },
            h(KitSearch, { value: 'ore', onChange, placeholder: 'Search items…', clearLabel: 'Clear search' })));
        const strip = container.querySelector('[data-panel-header]');
        expect(classes(strip)).toEqual(expect.arrayContaining(['border-b', 'min-h-[44px]']));
        const title = strip.querySelector('[data-panel-title]');
        expect(title.textContent).toBe('Item Bank');
        for (const c of PANEL_TITLE_CLASS.split(' ')) expect(classes(title)).toContain(c);
        expect(PANEL_TITLE_CLASS).toBe('ui-text-title font-bold uppercase tracking-[0.12em] text-gi-gold');
        expect(strip.lastElementChild.hasAttribute('data-close-x')).toBe(true);
        const search = strip.lastElementChild.previousElementSibling;
        expect(search.hasAttribute('data-kit-search')).toBe(true);
        expect(classes(search)).toEqual(expect.arrayContaining(['ui-pixel-edge', 'w-44']));
        expect(search.querySelector('input').getAttribute('placeholder')).toBe('Search items…');
        fireEvent.click(search.querySelector('button[aria-label="Clear search"]'));
        expect(onChange).toHaveBeenCalledWith('');
    });

    it('an empty search box shows no clear button', () => {
        const { container } = render(h(KitSearch, { value: '', onChange: () => {}, placeholder: 'Search', clearLabel: 'Clear' }));
        expect(container.querySelector('button')).toBeNull();
    });

    it('a window\'s title wears it too', () => {
        render(h(GIModal, { isOpen: true, title: 'Settings', onClose: () => {} }, 'body'));
        const title = document.querySelector('[data-gi-modal] [data-panel-title]');
        expect(title.textContent).toBe('Settings');
        for (const c of PANEL_TITLE_CLASS.split(' ')) expect(classes(title)).toContain(c);
    });
});

describe('the screens on the kit', () => {
    it('the Bank: its title strip holds the search box beside the X; its tabs are kit tabs; its grid scrolls by the arrows', () => {
        InventoryManager.addItem('item_coins', 0);
        const { container } = render(h(DeckDndProvider, null, h(BankTab, { title: 'Item Bank', onClose: () => {} })));
        const strip = container.querySelector('[data-panel-header]');
        expect(strip.querySelector('[data-panel-title]').textContent).toBe('Item Bank');
        expect(strip.querySelector('[data-kit-search] input[data-bank-search]')).not.toBeNull();
        const tabs = container.querySelectorAll('[data-bank-tab]');
        expect(tabs.length).toBeGreaterThan(0);
        expect(tabs[0].dataset.kitTab).toBe('on');
        const list = container.querySelector('[data-bank-list]');
        expect(list.hasAttribute('data-scroll-list')).toBe(true);
        expect(list.className).not.toMatch(/custom-scrollbar/);
    });

    it('the Guidebook: topics are kit tabs, the open one gold; topics and page scroll by the arrows', () => {
        openGuidebook('bank');
        render(h(Guidebook));
        const open = document.querySelector('[data-guidebook-topic="bank"]');
        expect(open.dataset.kitTab).toBe('on');
        expect(classes(open)).toContain('ui-kit-tab-on');
        expect(document.querySelector('[data-guidebook-topic="combat"]').dataset.kitTab).toBe('off');
        expect(document.querySelector('[data-guidebook-page]').hasAttribute('data-scroll-list')).toBe(true);
        expect(open.closest('[data-scroll-list]')).not.toBeNull();
        expect(document.querySelector('[data-guidebook] [data-panel-title]').textContent).toBe('Guidebook');
        expect(document.querySelector('[data-guidebook-close]')).not.toBeNull();
    });

    // The rest, by their source: each uses the shared pieces, and its old look is gone.
    const SCREENS = [
        { file: 'ui/components/drawer/BankTab.jsx', uses: ['PanelHeader', 'KitSearch', 'KitTab', 'ArrowScrollList'], gone: [/custom-scrollbar/, /overflow-y-auto/, /ui-slot-empty/, /const BankSearch\b/] },
        { file: 'ui/components/drawer/BankDrawer.jsx', uses: [], gone: [/<PanelHeader/] },
        { file: 'ui/components/drawer/ShopPanel.jsx', uses: ['PanelHeader', 'ArrowScrollList'], gone: [/border-b border-gi-border\/40 min-h-\[44px\]/] },
        { file: 'ui/components/encyclopedia/EncyclopediaScreen.jsx', uses: ['PanelHeader', 'KitSearch', 'KitTab'], gone: [/pickClass/, /<h2 className="ui-text-title font-bold text-white">/] },
        { file: 'ui/components/encyclopedia/encyclopediaParts.jsx', uses: [], gone: [/export const SearchBox/] },
        { file: 'ui/components/limes/Guidebook.jsx', uses: ['PanelHeader', 'KitTab', 'ArrowScrollList'], gone: [/overflow-y-auto/, /bg-gi-gold text-\[#1a1206\]/] },
        { file: 'ui/modals/SettingsModal.jsx', uses: ['KitTab', 'ArrowScrollList'], gone: [/custom-scrollbar/, /border-l-2/] },
        { file: 'ui/components/base/GIModal.jsx', uses: ['PANEL_TITLE_CLASS'], gone: [/text-xl font-bold text-gi-primary/] },
        { file: 'ui/components/drawer/ItemDrawer.jsx', uses: ['PANEL_TITLE_CLASS', 'ArrowScrollList'], gone: [/ui-text-title font-bold text-gi-gold/] },
        { file: 'ui/components/atlas/WorldDrawer.jsx', uses: ['PANEL_TITLE_CLASS', 'ArrowScrollList'], gone: [/ui-text-title font-bold text-white/] },
        { file: 'ui/components/drawer/GuildUpgradeInspection.jsx', uses: ['PANEL_TITLE_CLASS', 'ArrowScrollList'], gone: [/ui-text-display font-bold text-white/] },
        { file: 'ui/components/hud/CatchUpOverlay.jsx', uses: ['PANEL_TITLE_CLASS', 'ArrowScrollList'], gone: [/aria-level=\{2\} className="ui-text-title font-bold text-gi-gold"/] }
    ];
    for (const { file, uses, gone } of SCREENS) {
        it(`${path.basename(file)} is on the kit`, () => {
            const text = read(file);
            for (const name of uses) expect(text, `${file} uses ${name}`).toMatch(new RegExp(`\\b${name}\\b`));
            for (const re of gone) expect(text, `${file} still has ${re}`).not.toMatch(re);
            // Every arrow list on a side screen is the thin one.
            const lists = text.match(/<ArrowScrollList\b[^>]*>/gs) || [];
            for (const tag of lists) expect(tag, `${file}: ${tag}`).toMatch(/\bcompact\b/);
        });
    }
});
