// what a hero's work doses give between cycles, where no dose effect is on them: the level gate, walking

import * as HeroManager from './HeroManager.js';
import * as HeroEffects from './HeroEffects.js';
import * as ConsumptionSystem from './ConsumptionSystem.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { EFFECTS, effectsVersion } from '../../config/registries/effectRegistry.js';
import { getGrid } from '../../config/registries/equipmentConstants.js';
import { ROLE } from '../../config/registries/roleRegistry.js';
import { isWorkMoment, workSkillOf } from '../core/consumableRule.js';
import { statementsFromEntry, strengthenStatement } from '../effects/effectLibrary.js';
import { KEYWORD, statementsOf } from '../effects/statements.js';
import { EFFECT_TYPES, TARGET_CATEGORIES } from '../effects/constants.js';
import { getGlobalAggregator } from '../effects/GuildModifiers.js';
import * as TileModifiers from '../board/TileModifiers.js';
import * as BoardState from '../board/BoardState.js';
import { toolNeedOf } from '../board/toolNeed.js';

/**
 * A dose's effect is on its hero only inside the cycle it was drunk for (`LoadoutMoments`), but the
 * level gate runs before a cycle starts and walking happens between cycles. This answers what a
 * hero's work doses give on one axis then, as a dose that still **stands**:
 *
 * - **Which**: every work dose the hero carries (a drink, a work potion, a scroll:
 *   `ConsumptionSystem.workDoseKindOf`) whose On Work Start rules fire for the skill (any skill, for
 *   walking), through the effects those rules put on the hero for certain (no other role, no chance
 *   under 100), at the rule's scale and, for a drink, its Strong Drink.
 * - **When it stands**: its dose has cycles left, or the Bank holds one so the next cycle start
 *   reads one. In a dose's last cycle (none left, none in the Bank) its effect is on the hero for
 *   that cycle and is read there as any live effect is, so the hero is not stopped mid-cycle.
 * - **Counted once**: a dose whose effect is on the hero at `at` is read as that live effect
 *   (`TileModifiers.resolveHeroAxis`), never again as standing.
 *
 * The total is the hero's own axis (gear, perks, the tool used at `at`, live effects bound to `at`'s
 * cycle, the guild's stars) with the standing doses added in the same buckets.
 *
 * `at`: the Token asked about. `undefined` counts every live effect; `null` (a Token not yet worked)
 * leaves out those bound to a cycle, which end before the hero could start another.
 *
 * ⚠️ Pure reads, no draw: a hero carrying none of it reads 0, and the callers skip a factor of 1.
 */

/** A work dose's rules, kept per item definition: walking asks every tick for every walking hero. */
const keptDoses = new WeakMap();

const NONE = Object.freeze({ kind: null, rules: Object.freeze([]), entries: Object.freeze([]), ids: Object.freeze([]) });

/**
 * Whether an Applies rule on a work moment puts its effect on the hero for certain: aimed at the
 * Token's worker or at the hero (`LoadoutMoments.fire`), at a chance of 100.
 */
function landsOnHero(statement) {
    const role = statement?.target?.role;
    if (role && role !== ROLE.ACTOR) return false;
    return (statement.payload?.chance ?? 100) >= 100;
}

function keepDose(itemId) {
    // The library entries it is built from, the item's own references and the ones its rules apply:
    // kept beside it, so an entry registered again rebuilds it, a dose or not.
    const ids = new Set((getItem(itemId)?.effects || []).map(r => (typeof r === 'string' ? r : r?.effectId)).filter(Boolean));
    const kind = ConsumptionSystem.workDoseKindOf(itemId);
    const rules = [];
    for (const statement of kind ? HeroEffects.itemStatements(itemId) : []) {
        if (statement?.keyword !== KEYWORD.APPLIES || !isWorkMoment(statement.when?.event)) continue;
        const effectId = statement.payload?.effectId;
        if (effectId) ids.add(effectId);
        const entry = effectId ? EFFECTS[effectId] : null;
        if (!entry || !landsOnHero(statement)) continue;
        const provides = statementsFromEntry(entry, { effectId, scale: statement.payload.scale })
            .filter(s => s?.keyword === KEYWORD.PROVIDES);
        if (provides.length) rules.push({ skill: workSkillOf(statement.when), effectId, entry, provides });
    }
    const list = [...ids];
    return { kind, rules, ids: list, entries: list.map(id => EFFECTS[id]) };
}

function doseOf(itemId) {
    const def = getItem(itemId);
    if (!def) return NONE;
    let kept = keptDoses.get(def);
    if (!kept || kept.ids.some((id, i) => EFFECTS[id] !== kept.entries[i])) {
        kept = keepDose(itemId);
        keptDoses.set(def, kept);
    }
    return kept;
}

/** Whether effect `effectId` is on `hero` and counts at `at` (`LiveEffects.liveStatements`' rule). */
function liveAt(hero, effectId, at) {
    for (const e of hero.effects || []) {
        if (e.effectId !== effectId) continue;
        if (at !== undefined && e.forCycle && e.forCycle !== true && e.forCycle !== at) continue;
        return true;
    }
    return false;
}

/** The statements of `type` `hero`'s standing work doses give for `skill` (null: any skill), not yet on them at `at`. */
function standingStatements(hero, type, skill, at) {
    const out = [];
    const seen = new Set();
    for (const itemId of getGrid(hero)) {
        if (!itemId || seen.has(itemId)) continue;
        seen.add(itemId);
        const dose = doseOf(itemId);
        if (!dose.rules.length) continue;
        let strength = null;
        let stands = null;
        for (const rule of dose.rules) {
            if (skill != null && rule.skill && rule.skill !== skill) continue;
            if (!rule.provides.some(s => s.payload?.type === type)) continue;
            if (liveAt(hero, rule.effectId, at)) continue;
            if (stands === null) stands = (Number(hero.drinkCycles?.[itemId]) || 0) > 0 || InventoryManager.hasItem(itemId, 1);
            if (!stands) break;
            if (strength === null) strength = ConsumptionSystem.doseStrength(dose.kind);
            for (const s of rule.provides) {
                if (s.payload?.type === type) out.push(strength === 1 ? s : strengthenStatement(s, strength));
            }
        }
    }
    return out;
}

/** The axis types a frozen statement list provides, kept by list (the loadout's and a tool's are kept lists). */
const providedTypes = new WeakMap();
function provides(statements, type) {
    if (!statements?.length) return false;
    let types = providedTypes.get(statements);
    if (!types) {
        types = new Set(statements.filter(s => s?.keyword === KEYWORD.PROVIDES).map(s => s.payload?.type));
        if (Object.isFrozen(statements)) providedTypes.set(statements, types);
    }
    return types.has(type);
}

/** The axis types some library entry provides, worked out again when the library changes. */
let libraryVersion = -1;
let libraryTypes = new Set();

/**
 * Whether any hero could hold `type` at all: a Guild Hall star gives it, or some library entry
 * provides it (a hero's gear, perks, tools, doses and live effects all read library entries). The
 * usual answer for a special no content carries, at the cost of one look.
 */
function anyoneMayHold(type) {
    if (getGlobalAggregator().hasType(type)) return true;
    if (libraryVersion !== effectsVersion()) {
        libraryVersion = effectsVersion();
        libraryTypes = new Set();
        for (const entry of Object.values(EFFECTS)) {
            for (const statement of statementsOf(entry)) if (statement?.keyword === KEYWORD.PROVIDES) libraryTypes.add(statement.payload?.type);
        }
    }
    return libraryTypes.has(type);
}

/** Whether anything but a standing dose could give `hero` some `type` at `at`: a cheap no for most heroes. */
function mayHold(hero, type, at) {
    if (getGlobalAggregator().hasType(type)) return true;
    if (hero.effects?.length) return true;
    if (provides(HeroEffects.loadoutStatements(hero), type)) return true;
    const need = at ? toolNeedOf(BoardState.getTokenById(at)) : null;
    return !!need && provides(HeroEffects.workToolStatements(hero, need), type);
}

/**
 * Everything hero `heroId` holds of `type` for `skill` (null: no skill) at Token `at`, standing work
 * doses included (see the module's note). 0 for nobody. Draws nothing.
 */
export function heldOf(heroId, type, skill = null, at = undefined) {
    if (!anyoneMayHold(type)) return 0;
    const hero = heroId ? HeroManager.getHero(heroId) : null;
    if (!hero) return 0;
    const standing = standingStatements(hero, type, skill, at);
    if (!standing.length && !mayHold(hero, type, at)) return 0;
    return TileModifiers.resolveHeroAxis(at, type, 0, skill || TARGET_CATEGORIES.ALL, heroId, standing);
}

/**
 * What hero `heroId` holds of `type` for `skill` at Token `at` right now, standing doses left out:
 * their gear, perks, the tool used there, the guild's stars and what is on them for that Token's
 * cycle. What a finished cycle reads (`board/LootSpecials.js`): the dose's effect is on for it, and a
 * dose that sat the cycle out gives it nothing. 0 for nobody. Draws nothing.
 */
export function heldAt(heroId, type, skill, at) {
    if (!anyoneMayHold(type)) return 0;
    const hero = heroId ? HeroManager.getHero(heroId) : null;
    if (!hero || !mayHold(hero, type, at)) return 0;
    return TileModifiers.resolveHeroAxis(at, type, 0, skill || TARGET_CATEGORIES.ALL, heroId);
}

/**
 * The levels hero `heroId` works `skill` tasks above their own at Token `at` (Overreach): never
 * below 0, and 0 with no skill. Read by the level gate only once the hero's own level falls short.
 */
export function overreachOf(heroId, skill, at = undefined) {
    if (!skill) return 0;
    return Math.max(0, heldOf(heroId, EFFECT_TYPES.OVERREACH, skill, at));
}

/** The slowest Swift Feet may make a walk, so a drawback never stops a hero where they stand. */
export const MIN_WALK_FACTOR = 0.1;

/**
 * What hero `heroId`'s plain walk is multiplied by (Swift Feet): 1 + its points / 100, so 200 walks
 * three times as fast; exactly 1 with none, which the caller skips.
 */
export function walkFactorOf(heroId) {
    const points = heldOf(heroId, EFFECT_TYPES.WALK_SPEED, null, undefined);
    if (!points) return 1;
    return Math.max(MIN_WALK_FACTOR, 1 + points / 100);
}
