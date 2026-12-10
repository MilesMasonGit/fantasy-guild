// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getItem } from '../config/registries/itemRegistry.js';
import { SpriteLayerView, LOOT_TITLE_CLS } from '../ui/components/board/SpriteLayerView.jsx';
import { LOOT_NAME_REST_MS, RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { t } from '../i18n/index.js';
import { SPEECH_TONE } from '../ui/components/board/speechTone.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

// The outline a pile's art is drawn with, per item name.
const outlines = new Map();
vi.mock('../ui/components/base/TokenSprite.jsx', async (orig) => {
    const real = await orig();
    const PixelArt = (props) => { outlines.set(props.alt, props.outline ?? null); return real.PixelArt(props); };
    return { ...real, PixelArt };
});

/**
 * ⭐ **Floor loot answers the hover** (owner 2026-12-06): a white outline at once; a small plain title above it
 * once the pointer rests the hover moment (0.4 s; owner 2026-12-09: white, outlined, smaller than a
 * Token's name, no shimmer); the flight to the Bank starts as the pointer leaves, so
 * a sweep across the floor still collects. A pile the Bank cannot take says "Bank full" in the
 * reason bubbles' red on hover, and stays.
 */

const h = React.createElement;
const ORE = 'fixture_copper_ore';
const nameOf = (id) => getItem(id)?.name || id;
const at = (x, y) => ({ centre: { x, y } });
const pileEl = (c) => c.querySelector('[data-item-sprite]');
const piles = () => SpriteLayer.getSprites().filter(s => s.kind !== 'token');

beforeEach(() => {
    vi.useFakeTimers();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    GameState.state.board.sprites = [];
    outlines.clear();
    HTMLElement.prototype.animate = function () { return { cancel() {}, finished: Promise.resolve() }; };
});

afterEach(() => {
    cleanup();
    vi.useRealTimers();
    delete HTMLElement.prototype.animate;
});

/** One pile of ore on the floor, drawn. */
function onePile(qty = 2) {
    act(() => { SpriteLayer.addSprite('item', ORE, qty, at(400, 400)); });
    const view = render(h(SpriteLayerView));
    expect(pileEl(view.container)).not.toBeNull();
    return view;
}

/** A Bank with no room for a new kind of item. */
function fillBank() {
    GameState.state.inventory.maxSlots = 2;
    InventoryManager.addItem('fixture_oak_wood', 1);
    InventoryManager.addItem('fixture_charcoal', 1);
}

describe('⭐ floor loot on hover', () => {
    it('the rest is the hover moment', () => {
        expect(LOOT_NAME_REST_MS).toBe(RING_REST_MS);
        expect(LOOT_NAME_REST_MS).toBe(400);
    });

    it('⭐ hovered: a white outline at once; nothing collected while the pointer stays', () => {
        const { container } = onePile();
        expect(outlines.get(nameOf(ORE))).toBeNull();
        act(() => { fireEvent.mouseEnter(pileEl(container)); });
        expect(outlines.get(nameOf(ORE))).toBe('hover');
        expect(pileEl(container).getAttribute('data-loot-hovered')).toBe('true');
        act(() => { vi.advanceTimersByTime(5000); });
        expect(piles()).toHaveLength(1);
        expect(InventoryManager.getItemCount(ORE)).toBe(0);
    });

    it('⭐ its name after resting 0.4 s, not before', () => {
        const { container } = onePile();
        act(() => { fireEvent.mouseEnter(pileEl(container)); });
        act(() => { vi.advanceTimersByTime(LOOT_NAME_REST_MS - 1); });
        expect(container.querySelector('[data-loot-name]')).toBeNull();
        act(() => { vi.advanceTimersByTime(1); });
        const name = container.querySelector('[data-loot-name]');
        expect(name).not.toBeNull();
        expect(name.textContent).toBe(nameOf(ORE));
    });

    it('⭐ the title is small and plain: white, smaller than a Token name, no backing, no shimmer, above the pile', () => {
        const { container } = onePile();
        act(() => { fireEvent.mouseEnter(pileEl(container)); });
        act(() => { vi.advanceTimersByTime(LOOT_NAME_REST_MS); });
        const name = container.querySelector('[data-loot-name]');
        const cls = name.className;
        expect(cls).toContain('text-white');
        expect(cls).toContain('ui-text-body');
        expect(cls).not.toContain('ui-text-name');
        expect(cls).not.toContain('gi-name-backing');
        expect(cls).not.toContain('gi-name-shimmer');
        expect(name.hasAttribute('data-text')).toBe(false);
        expect(LOOT_TITLE_CLS).toBe(cls);
        // Above the pile: its box is anchored by its bottom, clear of the pile's top.
        const box = name.parentElement;
        expect(box.style.bottom).not.toBe('');
        expect(box.style.top).toBe('');
    });

    it('a full Bank: the red bubble stands above the title, both shown', () => {
        fillBank();
        const { container } = onePile();
        act(() => { fireEvent.mouseEnter(pileEl(container)); });
        act(() => { vi.advanceTimersByTime(LOOT_NAME_REST_MS); });
        const bubble = container.querySelector('[data-loot-bank-full]');
        const name = container.querySelector('[data-loot-name]');
        expect(bubble.parentElement).toBe(name.parentElement);
        expect(bubble.compareDocumentPosition(name) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('⭐ the flight starts as the pointer leaves: banked, gone from the floor, the outline and name with it', () => {
        const { container } = onePile(2);
        const el = pileEl(container);
        act(() => { fireEvent.mouseEnter(el); });
        act(() => { vi.advanceTimersByTime(LOOT_NAME_REST_MS); });
        act(() => { fireEvent.mouseLeave(el); });
        expect(piles()).toHaveLength(0);
        expect(InventoryManager.getItemCount(ORE)).toBe(2);
        expect(container.querySelector('[data-loot-name]')).toBeNull();
    });

    it('⭐ a sweep across the floor still collects every pile it crosses', () => {
        act(() => {
            SpriteLayer.addSprite('item', ORE, 1, at(300, 300));
            SpriteLayer.addSprite('item', 'fixture_oak_wood', 1, at(900, 300));
        });
        const { container } = render(h(SpriteLayerView));
        const els = [...container.querySelectorAll('[data-item-sprite]')];
        expect(els).toHaveLength(2);
        for (const el of els) {
            act(() => {
                fireEvent.mouseEnter(el);
                fireEvent.mouseLeave(el);
            });
        }
        expect(piles()).toHaveLength(0);
        expect(InventoryManager.getItemCount(ORE)).toBe(1);
        expect(InventoryManager.getItemCount('fixture_oak_wood')).toBe(1);
        // A quick sweep showed no name.
        expect(container.querySelector('[data-loot-name]')).toBeNull();
    });

    it('⭐ the Bank full: a red "Bank full" bubble on hover; the pile stays when the pointer leaves', () => {
        fillBank();
        const { container } = onePile();
        expect(container.querySelector('[data-loot-bank-full]')).toBeNull();
        act(() => { fireEvent.mouseEnter(pileEl(container)); });
        const bubble = container.querySelector('[data-loot-bank-full]');
        expect(bubble).not.toBeNull();
        expect(bubble.textContent).toBe(t('hoverMoment.lootBankFull'));
        expect(t('hoverMoment.lootBankFull')).toBe('Bank full');
        // The reason bubbles' red: the speech family's "can't" tone, the chamfer frame's red edition.
        expect(bubble.getAttribute('data-speech-tone')).toBe(SPEECH_TONE.CANT);
        expect(bubble.querySelector('.ui-frame-chamfer-red')).not.toBeNull();
        act(() => { fireEvent.mouseLeave(pileEl(container)); });
        expect(piles()).toHaveLength(1);
        expect(container.querySelector('[data-loot-bank-full]')).toBeNull();
    });

    it('a pile the Bank can take says nothing of room', () => {
        const { container } = onePile();
        act(() => { fireEvent.mouseEnter(pileEl(container)); });
        expect(container.querySelector('[data-loot-bank-full]')).toBeNull();
    });
});
