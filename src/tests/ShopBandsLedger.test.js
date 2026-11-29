import { describe, it, expect } from 'vitest';
import { buildLedger, tokenKey, itemKey, HOW } from '../systems/progression/ledger/engine.js';
import { auditLifecycleBlocks } from '../systems/core/lifecycleAudit.js';
import { paceContent } from './fixtures/paceWorld.js';

/**
 * The ledger reads a Shop Token's bands: the first band buys the first copy and is its way in; a
 * later band needs the first band's items too, so it is never an earlier way in, and it is what
 * spends its own items.
 */

function bandedContent() {
    const c = paceContent();
    c.tokens.token_banded = {
        id: 'token_banded', name: 'Banded Hut', uses: null,
        shop: {
            price: [{ itemId: 'item_oak_wood', quantity: 5 }], coins: 10, coinStep: 2,
            bands: [{ from: 4, price: [{ itemId: 'item_oak_wood', quantity: 5 }, { itemId: 'item_beer', quantity: 3 }], coins: 50 }]
        }
    };
    return c;
}

describe('the ledger over a banded Shop Token', () => {
    it('reaches it by its first band, at the first band\'s tier', () => {
        const ledger = buildLedger(bandedContent());
        const at = ledger.reachOf(tokenKey('token_banded'));
        expect(at.rule.id).toBe('shop:token_banded');
        expect(at.rule.coins).toBe(10);
        const later = ledger.world.rules.find(r => r.id === 'shop:token_banded:copy4');
        expect(later).toMatchObject({ how: HOW.SHOP, copyFrom: 4, coins: 50 });
        expect(later.needs).toEqual([itemKey('item_oak_wood'), itemKey('item_beer')]);
    });

    it('counts a later band\'s items as spent on the Token', () => {
        const hubs = buildLedger(bandedContent()).hubs();
        const beer = hubs.find(h => h.id === 'item_beer');
        expect(beer.consumers).toContain(tokenKey('token_banded'));
    });

    it('a Token with one band is one Shop rule, as before', () => {
        const ledger = buildLedger(paceContent());
        const shopRules = ledger.world.rules.filter(r => r.how === HOW.SHOP);
        expect(shopRules.every(r => r.copyFrom === undefined)).toBe(true);
    });
});

describe('the lifecycle audit over bands', () => {
    it('names a band\'s missing item and a band it cannot read', () => {
        const c = bandedContent();
        c.tokens.token_banded.shop.bands.push({ from: 'soon', price: [{ itemId: 'item_nope', quantity: 0 }] });
        const findings = auditLifecycleBlocks({ tokens: c.tokens, items: c.items, recipes: [] })
            .filter(f => f.entityId === 'token_banded')
            .map(f => f.field);
        expect(findings).toEqual(expect.arrayContaining([
            'shop.bands[1].from', 'shop.bands[1].price[0].itemId', 'shop.bands[1].price[0].quantity'
        ]));
    });
});
