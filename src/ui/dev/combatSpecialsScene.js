// the eye-check scenes for the combat specials: Berserk, Elemental Edge, Vampiric, Pickpocket, Bounty Hunter and a ward (brief 1130 S3)
// ⚠️ QA BUILDS ONLY, and temporary: wired to QA panel buttons for the owner's look, then deleted with
// its test once that eye-check is accepted (or once the content agent's pack brings the real elixirs and scrolls).

import { EventBus } from '../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../systems/core/engineEvents.js';
import * as BoardState from '../../systems/board/BoardState.js';
import * as Placement from '../../systems/board/Placement.js';
import * as MatPlacement from '../../systems/board/MatPlacement.js';
import * as TileModifiers from '../../systems/board/TileModifiers.js';
import * as Orders from '../../systems/board/Orders.js';
import * as HeroManager from '../../systems/hero/HeroManager.js';
import * as EquipmentManager from '../../systems/equipment/EquipmentManager.js';
import { InventoryManager } from '../../systems/inventory/InventoryManager.js';
import { GuildUpgradeManager } from '../../systems/progression/GuildUpgradeManager.js';
import { generateHero } from '../../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { registerItems, getItem } from '../../config/registries/itemRegistry.js';
import { registerEffects, getEffect } from '../../config/registries/effectRegistry.js';
import { EFFECT_TYPES } from '../../systems/effects/constants.js';
import { xpForLevel } from '../../utils/XPCurve.js';

/**
 * Made in memory for these checks only (never written to `data/`, gone on reload): one Test elixir
 * a special (a Test scroll for Bounty Hunter), QA enemies, and a QA hero at level 10 sent at each:
 * - Berserk: a Test Elixir of Rage at a QA Sparring Post (hits 2): the fight window's Hit is twice
 *   the sword's and says "Berserk: twice the damage"; the Post's hits on the hero land as 4 (8 on a crit).
 * - Elemental Edge: a Test Elixir of Flame at a QA Ice Golem (Slash resisted 100%, weak to Fire):
 *   the sword would do nothing; every hit is Fire and "Weak!".
 * - Vampiric: a Test Elixir of Blood (100%) on a hero at half health at a QA Soft Dummy (barely
 *   hits): the log's green "Vampiric: … heals from the hit" lines, health climbing.
 * - Pickpocket: a Test Elixir of Fingers (40%) at a QA Goblin Hoard (loot: Bones, Hide): an item
 *   pops out beside it on some hits ("Pickpocket: … takes Bones from QA Goblin Hoard").
 * (An elixir's trick is named by the effect's own label in the log, as for any elixir's.)
 * - Bounty Hunter: a Test Scroll of Bounties (+5) at a QA Weak Camp (weaklings dropping 2 coins):
 *   each kill drops one pile of 7 coins, "Drops …, 7 Coins (5 bounty)".
 * - Antivenom: a Test Antivenom at a QA Spider whose Bite gives Venom: every Bite lands, its Venom
 *   never does ("Venom can't land on …").
 */
export const QA_CS = Object.freeze({
    RAGE: 'qa_cs_rage_elixir', FLAME: 'qa_cs_flame_elixir', BLOOD: 'qa_cs_blood_elixir', FINGERS: 'qa_cs_fingers_elixir',
    BOUNTY: 'qa_cs_bounty_scroll', ANTIVENOM: 'qa_cs_antivenom',
    SWORD: 'item_copper_sword', VENOM: 'effect_venom',
    POST: 'qa_cs_post', SOFT: 'qa_cs_soft_dummy', GOLEM: 'qa_cs_ice_golem', HOARD: 'qa_cs_hoard', SPIDER: 'qa_cs_spider', WEAK: 'qa_cs_weak', CAMP: 'qa_cs_weak_camp'
});

function register() {
    const provides = (id, name, type, value, category) => ({
        id, name,
        statements: [{
            id: `stm_${id}`, keyword: 'provides', chargeDelta: 0, target: null, when: null, upkeep: null, to: null,
            payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) }
        }]
    });
    // As the shipped Elixir of Valor: on the fight's start, the effect for the fight.
    const forTheFight = (id, name, effectId) => ({
        id, name,
        statements: [{
            id: `stm_${id}`, keyword: 'applies', chargeDelta: 0, to: { mode: 'all', value: '' }, target: { role: 'actor' },
            when: { event: 'COMBAT_ENGAGED', scope: 'nearby' }, upkeep: null,
            payload: { effectId, scale: 1, durationMs: 0, forFight: true, chance: 100 }
        }]
    });
    registerEffects({
        qa_cs_rage: provides('qa_cs_rage', 'Test Rage', EFFECT_TYPES.BERSERK, 1),
        qa_cs_flame: provides('qa_cs_flame', 'Test Flame Edge', EFFECT_TYPES.ELEMENTAL_EDGE, 1, 'fire'),
        qa_cs_blood: provides('qa_cs_blood', 'Test Bloodthirst', EFFECT_TYPES.VAMPIRIC, 100),
        qa_cs_fingers: provides('qa_cs_fingers', 'Test Light Fingers', EFFECT_TYPES.PICKPOCKET, 40),
        qa_cs_bounty: provides('qa_cs_bounty', 'Test Bounty', EFFECT_TYPES.BOUNTY, 5),
        qa_cs_ward: provides('qa_cs_ward', 'Test Venom Ward', EFFECT_TYPES.STATUS_IMMUNITY, 1, QA_CS.VENOM),
        qa_cs_fx_rage: forTheFight('qa_cs_fx_rage', 'Test Elixir of Rage', 'qa_cs_rage'),
        qa_cs_fx_flame: forTheFight('qa_cs_fx_flame', 'Test Elixir of Flame', 'qa_cs_flame'),
        qa_cs_fx_blood: forTheFight('qa_cs_fx_blood', 'Test Elixir of Blood', 'qa_cs_blood'),
        qa_cs_fx_fingers: forTheFight('qa_cs_fx_fingers', 'Test Elixir of Fingers', 'qa_cs_fingers'),
        qa_cs_fx_bounty: forTheFight('qa_cs_fx_bounty', 'Test Scroll of Bounties', 'qa_cs_bounty'),
        qa_cs_fx_ward: forTheFight('qa_cs_fx_ward', 'Test Antivenom', 'qa_cs_ward')
    });
    const elixir = (id, name, sprite, effectId) => ({ id, name, type: 'potion', equipSlot: 'consumable', stackable: true, sprite, effects: [{ effectId, scale: 1 }] });
    registerItems({
        [QA_CS.RAGE]: elixir(QA_CS.RAGE, 'Test Elixir of Rage', 'i_potion_donut_red', 'qa_cs_fx_rage'),
        [QA_CS.FLAME]: elixir(QA_CS.FLAME, 'Test Elixir of Flame', 'i_potion_donut_orange', 'qa_cs_fx_flame'),
        [QA_CS.BLOOD]: elixir(QA_CS.BLOOD, 'Test Elixir of Blood', 'i_potion_cyl_red', 'qa_cs_fx_blood'),
        [QA_CS.FINGERS]: elixir(QA_CS.FINGERS, 'Test Elixir of Fingers', 'i_potion_donut_purple', 'qa_cs_fx_fingers'),
        [QA_CS.ANTIVENOM]: elixir(QA_CS.ANTIVENOM, 'Test Antivenom', 'i_potion_donut_green', 'qa_cs_fx_ward'),
        [QA_CS.BOUNTY]: { id: QA_CS.BOUNTY, name: 'Test Scroll of Bounties', type: 'scroll', equipSlot: 'scroll', stackable: true, sprite: 'i_potion_bottle', effects: [{ effectId: 'qa_cs_fx_bounty', scale: 1 }] }
    });
    // Magic: even against the Melee QA heroes, so the matchup moves no number.
    const enemy = (id, name, stats, extra = {}) => ({
        id, name, tokenType: 'enemy', rarity: 'common', theme: 'qa', uses: 1, sprite: 'e_goblin', requiresHero: true,
        enemy: { level: 1, style: 'magic', hp: 100000, hit: 2, accuracy: 30, ...stats },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] },
        ...extra
    });
    const loot = (outputs) => ({ config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs } });
    registerTokenTypes({
        [QA_CS.POST]: enemy(QA_CS.POST, 'QA Sparring Post', {}),
        [QA_CS.SOFT]: enemy(QA_CS.SOFT, 'QA Soft Dummy', { hit: 0.25 }),
        [QA_CS.GOLEM]: enemy(QA_CS.GOLEM, 'QA Ice Golem', { resistances: { slash: 100, fire: -50 } }),
        [QA_CS.HOARD]: enemy(QA_CS.HOARD, 'QA Goblin Hoard', {}, loot([
            { itemId: 'item_bones', chance: 100, minQty: 1, maxQty: 1 },
            { itemId: 'item_hide', chance: 50, minQty: 1, maxQty: 1 }
        ])),
        [QA_CS.SPIDER]: enemy(QA_CS.SPIDER, 'QA Spider', { hit: 1, moves: [{ name: 'Bite', damageType: 'stab', effectId: QA_CS.VENOM }] }),
        [QA_CS.WEAK]: enemy(QA_CS.WEAK, 'QA Weakling', { hp: 8, hit: 0.25, coinDrop: 2 }, loot([{ itemId: 'item_bones', chance: 100, minQty: 1, maxQty: 1 }])),
        [QA_CS.CAMP]: {
            id: QA_CS.CAMP, name: 'QA Weak Camp', tokenType: 'spawner', rarity: 'common', theme: 'qa', uses: null, sprite: 's_crime',
            spawner: { spawns: [{ typeId: QA_CS.WEAK, weight: 1 }], allowance: 1, intervalMs: 2000, upkeep: [] }
        }
    });
}

/** A new QA hero at `level` in Melee, the roster cap raised for them. */
function qaHero(name, level, hp) {
    const ranks = GuildUpgradeManager.getRanks();
    ranks.roster_size = Math.max(ranks.roster_size || 0, (HeroManager.getAllHeroes() || []).length + 1);
    GuildUpgradeManager.recompute();
    const hero = generateHero({ name });
    hero.skills = { ...(hero.skills || {}), melee: { ...(hero.skills?.melee || {}), level, xp: xpForLevel(level) } };
    if (!HeroManager.addHero(hero)) return null;
    hero.hp = { ...hp };
    return hero;
}

/** The Bank holds at least `n` of `itemId`. */
function stock(itemId, n) {
    const have = InventoryManager.getItemCount(itemId);
    if (have < n) InventoryManager.addItem(itemId, n - have);
}

function place(typeId, aim) {
    const at = MatPlacement.findSpot(typeId, aim, { reach: 600 });
    const instance = at ? BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)) : null;
    return instance && Placement.placeTokenAt(instance, at)?.success ? instance : null;
}

let next = 0;
const aimFor = () => ({ x: 420 + (next++ % 5) * 180, y: 820 + Math.floor((next - 1) / 5 % 2) * 180 });

/**
 * One scene: its enemy on the mat, a QA hero with a Copper Sword and `dose` (a stack of 12 in the
 * Bank) sent at it. ⚠️ Changes the game, like Spawn Party.
 * @returns {{ok: boolean, error?: string}}
 */
function scene({ name, dose, at, hp = { current: 400, max: 400 } }) {
    register();
    for (const id of [QA_CS.SWORD, dose]) if (!getItem(id)) return { ok: false, error: `No ${id} in the content` };
    if (dose === QA_CS.ANTIVENOM && !getEffect(QA_CS.VENOM)) return { ok: false, error: `No ${QA_CS.VENOM} in the content` };
    const target = place(at, aimFor());
    if (!target) return { ok: false, error: 'No room on the mat for the QA enemy' };
    const hero = qaHero(name, 10, hp);
    if (!hero) return { ok: false, error: 'The roster would not take a QA hero' };
    for (const id of [QA_CS.SWORD, dose]) {
        stock(id, id === dose ? 12 : 1);
        if (EquipmentManager.equipItem(hero.id, id).success !== true) return { ok: false, error: `${name} would not take ${getItem(id)?.name || id}` };
    }
    TileModifiers.rebuildAll();
    const order = Orders.orderAt(hero.id, { x: target.x, y: target.y });
    if (!order?.success) return { ok: false, error: order?.reason || `${name} would not take their order` };
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'dev_combat_specials_scene' });
    return { ok: true };
}

export const setUpBerserkScene = () => scene({ name: 'QA Berserker', dose: QA_CS.RAGE, at: QA_CS.POST });
export const setUpEdgeScene = () => scene({ name: 'QA Flame Blade', dose: QA_CS.FLAME, at: QA_CS.GOLEM });
export const setUpVampiricScene = () => scene({ name: 'QA Leech', dose: QA_CS.BLOOD, at: QA_CS.SOFT, hp: { current: 200, max: 400 } });
export const setUpPickpocketScene = () => scene({ name: 'QA Pickpocket', dose: QA_CS.FINGERS, at: QA_CS.HOARD });
export const setUpBountyScene = () => scene({ name: 'QA Bounty Hunter', dose: QA_CS.BOUNTY, at: QA_CS.CAMP });
export const setUpAntivenomScene = () => scene({ name: 'QA Warded', dose: QA_CS.ANTIVENOM, at: QA_CS.SPIDER });
