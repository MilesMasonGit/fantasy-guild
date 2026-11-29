import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import { registerItems, getItem } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import * as CF from '../systems/combat/CombatFormulas.js';
import {
    getCategoryCap, isGearCategory, categoryIdsOfKind, CATEGORY_KINDS, GRID_SLOT_COUNT
} from '../config/registries/equipmentCategories.js';
import { slotsInCategory } from '../config/registries/equipmentConstants.js';
import { isWornGear } from '../config/registries/gearDefence.js';
import { gearLevelRequirement } from '../config/registries/weaponStyles.js';
import { slotIconOf, SLOT_ICON_UNKNOWN } from '../ui/components/base/slotIcons.js';

/**
 * Gloves, boots and a cape: three gear kinds a hero wears beside the hat and chest, one of each,
 * in the same nine-cell loadout. They are worn gear as a hat is: a level asked in a combat style,
 * resistances, a damage cut to named styles, and rules that reach the wearer.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const provides = (type, value, category) => ({
    ...makeStatement(KEYWORD.PROVIDES), to: null,
    payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) }
});
registerEffects({
    gbc_keen: { id: 'gbc_keen', name: 'Keen', statements: [provides(EFFECT_TYPES.CRIT_CHANCE, 7)] }
});

const armour = (id, name, equipSlot, extra) => ({ id, name, type: 'armor', equipSlot, stackable: true, ...extra });
registerItems({
    gbc_wand: { id: 'gbc_wand', name: 'Wand', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['magic'], damage: 2 },
    gbc_cape: armour('gbc_cape', 'Cloth Cape', 'cape', { resistances: { fire: 5 }, effects: [{ effectId: 'gbc_keen', scale: 1 }] }),
    gbc_cape_b: armour('gbc_cape_b', 'Blue Cloak', 'cape', { resistances: { ice: 5 } }),
    gbc_gloves: armour('gbc_gloves', 'Plate Gloves', 'gloves', { resistances: { slash: 5, crush: 5 }, damageCut: { magic: 10 } }),
    gbc_gloves_b: armour('gbc_gloves_b', 'Iron Gloves', 'gloves', { resistances: { slash: 8 } }),
    gbc_boots: armour('gbc_boots', 'Plate Boots', 'boots', { resistances: { crush: 10 }, damageCut: { magic: 5, stealth: 5 } }),
    gbc_gated_boots: armour('gbc_gated_boots', 'Mythril Boots', 'boots', { resistances: { crush: 20 }, skillRequired: 'melee', levelRequired: 20 }),
    gbc_hat: armour('gbc_hat', 'Helmet', 'hat', { resistances: { crush: 5 } }),
    gbc_chest: armour('gbc_chest', 'Chestplate', 'chest', { resistances: { crush: 5 } })
});

function addHero(name, skills = {}) {
    const hero = generateHero({ name });
    hero.status = 'idle';
    for (const [id, level] of Object.entries(skills)) hero.skills[id] = { level, xp: 0 };
    GameState.state.heroes.push(hero);
    return hero;
}
const equip = (hero, id) => {
    InventoryManager.addItem(id, 1);
    return EquipmentManager.equipItem(hero.id, id);
};
const mustEquip = (hero, id) => {
    const res = equip(hero, id);
    expect(res.success, res.error).toBe(true);
};

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    GameState.state.heroes = [];
    GameState.state.inventory.maxSlots = 50;
});
afterEach(() => vi.restoreAllMocks());

describe('the three kinds in the category table', () => {
    it('are worn gear, one of each, with a mark of their own; the grid stays nine cells', () => {
        for (const id of ['gloves', 'boots', 'cape']) {
            expect(isGearCategory(id), id).toBe(true);
            expect(getCategoryCap(id), id).toBe(1);
            expect(slotIconOf(id), id).not.toBe(SLOT_ICON_UNKNOWN);
            expect(isWornGear({ equipSlot: id }), id).toBe(true);
        }
        expect(categoryIdsOfKind(CATEGORY_KINDS.GEAR)).toEqual(['hand', 'hat', 'chest', 'gloves', 'boots', 'cape', 'trinket']);
        expect(GRID_SLOT_COUNT).toBe(9);
    });
});

describe('a hero wears gloves, boots and a cape', () => {
    it('a mage equips a cloth cape and metal gloves and boots beside a hat and chest; each copy leaves the Bank', () => {
        const hero = addHero('Eli', { magic: 1 });
        for (const id of ['gbc_wand', 'gbc_hat', 'gbc_chest', 'gbc_cape', 'gbc_gloves', 'gbc_boots']) mustEquip(hero, id);
        expect(hero.equipment.filter(Boolean).sort())
            .toEqual(['gbc_boots', 'gbc_cape', 'gbc_chest', 'gbc_gloves', 'gbc_hat', 'gbc_wand']);
        expect(InventoryManager.getItemCount('gbc_gloves')).toBe(0);
        expect(InventoryManager.getItemCount('gbc_cape')).toBe(0);
    });

    it('one of each: a second pair of gloves or a second cape takes the first one\'s cell, and the first goes back to the Bank', () => {
        const hero = addHero('Eli', { magic: 1 });
        mustEquip(hero, 'gbc_gloves');
        mustEquip(hero, 'gbc_cape');
        const glovesCell = slotsInCategory(hero, 'gloves')[0];
        mustEquip(hero, 'gbc_gloves_b');
        expect(slotsInCategory(hero, 'gloves')).toEqual([glovesCell]);
        expect(hero.equipment[glovesCell]).toBe('gbc_gloves_b');
        expect(InventoryManager.getItemCount('gbc_gloves')).toBe(1);
        mustEquip(hero, 'gbc_cape_b');
        expect(slotsInCategory(hero, 'cape')).toHaveLength(1);
        expect(hero.equipment.filter(Boolean).sort()).toEqual(['gbc_cape_b', 'gbc_gloves_b']);
    });

    it('a pair of boots dropped on another cell still leaves one pair worn', () => {
        const hero = addHero('Eli', { melee: 30 });
        mustEquip(hero, 'gbc_boots');
        InventoryManager.addItem('gbc_gated_boots', 1);
        expect(EquipmentManager.equipItem(hero.id, 'gbc_gated_boots', 5).success).toBe(true);
        expect(slotsInCategory(hero, 'boots')).toHaveLength(1);
        expect(hero.equipment.filter(Boolean)).toEqual(['gbc_gated_boots']);
    });

    it('a level the hero lacks refuses, and the boots stay in the Bank', () => {
        const hero = addHero('Bram', { melee: 5 });
        expect(gearLevelRequirement(getItem('gbc_gated_boots'))).toEqual({ skill: 'melee', level: 20 });
        const res = equip(hero, 'gbc_gated_boots');
        expect(res.success).toBe(false);
        expect(res.error).toMatch(/20/);
        expect(hero.equipment.filter(Boolean)).toEqual([]);
        expect(InventoryManager.getItemCount('gbc_gated_boots')).toBe(1);
    });
});

describe('what they lend', () => {
    it('an equipped cape\'s rules reach the hero, and leave when it comes off', () => {
        const hero = addHero('Eli', { magic: 1 });
        const bare = CF.heroCritChance(hero);
        mustEquip(hero, 'gbc_cape');
        expect(CF.heroCritChance(hero)).toBe(bare + 7);
        expect(CF.heroTypeResistance(hero, 'fire')).toBe(5);
        EquipmentManager.unequipItem(hero.id, slotsInCategory(hero, 'cape')[0]);
        expect(CF.heroCritChance(hero)).toBe(bare);
        expect(CF.heroTypeResistance(hero, 'fire')).toBe(0);
    });

    it('metal gloves and boots lend resistances and cut a mage\'s hits, as a chestplate does', () => {
        const mage = addHero('Eli', { magic: 1 });
        mustEquip(mage, 'gbc_wand');
        mustEquip(mage, 'gbc_gloves');
        mustEquip(mage, 'gbc_boots');
        expect(CF.heroTypeResistance(mage, 'crush')).toBe(15);
        expect(CF.heroTypeResistance(mage, 'slash')).toBe(5);
        expect(CF.styleDamageCut(mage)).toBe(15);
    });

    it('boots worn below their level lend nothing until the hero reaches it', () => {
        const hero = addHero('Bram', { melee: 20 });
        mustEquip(hero, 'gbc_gated_boots');
        expect(CF.heroTypeResistance(hero, 'crush')).toBe(20);
        hero.skills.melee = { level: 10, xp: 0 };
        EquipmentManager.recalculateEquipmentModifiers(hero);
        expect(CF.heroTypeResistance(hero, 'crush')).toBe(0);
    });
});

describe('an old save, from before the three kinds', () => {
    it('loads with its loadout where it was, and the hero can then put on gloves', () => {
        const hero = generateHero({ name: 'Ana' });
        const saved = ['gbc_hat', null, 'gbc_chest', null, null, null, null, null, null];
        hero.equipment = [...saved];
        loadSavedState({ ...GameState.state, heroes: [hero] });
        const loaded = GameState.heroes[0];
        expect(loaded.equipment).toEqual(saved);
        loaded.status = 'idle';
        mustEquip(loaded, 'gbc_gloves');
        expect(loaded.equipment[1]).toBe('gbc_gloves');
    });

    it('a save with a short loadout grid rehydrates to nine cells', () => {
        const hero = generateHero({ name: 'Ana' });
        hero.equipment = ['gbc_hat'];
        rehydrateHero(hero);
        expect(hero.equipment).toHaveLength(GRID_SLOT_COUNT);
        expect(hero.equipment[0]).toBe('gbc_hat');
    });
});
