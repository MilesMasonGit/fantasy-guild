// a building's fight rules, lent to the fights whose enemy stands in its reach

import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../../config/registries/enemyProfile.js';
import { FIGHT_SIDE } from '../effects/constants.js';
import { lentSide } from '../core/fightReachRule.js';
import * as BoardState from './BoardState.js';
import * as HeroManager from '../hero/HeroManager.js';
import { tokenAggregatorIfAny } from './TileModifiers.js';

/**
 * A building's `Provides` lands on every Token in its reach, an enemy's included (`TileModifiers`),
 * but a fight reads its numbers off the hero's aggregator and the fight's, never the enemy Token's.
 * So a fight copies the building rules its enemy's Token holds onto those two, by the side each
 * names (`core/fightReachRule.lentSide`): `hero` onto the hero fighting it, `enemy` onto the fight.
 * Every combat reader then counts them as it counts gear, kinds and lingering effects, in the same
 * buckets, with the fight's own limits.
 *
 * Only a rule from a Token (`fromTokenId`) that is not an enemy: a Guild Hall star aimed at Tokens
 * and Science's kind rules carry no Token, an enemy's own rules already reach its hero
 * (`BoardCombat.applyEnemyCombatModifiers`), and a neighbouring enemy's must not start to.
 *
 * ⚠️ Nothing reaching, nothing done: no source is made and no modifier added, so a fight with no
 * combat building in reach sums exactly what it summed before (the bench's work check). Draws no
 * random number.
 */

/** The source a fight's borrowed building rules are registered under, on the hero's and the fight's aggregators. */
export const reachSource = (instanceId) => `reach:${instanceId}`;

/**
 * What each live fight last copied from: the enemy Token's aggregator and its version, and the
 * hero's aggregator. Keyed by the fight itself, so it goes with it and nothing is added to it.
 * @type {WeakMap<object, {agg: object|null, version: number|null, heroAgg: object|null}>}
 */
const copied = new WeakMap();

/** Whether a Token-borne modifier comes from a Token on the mat that is not an enemy. */
function fromBuilding(mod) {
    const from = mod?.fromTokenId;
    if (!from) return false;
    const typeId = BoardState.getTokenById(from)?.typeId;
    return !!typeId && !isEnemyDef(getTokenType(typeId));
}

/**
 * Bring a live fight's borrowed building rules up to date: copied as it starts, and again on any
 * tick where its enemy Token's aggregator was rebuilt (a building placed, demolished, unpaid, or the
 * enemy stepping out of reach) or the hero's aggregator was replaced. Otherwise one map read and
 * three compares.
 */
export function refresh(fight) {
    if (!fight?.instanceId) return;
    const heroAgg = HeroManager.getHero(fight.assignedHeroId)?.aggregator || null;
    const agg = tokenAggregatorIfAny(fight.instanceId);
    const version = agg ? agg.version : null;
    const last = copied.get(fight);
    if (last && last.agg === agg && last.version === version && last.heroAgg === heroAgg) return;
    copied.set(fight, { agg, version, heroAgg });

    const source = reachSource(fight.instanceId);
    heroAgg?.removeModifiersBySource(source);
    fight.aggregator?.removeModifiersBySource(source);
    if (!agg) return;
    for (const mods of agg.modifiers.values()) {
        for (const mod of mods) {
            const side = lentSide(mod);
            if (!side || !fromBuilding(mod)) continue;
            const to = side === FIGHT_SIDE.HERO ? heroAgg : fight.aggregator;
            to?.addModifier({ ...mod, source });
        }
    }
}

/** Take back what a fight against enemy Token `instanceId` lent its hero (the fight's own aggregator goes with it). */
export function takeBack(instanceId, hero) {
    hero?.aggregator?.removeModifiersBySource(reachSource(instanceId));
}
