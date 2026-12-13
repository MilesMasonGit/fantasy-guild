// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, fireEvent, act, cleanup } from '@testing-library/react';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { addXP } from '../systems/hero/SkillSystem.js';
import { xpForLevel } from '../utils/XPCurve.js';
import * as Atlas from '../systems/atlas/Atlas.js';
import { flavourName } from '../systems/atlas/regionNames.js';
import * as World from '../systems/world/World.js';
import { CELL_STATE } from '../systems/world/frontier.js';
import { neighbours, cellId, parseCellId, ringOf } from '../systems/world/hex.js';
import { STRICT_RINGS } from '../config/worldTablesShape.js';
import { resetMatTuning } from '../config/matTuning.js';
import { setWorldTablesForTests, resetWorldTablesForTests, worldTables } from '../config/registries/worldTablesRegistry.js';
import worldJson from '../../data/world.json';
import { tileArt, ropeArt, symbolArt, expectedArt, DRAWN } from '../config/worldMapArt.js';
import { t } from '../i18n/index.js';
import { DeckDndContext } from '../ui/dnd/DndKit.jsx';
import { pushEscapeLayer } from '../ui/utils/escapeLayers.js';
import { WorldScreen } from '../ui/components/atlas/WorldScreen.jsx';
import { WorldCamera } from '../ui/components/atlas/WorldCamera.jsx';
import { WorldDrawer } from '../ui/components/atlas/WorldDrawer.jsx';
import { shortWords } from '../ui/components/atlas/WorldPrice.jsx';
import { NOTIFICATION_COLUMN, columnWidthAt } from '../ui/components/board/boardConstants.js';
import * as MatCap from '../systems/board/MatCap.js';
import { elapsedText, countShort } from '../utils/Formatters.js';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
    shownRings, ropeRing, cellLook, CELL_LOOK, cellMiddle, cellCentre, mapSize, hexPoints, cellCentreArt, clampView, viewOn, mapBounds, PAN_KEEP_PX,
    HEX_R, TILE_W, TILE_H, ART_SCALE, LOOK_FILTER, HALF_COLOUR
} from '../ui/components/atlas/worldMapLayout.js';
import { paintWorld, paintRope, ringEdges, pictureFrame, tileStandIn, FOG_RGB } from '../ui/components/atlas/worldPicture.js';
import { worldView } from '../ui/components/atlas/worldView.js';
import { WorldMap } from '../ui/components/atlas/WorldMap.jsx';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { cellMat } from '../systems/world/cellMat.js';
import { meetFrontierPrices, stockSettleCoins } from './fixtures/worldQa.js';
import * as LimesLessons from '../systems/quests/LimesLessons.js';
import { lessonSteps } from '../systems/quests/lessonPlan.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ The world map: the run's hex world as board tiles over a painted world, below the mat. The
 * strict rings show from the start and, past them, a place once the guild has settled beside it in
 * an open ring; each cell's
 * look says whether it is settled, can be settled now, is too dear, or is out of reach. The hover
 * names the place and its land and gives its price in the 9.9k shorthand; the World Map drawer holds
 * its ground dials and what it yields, its price and a large Settle, or, once settled, its picture
 * with its Tokens over the cap, the time spent there, a rename behind the quill and Travel.
 */

const q = (container, sel) => container.querySelector(sel);

function newGame() {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed: 77 });
    GameState.state.progress.rosterLimit = 4;
}

/** The screen and its drawer, as ReactRoot mounts them: the drawer beside, open while the map is. */
const screen = ({ onClose = vi.fn(), menuRight = false } = {}) => render(React.createElement(
    DeckDndContext.Provider, { value: { activePayload: null, isDragging: false } },
    React.createElement(WorldScreen, { onClose, menuRight }),
    React.createElement(WorldDrawer, { open: true, onClose, menuRight })
));
/** The drawer's width at this window's width, as the screen reserves it. */
const drawerPx = () => columnWidthAt(window.innerWidth, NOTIFICATION_COLUMN);
const cellOf = (id) => World.currentWorld().cells.find(c => c.id === id);
const pickCell = (container, id) => fireEvent.click(q(container, `[data-world-cell="${id}"]`));
/** Wait out the moment a frontier place's preview is laid out in, after the click has painted. */
const laidOut = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 0)); });
const payFor = (id) => {
    const hero = HeroManager.getAllHeroes()[0] || HeroManager.addHero(generateHero());
    for (const { skill, level } of cellOf(id).requires.skills) addXP(hero.id, skill, xpForLevel(level));
    for (const { itemId, qty } of cellOf(id).requires.items) InventoryManager.addItem(itemId, qty);
    stockSettleCoins(cellOf(id));
};

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});
beforeEach(() => newGame());
afterEach(() => {
    cleanup();
    SaveManager.currentSlot = null;
    GameLoop.stop();
});
afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('the map\'s geometry and looks (pure)', () => {
    it('reaches out to the strict rings always, and past them to the furthest ring a shown cell stands in', () => {
        const world = { rings: 6 };
        expect(shownRings(world, [{ ring: 0 }, { ring: 3 }])).toBe(STRICT_RINGS);
        expect(shownRings(world, [{ ring: 0 }, { ring: 3 }, { ring: 4 }])).toBe(4);
        expect(shownRings(world, [{ ring: 5 }])).toBe(5);
        expect(shownRings({ rings: 3 }, [{ ring: 3 }])).toBe(3);
        expect(shownRings(null, [])).toBe(0);
    });

    it('the rope goes round the furthest open ring, counted out from ring 1, never past the furthest ring shown', () => {
        const openTo = (n) => (ring) => ring <= n;
        expect(ropeRing(6, openTo(1), 3)).toBe(1);
        expect(ropeRing(6, openTo(2), 3)).toBe(2);
        expect(ropeRing(6, openTo(3), 3)).toBe(3);
        expect(ropeRing(6, openTo(4), 4)).toBe(4);
        // Ring 4 open but nothing shown in it yet: the rope stays round the furthest ring shown.
        expect(ropeRing(6, openTo(4), 3)).toBe(3);
        expect(ropeRing(6, openTo(9), 6)).toBe(6);
        // A ring opened past a shut one does not carry the rope out.
        expect(ropeRing(6, (ring) => ring !== 2, 6)).toBe(1);
        expect(ropeRing(0, openTo(1), 0)).toBe(0);
    });

    it('⭐ three looks: settled in full colour, in reach (on the frontier in an open ring, paid for or not) in half colour, a frontier place behind an unbought ring star and any other in the off grey', () => {
        const met = { met: true };
        const short = { met: false };
        expect(Object.values(CELL_LOOK).sort()).toEqual(['grey', 'reach', 'settled']);
        expect(cellLook({ state: CELL_STATE.SETTLED, price: short })).toBe(CELL_LOOK.SETTLED);
        expect(cellLook({ state: CELL_STATE.FRONTIER, price: met })).toBe(CELL_LOOK.REACH);
        // Half colour means in reach, not affordable: the price does not grey a place beside the guild's land.
        expect(cellLook({ state: CELL_STATE.FRONTIER, price: short })).toBe(CELL_LOOK.REACH);
        expect(cellLook({ state: CELL_STATE.FRONTIER, price: short, lock: null })).toBe(CELL_LOOK.REACH);
        // A ring the guild may not settle yet (the Hall's ring stars) stays grey until the star is bought.
        expect(cellLook({ state: CELL_STATE.FRONTIER, price: met, lock: { ring: 2, stars: [] } })).toBe(CELL_LOOK.GREY);
        expect(cellLook({ state: CELL_STATE.BEYOND, price: met })).toBe(CELL_LOOK.GREY);
        expect(LOOK_FILTER[CELL_LOOK.SETTLED]).toBe('none');
        expect(LOOK_FILTER[CELL_LOOK.REACH]).toBe(HALF_COLOUR);
        expect(LOOK_FILTER[CELL_LOOK.GREY]).toBe('var(--grey-off)');
    });

    it('⭐ a place the guild could settle no longer pulses, and the map draws no flag', () => {
        const src = readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '../ui/components/atlas/WorldMap.jsx'), 'utf8');
        expect(src).not.toMatch(/data-world-pulse|FlagMark|HereFlag|setInterval|requestAnimationFrame/);
        // The one animation left is the glow on the place the guild is in.
        expect(src.match(/<animate /g)).toHaveLength(1);
    });

    it('puts flat-topped neighbours side by side on whole art pixels, drawn at 2x', () => {
        expect(cellCentreArt({ q: 0, r: 0 })).toEqual({ x: 0, y: 0 });
        expect(cellCentreArt({ q: 1, r: 0 })).toEqual({ x: 63, y: 36 });
        expect(cellCentreArt({ q: 0, r: 1 })).toEqual({ x: 0, y: 73 });
        expect(cellMiddle({ q: 1, r: 0 })).toEqual({ x: 63 * ART_SCALE, y: 36 * ART_SCALE });
        expect([TILE_W, TILE_H]).toEqual([84, 78]);
    });

    it('keeps the plan helpers the Ledger in the CMS draws its world with, at any radius', () => {
        expect(cellCentre({ q: 1, r: 0 }, 40)).toEqual({ x: 60, y: 35 });
        expect(cellCentre({ q: 0, r: 1 }, 40)).toEqual({ x: 0, y: 69 });
        expect(mapSize(3, 40)).toEqual({ width: 440, height: 485 });
        expect(hexPoints(10).split(' ')).toHaveLength(6);
    });

    it('keeps some of the map in sight however far it is dragged, and centres on a cell', () => {
        const bounds = mapBounds([{ q: 0, r: 0 }, { q: 3, r: 0 }, { q: -3, r: 0 }]);
        const sight = { w: 1000, h: 700 };
        const far = clampView({ x: 99999, y: -99999 }, sight, bounds);
        expect(far.x + bounds.minX).toBe(sight.w - PAN_KEEP_PX);
        expect(far.y + bounds.maxY).toBe(PAN_KEEP_PX);
        expect(viewOn({ q: 0, r: 0 }, sight)).toEqual({ x: 500, y: 350 });
    });
});

describe('the world picture (pure)', () => {
    const world = () => World.currentWorld();

    it('paints every pixel, the backdrop where it is handed no ground, and is the size its frame says', () => {
        const frame = pictureFrame(3);
        const picture = paintWorld({ cells: world().cells, rings: 3 });
        expect([picture.width, picture.height]).toEqual([frame.width, frame.height]);
        const alpha = new Set();
        for (let i = 3; i < picture.data.length; i += 4) alpha.add(picture.data[i]);
        expect([...alpha]).toEqual([255]);
        // A corner lies past every cell handed (the strict rings): the backdrop, give or take its
        // dither; the Hall's middle is painted land.
        const at = (x, y) => [...picture.data.slice((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 3)];
        const [r, g, b] = at(0, 0);
        expect(r - FOG_RGB[0]).toBeGreaterThanOrEqual(0);
        expect(r - FOG_RGB[0]).toBeLessThanOrEqual(6);
        expect([g, b]).toEqual([FOG_RGB[1], FOG_RGB[2]]);
        expect(at(frame.originX, frame.originY)).not.toEqual([FOG_RGB[0], FOG_RGB[1], FOG_RGB[2]]);
    });

    it('is the same picture every time for the same world', () => {
        const a = paintWorld({ cells: world().cells, rings: 3 });
        const b = paintWorld({ cells: world().cells, rings: 3 });
        expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
    });

    it('draws one rope, round the outer edge of one ring only, never round the Hall', () => {
        // Ring k meets ring k+1 along 6 (2k + 1) edges: 18 round ring 1, 42 round ring 3, not their sum.
        const far = (e) => Math.hypot(e.mid.x, e.mid.y);
        expect(ringEdges(world().cells, 2, cellCentreArt).edges).toHaveLength(30);
        expect(ringEdges(world().cells, 0, cellCentreArt).edges).toHaveLength(0);
        const one = ringEdges(world().cells, 1, cellCentreArt);
        expect(one.edges).toHaveLength(18);
        const edges = ringEdges(world().cells, 3, cellCentreArt);
        expect(edges.edges).toHaveLength(42);
        // Round ring 3 the rope lies wholly outside where it lies round ring 1.
        expect(Math.min(...edges.edges.map(far))).toBeGreaterThan(Math.max(...one.edges.map(far)));
        for (const e of [...one.edges, ...edges.edges]) {
            expect(far(e)).toBeGreaterThan(HEX_R * 1.4);
            expect(['flat', 'rise', 'fall']).toContain(e.kind);
        }
        const rope = paintRope(edges, pictureFrame(3));
        let drawn = 0;
        for (let i = 3; i < rope.data.length; i += 4) if (rope.data[i]) drawn++;
        expect(drawn).toBeGreaterThan(42 * 40);
        // The owner's pieces replace the stand-in's: none drawn when every kind is skipped.
        const none = paintRope(edges, pictureFrame(3), { skip: ['flat', 'rise', 'fall'], skipKnots: true });
        expect(none.data.some(v => v !== 0)).toBe(false);
    });

    it('a tile stand-in is the size of the owner\'s tile, a hex face with its side showing under it', () => {
        const tile = tileStandIn('highland');
        expect([tile.width, tile.height]).toEqual([84, 78]);
        const alphaAt = (x, y) => tile.data[(y * tile.width + x) * 4 + 3];
        expect(alphaAt(42, 36)).toBe(255);
        expect(alphaAt(42, 76)).toBe(255);
        expect(alphaAt(0, 0)).toBe(0);
        expect(alphaAt(83, 77)).toBe(0);
    });

    it('draws the code stand-ins until a picture is listed as drawn, then the owner\'s file', () => {
        expect(DRAWN).toEqual([]);
        expect(tileArt('highland')).toBeNull();
        expect(tileArt('highland', ['world_tile_highland'])).toBe('/assets/ui/world/world_tile_highland.png');
        expect(ropeArt('knot', ['world_rope_knot'])).toBe('/assets/ui/world/world_rope_knot.png');
        expect(symbolArt('wetland', ['world_symbol_wetland'])).toBe('/assets/ui/world/world_symbol_wetland.png');
        expect(expectedArt()).toHaveLength(6 + 4 + 5);
    });
});

describe('⭐ the world map screen', () => {
    it('paints a kit with its biome\'s look from the world tables in force; any other kit as the Plains', () => {
        const kits = [...worldJson.kits, { ...worldJson.kits[0], id: 'ashfield', name: 'Ashfield', biome: 'volcano' }];
        const cells = World.currentWorld().cells.filter(c => c.ring === 2);
        cells[0].kit = 'ashfield';
        cells[1].kit = 'nowhere';
        try {
            setWorldTablesForTests({ ...worldJson, kits, biomes: { ...worldJson.biomes, volcano: { ...worldJson.biomes.volcano, map: { tones: ['#5a4a46', '#4a3c39', '#3a2f2d'] } } } });
            const { container } = screen();
            expect(q(container, `[data-world-tile="${cells[0].id}"]`).getAttribute('data-world-land')).toBe('ashfield');
            expect(q(container, `[data-world-tile="${cells[1].id}"]`).getAttribute('data-world-land')).toBe('plains');
        } finally {
            resetWorldTablesForTests();
        }
    });

    it('⭐ draws the strict rings as tiles, the Hall settled and glowing, the ring beside it in half colour though nothing is paid for, the rest in the off grey', () => {
        const { container } = screen();
        expect(container.querySelectorAll('[data-world-cell]')).toHaveLength(1 + 6 + 12 + 18);
        expect(container.querySelectorAll('[data-world-tile]')).toHaveLength(37);
        const lookOf = (id) => q(container, `[data-world-cell="${id}"]`).getAttribute('data-world-look');
        for (const cell of World.currentWorld().cells.filter(c => c.ring <= STRICT_RINGS)) {
            const want = cell.ring === 0 ? CELL_LOOK.SETTLED : cell.ring === 1 ? CELL_LOOK.REACH : CELL_LOOK.GREY;
            expect(lookOf(cell.id), cell.id).toBe(want);
        }
        expect(World.priceOf(World.currentWorld().cells.find(c => c.id === '1,0')).met).toBe(false);
        expect(q(container, '[data-world-tile="1,0"]').style.filter).toBe(HALF_COLOUR);
        expect(q(container, `[data-world-tile="${World.currentWorld().cells.find(c => c.ring === 3).id}"]`).style.filter).toBe('var(--grey-off)');
        expect(q(container, '[data-world-here]').getAttribute('data-world-here')).toBe('0,0');
        expect(q(container, '[data-world-map] [data-flag-mark]')).toBeNull();
        // The Hall's place is shown first, settled, with no Settle.
        expect(q(container, '[data-world-detail="0,0"]')).toBeTruthy();
        expect(q(container, '[data-world-settle]')).toBeNull();
    });

    it('past ring 3 only the places beside a settled one show, once their ring\'s star is lit', () => {
        const world = World.currentWorld();
        const strict = 1 + 6 + 12 + 18;
        const { container } = screen();
        expect(q(container, '[data-world-map]').getAttribute('data-world-rings')).toBe(String(STRICT_RINGS));
        expect(container.querySelectorAll('[data-world-cell]')).toHaveLength(strict);
        cleanup();
        // A ring-3 place settled: ring 4 waits for its star, so nothing past ring 3 shows yet.
        const edge = world.cells.find(c => c.ring === STRICT_RINGS);
        Atlas.createRegion({ ingredients: [`world_cell_${edge.id}`], cellId: edge.id });
        expect(World.ringLockOf({ ring: STRICT_RINGS + 1 })).not.toBeNull();
        const { container: locked } = screen();
        expect(locked.querySelectorAll('[data-world-cell]')).toHaveLength(strict);
        cleanup();
        // Its star lit: the ring-4 places beside it show, and no other.
        GameState.state.progress.guildUpgrades[World.ringLockOf({ ring: STRICT_RINGS + 1 }).stars[0].id] = 1;
        const beside = neighbours(edge).map(n => cellId(n.q, n.r)).filter(id => ringOf(parseCellId(id)) === STRICT_RINGS + 1);
        expect(beside.length).toBeGreaterThan(0);
        const { container: after } = screen();
        expect(q(after, '[data-world-map]').getAttribute('data-world-rings')).toBe(String(STRICT_RINGS + 1));
        expect(after.querySelectorAll('[data-world-cell]')).toHaveLength(strict + beside.length);
        for (const id of beside) expect(q(after, `[data-world-cell="${id}"]`), id).toBeTruthy();
        expect(World.currentWorld().cells.filter(c => c.ring > STRICT_RINGS).map(c => c.id).sort()).toEqual([...beside].sort());
    });

    it('⭐ one rope: round ring 1 on a new game, out a ring with each ring star bought, round the places shown past ring 3', () => {
        const ropeOf = () => {
            const { container } = screen();
            const ring = Number(q(container, '[data-world-map]').getAttribute('data-world-rope-ring'));
            cleanup();
            return ring;
        };
        const light = (ring) => { GameState.state.progress.guildUpgrades[World.ringLockOf({ ring }).stars[0].id] = 1; };
        const edgesNow = () => {
            const view = worldView();
            const { edges } = ringEdges(view.cells, view.ropeRing, cellCentreArt);
            return { view, edges };
        };
        expect(ropeOf()).toBe(1);
        expect(edgesNow().edges).toHaveLength(18);
        light(2);
        expect(ropeOf()).toBe(2);
        expect(edgesNow().edges).toHaveLength(30);
        light(3);
        expect(ropeOf()).toBe(3);
        expect(edgesNow().edges).toHaveLength(42);
        // Ring 4 open, but nothing of it in sight until a ring-3 place is settled: the rope waits at ring 3.
        light(4);
        expect(ropeOf()).toBe(3);
        for (const id of ['1,0', '2,0', '3,0']) Atlas.createRegion({ ingredients: [`world_cell_${id}`], cellId: id });
        expect(ropeOf()).toBe(4);
        const { view, edges } = edgesNow();
        const ring4 = view.cells.filter(c => c.ring === 4);
        expect(ring4.length).toBeGreaterThan(0);
        // Only round the ring-4 places in sight: their outer edges, no more than three each.
        expect(edges.length).toBeGreaterThan(0);
        expect(edges.length).toBeLessThanOrEqual(3 * ring4.length);
        const near = (e) => ring4.some(c => {
            const o = cellCentreArt(c);
            return Math.hypot(e.mid.x - o.x, e.mid.y - o.y) < HEX_R;
        });
        for (const e of edges) expect(near(e)).toBe(true);
    });

    it('⭐ every place within reach, settled or on the frontier, shows its map preview; no other place does', async () => {
        for (const id of ['1,0', '2,0', '3,0']) Atlas.createRegion({ ingredients: [`world_cell_${id}`], cellId: id });
        for (let ring = 2; ring <= STRICT_RINGS + 1; ring++) {
            const lock = World.ringLockOf({ ring });
            if (lock) GameState.state.progress.guildUpgrades[lock.stars[0].id] = 1;
        }
        const { container } = screen();
        const states = new Map([...container.querySelectorAll('[data-world-cell]')]
            .map(el => [el.getAttribute('data-world-cell'), el.getAttribute('data-world-state')]));
        const seen = { [CELL_STATE.SETTLED]: 0, [CELL_STATE.FRONTIER]: 0, [CELL_STATE.BEYOND]: 0 };
        for (const [id, state] of states) {
            pickCell(container, id);
            await laidOut();
            seen[state]++;
            const reachable = state === CELL_STATE.SETTLED || state === CELL_STATE.FRONTIER;
            expect(!!q(container, `[data-world-detail="${id}"] [data-world-preview]`), `${id} (${state})`).toBe(reachable);
            if (reachable) expect(q(container, '[data-world-preview] canvas[data-map-preview]'), id).toBeTruthy();
            // Only a settled place counts its Tokens.
            expect(!!q(container, '[data-world-count]'), id).toBe(state === CELL_STATE.SETTLED);
        }
        expect(seen[CELL_STATE.SETTLED]).toBe(4);
        expect(seen[CELL_STATE.FRONTIER]).toBeGreaterThan(6);
        expect(seen[CELL_STATE.BEYOND]).toBeGreaterThan(0);
    }, 120_000);

    it('⭐ a place lists its enemy camps beside what it yields, a boss\'s among them; a place with none has no Enemies section', () => {
        const tables = worldTables();
        const skillOf = (typeId) => getTokenType(typeId)?.config?.skill || null;
        const hallOrigins = (cellOf('0,0').origins || []).map(o => o.id);
        const campsOf = (cell) => cellMat(cell, tables, { skillOf, hallOrigins }).camps.map(c => c.typeId);
        const strict = World.currentWorld().cells.filter(c => c.ring >= 1 && c.ring <= STRICT_RINGS);
        const armed = strict.find(c => campsOf(c).length > 1) || strict.find(c => campsOf(c).length > 0);
        const calm = strict.find(c => campsOf(c).length === 0) || cellOf('0,0');
        expect(armed).toBeTruthy();
        const { container } = screen();
        pickCell(container, armed.id);
        const section = q(container, '[data-world-enemies]');
        expect(section).toBeTruthy();
        expect(q(section, 'h3').textContent).toBe(t('worldMap.enemies'));
        expect([...section.querySelectorAll('[data-world-enemy]')].map(el => el.getAttribute('data-world-enemy'))).toEqual(campsOf(armed));
        // It stands right after Yields.
        expect(q(container, '[data-world-yields]').nextElementSibling).toBe(section);
        pickCell(container, calm.id);
        expect(q(container, `[data-world-detail="${calm.id}"]`)).toBeTruthy();
        expect(q(container, '[data-world-enemies]')).toBeNull();
        // A boss's camp is listed with the rest.
        const bossKit = tables.kits.find(k => (k.bossCamps || []).length);
        const boss = strict.find(c => campsOf(c).some(id => (bossKit?.bossCamps || []).includes(id)));
        if (boss) {
            pickCell(container, boss.id);
            const ids = [...container.querySelectorAll('[data-world-enemy]')].map(el => el.getAttribute('data-world-enemy'));
            expect(ids.some(id => bossKit.bossCamps.includes(id))).toBe(true);
        }
    });

    it('⭐ a place past ring 3 in sight opens in the drawer with its ground, yields and price, and settles like any other', async () => {
        for (const id of ['1,0', '2,0', '3,0']) Atlas.createRegion({ ingredients: [`world_cell_${id}`], cellId: id });
        for (let ring = 2; ring <= STRICT_RINGS + 1; ring++) {
            const lock = World.ringLockOf({ ring });
            if (lock) GameState.state.progress.guildUpgrades[lock.stars[0].id] = 1;
        }
        const far = '4,0';
        const onClose = vi.fn();
        const { container } = screen({ onClose });
        pickCell(container, far);
        expect(q(container, `[data-world-detail="${far}"]`)).toBeTruthy();
        expect(q(container, '[data-world-ground]')).toBeTruthy();
        expect(q(container, '[data-world-yields]')).toBeTruthy();
        expect(q(container, '[data-world-price]')).toBeTruthy();
        // The place the whole world holds for this seed, to the price.
        expect(cellOf(far)).toEqual(World.previewWorld(World.currentWorld().seed).cells.find(c => c.id === far));
        act(() => payFor(far));
        act(() => { fireEvent.click(q(container, `[data-world-settle="${far}"]`)); });
        await act(async () => { fireEvent.click(q(container, `[data-world-settle-yes="${far}"]`)); });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(World.activeCellId()).toBe(far);
    });

    it('each tile shows the nodes its place holds most of, and no item row', () => {
        const { container } = screen();
        expect(q(container, '[data-world-contents="1,0"] [data-world-plate]')).toBeNull();
        const nodes = [...container.querySelectorAll('[data-world-contents="1,0"] [data-world-node]')];
        expect(nodes.length).toBeGreaterThan(0);
        expect(nodes.length).toBeLessThanOrEqual(4);
        expect(q(container, '[data-world-contents="0,0"] img')).toBeTruthy();
    });

    it('⭐ the hover names the place and its land, gives its skills as skill lines and its costs as sprites with amounts, red when short', () => {
        const cell = cellOf('1,0');
        const [first] = cell.requires.items;
        InventoryManager.addItem(first.itemId, 12345);
        const { container } = screen();
        fireEvent.pointerEnter(q(container, '[data-world-cell="1,0"]'), { clientX: 400, clientY: 300 });
        const box = document.querySelector('[data-tooltip]');
        expect(box.textContent).toContain(flavourName(cell.seed >>> 0));
        const tip = box.querySelector('[data-world-tip="1,0"]');
        expect(q(tip, '[data-world-tip-terrain]').textContent).toBe(World.cellName(cell));
        expect(tip.textContent).not.toMatch(/Ring/);
        expect(tip.querySelectorAll('[data-world-tip-price] [data-world-tip-sprite] img').length)
            .toBe(cell.requires.items.length + (World.priceOf(cell).coins ? 1 : 0));
        const cost = q(tip, `[data-world-tip-price] [data-world-tip-sprite="${first.itemId}"]`);
        expect(cost.getAttribute('data-world-tip-outline')).toBe('work');
        expect(q(cost, '[data-world-tip-amount]').textContent).toBe(countShort(World.priceOf(cell).items[0].need));
        const skill = cell.requires.skills[0];
        // The new game's first hero, at level 1 in everything.
        expect(q(tip, `[data-world-tip-requires] [data-cost-skill="${skill.skill}"]`).getAttribute('data-cost-met')).toBe('false');
    });

    it('⭐ the place the guild is in glows, the glow of old, and it moves when the guild moves', async () => {
        const glowOf = (container) => {
            const glows = [...container.querySelectorAll('[data-world-here]')];
            expect(glows).toHaveLength(1);
            expect(container.querySelectorAll('animate')).toHaveLength(1);
            const animate = q(glows[0], 'animate');
            expect(animate.getAttribute('values')).toBe('#fbbf24;#fde68a');
            expect(animate.getAttribute('dur')).toBe('1s');
            expect(animate.getAttribute('calcMode')).toBe('discrete');
            expect(glows[0].getAttribute('stroke-width')).toBe('4');
            expect(container.querySelector('[data-flag-mark]')).toBeNull();
            return glows[0].getAttribute('data-world-here');
        };
        const first = render(React.createElement(WorldMap, { view: worldView(), onSelect: () => {} }));
        expect(glowOf(first.container)).toBe('0,0');
        cleanup();
        meetFrontierPrices();
        expect(World.settleCell('1,0').success).toBe(true);
        const view = worldView();
        expect(view.cells.find(c => c.id === '1,0').here).toBe(true);
        const moved = render(React.createElement(WorldMap, { view, onSelect: () => {}, selectedId: '1,0' }));
        expect(glowOf(moved.container)).toBe('1,0');
        // A picked place the guild is in keeps its gold line inside the glow, so both read.
        const line = q(moved.container, '[data-world-outline="1,0"]');
        expect(line.getAttribute('data-world-outline-kind')).toBe('select');
        expect(line.getAttribute('points')).not.toBe(q(moved.container, '[data-world-here]').getAttribute('points'));
    });

    it('the pointer over a cell shows it in full colour with a white outline', () => {
        const { container } = screen();
        const far = World.currentWorld().cells.find(c => c.ring === 3).id;
        expect(q(container, `[data-world-tile="${far}"]`).style.filter).not.toBe('none');
        fireEvent.pointerEnter(q(container, `[data-world-cell="${far}"]`), { clientX: 10, clientY: 10 });
        expect(q(container, `[data-world-tile="${far}"]`).style.filter).toBe('none');
        expect(q(container, `[data-world-contents="${far}"]`).style.filter).toBe('none');
        expect(q(container, `[data-world-outline="${far}"]`)).toBeTruthy();
        fireEvent.pointerLeave(q(container, `[data-world-cell="${far}"]`));
        expect(q(container, `[data-world-outline="${far}"]`)).toBeNull();
    });

    it('runs under the whole screen, centred in the room the nav, the hero bar and the drawer leave', () => {
        // A 1366 x 768 screen, the nav 152 px on the left, the hero bar 100 px at the foot.
        const SCREEN = { left: 0, top: 0, right: 1366, bottom: 768, width: 1366, height: 768 };
        const ROOM = { left: 152, top: 0, right: 1366, bottom: 668, width: 1214, height: 668 };
        const anchor = document.body.appendChild(document.createElement('div'));
        const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
            if (this === anchor) return SCREEN;
            if (this.hasAttribute('data-world-camera-room')) return ROOM;
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        });
        const inMap = (el) => !!el.closest?.('[data-world-backdrop]');
        const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () { return inMap(this) ? SCREEN.width : 0; });
        const ch = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function () { return inMap(this) ? SCREEN.height : 0; });
        try {
            const { container } = render(React.createElement(
                DeckDndContext.Provider, { value: { activePayload: null, isDragging: false } },
                React.createElement(WorldCamera, {
                    open: true,
                    tableAnchor: { current: anchor },
                    world: React.createElement(WorldScreen, { onClose: vi.fn() })
                }, React.createElement('div'))
            ));
            // Laid in the screen's box, not the column's room: nothing at the column's edge clips it.
            const map = q(anchor, '[data-world-map]');
            expect(map).toBeTruthy();
            expect(container.querySelector('[data-world-map]')).toBeNull();
            expect(map.className).toContain('inset-0');
            // The Hall's place in the middle of the room left clear between the nav, the hero bar and
            // the drawer, flush to the screen's right edge.
            const sight = { w: ROOM.width - drawerPx(), h: ROOM.height };
            const at = viewOn(World.currentWorld().cells.find(c => c.ring === 0), sight);
            expect(map.getAttribute('data-world-view')).toBe(`${at.x},${at.y}`);
            const drawn = map.firstElementChild.style.transform;
            expect(drawn).toBe(`translate3d(${at.x + ROOM.left}px, ${at.y + ROOM.top}px, 0)`);
            // The place's panel is the drawer now, not a box over the map.
            expect(q(anchor, '[data-world-panel]')).toBeNull();
        } finally {
            rect.mockRestore();
            cw.mockRestore();
            ch.mockRestore();
            cleanup();
            anchor.remove();
        }
    });

    it('with the nav on the right, the drawer stands at the left edge and the map centres right of it', () => {
        const SCREEN = { left: 0, top: 0, right: 1366, bottom: 768, width: 1366, height: 768 };
        const ROOM = { left: 0, top: 0, right: 1214, bottom: 668, width: 1214, height: 668 };
        const anchor = document.body.appendChild(document.createElement('div'));
        const rect = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function () {
            if (this === anchor) return SCREEN;
            if (this.hasAttribute('data-world-camera-room')) return ROOM;
            return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
        });
        const inMap = (el) => !!el.closest?.('[data-world-backdrop]');
        const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () { return inMap(this) ? SCREEN.width : 0; });
        const ch = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function () { return inMap(this) ? SCREEN.height : 0; });
        try {
            const { container } = render(React.createElement(
                DeckDndContext.Provider, { value: { activePayload: null, isDragging: false } },
                React.createElement(WorldCamera, {
                    open: true,
                    tableAnchor: { current: anchor },
                    world: React.createElement(WorldScreen, { onClose: vi.fn(), menuRight: true })
                }, React.createElement('div')),
                React.createElement(WorldDrawer, { open: true, menuRight: true, onClose: vi.fn() })
            ));
            const map = q(anchor, '[data-world-map]');
            const sight = { w: SCREEN.width - drawerPx() - (SCREEN.right - ROOM.right), h: ROOM.height };
            const at = viewOn(World.currentWorld().cells.find(c => c.ring === 0), sight);
            expect(map.getAttribute('data-world-view')).toBe(`${at.x},${at.y}`);
            expect(map.firstElementChild.style.transform).toBe(`translate3d(${at.x + drawerPx()}px, ${at.y}px, 0)`);
            expect(q(container, '[data-world-panel]').getAttribute('data-side-drawer')).toBe('left');
        } finally {
            cw.mockRestore();
            ch.mockRestore();
            rect.mockRestore();
            cleanup();
            anchor.remove();
        }
    });

    it('a drag moves the map and the click that ends it chooses nothing', () => {
        const { container } = screen();
        const map = q(container, '[data-world-map]');
        const before = map.getAttribute('data-world-view');
        const cell = q(container, '[data-world-cell="1,0"]');
        fireEvent.pointerDown(cell, { button: 0, pointerId: 1, clientX: 100, clientY: 100 });
        fireEvent.pointerMove(window, { pointerId: 1, clientX: 60, clientY: 80 });
        fireEvent.pointerUp(window, { pointerId: 1, clientX: 60, clientY: 80 });
        fireEvent.click(cell);
        expect(map.getAttribute('data-world-view')).not.toBe(before);
        expect(q(container, '[data-world-detail="0,0"]')).toBeTruthy();
        fireEvent.click(cell);
        expect(q(container, '[data-world-detail="1,0"]')).toBeTruthy();
    });

    it('Settle greys out and says what is short until the guild can pay, the cell in half colour all along; then it settles, and the map closes', async () => {
        const onClose = vi.fn();
        const { container } = screen({ onClose });
        pickCell(container, '1,0');
        const settle = () => q(container, '[data-world-settle="1,0"]');
        expect(settle().disabled).toBe(true);
        const price = World.priceOf(cellOf('1,0'));
        expect(q(container, '[data-world-message]').textContent).toBe(shortWords(price));
        expect(q(container, '[data-world-cell="1,0"]').getAttribute('data-world-reach')).toBe('true');
        expect(q(container, '[data-world-tile="1,0"]').style.filter).toBe(HALF_COLOUR);
        expect(q(container, '[data-world-contents="1,0"]').style.filter).toBe(HALF_COLOUR);

        act(() => payFor('1,0'));
        expect(settle().disabled).toBe(false);
        expect(q(container, '[data-world-message]')).toBeNull();
        expect(q(container, '[data-world-cell="1,0"]').getAttribute('data-world-reach')).toBe('true');
        expect(q(container, '[data-world-tile="1,0"]').style.filter).toBe(HALF_COLOUR);
        expect(q(container, '[data-world-contents="1,0"]').style.filter).toBe(HALF_COLOUR);
        expect(container.querySelectorAll('[data-world-map] animate')).toHaveLength(1);
        expect(q(container, '[data-world-here]').getAttribute('data-world-here')).toBe('0,0');
        // Settling asks first: Cancel leaves everything as it was, Confirm settles.
        act(() => { fireEvent.click(settle()); });
        expect(onClose).not.toHaveBeenCalled();
        expect(World.activeCellId()).not.toBe('1,0');
        expect(q(container, '[data-world-settle-confirm="1,0"]').textContent).toContain(q(container, '[data-world-name]').textContent);
        expect(settle()).toBeNull();
        act(() => { fireEvent.click(q(container, '[data-world-settle-no="1,0"]')); });
        expect(q(container, '[data-world-settle-confirm]')).toBeNull();
        expect(World.activeCellId()).not.toBe('1,0');
        act(() => { fireEvent.click(settle()); });
        await act(async () => { fireEvent.click(q(container, '[data-world-settle-yes="1,0"]')); });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(World.activeCellId()).toBe('1,0');
        // The place keeps the name the map showed.
        expect(Atlas.activeRegion().flavourName).toBe(flavourName(cellOf('1,0').seed >>> 0));
    });

    it('a cell beyond the frontier offers nothing to press, only why', () => {
        const { container } = screen();
        const beyond = World.currentWorld().cells.find(c => c.ring === 2);
        pickCell(container, beyond.id);
        expect(q(container, `[data-world-detail="${beyond.id}"]`)).toBeTruthy();
        expect(q(container, '[data-world-settle]')).toBeNull();
        expect(q(container, '[data-world-travel]')).toBeNull();
        expect(q(container, '[data-world-detail-state]').textContent).toBe(t('worldMap.beyond'));
    });

    it('the panel holds what a place yields and its price; the tip holds neither list', () => {
        const { container } = screen();
        pickCell(container, '1,0');
        const yields = q(container, '[data-world-yields]');
        expect(yields.querySelectorAll('[data-entity-ribbon], img').length).toBeGreaterThan(0);
        expect(q(container, '[data-world-price]')).toBeTruthy();
        expect(q(container, '[data-world-terrain]').textContent).toBe(World.cellName(cellOf('1,0')));
    });

    it('a settled place elsewhere shows its picture and facts and offers Travel, which closes the map; the flag marks where the guild is, with no words', async () => {
        payFor('0,1');
        expect(World.settleCell('0,1').success).toBe(true);
        const onClose = vi.fn();
        const { container } = screen({ onClose });
        expect(q(container, '[data-world-detail="0,1"]')).toBeTruthy();
        expect(q(container, '[data-world-detail-here] [data-flag-mark]').style.width).toBe('48px');
        expect(q(container, '[data-world-panel]').textContent).not.toContain(t('worldMap.here'));
        expect(q(container, '[data-world-travel]')).toBeNull();
        pickCell(container, '0,0');
        expect(q(container, '[data-world-facts]')).toBeTruthy();
        expect(q(container, '[data-world-preview]')).toBeTruthy();
        expect(q(container, '[data-world-preview] [data-world-count]')).toBeTruthy();
        expect(q(container, '[data-world-ground]')).toBeTruthy();
        expect(q(container, '[data-world-playtime]')).toBeTruthy();
        await act(async () => { fireEvent.click(q(container, '[data-world-travel="0,0"]')); });
        expect(onClose).toHaveBeenCalledTimes(1);
        expect(World.activeCellId()).toBe('0,0');
    });

    it('a settled place is renamed on its panel: Enter keeps the name, Escape drops it', () => {
        payFor('0,1');
        World.settleCell('0,1');
        const { container } = screen();
        fireEvent.click(q(container, '[data-world-rename="0,1"]'));
        const input = q(container, '[data-world-rename-input="0,1"]');
        fireEvent.change(input, { target: { value: 'Fresh Name' } });
        fireEvent.keyDown(input, { key: 'Enter' });
        expect(Atlas.activeRegion().flavourName).toBe('Fresh Name');
        expect(q(container, '[data-world-name]').textContent).toBe('Fresh Name');
        fireEvent.click(q(container, '[data-world-rename="0,1"]'));
        fireEvent.change(q(container, '[data-world-rename-input="0,1"]'), { target: { value: 'Never Kept' } });
        fireEvent.keyDown(q(container, '[data-world-rename-input="0,1"]'), { key: 'Escape' });
        expect(Atlas.activeRegion().flavourName).toBe('Fresh Name');
        // A place not yet settled has no rename.
        pickCell(container, '1,0');
        expect(q(container, '[data-world-rename]')).toBeNull();
    });

    it('Escape in the rename box drops the draft and leaves the map open', () => {
        payFor('0,1');
        World.settleCell('0,1');
        const closeMap = vi.fn();
        const offNav = pushEscapeLayer(closeMap);
        try {
            const { container } = screen();
            fireEvent.click(q(container, '[data-world-rename="0,1"]'));
            fireEvent.change(q(container, '[data-world-rename-input="0,1"]'), { target: { value: 'Half Typed' } });
            fireEvent.keyDown(q(container, '[data-world-rename-input="0,1"]'), { key: 'Escape' });
            expect(closeMap).not.toHaveBeenCalled();
            expect(q(container, '[data-world-rename-input="0,1"]')).toBeNull();
            expect(Atlas.activeRegion().flavourName).not.toBe('Half Typed');
            // With the box gone, the next Escape is the map's.
            fireEvent.keyDown(document, { key: 'Escape' });
            expect(closeMap).toHaveBeenCalledTimes(1);
        } finally {
            offNav();
        }
    });

    it('Escape to cancel a drag over the map does not close it', () => {
        const onClose = vi.fn();
        screen({ onClose });
        document.body.classList.add('gi-dnd-active');
        try {
            fireEvent.keyDown(document, { key: 'Escape' });
        } finally {
            document.body.classList.remove('gi-dnd-active');
        }
        expect(onClose).not.toHaveBeenCalled();
    });

    it('the panel\'s close X closes it', () => {
        const onClose = vi.fn();
        const { container } = screen({ onClose });
        fireEvent.click(q(container, '[data-world-close]'));
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('has no book and no tabs', () => {
        const { container } = screen();
        expect(q(container, '[data-tome-pages]')).toBeNull();
        expect(q(container, '[role="tab"]')).toBeNull();
    });

    it('a save from before the world shows one line and no map', () => {
        GameState.state.world = null;
        const { container } = screen();
        expect(q(container, '[data-world-none]').textContent).toBe(t('worldMap.noWorld'));
        expect(q(container, '[data-world-map]')).toBeNull();
    });
});

describe('⭐ the World Map drawer (brief 570 D4)', () => {
    const dialsOf = (container) => Object.fromEntries([...container.querySelectorAll('[data-world-dial]')]
        .map(d => [d.getAttribute('data-world-dial'), Number(d.getAttribute('data-world-dial-percent'))]));

    it('⭐ the place the guild is on: its preview with Tokens over the cap in the corner, the three dials, its time there; no fact rows or Token list', () => {
        const home = Atlas.activeRegionId();
        GameState.state.atlas.regions[home].playtimeMs = (60 + 24) * 60_000;
        const { container } = screen();
        const drawer = q(container, '[data-world-panel]');
        expect(drawer.getAttribute('data-side-drawer')).toBe('right');
        expect(q(drawer, '[data-world-detail="0,0"]')).toBeTruthy();
        expect(q(drawer, '[data-world-preview] [data-world-count]').textContent).toBe(`${MatCap.tokenCount()}/${MatCap.matCap()}`);
        expect(Object.keys(dialsOf(drawer))).toEqual(['water', 'grass', 'stone']);
        expect(dialsOf(drawer)).toEqual(World.placeGround('0,0'));
        expect(q(drawer, '[data-world-playtime]').textContent).toBe('1h 24m');
        expect(q(drawer, '[data-world-fact]')).toBeNull();
        expect(q(drawer, '[data-world-holds]')).toBeNull();
        expect(q(drawer, '[data-world-token]')).toBeNull();
        // The rename is the quill, a bare icon button.
        const quill = q(drawer, '[data-world-rename="0,0"]');
        expect(quill.textContent).toBe('');
        expect(quill.getAttribute('aria-label')).toBe('Rename');
    });

    it('a place on the frontier shows its map preview, its dials, what it yields and its price; no count or time', async () => {
        const { container } = screen();
        pickCell(container, '1,0');
        await laidOut();
        const drawer = q(container, '[data-world-panel]');
        expect(dialsOf(drawer)).toEqual(World.placeGround('1,0'));
        const { water, grass, stone } = dialsOf(drawer);
        expect(water + grass + stone).toBe(100);
        expect(q(drawer, '[data-world-yields]')).toBeTruthy();
        expect(q(drawer, '[data-world-price]')).toBeTruthy();
        expect(q(drawer, '[data-world-preview] canvas[data-map-preview]')).toBeTruthy();
        expect(q(drawer, '[data-world-count]')).toBeNull();
        expect(q(drawer, '[data-world-playtime]')).toBeNull();
        expect(q(drawer, '[data-world-rename]')).toBeNull();
    });

    it('a settled place the guild has left counts its own Tokens over the guild\'s cap, and keeps its time', () => {
        const home = Atlas.activeRegionId();
        payFor('0,1');
        expect(World.settleCell('0,1').success).toBe(true);
        GameState.state.atlas.regions[home].playtimeMs = 5 * 60_000;
        const { container } = screen();
        pickCell(container, '0,0');
        const { count, cap } = Atlas.capStatusOf(home);
        expect(count).toBeGreaterThan(0);
        expect(q(container, '[data-world-count]').textContent).toBe(`${count}/${cap}`);
        expect(q(container, '[data-world-playtime]').textContent).toBe(elapsedText(5 * 60_000));
        // The place the guild moved to counts as the cap does.
        pickCell(container, '0,1');
        expect(q(container, '[data-world-count]').textContent).toBe(`${MatCap.tokenCount()}/${MatCap.matCap()}`);
    });

    it('stands on the left with the nav on the right; stays shut while the map is closed or shows no world', () => {
        const left = screen({ menuRight: true });
        expect(q(left.container, '[data-world-panel]').getAttribute('data-side-drawer')).toBe('left');
        cleanup();
        const shut = render(React.createElement(WorldDrawer, { open: false, onClose: vi.fn() }));
        expect(q(shut.container, '[data-world-panel]')).toBeNull();
        cleanup();
        GameState.state.world = null;
        const none = screen();
        expect(q(none.container, '[data-world-panel]')).toBeNull();
        expect(q(none.container, '[data-world-none]')).toBeTruthy();
    });
});

describe('the QA panel\'s frontier prices', () => {
    it('tops up what the frontier asks and raises the first hero, so every ring 1 cell can be paid', () => {
        // A game with no hero (a dev roster) is refused: the price asks for skill levels.
        GameState.state.heroes = [];
        expect(meetFrontierPrices()).toMatchObject({ success: false });
        HeroManager.addHero(generateHero());
        const result = meetFrontierPrices();
        expect(result).toMatchObject({ success: true, cells: 6 });
        for (const cell of World.currentWorld().cells.filter(c => c.ring === 1)) expect(World.priceOf(cell).met, cell.id).toBe(true);
    });
});

describe('the world map has no cartographer\'s note: Limes speaks the goal', () => {
    it('no note heads the panel, even while the lessons\' goal (settle a place) is the step', () => {
        LimesLessons.startLessons();
        for (const step of lessonSteps()) LimesLessons.report(step.targetType, 1, { ...(step.match || {}) });
        expect(LimesLessons.currentStep()?.id).toBe('settle');
        const { container } = screen();
        expect(q(container, '[data-world-note]')).toBeNull();
        // Limes speaks it from the navigation bar, not from the map.
    });
});

describe('a place\'s name', () => {
    it('is the name its seed gives before it is settled, and its Region takes the same name', () => {
        const cell = cellOf('1,0');
        expect(World.placeName(cell)).toBe(flavourName(cell.seed >>> 0));
        expect(World.placeName(cellOf('0,0'))).toBe(World.cellName(cellOf('0,0')));
        const written = World.writePlace({ ...cell }, { cellId: cell.id });
        expect(written.success).toBe(true);
        expect(written.region.flavourName).toBe(World.placeName(cell));
    });
});
