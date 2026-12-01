// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { useUIModals } from '../ui/hooks/useUIModals.js';
import { TokenInspectPopup } from '../ui/components/board/TokenInspectPopup.jsx';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **Right-click closes the Token card** (brief 1060 C1, T-840): a right-click anywhere outside the
 * card (bare mat, a hero, a panel) closes it, and so does a right-click on the same Token again; a
 * right-click on another Token moves the card to it, as before.
 */

const h = React.createElement;
const RECT = { top: 100, left: 100, right: 132, bottom: 132, width: 32, height: 32 };

/**
 * `useUIModals` and the popup drawn from its selection as `ReactRoot` does; two Tokens that open
 * their card on a right-click as `MatToken` does; a hero that stops its right-click as `MatHero`
 * does (it opens the hero's drawer); bare mat.
 */
function Harness({ api, tokens }) {
    const ui = useUIModals();
    api.ui = ui;
    const sel = ui.inspect.selection;
    return h(React.Fragment, null,
        h('div', { 'data-test-mat': '' },
            ...tokens.map(t => h('div', {
                key: t.id,
                'data-token-id': t.id,
                onContextMenu: (e) => { e.preventDefault(); ui.inspect.set('token', t.typeId, { rect: RECT, instanceId: t.id }); }
            }, h('div', { 'data-token-hit': t.id }))),
            h('button', { type: 'button', 'data-test-hero': '', onContextMenu: (e) => { e.preventDefault(); e.stopPropagation(); } })),
        h('aside', { 'data-test-panel': '' }, 'a panel'),
        sel?.type === 'token' && sel.source?.instanceId != null
            ? h(TokenInspectPopup, { typeId: sel.id, instanceId: sel.source.instanceId, anchorRect: sel.source.rect, onClose: () => ui.inspect.clear() })
            : null
    );
}

let api;
let a;
let b;
const q = (sel) => document.querySelector(sel);
const shownFor = () => api.ui.inspect.selection?.source?.instanceId ?? null;
const rightClick = (el) => act(() => { fireEvent.contextMenu(el); });

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.heroes = [];
    clearMat();
    a = placeAt('fixture_station', 400, 300);
    b = placeAt('fixture_station', 800, 300);
    api = {};
    render(h(DndContext, null, h(Harness, { api, tokens: [a, b] })));
    rightClick(q(`[data-token-hit="${a.id}"]`));
});
afterEach(() => cleanup());

describe('⭐ right-click and the Token card', () => {
    it('a right-click opens the card on its Token (as before)', () => {
        expect(shownFor()).toBe(a.id);
        expect(q('[data-token-card-popup]')).not.toBeNull();
    });

    it('⭐ a right-click on bare mat closes it', () => {
        rightClick(q('[data-test-mat]'));
        expect(shownFor()).toBeNull();
        expect(q('[data-token-card-popup]')).toBeNull();
    });

    it('⭐ a right-click on a hero closes it, though the hero keeps its right-click to itself', () => {
        rightClick(q('[data-test-hero]'));
        expect(shownFor()).toBeNull();
    });

    it('⭐ a right-click on a panel closes it', () => {
        rightClick(q('[data-test-panel]'));
        expect(shownFor()).toBeNull();
    });

    it('⭐ a right-click on the same Token again closes it', () => {
        rightClick(q(`[data-token-hit="${a.id}"]`));
        expect(shownFor()).toBeNull();
        expect(q('[data-token-card-popup]')).toBeNull();
        // And a third opens it again.
        rightClick(q(`[data-token-hit="${a.id}"]`));
        expect(shownFor()).toBe(a.id);
    });

    it('⭐ a right-click on another Token moves the card to it', () => {
        rightClick(q(`[data-token-hit="${b.id}"]`));
        expect(shownFor()).toBe(b.id);
        expect(q('[data-token-card-popup]')).not.toBeNull();
    });

    it('a right-click inside the card leaves it open', () => {
        rightClick(q('[data-token-card-popup] [data-token-card]') || q('[data-token-card-popup]'));
        expect(shownFor()).toBe(a.id);
    });
});
