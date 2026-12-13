import { EventBus } from '../core/EventBus.js';
import * as HeroManager from '../hero/HeroManager.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import { loadoutCapOf } from './loadoutCaps.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { logger } from '../../utils/Logger.js';
import { t } from '../../i18n/index.js';
import {
    createEmptyEquipment, getGrid,
    findFreeSlot, slotsInCategory, isEquipCategory,
    handEntries, handsOfItem, HANDS, GRID_SLOT_COUNT
} from '../../config/registries/equipmentConstants.js';
import * as EquipmentValidator from './EquipmentValidator.js';
import * as HeroEffects from '../hero/HeroEffects.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { takesCopy, holdsCopy, markHeld, heldCount } from './heldCopies.js';
import { isWeapon, isOffHand } from '../../config/registries/weaponStyles.js';
import { isDrinkLike, isScroll } from '../core/consumableRule.js';

/**
 * Gear, weapons and tools are one copy per hero: equipping one moves it out of the Bank into the
 * hero's hands, and taking it off puts it back. Food, drink and potions stay in the Bank's shared
 * stack, which the slot names (`heldCopies.js`).
 */

const itemName = (itemId) => getItem(itemId)?.name || itemId;

/**
 * Which grid slot an item of `category` should go into for this hero: the first
 * empty slot, unless the category's cap is reached, in which case the oldest
 * item of that category is displaced.
 *
 * @returns {{ slot: number, displaces: number|null }|null}
 *          null when the item can't be placed at all (grid full, no cap).
 */
export function resolveTargetSlot(hero, category) {
    const cap = loadoutCapOf(category);
    if (!cap) return null;

    const held = slotsInCategory(hero, category);
    if (held.length >= cap) {
        return { slot: held[0], displaces: held[0] };
    }

    const free = findFreeSlot(hero);
    if (free === -1) return null;
    return { slot: free, displaces: null };
}

/**
 * The hand items put down to make room for `itemId` going into grid slot `slot`: while the other
 * hand items and it need more than two hands, the first of them in grid order. So a two-handed
 * weapon clears the hands, and a tool or a one-handed weapon taken up puts a two-handed weapon down.
 */
function handsToFree(hero, itemId, slot) {
    const need = handsOfItem(itemId);
    if (!need) return [];
    const item = getItem(itemId);
    const others = handEntries(hero, slot);
    const out = others.filter(e => sameHandKind(getItem(e.itemId), item)).map(e => e.index);
    const rest = others.filter(e => !out.includes(e.index));
    let used = rest.reduce((n, e) => n + e.hands, 0);
    for (const entry of rest) {
        if (used + need <= HANDS) break;
        out.push(entry.index);
        used -= entry.hands;
    }
    return out;
}

/**
 * Whether two hand items compete for one place: two weapons (only one is swung, and the second hand
 * is for an off-hand item), or two off-hand items (a shield acts like a piece of body armour: one).
 */
function sameHandKind(a, b) {
    return (isWeapon(a) && isWeapon(b)) || (isOffHand(a) && isOffHand(b));
}

/** The grid slot of the hand item `itemId` would put down by its kind (`sameHandKind`), or null. */
function rivalHandSlot(hero, itemId) {
    const item = getItem(itemId);
    const rival = handEntries(hero).find(e => e.itemId !== itemId && sameHandKind(getItem(e.itemId), item));
    return rival ? rival.index : null;
}

/** Whether item `itemId` counts as its hero's one drink: a drink, a work potion or an elixir. */
function drinkLike(itemId) {
    const item = getItem(itemId);
    return !!item && isDrinkLike(item.equipSlot, HeroEffects.itemStatements(itemId));
}

/** Whether item `itemId` is a scroll: a hero carries one. */
function scrollLike(itemId) {
    return isScroll(getItem(itemId)?.equipSlot);
}

/**
 * The slot of the item of the same one-at-a-time kind (`sameKind`: a drink, a scroll) a hero already
 * carries that `itemId`, another of them, would sit beside; null when there is none, when `itemId`
 * is not of that kind, or when it is dropped right on that one (a swap).
 */
function rivalSlot(hero, itemId, preferredSlot, sameKind) {
    if (!sameKind(itemId)) return null;
    const grid = getGrid(hero);
    const slot = grid.findIndex((id, i) => id && id !== itemId && i !== preferredSlot && sameKind(id));
    return slot === -1 ? null : slot;
}

/**
 * Another hero's slot `itemId` is being handed over from, when the drop came from there; else null.
 * Gear must be that hero's own copy (an older save's link gives nothing); food, drink and potions
 * only name the Bank's stack, so the name moves and the stack stays.
 */
function giverOf(heroId, itemId, from) {
    if (!from || from.heroId == null || from.slot == null || from.heroId === heroId) return null;
    const hero = HeroManager.getHero(from.heroId);
    if (!hero || getGrid(hero)[from.slot] !== itemId || holdsCopy(hero, from.slot) !== takesCopy(itemId)) return null;
    return { heroId: from.heroId, hero, slot: from.slot };
}

/** The first of `itemIds` the Bank has no room for, taking them back in order; null when all fit. */
function firstWithoutRoom(itemIds, freed) {
    for (let i = 0; i < itemIds.length; i++) {
        if (!InventoryManager.hasRoomFor(itemIds.slice(0, i + 1), { freed })) return itemIds[i];
    }
    return null;
}

function bankFull(hero, itemId) {
    return { success: false, error: t('equipment.bankFull', { hero: hero.name, item: itemName(itemId) }) };
}

/**
 * Who is trading blows, from the board (`BoardCombat.tradingBlows`). Handed in by
 * `FightMoments.init` rather than imported: the board already reaches this module through
 * `Breakage`, so an import back would close a cycle. Unwired, nobody counts as fighting.
 */
let tradingBlows = null;

export function setFightCheck(fn) {
    tradingBlows = typeof fn === 'function' ? fn : null;
}

/**
 * The refusal when any of `heroes` is trading blows: no loadout changes from the moment an enemy
 * steps up until it falls or the hero leaves, food and elixirs included. Only the player's three
 * gestures ask; what a fight itself takes (`destroyEquipped`) and eating from the Bank do not.
 */
function fightRefusal(...heroes) {
    const fighter = tradingBlows && heroes.find(h => h && tradingBlows(h.id));
    return fighter ? { success: false, error: t('equipment.fighting', { hero: fighter.name }) } : null;
}

/**
 * Whether slot `slot` holds a copy that goes back to the Bank when it leaves. A copy of an item deleted
 * in the CMS does not: the Bank cannot hold what it cannot name, so it is thrown away. The load keeps
 * such a slot (a half-finished rename must stay recoverable); only the player's gesture clears it.
 */
function returnsCopy(hero, slot) {
    return holdsCopy(hero, slot) && !!getItem(getGrid(hero)[slot]);
}

/** Empty a slot, putting a held copy back in the Bank unless `returnCopy` is false (the caller checked the room). */
function vacate(heroId, hero, slot, { returnCopy = true } = {}) {
    const itemId = hero.equipment[slot];
    if (returnCopy && returnsCopy(hero, slot)) InventoryManager.putBack(itemId);
    hero.equipment[slot] = null;
    markHeld(hero, slot, false);

    recalculateEquipmentModifiers(hero);

    EventBus.publish(ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, { heroId, slot, itemId: null, previousItemId: itemId, action: 'unequip' });
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'unequipItem', heroId });

    logger.info('EquipmentManager', `${hero.name} unequipped ${itemId} from ${slot}`);
}

/**
 * Equip an item to a hero: in `preferredSlot` (where it was dropped) unless a hand rival or the
 * category's cap picks the slot; with no `preferredSlot`, as `resolveTargetSlot` picks.
 *
 * A copy item comes out of the Bank, or, when `from` names another hero's slot holding it, out of
 * that hero's hands (a hand-over; a shared item leaves that hero's loadout too). What it displaces
 * goes back to the Bank; if the Bank has no room for it, nothing happens and the refusal says so.
 * A hand-over finds its slot as a drop from the Bank does, so on a full loadout it replaces one of
 * its kind, and the replaced piece goes to the Bank, not to the giver.
 *
 * @param {{heroId: string, slot: number}|null} [from] where a dragged item was picked up
 */
export function equipItem(heroId, itemId, preferredSlot = null, from = null) {
    const hero = HeroManager.getHero(heroId);
    const template = getItem(itemId);
    if (!hero || !template) return { success: false, error: t('equipment.notFound') };

    const giver = giverOf(heroId, itemId, from);
    const fighting = fightRefusal(hero, giver?.hero);
    if (fighting) return fighting;

    const { canEquip, reason, need } = EquipmentValidator.canHeroEquip(heroId, itemId);
    if (!canEquip) return { success: false, error: reason, ...(need ? { need } : {}) };

    // Food, drink and consumables share the grid with gear.
    const category = template.equipSlot;
    if (!category || !isEquipCategory(category)) {
        return { success: false, error: t('equipment.cannotEquip') };
    }

    // Carrying the same item twice buffs nothing, so refuse rather than waste a slot.
    if (getGrid(hero).includes(itemId)) {
        return { success: false, error: t('equipment.alreadyEquipped', { item: template.name }) };
    }

    // One drink and one scroll at a time: a second is refused rather than swapped, unless dropped on the first.
    const drinkSlot = rivalSlot(hero, itemId, preferredSlot, drinkLike);
    if (drinkSlot !== null) {
        return { success: false, error: t('equipment.oneDrink', { hero: hero.name, item: itemName(getGrid(hero)[drinkSlot]) }) };
    }
    const scrollSlot = rivalSlot(hero, itemId, preferredSlot, scrollLike);
    if (scrollSlot !== null) {
        return { success: false, error: t('equipment.oneScroll', { hero: hero.name, item: itemName(getGrid(hero)[scrollSlot]) }) };
    }

    const copy = takesCopy(itemId);
    if (!giver && !InventoryManager.hasItem(itemId, 1)) {
        if (copy && heldCount(itemId) > 0) return { success: false, error: t('equipment.allInUse', { item: template.name }) };
        return { success: false, error: t('equipment.outOfStock') };
    }

    let slot;
    // A weapon taken up goes where the weapon held was, and an off-hand item where the off-hand item
    // was: one of each in the hands.
    const rival = rivalHandSlot(hero, itemId);
    if (rival !== null) {
        slot = rival;
    } else if (preferredSlot !== null && preferredSlot >= 0 && preferredSlot < GRID_SLOT_COUNT) {
        const held = slotsInCategory(hero, category).filter(s => s !== preferredSlot);
        const cap = loadoutCapOf(category);
        if (held.length >= cap) {
            slot = held[0];
        } else {
            slot = preferredSlot;
        }
    } else {
        const target = resolveTargetSlot(hero, category);
        if (!target) {
            const cap = loadoutCapOf(category);
            return {
                success: false,
                error: cap ? t('equipment.noFreeSlot') : t('equipment.cannotEquip')
            };
        }
        slot = target.slot;
    }

    const grid = getGrid(hero);
    const leaving = [...(grid[slot] ? [slot] : []), ...handsToFree(hero, itemId, slot)];
    const returning = leaving.filter(s => returnsCopy(hero, s)).map(s => grid[s]);
    // ⚠️ The new copy leaves the Bank before the displaced ones come back: taking out its last copy
    // frees the slot one of them may need.
    const freed = copy && !giver ? itemId : null;
    const stuck = returning.length ? firstWithoutRoom(returning, freed) : null;
    if (stuck) return bankFull(hero, stuck);

    if (giver) vacate(giver.heroId, giver.hero, giver.slot, { returnCopy: false });
    else if (copy) InventoryManager.takeOut(itemId);
    for (const s of leaving) vacate(heroId, hero, s);

    if (!Array.isArray(hero.equipment)) hero.equipment = createEmptyEquipment();
    hero.equipment[slot] = itemId;
    markHeld(hero, slot, copy);
    recalculateEquipmentModifiers(hero);

    EventBus.publish(ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, { heroId, slot, itemId, action: 'equip' });
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'equipItem', heroId });

    logger.info('EquipmentManager', `${hero.name} equipped ${template.name} to ${slot}`);
    return { success: true };
}

/**
 * Move `itemId` from one of a hero's slots to another, swapping with whatever is there. The hero
 * carries the same things afterwards and no rule depends on which slot an item is in, so a level, a
 * cap or the hands cannot refuse it; gear held below its level moves like any other.
 * ⚠️ Grid order still means something: the first weapon or tool in the hands is the one used
 * (`CombatFormulas.getHeroWeaponSlot`, `catchToolOf`), so a move may change which that is.
 */
export function moveItem(heroId, itemId, fromSlot, toSlot) {
    const hero = HeroManager.getHero(heroId);
    if (!Array.isArray(hero?.equipment) || hero.equipment[fromSlot] !== itemId) return { success: false, error: t('equipment.slotEmpty') };
    if (fromSlot === toSlot || !(toSlot >= 0 && toSlot < hero.equipment.length)) return { success: false, error: t('equipment.cantMove') };
    const fighting = fightRefusal(hero);
    if (fighting) return fighting;

    const movingHeld = holdsCopy(hero, fromSlot);
    const otherHeld = holdsCopy(hero, toSlot);
    hero.equipment[fromSlot] = hero.equipment[toSlot] || null;
    hero.equipment[toSlot] = itemId;
    markHeld(hero, toSlot, movingHeld);
    markHeld(hero, fromSlot, otherHeld);
    recalculateEquipmentModifiers(hero);

    EventBus.publish(ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, { heroId, slot: toSlot, fromSlot, itemId, action: 'move' });
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'moveItem', heroId });

    logger.info('EquipmentManager', `${hero.name} moved ${itemId} from ${fromSlot} to ${toSlot}`);
    return { success: true };
}

/**
 * Unequip an item from a hero's slot. A held copy goes back to the Bank; with no room there it
 * stays with the hero and the refusal says so. A copy of a deleted item is thrown away (`returnsCopy`).
 */
export function unequipItem(heroId, slot) {
    const hero = HeroManager.getHero(heroId);
    if (!hero?.equipment?.[slot]) return { success: false, error: t('equipment.slotEmpty') };
    const fighting = fightRefusal(hero);
    if (fighting) return fighting;

    const itemId = hero.equipment[slot];
    if (returnsCopy(hero, slot) && !InventoryManager.hasRoomFor([itemId])) return bankFull(hero, itemId);

    vacate(heroId, hero, slot);
    return { success: true };
}

/**
 * Break the item in a slot (a lost fight, a tool or weapon breaking): a copy the hero holds is gone
 * with it; an older save's link to the Bank costs the Bank one.
 */
export function destroyEquipped(heroId, slot) {
    const hero = HeroManager.getHero(heroId);
    const itemId = hero?.equipment?.[slot];
    if (!itemId) return { success: false, error: t('equipment.slotEmpty') };

    const held = holdsCopy(hero, slot);
    vacate(heroId, hero, slot, { returnCopy: false });
    if (!held) InventoryManager.removeItem(itemId, 1);
    return { success: true };
}

/**
 * Settle a loaded roster to one copy per hero. Heroes are taken in roster order and their slots in
 * grid order: a slot of gear that is still an older save's link takes a copy out of the Bank, or is
 * emptied when the Bank has none left. A held copy of an item that is no longer gear goes back to
 * the Bank. A save whose gear slots all hold copies has nothing to settle.
 *
 * @returns {Array<{heroId: string, heroName: string, itemId: string, itemName: string}>} the slots
 *          emptied, for the one notice that says so
 */
export function reconcileHeldCopies(heroes = HeroManager.getAllHeroes() || []) {
    const lost = [];
    for (const hero of heroes) {
        let changed = false;
        getGrid(hero).forEach((itemId, slot) => {
            if (!itemId) return;
            const held = holdsCopy(hero, slot);
            if (takesCopy(itemId) && !held) {
                if (InventoryManager.takeOut(itemId, { quiet: true })) {
                    markHeld(hero, slot, true);
                } else {
                    hero.equipment[slot] = null;
                    lost.push({ heroId: hero.id, heroName: hero.name, itemId, itemName: itemName(itemId) });
                }
                changed = true;
            } else if (!takesCopy(itemId) && held && InventoryManager.putBack(itemId, { quiet: true })) {
                markHeld(hero, slot, false);
                changed = true;
            }
        });
        if (changed) recalculateEquipmentModifiers(hero);
    }
    return lost;
}

/**
 * Drop every `equip:*` modifier on the hero (its own last ones, and any an older save still holds),
 * then register the loadout's combat contributions.
 */
export function recalculateEquipmentModifiers(hero) {
    if (!hero?.aggregator) return;

    for (const sourceId of Array.from(hero.aggregator.modifiers.keys())) {
        if (sourceId.startsWith('equip:')) {
            hero.aggregator.removeModifiersBySource(sourceId);
        }
    }

    // Only combat axes are registered here: everything else a carried rule does
    // is read live off the loadout, because a cached contribution goes stale.
    // CombatFormulas queries this aggregator, and reaching from it into the item
    // registry and the Bank would invert that dependency.
    const source = 'equip:loadout';
    const contributions = [
        ...HeroEffects.loadoutCombatContributions(hero),
        // Worn gear's resistances and damage cuts, fields of the item rather than rules.
        ...HeroEffects.loadoutDefenceContributions(hero)
    ];
    for (const { type, value, category, bucket } of contributions) {
        // `target.category` lets STATUS_IMMUNITY name one status instead of blocking all.
        hero.aggregator.addModifier({
            type, value, bucket: bucket || 'flat', source,
            ...(category ? { target: { category } } : {})
        });
    }
}

export const EquipmentManager = {
    equipItem,
    moveItem,
    unequipItem,
    destroyEquipped,
    reconcileHeldCopies,
    resolveTargetSlot,
    recalculateEquipmentModifiers
};
