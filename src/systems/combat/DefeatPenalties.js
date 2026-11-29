// Defeat penalties

import * as HeroManager from '../hero/HeroManager.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import * as EquipmentManager from '../equipment/EquipmentManager.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { getEquippedEntries, isGearCategory, isSustenanceCategory } from '../../config/registries/equipmentConstants.js';
import * as HeroEffects from '../hero/HeroEffects.js';
import { isDrinkLike } from '../core/consumableRule.js';
import { DEFEAT_PENALTY } from '../../config/loopConstants.js';

/**
 * What losing a fight costs: a share of the carried food and of the Drink slot's stack (a drink,
 * a work potion or an elixir alike), and a
 * chance to permanently lose each equipped gear piece. Returns the losses as
 * display names (`"25 Pie"` for part of a stack, `"Sword"` for a destroyed
 * piece) and announces nothing itself; the caller sends ONE defeat notification.
 *
 * Defeat has to cost equipment: combat is the one part of the board that
 * rewards being at the keyboard, and a hero left unattended in a fight they
 * cannot win must lose something. Numbers live in `DEFEAT_PENALTY`.
 */
export function applyDefeatPenalties(heroId) {
    const lost = [];
    const hero = HeroManager.getHero(heroId);
    if (!hero) return lost;
    const equipped = getEquippedEntries(hero);

    // 1. Consumable stack loss: a share of each CARRIED food item's banked stack and of the
    //    Drink slot's (the one drink-like item: a drink, work potion or elixir) is destroyed.
    //    Walks the hero's grid, not any container. Poisons, bait, arrows and Motes are not
    //    drinks and keep their stacks.
    //    ⚠️ A slot can still hold an item the CMS has since made not equippable (no category):
    //    it must not cost a share of that item's whole Bank stack.
    for (const entry of equipped) {
        const isDrink = isDrinkLike(entry.category, HeroEffects.itemStatements(entry.itemId));
        if (!isSustenanceCategory(entry.category) && !isDrink) continue;
        const banked = InventoryManager.getItemCount(entry.itemId);
        const loss = Math.ceil(banked * DEFEAT_PENALTY.CONSUMABLE_LOSS_RATIO);
        if (loss > 0) {
            InventoryManager.removeItem(entry.itemId, loss);
            lost.push(`${loss} ${getItem(entry.itemId)?.name || entry.itemId}`);
        }
    }

    // 2. Permanent gear loss: each equipped GEAR piece can break, and the hero's own
    //    copy goes with it. Gear only, so no loss is charged twice.
    for (const entry of equipped) {
        if (!isGearCategory(entry.category)) continue;
        if (Math.random() < DEFEAT_PENALTY.GEAR_LOSS_CHANCE) {
            const item = getItem(entry.itemId);
            EquipmentManager.destroyEquipped(heroId, entry.index);
            lost.push(item?.name || entry.itemId);
        }
    }
    return lost;
}
