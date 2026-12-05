// the eye-check scenes for the work scrolls, the Treasure Chest and Thorns, whose content does not ship yet
// ⚠️ QA BUILDS ONLY, and temporary: wired to QA panel buttons for the owner's look, then deleted with
// its test once that eye-check is accepted (or once the content pack brings the real ones).

import { EventBus, UI_LISTENER } from '../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../../systems/board/boardEvents.js';
import * as BoardState from '../../systems/board/BoardState.js';
import * as BoardCombat from '../../systems/board/BoardCombat.js';
import * as Placement from '../../systems/board/Placement.js';
import * as MatPlacement from '../../systems/board/MatPlacement.js';
import * as TileModifiers from '../../systems/board/TileModifiers.js';
import * as Orders from '../../systems/board/Orders.js';
import * as HeroManager from '../../systems/hero/HeroManager.js';
import * as EquipmentManager from '../../systems/equipment/EquipmentManager.js';
import * as LiveEffects from '../../systems/effects/LiveEffects.js';
import { InventoryManager } from '../../systems/inventory/InventoryManager.js';
import { GuildUpgradeManager } from '../../systems/progression/GuildUpgradeManager.js';
import { generateHero } from '../../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { registerItems, getItem } from '../../config/registries/itemRegistry.js';
import { registerEffects } from '../../config/registries/effectRegistry.js';
import { EFFECT_TYPES } from '../../systems/effects/constants.js';
import { xpForLevel } from '../../utils/XPCurve.js';

/**
 * Made in memory for these checks only (never written to `data/`, gone on reload):
 * - five Test scrolls (Overreach +10, Refine, Golden Touch +25 %, Treasure Find 100 %, all for Mining;
 *   Swift Feet +100 %, twice as fast) and a Test Mining Treasure Chest with a small table;
 * - a QA Test Vein (Mining level 1) giving QA Test Ore, which Refines into Copper Ingots and is worth
 *   coins, so Refine, Golden Touch and Treasure Find have something to work on;
 * - Thorns 3 as a status, a Test Elixir of Thorns for a hero, and a QA Thorn Dummy that hardly hits.
 */
export const QA_SP = Object.freeze({
    REACH: 'qa_sp_scroll_reach', REFINE: 'qa_sp_scroll_refine', GOLD: 'qa_sp_scroll_gold', FIND: 'qa_sp_scroll_find', SWIFT: 'qa_sp_scroll_swift',
    CHEST: 'qa_sp_mining_chest', ORE: 'qa_sp_ore', VEIN: 'qa_sp_vein', THORNS_ELIXIR: 'qa_sp_thorns_elixir', DUMMY: 'qa_sp_thorn_dummy',
    THORNS: 'qa_sp_thorns', PICKAXE: 'item_copper_pickaxe', SWORD: 'item_copper_sword', HARD_VEIN: 'token_iron_ore_vein'
});
export const SCROLL_IDS = Object.freeze([QA_SP.REACH, QA_SP.REFINE, QA_SP.GOLD, QA_SP.FIND, QA_SP.SWIFT]);

function register() {
    const provides = (id, name, type, value, category) => ({
        id, name,
        statements: [{
            id: `stm_${id}`, keyword: 'provides', chargeDelta: 0, target: null, when: null, upkeep: null, to: null,
            payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) }
        }]
    });
    // As a shipped scroll: on for the cycle of a work in the skill (any work, for walking).
    const onWork = (id, name, effectId, skill) => ({
        id, name,
        statements: [{
            id: `stm_${id}`, keyword: 'applies', chargeDelta: 0, to: { mode: 'all', value: '' }, target: { role: 'actor' },
            when: { event: 'WORK_START', scope: 'self', ...(skill ? { skill } : {}) }, upkeep: null,
            payload: { effectId, scale: 1, durationMs: 0, forCycle: true, chance: 100 }
        }]
    });
    const forTheFight = (id, name, effectId, scale) => ({
        id, name,
        statements: [{
            id: `stm_${id}`, keyword: 'applies', chargeDelta: 0, to: { mode: 'all', value: '' }, target: { role: 'actor' },
            when: { event: 'COMBAT_ENGAGED', scope: 'nearby' }, upkeep: null,
            payload: { effectId, scale, durationMs: 0, forFight: true, chance: 100 }
        }]
    });
    registerEffects({
        qa_sp_reach: provides('qa_sp_reach', 'Test Overreach', EFFECT_TYPES.OVERREACH, 10, 'mining'),
        qa_sp_refine: provides('qa_sp_refine', 'Test Refine', EFFECT_TYPES.REFINE, 1, 'mining'),
        qa_sp_gold: provides('qa_sp_gold', 'Test Golden Touch', EFFECT_TYPES.GOLDEN_TOUCH, 25, 'mining'),
        qa_sp_find: provides('qa_sp_find', 'Test Treasure Find', EFFECT_TYPES.TREASURE_FIND, 100, 'mining'),
        qa_sp_swift: provides('qa_sp_swift', 'Test Swift Feet', EFFECT_TYPES.WALK_SPEED, 100),
        qa_sp_fx_reach: onWork('qa_sp_fx_reach', 'Test Scroll of Overreach', 'qa_sp_reach', 'mining'),
        qa_sp_fx_refine: onWork('qa_sp_fx_refine', 'Test Scroll of Refine', 'qa_sp_refine', 'mining'),
        qa_sp_fx_gold: onWork('qa_sp_fx_gold', 'Test Scroll of Golden Touch', 'qa_sp_gold', 'mining'),
        qa_sp_fx_find: onWork('qa_sp_fx_find', 'Test Scroll of Treasure Find', 'qa_sp_find', 'mining'),
        qa_sp_fx_swift: onWork('qa_sp_fx_swift', 'Test Scroll of Swift Feet', 'qa_sp_swift', null),
        [QA_SP.THORNS]: {
            id: QA_SP.THORNS, name: 'Test Thorns', status: { stacks: 3, ticks: 0 },
            statements: provides('stm', 'Test Thorns', EFFECT_TYPES.THORNS, 1).statements
        },
        qa_sp_fx_thorns: forTheFight('qa_sp_fx_thorns', 'Test Elixir of Thorns', QA_SP.THORNS, 3)
    });
    const scroll = (id, name, effectId) => ({ id, name, type: 'scroll', equipSlot: 'scroll', tags: ['Scroll'], stackable: true, sprite: 'i_potion_bottle', effects: [{ effectId, scale: 1 }] });
    registerItems({
        [QA_SP.REACH]: scroll(QA_SP.REACH, 'Test Scroll of Overreach', 'qa_sp_fx_reach'),
        [QA_SP.REFINE]: scroll(QA_SP.REFINE, 'Test Scroll of Refine', 'qa_sp_fx_refine'),
        [QA_SP.GOLD]: scroll(QA_SP.GOLD, 'Test Scroll of Golden Touch', 'qa_sp_fx_gold'),
        [QA_SP.FIND]: scroll(QA_SP.FIND, 'Test Scroll of Treasure Find', 'qa_sp_fx_find'),
        [QA_SP.SWIFT]: scroll(QA_SP.SWIFT, 'Test Scroll of Swift Feet', 'qa_sp_fx_swift'),
        [QA_SP.CHEST]: {
            id: QA_SP.CHEST, name: 'Test Mining Treasure Chest', type: 'material', tags: ['Material'], stackable: true, description: '',
            chest: { skill: 'mining', entries: [{ itemId: 'item_quartz', weight: 2, minQty: 1, maxQty: 2 }, { itemId: 'item_copper_ore', weight: 1, minQty: 2, maxQty: 4 }] }
        },
        [QA_SP.ORE]: { id: QA_SP.ORE, name: 'Test Ore', stackable: true, value: 5, refinedBy: 'recipe_copper_ingot' },
        [QA_SP.THORNS_ELIXIR]: { id: QA_SP.THORNS_ELIXIR, name: 'Test Elixir of Thorns', type: 'potion', equipSlot: 'consumable', stackable: true, sprite: 'i_potion_donut_green', effects: [{ effectId: 'qa_sp_fx_thorns', scale: 1 }] }
    });
    registerTokenTypes({
        [QA_SP.VEIN]: {
            id: QA_SP.VEIN, name: 'QA Test Vein', tokenType: 'resource', rarity: 'common', theme: 'qa', uses: null, sprite: 't_ore_vein_copper', requiresHero: true,
            needsTool: { kind: 'pickaxe', minTier: 1 }, staysPut: true, respawn: { mode: 'refill', afterMs: 60000 },
            config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 5, inputs: [], outputs: [{ itemId: QA_SP.ORE, chance: 100, minQty: 1, maxQty: 1 }] }
        },
        [QA_SP.DUMMY]: {
            id: QA_SP.DUMMY, name: 'QA Thorn Dummy', tokenType: 'enemy', rarity: 'common', theme: 'qa', uses: 1, sprite: 'e_goblin', requiresHero: true,
            enemy: { level: 1, style: 'magic', hp: 100000, hit: 0.25, accuracy: 30 },
            config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
        }
    });
}

/** The Bank holds at least `n` of `itemId`. */
function stock(itemId, n) {
    const have = InventoryManager.getItemCount(itemId);
    if (have < n) InventoryManager.addItem(itemId, n - have);
}

let next = 0;
const aimFor = () => ({ x: 420 + (next++ % 5) * 180, y: 820 + Math.floor((next - 1) / 5 % 2) * 180 });

function place(typeId) {
    const at = MatPlacement.findSpot(typeId, aimFor(), { reach: 600 });
    const instance = at ? BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)) : null;
    return instance && Placement.placeTokenAt(instance, at)?.success ? instance : null;
}

/** Five scrolls (6 of each), a pickaxe if none is held, and a few chests. */
export function giveWorkScrolls() {
    register();
    if (!getItem(QA_SP.PICKAXE)) return { ok: false, error: `No ${QA_SP.PICKAXE} in the content` };
    for (const id of SCROLL_IDS) stock(id, 6);
    stock(QA_SP.CHEST, 3);
    const hasPickaxe = (HeroManager.getAllHeroes() || []).some(h => (h.equipment || []).includes(QA_SP.PICKAXE));
    if (!hasPickaxe) stock(QA_SP.PICKAXE, 1);
    return { ok: true };
}

export function giveChests() {
    register();
    stock(QA_SP.CHEST, 3);
    return { ok: true };
}

/** An Iron Ore Vein (Mining 20) for Overreach, and a QA Test Vein (Mining 1) for the rest. */
export function placeHardVein() {
    register();
    if (!getItem(QA_SP.PICKAXE) || !place(QA_SP.HARD_VEIN)) return { ok: false, error: 'No room on the mat for the vein' };
    return { ok: true };
}

export function placeTestVein() {
    register();
    return place(QA_SP.VEIN) ? { ok: true } : { ok: false, error: 'No room on the mat for the vein' };
}

/** A new QA hero at Melee 10 and tons of health. */
function qaHero(name) {
    const ranks = GuildUpgradeManager.getRanks();
    ranks.roster_size = Math.max(ranks.roster_size || 0, (HeroManager.getAllHeroes() || []).length + 1);
    GuildUpgradeManager.recompute();
    const hero = generateHero({ name });
    hero.skills = { ...(hero.skills || {}), melee: { ...(hero.skills?.melee || {}), level: 10, xp: xpForLevel(10) } };
    if (!HeroManager.addHero(hero)) return null;
    hero.hp = { current: 4000, max: 4000 };
    return hero;
}

/**
 * One fight against a QA Thorn Dummy. `bearer` 'hero': the hero drinks a Test Elixir of Thorns and the
 * Dummy is pricked. `bearer` 'enemy': the Dummy takes Thorns 3 the moment the fight starts, and the hero is.
 */
function thornsScene(bearer) {
    register();
    const name = bearer === 'hero' ? 'QA Thorn Hero' : 'QA Pricked Hero';
    const dummy = place(QA_SP.DUMMY);
    if (!dummy) return { ok: false, error: 'No room on the mat for the QA enemy' };
    const hero = qaHero(name);
    if (!hero) return { ok: false, error: 'The roster would not take a QA hero' };
    const gear = bearer === 'hero' ? [QA_SP.SWORD, QA_SP.THORNS_ELIXIR] : [QA_SP.SWORD];
    for (const id of gear) {
        stock(id, id === QA_SP.THORNS_ELIXIR ? 12 : 1);
        if (EquipmentManager.equipItem(hero.id, id).success !== true) return { ok: false, error: `${name} would not take ${getItem(id)?.name || id}` };
    }
    if (bearer === 'enemy') {
        const off = EventBus.subscribe(BOARD_EVENTS.COMBAT_ENGAGED, ({ instanceId }) => {
            if (instanceId !== dummy.id) return;
            off();
            LiveEffects.applyTo(BoardCombat.enemyBearerOfToken(dummy.id), { effectId: QA_SP.THORNS, scale: 3 });
        }, UI_LISTENER);
    }
    TileModifiers.rebuildAll();
    const order = Orders.orderAt(hero.id, { x: dummy.x, y: dummy.y });
    if (!order?.success) return { ok: false, error: order?.reason || `${name} would not take their order` };
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'dev_qa_specials_scene' });
    return { ok: true };
}

export const setUpHeroThornsScene = () => thornsScene('hero');
export const setUpEnemyThornsScene = () => thornsScene('enemy');
