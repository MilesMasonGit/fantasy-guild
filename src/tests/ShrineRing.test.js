// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { EventBus } from '../systems/core/EventBus.js';
import { UI_EVENTS } from '../systems/core/engineEvents.js';
import * as Shrines from '../systems/board/Shrines.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { reachRadius } from '../systems/board/nearby.js';
import { reachTargets, reachDotsAt } from '../systems/board/reachDisplay.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { ShrineRingLayer } from '../ui/components/board/ShrineRingLayer.jsx';
import { boardScaleAt } from '../ui/components/base/TokenSprite.jsx';
import {
    SHRINE_RING, SHRINE_RING_END_MS, SHRINE_LIGHT_LATE_MS, shrineRingFrame, passMs, lightsDue, ringReachArt,
    currentShrineRings, clearShrineRings, startShrineRing
} from '../ui/components/board/shrineRing.js';
import { BLESS_GLOW } from '../ui/components/board/fx/tokenFx.js';
import { playTokenFx } from '../ui/components/board/fx/tokenFxPlay.js';
import { FX_FRAME_MS } from '../ui/components/board/fx/pixelSteps.js';
import { ONE_SHOT_SPARE_MS } from '../ui/components/board/fx/oneShot.js';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';
import { setSpriteFxManifest, assetKey } from '../ui/utils/spriteFx.js';
import { placeAt, clearMat } from './fixtures/mat.js';
import { manualFrames } from './fixtures/manualFrames.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * A shrine kindled (owner 2026-12-14): when an offering lights a shrine that was out, a slow glowing
 * ring grows out of it to its reach, each Token its blessing reaches lights up as the ring passes
 * it, and the ring fades. The Tokens are the ones the engine's own reach read names (the reach
 * dots'), never a second list. Nothing at rest, nothing left behind, none while minimised, under
 * reduced motion or in time away, and none for a top-up of a shrine already lit.
 */

const h = React.createElement;
const SHRINE = 'sr_shrine';
const OFFERING = Object.freeze({ offering: { litMs: 30_000 } });

registerTokenTypes({
    [SHRINE]: {
        id: SHRINE, name: 'Ring Shrine', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        sprite: 't_shrine_forge_major', requiresHero: true,
        config: { skill: 'faith', skillRequired: 1, cycleTimeMs: 2000, xp: 0, inputs: [], outputs: [] },
        shrine: { maxLitMs: 120_000 },
        statements: [
            { id: 'stm_sr_works', keyword: KEYWORD.STATION, payload: { skill: 'faith', stationKind: 'shrine' } },
            // Its blessing reaches only Fixture Producers near it.
            {
                id: 'stm_sr_blessing', keyword: KEYWORD.PROVIDES, reach: 'nearby', to: { mode: 'id', value: 'fixture_producer' },
                payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.5 }
            }
        ]
    }
});

const AT = { x: 800, y: 500 };
let shrine;
let near;
let mid;
let other;
let far;

/** A shrine, two of what it blesses in its reach (100 and 200 away), one Token it does not bless beside it, one blessed kind out of reach. */
function lay() {
    shrine = placeAt(SHRINE, AT.x, AT.y);
    near = placeAt('fixture_producer', AT.x + 100, AT.y);
    mid = placeAt('fixture_producer', AT.x, AT.y + 200);
    other = placeAt('fixture_producer_alt', AT.x - 120, AT.y);
    far = placeAt('fixture_producer', AT.x + 500, AT.y);
}

const kindle = () => act(() => { Shrines.light(shrine, getTokenType(SHRINE), OFFERING); });

/** A 2D context that records what is drawn, as jsdom draws nothing. */
function recordCanvas() {
    const calls = [];
    const ctx = {
        globalAlpha: 1,
        fillStyle: '#000',
        clearRect: () => calls.push(['clear']),
        fillRect(x, y) { calls.push(['fill', this.fillStyle, this.globalAlpha, x, y]); }
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx);
    return calls;
}

/** Every Token told to light up, with when. */
function hearLights() {
    const heard = [];
    const off = EventBus.subscribe(UI_EVENTS.UI_TOKEN_FX, (p) => {
        if (p?.fx === 'blessed') heard.push({ id: p.instanceId, at: performance.now() });
    });
    return { heard, off };
}

let frames;
beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    TileModifiers.clearAll();
    GameState.state.heroes = [];
    clearMat();
    clearShrineRings();
    frames = manualFrames();
    lay();
});
afterEach(() => {
    cleanup();
    clearShrineRings();
    setDrawingPaused(false);
    EventBus.setQuiet(false);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('the ring', () => {
    it('grows from the shrine to its reach at full strength, slowly, then fades in steps and is gone', () => {
        const R = 120;
        expect(SHRINE_RING.growMs).toBeGreaterThanOrEqual(2000);
        expect(shrineRingFrame(0, R)).toEqual({ r: 0, alpha: 1 });
        expect(shrineRingFrame(SHRINE_RING.growMs / 2, R)).toEqual({ r: 60, alpha: 1 });
        expect(shrineRingFrame(SHRINE_RING.growMs - 1, R)).toMatchObject({ alpha: 1 });
        const fading = [];
        for (let t = SHRINE_RING.growMs; t < SHRINE_RING_END_MS; t += 10) fading.push(shrineRingFrame(t, R));
        expect(fading.every(f => f.r === R)).toBe(true);
        const alphas = [...new Set(fading.map(f => f.alpha))];
        expect(alphas).toEqual([1, 0.75, 0.5, 0.25]);
        expect(shrineRingFrame(SHRINE_RING_END_MS, R)).toBeNull();
        expect(shrineRingFrame(-1, R)).toBeNull();
    });

    it('passes a point in proportion to its distance, reaching the edge of the reach as it stops growing', () => {
        expect(passMs(0, 240)).toBe(0);
        expect(passMs(120, 240)).toBe(SHRINE_RING.growMs / 2);
        expect(passMs(240, 240)).toBe(SHRINE_RING.growMs);
    });

    it('a Token passed while nothing was drawn (a hidden window) is passed over, not lit late', () => {
        const ring = { reach: 240, targets: [{ id: 'a', d: 100 }, { id: 'b', d: 200 }] };
        const progress = { next: 0 };
        expect(lightsDue(ring, progress, 900)).toEqual([]);
        expect(lightsDue(ring, progress, 1000)).toEqual(['a']);
        expect(lightsDue(ring, progress, 1010)).toEqual([]);
        expect(lightsDue(ring, progress, passMs(200, 240) + SHRINE_LIGHT_LATE_MS + 1)).toEqual([]);
        expect(progress.next).toBe(2);
    });
});

describe('which Tokens it lights: the shrine\'s own reach, as the engine reads it', () => {
    it('what its blessing reaches within its reach, nearest first; never itself, another kind, or one out of reach', () => {
        kindle();
        const ring = startShrineRing(shrine.id);
        expect(ring.reach).toBe(reachRadius());
        expect(ring.targets.map(t => t.id)).toEqual([near.id, mid.id]);
        expect(ring.targets.map(t => Math.round(t.d))).toEqual([100, 200]);
        const dots = reachDotsAt(AT, reachTargets(SHRINE, shrine), reachRadius()).map(t => t.id);
        expect([...dots].sort()).toEqual([near.id, mid.id].sort());
        expect(ring.targets.map(t => t.id)).not.toContain(other.id);
        expect(ring.targets.map(t => t.id)).not.toContain(far.id);
    });

    it('an out shrine\'s blessing reaches nothing, so the read is taken once it is lit', () => {
        expect(Shrines.isLit(shrine)).toBe(false);
        expect(reachTargets(SHRINE, shrine)).toEqual([]);
    });
});

describe('a shrine kindled on the mat', () => {
    it('grows its ring, lights each Token as it passes it, fades and leaves nothing behind', () => {
        const calls = recordCanvas();
        const { heard, off } = hearLights();
        const { container } = render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        expect(container.querySelector('[data-shrine-ring-layer]')).toBeNull();
        expect(frames.pending()).toBe(0);

        const start = performance.now();
        kindle();
        const canvas = container.querySelector(`[data-shrine-ring="${shrine.id}"]`);
        expect(canvas).not.toBeNull();
        expect(frames.pending()).toBe(1);
        frames.run(passMs(100, reachRadius()) - 100);
        expect(heard).toEqual([]);
        frames.run(200);
        expect(heard.map(l => l.id)).toEqual([near.id]);
        expect(heard[0].at - start).toBeGreaterThanOrEqual(passMs(100, reachRadius()));
        expect(heard[0].at - start).toBeLessThan(passMs(100, reachRadius()) + 20);
        expect(calls.some(([k, colour]) => k === 'fill' && colour === SHRINE_RING.colour)).toBe(true);
        expect(canvas.style.visibility).toBe('');
        expect(canvas.style.transform).toContain('translate(');

        frames.run(SHRINE_RING_END_MS);
        off();
        expect(heard.map(l => l.id)).toEqual([near.id, mid.id]);
        expect(container.querySelector('[data-shrine-ring-layer]')).toBeNull();
        expect(currentShrineRings()).toEqual([]);
        expect(frames.pending()).toBe(0);
    });

    it('draws a frame only when the ring\'s radius or strength changes', () => {
        const calls = recordCanvas();
        render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        kindle();
        let ran = 0;
        for (let t = 0; t < SHRINE_RING_END_MS + 50; t += 8) { frames.frame(8); ran += 1; }
        const drawn = calls.filter(([k]) => k === 'clear').length;
        const reachArt = ringReachArt({ reach: reachRadius() }, boardScaleAt(1));
        expect(drawn).toBeLessThanOrEqual(reachArt + SHRINE_RING.fade.length + 1);
        expect(drawn).toBeLessThan(ran);
    });

    it('a top-up of a shrine already lit plays nothing, and nor does one going out', () => {
        render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        kindle();
        const [first] = currentShrineRings();
        kindle();
        expect(currentShrineRings()).toEqual([first]);
        act(() => clearShrineRings());
        act(() => { Shrines.burn(shrine, getTokenType(SHRINE), 120_000); });
        expect(Shrines.isLit(shrine)).toBe(false);
        expect(currentShrineRings()).toEqual([]);
    });

    it('none while the window is minimised', () => {
        render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        setDrawingPaused(true);
        kindle();
        expect(currentShrineRings()).toEqual([]);
    });

    it('none under reduced motion', () => {
        vi.stubGlobal('matchMedia', (q) => ({ matches: q.includes('reduce'), media: q }));
        render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        kindle();
        expect(currentShrineRings()).toEqual([]);
    });

    it('none for a shrine lit in time away (a catch-up\'s quiet bus)', () => {
        render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        EventBus.setQuiet(true);
        kindle();
        EventBus.setQuiet(false);
        expect(currentShrineRings()).toEqual([]);
    });

    it('nothing listens once the layer is gone', () => {
        const { unmount } = render(h(MatFitProvider, { value: 1 }, h(ShrineRingLayer)));
        unmount();
        kindle();
        expect(currentShrineRings()).toEqual([]);
    });

    it('a ring whose window was hidden as it played is let go at its end all the same', () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        startShrineRing(shrine.id);
        expect(currentShrineRings()).toHaveLength(1);
        vi.advanceTimersByTime(SHRINE_RING_END_MS + ONE_SHOT_SPARE_MS - 1);
        expect(currentShrineRings()).toHaveLength(1);
        vi.advanceTimersByTime(1);
        expect(currentShrineRings()).toEqual([]);
    });

    it('the mat itself plays it', () => {
        recordCanvas();
        const { container } = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
        kindle();
        expect(container.querySelector(`[data-shrine-ring="${shrine.id}"]`)).not.toBeNull();
    });
});

describe('a Token lighting up', () => {
    const KEY = assetKey('assets/tokens/fixture_shrine_ring.png');

    function stubAnimate() {
        const calls = [];
        const proto = window.HTMLElement.prototype;
        const had = Object.prototype.hasOwnProperty.call(proto, 'animate');
        const original = proto.animate;
        proto.animate = function animate(keyframes, options) {
            const a = { keyframes, options, cancel: vi.fn(), el: this };
            calls.push(a);
            return a;
        };
        return { calls, restore() { if (had) proto.animate = original; else delete proto.animate; } };
    }

    function wrapper() {
        const el = document.createElement('div');
        const img = document.createElement('img');
        img.setAttribute('src', `/${KEY}`);
        img.style.width = '128px';
        el.appendChild(img);
        document.body.appendChild(el);
        return el;
    }

    it('a gold wash and its gold outline, only their opacity stepping down, gone at the end', () => {
        setSpriteFxManifest({ sprites: { [KEY]: { w: 64, h: 64, outlined: true, hash: 'x' } } });
        const anim = stubAnimate();
        try {
            const el = wrapper();
            playTokenFx(el, { fx: 'blessed' });
            expect(anim.calls).toHaveLength(2);
            const [wash, rim] = anim.calls;
            expect(wash.el.getAttribute('data-fx-copy')).toBe('gold');
            expect(rim.el.getAttribute('data-fx-ring')).toBe('select');
            for (const [call, steps] of [[wash, BLESS_GLOW.wash], [rim, BLESS_GLOW.rim]]) {
                expect(call.el.style.willChange).toBe('contents');
                expect(call.options.duration).toBe(steps.reduce((sum, [n]) => sum + n * FX_FRAME_MS, 0));
                expect(call.options.fill).toBe('none');
                for (const k of call.keyframes) {
                    for (const prop of Object.keys(k)) expect(['offset', 'easing', 'transform', 'visibility', 'opacity']).toContain(prop);
                    expect(k.transform).toBe('translate(0px, 0px)');
                }
                expect(call.keyframes.slice(0, -1).map(k => k.opacity)).toEqual(steps.map(([, o]) => o));
                expect(call.keyframes.at(-1)).toMatchObject({ opacity: 0, visibility: 'hidden' });
            }
            expect(el.children).toHaveLength(3);
            wash.onfinish();
            rim.onfinish();
            expect(el.children).toHaveLength(1);
            el.remove();
        } finally {
            anim.restore();
            setSpriteFxManifest(null);
        }
    });

    it('nothing while drawing is paused', () => {
        setSpriteFxManifest({ sprites: { [KEY]: { w: 64, h: 64, outlined: true, hash: 'x' } } });
        const anim = stubAnimate();
        try {
            const el = wrapper();
            setDrawingPaused(true);
            playTokenFx(el, { fx: 'blessed' });
            expect(anim.calls).toHaveLength(0);
            expect(el.children).toHaveLength(1);
            el.remove();
        } finally {
            anim.restore();
            setSpriteFxManifest(null);
        }
    });
});
