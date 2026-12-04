// the `Deals` verb

import { EventBus } from '../core/EventBus.js';
import { ROLE } from '../../config/registries/roleRegistry.js';
import { resolveMagnitude } from '../../config/registries/magnitudeRegistry.js';
import { logger } from '../../utils/Logger.js';
import * as HeroManager from '../hero/HeroManager.js';
import * as BoardState from './BoardState.js';
import * as BoardCombat from './BoardCombat.js';
import { countMatches } from './EffectActions.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { heroTypeResistance, enemyTypeResistance, typeFactor, berserkTakenFactor, DAMAGE_SOURCE } from '../combat/CombatFormulas.js';
import { STATUS_DAMAGE_TYPES } from '../../config/registries/damageTypes.js';
import { roundByChance } from '../../utils/RNG.js';

/**
 * Deals damage to a person.
 *
 * One Thorns works on a berry bush and on a monster: `BoardRunner` (a hero finishes harvesting) and
 * `BoardCombat` (a hero wins a fight) publish the same event with the same payload, so `actor`
 * resolves to the hero either way and this module cannot tell the difference.
 *
 * A rule's damage is untyped and lands whole (flat armour is gone), except a status that hurts in a
 * damage type ({@link STATUS_DAMAGE_TYPES}): the bearer's resistance to that type cuts it, as it cuts
 * a hit (`CombatFormulas.typeFactor`).
 *
 * ⚠️ The amount is made whole by chance, as a swing is (`RNG.roundByChance`): one `Math.random()`
 * only when it has a fraction, drawn here in the tick's own order, so a catch-up replays it.
 *
 * ⚠️ Killing a hero announces; it never resolves the death itself. Dying has exactly ONE
 * implementation, `BoardCombat.resolveDefeat`; a lethal blow here publishes `hero_downed` and
 * `BoardCombat` owns the response. There must never be a second subscriber that also kills: that
 * branch was once a no-op and a poisoned hero worked on at 0 HP. This module imports `BoardCombat`
 * (for `isEnemyToken`/`getFight`); that is not a cycle as long as `BoardCombat` does not import
 * back.
 */

/** The entity a role points at, as something damage can be applied to. */
function targetOf(role, roles, statement) {
    // `the enemy` is found by hero, never by tile. No fight, or a moment that does not supply the
    // role, reaches nobody; it never falls through to the occupant rule below, which would hit the
    // hero.
    if (role === ROLE.OPPONENT) {
        const fight = BoardCombat.opponentFightOf(statement, roles);
        return fight?.combat?.enemyHp ? enemyTarget(fight) : null;
    }

    if (role === ROLE.ACTOR) {
        const heroId = roles?.actor;
        return heroId ? heroTarget(heroId) : null;
    }

    // ⚠️ `self` may be a HERO rather than a Token: a live effect sits on a person, so a Poison
    // saying deal 2 damage to this entity means the person carrying it.
    if (role === ROLE.SELF && roles?.selfHeroId) return heroTarget(roles.selfHeroId);

    // ⚠️ ...and `self` may be a live ENEMY, for the same reason: a Poison on a monster must mean
    // the monster, not the hero fighting it, which the occupant rule below would otherwise resolve
    // it to.
    if (role === ROLE.SELF && roles?.selfFightId != null) {
        const fight = BoardCombat.getFight(roles.selfFightId);
        return fight?.combat?.enemyHp ? enemyTarget(fight) : null;
    }

    // Otherwise both are Tokens, by instance id. Whoever works it takes it: the hero if one is
    // present, otherwise the live enemy, the same occupant rule `StatusApplication` resolves by.
    const id = role === ROLE.SOURCE ? roles?.source : roles?.self;
    if (id == null) return null;

    const heroId = BoardState.workerOf(id);
    if (heroId) return heroTarget(heroId);

    const instance = BoardState.getTokenById(id);
    if (!instance || !BoardCombat.isEnemyToken(instance)) return null;
    const fight = BoardCombat.getFight(id);
    // Only a fight in progress: an enemy nobody has engaged has no HP bar to
    // take damage off, and inventing one would make a hit that lands on nothing.
    if (!fight?.combat?.enemyHp) return null;
    return enemyTarget(fight);
}

function heroTarget(heroId) {
    return {
        kind: 'hero',
        apply(amount, type) {
            const hero = HeroManager.getHero(heroId);
            if (!hero) return 0;

            const cut = type ? typeFactor(0, heroTypeResistance(hero, type)) : 1;
            // A rule's damage (a status's tick too) is no hit: Berserk doubles it only when the
            // owner's choice says every damage taken.
            const berserk = berserkTakenFactor(hero, DAMAGE_SOURCE.RULE);
            const dealt = roundByChance(berserk !== 1 ? amount * cut * berserk : amount * cut);
            if (dealt <= 0) return 0;

            HeroManager.modifyHeroHp(heroId, -dealt);

            if (hero.hp.current <= 0) {
                // Announced, never resolved here — see the note at the top.
                logger.info('DealDamage', `${hero.name} was downed by an effect`);
                EventBus.publish(ENGINE_EVENTS.HERO_DOWNED, { heroId, cause: 'effect' });
            }
            return dealt;
        }
    };
}

function enemyTarget(fight) {
    return {
        kind: 'enemy',
        apply(amount, type) {
            const cut = type ? typeFactor(0, enemyTypeResistance(fight.enemy, type)) : 1;
            const dealt = roundByChance(amount * cut);
            if (dealt <= 0) return 0;
            const hp = fight.combat.enemyHp;
            hp.current = Math.max(0, hp.current - dealt);
            return dealt;
        }
    };
}

/**
 * Run one `Deals` statement.
 *
 * @param {object} statement the expanded statement
 * @param {{self: string, actor: string|null, source: string|null}} roles instance ids
 * @returns {number} damage actually dealt, after mitigation
 */
export function deal(statement, roles) {
    const payload = statement?.payload || {};

    // The magnitude may be computed: a flat number, a percentage of a named stat, or a count of
    // whatever the second selector matched. Resolved here so every entity a stat could name is
    // already in hand.
    const amount = resolveMagnitude(payload, {
        actorHero: roles?.actor ? HeroManager.getHero(roles.actor) : null,
        selfInstance: roles?.self != null ? BoardState.getTokenById(roles.self) : null
    }, countMatches(statement, roles));

    if (!Number.isFinite(amount) || amount <= 0) return 0;

    // ⚠️ A role the moment did not supply reaches nobody: an unstaffed passive generator completes
    // cycles with no hero, so a Thorns on one hurts nothing. That is the same honest nothing an
    // unmatched filter returns, not a failure.
    const target = targetOf(statement?.target?.role || ROLE.ACTOR, roles, statement);
    if (!target) return 0;

    return target.apply(amount, STATUS_DAMAGE_TYPES[statement?.sourceEffectId] || null);
}
