// @vitest-environment jsdom
// ⚠️ First: it must be in place before React loads.
import { renders } from './fixtures/renderCounter.js';
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Flags from '../systems/board/Flags.js';
import * as Orders from '../systems/board/Orders.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import { ALERT } from '../systems/board/boardEvents.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, tokenSpritePath } from '../config/registries/tokenRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { HOVER_REST_MS, RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { LIFT_ART_PX } from '../ui/components/board/hoverMoment.js';
import { nameFootOf, barNameDrop } from '../ui/components/board/matMarks.js';
import { boardScaleAt } from '../ui/components/base/TokenSprite.jsx';
import { setAlphaMaskForTests } from '../ui/utils/alphaHitTest.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));
/** Tokens the player may not move now, as an enemy in a fight is (`Movable.canPlayerMove`). */
const refused = new Set();
vi.mock('../systems/board/Movable.js', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        moveRefusal: (i) => (refused.has(i?.id) ? actual.IN_A_FIGHT : actual.moveRefusal(i)),
        canPlayerMove: (i) => !refused.has(i?.id) && actual.canPlayerMove(i)
    };
});

/**
 * ⭐ **The hover moment** (brief 970 P2, the owner's pick B with A's name strip): after the pointer
 * rests on a Token for 0.4 s, everything arrives as one moment: the Token lifts four art pixels and
 * leaves its footprint, one dark speech frame stands over it with its badges stacked (the gear, the
 * skill icon), its name shows below it on its strip, and its reach ring shows. A sweep mounts
 * nothing but outlines. A Token the player may not move gets the frame and the name, never the
 * lift. The gear of a choice still waiting stands in the frame at rest, pulsing, and the yellow '!'
 * no longer says it twice; a real problem keeps its '!'. Heroes keep their own name at 150 ms.
 */

registerTokenTypes({
    hm_station: {
        id: 'hm_station', name: 'HM Station', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 's_nature',
        config: { skill: 'hm_skill', skillRequired: 1, cycleTimeMs: 2000, xp: 1, inputs: [], outputs: [] },
        statements: [{ id: 'stm_hm_station', keyword: KEYWORD.STATION, payload: { skill: 'hm_skill' } }]
    },
    hm_foundation: {
        id: 'hm_foundation', name: 'HM Foundation', rarity: 'common', theme: 'fixture', uses: 1,
        sprite: 's_nature', foundation: { kind: 'wood', skill: 'hm_build' }
    }
});
registerRecipePools({
    hm_skill: [{
        id: 'hm_make', name: 'Make Coal', levelRequirement: 1,
        inputs: [], outputs: [{ itemId: 'item_coal', chance: 100, minQty: 1, maxQty: 1 }],
        durationMs: 2000, xp: 1
    }],
    hm_build: [{
        id: 'hm_build_station', name: 'Build Station', levelRequirement: 1,
        foundationKinds: ['wood'], inputs: [],
        outputs: [{ tokenId: 'hm_station', chance: 100, minQty: 1, maxQty: 1 }],
        durationMs: 1000, xp: 1
    }]
});

const h = React.createElement;
const later = (ms) => act(() => { vi.advanceTimersByTime(ms); });
const overlay = (c, id) => c.querySelector(`[data-token-overlay="${id}"]`);
const artBox = (c, id) => c.querySelector(`[data-token-art][data-token-id="${id}"]`);
const nameOf = (c, id) => overlay(c, id).querySelector('[data-token-name]');
const stripOf = (c, id) => overlay(c, id).querySelector(`[data-token-strip="${id}"]`);
const liftOf = (c, id) => artBox(c, id).querySelector('[data-token-lift]');
const lifted = (c, id) => liftOf(c, id).getAttribute('data-lifted') === 'true';
const footprintOf = (c, id) => artBox(c, id).querySelector('[data-token-footprint]');
const ring = (c) => c.querySelector('[data-near-ring]');
const zOf = (c, id) => Number(artBox(c, id).style.zIndex);
/** The art's unit at a fit of 1: one art pixel in mat units. */
const ART = boardScaleAt(1);

function mount() {
    const view = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
    const root = view.container.querySelector('[data-mat-board]');
    root.getBoundingClientRect = () => ({ left: 0, top: 0, width: matW(), height: matH(), right: matW(), bottom: matH(), x: 0, y: 0 });
    return { ...view, root };
}
const pointAt = (root, t) => fireEvent.pointerMove(root, { clientX: t.x, clientY: t.y });

beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    vi.useFakeTimers();
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    SpawnerSystem.resetAlerts();
    clearMat();
    refused.clear();
    GameState.state.heroes = [];
});
afterEach(() => {
    renders.stop();
    cleanup();
    vi.useRealTimers();
    document.body.classList.remove('gi-dnd-active');
});

describe('⭐ one moment at 0.4 s', () => {
    it('⭐ a sweep mounts nothing but outlines: no lift, no frame, no name, no ring, even past the old name rest', () => {
        const row = [300, 500, 700, 900, 1100].map(x => placeAt('fixture_producer', x, 500));
        const { container, root } = mount();
        for (const t of row) {
            pointAt(root, t);
            expect(artBox(container, t.id).getAttribute('data-outline')).toBe('hover');
            later(RING_REST_MS / 2);
            expect(container.querySelector('[data-token-name], [data-token-strip], [data-lifted="true"], [data-token-footprint]')).toBeNull();
            expect(ring(container)).toBeNull();
        }
        // The name no longer comes at the old 150 ms rest.
        pointAt(root, row[0]);
        later(HOVER_REST_MS + 10);
        expect(container.querySelector('[data-token-name]')).toBeNull();
    });

    it('⭐ at 0.4 s the lift, the frame, the name and the reach ring arrive together', () => {
        const f = placeAt('hm_foundation', 600, 500);
        const { container, root } = mount();
        pointAt(root, f);
        later(RING_REST_MS - 10);
        expect(lifted(container, f.id)).toBe(false);
        expect(nameOf(container, f.id)).toBeNull();
        expect(ring(container)).toBeNull();
        // At rest the Foundation's pick is missing: its gear alone stands in the frame.
        expect(stripOf(container, f.id).querySelector('[data-strip-skill]')).toBeNull();

        later(10);
        expect(lifted(container, f.id)).toBe(true);
        expect(nameOf(container, f.id).textContent).toBe('HM Foundation');
        expect(nameOf(container, f.id).getAttribute('data-name-place')).toBe('below');
        expect(ring(container)).not.toBeNull();
        const strip = stripOf(container, f.id);
        expect(strip.querySelector('[data-strip-gear] [data-station-gear="unset"]')).not.toBeNull();
        expect(strip.querySelector('[data-strip-skill="hm_build"]')).not.toBeNull();
        // Stacked top to bottom in one speech frame.
        expect(strip.querySelectorAll('[data-speech-tone]')).toHaveLength(1);
        expect(strip.querySelector('[data-strip-badges]').className).toContain('flex-col');

        fireEvent.pointerLeave(root);
        expect(lifted(container, f.id)).toBe(false);
        expect(nameOf(container, f.id)).toBeNull();
        expect(ring(container)).toBeNull();
    });

    it('⭐ the lift is the art alone, four art pixels up, frontmost among the Tokens; its hit circle stays on the ground', () => {
        const a = placeAt('fixture_producer', 600, 500);
        const b = placeAt('fixture_producer', 640, 560);
        const { container, root } = mount();
        const hit = container.querySelector(`[data-token-hit="${a.id}"]`);
        const before = { left: hit.style.left, top: hit.style.top };
        expect(zOf(container, a.id)).toBeLessThan(zOf(container, b.id));
        pointAt(root, a);
        later(RING_REST_MS);
        expect(lifted(container, a.id)).toBe(true);
        expect(parseFloat(liftOf(container, a.id).style.top)).toBe(-LIFT_ART_PX * ART);
        expect(liftOf(container, a.id).style.transform || '').toBe('');
        expect(liftOf(container, a.id).contains(hit)).toBe(false);
        expect({ left: hit.style.left, top: hit.style.top }).toEqual(before);
        expect(artBox(container, a.id).style.left).toBe(`${a.x - parseFloat(artBox(container, a.id).style.width) / 2}px`);
        // In front of the Token below it, still under every hero.
        expect(zOf(container, a.id)).toBeGreaterThan(zOf(container, b.id));
        // The engine still finds it where it stands.
        expect(Flags.tokenAtPoint({ x: a.x, y: a.y })?.id).toBe(a.id);
    });

    it('⭐ a Token the player may not move (an enemy in a fight) gets the frame and the name, no lift and no footprint', () => {
        const t = placeAt('fixture_producer', 600, 500);
        refused.add(t.id);
        const { container, root } = mount();
        const zBefore = zOf(container, t.id);
        pointAt(root, t);
        later(RING_REST_MS);
        expect(nameOf(container, t.id)).not.toBeNull();
        expect(stripOf(container, t.id).querySelector('[data-strip-skill="forestry"]')).not.toBeNull();
        expect(lifted(container, t.id)).toBe(false);
        expect(liftOf(container, t.id).style.top || '0px').toBe('0px');
        expect(footprintOf(container, t.id)).toBeNull();
        expect(zOf(container, t.id)).toBe(zBefore);
    });

    it('the frame stands on the art\'s drawn top edge, lifted with it; the name under the art\'s drawn foot', () => {
        const t = placeAt('fixture_producer', 600, 500);
        // The sprite's opaque part: rows 16 to 48 of 64.
        const mask = { width: 64, height: 64, data: new Uint8Array(64 * 64) };
        for (let y = 16; y < 48; y++) for (let x = 8; x < 56; x++) mask.data[y * 64 + x] = 255;
        setAlphaMaskForTests(tokenSpritePath('fixture_producer'), mask);
        const { container, root } = mount();
        pointAt(root, t);
        later(RING_REST_MS);
        const box = parseFloat(artBox(container, t.id).style.width);
        const artPx = 64 * ART;
        const artTop = (box - artPx) / 2;
        const strip = stripOf(container, t.id);
        expect(strip.getAttribute('data-anchor')).toBe(String(artTop + 16 * ART - LIFT_ART_PX * ART));
        expect(parseFloat(nameOf(container, t.id).style.top)).toBe(artTop + 48 * ART);
    });
});

describe('⭐ the gear in the frame, the yellow "!" gone for a choice waiting', () => {
    it('⭐ a station with no recipe: its gear in the frame at rest, pulsing, and no "!"; hovered, gear and skill', () => {
        const s = placeAt('hm_station', 600, 500);
        const { container, root } = mount();
        const strip = stripOf(container, s.id);
        expect(strip).not.toBeNull();
        expect(strip.querySelector('[data-station-gear="unset"] [data-gear-outline]')).not.toBeNull();
        expect(strip.querySelector('[data-strip-skill]')).toBeNull();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]')).toBeNull();
        expect(overlay(container, s.id).querySelector('[data-gear-centre]')).toBeNull();
        expect(nameOf(container, s.id)).toBeNull();

        pointAt(root, s);
        later(RING_REST_MS);
        const rested = stripOf(container, s.id);
        expect(rested.querySelector('[data-station-gear="unset"]')).not.toBeNull();
        expect(rested.querySelector('[data-strip-skill="hm_skill"]')).not.toBeNull();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]')).toBeNull();
    });

    it('the gear in the frame opens the card, and pressing it still grabs the Token', () => {
        const s = placeAt('hm_station', 600, 500);
        const onOpenRecipes = vi.fn();
        const view = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard, { onOpenRecipes }))));
        const button = stripOf(view.container, s.id).querySelector('[data-station-gear] button');
        fireEvent.click(button);
        expect(onOpenRecipes).toHaveBeenCalledWith(s.id);
        const ptr = (x, y) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y });
        act(() => {
            fireEvent.pointerDown(button, ptr(600, 440));
            fireEvent.pointerMove(document, ptr(640, 440));
        });
        act(() => { fireEvent.pointerMove(document, ptr(900, 600)); });
        later(50);
        expect(document.body.classList.contains('gi-dnd-active')).toBe(true);
        act(() => { fireEvent.pointerUp(document, ptr(600, 440)); });
    });

    it('a chosen recipe: no frame at rest; hovered, the gear still, the skill, and the output in the same frame with its tail', () => {
        const s = placeAt('hm_station', 600, 500);
        StationRecipe.setSelectedRecipe(s, 'hm_make');
        const { container, root } = mount();
        expect(stripOf(container, s.id)).toBeNull();
        pointAt(root, s);
        later(RING_REST_MS);
        const strip = stripOf(container, s.id);
        expect(strip.querySelector('[data-station-gear="set"]')).not.toBeNull();
        expect(strip.querySelector('[data-recipe-bubble="item_coal"] [data-bubble-sprite="item_coal"]')).not.toBeNull();
        expect(strip.querySelector('[data-speech-tail]')).not.toBeNull();
        expect(strip.querySelectorAll('[data-speech-tone]')).toHaveLength(1);
    });

    it('⭐ a real problem keeps its "!": a red one beside the waiting gear, a yellow one on a plain Token', () => {
        const s = placeAt('hm_station', 600, 500);
        s.alert = ALERT.NO_ROOM;
        const p = placeAt('fixture_producer', 1000, 500);
        p.alert = ALERT.INPUTS;
        const { container } = mount();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]').getAttribute('data-problem-severity')).toBe('cant');
        expect(stripOf(container, s.id).querySelector('[data-station-gear="unset"]')).not.toBeNull();
        expect(overlay(container, p.id).querySelector('[data-problem-mark]').getAttribute('data-problem-mark')).toBe(ALERT.INPUTS);
    });

    it('an engine "choose a recipe" alert draws no "!" while the gear says it', () => {
        const s = placeAt('hm_station', 600, 500);
        s.alert = ALERT.CHOOSE_RECIPE;
        const { container } = mount();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]')).toBeNull();
        expect(stripOf(container, s.id).querySelector('[data-station-gear="unset"]')).not.toBeNull();
    });
});

describe('a worked Token, heroes, and a drag', () => {
    const hero = (id, name) => ({
        id, name, spriteId: 'recruit', status: 'idle', level: 5,
        skills: { forestry: { level: 10, xp: 0 } }, hp: { current: 100, max: 100 }
    });

    it('⭐ a worked Token\'s name goes under its work bar', () => {
        const job = placeAt('fixture_producer', 900, 500);
        const idle = placeAt('fixture_producer', 400, 500);
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: job.x, y: job.y });
        expect(Flags.statusOf('h1')).toMatchObject({ state: 'working', instanceId: job.id });
        const { container, root } = mount();
        pointAt(root, job);
        later(RING_REST_MS);
        const box = parseFloat(artBox(container, job.id).style.width);
        const top = parseFloat(nameOf(container, job.id).style.top);
        expect(top).toBe(box / 2 + nameFootOf(job.typeId, 1) + barNameDrop(1) + 2 * ART);
        pointAt(root, idle);
        later(RING_REST_MS);
        expect(top).toBeGreaterThan(parseFloat(nameOf(container, idle.id).style.top));
    });

    it('⭐ heroes keep their name at 150 ms, under their feet', () => {
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: 600, y: 400 });
        const { container } = mount();
        const figure = container.querySelector('[data-board-hero="h1"]');
        const name = () => figure.querySelector('[data-token-name]');
        fireEvent.mouseEnter(figure);
        later(HOVER_REST_MS - 10);
        expect(name()).toBeNull();
        later(10);
        expect(name().textContent).toBe('Aela');
        expect(name().style.top).toContain('100%');
    });

    it('⭐ a drag starting clears the moment', () => {
        const t = placeAt('fixture_producer', 400, 300);
        const { container, root } = mount();
        pointAt(root, t);
        later(RING_REST_MS);
        expect(lifted(container, t.id)).toBe(true);
        const hit = container.querySelector(`[data-token-hit="${t.id}"]`);
        const ptr = (x, y) => ({ pointerId: 1, isPrimary: true, button: 0, clientX: x, clientY: y });
        act(() => {
            fireEvent.pointerDown(hit, ptr(400, 300));
            fireEvent.pointerMove(document, ptr(430, 300));
        });
        act(() => { fireEvent.pointerMove(document, ptr(900, 600)); });
        later(50);
        expect(document.body.classList.contains('gi-dnd-active')).toBe(true);
        expect(lifted(container, t.id)).toBe(false);
        expect(container.querySelector('[data-token-name], [data-token-strip], [data-token-footprint]')).toBeNull();
        act(() => { fireEvent.pointerUp(document, ptr(400, 300)); });
    });

    it('⭐ the moment redraws the rested Token alone (and the mat once); the old 150 ms rest redraws nothing', () => {
        const a = placeAt('fixture_producer', 500, 500);
        placeAt('fixture_producer', 800, 500);
        const { root } = mount();
        renders.start();
        pointAt(root, a);
        later(HOVER_REST_MS);
        renders.stop();
        expect(renders.of('MatToken'), JSON.stringify(renders.all())).toBe(1);
        expect(renders.commits()).toHaveLength(1);
        renders.start();
        later(RING_REST_MS - HOVER_REST_MS);
        renders.stop();
        expect(renders.of('MatToken'), JSON.stringify(renders.all())).toBe(1);
        expect(renders.of('MatHero')).toBe(0);
        expect(renders.commits()).toHaveLength(1);
        expect(BoardState.getTokenById(a.id)).toBeTruthy();
    });
});
