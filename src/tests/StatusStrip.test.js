import { describe, it, expect } from 'vitest';
import { statusStrips, stripOf, clockText, STRIP_STATE } from '../ui/components/board/statusStrip.js';
import { TIMER_KIND } from '../ui/components/board/tokenTimers.js';
import { cardLifecycle, FAMILY_LINE } from '../ui/components/board/tokenCard.js';

/**
 * The Token card's status strips: one per thing under way, its words, the time left as a clock and
 * how far along it is; nothing for a node that is simply ready. Every engine read is a stub here.
 */

const TYPES = {
    forest: { name: 'Oak Forest', spawner: { spawns: [{ typeId: 'tree', weight: 1 }], allowance: 3, intervalMs: 20000 } },
    tree: { name: 'Oak Tree', respawn: { mode: 'regrow', into: 'stump' } },
    stump: { name: 'Oak Stump', grows: { into: 'tree', afterMs: 60000 } },
    vein: { name: 'Copper Vein', respawn: { mode: 'refill', afterMs: 60000 } },
    spot: { name: 'Fishing Spot' },
    field: { name: 'Wheat Field' }
};

function src(overrides = {}) {
    return {
        typeOf: (id) => TYPES[id] || null,
        allTypes: () => TYPES,
        tokenName: (id) => TYPES[id]?.name || id,
        itemName: (id) => id,
        recipeName: (id) => ({ crop_wheat: 'Wheat' })[id] || id,
        workerOf: () => null,
        demolishMs: 10000,
        eventLeave: () => null,
        spawnerStatus: () => null,
        nextGrowth: () => null,
        field: () => null,
        respawn: () => null,
        passive: () => null,
        ...overrides
    };
}

describe('what shows', () => {
    it('a regrowing Stump: one strip, "Regrowing into an Oak Tree · 0:40", a third filled', () => {
        const stump = { id: 's', typeId: 'stump' };
        const strips = statusStrips(stump, src({
            nextGrowth: () => ({ inMs: 40000, totalMs: 60000, into: 'tree', paused: false, stopped: false, owners: ['forest'], cost: [] })
        }));
        expect(strips).toHaveLength(1);
        expect(strips[0]).toMatchObject({
            kind: TIMER_KIND.REGROW, icon: 'regrow', line: 'Regrowing into an Oak Tree', time: '0:40',
            state: STRIP_STATE.RUNNING, progress: { inMs: 40000, totalMs: 60000 }
        });
        expect(strips[0].fill).toBeCloseTo(1 / 3, 5);
    });

    it('its Forest gone: the bar stands where it was, and says paused', () => {
        const strips = statusStrips({ id: 's', typeId: 'stump' }, src({
            nextGrowth: () => ({ inMs: 30000, totalMs: 60000, into: 'tree', paused: true, stopped: false, owners: ['forest'], cost: [] })
        }));
        expect(strips[0]).toMatchObject({ state: STRIP_STATE.PAUSED, time: 'paused', tone: 'warning', fill: 0.5 });
    });

    it('a spawner with a next spawn: a strip for the next one, and the Events keep "Spawns Oak Tree: 2/3"', () => {
        const forest = { id: 'f', typeId: 'forest' };
        const s = src({ spawnerStatus: () => ({ state: 'spawning', count: 2, cap: 3, nextInMs: 5000, intervalMs: 20000 }) });
        expect(statusStrips(forest, s)).toEqual([expect.objectContaining({
            kind: TIMER_KIND.SPAWN, icon: 'spawn', line: 'Spawning an Oak Tree', time: '0:05', fill: 0.75
        })]);
        const [line] = cardLifecycle(forest, TYPES.forest, s);
        expect(line).toMatchObject({ kind: FAMILY_LINE, label: 'Spawns Oak Tree', text: '2/3' });
    });

    it('a full spawner: no strip; its line reads "Spawns Oak Tree: 3/3"', () => {
        const forest = { id: 'f', typeId: 'forest' };
        const s = src({ spawnerStatus: () => ({ state: 'at_cap', count: 3, cap: 3, intervalMs: 20000 }) });
        expect(statusStrips(forest, s)).toEqual([]);
        expect(cardLifecycle(forest, TYPES.forest, s)[0]).toMatchObject({ label: 'Spawns Oak Tree', text: '3/3' });
    });

    it('a ready node: nothing', () => {
        expect(statusStrips({ id: 't', typeId: 'tree' }, src({ respawn: () => ({ mode: 'regrow', into: 'stump', resting: false }) }))).toEqual([]);
        expect(statusStrips({ id: 'v', typeId: 'vein' }, src({ respawn: () => ({ mode: 'refill', resting: false, afterMs: 60000 }) }))).toEqual([]);
        expect(statusStrips(null, src())).toEqual([]);
    });

    it('a depleted vein: "Recharging" with its rest', () => {
        const strips = statusStrips({ id: 'v', typeId: 'vein' }, src({ respawn: () => ({ mode: 'refill', resting: true, inMs: 15000, totalMs: 60000, afterMs: 60000 }) }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.REFRESH, line: 'Recharging', time: '0:15', fill: 0.75 });
    });

    it('a leaving spot: "Leaves the mat" with its stay', () => {
        const strips = statusStrips({ id: 'p', typeId: 'spot' }, src({ eventLeave: () => ({ inMs: 3600000, totalMs: 3600000, buff: false }) }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.LEAVE, line: 'Leaves the mat', time: '1:00:00', fill: 0 });
    });

    it('Passive Production gets no strip: its Next loot line stays in the Events block', () => {
        const passive = () => ({ lines: [{ itemId: 'item_coal', quantity: 2 }], nextInMs: 5000, lapMs: 20000 });
        expect(statusStrips({ id: 'h', typeId: 'hall' }, src({ passive }))).toEqual([]);
    });

    it('a growing crop: "Growing Wheat" with its ripening', () => {
        const strips = statusStrips({ id: 'w', typeId: 'field' }, src({
            field: () => ({ stage: 'growing', cropId: 'crop_wheat', pickId: 'crop_wheat', inMs: 20000, totalMs: 80000 })
        }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.RIPEN, line: 'Growing Wheat', time: '0:20', fill: 0.75 });
        // A ripe one has nothing under way.
        expect(statusStrips({ id: 'w', typeId: 'field' }, src({ field: () => ({ stage: 'ripe', cropId: 'crop_wheat', left: 3, harvests: 5 }) }))).toEqual([]);
    });

    it('demolition counts down once a hero is on it; waiting for one, no strip', () => {
        const marked = { id: 'v', typeId: 'vein', demolish: true, cycleElapsedMs: 4000 };
        expect(statusStrips(marked, src())).toEqual([]);
        expect(statusStrips(marked, src({ workerOf: () => 'h1' }))[0]).toMatchObject({ line: 'Demolishing', time: '0:06', fill: 0.4 });
    });
});

describe('the lifecycle build\'s lines drop in', () => {
    it('a line that carries its own state and progress is read as it is', () => {
        const line = { kind: 'regrow', icon: 'regrow', label: 'Regrowing into an Oak Tree', text: '40s', tip: 't', state: 'running', progress: { inMs: 10000, totalMs: 40000 } };
        expect(stripOf(line, { id: 's' }, src())).toMatchObject({ kind: 'regrow', time: '0:10', fill: 0.75, state: STRIP_STATE.RUNNING });
        expect(stripOf({ ...line, kind: 'refresh', state: 'paused' }, { id: 's' }, src())).toMatchObject({ time: 'paused', tone: 'warning' });
        // Nothing counts down: no strip.
        expect(stripOf({ ...line, state: 'waiting', progress: null }, { id: 's' }, src())).toBeNull();
    });

    it('a shrine\'s lit time is not a strip', () => {
        expect(stripOf({ kind: TIMER_KIND.LIT, progress: { inMs: 1, totalMs: 2 } }, { id: 'x' }, src())).toBeNull();
    });
});

describe('the clock', () => {
    it('minutes and seconds, hours when it runs that long, rounded up', () => {
        expect(clockText(40000)).toBe('0:40');
        expect(clockText(39001)).toBe('0:40');
        expect(clockText(725000)).toBe('12:05');
        expect(clockText(3750000)).toBe('1:02:30');
        expect(clockText(-5)).toBe('0:00');
    });
});
