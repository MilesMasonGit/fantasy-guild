import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { createEmptyBoard } from '../state/StateSchema.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as Demolition from '../systems/board/Demolition.js';
import * as Flags from '../systems/board/Flags.js';
import * as Foundations from '../systems/board/Foundations.js';
import * as Orders from '../systems/board/Orders.js';
import * as Placement from '../systems/board/Placement.js';
import * as Shop from '../systems/board/Shop.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getCoins, addCoins } from '../systems/inventory/Coins.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerSkillPerks } from '../config/registries/perkRegistry.js';
import { resetMatTuning } from '../config/matTuning.js';
import { bandsOfShop, shopPriceAtCopy, shopBandFindings, priceRisesWithCopies } from '../config/shopBands.js';
import { clearMat } from './fixtures/mat.js';
import { cardTipLines } from '../ui/components/drawer/ShopPanel.jsx';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * A Shop Token's price is a list of bands by copy count: each further copy of it standing in the
 * current place (a Foundation, built on or not) asks the band its copy falls in, the band's coins
 * rising by its step a copy. A new place starts again at the first band; a refund gives back what
 * that copy paid; a Token with one band asks what it always did.
 */

const OAK = 'item_oak_wood';
const STONE = 'item_stone';
const COAL = 'item_coal';
const COIN = 'item_coins';

/** Copies 1-3: 3 Oak, 10 coins +5 a copy; 4-6: 3 Oak and 2 Stone, 100 coins +10; from 7: 4 Stone, 500. */
const BANDED_SHOP = {
    price: [{ itemId: OAK, quantity: 3 }], coins: 10, coinStep: 5, section: 'general',
    bands: [
        { from: 4, price: [{ itemId: OAK, quantity: 3 }, { itemId: STONE, quantity: 2 }], coins: 100, coinStep: 10 },
        { from: 7, price: [{ itemId: STONE, quantity: 4 }], coins: 500 }
    ]
};

registerTokenTypes({
    sb_foundation: {
        id: 'sb_foundation', name: 'SB Foundation', rarity: 'common', theme: 'fixture', uses: 1,
        foundation: { kind: 'sb_kind', skill: 'construction' },
        shop: BANDED_SHOP
    },
    sb_flat: {
        id: 'sb_flat', name: 'SB Flat Foundation', rarity: 'common', theme: 'fixture', uses: 1,
        foundation: { kind: 'sb_flat_kind', skill: 'construction' },
        shop: { price: [{ itemId: OAK, quantity: 2 }], coins: 7, section: 'general' }
    },
    sb_workshop: {
        id: 'sb_workshop', name: 'SB Workshop', tokenType: 'station', rarity: 'common', theme: 'fixture', uses: null,
        config: { skill: 'crafting', skillRequired: 1, cycleTimeMs: 2000, xp: 1 },
        statements: [{ id: 'stm_sb_workshop', keyword: KEYWORD.STATION, payload: { skill: 'crafting' } }]
    }
});

registerRecipePools({
    construction: [{
        id: 'sb_build_workshop', name: 'Build SB Workshop', levelRequirement: 1, foundationKinds: ['sb_kind'],
        inputs: [{ itemId: COAL, quantity: 1 }],
        outputs: [{ tokenId: 'sb_workshop', chance: 100, minQty: 1, maxQty: 1 }],
        durationMs: 1000, xp: 1
    }]
});

registerEffects({
    sb_master_builder: {
        id: 'sb_master_builder', name: 'sb_master_builder',
        statements: [{
            id: 'stm_sb_master_builder', keyword: KEYWORD.PROVIDES, to: { mode: 'all', value: '' }, reach: 'nearby',
            payload: { type: EFFECT_TYPES.BUILD_DISCOUNT, bucket: 'flat', value: 50 }
        }]
    }
});

const perks = (effectId) => registerSkillPerks({ construction: { perks: effectId ? [{ level: 99, effectId }] : [] } });

function hero(id, construction) {
    return {
        id, name: id, status: 'idle', level: 50, hp: { current: 100, max: 100 },
        skills: { construction: { level: construction, xp: 0 }, crafting: { level: 10, xp: 0 } }
    };
}

const SPOTS = [
    { x: 400, y: 400 }, { x: 700, y: 400 }, { x: 1000, y: 400 }, { x: 1300, y: 400 },
    { x: 400, y: 800 }, { x: 700, y: 800 }, { x: 1000, y: 800 }, { x: 1300, y: 800 }
];
const bank = (itemId) => InventoryManager.getItemCount(itemId);
const lines = (typeId) => Shop.priceLines(typeId).map(l => [l.itemId, l.need]);
const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };

/** Fill the Bank and the coin purse well past any price here. */
function plenty() {
    InventoryManager.addItem(OAK, 200);
    InventoryManager.addItem(STONE, 200);
    InventoryManager.addItem(COAL, 50);
    addCoins(10000);
}

/** Buy `typeId` at the `i`th spot; returns the instance. */
function buy(typeId, i) {
    const res = Shop.buyAt(typeId, SPOTS[i]);
    expect(res.success, res.reason).toBe(true);
    return res.instance;
}

beforeAll(() => Flags.init());
afterAll(() => { perks(null); Flags.teardown(); resetMatTuning(); });

beforeEach(() => {
    vi.clearAllMocks();
    resetMatTuning();
    perks(null);
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    BoardRunner.init();
    TileModifiers.clearAll();
    clearMat();
    GameState.state.inventory.maxSlots = 50;
    GameState.state.heroes = [hero('h1', 10)];
});

describe('the bands as read', () => {
    it('the first band is the Shop block itself; later bands sort by the copy they start at', () => {
        const bands = bandsOfShop({ ...BANDED_SHOP, bands: [...BANDED_SHOP.bands].reverse() });
        expect(bands.map(b => [b.from, b.coins, b.coinStep])).toEqual([[1, 10, 5], [4, 100, 10], [7, 500, 0]]);
    });

    it('copy n asks its band\'s items and coins plus the step for each copy past the band\'s first', () => {
        expect(shopPriceAtCopy(BANDED_SHOP, 1)).toEqual({ items: BANDED_SHOP.price, coins: 10 });
        expect(shopPriceAtCopy(BANDED_SHOP, 3)).toEqual({ items: BANDED_SHOP.price, coins: 20 });
        expect(shopPriceAtCopy(BANDED_SHOP, 4)).toEqual({ items: BANDED_SHOP.bands[0].price, coins: 100 });
        expect(shopPriceAtCopy(BANDED_SHOP, 6)).toEqual({ items: BANDED_SHOP.bands[0].price, coins: 120 });
        expect(shopPriceAtCopy(BANDED_SHOP, 9)).toEqual({ items: BANDED_SHOP.bands[1].price, coins: 500 });
    });

    it('a block with no bands and no step asks the same for every copy', () => {
        const flat = { price: [{ itemId: OAK, quantity: 2 }], coins: 7 };
        expect(priceRisesWithCopies(flat)).toBe(false);
        expect(priceRisesWithCopies(BANDED_SHOP)).toBe(true);
        for (const copy of [1, 2, 10]) expect(shopPriceAtCopy(flat, copy)).toEqual({ items: flat.price, coins: 7 });
    });

    it('a band it cannot read is left out, and the audit says why', () => {
        const shop = {
            price: [], coinStep: -1,
            bands: [{ from: 1, price: [] }, { from: 3, price: [] }, { from: 3, price: [] }, { from: 'x' }, 'band', { from: 5, coins: 1.5 }]
        };
        expect(bandsOfShop(shop).map(b => b.from)).toEqual([1, 3, 5]);
        expect(shopBandFindings(shop).map(f => f.path)).toEqual([
            'coinStep', 'bands[0].from', 'bands[2].from', 'bands[3].from', 'bands[4]', 'bands[5].coins'
        ]);
        expect(shopBandFindings(BANDED_SHOP)).toEqual([]);
    });
});

describe('a banded Foundation in the Shop', () => {
    it('the 4th copy in a place asks the second band\'s items and more coins, and the Shop says so before the drag', () => {
        plenty();
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [COIN, 10]]);
        buy('sb_foundation', 0);
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [COIN, 15]]);
        buy('sb_foundation', 1);
        buy('sb_foundation', 2);
        expect(Shop.copiesHere('sb_foundation')).toBe(3);
        expect(Shop.nextCopyOf('sb_foundation')).toBe(4);
        // The card reads these lines: the 4th's price shows before it is picked up.
        const card = Shop.catalogue().find(e => e.typeId === 'sb_foundation');
        expect(card.price.map(l => [l.itemId, l.need])).toEqual([[OAK, 3], [STONE, 2], [COIN, 100]]);
        expect(card.copy).toBe(4);

        const oak = bank(OAK); const stone = bank(STONE); const coins = getCoins();
        const fourth = buy('sb_foundation', 3);
        expect(bank(OAK)).toBe(oak - 3);
        expect(bank(STONE)).toBe(stone - 2);
        expect(getCoins()).toBe(coins - 100);
        expect(fourth.paid).toEqual({ items: [{ itemId: OAK, quantity: 3 }, { itemId: STONE, quantity: 2 }], coins: 100 });
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [STONE, 2], [COIN, 110]]);
    });

    it('a short Bank for the next copy\'s band refuses the purchase and names what is short', () => {
        InventoryManager.addItem(OAK, 12);
        addCoins(1000);
        for (let i = 0; i < 3; i++) buy('sb_foundation', i);
        const check = Shop.canBuy('sb_foundation');
        expect(check.success).toBe(false);
        expect(check.reason).toMatch(/2× /);
    });

    it('a refund gives back what that copy paid, and the next copy asks that band again', () => {
        plenty();
        for (let i = 0; i < 4; i++) buy('sb_foundation', i);
        const fourth = BoardState.tokens().filter(t => t.typeId === 'sb_foundation').at(-1);
        const stone = bank(STONE); const coins = getCoins();
        const res = Shop.refund(fourth.id);
        expect(res).toMatchObject({ success: true, coins: 100 });
        expect(bank(STONE)).toBe(stone + 2);
        expect(getCoins()).toBe(coins + 100);
        expect(Shop.nextCopyOf('sb_foundation')).toBe(4);
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [STONE, 2], [COIN, 100]]);
    });

    it('a refund of an earlier copy still gives back what it paid, not what the next copy asks', () => {
        plenty();
        const first = buy('sb_foundation', 0);
        for (let i = 1; i < 4; i++) buy('sb_foundation', i);
        const coins = getCoins(); const stone = bank(STONE);
        expect(Shop.refund(first.id)).toMatchObject({ success: true, coins: 10 });
        expect(getCoins()).toBe(coins + 10);
        expect(bank(STONE)).toBe(stone);
    });
});

describe('what counts as a copy', () => {
    it('a building raised on one still counts, built by a hero\'s cycle', () => {
        plenty();
        const f = buy('sb_foundation', 0);
        GameState.state.heroes = [hero('h1', 10)];
        expect(StationRecipe.setSelectedRecipe(f, 'sb_build_workshop')).toBe(true);
        Orders.orderAt('h1', SPOTS[0]);
        run(3000);
        const [built] = BoardState.tokens().filter(t => t.typeId === 'sb_workshop');
        expect(built).toBeTruthy();
        expect(built.builtOn).toBe('sb_foundation');
        expect(Shop.copiesHere('sb_foundation')).toBe(1);
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [COIN, 15]]);
    });

    it('demolishing one lowers the count, a building or an unbuilt Foundation alike', () => {
        plenty();
        const a = buy('sb_foundation', 0);
        const b = buy('sb_foundation', 1);
        buy('sb_foundation', 2);
        const building = Foundations.buildInPlace(a, 'sb_workshop');
        expect(building.builtOn).toBe('sb_foundation');
        expect(Shop.nextCopyOf('sb_foundation')).toBe(4);
        expect(Demolition.finish(building)).toBe(true);
        expect(Shop.nextCopyOf('sb_foundation')).toBe(3);
        expect(Placement.removePlacedToken(b.id).success).toBe(true);
        expect(Shop.nextCopyOf('sb_foundation')).toBe(2);
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [COIN, 15]]);
    });

    it('a building of the same type that was not raised on one does not count', () => {
        const instance = BoardState.createTokenInstance('sb_workshop', tokenStartingUses('sb_workshop'), null, BoardState.ORIGIN.PLACED);
        Placement.placeTokenAt(instance, SPOTS[0]);
        expect(Shop.copiesHere('sb_foundation')).toBe(0);
    });

    it('a new place starts again at the first band', () => {
        plenty();
        for (let i = 0; i < 4; i++) buy('sb_foundation', i);
        expect(Shop.nextCopyOf('sb_foundation')).toBe(5);
        const home = GameState.state.board;
        GameState.state.board = createEmptyBoard();
        expect(Shop.copiesHere('sb_foundation')).toBe(0);
        expect(lines('sb_foundation')).toEqual([[OAK, 3], [COIN, 10]]);
        GameState.state.board = home;
        expect(Shop.nextCopyOf('sb_foundation')).toBe(5);
    });
});

describe('one band', () => {
    it('asks what it always did, copy after copy', () => {
        plenty();
        for (let i = 0; i < 5; i++) {
            expect(lines('sb_flat')).toEqual([[OAK, 2], [COIN, 7]]);
            buy('sb_flat', i);
        }
        expect(Shop.catalogue().find(e => e.typeId === 'sb_flat').copy).toBe(6);
    });
});

describe('Build Discount', () => {
    it('comes off the band the next copy falls in, and the refund gives back the cut price paid', () => {
        perks('sb_master_builder');
        GameState.state.heroes = [hero('master', 99)];
        plenty();
        for (let i = 0; i < 3; i++) buy('sb_foundation', i);
        // 3 Oak at 50 % off is 1.5, so 2; 2 Stone is 1; 100 coins is 50.
        expect(lines('sb_foundation')).toEqual([[OAK, 2], [STONE, 1], [COIN, 50]]);
        const fourth = buy('sb_foundation', 3);
        expect(fourth.paid).toEqual({ items: [{ itemId: OAK, quantity: 2 }, { itemId: STONE, quantity: 1 }], coins: 50 });
        const coins = getCoins();
        expect(Shop.refund(fourth.id)).toMatchObject({ success: true, coins: 50 });
        expect(getCoins()).toBe(coins + 50);
    });
});

describe('the card', () => {
    it('says on hover which copy here its price is for, only when the price rises by copy', () => {
        plenty();
        for (let i = 0; i < 3; i++) buy('sb_foundation', i);
        const banded = Shop.catalogue().find(e => e.typeId === 'sb_foundation');
        expect(cardTipLines(banded)).toEqual([expect.stringContaining('Number 4 in this place')]);
        const flat = Shop.catalogue().find(e => e.typeId === 'sb_flat');
        expect(flat.rises).toBe(false);
        expect(cardTipLines(flat, ['Hut'])).toEqual(['Builds: Hut']);
    });
});
