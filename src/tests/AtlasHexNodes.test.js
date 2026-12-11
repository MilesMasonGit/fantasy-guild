// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as World from '../systems/world/World.js';
import { CELL_STATE } from '../systems/world/frontier.js';
import { cellMat } from '../systems/world/cellMat.js';
import { HALL_TYPE_ID } from '../systems/atlas/Layout.js';
import { TOKENS, getTokenType } from '../config/registries/tokenRegistry.js';
import { getItem } from '../config/registries/itemRegistry.js';
import { SKILLS } from '../config/registries/skillRegistry.js';
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { t } from '../i18n/index.js';
import { worldView, placeNodes, commonNodes, NODES_SHOWN } from '../ui/components/atlas/worldView.js';
import { WorldMap } from '../ui/components/atlas/WorldMap.jsx';
import { nodeBoxes, NODE_PX } from '../ui/components/atlas/worldMapLayout.js';
import { isGroveType, ownersOf } from '../systems/board/Groves.js';
import { FLOOR_ITEM_PX } from '../ui/utils/lootFlight.js';
import { CellTip } from '../ui/components/atlas/WorldPrice.jsx';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Each hex on the Atlas shows the three nodes its place's mat holds most copies of, layered,
 * the most common in front; the Guild Hall on ring 0. Hovering a hex shows sprites only, in the
 * order requirements, yields, price, the requirement and price sprites outlined green when the
 * guild has enough and red when not, with no names and no amounts.
 */

function newGame(seed = 77) {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    EngineBootstrap.createDefaultGameData();
    World.createWorld({ seed });
}

const ofType = (type) => Object.keys(TOKENS).filter(id => getTokenType(id)?.tokenType === type);
/** Nodes no Forest or Orchard plants: they stand as themselves. */
const loneNodes = () => {
    const planted = new Set(Object.values(TOKENS).flatMap(d => (d.spawner?.spawns || []).map(s => s.typeId)));
    return ofType('resource').filter(id => !planted.has(id));
};

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});
beforeEach(() => newGame());
afterEach(() => cleanup());
afterAll(() => {
    vi.restoreAllMocks();
    resetMatTuning();
});

describe('which nodes a hex shows (pure)', () => {
    const [a, b, c, d] = loneNodes();
    const enemy = ofType('enemy')[0];
    const building = ofType('station')[0];
    const camp = ofType('camp')[0];

    it('has the token kinds the tests need', () => {
        expect([a, b, c, d, enemy, building, camp].every(Boolean)).toBe(true);
    });

    it('the three with the most copies, the most first', () => {
        const nodes = [{ typeId: a, count: 2 }, { typeId: b, count: 9 }, { typeId: c, count: 1 }, { typeId: d, count: 5 }];
        expect(NODES_SHOWN).toBe(3);
        expect(commonNodes(nodes)).toEqual([b, d, a]);
    });

    it('leaves out enemies and buildings, however many', () => {
        const nodes = [{ typeId: enemy, count: 50 }, { typeId: building, count: 40 }, { typeId: camp, count: 30 }, { typeId: a, count: 1 }];
        expect(commonNodes(nodes)).toEqual([a]);
    });

    it('a place with fewer kinds shows fewer; none shows none', () => {
        expect(commonNodes([{ typeId: a, count: 3 }, { typeId: b, count: 4 }])).toEqual([b, a]);
        expect(commonNodes([])).toEqual([]);
    });

    it('a tie keeps the mat\'s own order', () => {
        expect(commonNodes([{ typeId: a, count: 4 }, { typeId: b, count: 4 }, { typeId: c, count: 4 }, { typeId: d, count: 4 }])).toEqual([a, b, c]);
    });
});

describe('a tree shows its Forest (pure)', () => {
    const forest = Object.keys(TOKENS).find(id => (getTokenType(id)?.tags || []).includes('Forest') && getTokenType(id)?.spawner?.spawns?.length === 1);
    const tree = getTokenType(forest)?.spawner?.spawns?.[0]?.typeId;
    const perGrove = 1 + Number(getTokenType(forest)?.spawner?.allowance || 0);
    const other = loneNodes()[0];

    it('has a Forest, its tree and a node no grove plants', () => {
        expect([forest, tree, other].every(Boolean)).toBe(true);
        expect(getTokenType(forest).sprite).toBeTruthy();
    });

    it('a tree kind stands as its Forest, ranked by its trees, not by the Forests the mat lays', () => {
        // Many trees are only two Forests, yet they outrank three of the other node.
        expect(perGrove * 2).toBeGreaterThan(3);
        expect(commonNodes([{ typeId: other, count: 3 }, { typeId: tree, count: perGrove * 2 }])).toEqual([forest, other]);
        // One more of the other node than there are trees ranks it first.
        expect(commonNodes([{ typeId: tree, count: 6 }, { typeId: other, count: 7 }])).toEqual([other, forest]);
        // A tie keeps the mat's own order.
        expect(commonNodes([{ typeId: tree, count: 5 }, { typeId: other, count: 5 }])).toEqual([forest, other]);
        expect(commonNodes([{ typeId: other, count: 5 }, { typeId: tree, count: 5 }])).toEqual([other, forest]);
        // A few trees are still one Forest, never none.
        expect(commonNodes([{ typeId: tree, count: 1 }])).toEqual([forest]);
    });

    it('a node no grove plants stays itself', () => {
        expect(commonNodes([{ typeId: other, count: 2 }])).toEqual([other]);
    });
});

describe('where a hex\'s nodes stand (pure)', () => {
    const groupOf = (boxes, bounds) => {
        const parts = boxes.map((b, i) => {
            const f = bounds[i] || { left: 0, top: 0, right: 1, bottom: 1 };
            return { l: b.left + f.left * NODE_PX, t: b.top + f.top * NODE_PX, r: b.left + f.right * NODE_PX, b: b.top + f.bottom * NODE_PX };
        });
        return {
            midX: (Math.min(...parts.map(p => p.l)) + Math.max(...parts.map(p => p.r))) / 2,
            midY: (Math.min(...parts.map(p => p.t)) + Math.max(...parts.map(p => p.b))) / 2
        };
    };
    const bottomHeavy = { left: 0.25, top: 0.5, right: 0.75, bottom: 1 };
    const tall = { left: 0.1, top: 0.05, right: 0.9, bottom: 0.95 };

    it('centres the drawn art of the group on the hex\'s middle, within a pixel, on whole pixels', () => {
        for (const n of [1, 2, 3]) {
            for (const bounds of [[], Array(n).fill(bottomHeavy), [tall, bottomHeavy, tall].slice(0, n)]) {
                const boxes = nodeBoxes(n, bounds);
                expect(boxes).toHaveLength(n);
                for (const b of boxes) expect(Number.isInteger(b.left) && Number.isInteger(b.top)).toBe(true);
                const { midX, midY } = groupOf(boxes, bounds);
                expect(Math.abs(midX), `${n} x`).toBeLessThanOrEqual(1);
                expect(Math.abs(midY), `${n} y`).toBeLessThanOrEqual(1);
            }
        }
        expect(nodeBoxes(0)).toEqual([]);
    });

    it('keeps the most common in front and lowest, the others a little behind it', () => {
        const [front, ...back] = nodeBoxes(3, Array(3).fill(bottomHeavy));
        for (const b of back) expect(b.top).toBeLessThan(front.top);
        expect(back[0].left).toBeLessThan(front.left);
        expect(back[1].left).toBeGreaterThan(front.left);
    });
});

describe('a hex\'s nodes in the world', () => {
    it('every shown place\'s nodes are its mat\'s three most common nodes; ring 0 is the Guild Hall', () => {
        const world = World.currentWorld();
        const nodes = placeNodes(world, world.cells);
        const tables = worldTables();
        const hallOrigins = (world.cells.find(c => c.ring === 0)?.origins || []).map(o => o.id);
        const skillOf = (id) => getTokenType(id)?.config?.skill || null;
        expect(nodes.get('0,0')).toEqual([HALL_TYPE_ID]);
        for (const cell of world.cells.filter(c => c.ring > 0)) {
            const mat = cellMat(cell, tables, { skillOf, hallOrigins });
            // Each tree's trees go to the grove that plants it; a grove ranks by those trees.
            const ranked = new Map();
            for (const n of mat.nodes) {
                const id = ownersOf(n.typeId).find(g => getTokenType(g)?.spawner?.spawns?.some(s => s?.typeId === n.typeId)) || n.typeId;
                ranked.set(id, (ranked.get(id) || 0) + n.count);
            }
            const want = [...ranked].filter(([id, count]) => count > 0 && (getTokenType(id)?.tokenType === 'resource' || isGroveType(id)))
                .sort((x, y) => y[1] - x[1]).slice(0, 3).map(([id]) => id);
            expect(nodes.get(cell.id), cell.id).toEqual(want);
            for (const id of nodes.get(cell.id)) expect(ownersOf(id), `${cell.id} shows a tree, not its grove`).toEqual([]);
        }
    });

    it('reading them changes neither the world nor the game', () => {
        const before = JSON.stringify(GameState.state);
        const world = World.currentWorld();
        const cells = world.cells.length;
        placeNodes(world, world.cells);
        worldView();
        expect(World.currentWorld().cells.length).toBe(cells);
        expect(JSON.stringify(GameState.state)).toBe(before);
    });

    it('each hex draws its nodes layered and centred, the most common in front, and no item row', () => {
        const view = worldView();
        const { container } = render(React.createElement(WorldMap, { view, onSelect: () => {} }));
        expect(container.querySelector('[data-world-plate]')).toBeNull();
        for (const cell of view.cells) {
            const box = container.querySelector(`[data-world-contents="${cell.id}"]`);
            const drawn = [...box.querySelectorAll('[data-world-node]')];
            expect(drawn.map(el => el.getAttribute('data-world-node')).reverse(), cell.id).toEqual(cell.nodes);
            const at = drawn.map(el => ({ left: parseFloat(el.style.left), top: parseFloat(el.style.top), w: parseFloat(el.style.width) }));
            for (const p of at) {
                expect(Number.isInteger(p.left) && Number.isInteger(p.top)).toBe(true);
                expect(p.w).toBe(64);
            }
            if (!at.length) continue;
            // Centred (no art read on a test page, so on the boxes): the group's middle on the hex's middle.
            const lo = Math.min(...at.map(p => p.left));
            const hi = Math.max(...at.map(p => p.left + p.w));
            expect(Math.abs(lo + hi)).toBeLessThanOrEqual(1);
            const top = Math.min(...at.map(p => p.top));
            const bottom = Math.max(...at.map(p => p.top + p.w));
            expect(Math.abs(top + bottom)).toBeLessThanOrEqual(1);
            // The front one is drawn last and stands lowest.
            const front = at[at.length - 1];
            for (const p of at.slice(0, -1)) expect(p.top).toBeLessThan(front.top);
        }
        const hall = container.querySelector('[data-world-contents="0,0"]');
        expect([...hall.querySelectorAll('[data-world-node]')].map(el => el.getAttribute('data-world-node'))).toEqual([HALL_TYPE_ID]);
    });
});

describe('⭐ the hover box: sprites, not numbers', () => {
    const frontier = () => worldView().cells.find(c => c.state === CELL_STATE.FRONTIER && c.price.items.length && c.price.skills.length);

    it('requirements, yields, price, in that order; terrain first and the notes after', () => {
        const cell = frontier();
        const { container } = render(React.createElement(CellTip, { cell }));
        const tip = container.querySelector(`[data-world-tip="${cell.id}"]`);
        const order = [...tip.children].map(el => [...el.attributes].map(a => a.name).find(n => n.startsWith('data-world-tip-')));
        expect(order.slice(0, 4)).toEqual(['data-world-tip-terrain', 'data-world-tip-requires', 'data-world-tip-yields', 'data-world-tip-price']);
        expect([...tip.querySelectorAll('[data-world-tip-requires] [data-world-tip-sprite]')].map(el => el.getAttribute('data-world-tip-sprite')))
            .toEqual(cell.price.skills.map(r => r.skill));
        expect([...tip.querySelectorAll('[data-world-tip-yields] [data-world-tip-sprite]')].map(el => el.getAttribute('data-world-tip-sprite')))
            .toEqual(cell.outputs);
        const paid = [...cell.price.items.map(r => r.itemId), ...(cell.price.coins ? [COIN_ITEM_ID] : [])];
        expect([...tip.querySelectorAll('[data-world-tip-price] [data-world-tip-sprite]')].map(el => el.getAttribute('data-world-tip-sprite')))
            .toEqual(paid);
    });

    it('item and coin sprites are as big as loot on the mat at its natural size; skill sprites match them', () => {
        const cell = frontier();
        const { container } = render(React.createElement(CellTip, { cell }));
        expect(FLOOR_ITEM_PX).toBe(64);
        const sprites = [...container.querySelectorAll('[data-world-tip-sprite]')];
        expect(sprites.length).toBeGreaterThan(0);
        for (const el of sprites) {
            expect(el.style.width, el.getAttribute('data-world-tip-sprite')).toBe(`${FLOOR_ITEM_PX}px`);
            expect(el.style.height).toBe(`${FLOOR_ITEM_PX}px`);
            expect(el.querySelector('img').style.width).toBe(`${FLOOR_ITEM_PX}px`);
        }
    });

    it('no names and no amounts: only the terrain line and the section words are text', () => {
        const cell = frontier();
        const { container } = render(React.createElement(CellTip, { cell }));
        const tip = container.querySelector(`[data-world-tip="${cell.id}"]`);
        expect(tip.textContent).not.toMatch(/\d/);
        for (const r of cell.price.items) expect(tip.textContent).not.toContain(getItem(r.itemId).name);
        for (const r of cell.price.skills) expect(tip.textContent).not.toContain(SKILLS[r.skill].name);
        for (const id of cell.outputs) expect(tip.textContent).not.toContain(getItem(id)?.name || id);
        const words = [cell.terrain, t('worldMap.requires'), t('worldMap.yields'), t('worldMap.price'), cell.lock ? null : ''].filter(w => w !== null);
        let rest = tip.textContent;
        for (const w of words) rest = rest.replace(w, '');
        if (cell.lock) rest = rest.replace(tip.querySelector('[data-world-tip-lock]').textContent, '');
        expect(rest.trim()).toBe('');
    });

    it('a requirement or price sprite is outlined green when the guild has enough and red when not; yields have none', () => {
        const cell = frontier();
        const [item, ...restItems] = cell.price.items;
        const [skill, ...restSkills] = cell.price.skills;
        const price = {
            ...cell.price,
            items: [{ ...item, have: item.need, short: false }, ...restItems.map(r => ({ ...r, have: 0, short: true }))],
            skills: [{ ...skill, have: skill.need + 1, short: false }, ...restSkills.map(r => ({ ...r, have: 0, short: true }))],
            coins: { need: 10, have: 3, short: true }
        };
        const { container } = render(React.createElement(CellTip, { cell: { ...cell, price } }));
        const kindOf = (sel) => container.querySelector(sel).getAttribute('data-world-tip-outline');
        expect(kindOf(`[data-world-tip-price] [data-world-tip-sprite="${item.itemId}"]`)).toBe('work');
        expect(kindOf(`[data-world-tip-requires] [data-world-tip-sprite="${skill.skill}"]`)).toBe('work');
        expect(kindOf(`[data-world-tip-price] [data-world-tip-sprite="${COIN_ITEM_ID}"]`)).toBe('alert');
        for (const r of restItems) expect(kindOf(`[data-world-tip-price] [data-world-tip-sprite="${r.itemId}"]`)).toBe('alert');
        for (const r of restSkills) expect(kindOf(`[data-world-tip-requires] [data-world-tip-sprite="${r.skill}"]`)).toBe('alert');
        for (const el of container.querySelectorAll('[data-world-tip-yields] [data-world-tip-sprite]')) {
            expect(el.getAttribute('data-world-tip-outline')).toBeNull();
        }
    });

    it('a settled place shows only its yields; the beyond and ring-lock notes stay', () => {
        const view = worldView();
        const hall = view.cells.find(c => c.ring === 0);
        const settled = render(React.createElement(CellTip, { cell: { ...hall, outputs: view.cells.find(c => c.outputs.length).outputs } })).container;
        expect(settled.querySelector('[data-world-tip-requires]')).toBeNull();
        expect(settled.querySelector('[data-world-tip-price]')).toBeNull();
        expect(settled.querySelector('[data-world-tip-yields]')).toBeTruthy();
        cleanup();
        const beyond = view.cells.find(c => c.state === CELL_STATE.BEYOND);
        const far = render(React.createElement(CellTip, { cell: beyond })).container;
        expect(far.textContent).toContain(t('worldMap.beyond'));
        const locked = view.cells.find(c => c.lock);
        if (locked) {
            cleanup();
            const box = render(React.createElement(CellTip, { cell: locked })).container;
            expect(box.querySelector('[data-world-tip-lock]')).toBeTruthy();
        }
    });
});
