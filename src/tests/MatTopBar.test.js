// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, act, cleanup, fireEvent } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../systems/board/boardEvents.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { summariseMat, rowLabel } from '../systems/board/MatSummary.js';
import {
    MatTopBar, MAT_TOP_BAR_PX, MatLogo, SHOW_MAT_COUNTS, TOP_BAR_BOARD_PX, TOP_BAR_INNER_PX, TOP_BAR_WOOD,
    TOP_BAR_GAP_PX, LOGO_WORDS_MIN_BAR_PX, CREST_SCALE, TOP_BAR_CREST_SRC, barSpanFromEdges, topBarWindowPx,
    TOP_BAR_WINDOW_MIN_PX, TOP_BAR_WINDOW_SHARE, topBarWindowMaxPx
} from '../ui/components/board/MatTopBar.jsx';
import { MatCoinCount, COIN_SLOT_LINE_PX, COIN_SLOT_PAD_PX } from '../ui/components/board/MatCoinCount.jsx';
import { wholePx } from '../ui/hooks/useWholeWidth.js';
import { FRAME_BAND_PX } from '../ui/components/base/PixelFrame.jsx';
import { hallCameraSides } from './fixtures/hallCameraSides.js';
import { MatCapBadge, liveMatSummary } from '../ui/components/board/MatCapBadge.jsx';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as MatCap from '../systems/board/MatCap.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import fs from 'node:fs';
import path from 'node:path';
import { MatRegionName, liveRegionName } from '../ui/components/board/MatRegionName.jsx';
import { MatUpkeepBadge } from '../ui/components/board/MatUpkeepBadge.jsx';
import { HOVER_HIDE_DELAY_MS } from '../ui/hooks/useHoverOpen.js';
import { MapModeBanner } from '../ui/components/board/MatModeControls.jsx';
import { MAP_MODE, setMapMode } from '../ui/hooks/useMapMode.js';
import {
    REGION_BANNER_SCALE, REGION_WINDOW_PX, REGION_WINDOW_LINE_PX, regionWindowNeedPx
} from '../ui/components/board/MatRegionName.jsx';
import { setLiveMatFit, setLiveMatEdges, resetLiveMatEdgesForTests } from '../ui/components/board/MatFitContext.jsx';
import { matW } from '../config/matGeometry.js';
import { PixelFrame } from '../ui/components/base/PixelFrame.jsx';
import * as Atlas from '../systems/atlas/Atlas.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';

/**
 * Token Lifecycle feedback **B2.1** — the mat's top bar and the Token cap
 * badge.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const tokenDef = (id, name, extra = {}) => ({
    id, name, tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null, sprite: 's_nature', ...extra
});
registerTokenTypes({
    fixture_mb_oak: tokenDef('fixture_mb_oak', 'Bar Oak Forest'),
    fixture_mb_bench: tokenDef('fixture_mb_bench', 'Bar Workbench'),
    fixture_mb_tree: tokenDef('fixture_mb_tree', 'Bar Tree'),
    fixture_mb_vein: tokenDef('fixture_mb_vein', 'Bar Vein'),
    fixture_mb_gear: tokenDef('fixture_mb_gear', 'Bar Gear Bench'),
    fixture_mb_forest: tokenDef('fixture_mb_forest', 'Bar Forest', { spawner: { spawns: [{ typeId: 'fixture_mb_tree', weight: 1 }], allowance: 2, intervalMs: 10000, upkeep: [] } }),
    fixture_mb_hall: tokenDef('fixture_mb_hall', 'Bar Hall', { isGuildHall: true })
});

// --- The pure summary --------------------------------------------------------

const t = (typeId, extra = {}) => ({ id: `${typeId}_${Math.random()}`, typeId, ...extra });
const readers = {
    nameOf: (id) => ({ oak: 'Oak Forest', bench: 'Workbench', tree: 'Oak Tree', vein: 'Iron Vein', hall: 'Guild Hall' }[id] || id),
    isExcluded: (i) => i.typeId === 'hall',
};

describe('summariseMat (Token Summary)', () => {
    const layouts = {
        oak: { section: 'forestry', anchor: 'Oak Forest', rank: 0 },
        tree: { section: 'forestry', anchor: 'Oak Forest', rank: 1 },
        bench: { section: 'crafting', anchor: 'Workbench', rank: 0 },
        vein: { section: 'general', anchor: 'Iron Vein', rank: 0 }
    };
    const withLayout = {
        ...readers,
        layoutOf: (id) => layouts[id],
        sectionName: (s) => ({ forestry: 'Forestry', crafting: 'Crafting', general: 'General' }[s]),
        statusOf: (i) => ({ status: i.status || 'idle', missing: !!i.missing })
    };

    it('one row per type with working, idle and blocked counts', () => {
        const s = summariseMat([
            t('oak', { status: 'working' }), t('oak', { status: 'working' }), t('oak', { status: 'idle' }),
            t('oak', { status: 'blocked' }), t('oak', { status: 'idle' }), t('bench')
        ], withLayout);
        const oak = s.sections.flatMap(x => x.rows).find(r => r.typeId === 'oak');
        expect(oak).toMatchObject({ count: 5, working: 2, idle: 2, blocked: 1 });
        expect('off' in oak).toBe(false);
        expect(rowLabel(oak)).toBe('Oak Forest ×5');
        expect(s.total).toBe(6);
    });

    it('placed and spawned Tokens of one type share a row; the Guild Hall is left out', () => {
        const s = summariseMat([t('hall'), t('tree'), t('tree', { origin: 'spawned' })], withLayout);
        expect(s.total).toBe(2);
        expect(s.sections.flatMap(x => x.rows).map(r => [r.typeId, r.count])).toEqual([['tree', 2]]);
    });

    it('⭐ rows missing items come first; the rest sit under sections (General last), a spawner right before what it spawns', () => {
        const s = summariseMat([
            t('vein'), t('tree'), t('oak'), t('bench'), t('bench', { status: 'blocked', missing: true })
        ], withLayout);
        expect(s.pinned.map(r => r.typeId)).toEqual(['bench']);
        expect(s.sections.map(x => x.name)).toEqual(['Forestry', 'General']);
        expect(s.sections[0].rows.map(r => r.typeId)).toEqual(['oak', 'tree']);
    });

    it('a block that is not a lack of items does not pin', () => {
        const s = summariseMat([t('oak', { status: 'blocked' })], withLayout);
        expect(s.pinned).toEqual([]);
        expect(s.sections[0].rows[0].blocked).toBe(1);
    });
});

// --- The bar and the badge ---------------------------------------------------

const badgeText = (c) => {
    const badge = c.querySelector('[data-mat-cap-badge]');
    return `${badge.querySelector('[data-item-bar-name]').textContent} ${badge.querySelector('[data-mat-cap-count]').textContent}`;
};

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    GameState.state.heroes = [];
    clearMat();
    setMatTuning('tokenCap', 12);
});

afterEach(() => {
    cleanup();
    resetMatTuning();
});

describe('MatTopBar (FB-28)', () => {
    it('is a slim strip with left, middle and right slots', () => {
        const { container } = render(React.createElement(MatTopBar, {
            left: React.createElement('span', { 'data-l': true }, 'L'),
            right: React.createElement('span', { 'data-r': true }, 'R')
        }));
        const bar = container.querySelector('[data-mat-top-bar]');
        expect(bar.style.height).toBe(`${MAT_TOP_BAR_PX}px`);
        expect(bar.querySelector('[data-mat-top-bar-left] [data-l]')).not.toBeNull();
        expect(bar.querySelector('[data-mat-top-bar-right] [data-r]')).not.toBeNull();
        expect(bar.querySelector('[data-mat-top-bar-middle]')).not.toBeNull();
    });

    // On the table side of the Hall camera, which is gone while the camera rests on the sky
    // (HallCamera.test.js).
    it('is drawn on the playmat and not on the Guild Hall upgrade screen', () => {
        const { code, mat } = hallCameraSides();
        expect([...code.matchAll(/<MatTopBar\b/g)]).toHaveLength(1);
        expect(mat).toContain('<MatTopBar');
    });
});

describe('⭐ Token Summary (MatCapBadge)', () => {
    const rows = () => [...document.body.querySelectorAll('[data-token-summary-row]')].map(r => r.getAttribute('data-token-summary-row'));
    const panel = () => document.body.querySelector('[data-token-summary]');
    const badgeOf = (c) => c.querySelector('[data-mat-cap-badge]');

    it('shows placed and spawned Tokens against the cap, the Guild Hall not counted', () => {
        placeAt('fixture_mb_hall', 800, 500);
        placeAt('fixture_mb_oak', 160, 160);
        placeAt(BoardState.createTokenInstance('fixture_mb_tree', null, null, BoardState.ORIGIN.SPAWNED), 320, 160);
        const { container } = render(React.createElement(MatCapBadge));
        expect(badgeText(container)).toBe('Tokens 2/12');
    });

    it('updates live when a Token is placed or removed', () => {
        const { container } = render(React.createElement(MatCapBadge));
        expect(badgeText(container)).toBe('Tokens 0/12');
        const oak = placeAt('fixture_mb_oak', 160, 160);
        act(() => { EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: oak.id, typeId: oak.typeId }); });
        expect(badgeText(container)).toBe('Tokens 1/12');
        BoardState.removeToken(oak.id);
        act(() => { EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: oak.id, x: 160, y: 160, typeId: null }); });
        expect(badgeText(container)).toBe('Tokens 0/12');
    });

    it('updates live when the Mat Tuner changes the cap', () => {
        const { container } = render(React.createElement(MatCapBadge));
        act(() => { setMatTuning('tokenCap', 20); });
        expect(badgeText(container)).toBe('Tokens 0/20');
    });

    it('⭐ hover opens the summary, as Upkeep does; no tooltip in its place', () => {
        placeAt('fixture_mb_oak', 160, 160);
        const { container } = render(React.createElement(MatCapBadge));
        expect(panel()).toBeNull();
        fireEvent.mouseEnter(badgeOf(container));
        expect(panel()).not.toBeNull();
        expect(panel().textContent).toContain('Tokens 1/12');
        expect(document.body.querySelector('[data-top-bar-tip]')).toBeNull();
        expect(document.body.textContent).not.toMatch(/Click for/);
        // What counts toward the cap, once the tooltip that said it is gone; endgame sites count like any Token.
        expect(panel().querySelector('[data-token-summary-note]').textContent).toContain('the Guild Hall doesn’t');
        expect(panel().textContent).not.toMatch(/endgame/i);
    });

    it('⭐ it stays while the pointer crosses into it, and closes once the pointer has left both', () => {
        vi.useFakeTimers();
        try {
            const { container } = render(React.createElement(MatCapBadge));
            fireEvent.mouseEnter(badgeOf(container));
            fireEvent.mouseLeave(badgeOf(container));
            act(() => { vi.advanceTimersByTime(HOVER_HIDE_DELAY_MS - 50); });
            expect(panel()).not.toBeNull();
            fireEvent.mouseEnter(panel());
            act(() => { vi.advanceTimersByTime(HOVER_HIDE_DELAY_MS * 4); });
            expect(panel()).not.toBeNull();
            fireEvent.mouseLeave(panel());
            act(() => { vi.advanceTimersByTime(HOVER_HIDE_DELAY_MS - 50); });
            expect(panel()).not.toBeNull();
            act(() => { vi.advanceTimersByTime(100); });
            expect(panel()).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });

    it('Esc and a click elsewhere close it at once; a click on it does not; Enter opens it from the keyboard', () => {
        const { container } = render(React.createElement(MatCapBadge));
        fireEvent.mouseEnter(badgeOf(container));
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(panel()).toBeNull();

        fireEvent.mouseEnter(badgeOf(container));
        fireEvent.pointerDown(document.body);
        expect(panel()).toBeNull();

        fireEvent.mouseEnter(badgeOf(container));
        fireEvent.pointerDown(panel());
        expect(panel()).not.toBeNull();
        fireEvent.keyDown(document, { key: 'Escape' });

        fireEvent.keyDown(badgeOf(container), { key: 'Enter' });
        expect(panel()).not.toBeNull();
        fireEvent.keyDown(badgeOf(container), { key: 'Enter' });
        expect(panel()).toBeNull();
    });

    it('lists one row per type with status counts, missing items first, then sections', () => {
        placeAt('fixture_mb_hall', 800, 500);
        placeAt('fixture_mb_oak', 160, 160);
        placeAt(BoardState.createTokenInstance('fixture_mb_tree', null, null, BoardState.ORIGIN.SPAWNED), 320, 160);
        placeAt(BoardState.createTokenInstance('fixture_mb_tree', null, null, BoardState.ORIGIN.SPAWNED), 480, 160);
        const bench = placeAt('fixture_mb_bench', 640, 160);
        bench.alert = ALERT.INPUTS;
        // A Token an old save marked with the retired Disallow reads as any other.
        const vein = placeAt('fixture_mb_vein', 160, 480);
        vein.disallowed = true;
        const gear = placeAt('fixture_mb_gear', 320, 480);
        gear.alert = ALERT.CHOOSE_RECIPE;

        const { container } = render(React.createElement(MatCapBadge));
        fireEvent.mouseEnter(badgeOf(container));
        expect(rows()[0]).toBe('fixture_mb_bench');
        expect(rows().sort()).toEqual(['fixture_mb_bench', 'fixture_mb_gear', 'fixture_mb_oak', 'fixture_mb_tree', 'fixture_mb_vein']);
        const row = (id) => panel().querySelector(`[data-token-summary-row="${id}"]`);
        expect(row('fixture_mb_tree').textContent).toContain('Bar Tree ×2');
        expect(row('fixture_mb_bench').querySelector('[data-status-count="blocked"]').textContent).toBe('1 blocked');
        expect(row('fixture_mb_vein').querySelector('[data-status-count="off"]')).toBeNull();
        expect(row('fixture_mb_vein').textContent).not.toContain('disallowed');
        expect(row('fixture_mb_gear').querySelector('[data-status-count="idle"]')).not.toBeNull();
        expect(panel().querySelector('[data-token-summary-pinned]').textContent).toContain('Bar Workbench');
        expect(panel().textContent).toContain('Tokens 6/12');
        expect(row('fixture_mb_hall')).toBeNull();
    });

    it('a spawner waiting on a full mat reads as blocked, not pinned', () => {
        const sp = placeAt('fixture_mb_forest', 160, 160);
        const { container } = render(React.createElement(MatCapBadge));
        vi.spyOn(SpawnerSystem, 'spawnerAlertOf').mockImplementation((id) => (id === sp.id ? { alert: ALERT.SPAWN_MAT_FULL } : null));
        fireEvent.mouseEnter(badgeOf(container));
        const row = panel().querySelector('[data-token-summary-row="fixture_mb_forest"]');
        expect(row.querySelector('[data-status-count="blocked"]')).not.toBeNull();
        expect(panel().querySelector('[data-token-summary-pinned]')).toBeNull();
        vi.restoreAllMocks();
    });

    it('hovering a row highlights that type on the mat and leaving clears it', () => {
        placeAt('fixture_mb_oak', 160, 160);
        const art = (typeId) => {
            const el = document.createElement('div');
            el.setAttribute('data-token-art', 'true');
            el.setAttribute('data-token-type', typeId);
            document.body.appendChild(el);
            return el;
        };
        const a = art('fixture_mb_oak');
        const b = art('fixture_mb_oak');
        const c = art('fixture_mb_tree');
        const { container } = render(React.createElement(MatCapBadge));
        fireEvent.mouseEnter(badgeOf(container));
        const rowEl = panel().querySelector('[data-token-summary-row="fixture_mb_oak"]');
        fireEvent.mouseEnter(rowEl);
        expect([a, b, c].map(e => e.hasAttribute('data-summary-highlight'))).toEqual([true, true, false]);
        fireEvent.mouseLeave(rowEl);
        expect([a, b, c].some(e => e.hasAttribute('data-summary-highlight'))).toBe(false);
        fireEvent.mouseEnter(rowEl);
        fireEvent.keyDown(document, { key: 'Escape' });
        expect(a.hasAttribute('data-summary-highlight')).toBe(false);
        [a, b, c].forEach(e => e.remove());
    });

    it('the open summary redraws when a Tokens problem clears', () => {
        const bench = placeAt('fixture_mb_bench', 160, 160);
        bench.alert = ALERT.INPUTS;
        const { container } = render(React.createElement(MatCapBadge));
        fireEvent.mouseEnter(badgeOf(container));
        expect(panel().querySelector('[data-token-summary-pinned]')).not.toBeNull();
        bench.alert = null;
        act(() => { EventBus.publish(BOARD_EVENTS.ALERT_CHANGED, { instanceId: bench.id, alert: null }); });
        expect(panel().querySelector('[data-token-summary-pinned]')).toBeNull();
    });

    it('the live summary agrees with MatCap on the count', () => {
        placeAt('fixture_mb_hall', 800, 500);
        placeAt('fixture_mb_oak', 160, 160);
        placeAt(BoardState.createTokenInstance('fixture_mb_tree', null, null, BoardState.ORIGIN.SPAWNED), 320, 160);
        const s = liveMatSummary();
        expect(s.total).toBe(MatCap.tokenCount());
    });
});

describe('⭐ the bar as one signboard (top bar layout A)', () => {
    const regionBar = (c) => c.querySelector('[data-mat-region-name]');

    beforeEach(() => resetLiveMatEdgesForTests());
    afterEach(() => {
        resetLiveMatEdgesForTests();
        vi.restoreAllMocks();
    });

    /** jsdom lays nothing out: each part's drawn width by its data attribute. */
    const fakeWidths = (widths) => {
        vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
            const key = Object.keys(widths).find(k => this.hasAttribute(k));
            const width = key ? widths[key] : 0;
            return { left: 0, right: width, width, top: 0, bottom: 0, height: 0, x: 0, y: 0 };
        });
    };

    it('⭐ one framed signboard the bar\'s 64 px tall: the studs frame round two hard bands of wood, its shadow under it', () => {
        const { container } = render(React.createElement(MatTopBar));
        const bar = container.querySelector('[data-mat-top-bar]');
        expect(MAT_TOP_BAR_PX).toBe(64);
        expect(bar.style.height).toBe('64px');
        const board = bar.querySelector('[data-mat-top-bar-board]');
        expect(board.getAttribute('data-pixel-frame')).toBe('studs');
        expect(board.style.height).toBe(`${TOP_BAR_BOARD_PX}px`);
        // The frame's hard shadow (4 px down and right) fills the bar's foot.
        expect(TOP_BAR_BOARD_PX + 4).toBe(MAT_TOP_BAR_PX);
        expect(TOP_BAR_INNER_PX).toBe(TOP_BAR_BOARD_PX - 2 * FRAME_BAND_PX);
        expect(board.querySelector('[data-pixel-frame-shadow]')).not.toBeNull();
        // Its right-hand part is trimmed at the bar's end, the mat's edge; nothing is cut top or bottom.
        expect(bar.className).toContain('[overflow-x:clip]');
        expect(bar.className).not.toMatch(/\boverflow-hidden\b/);
        // Hard bands: each colour stops where the next starts, no smooth gradient.
        expect(TOP_BAR_WOOD).toBe('linear-gradient(#3b2414 0 50%, #331f11 50% 100%)');
        expect(board.querySelector('[data-mat-top-bar-wood]').style.background).toContain('linear-gradient');
        // The three parts stand inside the frame.
        for (const end of ['left', 'middle', 'right']) {
            expect(board.querySelector(`.ui-frame-studs [data-mat-top-bar-${end}]`)).not.toBeNull();
        }
    });

    it('⭐ the bar stands on the mat\'s drawn edges, rounded to whole px: never a fixed width', () => {
        const { container } = render(React.createElement(MatTopBar));
        const bar = container.querySelector('[data-mat-top-bar]');
        act(() => setLiveMatEdges(156.5, 1903.6875));
        expect(barSpanFromEdges({ left: 156.5, right: 1903.6875 })).toEqual({ left: 157, width: 1747 });
        expect(bar.style.width).toBe('1747px');
        expect(bar.getAttribute('data-bar-width')).toBe('1747');
        // jsdom's column starts at 0: the margin is the rounded edge.
        expect(bar.style.marginLeft).toBe('157px');
        expect(bar.className).toContain('self-start');
        // A wider mat: the bar follows.
        act(() => setLiveMatEdges(100.4, 2000.6));
        expect(bar.style.width).toBe('1901px');
        expect(bar.style.marginLeft).toBe('100px');
        expect(barSpanFromEdges(null)).toBeNull();
    });

    const mountWholeBar = (fallback = null) => render(React.createElement(MatTopBar, {
        left: React.createElement(MatLogo, { logoSrc: '/no-such-logo.png', crestSrc: '/no-such-crest.png' }),
        middle: React.createElement(MapModeBanner, { fallback }),
        right: React.createElement(MatRegionName, { readName: () => ({ name: 'Elderfield', practical: 'Starter Camp' }), readBanner: () => 'b_village' })
    }));

    it('⭐ left: a crest and the game\'s name in the display type; right: the place\'s banner window; middle: empty with no mode on', () => {
        const { container } = mountWholeBar();
        const left = container.querySelector('[data-mat-top-bar-left]');
        const logo = left.querySelector('[data-mat-logo="text"]');
        const crest = logo.querySelector('svg[data-mat-logo-crest="code"]');
        expect(crest.getAttribute('shape-rendering')).toBe('crispEdges');
        // A whole multiple of its 12 x 15 art that fits inside the frame, on a whole pixel.
        expect(CREST_SCALE).toBe(3);
        expect([crest.getAttribute('width'), crest.getAttribute('height')]).toEqual(['36', '45']);
        expect(crest.style.marginTop).toBe('1px');
        const words = logo.querySelector('[data-mat-logo-text]');
        expect(words.textContent).toBe('Tabletop Guild');
        expect(words.className).toContain('ui-text-display');
        expect(words.className).toContain('ui-text-outline-2');
        const right = container.querySelector('[data-mat-top-bar-right]');
        expect([...right.children].map(e => e.getAttribute('data-mat-region-banner'))).toEqual(['b_village']);
        expect(container.querySelector('[data-mat-top-bar-middle]').children).toHaveLength(0);
        expect(container.querySelector('[data-mat-top-bar] [data-map-mode-toggle]')).toBeNull();
    });

    it('⭐ on a narrow bar the name drops and the crest stays (a size query on the bar)', () => {
        const { container } = mountWholeBar();
        expect(container.querySelector('[data-mat-top-bar]').className).toMatch(/(^| )@container( |$)/);
        const words = container.querySelector('[data-mat-logo-text]');
        expect(words.className).toContain(`@max-[${LOGO_WORDS_MIN_BAR_PX}px]:hidden`);
        expect(container.querySelector('[data-mat-logo-crest]').getAttribute('class') || '').not.toContain('hidden');
    });

    it('⭐ the middle sits on the mat\'s centre line, as wide as the wider end leaves on both sides, an even number of whole px', () => {
        fakeWidths({ 'data-mat-top-bar-left': 400.2, 'data-mat-top-bar-right': 471 });
        const { container } = render(React.createElement(MatTopBar, { width: 1747, left: 'L', right: 'R' }));
        const middle = container.querySelector('[data-mat-top-bar-middle]');
        // The wider end is the right's 471: side = 471 + 12 = 483; room = 1747 - 12 - 2 x 483 = 769, made even.
        const side = 471 + TOP_BAR_GAP_PX;
        expect(middle.style.left).toBe(`${side}px`);
        expect(middle.style.width).toBe('768px');
        // The window's share of the bar, whole px.
        expect(container.querySelector('[data-mat-top-bar]').style.getPropertyValue('--top-bar-window')).toBe(`${topBarWindowPx(1747)}px`);
        expect(topBarWindowPx(1747)).toBe(471);
        expect(topBarWindowPx(600)).toBe(TOP_BAR_WINDOW_MIN_PX);
        expect(topBarWindowPx(2400)).toBe(Math.floor(2400 * TOP_BAR_WINDOW_SHARE));
    });

    it('⭐ a measured width rounds up to whole px, and to even when asked', () => {
        expect(wholePx(171.28)).toBe(172);
        expect(wholePx(171.28, true)).toBe(172);
        expect(wholePx(172.5, true)).toBe(174);
        expect(wholePx(172, true)).toBe(172);
        expect(wholePx(0)).toBe(0);
        expect(wholePx(NaN)).toBe(0);
    });

    it('⭐ the coins sit in a sunk slot: the frames\' line outside, black inside, an even number of whole px wide', () => {
        fakeWidths({ 'data-mat-coins-measure': 171.3 });
        const { container } = render(React.createElement(MatCoinCount));
        const slot = container.querySelector('[data-mat-coins-slot]');
        expect(slot.querySelector('[data-mat-coins] [data-mat-coins-count]')).not.toBeNull();
        expect(slot.style.border).toBe(`${COIN_SLOT_LINE_PX}px solid var(--color-ui-frame)`);
        expect(slot.style.boxShadow).toContain(`inset 0 0 0 ${COIN_SLOT_LINE_PX}px`);
        // 172 for the count, 2 x (2 + 6) for the lines and padding.
        expect(slot.style.width).toBe(`${172 + 2 * (COIN_SLOT_LINE_PX + COIN_SLOT_PAD_PX)}px`);
        expect(parseInt(slot.style.width, 10) % 2).toBe(0);
    });

    it('⭐ once the logo is drawn it stands in the slot, at a whole multiple that fits the bar', async () => {
        const OrigImage = globalThis.Image;
        globalThis.Image = class {
            constructor() { this.naturalWidth = 120; this.naturalHeight = 24; }
            set src(v) { this._src = v; setTimeout(() => this.onload?.(), 0); }
            get src() { return this._src; }
        };
        try {
            const { container } = render(React.createElement(MatLogo, { logoSrc: '/logo.png' }));
            await act(async () => { await new Promise(r => setTimeout(r, 5)); });
            const img = container.querySelector('[data-mat-logo="logo"] img');
            expect(img.getAttribute('src')).toBe('/logo.png');
            expect(img.getAttribute('alt')).toBe('Tabletop Guild');
            // 288 / 120 = 2.4 and the frame's 48 / 24 = 2: twice its size, the crest and words gone.
            expect(img.style.width).toBe('240px');
            expect(img.style.height).toBe('48px');
            expect(img.style.imageRendering).toBe('pixelated');
            expect(container.querySelector('[data-mat-logo-crest]')).toBeNull();
            expect(container.querySelector('[data-mat-logo-text]')).toBeNull();
        } finally {
            globalThis.Image = OrigImage;
        }
    });

    it('⭐ once the crest is drawn it replaces the one drawn in code, at a whole multiple inside the frame, the words kept', async () => {
        const OrigImage = globalThis.Image;
        globalThis.Image = class {
            constructor() { this.naturalWidth = 0; this.naturalHeight = 0; }
            set src(v) {
                this._src = v;
                if (v === '/crest.png') { this.naturalWidth = 14; this.naturalHeight = 20; }
                setTimeout(() => this.onload?.(), 0);
            }
            get src() { return this._src; }
        };
        try {
            const { container } = render(React.createElement(MatLogo, { logoSrc: '/no-logo.png', crestSrc: '/crest.png' }));
            await act(async () => { await new Promise(r => setTimeout(r, 5)); });
            const img = container.querySelector('img[data-mat-logo-crest="art"]');
            expect(img.getAttribute('src')).toBe('/crest.png');
            // 48 / 20 = 2.4: twice its size, standing 4 px down in the 48 px room.
            expect([img.style.width, img.style.height, img.style.marginTop]).toEqual(['28px', '40px', '4px']);
            expect(img.style.imageRendering).toBe('pixelated');
            expect(container.querySelector('svg[data-mat-logo-crest]')).toBeNull();
            expect(container.querySelector('[data-mat-logo-text]').textContent).toBe('Tabletop Guild');
            expect(TOP_BAR_CREST_SRC).toBe('/assets/ui/u_top_bar_crest.png');
        } finally {
            globalThis.Image = OrigImage;
        }
    });

    it('⭐ the Token cap and Upkeep are switched off, their code kept; the coins stand in their place', () => {
        expect(SHOW_MAT_COUNTS).toBe(false);
        const code = fs.readFileSync('src/ui/ReactRoot.jsx', 'utf8');
        expect(code).toMatch(/SHOW_MAT_COUNTS \? <><MatCapBadge \/><MatUpkeepBadge \/><\/> : <MatCoinCount \/>/);
        expect(code).toMatch(/left=\{<MatLogo \/>\}/);
        expect(code).toMatch(/right=\{<MatRegionName /);
    });

    it('⭐ while a mode is on its banner takes the centre, and it empties after', () => {
        const { container } = mountWholeBar();
        const middle = container.querySelector('[data-mat-top-bar-middle]');
        act(() => setMapMode(MAP_MODE.DEMOLISH));
        expect(middle.querySelector('[data-map-mode-banner="demolish"] [data-cancel-all-marks]')).not.toBeNull();
        act(() => setMapMode(null));
        expect(middle.querySelector('[data-map-mode-banner]')).toBeNull();
        expect(middle.children).toHaveLength(0);
    });

    it('the counts come back in the middle when switched on again (the fallback)', () => {
        const { container } = mountWholeBar(React.createElement(React.Fragment, null,
            React.createElement(MatCapBadge),
            React.createElement(MatUpkeepBadge, { readTotal: () => 0 })));
        const bars = [...container.querySelector('[data-mat-top-bar-middle]').children];
        expect(bars.map(e => e.getAttribute('data-mat-cap-badge') !== null ? 'tokens'
            : e.getAttribute('data-mat-upkeep-badge') !== null ? 'upkeep' : '?')).toEqual(['tokens', 'upkeep']);
    });

    it('⭐ until the mat\'s edges are measured, the bar is as wide as the mat on screen, following the fit and the Mat Tuner', () => {
        try {
            act(() => setLiveMatFit(0.5));
            const { container } = render(React.createElement(MatTopBar));
            const bar = container.querySelector('[data-mat-top-bar]');
            expect(bar.style.width).toBe(`${Math.round(matW() * 0.5)}px`);
            act(() => setLiveMatFit(0.86));
            expect(bar.style.width).toBe(`${Math.round(matW() * 0.86)}px`);
            act(() => { setMatTuning('matSteps', 12); });
            expect(matW()).toBe(1920);
            expect(bar.style.width).toBe(`${Math.round(1920 * 0.86)}px`);
            // Never wider than the column it sits in (before Board has reported a fit).
            expect(bar.style.maxWidth).toBe('100%');
        } finally {
            setLiveMatFit(1);
        }
    });

    it('⭐ the place\'s banner in a framed window with hard edges: the Atlas banner at 3x filling it, no fade; a big name at its right; no badge, no icon', () => {
        const { container } = render(React.createElement(MatRegionName, {
            readName: () => ({ name: 'Elderfield', practical: 'Starter Camp' }), readBanner: () => 'b_village'
        }));
        const win = container.querySelector('[data-mat-region-banner]');
        const art = win.querySelector('[data-banner-art="b_village"]');
        expect(REGION_BANNER_SCALE).toBe(3);
        expect(win.querySelector('img').getAttribute('data-banner-scale')).toBe('3');
        expect(win.querySelector('img').style.imageRendering).toBe('pixelated');
        // Inside the window, cut at its edges: no mask, no width of its own.
        expect(art.className).toContain('inset-0');
        expect(art.className).toContain('overflow-hidden');
        expect(art.style.maskImage || art.style.webkitMaskImage || '').toBe('');
        expect(art.style.width).toBe('');
        // Two hard lines: the frames' line outside, black inside.
        expect(win.style.border).toBe(`${REGION_WINDOW_LINE_PX}px solid var(--color-ui-frame)`);
        expect(win.querySelector('[data-mat-region-window-line]').style.border).toBe(`${REGION_WINDOW_LINE_PX}px solid rgb(0, 0, 0)`);
        expect(win.style.height).toBe(`${REGION_WINDOW_PX}px`);
        expect(REGION_WINDOW_PX).toBeLessThanOrEqual(TOP_BAR_INNER_PX);
        expect(win.querySelector('[data-mat-region-name-text]').className).toContain('ui-text-bar-name');
        expect(win.className).toContain('justify-end');
        expect(win.querySelector('[data-item-bar]')).toBeNull();
        expect(win.querySelectorAll('img').length).toBe(1);
    });

    it('⭐ the window takes the bar\'s share of the mat, and widens for a long name, in whole px', () => {
        fakeWidths({ 'data-mat-region-name-measure': 203.6 });
        const { container } = render(React.createElement(MatRegionName, {
            readName: () => ({ name: 'Elderfield', practical: '' }), readBanner: () => 'b_village'
        }));
        const need = regionWindowNeedPx(204);
        expect(need).toBe(204 + 24 + 14 + 4 * REGION_WINDOW_LINE_PX);
        const win = container.querySelector('[data-mat-region-banner]');
        expect(win.style.width).toBe(`max(var(--top-bar-window, 256px), ${need}px)`);
        // Never so wide the coins lose their room: the name shown is cut instead, measured from an unseen copy.
        expect(win.style.maxWidth).toBe('var(--top-bar-window-max, none)');
        expect(win.querySelector('[data-mat-region-name-text]').className).toContain('text-ellipsis');
        expect(win.querySelector('[data-mat-region-name-measure]').className).toContain('invisible');
        expect(win.querySelector('[data-mat-region-name-measure]').getAttribute('aria-hidden')).toBe('true');
    });

    it('⭐ the coin slot tells the bar its width, and the banner window gives way so the coins keep the centre', () => {
        fakeWidths({ 'data-mat-coins-measure': 201.4 });
        const { container, unmount } = render(React.createElement(MatTopBar, { width: 902, middle: React.createElement(MatCoinCount) }));
        const bar = container.querySelector('[data-mat-top-bar]');
        const slotW = 202 + 2 * (COIN_SLOT_LINE_PX + COIN_SLOT_PAD_PX);
        // 902 - 12 = 890 inside; (890 - 218) / 2 - 12 - 4 = 320.
        expect(topBarWindowMaxPx(890, slotW)).toBe(320);
        expect(bar.style.getPropertyValue('--top-bar-window-max')).toBe('320px');
        expect(topBarWindowMaxPx(890, 0)).toBeNull();
        unmount();
        const empty = render(React.createElement(MatTopBar, { width: 902 }));
        expect(empty.container.querySelector('[data-mat-top-bar]').style.getPropertyValue('--top-bar-window-max')).toBe('none');
    });

    it('the Region name reads the Region the guild is in, and follows a rename', () => {
        let name = { name: 'Elderfield', practical: 'Starter Camp' };
        const { container } = render(React.createElement(MatRegionName, { readName: () => name }));
        expect(regionBar(container).querySelector('[data-mat-region-name-text]').textContent).toBe('Elderfield');
        name = { name: 'Rockblight Valley', practical: 'Starter Camp' };
        act(() => { EventBus.publish(ENGINE_EVENTS.ATLAS_CHANGED, { reason: 'renamed' }); });
        expect(regionBar(container).querySelector('[data-mat-region-name-text]').textContent).toBe('Rockblight Valley');
    });

    it('the live reader names the Starter Camp by its flavour name', () => {
        Atlas.createStarterRegion();
        const region = Atlas.activeRegion();
        expect(region).not.toBeNull();
        expect(liveRegionName()).toEqual({ name: region.flavourName, practical: region.practicalName });
    });

    it('⭐ a click on the Region name opens the Atlas, and so does Enter', () => {
        const onOpenAtlas = vi.fn();
        const { container } = render(React.createElement(MatRegionName, { onOpenAtlas, readName: () => ({ name: 'Elderfield', practical: '' }) }));
        fireEvent.click(regionBar(container));
        fireEvent.keyDown(regionBar(container), { key: 'Enter' });
        expect(onOpenAtlas).toHaveBeenCalledTimes(2);
    });

    it('no Region yet, no name', () => {
        const { container } = render(React.createElement(MatRegionName, { readName: () => null }));
        expect(regionBar(container)).toBeNull();
    });

    it('⭐ the Token count turns red at the cap, and only there', () => {
        setMatTuning('tokenCap', 2);
        const { container } = render(React.createElement(MatCapBadge));
        const count = () => container.querySelector('[data-mat-cap-count]');
        const isRed = () => count().style.color === 'var(--color-ui-red)';
        expect(isRed()).toBe(false);
        const a = placeAt('fixture_mb_oak', 160, 160);
        act(() => { EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: a.id }); });
        expect(count().textContent).toBe('1/2');
        expect(isRed()).toBe(false);
        const b = placeAt('fixture_mb_bench', 320, 160);
        act(() => { EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: b.id }); });
        expect(count().textContent).toBe('2/2');
        expect(isRed()).toBe(true);
        expect(container.querySelector('[data-mat-cap-badge]').getAttribute('data-at-cap')).toBe('true');
        // Only the count: the name stays its own colour.
        expect(container.querySelector('[data-mat-cap-badge] [data-item-bar-name]').style.color).toBe('');
        act(() => { setMatTuning('tokenCap', 3); });
        expect(isRed()).toBe(false);
    });
});

describe('PixelFrame', () => {
    it('puts props on the outer box and the frame class on the box that holds the children', () => {
        const { container } = render(React.createElement(PixelFrame, {
            kind: 'chamfer', 'data-x': 'y', className: 'w-10', frameClassName: 'p-2'
        }, React.createElement('span', { 'data-child': true })));
        const outer = container.firstChild;
        expect(outer.getAttribute('data-x')).toBe('y');
        expect(outer.className).toContain('w-10');
        const frame = container.querySelector('.ui-frame-chamfer');
        expect(frame.className).toContain('p-2');
        expect(frame.querySelector('[data-child]')).not.toBeNull();
        expect(outer.querySelector('[data-pixel-frame-shadow]').className).toContain('ui-frame-shadow-chamfer');
    });

    it('its pictures are in public/assets/ui', () => {
        for (const f of ['u_frame_studs', 'u_frame_studs_shadow', 'u_frame_chamfer', 'u_frame_chamfer_shadow']) {
            expect(fs.existsSync(path.join('public/assets/ui', `${f}.png`)), f).toBe(true);
        }
        const css = fs.readFileSync('src/tailwind.css', 'utf8');
        expect(css).toMatch(/\.ui-frame-studs\s*\{\s*border-image-source: url\('\/assets\/ui\/u_frame_studs\.png'\)/);
    });
});
