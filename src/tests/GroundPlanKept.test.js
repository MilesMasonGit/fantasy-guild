// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, act, cleanup } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import { budget } from '../systems/atlas/Budget.js';
import { layout } from '../systems/atlas/Layout.js';
import { DEV_MAPS } from '../systems/atlas/devMaps.js';
import { regionGround } from '../systems/atlas/regionGround.js';
import { BIOME_TERRAIN_DEFAULTS } from '../config/biomeTerrain.js';
import { matW, matH } from '../config/matGeometry.js';
import { setMatTuning, resetMatTuning, matTuning } from '../config/matTuning.js';
import * as TerrainSurface from '../ui/components/board/terrain/TerrainSurface.js';
import { setTuning, resetTuning } from '../ui/components/board/terrain/playmatTuning.js';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import * as GroundScreen from '../ui/components/board/groundScreen.js';
import { groundLife, ambientRandom } from '../ui/components/board/ambientGround.js';
import { skyWorld } from '../ui/components/board/ambientSky.js';
import { boardScaleAt } from '../ui/components/base/TokenSprite.jsx';
import { mutedSheet, drawnSheet, primeGroundSheets, resetGroundSheets } from '../ui/components/board/groundSheets.js';
import { sheetPath, propSheetPath } from '../config/registries/terrainRegistry.js';
import { forgetGroundPlan, groundPlanFor, sameGroundData } from '../ui/components/board/groundPlanCache.js';
import { resetDrawSwitches } from '../ui/dev/perf/drawSwitches.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { regionWith, fineRegionWith } from './fixtures/ground.js';
import './fixtures/testTokens.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

// Whole ground plans, several to a test: seconds each when the full suite shares the machine.
vi.setConfig({ testTimeout: 120000 });

/**
 * The mat unmounts while the Guild Hall or the World Map is shown (`HallCamera`, `WorldCamera`:
 * `{matSide && children}`), and the ground's plan is kept for its return (`groundPlanCache.js`).
 * The kept plan is handed back only for the same ground, compared by content: a travel, a load of
 * another Region, a new game on other ground, a mat of another size, another stored terrain and
 * other look numbers each build afresh, and every picture put on the canvas is byte for byte the
 * one a fresh build puts.
 */

const h = React.createElement;
const MAT = () => ({ w: matW(), h: matH() });

function flatSheet(path) {
    const out = new Uint8ClampedArray(64 * 64 * 4);
    const shade = path.length * 7 % 200 + 30;
    for (let i = 0; i < out.length; i += 4) {
        out[i] = shade; out[i + 1] = 255 - shade; out[i + 2] = (i * 13) & 255;
        out[i + 3] = path.includes('/props/') && (i / 4) % 2 ? 0 : 255;
    }
    return out;
}

let contexts;
function fakeContext() {
    const ctx = {
        puts: [],
        createImageData: (w, hgt) => ({ width: w, height: hgt, data: new Uint8ClampedArray(w * hgt * 4) }),
        putImageData(image) { ctx.puts.push({ width: image.width, height: image.height, data: Uint8ClampedArray.from(image.data) }); },
        clearRect() {},
        fillRect() {}
    };
    return ctx;
}

const groundCanvas = (container) => container.querySelector('canvas[data-terrain-ground]');
const lastPut = (container) => contexts.get(groundCanvas(container))?.puts.at(-1) || null;

let plans;
let screens;

function mountMat(fit = 1) {
    return render(h(DndContext, null, h(MatFitProvider, { value: fit }, h(MatBoard))));
}

/** The mat's visit to the Guild Hall or the World Map: unmounted while there, mounted on return. */
function visitAndReturn(view, during = () => {}) {
    view.unmount();
    during();
    return mountMat();
}

/** What a fresh build puts on the canvas for the active Region, with nothing kept. */
function freshPut() {
    forgetGroundPlan();
    const view = mountMat();
    const put = lastPut(view.container);
    view.unmount();
    return put;
}

function settledRegion(names, seed) {
    const summary = budget(names.map(n => DEV_MAPS[n]), { cap: 128 });
    const result = layout(summary, { seed, mat: MAT(), crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64 });
    return Atlas.createRegion({ seed, ground: summary.ground, terrain: result.terrain }).region;
}

function sharePlace(biome, seed) {
    const recipe = { id: `kept_${biome}`, kind: 'base', biome, points: 0, nodes: [], shares: BIOME_TERRAIN_DEFAULTS[biome].shares, groundSeed: seed };
    const summary = budget([recipe], { cap: 128 });
    const result = layout(summary, { mat: MAT(), crowding: { hitboxPct: 80, overlapPct: 40 }, artRadius: () => 64, seed });
    return { seed, ground: summary.ground, terrain: result.terrain };
}

/** Every field of a value, typed arrays by their bytes: equal hashes, equal data. */
function digest(v, seen = new Set()) {
    if (v === null || typeof v !== 'object') return `${typeof v}:${Object.is(v, -0) ? '-0' : String(v)}`;
    if (ArrayBuffer.isView(v)) return `${v.constructor.name}[${Array.from(new Uint8Array(v.buffer, v.byteOffset, v.byteLength)).join(',')}]`;
    if (seen.has(v)) return '@cycle';
    seen.add(v);
    const out = Array.isArray(v)
        ? `[${v.map(x => digest(x, seen)).join(';')}]`
        : `{${Object.keys(v).map(k => `${k}=${digest(v[k], seen)}`).join(';')}}`;
    seen.delete(v);
    return out;
}

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});

beforeEach(() => {
    resetMatTuning();
    resetTuning();
    resetDrawSwitches();
    GameState.initNew();
    InventoryManager.init();
    fixtures.placeAt('fixture_producer', Math.round(matW() / 2), Math.round(matH() / 2));
    Atlas.createStarterRegion();
    contexts = new Map();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function getContext() {
        if (!contexts.has(this)) contexts.set(this, fakeContext());
        return contexts.get(this);
    });
    resetGroundSheets();
    primeGroundSheets(flatSheet);
    forgetGroundPlan();
    plans = vi.spyOn(TerrainSurface, 'buildGroundPlan');
    screens = vi.spyOn(GroundScreen, 'buildScreenPass');
});

afterEach(() => {
    cleanup();
    plans.mockRestore();
    screens.mockRestore();
    HTMLCanvasElement.prototype.getContext.mockRestore?.();
    resetGroundSheets();
    resetDrawSwitches();
    resetTuning();
    resetMatTuning();
    forgetGroundPlan();
    GameLoop.stop();
});

afterAll(() => {
    vi.restoreAllMocks();
});

describe('⭐ a return to the mat takes the kept plan, and draws the same picture', () => {
    it('⭐ the Starter Camp: no second plan, the screen pass again, the same bytes', () => {
        const view = mountMat();
        const first = lastPut(view.container);
        expect(plans).toHaveBeenCalledTimes(1);
        expect(screens).toHaveBeenCalledTimes(1);
        const back = visitAndReturn(view);
        expect(plans).toHaveBeenCalledTimes(1);
        expect(screens).toHaveBeenCalledTimes(2);
        expect(digest(lastPut(back.container))).toBe(digest(first));
        expect(digest(lastPut(back.container))).toBe(digest(freshPut()));
    });

    it('⭐ a settled place with water shapes, and one by shares with fine maps and bars', async () => {
        for (const make of [() => settledRegion(['forest', 'coast'], 101), () => Atlas.createRegion(sharePlace('coast', 4242)).region]) {
            const region = make();
            await act(async () => { expect(Atlas.travel(region.id).success).toBe(true); });
            forgetGroundPlan();
            plans.mockClear();
            const view = mountMat();
            const first = lastPut(view.container);
            const back = visitAndReturn(view);
            expect(plans).toHaveBeenCalledTimes(1);
            expect(digest(lastPut(back.container))).toBe(digest(first));
            back.unmount();
        }
    });

    it('a load of the same Region while away (fresh objects, the same contents) takes the kept plan', async () => {
        const view = mountMat();
        const first = lastPut(view.container);
        plans.mockClear();
        const back = visitAndReturn(view, () => {
            GameState.state.atlas = JSON.parse(JSON.stringify(GameState.state.atlas));
            EventBus.publish('game_reset', { reason: 'load' });
        });
        expect(plans).not.toHaveBeenCalled();
        expect(digest(lastPut(back.container))).toBe(digest(first));
    });
});

describe('⭐ everything the plan is made from builds afresh', () => {
    /** Mounted, away, `change` made, back: built afresh, and drawn as a fresh build draws it. */
    async function expectRebuild(change) {
        const view = mountMat();
        const before = lastPut(view.container);
        plans.mockClear();
        view.unmount();
        await act(async () => { await change(); });
        const back = mountMat();
        expect(plans).toHaveBeenCalledTimes(1);
        const after = lastPut(back.container);
        back.unmount();
        expect(digest(after)).toBe(digest(freshPut()));
        return { before, after };
    }

    it('⭐ a travel while away', async () => {
        const forest = settledRegion(['forest', 'mountain'], 33);
        const { before, after } = await expectRebuild(() => { expect(Atlas.travel(forest.id).success).toBe(true); });
        expect(digest(after)).not.toBe(digest(before));
    });

    it('⭐ a load of another Region while away', async () => {
        const forest = settledRegion(['forest'], 7);
        const { before, after } = await expectRebuild(() => {
            GameState.state.atlas.activeRegionId = forest.id;
            EventBus.publish('game_reset', { reason: 'load' });
        });
        expect(digest(after)).not.toBe(digest(before));
    });

    it('⭐ a new game on another ground while away', async () => {
        await expectRebuild(() => {
            GameState.initNew();
            const place = sharePlace('forest', 77);
            const { region } = Atlas.createRegion(place);
            GameState.state.atlas.activeRegionId = region.id;
            EventBus.publish('game_reset', { reason: 'new' });
        });
    });

    it('⭐ the same Region with another stored terrain (a widened or re-made ground) while away', async () => {
        const region = Atlas.createRegion(regionWith(65, 33, (c) => (c < 20 ? 'water' : 'grass'), { seed: 9 })).region;
        await act(async () => { Atlas.travel(region.id); });
        const { before, after } = await expectRebuild(() => {
            region.terrain = regionWith(65, 33, (c) => (c < 24 ? 'water' : 'grass'), { seed: 9 }).terrain;
            EventBus.publish(ENGINE_EVENTS.GAME_RESET, { reason: 'load' });
        });
        expect(digest(after)).not.toBe(digest(before));
    });

    it('⭐ the same Region with another seed while away', async () => {
        const region = Atlas.createRegion(fineRegionWith(65, 33, (i) => (i < 30 ? 'water:lake' : 'grass'), { seed: 9 })).region;
        await act(async () => { Atlas.travel(region.id); });
        await expectRebuild(() => {
            region.seed = 10;
            EventBus.publish('game_reset', { reason: 'load' });
        });
    });

    it('⭐ a mat of another size (the Mat Tuner) while away', async () => {
        const steps = matTuning('matSteps');
        const { before, after } = await expectRebuild(() => { expect(setMatTuning('matSteps', steps + 1)).toBe(true); });
        expect(after.width).toBeGreaterThan(before.width);
    });

    it('other look numbers (a test seam the game never uses)', async () => {
        await expectRebuild(() => { setTuning('marginWidth', 16); });
    });
});

describe('⭐ while the mat stays mounted nothing changes', () => {
    it('⭐ a later ground of the same contents still builds afresh and draws a new picture, as before', async () => {
        // A Region with no stored map is meadow whatever its maps' ground says: the mat hears
        // another Region, and its ground comes out the same data.
        const home = Atlas.activeRegion();
        expect(home.terrain ?? null).toBeNull();
        const twin = Atlas.createRegion({ seed: home.seed, ground: { main: 'forest', terrains: { forest: 'grass' } }, terrain: null }).region;
        expect(sameGroundData(regionGround(home, MAT()), regionGround(twin, MAT()))).toBe(true);
        const view = mountMat();
        const puts = () => contexts.get(groundCanvas(view.container)).puts.length;
        const before = puts();
        plans.mockClear();
        await act(async () => { expect(Atlas.travel(twin.id).success).toBe(true); });
        expect(plans).toHaveBeenCalledTimes(1);
        expect(puts()).toBe(before + 1);
    });

    it('a travel and back while mounted builds twice, as before', async () => {
        const forest = settledRegion(['forest', 'coast'], 101);
        const home = Atlas.activeRegionId();
        mountMat();
        plans.mockClear();
        await act(async () => { Atlas.travel(forest.id); });
        await act(async () => { Atlas.travel(home); });
        expect(plans).toHaveBeenCalledTimes(2);
    });
});

describe('⭐ the key is the ground\'s data, and nothing downstream changes it', () => {
    const MATS = [['shipped', () => MAT()], ['old', () => ({ w: 1760, h: 1126 })]];
    const regions = () => [
        ['meadow', { seed: 3, ground: null, terrain: null }],
        ['cells', regionWith(65, 33, (c, r) => (r < 6 ? 'water' : c > 40 ? 'stone' : 'grass'), { seed: 11 })],
        ['fine', fineRegionWith(65, 33, (i, j) => (j < 20 ? 'water:lake' : i > 150 ? 'stone' : 'grass'), { seed: 12, biome: 'mountain' })],
        ['coast', sharePlace('coast', 4242)],
        ['volcano', sharePlace('volcano', 99)]
    ];

    it('⭐ the same Region read twice is the same data; any two others are not', () => {
        const grounds = [];
        for (const [matName, mat] of MATS) {
            for (const [name, region] of regions()) {
                const a = regionGround(region, mat());
                const b = regionGround(JSON.parse(JSON.stringify(region)), mat());
                expect(a).not.toBe(b);
                expect(sameGroundData(a, b), `${name}@${matName}`).toBe(true);
                grounds.push([`${name}@${matName}`, a]);
            }
        }
        for (const [n1, g1] of grounds) {
            for (const [n2, g2] of grounds) {
                if (n1 !== n2) expect(sameGroundData(g1, g2), `${n1} vs ${n2}`).toBe(false);
            }
        }
    });

    it('⭐ the same data builds the same plan, field for field', () => {
        for (const [name, region] of regions()) {
            const a = TerrainSurface.buildGroundPlan(regionGround(region, MAT()));
            const b = TerrainSurface.buildGroundPlan(regionGround(JSON.parse(JSON.stringify(region)), MAT()));
            expect(digest(a), name).toBe(digest(b));
        }
    });

    it('⭐ the plan and its ground come out of the screen pass, the ambient life and the sky as they went in', () => {
        for (const [name, region] of regions()) {
            const ground = regionGround(region, MAT());
            const groundBefore = digest(ground);
            const plan = TerrainSurface.buildGroundPlan(ground);
            const planBefore = digest(plan);
            for (const fit of [1, 0.74, 1.3]) {
                const pixel = GroundScreen.groundPixel();
                const grid = GroundScreen.screenGrid(MAT(), pixel * boardScaleAt(fit));
                const pass = GroundScreen.buildScreenPass(plan, {
                    mat: MAT(), unit: grid.unit, pixel, pieces: true,
                    sheet: (id) => mutedSheet(sheetPath(id)),
                    prop: (id, asDrawn) => (asDrawn ? drawnSheet(propSheetPath(id)) : mutedSheet(propSheetPath(id)))
                });
                const life = groundLife(pass, plan);
                skyWorld({ plan, life, unitU: grid.unit, artU: boardScaleAt(fit) }, ambientRandom(5), 400);
            }
            expect(digest(plan), `${name}: plan`).toBe(planBefore);
            expect(digest(ground), `${name}: ground`).toBe(groundBefore);
        }
    });

    it('compares numbers by Object.is, typed arrays by kind and bytes, arrays with their holes, keys in order', () => {
        expect(sameGroundData({ a: 1, b: [1, 2] }, { a: 1, b: [1, 2] })).toBe(true);
        expect(sameGroundData({ a: 0 }, { a: -0 })).toBe(false);
        expect(sameGroundData({ a: NaN }, { a: NaN })).toBe(true);
        expect(sameGroundData(Float64Array.of(0), Float64Array.of(-0))).toBe(false);
        expect(sameGroundData(Uint8Array.of(1, 2), Uint8Array.of(1, 2))).toBe(true);
        expect(sameGroundData(Uint8Array.of(1, 2), Uint8Array.of(1, 3))).toBe(false);
        expect(sameGroundData(Uint8Array.of(1, 2), Int8Array.of(1, 2))).toBe(false);
        expect(sameGroundData(Uint8Array.of(1, 2), [1, 2])).toBe(false);
        expect(sameGroundData({ a: 1, b: 2 }, { b: 2, a: 1 })).toBe(false);
        expect(sameGroundData({ a: 1 }, { a: 1, b: undefined })).toBe(false);
        // eslint-disable-next-line no-sparse-arrays
        expect(sameGroundData([1, , 3], [1, undefined, 3])).toBe(false);
        expect(sameGroundData(new Map([[1, 2]]), new Map([[1, 2]]))).toBe(false);
        const m = new Map();
        expect(sameGroundData({ m }, { m })).toBe(true);
        expect(sameGroundData({ a: '1' }, { a: 1 })).toBe(false);
        expect(sameGroundData(null, {})).toBe(false);
    });

    it('holds one plan, and hands it back only when asked to and for the same data', () => {
        const [, a] = regions()[1];
        const [, b] = regions()[2];
        const build = vi.fn(() => ({}));
        const gA = regionGround(a, MAT());
        const p1 = groundPlanFor(gA, build, true);
        expect(groundPlanFor(regionGround(JSON.parse(JSON.stringify(a)), MAT()), build, true)).toBe(p1);
        expect(build).toHaveBeenCalledTimes(1);
        // Not asked to: built afresh even for the same data, and that one is kept.
        const p2 = groundPlanFor(gA, build, false);
        expect(p2).not.toBe(p1);
        expect(build).toHaveBeenCalledTimes(2);
        expect(groundPlanFor(gA, build, true)).toBe(p2);
        // Another ground replaces it: the first is built again after.
        groundPlanFor(regionGround(b, MAT()), build, true);
        expect(build).toHaveBeenCalledTimes(3);
        groundPlanFor(gA, build, true);
        expect(build).toHaveBeenCalledTimes(4);
        // Other look numbers: built again.
        setTuning('marginWidth', 16);
        groundPlanFor(gA, build, true);
        expect(build).toHaveBeenCalledTimes(5);
        resetTuning();
        groundPlanFor(gA, build, true);
        expect(build).toHaveBeenCalledTimes(6);
    });
});
