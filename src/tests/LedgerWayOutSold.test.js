import { describe, it, expect } from 'vitest';

import { buildLedger } from '../systems/progression/ledger/engine.js';
import { buildPace, PROFILE, WAY_OUT_FLOOR } from '../../cms/src/engine/ledger/pace.js';
import { settingsOf, DEFAULT_LEDGER_SETTINGS } from '../../cms/src/engine/ledger/settings.js';
import { placeGoodsSweep, wedgeRingOf, GOODS_SEEDS } from '../../cms/src/engine/ledger/placeGoods.js';
import { ledgerReadout, readoutText, SHARES_SHOWN } from '../../cms/src/engine/ledgerReadout.js';
import { workspaceReport } from '../../cms/src/engine/ledgerReport.js';
import { normaliseWorldTables, grownPrice } from '../config/worldTablesShape.js';
import { WORLD_FIXTURE_RAW, worldWorkspace, contentOf } from './fixtures/ledgerWorldMap.js';

/**
 * ⭐ A way out's coins are timed with the share sold, and its goods are counted (BALANCE_RULES section
 * 8, the baseline is a possible player): a hero sells a share of what the climb to the place's level
 * gathers (a Ledger setting, a third), those coins count first along the direct route and only the
 * shortfall adds time; the goods a place asks are the world seed's, timed at the average over a sweep
 * of seeds, taken first from what the climb made and did not sell, the easiest and hardest world
 * beside it. The read-out shows the way out at a quarter, a third and a half sold.
 */

const TYP = PROFILE.TYPICAL;

/** The world fixture, its Copper Ore, Coal and Oak Wood selling for a coin each, ring 1 asking level 3 and `ring1`. */
function goodsWorld(ring1 = {}, { prices = null } = {}) {
    const ws = worldWorkspace();
    ws.items.item_copper_ore.value = 1;
    ws.items.item_coal.value = 1;
    ws.items.item_oak_wood.value = 1;
    const raw = structuredClone(WORLD_FIXTURE_RAW);
    raw.prices[1] = { ...raw.prices[1], skills: [{ skill: 'line', level: 3 }], ...ring1 };
    if (prices) Object.assign(raw.prices, prices);
    return { ws, raw, content: { ...contentOf(ws), worldTables: normaliseWorldTables(raw) } };
}
const paceOf = (content, settings = null) => buildPace(content, buildLedger(content), settings);
const worthOf = (pace, made) => Object.entries(made).reduce((n, [id, q]) => n + q * pace.coinWorthOf(id), 0);

describe('the share sold', () => {
    it('⭐ is a Ledger setting, a third by default, kept between nothing and everything', () => {
        expect(DEFAULT_LEDGER_SETTINGS.shareSold).toBeCloseTo(1 / 3, 12);
        expect(settingsOf(null).shareSold).toBeCloseTo(1 / 3, 12);
        expect(settingsOf({ shareSold: 0.5 }).shareSold).toBe(0.5);
        expect(settingsOf({ shareSold: 0 }).shareSold).toBe(0);
        expect(settingsOf({ shareSold: 3 }).shareSold).toBe(1);
        expect(settingsOf({ shareSold: -1 }).shareSold).toBe(0);
        expect(settingsOf({ shareSold: 'x' }).shareSold).toBeCloseTo(1 / 3, 12);
    });

    it('⭐ counts the coins of the share of what the climb gathers first: only the shortfall adds time', () => {
        const COINS = 400;
        const { content } = goodsWorld({ coins: COINS });
        const none = paceOf(content, { shareSold: 0 }).gateOf(0);
        const pace = paceOf(content);
        const g = pace.gateOf(0);
        expect(g.place).toBe(none.place);
        const [ask] = g.asks;
        // What the climb to the level asked made, at the stage's own work: a third of it sold.
        const made = pace.levelMadeTo(ask.skill, ask.level, TYP, 0);
        const climb = worthOf(pace, made) / 3;
        expect(climb).toBeGreaterThan(0);
        expect(climb).toBeLessThan(COINS);
        expect(g.sold).toMatchObject({ share: 1 / 3, carriedCoins: 0 });
        expect(g.sold.climbCoins).toBeCloseTo(climb, 6);
        expect(g.sold.creditCoins).toBeCloseTo(climb, 6);
        expect(g.sold.shortfallCoins).toBeCloseTo(COINS - climb, 6);
        expect(g.sold.leftCoins).toBeCloseTo(0, 9);
        // Nothing sold: the whole price earned after the level, as before.
        expect(none.sold).toMatchObject({ share: 0, climbCoins: 0, shortfallCoins: COINS });
        // The shortfall is earned from when the level is had, on the way to earn coins that has it soonest (ring 1's coins at the Starter Camp's).
        const earn = (coins) => Math.min(...pace.coinSourcesOf(TYP, 0).map(s => Math.max(0, s.readyHours - g.levelHours) + coins / s.perHour));
        expect(g.coinHours).toBeCloseTo(earn(COINS - climb), 9);
        expect(none.coinHours).toBeCloseTo(earn(COINS), 9);
        expect(g.coinHours).toBeLessThan(none.coinHours);
        expect(g.levelHours).toBeCloseTo(none.levelHours, 9);
        expect(g.pathHours).toBeCloseTo(g.levelHours + g.priceHours, 9);
        expect(g.priceHours).toBeCloseTo(Math.max(g.coinHours, g.goods.hours), 9);
    });

    it('⭐ a climb that sells past the price adds no coin time, and what it leaves is carried to the next way out', () => {
        const { content } = goodsWorld({ coins: 1 });
        const pace = paceOf(content);
        const g0 = pace.gateOf(0);
        expect(g0.sold.shortfallCoins).toBe(0);
        expect(g0.coinHours).toBe(0);
        expect(g0.sold.leftCoins).toBeCloseTo(g0.sold.climbCoins - 1, 6);
        const g1 = pace.gateOf(1);
        expect(g1.place).toEqual(expect.any(String));
        expect(g1.sold.carriedCoins).toBeCloseTo(g0.sold.leftCoins, 9);
        // The route's climbs count once: a skill the way out before climbed counts only the levels past it.
        for (const a of g1.asks.filter(x => x.hours !== null)) {
            const before = g0.asks.find(b => b.skill === a.skill);
            const from = before ? Math.max(1, before.level) : 1;
            const worth = (level) => (level > 1 ? worthOf(pace, pace.levelMadeTo(a.skill, level, TYP, 1)) : 0);
            expect(g1.sold.climbCoins).toBeCloseTo((worth(Math.max(from, a.level)) - worth(from)) / 3, 6);
        }
    });

    it('selling more never makes a way out later', () => {
        const { content } = goodsWorld({ coins: 400 });
        const hours = [0, 0.25, 1 / 3, 0.5, 1].map(shareSold => paceOf(content, { shareSold }).gateOf(0).hours);
        for (let i = 1; i < hours.length; i++) expect(hours[i]).toBeLessThanOrEqual(hours[i - 1] + 1e-9);
        expect(hours[4]).toBeLessThan(hours[0]);
    });
});

describe('the goods a place asks', () => {
    it('⭐ are read from a sweep of world seeds, each place as the cells of its wedge and ring', () => {
        const { content } = goodsWorld();
        const sweep = placeGoodsSweep(content, buildLedger(content), { seeds: [1, 2, 3] });
        expect(sweep.seeds).toBe(3);
        const ring1 = sweep.byPlace.get('ores|1');
        expect(ring1.map(s => s.seed)).toEqual([1, 2, 3]);
        // One ring-1 cell a wedge, asking ring 1's five items from the Starter Camp's.
        for (const s of ring1) {
            expect(s.cells).toHaveLength(1);
            expect(s.cells[0].items.reduce((n, i) => n + i.qty, 0)).toBe(5);
        }
        expect(sweep.byPlace.get('ores|2')[0].cells).toHaveLength(2);
        expect(wedgeRingOf('wedge:ores:1')).toEqual({ line: 'ores', ring: 1 });
        expect(wedgeRingOf('wedge:ores:1:2')).toEqual({ line: 'ores', ring: 1 });
        expect(wedgeRingOf('ring:2')).toBeNull();
        expect(GOODS_SEEDS).toBe(100);
    });

    it('⭐ are counted in the way out at the average over the seeds, the easiest and hardest beside it: no longer a floor', () => {
        const { content } = goodsWorld({ coins: 30 });
        const pace = paceOf(content, { shareSold: 1 });
        const g = pace.gateOf(0);
        expect(g.floor).not.toContain(WAY_OUT_FLOOR.GOODS);
        expect(g.goods).toMatchObject({ counted: true, seeds: GOODS_SEEDS });
        // Every seed asks five of one of the Starter Camp's goods; all sold, none in stock: each gathered at the stage's supply.
        const total = g.goods.items.reduce((n, i) => n + i.qty, 0);
        expect(total).toBeCloseTo(5, 9);
        expect(g.goods.items.reduce((n, i) => n + i.seeds, 0)).toBe(GOODS_SEEDS);
        expect(g.goods.hours).toBeGreaterThan(0);
        expect(g.goods.heroHours).toBeGreaterThan(0);
        expect(g.goods.easiest.hours).toBeLessThanOrEqual(g.hours + 1e-9);
        expect(g.goods.hardest.hours).toBeGreaterThanOrEqual(g.hours - 1e-9);
        expect(g.heroHours).toBeCloseTo(g.levelHeroHours + g.coinHeroHours + g.goods.heroHours, 9);
        // The Starter Camp's Trout needs a rod it does not have: the worlds asking it are never had by then,
        // left out of the average, and the hardest world says so.
        const trout = g.goods.items.find(i => i.id === 'item_trout');
        expect(trout.seeds).toBeGreaterThan(0);
        expect(g.goods.never).toBe(trout.seeds);
        expect(g.goods.hardest.hours).toBe(Infinity);
        expect(g.goods.wide).toBe(true);
        expect(g.hours).toBeLessThan(Infinity);
    });

    it('⭐ are a floor where no world is read for the place, and a sweep can be handed in', () => {
        const { content } = goodsWorld({ coins: 30 });
        const ledger = buildLedger(content);
        const pace = buildPace(content, ledger);
        expect(pace.goodsSweep().byPlace.get('ores|1')).toHaveLength(GOODS_SEEDS);
        // A sweep with no cell for the place: its goods are not counted, and the way out is a floor.
        const none = buildPace(content, ledger, null, { goods: { seeds: 0, byPlace: new Map() } }).gateOf(0);
        expect(none.goods).toBeNull();
        expect(none.floor).toEqual([WAY_OUT_FLOOR.GOODS]);
        expect(none.priceHours).toBeCloseTo(none.coinHours, 9);
        // The same sweep handed in is the one built: the same way out.
        const again = buildPace(content, ledger, null, { goods: pace.goodsSweep() }).gateOf(0);
        expect(again.hours).toBeCloseTo(pace.gateOf(0).hours, 12);
        expect(again.goods.hours).toBeCloseTo(pace.gateOf(0).goods.hours, 12);
    });

    it('⭐ are taken first from what the climb made and did not sell', () => {
        // Ring 1 asks only Coal: the climb to Mining 3 works the Coal Vein.
        const { content } = goodsWorld({ items: [{ qty: 5, item: 'item_coal' }], skills: [{ skill: 'mining', level: 3 }] });
        const kept = paceOf(content, { shareSold: 0 }).gateOf(0);
        const sold = paceOf(content, { shareSold: 1 }).gateOf(0);
        expect(kept.asks.map(a => a.skill)).toEqual(['mining']);
        expect(kept.goods.items).toEqual([expect.objectContaining({ id: 'item_coal', qty: 5, seeds: GOODS_SEEDS })]);
        expect(paceOf(content).levelMadeTo('mining', 3, TYP, 0).item_coal).toBeGreaterThan(5);
        // The climb mines far more than 5 coal: kept, the goods take nothing; all sold, they are gathered.
        expect(kept.goods.hours).toBe(0);
        expect(kept.goods.heroHours).toBe(0);
        expect(sold.goods.hours).toBeGreaterThan(0);
    });

    it('a place settled later in its ring asks its goods grown as its coins are', () => {
        // The trees line's ring 1 lists a Plane 2 origin too, and ring 2 asks level 40: Plane 1's way out is ring 1's 2nd place.
        const { content, raw } = goodsWorld({ coins: 30 }, { prices: { 2: { ...WORLD_FIXTURE_RAW.prices[2], skills: [{ skill: 'line', level: 40 }] } } });
        const trees = raw.lines.find(l => l.id === 'trees');
        trees.origins[1] = [...trees.origins[1], { id: 'token_trees_2', weight: 1 }];
        const tables = normaliseWorldTables(raw);
        const pace = paceOf({ ...content, worldTables: tables });
        const g1 = pace.gateOf(1);
        expect(g1).toMatchObject({ place: 'wedge:trees:1:2', ring: 1, order: 2 });
        const each = raw.prices[1].items[0].qty;
        expect(g1.goods.items.reduce((n, i) => n + i.qty, 0)).toBeCloseTo(grownPrice(each, tables, 1), 9);
        expect(g1.coins).toBe(grownPrice(30, tables, 1));
    });
});

describe('the read-out', () => {
    it('⭐ reports each way out at a quarter, a third and a half sold, with its coins and goods', () => {
        const { ws, raw } = goodsWorld({ coins: 30 });
        const state = { ...ws, world: raw };
        const report = workspaceReport(state);
        const out = ledgerReadout(state, { report, layouts: false });
        expect(SHARES_SHOWN).toEqual([0.25, 0.5]);
        const s = out.stages[0];
        expect(s.shares.map(x => x.share)).toEqual([0.25, Math.round(1e4 / 3) / 1e4, 0.5]);
        const at = (share) => report.pace.gateOf(0, TYP, share);
        expect(s.shares[0].minutes).toBeCloseTo(at(0.25).hours * 60, 2);
        expect(s.shares[2].minutes).toBeCloseTo(at(0.5).hours * 60, 2);
        expect(s.shares[1].minutes).toBeCloseTo(s.minutes, 6);
        expect(s.shares[0].minutes).toBeGreaterThanOrEqual(s.shares[1].minutes - 1e-6);
        expect(s.shares[1].minutes).toBeGreaterThanOrEqual(s.shares[2].minutes - 1e-6);
        expect(s.gate.sold).toMatchObject({ share: Math.round(1e4 / 3) / 1e4, coins: 30 });
        expect(s.gate.goods).toMatchObject({ counted: true, seeds: GOODS_SEEDS });
        expect(s.gate.goods.items.length).toBeGreaterThan(0);
        expect(s.gate.floor).toBe(false);
        expect(out.guild.shareSold).toBeCloseTo(1 / 3, 6);
        const text = readoutText(out).join('\n');
        expect(text).toMatch(/^Starter Camp \| .+ sold a quarter [\d.]+ (min|h), a third [\d.]+ (min|h), a half [\d.]+ (min|h)/m);
        expect(text).toMatch(/goods over 100 worlds/);
    });
});
