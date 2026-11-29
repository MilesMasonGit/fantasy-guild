import { describe, it, expect } from 'vitest';
import { buildEncyclopedia, encyclopedia, countsTowardTotal } from '../ui/components/encyclopedia/encyclopediaModel.js';
import { waysIn, waysOut, wayInWord, wayInRequirement, wayOutWord } from '../ui/components/encyclopedia/encyclopediaChart.js';
import { buildLedger, HOW, itemKey, tokenKey } from '../systems/progression/ledger/engine.js';
import { collectedOf } from '../systems/progression/collectionLog.js';
import { HIDEOUT_KIND } from '../config/registries/crime.js';
import { COIN_ITEM_ID } from '../config/registries/coinCosts.js';
import { ledgerContent } from './fixtures/ledgerWorld.js';
import en from '../i18n/en.json';

/**
 * ⭐ Thefts and coins in the Encyclopedia, through the reach engine: a camp's steal table is a way
 * in to what it holds ("stolen" from the camp, by a Hideout's thief), and the coin item lists where
 * coins come from: an enemy's Coin drop, a theft's coins, selling from the Bank. The ledger reaches
 * an item only a theft gives once the Hideout and the camp are both had, and a theft never takes the
 * path from a way the ledger already had.
 */

const I = itemKey;
const T = tokenKey;
const COINS = I(COIN_ITEM_ID);
const HIDEOUT = 'token_fixture_hideout';
const CAMP = 'token_goblin_camp';

/** The ledger fixture with coins, a Goblin worth robbing (Loot only a theft gives) and, unless `hideout` is false, a Hideout for sale. */
function content({ hideout = true, crimeLevel = 6 } = {}) {
    const ws = ledgerContent();
    ws.items[COIN_ITEM_ID] = { id: COIN_ITEM_ID, name: 'Coins', type: 'material' };
    ws.items.item_loot = { id: 'item_loot', name: 'Loot', type: 'material' };
    ws.items.item_bones.coinWorth = 2;
    ws.tokens.token_goblin.enemy.coinDrop = 7;
    ws.tokens.token_goblin.steal = {
        crimeLevel,
        outputs: [{ itemId: 'item_loot', chance: 100, minQty: 1, maxQty: 2 }, { itemId: 'item_wheat', chance: 50, minQty: 1, maxQty: 1 }],
        coins: 4
    };
    if (hideout) {
        ws.tokens[HIDEOUT] = {
            id: HIDEOUT, name: 'Fixture Hideout', tokenType: 'station', uses: null,
            config: { skill: 'crime', skillRequired: 1, cycleTimeMs: 10000, inputs: [], outputs: [] },
            statements: [{ id: 'stm_fixture_hideout', keyword: 'station', payload: { skill: 'crime', stationKind: HIDEOUT_KIND } }],
            shop: { price: [], section: 'general' }
        };
    }
    return ws;
}

describe('a theft in the reach engine', () => {
    it('reaches an item only a theft gives once the Hideout and the camp stand, at the camp\'s Crime level', () => {
        const ledger = buildLedger(content());
        const loot = ledger.reachOf(I('item_loot'));
        expect(loot.tier).toBe(0);
        expect(loot.how).toBe(HOW.THEFT);
        expect(loot.via).toBe(T(CAMP));
        expect(loot.rule.needs).toEqual([T(CAMP), T(HIDEOUT)]);
        expect(loot.levels).toEqual({ crime: 6 });
        expect(loot.luckOnly).toBe(false);
        expect(loot.oneOffOnly).toBe(false);
        expect(ledger.pathOf(I('item_loot'))).toContain('Goblin Camp (Crime 6)');
    });

    it('reaches nothing with no Hideout, nor with no camp to rob', () => {
        expect(buildLedger(content({ hideout: false })).reachOf(I('item_loot')).tier).toBeNull();
        const noCamp = content();
        noCamp.starterCamp.tokens = noCamp.starterCamp.tokens.filter(t => t.typeId !== CAMP);
        noCamp.worldTables.kits.forEach(kit => { kit.camps = []; });
        expect(buildLedger(noCamp).reachOf(I('item_loot')).tier).toBeNull();
    });

    it('never takes the path from a way the ledger already has: Wheat stays the field\'s', () => {
        // At Crime 1 the theft would win Wheat's tie on its shorter path, were it a way in like any other.
        const before = buildLedger(content({ hideout: false, crimeLevel: 1 }));
        const after = buildLedger(content({ crimeLevel: 1 }));
        const theft = after.world.rules.find(r => r.how === HOW.THEFT);
        expect(theft.gives.map(g => g.key)).toEqual([I('item_loot'), I('item_wheat'), COINS]);
        for (const key of [I('item_wheat'), I('item_bones'), T(CAMP)]) {
            expect(after.reachOf(key).rule.id).toBe(before.reachOf(key).rule.id);
            expect(after.reachOf(key).tier).toBe(before.reachOf(key).tier);
        }
    });

    it('counts a theft\'s yield net of the even catch, at the table\'s own chance', () => {
        const theft = buildLedger(content()).world.rules.find(r => r.how === HOW.THEFT);
        const [loot, wheat, coins] = theft.gives;
        expect([loot.chance, loot.min, loot.max]).toEqual([1, 1, 2]);
        expect(loot.perCycle).toBeCloseTo(1.5 * 0.75);
        expect(wheat.chance).toBe(0.5);
        expect(coins).toMatchObject({ min: 4, max: 4 });
        expect(coins.perCycle).toBeCloseTo(3);
    });

    it('robs no boss camp', () => {
        const ws = content();
        ws.tokens.token_goblin_chief.steal = { outputs: [{ itemId: 'item_loot', chance: 100 }] };
        ws.worldTables.kits[0].bossCamps = ['token_chief_tent'];
        expect(buildLedger(ws).world.rules.filter(r => r.how === HOW.THEFT).map(r => r.via)).toEqual([T(CAMP)]);
    });

    it('gives no coins where the content has no coin item', () => {
        const ws = content();
        delete ws.items[COIN_ITEM_ID];
        const rules = buildLedger(ws).world.rules;
        expect(rules.some(r => r.gives.some(g => g.key === COINS))).toBe(false);
        expect(rules.some(r => r.how === HOW.SELL)).toBe(false);
    });
});

describe('the Encyclopedia lists thefts and coins', () => {
    const book = buildEncyclopedia(content());

    it('lists a theft as a source of what the camp holds, stolen by the Hideout\'s thief', () => {
        const row = book.sourcesOf(I('item_wheat')).find(r => r.how === HOW.THEFT);
        expect(row).toMatchObject({ via: T(CAMP), hideout: T(HIDEOUT), chance: 0.5, min: 1, max: 1 });
        const way = waysIn(book, I('item_wheat')).find(w => w.how === HOW.THEFT);
        expect(way.from).toBe(T(CAMP));
        expect(wayInWord(book, way)).toEqual({ word: 'stolen', tip: 'stolenAt', args: { hideout: 'Fixture Hideout' } });
        expect(wayInRequirement(book, way)).toEqual({ skill: 'crime', level: 6 });
        expect(en.encyclopedia.line.stolen).toBe('stolen');
        expect(en.encyclopedia.lineTip.stolenAt).toContain('{hideout}');
        // The camp, opened, gives what it is robbed of.
        const out = waysOut(book, T(CAMP)).find(w => w.how === HOW.THEFT && w.to === I('item_loot'));
        expect(wayOutWord(book, T(CAMP), out).word).toBe('stolen');
    });

    it('gives the coin item its sources: a Coin drop, a theft\'s coins, and selling once however many items sell', () => {
        const rows = book.sourcesOf(COINS);
        expect(rows.find(r => r.how === HOW.DROP)).toMatchObject({ via: T('token_goblin'), min: 7, max: 7 });
        expect(rows.find(r => r.how === HOW.THEFT)).toMatchObject({ via: T(CAMP), min: 4, max: 4 });
        expect(rows.filter(r => r.how === HOW.SELL)).toEqual([expect.objectContaining({ via: null, sellers: 1 })]);
        // Selling is a usual way to coins: after the way reach first takes (here the Goblin, whose
        // Bones sell), before thefts and drops, so the chart never hides it behind its count.
        const ways = waysIn(book, COINS);
        expect(ways.map(w => w.how)).toEqual([HOW.DROP, HOW.SELL, HOW.THEFT]);
        expect(ways[1]).toMatchObject({ from: null, caption: 'sell', inputs: [] });
        expect(en.encyclopedia.via.sell).toBeTruthy();
        // Selling is no use of the item sold.
        expect(book.usesOf(I('item_bones')).some(u => u.how === HOW.SELL)).toBe(false);
    });

    it('counts the coin item toward the Items total only once the guild holds coins', () => {
        const coins = book.entryOf(COINS);
        const none = { items: new Set(), tokens: new Set(), enemies: new Set(), recipes: new Set() };
        expect(countsTowardTotal(book, coins, none)).toBe(false);
        expect(collectedOf({ progress: { coins: 0 }, collection: {} }).items.has(COIN_ITEM_ID)).toBe(false);
        const got = collectedOf({ progress: { coins: 3 }, collection: {} });
        expect(got.items.has(COIN_ITEM_ID)).toBe(true);
        expect(countsTowardTotal(book, coins, got)).toBe(true);
    });

    it('over the shipped content: Wheat is stolen from the Cow camp, and coins come from drops, thefts and selling', () => {
        const shipped = encyclopedia();
        const wheat = shipped.sourcesOf(I('item_wheat')).filter(r => r.how === HOW.THEFT).map(r => shipped.nameOf(r.via));
        expect(wheat).toContain('Cow Pasture');
        const coins = shipped.sourcesOf(COINS);
        expect(coins.some(r => r.how === HOW.DROP)).toBe(true);
        expect(coins.some(r => r.how === HOW.THEFT)).toBe(true);
        expect(coins.filter(r => r.how === HOW.SELL)).toHaveLength(1);
        // The first of the coin's ways on its chart: what reach takes first, an item sold.
        expect(waysIn(shipped, COINS)[0].how).toBe(HOW.SELL);
    });
});
