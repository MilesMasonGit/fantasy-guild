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
import { FLOAT_PEAK_ART_PX, pickWordsOf } from '../ui/components/board/hoverMoment.js';
import { BOB_STOPS, BOB_HOLD, bobTransform } from '../ui/components/board/lootBob.js';
import { nameFootOf, barNameDrop } from '../ui/components/board/matMarks.js';
import { boardScaleAt } from '../ui/components/base/TokenSprite.jsx';
import { setAlphaMaskForTests } from '../ui/utils/alphaHitTest.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { flagStatusLine } from '../ui/components/board/flagText.js';
import { pointerOn, pointerOff, matOf } from './fixtures/matHover.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));
/**
 * Sprite masks that load only when asked for (`preloadAlphaMask`), as a sprite's does in the game
 * until the pointer is first tested against it. jsdom loads no images.
 */
const lateMasks = vi.hoisted(() => new Map());
vi.mock('../ui/utils/alphaHitTest.js', async (importOriginal) => {
    const actual = await importOriginal();
    return {
        ...actual,
        preloadAlphaMask: (src) => {
            const mask = lateMasks.get(src);
            if (!mask) return actual.preloadAlphaMask(src);
            actual.setAlphaMaskForTests(src, mask);
            return Promise.resolve(mask);
        }
    };
});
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
 * ⭐ **The hover moment** (brief 970 P2, reworked by the owner's ruling on brief 1060 H1): after the
 * pointer rests on a Token for 0.4 s, everything arrives as one moment: the Token floats as floor
 * loot does (1 to 4 art pixels over about 2 s, its shadow on the ground; held up under reduced
 * motion), its name shows below it with its skill and level under it ("Forestry 1"), and its
 * reach ring shows. No badge frame, no gear, no skill badge. A sweep mounts nothing but outlines.
 * A Token the player may not move gets the name, never the float. A Token still waiting for a
 * choice says so at rest in a gold speech bubble holding its skill icon (no words), and rested on, shows its skill
 * icon in its centre; the yellow '!' no longer says it twice; a real problem keeps its '!'.
 * Heroes take the same moment: their name, and under it what they are doing (the hero bar's line).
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
    },
    // Its own sprite, so its mask is cached by no other test.
    hm_late_station: {
        id: 'hm_late_station', name: 'HM Late Station', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 's_hm_late_station',
        config: { skill: 'hm_skill', skillRequired: 1, cycleTimeMs: 2000, xp: 1, inputs: [], outputs: [] },
        statements: [{ id: 'stm_hm_late_station', keyword: KEYWORD.STATION, payload: { skill: 'hm_skill' } }]
    }
});
registerRecipePools({
    hm_skill: [{
        id: 'hm_make', name: 'Make Coal', levelRequirement: 7,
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
const nameText = (c, id) => nameOf(c, id).firstElementChild.textContent;
const skillLineOf = (c, id) => nameOf(c, id).querySelector('[data-token-skill]');
const speechOf = (c, id) => overlay(c, id).querySelector(`[data-token-speech="${id}"]`);
const pickOf = (c, id) => overlay(c, id).querySelector('[data-pick]');
const centreSkillOf = (c, id) => overlay(c, id).querySelector('[data-bubble-row="centre"] [data-pick-skill]');
const liftOf = (c, id) => artBox(c, id).querySelector('[data-token-lift]');
const lifted = (c, id) => liftOf(c, id).getAttribute('data-lifted') === 'true';
/** The art that floats: the sprite's art layer, as a pile of loot's. */
const floatOf = (c, id) => artBox(c, id).querySelector('.gi-sprite-hover');
const ring = (c) => c.querySelector('[data-near-ring]');
const zOf = (c, id) => Number(artBox(c, id).style.zIndex);
/** What the old look B drew: none of it is drawn any more. */
const BADGES = '[data-token-strip], [data-strip-skill], [data-station-gear], [data-token-footprint]';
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
    vi.unstubAllGlobals();
    document.body.classList.remove('gi-dnd-active');
});

describe('⭐ one moment at 0.4 s', () => {
    it('⭐ a sweep mounts nothing but outlines: no float, no name, no ring, even past the old name rest', () => {
        const row = [300, 500, 700, 900, 1100].map(x => placeAt('fixture_producer', x, 500));
        const { container, root } = mount();
        for (const t of row) {
            pointAt(root, t);
            expect(artBox(container, t.id).getAttribute('data-outline')).toBe('hover');
            later(RING_REST_MS / 2);
            expect(container.querySelector('[data-token-name], [data-token-speech], [data-lifted="true"], .gi-sprite-hover')).toBeNull();
            expect(ring(container)).toBeNull();
        }
        // The name no longer comes at the old 150 ms rest.
        pointAt(root, row[0]);
        later(HOVER_REST_MS + 10);
        expect(container.querySelector('[data-token-name]')).toBeNull();
    });

    it('⭐ at 0.4 s the float, the name with its skill and level, and the reach ring arrive together; no badges', () => {
        const t = placeAt('fixture_producer', 600, 500);
        const { container, root } = mount();
        pointAt(root, t);
        later(RING_REST_MS - 10);
        expect(lifted(container, t.id)).toBe(false);
        expect(floatOf(container, t.id)).toBeNull();
        expect(nameOf(container, t.id)).toBeNull();

        later(10);
        expect(lifted(container, t.id)).toBe(true);
        expect(floatOf(container, t.id)).not.toBeNull();
        expect(nameText(container, t.id)).toBe('Fixture Producer');
        expect(nameOf(container, t.id).getAttribute('data-name-place')).toBe('below');
        // Under the name: the skill's icon, its name and the level the card shows. No tool.
        const line = skillLineOf(container, t.id);
        expect(line.textContent).toBe('Forestry 1');
        expect(line.getAttribute('data-token-skill')).toBe('forestry');
        expect(line.querySelector('img')).not.toBeNull();
        expect(container.querySelector(BADGES)).toBeNull();
        // A plain node has nothing to pick: nothing in its centre.
        expect(overlay(container, t.id).querySelector('[data-bubble-row="centre"]')).toBeNull();

        fireEvent.pointerLeave(root);
        expect(lifted(container, t.id)).toBe(false);
        expect(floatOf(container, t.id)).toBeNull();
        expect(nameOf(container, t.id)).toBeNull();
    });

    it('⭐ the float is the loot\'s: the art alone, from one art pixel up, its shadow left on the ground, set down on leaving', () => {
        const a = placeAt('fixture_producer', 600, 500);
        const b = placeAt('fixture_producer', 640, 560);
        const { container, root } = mount();
        const hit = container.querySelector(`[data-token-hit="${a.id}"]`);
        const before = { left: hit.style.left, top: hit.style.top };
        expect(zOf(container, a.id)).toBeLessThan(zOf(container, b.id));
        pointAt(root, a);
        later(RING_REST_MS);
        const art = floatOf(container, a.id);
        expect(art.style.transform).toBe(bobTransform(BOB_STOPS[0], ART));
        expect(BOB_STOPS[0]).toBe(1);
        // The box itself does not move: the art floats inside it, as a pile of loot's does.
        expect(liftOf(container, a.id).style.top || '').toBe('');
        expect(liftOf(container, a.id).style.transform || '').toBe('');
        expect(liftOf(container, a.id).contains(hit)).toBe(false);
        expect({ left: hit.style.left, top: hit.style.top }).toEqual(before);
        expect(artBox(container, a.id).style.left).toBe(`${a.x - parseFloat(artBox(container, a.id).style.width) / 2}px`);
        // In front of the Token below it, still under every hero.
        expect(zOf(container, a.id)).toBeGreaterThan(zOf(container, b.id));
        // The engine still finds it where it stands.
        expect(Flags.tokenAtPoint({ x: a.x, y: a.y })?.id).toBe(a.id);

        fireEvent.pointerLeave(root);
        // The same art layer, set back down.
        const sprite = artBox(container, a.id).querySelector('img:not([data-sprite-shadow])').parentElement;
        expect(sprite.style.transform || '').toBe('');
    });

    it('⭐ with reduced motion the float is held up, as loot\'s is', () => {
        vi.stubGlobal('matchMedia', (q) => ({ matches: /reduce/.test(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
        const t = placeAt('fixture_producer', 600, 500);
        const { container, root } = mount();
        pointAt(root, t);
        later(RING_REST_MS);
        expect(floatOf(container, t.id).style.transform).toBe(bobTransform(BOB_HOLD, ART));
    });

    it('⭐ a Token the player may not move (an enemy in a fight) gets the name and its line, no float', () => {
        const t = placeAt('fixture_producer', 600, 500);
        refused.add(t.id);
        const { container, root } = mount();
        const zBefore = zOf(container, t.id);
        pointAt(root, t);
        later(RING_REST_MS);
        expect(nameText(container, t.id)).toBe('Fixture Producer');
        expect(skillLineOf(container, t.id).textContent).toBe('Forestry 1');
        expect(lifted(container, t.id)).toBe(false);
        expect(floatOf(container, t.id)).toBeNull();
        expect(zOf(container, t.id)).toBe(zBefore);
    });

    it('the speech stands on the art\'s drawn top edge, the float\'s peak higher while it floats; the name under the drawn foot', () => {
        const t = placeAt('hm_station', 600, 500);
        // The sprite's opaque part: rows 16 to 48 of 64.
        const mask = { width: 64, height: 64, data: new Uint8Array(64 * 64) };
        for (let y = 16; y < 48; y++) for (let x = 8; x < 56; x++) mask.data[y * 64 + x] = 255;
        setAlphaMaskForTests(tokenSpritePath('hm_station'), mask);
        const { container, root } = mount();
        const box = parseFloat(artBox(container, t.id).style.width);
        const artPx = 64 * ART;
        const artTop = (box - artPx) / 2;
        expect(speechOf(container, t.id).getAttribute('data-anchor')).toBe(String(artTop + 16 * ART));
        pointAt(root, t);
        later(RING_REST_MS);
        expect(FLOAT_PEAK_ART_PX).toBe(Math.max(...BOB_STOPS));
        // A Token waiting for a choice keeps its bubble on the resting top.
        expect(speechOf(container, t.id).getAttribute('data-anchor')).toBe(String(artTop + 16 * ART));
        expect(parseFloat(nameOf(container, t.id).style.top)).toBe(artTop + 48 * ART);
    });
});

describe('⭐ a choice waiting: its skill icon in the Pick bubble at rest, and in the centre on the rest', () => {
    it('⭐ a station with no recipe: its skill icon in a gold bubble at rest, no "!"; rested on, its skill icon in the centre and its skill with no level', () => {
        const s = placeAt('hm_station', 600, 500);
        const { container, root } = mount();
        expect(pickOf(container, s.id).getAttribute('data-pick')).toBe('hm_skill');
        expect(pickOf(container, s.id).textContent).toBe('');
        expect(pickOf(container, s.id).getAttribute('data-speech-tone')).toBe('attention');
        expect(centreSkillOf(container, s.id)).toBeNull();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]')).toBeNull();
        expect(nameOf(container, s.id)).toBeNull();

        pointAt(root, s);
        later(RING_REST_MS);
        expect(pickOf(container, s.id).getAttribute('data-pick')).toBe('hm_skill');
        expect(centreSkillOf(container, s.id).getAttribute('data-pick-skill')).toBe('hm_skill');
        expect(overlay(container, s.id).querySelector('[data-problem-mark]')).toBeNull();
        // Nothing chosen, no level yet: the card shows none either.
        expect(skillLineOf(container, s.id).textContent).toBe('hm_skill');
        expect(skillLineOf(container, s.id).hasAttribute('data-token-level')).toBe(false);
        expect(container.querySelector(BADGES)).toBeNull();
    });

    it('⭐ the Pick bubble stays where it rests when the hover lifts the art', () => {
        const s = placeAt('hm_station', 600, 500);
        const { container, root } = mount();
        const rest = speechOf(container, s.id).getAttribute('data-anchor');
        const restBottom = speechOf(container, s.id).style.bottom;
        pointAt(root, s);
        later(RING_REST_MS);
        expect(lifted(container, s.id)).toBe(true);
        expect(speechOf(container, s.id).getAttribute('data-anchor')).toBe(rest);
        expect(speechOf(container, s.id).style.bottom).toBe(restBottom);
    });

    it('⭐ the bubble stands on the art\'s drawn top at rest, before the pointer has ever touched the art', async () => {
        const src = tokenSpritePath('hm_late_station');
        expect(src).toBeTruthy();
        // The sprite's opaque part starts 3 art pixels down.
        const mask = { width: 64, height: 64, data: new Uint8Array(64 * 64) };
        for (let y = 3; y < 60; y++) for (let x = 4; x < 60; x++) mask.data[y * 64 + x] = 255;
        lateMasks.set(src, mask);
        const s = placeAt('hm_late_station', 600, 500);
        const { container, root } = mount();
        await act(async () => {});
        const box = parseFloat(artBox(container, s.id).style.width);
        const artTop = (box - 64 * ART) / 2;
        const drawnTop = String(artTop + 3 * ART);
        expect(speechOf(container, s.id).getAttribute('data-anchor')).toBe(drawnTop);
        const restBottom = speechOf(container, s.id).style.bottom;
        pointAt(root, s);
        later(RING_REST_MS);
        expect(speechOf(container, s.id).getAttribute('data-anchor')).toBe(drawnTop);
        expect(speechOf(container, s.id).style.bottom).toBe(restBottom);
    });

    it('⭐ a Foundation shows its build skill in its Pick bubble; rested on, its build skill in its centre with the name, and no reach ring', () => {
        const f = placeAt('hm_foundation', 600, 500);
        const { container, root } = mount();
        expect(pickOf(container, f.id).getAttribute('data-pick')).toBe('hm_build');
        pointAt(root, f);
        later(RING_REST_MS - 10);
        expect(ring(container)).toBeNull();
        expect(centreSkillOf(container, f.id)).toBeNull();
        later(10);
        // Any Token can be moved anywhere, so a Foundation's reach decides nothing: no ring.
        expect(ring(container)).toBeNull();
        expect(nameText(container, f.id)).toBe('HM Foundation');
        expect(pickOf(container, f.id).getAttribute('data-pick')).toBe('hm_build');
        expect(centreSkillOf(container, f.id).getAttribute('data-pick-skill')).toBe('hm_build');
        fireEvent.pointerLeave(root);
        expect(ring(container)).toBeNull();
        expect(centreSkillOf(container, f.id)).toBeNull();
        expect(pickOf(container, f.id)).not.toBeNull();
    });

    it('a chosen recipe: nothing at rest; rested on, its output alone in a speech bubble with its tail, the recipe\'s level under the name', () => {
        const s = placeAt('hm_station', 600, 500);
        StationRecipe.setSelectedRecipe(s, 'hm_make');
        const { container, root } = mount();
        expect(speechOf(container, s.id)).toBeNull();
        pointAt(root, s);
        later(RING_REST_MS);
        const speech = speechOf(container, s.id);
        expect(pickOf(container, s.id)).toBeNull();
        expect(centreSkillOf(container, s.id)).toBeNull();
        expect(speech.querySelector('[data-drop-bubble="item_coal"] [data-bubble-sprite="item_coal"]')).not.toBeNull();
        expect(speech.querySelector('[data-speech-tail]')).not.toBeNull();
        expect(speech.querySelectorAll('[data-speech-tone]')).toHaveLength(1);
        expect(skillLineOf(container, s.id).textContent).toBe('hm_skill 7');
    });

    it('⭐ a real problem keeps its reason: a red one beside the waiting bubble, a gold one on a plain Token', () => {
        const s = placeAt('hm_station', 600, 500);
        s.alert = ALERT.NO_ROOM;
        const p = placeAt('fixture_producer', 1000, 500);
        p.alert = ALERT.INPUTS;
        const { container } = mount();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]').getAttribute('data-problem-severity')).toBe('cant');
        expect(pickOf(container, s.id)).not.toBeNull();
        expect(overlay(container, p.id).querySelector('[data-problem-mark]').getAttribute('data-problem-mark')).toBe(ALERT.INPUTS);
    });

    it('an engine "choose a recipe" alert draws no reason while the Pick bubble says it', () => {
        const s = placeAt('hm_station', 600, 500);
        s.alert = ALERT.CHOOSE_RECIPE;
        const { container } = mount();
        expect(overlay(container, s.id).querySelector('[data-problem-mark]')).toBeNull();
        expect(pickOf(container, s.id)).not.toBeNull();
    });

    it('the words, by what is waited for: the Pick bubble accessible name', () => {
        expect(pickWordsOf(null)).toBeNull();
        expect(pickWordsOf({ show: true }, 'smithing')).toBe('Pick Recipe');
        expect(pickWordsOf({ show: true }, 'faith')).toBe('Pick Prayer');
        expect(pickWordsOf({ show: true, isFoundation: true }, 'construction')).toBe('Pick Building');
        expect(pickWordsOf({ show: true, isField: true }, 'farming')).toBe('Pick Crop');
        expect(pickWordsOf({ show: true, isLaboratory: true }, 'science')).toBe('Pick Research');
        expect(pickWordsOf({ show: true, isHideout: true }, 'crime')).toBe('Pick Target');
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
        // The Token's level, not the hero's.
        expect(skillLineOf(container, job.id).textContent).toBe('Forestry 1');
        pointAt(root, idle);
        later(RING_REST_MS);
        expect(top).toBeGreaterThan(parseFloat(nameOf(container, idle.id).style.top));
    });

    const heroFigure = (c, id = 'h1') => c.querySelector(`[data-board-hero="${id}"]`);
    const doingOf = (c, id = 'h1') => heroFigure(c, id).querySelector(`[data-token-name] [data-hero-doing="${id}"]`);

    it('⭐ a hero takes the same 0.4 s moment: the name under their feet, what they are doing under it', () => {
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: 600, y: 400 });
        const { container } = mount();
        const name = () => heroFigure(container).querySelector('[data-token-name]');
        pointerOn(heroFigure(container));
        later(RING_REST_MS - 10);
        expect(name()).toBeNull();
        later(10);
        expect(name().firstElementChild.textContent).toBe('Aela');
        expect(name().querySelector('[data-token-skill]')).toBeNull();
        expect(name().style.top).toContain('100%');
        expect(doingOf(container).textContent).toBe(flagStatusLine('h1'));
        pointerOff(matOf(container));
        expect(name()).toBeNull();
    });

    it('⭐ the line is the hero bar\'s own: Working, and something else once the job is gone', () => {
        const job = placeAt('fixture_producer', 900, 500);
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: job.x, y: job.y });
        expect(Flags.statusOf('h1')).toMatchObject({ state: 'working', instanceId: job.id });
        const { container } = mount();
        pointerOn(heroFigure(container));
        later(RING_REST_MS);
        expect(doingOf(container).textContent).toBe('Working: Fixture Producer');
        // Read again each second while rested on: the job goes, the line follows.
        act(() => { Orders.sendHome('h1'); });
        later(1000);
        expect(doingOf(container).textContent).toBe(flagStatusLine('h1'));
        expect(doingOf(container).textContent).not.toBe('Working: Fixture Producer');
    });

    it('⭐ a healing hero says so with the time left, and the clock runs while rested on', () => {
        GameState.state.heroes = [hero('h1', 'Aela')];
        Orders.orderAt('h1', { x: 600, y: 400 });
        Object.assign(GameState.state.heroes[0], { status: 'wounded', woundedRemainingMs: 192000, hp: { current: 20, max: 100 } });
        const { container } = mount();
        pointerOn(heroFigure(container));
        later(RING_REST_MS);
        expect(doingOf(container).textContent).toBe('Healing 3m 12s');
        act(() => { GameState.state.heroes[0].woundedRemainingMs = 191000; });
        later(1000);
        expect(doingOf(container).textContent).toBe('Healing 3m 11s');
    });

    it('⭐ resting on a hero redraws that hero alone, once; the old 150 ms rest redraws nothing', () => {
        placeAt('fixture_producer', 900, 500);
        GameState.state.heroes = [hero('h1', 'Aela'), hero('h2', 'Bryn')];
        Orders.orderAt('h1', { x: 600, y: 400 });
        Orders.orderAt('h2', { x: 300, y: 400 });
        const { container } = mount();
        pointerOn(heroFigure(container));
        renders.start();
        later(HOVER_REST_MS);
        renders.stop();
        expect(renders.of('MatHeroBody'), JSON.stringify(renders.all())).toBe(0);
        renders.start();
        later(RING_REST_MS - HOVER_REST_MS);
        renders.stop();
        expect(renders.of('MatHeroBody'), JSON.stringify(renders.all())).toBe(1);
        expect(renders.of('MatToken')).toBe(0);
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
        expect(container.querySelector('[data-token-name], [data-token-speech]')).toBeNull();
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
