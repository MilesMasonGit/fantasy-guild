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
import { highlightType } from '../ui/components/board/tokenHighlight.js';
import { watchLimesMark, applyLimesMark, LIMES_TARGET, LIMES_MARK_ATTR } from '../ui/components/limes/limesMark.js';
import { outlineSubjects, pulseSubjects, BANNER_OUTLINE_ATTR, BANNER_PULSE_ATTR } from '../ui/components/notifications/bannerHighlight.js';
import { clearLookHere } from '../ui/components/board/lookHere.js';
import { setJob } from '../ui/components/board/orderLit.js';
import { OUTLINE_KINDS } from '../config/spriteFx.js';
import { tokenOutline, heroOutline, flagOutline, strongestOutline } from '../ui/components/board/spriteOutline.js';
import { setSpriteFxManifest } from '../ui/utils/spriteFx.js';
import { PixelArt } from '../ui/components/base/TokenSprite.jsx';
import { tokenArtSrc } from '../ui/components/base/TokenSprite.jsx';
import { setFindCategory, clearMatFind, FIND_CATEGORY } from '../ui/hooks/useMatFind.js';
import * as Orders from '../systems/board/Orders.js';
import { isSummonType } from '../config/registries/summonRules.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import './fixtures/testTokens.js';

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
const ATTENTION = [LIMES_MARK_ATTR, 'data-summary-highlight', BANNER_OUTLINE_ATTR, BANNER_PULSE_ATTR, 'data-look-pulse', 'data-find'];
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
    act(() => { highlightType(null); outlineSubjects([]); clearLookHere(); setJob(null); clearMatFind(); });
    applyLimesMark(null);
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

    it('⭐ look here: the Token Summary’s type, a Limes step’s target, a hovered banner’s subject; each the Token’s own outline, no filter', () => {
        const t = placeAt('token_redberry_bush', 600, 500);
        const { container } = mount();
        const check = (want) => {
            expect(outlineOf(container, t.id)).toBe(want);
            for (const attr of ATTENTION) expect(artOf(container, t.id).hasAttribute(attr), attr).toBe(false);
        };
        act(() => highlightType('token_redberry_bush'));
        check('look');
        act(() => highlightType(null));
        check(null);
        let stop;
        act(() => { stop = watchLimesMark({ kind: LIMES_TARGET.TOKEN_TYPE, id: 'token_redberry_bush' }); });
        check('look');
        act(() => stop());
        check(null);
        act(() => { stop = watchLimesMark({ kind: LIMES_TARGET.TOKEN, id: t.id }); });
        check('look');
        act(() => stop());
        act(() => outlineSubjects([{ type: 'token', id: t.id }]));
        check('look');
        act(() => outlineSubjects([]));
        check(null);

        // Off the mat (a nav bubble, a Bank tile, a Hall star, a hero in the dock) it stays a rule
        // of the style sheet, in the same gold; a problem banner's red is gone.
        const css = ['src/styles/components.css', 'src/tailwind.css']
            .map(f => fs.readFileSync(path.resolve(f), 'utf8')).join('\n');
        expect(css).toMatch(/\[data-limes-mark\] \{\s*filter: drop-shadow\(2px 0 0 var\(--color-ui-gold\)\)/);
        expect(css).toMatch(/\[data-banner-outline="gold"\] \{\s*filter: drop-shadow\(2px 0 0 var\(--color-ui-gold\)\)/);
        expect(css).not.toMatch(/data-summary-highlight|data-banner-outline="red"/);
    });

    it('⭐ a clicked banner’s pulse: look here, marked to pulse, gone after it', () => {
        vi.useFakeTimers();
        try {
            const t = placeAt('token_redberry_bush', 600, 500);
            const { container } = mount();
            act(() => pulseSubjects([{ type: 'token', id: t.id }]));
            expect(outlineOf(container, t.id)).toBe('look');
            expect(artOf(container, t.id).getAttribute('data-look-pulse')).toBe('true');
            act(() => { vi.advanceTimersByTime(5000); });
            expect(outlineOf(container, t.id)).toBeNull();
            expect(artOf(container, t.id).hasAttribute('data-look-pulse')).toBe(false);
        } finally {
            vi.useRealTimers();
        }
        const css = fs.readFileSync(path.resolve('src/styles/components.css'), 'utf8');
        expect(css).toMatch(/\[data-look-pulse="true"\] \[data-sprite-ring="look"\] \{\s*animation: gi-look-pulse/);
        expect(css).toMatch(/prefers-reduced-motion: reduce\)\s*\{\s*\[data-look-pulse="true"\] \[data-sprite-ring="look"\] \{ animation: none; \}/);
    });
});

describe('⭐ the outline kinds: one meaning each, one order', () => {
    it('⭐ white is hover, gold is select, the thicker gold is look here: colour and thickness defined once', () => {
        expect(OUTLINE_KINDS.hover).toMatchObject({ colour: 'hover', thick: 1 });
        expect(OUTLINE_KINDS.select).toMatchObject({ colour: 'select', thick: 1 });
        expect(OUTLINE_KINDS.look).toMatchObject({ colour: 'select', thick: 2 });
        expect(OUTLINE_KINDS.look.rank).toBeGreaterThan(OUTLINE_KINDS.hover.rank);
        expect(OUTLINE_KINDS.hover.rank).toBeGreaterThan(OUTLINE_KINDS.select.rank);
        expect(strongestOutline('select', 'look', 'hover')).toBe('look');
        expect(strongestOutline('select', 'hover')).toBe('hover');
        expect(strongestOutline(null, false, 'select')).toBe('select');
    });

    it('⭐ Tokens: look here above hover above selection; pointed-to is white; workable green', () => {
        expect(tokenOutline({ selected: true })).toBe('select');
        expect(tokenOutline({ selected: true, hovered: true })).toBe('hover');
        expect(tokenOutline({ selected: true, lit: true })).toBe('hover');
        expect(tokenOutline({ selected: true, hovered: true, look: true })).toBe('look');
        expect(tokenOutline({ look: true, mode: 'demolish', hovered: true })).toBe('look');
        expect(tokenOutline({ workable: true })).toBe('work');
        expect(tokenOutline({ workable: true, hovered: true })).toBe('hover');
        expect(tokenOutline({ workable: true, selected: true })).toBe('work');
    });

    it('⭐ heroes and flags: white hovered over gold open; look here above both', () => {
        expect(heroOutline({ selected: true })).toBe('select');
        expect(heroOutline({ selected: true, hovered: true })).toBe('hover');
        expect(heroOutline({ selected: true, hovered: true, look: true })).toBe('look');
        expect(flagOutline({ selected: true })).toBe('select');
        expect(flagOutline({ selected: true, hovered: true })).toBe('hover');
    });

    it('⭐ look here draws the gold ring and four copies one art pixel out; the others one ring', () => {
        const src = tokenArtSrc('token_redberry_bush');
        const key = src.replace(/^\//, '');
        setSpriteFxManifest({ sprites: { [key]: { w: 64, h: 64, outlined: true } } });
        try {
            for (const [kind, image, copies] of [['look', 'select', 4], ['hover', 'hover', 0], ['select', 'select', 0]]) {
                const { container } = render(h(PixelArt, { src, size: 128, outline: kind }));
                const ring = container.querySelector('[data-sprite-ring]');
                expect(ring.getAttribute('data-sprite-ring')).toBe(kind);
                expect(ring.style.backgroundImage).toContain(`/_gen/sprite-fx/ol-${image}/`);
                const shifted = [...ring.querySelectorAll('[data-ring-copy]')];
                expect(shifted, kind).toHaveLength(copies);
                // One art pixel is 2 px at 2×: whole art pixels, on the art's grid.
                for (const c of shifted) {
                    expect(Math.abs(parseFloat(c.style.left)) + Math.abs(parseFloat(c.style.top))).toBe(2);
                }
                cleanup();
            }
        } finally {
            setSpriteFxManifest(null);
        }
    });
});

describe('⭐ on the mat: each case gets its kind', () => {
    beforeEach(() => {
        GameState.state.heroes.push({ id: 'h1', name: 'Coppelia', spriteId: 'recruit', status: 'idle', level: 5, skills: {}, hp: { current: 100, max: 100 } });
    });

    it('⭐ an open card’s Token is gold; an open hero is gold and lights nothing; a hovered hero’s Token is white', () => {
        const t = placeAt('fixture_producer', 600, 500);
        Orders.orderAt('h1', { x: 600, y: 500 });
        expect(Orders.jobTokenOf('h1')?.id).toBe(t.id);
        const open = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard, { inspectedTokenId: t.id })))).container;
        expect(outlineOf(open, t.id)).toBe('select');
        cleanup();
        const sheet = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard, { inspectedHeroId: 'h1' })))).container;
        expect(sheet.querySelector('[data-board-hero="h1"]').getAttribute('data-outline')).toBe('select');
        expect(outlineOf(sheet, t.id)).toBeNull();
        act(() => setJob(t.id));
        expect(outlineOf(sheet, t.id)).toBe('hover');
    });

    it('⭐ a hovered banner about a hero marks the hero look here, over its gold', () => {
        Orders.orderAt('h1', { x: 600, y: 700 });
        const { container } = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard, { inspectedHeroId: 'h1' }))));
        const hero = () => container.querySelector('[data-board-hero="h1"]');
        expect(hero().getAttribute('data-outline')).toBe('select');
        act(() => outlineSubjects([{ type: 'hero', id: 'h1' }]));
        expect(hero().getAttribute('data-outline')).toBe('look');
        expect(hero().hasAttribute(BANNER_OUTLINE_ATTR)).toBe(false);
        act(() => outlineSubjects([]));
        expect(hero().getAttribute('data-outline')).toBe('select');
    });

    it('⭐ a Search match has no outline: matches stay as they are, the rest dims', () => {
        const vein = placeAt('token_copper_ore_vein', 300, 300);
        const tree = placeAt('token_oak_tree', 900, 300);
        Orders.orderAt('h1', { x: 600, y: 700 });
        const { container } = mount();
        act(() => setFindCategory(FIND_CATEGORY.NODES));
        for (const t of [vein, tree]) {
            expect(artOf(container, t.id).getAttribute('data-find')).toBe('match');
            expect(outlineOf(container, t.id)).toBeNull();
            expect(artOf(container, t.id).querySelector('[data-sprite-ring]')).toBeNull();
        }
        expect(container.querySelector('[data-board-hero="h1"]').getAttribute('data-find')).toBe('dim');
        act(() => setFindCategory(FIND_CATEGORY.HEROES));
        expect(container.querySelector('[data-board-hero="h1"]').getAttribute('data-find')).toBe('match');
        expect(container.querySelector('[data-board-hero="h1"]').hasAttribute('data-outline')).toBe(false);
        expect(artOf(container, vein.id).getAttribute('data-find')).toBe('dim');
    });
});

describe('⭐ removed: nothing is outlined or flashes by itself', () => {
    const read = (f) => fs.readFileSync(path.resolve(f), 'utf8');
    const SRC = ['src/ui', 'src/config', 'src/styles', 'src/tailwind.css', 'scripts/spriteFx.mjs'];
    const files = (p) => {
        const full = path.resolve(p);
        if (fs.statSync(full).isFile()) return [p];
        return fs.readdirSync(full, { withFileTypes: true }).flatMap(e => files(`${p}/${e.name}`));
    };
    const all = SRC.flatMap(files).filter(f => /\.(js|jsx|mjs|css)$/.test(f));

    it('⭐ no summoned worker’s blue ring, no Hall star item outline, no blink each cycle, no echo ring', () => {
        expect(fs.existsSync(path.resolve('src/ui/components/board/StarOutline.jsx'))).toBe(false);
        for (const f of all) {
            const text = read(f);
            for (const gone of ['restingOutline', 'ringRgb', 'ol-summon', '<StarOutline', 'data-star-outline', 'drawOutline',
                'echoRing', 'CYCLE_BLINK_FRAMES', "case 'cycle'", "case 'echo'", 'data-summary-highlight', 'data-banner-outline="red"']) {
                expect(text.includes(gone), `${f}: ${gone}`).toBe(false);
            }
        }
        expect(read('src/ui/components/board/TokenHitArt.jsx')).not.toMatch(/CYCLE_COMPLETE|EFFECT_FIRED/);
    });

    it('⭐ no Search outline on a Token or a hero, and no problem outline: the red alert outline is gone', () => {
        expect(read('src/ui/components/board/MatToken.jsx')).not.toMatch(/found === 'match'/);
        expect(read('src/ui/components/board/MatBoard.jsx')).not.toMatch(/heroFound === 'match'/);
        for (const f of ['src/ui/components/board/MatToken.jsx', 'src/ui/components/board/spriteOutline.js']) {
            expect(read(f)).not.toMatch(/'alert'/);
        }
    });
});
