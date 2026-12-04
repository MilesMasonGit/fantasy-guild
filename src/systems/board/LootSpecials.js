// a finished work cycle's loot under its hero's scroll specials: Transmute, Refine, Golden Touch

import * as SpriteLayer from './SpriteLayer.js';
import { sureOrRolled } from './CycleSavings.js';
import { heldAt } from '../hero/doseSpecials.js';
import { EFFECT_TYPES } from '../effects/constants.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { getRecipe } from '../../config/registries/recipePoolRegistry.js';
import { nextTierOf, refinedByOf, refineYieldOf } from '../../config/registries/lootLinks.js';
import { coinWorthOf } from '../../config/registries/itemCoins.js';
import { COIN_ITEM_ID } from '../../config/registries/coinCosts.js';
import { goldenTouchSells } from '../../config/specialsChoices.js';
import { roundByChance } from '../../utils/RNG.js';

/**
 * Read once per landing of a work cycle's loot (`BoardRunner.landOutputs`: once a cycle, once more
 * for its Echo), off the hero who worked it at that Token, where their scroll's effect is on for the
 * cycle (`doseSpecials.heldAt`). Each line of the landing passes through it, in this order:
 *
 * 1. **Transmute** (a chance, rolled once for the landing): on a hit every line whose item has a next
 *    tier (`lootLinks.nextTierOf`) lands as that item, the Rare Loot find too; the quantity is rolled
 *    for the new item, so Yield and Double Item read it.
 * 2. **Refine** (on or off): a landed line whose item has a Refined by recipe lands as that recipe's
 *    first output at its own rate (`lootLinks.refineYieldOf`), a part made whole by chance; its other
 *    items are not taken and no XP is given (`specialsChoices.REFINE_CHOICE`). Once: a refined item is
 *    never refined again.
 * 3. **Golden Touch** (points over the sell price): the lines `specialsChoices.goldenTouchSells` names
 *    are sold as they land, each item at its Coin worth plus the points, and paid as one pile of coins
 *    after the landing's lines ({@link LootLanding.landCoins}); an item with no Coin worth lands as
 *    itself.
 *
 * ⚠️ The bench's work check: a hero with none of the three gets no landing object (null), so nothing
 * is drawn or written. With one: Transmute draws once only between 0 and 100 and only when a line has
 * a link; Refine draws only for a fraction; the pile draws only for a fraction and its landing spot.
 */

/** The item a line of `itemId` turns into on a Transmute hit, or null. */
function nextOf(itemId) {
    const next = nextTierOf(getItem(itemId));
    return next && getItem(next) ? next : null;
}

class LootLanding {
    constructor({ transmuted, refine, golden }) {
        this.transmuted = transmuted;
        this.refine = refine;
        this.golden = golden;
        this.coins = 0;
    }

    /** `output` as it lands on this landing: its next tier on a Transmute hit, else itself. */
    turn(output) {
        if (!this.transmuted || !output?.itemId) return output;
        const next = nextOf(output.itemId);
        return next ? { ...output, itemId: next } : output;
    }

    /**
     * What of `quantity` landed `itemId` (from line `output`) stays an item: `{ itemId, quantity }`,
     * refined if it can be, the rest sold into the landing's coins. `rare`: the Rare Loot find.
     */
    keep(output, itemId, quantity, { rare = false } = {}) {
        let id = itemId;
        let q = quantity;
        if (this.refine) {
            const recipeId = refinedByOf(getItem(id));
            const recipe = recipeId ? getRecipe(recipeId) : null;
            const made = recipe ? refineYieldOf(id, recipe) : null;
            if (made && getItem(made.itemId)) {
                id = made.itemId;
                q = roundByChance(q * made.perUnit);
            }
        }
        if (this.golden && q > 0 && goldenTouchSells(output, { rare })) {
            const worth = coinWorthOf(getItem(id));
            if (worth > 0) {
                this.coins += q * worth * Math.max(0, 1 + this.golden / 100);
                return { itemId: id, quantity: 0, sold: true };
            }
        }
        return { itemId: id, quantity: q };
    }

    /**
     * The landing's coins, made whole by chance, landed as one pile at `landAt`: how many, 0 when
     * none.
     */
    landCoins(landAt) {
        const coins = roundByChance(this.coins);
        this.coins = 0;
        if (coins <= 0) return 0;
        SpriteLayer.addSprite('item', COIN_ITEM_ID, coins, landAt);
        return coins;
    }
}

/**
 * The landing of a work cycle of `skill` at Token `instanceId` worked by hero `heroId`, whose loot
 * lines are `outputs`; null when the hero holds none of the three (or there is no hero). Transmute is
 * rolled here, once, when the hero has a chance and a line's item has a next tier.
 */
export function forLanding(instanceId, heroId, skill, outputs, random = Math.random) {
    if (!heroId) return null;
    const chance = Math.min(100, heldAt(heroId, EFFECT_TYPES.TRANSMUTE, skill, instanceId));
    const refine = heldAt(heroId, EFFECT_TYPES.REFINE, skill, instanceId) > 0;
    const golden = heldAt(heroId, EFFECT_TYPES.GOLDEN_TOUCH, skill, instanceId);
    if (!(chance > 0) && !refine && !golden) return null;
    const linked = chance > 0 && (outputs || []).some(o => o?.itemId && !o.tokenId && nextOf(o.itemId));
    return new LootLanding({ transmuted: linked && sureOrRolled(chance, random), refine, golden });
}
