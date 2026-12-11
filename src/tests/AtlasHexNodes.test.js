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
    const [a, b, c, d] = ofType('resource');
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
            const want = mat.nodes.filter(n => getTokenType(n.typeId)?.tokenType === 'resource')
                .sort((x, y) => y.count - x.count).slice(0, 3).map(n => n.typeId);
            expect(nodes.get(cell.id), cell.id).toEqual(want);
            for (const id of nodes.get(cell.id)) expect(getTokenType(id).tokenType).toBe('resource');
            const counts = nodes.get(cell.id).map(id => mat.nodes.find(n => n.typeId === id).count);
            expect([...counts].sort((x, y) => y - x)).toEqual(counts);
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
            // Centred: the group's middle on the hex's middle.
            const lo = Math.min(...at.map(p => p.left));
            const hi = Math.max(...at.map(p => p.left + p.w));
            expect(lo + hi).toBe(0);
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
