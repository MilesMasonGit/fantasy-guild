import { ModifierAggregator } from '../../effects/ModifierAggregator.js';
import { calculateHeroLevel } from '../HeroGenerator.js';
import { heroMaxHpFromSkills } from '../../combat/CombatFormulas.js';
import { GameState } from '../../../state/GameState.js';
import { createEmptyEquipment } from '../../../config/registries/equipmentConstants.js';
import { normaliseHeldCopies } from '../../equipment/heldCopies.js';
import { HERO_SKILL_IDS } from '../../../config/registries/skillRegistry.js';
import { xpForLevel } from '../../../utils/XPCurve.js';
import { hasFixedSkills, isSummoned } from '../summoned.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { isSummonType, summonSkillSheet } from '../../../config/registries/summonRules.js';
import { summonLook } from '../../../config/registries/summonLook.js';

/**
 * Hero Rehydration: Restores Logic (Aggregator) and Display data.
 */

/**
 * Bring a hero's sheet to today's shape, as every load and every new hero does: every skill in the
 * registry held, at level 1 where the hero has none, the levels already held kept. A worker whose
 * skills are fixed (`summoned.hasFixedSkills`) is left alone: its sheet is its own.
 *
 * @returns {{ added: string[] }} skill ids
 */
export function settleSkillSheet(hero) {
    const result = { added: [] };
    if (!hero || hasFixedSkills(hero)) return result;
    if (!hero.skills || typeof hero.skills !== 'object') hero.skills = {};
    for (const skillId of HERO_SKILL_IDS) {
        if (hero.skills[skillId]) continue;
        hero.skills[skillId] = { xp: xpForLevel(1), level: 1 };
        result.added.push(skillId);
    }
    return result;
}

export function rehydrateHero(hero) {
    if (!hero) return;

    hero.aggregator = new ModifierAggregator(hero.id);

    if (isSummoned(hero)) hero.className = 'Summoned';
    else delete hero.className;
    hero.traitName = '';
    // A Summoned worker is drawn as its kind is now: a summon sprite dropped in since it was called wins.
    summonArtFromContent(hero);
    if (!hero.spriteId) hero.spriteId = 'hn_recruit_por';
    if (!hero.icon) hero.icon = 'hn_recruit_icon_por';

    // Every skill on the sheet. Runs before the derived stats.
    settleSkillSheet(hero);
    // A Summoned worker holds its kind's skills at their fixed levels, as the content says now.
    summonSheetFromContent(hero);

    updateHeroFromSkills(hero);

    hero.level = calculateHeroLevel(hero.skills);
    updateHeroMaxHp(hero);

    // ⚠️ Statuses ride on `effects` and end with their fight, so whatever an older save holds here
    // (a Poison that outlasted its fight) is dropped. The empty list stays so a hero record keeps
    // its shape (the bench fingerprints it).
    hero.statuses = [];

    // The loadout grid at exactly GRID_SLOT_COUNT slots, padded or cut in place so each item keeps
    // its index (re-packing it to the front would move a saved loadout on every load). A hero with
    // no loadout (a Summoned worker's record) gets an empty grid.
    const equipment = createEmptyEquipment();
    if (Array.isArray(hero.equipment)) {
        hero.equipment.slice(0, equipment.length)
            .forEach((itemId, i) => { equipment[i] = itemId || null; });
    } else {
        delete hero.heldCopies;
    }
    hero.equipment = equipment;
    normaliseHeldCopies(hero);

    // UI change counter.
    hero._rev = (hero._rev || 0) + 1;

    return hero;
}

/** A Summoned worker's figure and icon: its kind's art ({@link summonLook}), or none (the default fills it). */
function summonArtFromContent(hero) {
    if (!isSummoned(hero)) return;
    const def = getTokenType(hero.summon.typeId);
    if (!isSummonType(def)) return;
    const art = summonLook(def, getTokenType)?.sprite || null;
    hero.spriteId = art;
    hero.icon = art;
}

/**
 * A Summoned worker's skills, read again from its kind (`summonRules.summonSkillSheet`), so a level
 * the CMS changes reaches the ones already called. Kept as saved when its kind is gone from the data.
 */
function summonSheetFromContent(hero) {
    if (!isSummoned(hero)) return;
    const def = getTokenType(hero.summon.typeId);
    if (isSummonType(def)) hero.skills = summonSkillSheet(def);
}

/**
 * Recompute max HP from the hero's best combat skill.
 * Raising max keeps current HP as-is (level-ups grant headroom, not a heal);
 * lowering max clamps current down to it.
 */
function updateHeroMaxHp(hero) {
    if (!hero || !hero.skills) return;
    const maxHp = heroMaxHpFromSkills(hero.skills);
    if (!hero.hp) hero.hp = { current: maxHp, max: maxHp };
    hero.hp.max = maxHp;
    hero.hp.current = Math.min(hero.hp.current, maxHp);
}

/** Max HP and hero level, both derived from skills. A skill level adds no work speed. */
export function updateHeroFromSkills(heroOrId) {
    const hero = typeof heroOrId === 'string' ? lookupHeroById(heroOrId) : heroOrId;
    if (!hero || !hero.aggregator) return;

    updateHeroMaxHp(hero);
    hero.level = calculateHeroLevel(hero.skills);
}

/**
 * Internal: Lookup helper that doesn't cause circular dependency with HeroLookup.js
 */
function lookupHeroById(heroId) {
    return GameState.heroes.find(h => h.id === heroId) || null;
}

