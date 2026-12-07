// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import { ALERT, BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { EventBus } from '../systems/core/EventBus.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { setLit } from '../ui/components/board/supportLit.js';
import { setWorkable } from '../ui/components/board/orderLit.js';
import { highlightType, HIGHLIGHT_ATTR } from '../ui/components/board/tokenHighlight.js';
import { applyLimesMark, limesTargetSelector, LIMES_TARGET, LIMES_MARK_ATTR } from '../ui/components/limes/limesMark.js';
import { outlineSubjects, BANNER_OUTLINE_ATTR } from '../ui/components/notifications/bannerHighlight.js';
import { isSummonType } from '../config/registries/summonRules.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ **Outlines mean something** (brief 970 P3, concept_polish_pass §1): a Token at rest wears no
 * outline unless it is telling the player something. Every Token in the game, laid on the mat and
 * left alone, has none; each outline that means something still draws when its reason is there: a
 * workable Token while a hero is carried (green), a booster lighting up, the Token Summary's and a
 * Limes step's gold attention, a hovered banner's subject. A stuck Token draws none: its reason
 * bubble says it. (Hover, the card's gold,
 * Find matches and the appear flash: `HoverMoment`, `MapModes`, `MatControlsFind`, `HitAnimations`.)
 */

const h = React.createElement;
const ATTENTION = [LIMES_MARK_ATTR, HIGHLIGHT_ATTR, BANNER_OUTLINE_ATTR, 'data-banner-pulse', 'data-find'];
const artOf = (c, id) => c.querySelector(`[data-token-art][data-token-id="${id}"]`);
const outlineOf = (c, id) => artOf(c, id).getAttribute('data-outline');

function mount() {
    return render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
}

beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    SpawnerSystem.resetAlerts();
    GameState.state.heroes = [];
    clearMat();
});
afterEach(() => {
    cleanup();
    act(() => { setLit([]); setWorkable([]); });
    highlightType(null);
    applyLimesMark(null);
    outlineSubjects([]);
});

/** One of every Token type in the game on the mat, on a grid; summons are called, never laid. */
function everyTokenOnMat() {
    const placed = [];
    let i = 0;
    for (const def of Object.values(getAllTokenTypes())) {
        if (isSummonType(def)) continue;
        placed.push(placeAt(def.id, 80 + (i % 18) * 100, 80 + Math.floor(i / 18) * 100));
        i++;
    }
    return placed;
}

describe('⭐ at rest: no outline on any Token', () => {
    it('⭐ every Token in the game, left alone on the mat: no outline, no ring, no attention mark', () => {
        const placed = everyTokenOnMat();
        expect(placed.length).toBeGreaterThan(50);
        const { container } = mount();
        for (const t of placed) {
            const art = artOf(container, t.id);
            expect(art, t.typeId).not.toBeNull();
            expect(art.getAttribute('data-outline'), t.typeId).toBeNull();
            expect(art.querySelector('[data-sprite-ring]'), t.typeId).toBeNull();
            for (const attr of ATTENTION) expect(art.hasAttribute(attr), `${t.typeId} ${attr}`).toBe(false);
        }
    }, 30000);
});

describe('⭐ each outline that means something still draws', () => {
    it('⭐ a problem draws no outline: its reason bubble says it', async () => {
        const t = placeAt('token_copper_ore_vein', 600, 500);
        const { container } = mount();
        expect(outlineOf(container, t.id)).toBeNull();
        await act(async () => {
            BoardState.getTokenById(t.id).alert = ALERT.INPUTS;
            EventBus.publish(BOARD_EVENTS.ALERT_CHANGED, { instanceId: t.id, alert: ALERT.INPUTS });
        });
        expect(outlineOf(container, t.id)).toBeNull();
        await act(async () => {
            BoardState.getTokenById(t.id).alert = null;
            EventBus.publish(BOARD_EVENTS.ALERT_CHANGED, { instanceId: t.id, alert: null });
        });
        expect(outlineOf(container, t.id)).toBeNull();
    });

    it('⭐ drag highlights: a workable Token while a hero is carried (green), a booster lighting up (white)', () => {
        const a = placeAt('token_copper_ore_vein', 600, 500);
        const b = placeAt('token_oak_tree', 900, 500);
        const { container } = mount();
        act(() => setWorkable([a.id]));
        expect(outlineOf(container, a.id)).toBe('work');
        expect(outlineOf(container, b.id)).toBeNull();
        act(() => setLit([b.id]));
        expect(outlineOf(container, b.id)).toBe('hover');
        act(() => { setWorkable([]); setLit([]); });
        expect(outlineOf(container, a.id)).toBeNull();
        expect(outlineOf(container, b.id)).toBeNull();
    });

    it('⭐ attention in gold: the Token Summary’s type, a Limes step’s target, a hovered banner’s subject; each drawn by the style sheet', () => {
        const t = placeAt('token_redberry_bush', 600, 500);
        const { container } = mount();
        highlightType('token_redberry_bush');
        expect(artOf(container, t.id).getAttribute(HIGHLIGHT_ATTR)).toBe('true');
        highlightType(null);
        applyLimesMark(limesTargetSelector({ kind: LIMES_TARGET.TOKEN_TYPE, id: 'token_redberry_bush' }));
        expect(artOf(container, t.id).hasAttribute(LIMES_MARK_ATTR)).toBe(true);
        applyLimesMark(null);
        outlineSubjects([{ type: 'token', id: t.id }], 'gold');
        expect(artOf(container, t.id).getAttribute(BANNER_OUTLINE_ATTR)).toBe('gold');
        outlineSubjects([]);
        for (const attr of ATTENTION) expect(artOf(container, t.id).hasAttribute(attr)).toBe(false);

        const css = ['src/styles/components.css', 'src/tailwind.css']
            .map(f => fs.readFileSync(path.resolve(f), 'utf8')).join('\n');
        expect(css).toMatch(/\[data-summary-highlight="true"\], \[data-limes-mark\] \{\s*filter: drop-shadow\(2px 0 0 #facc15\)/);
        expect(css).toMatch(/\[data-banner-outline="gold"\] \{\s*filter: drop-shadow\(2px 0 0 #facc15\)/);
    });
});
