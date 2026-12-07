import { describe, it, expect } from 'vitest';
import { statusStrips, stripOf, STRIP_STATE } from '../ui/components/board/statusStrip.js';
import { TIMER_KIND, HELD_TONE } from '../ui/components/board/tokenTimers.js';
import { cardLifecycle, FAMILY_LINE } from '../ui/components/board/tokenCard.js';

/**
 * The Token card's status strips: every wait, running or held, as a draining bar with the time
 * left on it (compact), or a held one's words for why, in its tone; nothing for a node that is
 * simply ready. Every engine read is a stub here.
 */

const TYPES = {
    forest: { name: 'Oak Forest', spawner: { spawns: [{ typeId: 'tree', weight: 1 }], allowance: 3, intervalMs: 20000 } },
    tree: { name: 'Oak Tree', respawn: { mode: 'regrow', into: 'stump' } },
    stump: { name: 'Oak Stump', grows: { into: 'tree', afterMs: 60000 } },
    vein: { name: 'Copper Vein', respawn: { mode: 'refill', afterMs: 60000 } },
    spot: { name: 'Fishing Spot' },
    field: { name: 'Wheat Field' },
    hall: { name: 'Guild Hall' },
    shrine: { name: 'Shrine' }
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


const CLOCK = /\d:\d\d/;

describe('every running wait is a draining bar with its time on it', () => {
    it('a regrowing Stump: "Regrowing into an Oak Tree", 40s, two thirds left', () => {
        const stump = { id: 's', typeId: 'stump' };
        const strips = statusStrips(stump, src({
            nextGrowth: () => ({ inMs: 40000, totalMs: 60000, into: 'tree', paused: false, stopped: false, owners: ['forest'], cost: [] })
        }));
        expect(strips).toHaveLength(1);
        expect(strips[0]).toMatchObject({
            kind: TIMER_KIND.REGROW, icon: 'regrow', line: 'Regrowing into an Oak Tree', time: '40s',
            state: STRIP_STATE.RUNNING, held: false, progress: { inMs: 40000, totalMs: 60000 }
        });
        expect(strips[0].fill).toBeCloseTo(2 / 3, 5);
    });

    it('a spawner with a next spawn: a bar for the next one, and the Events keep "Spawns Oak Tree: 2/3"', () => {
        const forest = { id: 'f', typeId: 'forest' };
        const s = src({ spawnerStatus: () => ({ state: 'spawning', count: 2, cap: 3, nextInMs: 5000, intervalMs: 20000 }) });
        expect(statusStrips(forest, s)).toEqual([expect.objectContaining({
            kind: TIMER_KIND.SPAWN, icon: 'spawn', line: 'Spawning an Oak Tree', time: '5s', fill: 0.25
        })]);
        const [line] = cardLifecycle(forest, TYPES.forest, s);
        expect(line).toMatchObject({ kind: FAMILY_LINE, label: 'Spawns Oak Tree', text: '2/3' });
    });

    it('a depleted vein: "Recharging", 15s of its minute left', () => {
        const strips = statusStrips({ id: 'v', typeId: 'vein' }, src({ respawn: () => ({ mode: 'refill', resting: true, inMs: 15000, totalMs: 60000, afterMs: 60000 }) }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.REFRESH, line: 'Recharging', time: '15s', fill: 0.25 });
    });

    it('a leaving spot: "Leaves the mat", full at its start, an hour and more in hours', () => {
        const strips = statusStrips({ id: 'p', typeId: 'spot' }, src({ eventLeave: () => ({ inMs: 3600000, totalMs: 3600000, buff: false }) }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.LEAVE, line: 'Leaves the mat', time: '1h 0m', fill: 1 });
    });

    it('the Guild Hall\'s next loot is a bar too, and leaves the Events', () => {
        const passive = () => ({ lines: [{ itemId: 'item_coal', quantity: 2 }], nextInMs: 5000, lapMs: 20000 });
        const hall = { id: 'h', typeId: 'hall' };
        expect(statusStrips(hall, src({ passive }))).toEqual([expect.objectContaining({ kind: TIMER_KIND.PRODUCE, line: 'Next loot', time: '5s', fill: 0.25 })]);
    });

    it('a shrine\'s lit time is a bar, draining as it burns', () => {
        const strips = statusStrips({ id: 'x', typeId: 'shrine' }, src({ shrine: () => ({ lit: true, litMs: 30000, maxLitMs: 60000, full: false }) }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.LIT, line: 'Lit', time: '30s', fill: 0.5, held: false });
    });

    it('a growing crop: "Growing Wheat" with its ripening; a ripe one has nothing', () => {
        const strips = statusStrips({ id: 'w', typeId: 'field' }, src({
            field: () => ({ stage: 'growing', cropId: 'crop_wheat', pickId: 'crop_wheat', inMs: 20000, totalMs: 80000 })
        }));
        expect(strips[0]).toMatchObject({ kind: TIMER_KIND.RIPEN, line: 'Growing Wheat', time: '20s', fill: 0.25 });
        expect(statusStrips({ id: 'w', typeId: 'field' }, src({ field: () => ({ stage: 'ripe', cropId: 'crop_wheat', left: 3, harvests: 5 }) }))).toEqual([]);
    });

    it('under ten seconds and over an hour, compact', () => {
        const at = (inMs) => statusStrips({ id: 'v', typeId: 'vein' }, src({ respawn: () => ({ mode: 'refill', resting: true, inMs, totalMs: 4 * 3600000 }) }))[0].time;
        expect(at(8200)).toBe('9s');
        expect(at(500)).toBe('1s');
        expect(at(3 * 3600000 + 5 * 60000)).toBe('3h 5m');
    });

    it('a ready node: nothing', () => {
        expect(statusStrips({ id: 't', typeId: 'tree' }, src({ respawn: () => ({ mode: 'regrow', into: 'stump', resting: false }) }))).toEqual([]);
        expect(statusStrips({ id: 'v', typeId: 'vein' }, src({ respawn: () => ({ mode: 'refill', resting: false, afterMs: 60000 }) }))).toEqual([]);
        expect(statusStrips(null, src())).toEqual([]);
    });
});

describe('every held wait is a bar too, saying why in its tone, never paused or stopped', () => {
    const NEVER = /paused|stopped/i;

    it('its Forest gone: the bar stands where it was, and says what it needs, in red', () => {
        const [strip] = statusStrips({ id: 's', typeId: 'stump' }, src({
            nextGrowth: () => ({ inMs: 30000, totalMs: 60000, into: 'tree', paused: true, stopped: false, owners: ['forest'], cost: [] })
        }));
        expect(strip).toMatchObject({ held: true, time: 'Needs Oak Forest', tone: HELD_TONE.CANT, fill: 0.5 });
        expect(strip.time).not.toMatch(NEVER);
    });

    it('a full spawner: a bar saying its family is full, in gold; its line still reads "Spawns Oak Tree: 3/3"', () => {
        const forest = { id: 'f', typeId: 'forest' };
        const s = src({ spawnerStatus: () => ({ state: 'at_cap', count: 3, cap: 3, intervalMs: 20000 }) });
        expect(statusStrips(forest, s)).toEqual([expect.objectContaining({ kind: TIMER_KIND.SPAWN, held: true, time: 'Family full', tone: HELD_TONE.WAITING, fill: 0 })]);
        expect(cardLifecycle(forest, TYPES.forest, s)[0]).toMatchObject({ label: 'Spawns Oak Tree', text: '3/3' });
    });

    it('a spawner with no room says so in red; one short of items names them in gold', () => {
        const forest = { id: 'f', typeId: 'forest' };
        const room = statusStrips(forest, src({ spawnerStatus: () => ({ state: 'no_room', count: 1, cap: 3 }) }))[0];
        expect(room).toMatchObject({ time: 'No room', tone: HELD_TONE.CANT });
        const items = statusStrips(forest, src({ spawnerStatus: () => ({ state: 'needs_item', count: 1, cap: 3, needs: ['item_seed'] }) }))[0];
        expect(items).toMatchObject({ time: 'Needs item_seed', tone: HELD_TONE.WAITING });
    });

    it('a Field waiting to sow: a bar saying the seed it needs, in gold', () => {
        const [strip] = statusStrips({ id: 'w', typeId: 'field' }, src({
            field: () => ({ stage: 'empty', pickId: 'crop_wheat', stopped: true, short: ['item_seed'] })
        }));
        expect(strip).toMatchObject({ kind: TIMER_KIND.FIELD, line: 'Waiting to sow Wheat', held: true, time: 'Needs item_seed', tone: HELD_TONE.WAITING });
    });

    it('demolition waiting for a hero is a bar in gold; once a hero is on it, it counts down', () => {
        const marked = { id: 'v', typeId: 'vein', demolish: true, cycleElapsedMs: 4000 };
        expect(statusStrips(marked, src())[0]).toMatchObject({ kind: TIMER_KIND.DEMOLITION, held: true, time: 'Waiting for a hero', tone: HELD_TONE.WAITING });
        expect(statusStrips(marked, src({ workerOf: () => 'h1' }))[0]).toMatchObject({ line: 'Demolishing', time: '6s', fill: 0.6, held: false });
    });

    it('a shrine gone out: a bar saying it needs an offering', () => {
        const [strip] = statusStrips({ id: 'x', typeId: 'shrine' }, src({ shrine: () => ({ lit: false, litMs: 0, maxLitMs: 60000 }) }));
        expect(strip).toMatchObject({ kind: TIMER_KIND.LIT, line: 'Out', held: true, time: 'Needs an offering', fill: 0 });
    });

    it('a line that carries its own state and progress is read as it is', () => {
        const line = { kind: 'regrow', icon: 'regrow', label: 'Regrowing into an Oak Tree', text: '40s', tip: 't', state: 'running', progress: { inMs: 10000, totalMs: 40000 } };
        expect(stripOf(line)).toMatchObject({ kind: 'regrow', time: '10s', fill: 0.25, state: STRIP_STATE.RUNNING });
        expect(stripOf({ ...line, state: 'paused', held: 'Needs Oak Forest', tone: 'danger' })).toMatchObject({ time: 'Needs Oak Forest', tone: 'danger', held: true, fill: 0.25 });
        expect(stripOf({ ...line, state: 'running', progress: null })).toMatchObject({ held: true, state: STRIP_STATE.WAITING });
        expect(stripOf(null)).toBeNull();
    });
});

describe('no clock is left on a card', () => {
    it('no strip ever reads m:ss or a state word', () => {
        const cases = [
            src({ respawn: () => ({ mode: 'refill', resting: true, inMs: 130000, totalMs: 600000 }) }),
            src({ eventLeave: () => ({ inMs: 3750000, totalMs: 7200000 }) }),
            src({ nextGrowth: () => ({ inMs: 30000, totalMs: 60000, into: 'tree', paused: true, owners: ['forest'], cost: [] }) }),
            src({ nextGrowth: () => ({ inMs: 30000, totalMs: 60000, into: 'tree', stopped: true, short: ['item_seed'], cost: [{ itemId: 'item_seed', quantity: 1 }] }) })
        ];
        for (const s of cases) {
            for (const strip of statusStrips({ id: 's', typeId: 'stump' }, s)) {
                expect(strip.time).not.toMatch(CLOCK);
                expect(strip.time).not.toMatch(/^(paused|stopped|waiting|running)$/);
            }
        }
    });
});