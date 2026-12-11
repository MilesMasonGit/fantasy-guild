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
import { worldTables } from '../config/registries/worldTablesRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { t } from '../i18n/index.js';
import { worldView, placeNodes, commonNodes, NODES_SHOWN } from '../ui/components/atlas/worldView.js';
import { WorldMap } from '../ui/components/atlas/WorldMap.jsx';
import { nodeBoxes, NODE_PX, HEX_R, ART_SCALE } from '../ui/components/atlas/worldMapLayout.js';
import { isGroveType, ownersOf } from '../systems/board/Groves.js';
import { FLOOR_ITEM_PX } from '../ui/utils/lootFlight.js';
import { CellTip } from '../ui/components/atlas/WorldPrice.jsx';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { countShort } from '../utils/Formatters.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * ⭐ Each hex on the Atlas shows the four nodes its place's mat holds most copies of, 2 x 2, the
 * most common in front; the Guild Hall on ring 0. Hovering a hex shows, in order, the land, the
 * skills it requires as the shared skill lines, its settling costs as sprites with the amount at
 * their foot, outlined green when the guild has enough and red when not, and last its yields
 * outlined white; nothing in it has a hover of its own.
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
    const [a, b, c, d, e] = loneNodes();
    const enemy = ofType('enemy')[0];
    const building = ofType('station')[0];
    const camp = ofType('camp')[0];

    it('has the token kinds the tests need', () => {
        expect([a, b, c, d, e, enemy, building, camp].every(Boolean)).toBe(true);
    });

    it('the four with the most copies, the most first', () => {
        const nodes = [{ typeId: a, count: 2 }, { typeId: b, count: 9 }, { typeId: c, count: 1 }, { typeId: d, count: 5 }, { typeId: e, count: 3 }];
        expect(NODES_SHOWN).toBe(4);
        expect(commonNodes(nodes)).toEqual([b, d, e, a]);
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
        expect(commonNodes([{ typeId: a, count: 4 }, { typeId: b, count: 4 }, { typeId: c, count: 4 }, { typeId: d, count: 4 }, { typeId: e, count: 4 }])).toEqual([a, b, c, d]);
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
        for (const n of [1, 2, 3, 4]) {
            for (const bounds of [[], Array(n).fill(bottomHeavy), [tall, bottomHeavy, tall, bottomHeavy].slice(0, n)]) {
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

    it('four stand 2 x 2, the two most common in the front row, the next two behind', () => {
        const [f0, f1, b0, b1] = nodeBoxes(4, Array(4).fill(bottomHeavy));
        expect(f0.top).toBe(f1.top);
        expect(b0.top).toBe(b1.top);
        expect(b0.top).toBeLessThan(f0.top);
        expect(f0.left).toBe(b0.left);
        expect(f1.left).toBe(b1.left);
        expect(f0.left).toBeLessThan(f1.left);
    });

    it('three: the most common in front between the next two behind; two: side by side', () => {
        const [front, ...back] = nodeBoxes(3, Array(3).fill(bottomHeavy));
        for (const b of back) expect(b.top).toBeLessThan(front.top);
        expect(back[0].left).toBeLessThan(front.left);
        expect(back[1].left).toBeGreaterThan(front.left);
        expect(back[0].left + back[1].left).toBe(2 * front.left);
        const [first, second] = nodeBoxes(2, Array(2).fill(bottomHeavy));
        expect(first.top).toBe(second.top);
        expect(first.left).toBeLessThan(second.left);
    });

    it('the whole boxes of four stay inside the hex\'s top face, so no sprite reaches a neighbour', () => {
        const R = HEX_R * ART_SCALE;
        const half = (Math.sqrt(3) / 2) * R;
        const inside = (x, y) => Math.abs(y) <= half && Math.abs(x) <= R - Math.abs(y) / Math.sqrt(3);
        for (const n of [1, 2, 3, 4]) {
            for (const box of nodeBoxes(n)) {
                for (const [x, y] of [[box.left, box.top], [box.left + NODE_PX, box.top], [box.left, box.top + NODE_PX], [box.left + NODE_PX, box.top + NODE_PX]]) {
                    expect(inside(x, y), `${n}: ${x},${y}`).toBe(true);
                }
            }
        }
    });
});

describe('a hex\'s nodes in the world', () => {
    it('every shown place\'s nodes are its mat\'s four most common nodes; ring 0 is the Guild Hall', () => {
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
                .sort((x, y) => y[1] - x[1]).slice(0, 4).map(([id]) => id);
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

    it('each hex draws its nodes 2 x 2 and centred, the back row first and the most common last, and no item row', () => {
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
            // Drawn back row first: no sprite stands lower than one drawn after it; the most common is drawn last.
            for (let i = 1; i < at.length; i++) expect(at[i].top).toBeGreaterThanOrEqual(at[i - 1].top);
            expect(drawn[drawn.length - 1].getAttribute('data-world-node-rank')).toBe('0');
        }
        const hall = container.querySelector('[data-world-contents="0,0"]');
        expect([...hall.querySelectorAll('[data-world-node]')].map(el => el.getAttribute('data-world-node'))).toEqual([HALL_TYPE_ID]);
    });
});

describe('⭐ the hover box', () => {
    const frontier = () => worldView().cells.find(c => c.state === CELL_STATE.FRONTIER && c.price.items.length && c.price.skills.length);
    const kindsOf = (tip) => [...tip.children].map(el => [...el.attributes].map(a => a.name).find(n => n.startsWith('data-world-tip-')));

    it('the land, Requires Skill, Settling Costs, the notes, and Yields last', () => {
        const cell = frontier();
        const { container } = render(React.createElement(CellTip, { cell }));
        const tip = container.querySelector(`[data-world-tip="${cell.id}"]`);
        const order = kindsOf(tip);
        expect(order.slice(0, 3)).toEqual(['data-world-tip-terrain', 'data-world-tip-requires', 'data-world-tip-price']);
        expect(order[order.length - 1]).toBe('data-world-tip-yields');
        expect(t('worldMap.requires')).toBe('Requires Skill');
        expect(t('worldMap.price')).toBe('Settling Costs');
        expect(tip.querySelector('[data-world-tip-requires]').firstChild.textContent).toBe('Requires Skill');
        expect(tip.querySelector('[data-world-tip-price]').firstChild.textContent).toBe('Settling Costs');
        expect(tip.querySelector('[data-world-tip-yields]').firstChild.textContent).toBe(t('worldMap.yields'));
        expect([...tip.querySelectorAll('[data-world-tip-yields] [data-world-tip-sprite]')].map(el => el.getAttribute('data-world-tip-sprite')))
            .toEqual(cell.outputs);
        const paid = [...cell.price.items.map(r => r.itemId), ...(cell.price.coins ? [COIN_ITEM_ID] : [])];
        expect([...tip.querySelectorAll('[data-world-tip-price] [data-world-tip-sprite]')].map(el => el.getAttribute('data-world-tip-sprite')))
            .toEqual(paid);
    });

    it('a locked ring\'s note stands above the yields', () => {
        const cell = { ...frontier(), lock: { ring: 2, stars: [{ id: 'star_ring_2', name: 'Ring 2 Star' }] } };
        const { container } = render(React.createElement(CellTip, { cell }));
        const order = kindsOf(container.querySelector('[data-world-tip]'));
        expect(order.indexOf('data-world-tip-lock')).toBe(order.length - 2);
    });

    it('each skill required is the shared skill line: blue when a hero meets it, grey when not, the best hero under it', () => {
        const cell = frontier();
        const [skill, ...restSkills] = cell.price.skills;
        const price = {
            ...cell.price,
            skills: [{ ...skill, have: skill.need + 1, short: false }, ...restSkills.map(r => ({ ...r, have: 0, short: true }))]
        };
        const { container } = render(React.createElement(CellTip, { cell: { ...cell, price } }));
        const lines = [...container.querySelectorAll('[data-world-tip-requires] [data-cost-line="skill"]')];
        expect(lines.map(el => el.getAttribute('data-cost-skill'))).toEqual(price.skills.map(r => r.skill));
        expect(lines.map(el => el.getAttribute('data-cost-met'))).toEqual(price.skills.map(r => (r.short ? 'false' : 'true')));
        expect(lines[0].querySelector('[data-item-bar-count]').textContent).toBe(t('costLine.level', { level: skill.need }));
        expect(lines[0].querySelector('[data-cost-under="best"]')).toBeTruthy();
        expect(container.querySelector('[data-world-tip-requires] [data-world-tip-sprite]')).toBeNull();
    });

    it('each settling cost is a sprite as big as loot on the mat, its amount in white at its foot in short form', () => {
        const cell = frontier();
        const price = { ...cell.price, items: cell.price.items.map((r, i) => (i === 0 ? { ...r, need: 12500 } : r)), coins: { need: 300, have: 0, short: true } };
        const { container } = render(React.createElement(CellTip, { cell: { ...cell, price } }));
        expect(FLOOR_ITEM_PX).toBe(64);
        const sprites = [...container.querySelectorAll('[data-world-tip-price] [data-world-tip-sprite]')];
        expect(sprites).toHaveLength(price.items.length + 1);
        const wants = [...price.items.map(r => r.need), 300];
        sprites.forEach((el, i) => {
            expect(el.style.width).toBe(`${FLOOR_ITEM_PX}px`);
            expect(el.querySelector('img').style.width).toBe(`${FLOOR_ITEM_PX}px`);
            const amount = el.querySelector('[data-world-tip-amount]');
            expect(amount.textContent).toBe(countShort(wants[i]));
            expect(amount.className).toContain('text-white');
            expect(amount.className).toContain('ui-text-outline-2');
            expect(amount.className).toMatch(/-bottom-1/);
        });
        expect(sprites[0].querySelector('[data-world-tip-amount]').textContent).toBe('12.5k');
        for (const el of container.querySelectorAll('[data-world-tip-yields] [data-world-tip-sprite]')) {
            expect(el.style.width).toBe(`${FLOOR_ITEM_PX}px`);
            expect(el.querySelector('[data-world-tip-amount]')).toBeNull();
        }
    });

    it('a cost is outlined green when the guild has enough and red when not; every yield white', () => {
        const cell = frontier();
        const [item, ...restItems] = cell.price.items;
        const price = {
            ...cell.price,
            items: [{ ...item, have: item.need, short: false }, ...restItems.map(r => ({ ...r, have: 0, short: true }))],
            coins: { need: 10, have: 3, short: true }
        };
        const { container } = render(React.createElement(CellTip, { cell: { ...cell, price } }));
        const kindOf = (sel) => container.querySelector(sel).getAttribute('data-world-tip-outline');
        expect(kindOf(`[data-world-tip-price] [data-world-tip-sprite="${item.itemId}"]`)).toBe('work');
        expect(kindOf(`[data-world-tip-price] [data-world-tip-sprite="${COIN_ITEM_ID}"]`)).toBe('alert');
        for (const r of restItems) expect(kindOf(`[data-world-tip-price] [data-world-tip-sprite="${r.itemId}"]`)).toBe('alert');
        const yields = [...container.querySelectorAll('[data-world-tip-yields] [data-world-tip-sprite]')];
        expect(yields.length).toBeGreaterThan(0);
        for (const el of yields) expect(el.getAttribute('data-world-tip-outline')).toBe('hover');
    });

    it('nothing in it has a hover of its own, and no item is named', () => {
        const cell = frontier();
        const { container } = render(React.createElement(CellTip, { cell }));
        const tip = container.querySelector('[data-world-tip]');
        expect(tip.querySelector('[data-tip]:not([data-tip=""]), [data-item-tip], [title]')).toBeNull();
        for (const r of cell.price.items) expect(tip.textContent).not.toContain(getItem(r.itemId).name);
        for (const id of cell.outputs) expect(tip.textContent).not.toContain(getItem(id)?.name || id);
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
