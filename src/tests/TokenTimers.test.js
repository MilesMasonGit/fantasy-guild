import { describe, it, expect } from 'vitest';
import {
    timerLines, spawnLine, growthLine, respawnLine, leaveLine, demolitionLine,
    produceLine, fieldTimerLine, litLine, leftByRegrow, TIMER_KIND, LINE_STATE
} from '../ui/components/board/tokenTimers.js';
import { cardLifecycle } from '../ui/components/board/tokenCard.js';

/**
 * One writer for a Token's timer sentences, for the card's status strips and Events lines; the mat
 * shows no timers. Every engine read is a stub here.
 */

const NB = ' ';

const TYPES = {
    forest: { name: 'Oak Forest', spawner: { spawns: [{ typeId: 'sapling', weight: 1 }], allowance: 5, intervalMs: 20000 } },
    sapling: { name: 'Oak Sapling', grows: { into: 'tree', afterMs: 30000 } },
    tree: { name: 'Oak Tree', respawn: { mode: 'regrow', into: 'stump' } },
    stump: { name: 'Oak Stump', grows: { into: 'sapling', afterMs: 150000 } },
    vein: { name: 'Copper Vein', respawn: { mode: 'refill', afterMs: 60000 } },
    orchard: { name: 'Apple Orchard' },
    hall: { name: 'Guild Hall' },
    rock: { name: 'Rock' }
};
const ITEMS = { item_seedling: 'Oak Seedling', item_coal: 'Coal', item_seed: 'Oak Seed', item_water: 'Water' };

const hallPassive = (well = 0) => (i) => (i.typeId !== 'hall' ? { lines: [], nextInMs: 300000, lapMs: 300000 } : {
    lines: [
        { itemId: 'item_seed', quantity: 2, source: 'token' },
        ...(well ? [{ itemId: 'item_water', quantity: 10 * well, source: 'hall_star' }] : [])
    ],
    nextInMs: 300000 - (i.clocks?.passiveMs || 0),
    lapMs: 300000
});

function src(overrides = {}) {
    return {
        typeOf: (id) => TYPES[id] || null,
        allTypes: () => TYPES,
        tokenName: (id) => TYPES[id]?.name || id,
        itemName: (id) => ITEMS[id] || id,
        recipeName: (id) => id,
        workerOf: () => null,
        demolishMs: 10000,
        eventLeave: () => null,
        nextTurn: () => null,
        spawnerStatus: () => null,
        nextGrowth: () => null,
        field: () => null,
        respawn: () => null,
        passive: hallPassive(),
        ...overrides
    };
}

describe('the words', () => {
    it('a depleted Token: Recharging, and when; its own Orchard gone, it never recharges and says so', () => {
        const at = { id: 'v', typeId: 'vein' };
        expect(respawnLine(at, { mode: 'refill', resting: true, inMs: 240000 }, src()))
            .toMatchObject({ label: 'Recharging', text: '4m 0s', tip: `Depleted · recharges in 4${NB}min` });
        expect(respawnLine(at, { mode: 'refill', resting: true, paused: true, owners: ['orchard'] }, src()))
            .toMatchObject({ label: 'Won’t recharge: no Apple Orchard', text: '–', tip: 'Depleted · recharges only while its own Apple Orchard stands', held: 'Needs Apple Orchard', tone: 'danger', alert: true });
    });

    it('before it runs out, how it comes back: a refill after its rest, a regrow as what it leaves', () => {
        expect(respawnLine({ id: 'v', typeId: 'vein' }, { mode: 'refill', resting: false, afterMs: 60000 }, src()))
            .toMatchObject({ label: 'Recharges after', text: '1m', tip: `Recharges 1${NB}min after it depletes`, live: false });
        expect(respawnLine({ id: 't', typeId: 'tree' }, { mode: 'regrow', into: 'stump', resting: false }, src()))
            .toMatchObject({ label: 'Leaves behind', text: 'Oak Stump', tip: 'Leaves an Oak Stump when it depletes, which regrows', live: false });
    });

    it('what a used-up Token leaves regrows into the next stage; a plain growth grows; each line names what it becomes', () => {
        expect(leftByRegrow('stump', TYPES)).toBe(true);
        expect(leftByRegrow('sapling', TYPES)).toBe(false);
        const growth = { inMs: 150000, into: 'sapling', cost: [], owners: [] };
        expect(growthLine({ id: 's', typeId: 'stump' }, growth, src()))
            .toMatchObject({ kind: TIMER_KIND.REGROW, icon: 'regrow', label: 'Regrowing into an Oak Sapling', text: '2m 30s', tip: `Regrows into Oak Sapling in 2${NB}min${NB}30${NB}s` });
        const plain = growthLine({ id: 'p', typeId: 'sapling' }, { inMs: 30000, into: 'tree', cost: [], owners: [] }, src());
        expect(plain).toMatchObject({ kind: TIMER_KIND.GROW, icon: 'grow', label: 'Growing into an Oak Tree', text: '30s', tip: `Grows into Oak Tree in 30${NB}s` });
    });

    it('a growth waiting says why, with no time, and leaves the hover to its problem mark', () => {
        const at = { id: 's', typeId: 'stump' };
        expect(growthLine(at, { inMs: 0, into: 'sapling', paused: true, owners: ['forest'], cost: [] }, src()))
            .toMatchObject({ label: 'Won’t regrow: no Oak Forest', text: '–', tip: 'Regrows into Oak Sapling only while its own Oak Forest stands', held: 'Needs Oak Forest', tone: 'danger', alert: true, state: 'paused' });
        // A Stump whose tree no Forest plants never comes back.
        expect(growthLine(at, { inMs: 0, into: 'sapling', paused: true, owners: [], cost: [] }, src()))
            .toMatchObject({ label: 'Won’t regrow: no Forest or Orchard', text: '–', tip: 'Won’t regrow: no Forest or Orchard plants an Oak Sapling', alert: true });
        const cost = [{ itemId: 'item_seedling', quantity: 1 }];
        expect(growthLine(at, { inMs: 0, into: 'sapling', stopped: true, short: ['item_seedling'], cost, owners: [] }, src()))
            .toMatchObject({ text: '–', tip: 'Needs 1 Oak Seedling to regrow into Oak Sapling', held: 'Needs Oak Seedling', tone: 'warning', alert: true });
        expect(growthLine(at, { inMs: 1000, into: 'sapling', cost, owners: [] }, src()).tip)
            .toBe(`Regrows into Oak Sapling in 1${NB}s, for 1 Oak Seedling from the Bank`);
    });

    it('an event: it leaves the mat, worked or not for a node', () => {
        expect(leaveLine({ inMs: 297000, buff: true })).toMatchObject({ label: 'Leaves the mat', text: '4m 57s', tip: `Expires in 4${NB}min${NB}57${NB}s` });
        expect(leaveLine({ inMs: 3600000, buff: false }).tip).toBe(`Expires in 1${NB}h, worked or not`);
    });

    it('a spawner, every state: the figure, and the sentence without the family count', () => {
        const def = TYPES.forest;
        const s = (state, extra = {}) => spawnLine(def, { state, count: 3, cap: 5, ...extra }, src());
        expect(s('spawning', { nextInMs: 4000 })).toMatchObject({ label: 'Spawning an Oak Sapling', text: '4s', tip: `Spawns Oak Sapling. Next in 4${NB}s.` });
        expect(s('at_cap')).toMatchObject({ text: 'full', held: 'Family full', tone: 'warning', tip: 'Spawns Oak Sapling. Its family is full: it waits for room.' });
        expect(s('needs_item', { needs: ['item_coal'] })).toMatchObject({ text: 'needs items', held: 'Needs Coal', tone: 'warning', tip: 'Spawns Oak Sapling. Waiting for Coal.', alert: true });
        expect(s('no_room', { nextInMs: 1 })).toMatchObject({ text: 'no room', held: 'No room', tone: 'danger', alert: true });
        expect(s('mat_full')).toMatchObject({ text: 'mat full', held: 'Mat full', tone: 'warning', tip: 'Spawns Oak Sapling. The mat is full.', alert: true });
        for (const state of ['spawning', 'at_cap', 'needs_item', 'no_room', 'mat_full']) {
            expect(s(state, { nextInMs: 1, needs: [] }).tip).not.toMatch(/3/);
        }
    });

    it('demolition: waiting for a hero, then its countdown', () => {
        const at = { id: 'r', typeId: 'rock', demolish: true, cycleElapsedMs: 4000 };
        expect(demolitionLine(at, src())).toMatchObject({ label: 'Marked for demolition', text: '–', tip: 'Marked for demolition: waiting for a hero with Construction', held: 'Waiting for a hero', tone: 'warning' });
        expect(demolitionLine(at, src({ workerOf: () => 'h1' }))).toMatchObject({ label: 'Demolishing', text: '6s', tip: `Marked for demolition: gone in 6${NB}s` });
    });

    it('Passive Production: its next loot', () => {
        expect(produceLine(hallPassive()({ typeId: 'hall', clocks: { passiveMs: 100000 } }), src()))
            .toMatchObject({ kind: TIMER_KIND.PRODUCE, label: 'Next loot', text: '3m 20s', tip: `Passive loot, once a cycle: 2 Oak Seed, next in 3${NB}min${NB}20${NB}s` });
        expect(produceLine({ lines: [] }, src())).toBeNull();
    });
});

describe('timerLines', () => {
    it('a marked Token is demolition and nothing else', () => {
        const at = { id: 'v', typeId: 'vein', demolish: true };
        const lines = timerLines(at, src({ respawn: () => ({ mode: 'refill', resting: true, inMs: 1000 }) }));
        expect(lines.map(l => l.kind)).toEqual([TIMER_KIND.DEMOLITION]);
    });

    it('a description is not a running timer; a resting Token\'s refill is, in the card\'s words', () => {
        const at = { id: 'v', typeId: 'vein' };
        expect(timerLines(at, src({ respawn: () => ({ mode: 'refill', resting: false, afterMs: 60000 }) }))).toEqual([]);
        const resting = src({ respawn: () => ({ mode: 'refill', resting: true, inMs: 5000 }) });
        const [card] = cardLifecycle(at, TYPES.vein, resting);
        const [line] = timerLines(at, resting);
        expect(line.tip).toBe(card.tip);
        expect(line.text).toBe('5s');
    });

    it('a spawner: the card names what it spawns and its family\'s count, and what it waits on', () => {
        const at = { id: 'f', typeId: 'forest' };
        const with_ = (state, count = 5) => src({ spawnerStatus: () => ({ state, count, cap: 5, nextInMs: 2000, needs: ['item_coal'] }) });
        expect(cardLifecycle(at, TYPES.forest, with_('spawning', 3))[0]).toMatchObject({ label: 'Spawns Oak Sapling', text: '3/5' });
        expect(cardLifecycle(at, TYPES.forest, with_('at_cap'))[0]).toMatchObject({ label: 'Spawns Oak Sapling', text: '5/5' });
        expect(cardLifecycle(at, TYPES.forest, with_('needs_item', 2))[0]).toMatchObject({ text: '2/5 · needs items', alert: true });
    });

    it('Passive Production is on the card', () => {
        const at = { id: 'h', typeId: 'hall' };
        expect(timerLines(at, src()).map(l => l.kind)).toEqual([TIMER_KIND.PRODUCE]);
        expect(cardLifecycle(at, TYPES.hall, src()).map(l => l.label)).toEqual(['Next loot']);
    });

    it('an event, a growth and a refill together, in the card\'s order', () => {
        const at = { id: 's', typeId: 'stump' };
        const lines = timerLines(at, src({
            eventLeave: () => ({ inMs: 60000, buff: false }),
            nextGrowth: () => ({ inMs: 3000, into: 'sapling', cost: [], owners: [] }),
            respawn: () => ({ mode: 'refill', resting: true, inMs: 2000 })
        }));
        expect(lines.map(l => l.kind)).toEqual([TIMER_KIND.LEAVE, TIMER_KIND.REGROW, TIMER_KIND.REFRESH]);
    });
});

describe('⭐ every line carries its state and progress (the status strip reads them as they are)', () => {
    const running = (inMs, totalMs) => ({ state: LINE_STATE.RUNNING, progress: { inMs, totalMs } });

    it('a spawner: running toward its next spawn over its whole interval; waiting or stopped, no clock', () => {
        const s = (state, extra = {}) => spawnLine(TYPES.forest, { state, count: 3, cap: 5, intervalMs: 20000, ...extra }, src());
        expect(s('spawning', { nextInMs: 4000 })).toMatchObject({ ...running(4000, 20000), spawner: 'spawning' });
        expect(s('at_cap')).toMatchObject({ state: LINE_STATE.WAITING, progress: null, spawner: 'at_cap' });
        expect(s('needs_item', { needs: ['item_coal'] })).toMatchObject({ state: LINE_STATE.STOPPED, progress: null });
        expect(s('no_room', { nextInMs: 1 })).toMatchObject({ state: LINE_STATE.WAITING, progress: null });
        expect(s('mat_full')).toMatchObject({ state: LINE_STATE.WAITING, progress: null });
    });

    it('a growth: running, paused (its owner gone) or stopped (short of its cost), its clock as it stands', () => {
        const at = { id: 's', typeId: 'stump' };
        const g = (extra) => growthLine(at, { inMs: 20000, totalMs: 60000, into: 'tree', cost: [], owners: ['forest'], ...extra }, src());
        expect(g({})).toMatchObject(running(20000, 60000));
        expect(g({ paused: true })).toMatchObject({ state: LINE_STATE.PAUSED, progress: { inMs: 20000, totalMs: 60000 } });
        expect(g({ stopped: true, inMs: 0, short: [] })).toMatchObject({ state: LINE_STATE.STOPPED, progress: { inMs: 0, totalMs: 60000 } });
    });

    it('a refill: running or paused over its whole rest; a description has no clock', () => {
        const at = { id: 'v', typeId: 'vein' };
        expect(respawnLine(at, { mode: 'refill', resting: true, inMs: 15000, totalMs: 60000 }, src())).toMatchObject(running(15000, 60000));
        expect(respawnLine(at, { mode: 'refill', resting: true, paused: true, inMs: 15000, totalMs: 60000, owners: ['orchard'] }, src()))
            .toMatchObject({ state: LINE_STATE.PAUSED, progress: { inMs: 15000, totalMs: 60000 } });
        expect(respawnLine(at, { mode: 'refill', resting: false, afterMs: 60000 }, src())).toMatchObject({ progress: null, live: false });
    });

    it('leaving the mat, demolishing, the next loot, a crop growing and a shrine lit run their clocks; a stopped Field and a shrine out have none', () => {
        expect(leaveLine({ inMs: 30000, totalMs: 120000, buff: false })).toMatchObject(running(30000, 120000));
        const marked = { id: 'r', typeId: 'rock', demolish: true, cycleElapsedMs: 4000 };
        expect(demolitionLine(marked, src({ workerOf: () => 'h1' }))).toMatchObject(running(6000, 10000));
        expect(demolitionLine(marked, src())).toMatchObject({ state: LINE_STATE.WAITING, progress: null });
        expect(produceLine(hallPassive()({ typeId: 'hall', clocks: { passiveMs: 100000 } }), src())).toMatchObject(running(200000, 300000));
        expect(fieldTimerLine({ stage: 'growing', cropId: 'crop_wheat', inMs: 20000, totalMs: 80000 }, src())).toMatchObject(running(20000, 80000));
        expect(fieldTimerLine({ stage: 'empty', stopped: true, pickId: 'crop_wheat', short: ['item_seed'] }, src())).toMatchObject({ state: LINE_STATE.STOPPED, progress: null });
        expect(litLine({ lit: true, litMs: 30000, maxLitMs: 60000 })).toMatchObject(running(30000, 60000));
        expect(litLine({ lit: false, litMs: 0, maxLitMs: 60000 })).toMatchObject({ state: LINE_STATE.WAITING, progress: null, held: 'Needs an offering' });
    });

    it('every line timerLines gives carries both', () => {
        const at = { id: 's', typeId: 'stump' };
        const lines = timerLines(at, src({
            eventLeave: () => ({ inMs: 60000, totalMs: 120000, buff: false }),
            nextGrowth: () => ({ inMs: 3000, totalMs: 60000, into: 'sapling', cost: [], owners: ['forest'] }),
            respawn: () => ({ mode: 'refill', resting: true, inMs: 2000, totalMs: 60000 })
        }));
        for (const line of lines) {
            expect(Object.values(LINE_STATE)).toContain(line.state);
            expect(line).toHaveProperty('progress');
        }
    });
});

