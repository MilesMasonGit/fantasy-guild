// a fighter's swing, landed hit, a hit landing on it and falling health running the rules that wait on them

import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { FIGHT_MOMENT, everyOf, healthBelowOf, getTriggerEvent } from '../../config/registries/triggerRegistry.js';
import { ROLE } from '../../config/registries/roleRegistry.js';
import { effectName } from '../../config/registries/effectRegistry.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { isSpentCategory } from '../core/consumableRule.js';
import { KEYWORD, statementsOf, rolledToFire } from '../effects/statements.js';
import * as LiveEffects from '../effects/LiveEffects.js';
import { kindRules } from '../effects/enemyKindEffects.js';
import * as HeroManager from '../hero/HeroManager.js';
import * as HeroEffects from '../hero/HeroEffects.js';
import * as BoardCombat from './BoardCombat.js';
import * as EquipmentManager from '../equipment/EquipmentManager.js';
import * as StatusApplication from './StatusApplication.js';
import * as DealDamage from './DealDamage.js';
import * as EffectActions from './EffectActions.js';
import * as EffectFeedback from './EffectFeedback.js';
import * as CycleSavings from './CycleSavings.js';
import * as BoardState from './BoardState.js';
import { paidTestFor } from './BlockUpkeep.js';
import { SIDE, MOVE_LANDS, setFightMomentRunner, talliesOf } from '../combat/FightHooks.js';

/**
 * The fight moments (`FIGHT_MOMENT`: On Swing, On Hit, When Struck, On Health Below), run for one
 * side of a fight when the combat engine says so (`combat/FightHooks.js`).
 *
 * A side's rules: an enemy's are its Token's own rules and its kinds' (its passives), any lingering
 * effect on it, then the effect of the move its swing makes; a hero's are their items', the arrow being shot
 * and their lingering effects'. In that order, each in authored order, so the random numbers a chance
 * draws come out the same in a catch-up as live: an Applies chance as it lands, a Deals chance
 * (`rolledToFire`) just before it acts.
 *
 * Not routed through `TriggerSystem`: a fight moment spends no Token charge and has no cooldown
 * (its own count is its rhythm), and its roles are the two fighters: `itself` is the side carrying
 * the rule, `the hero` the hero, `the enemy` the creature.
 *
 * A hero's rule carried by food, a drink or a potion uses one up each time it acts, as a carried rule
 * does on any other moment (`CycleSavings.payItemRule`, so Preservation may keep it); worn gear is
 * never used up. An arrow's rules are spent with the shot, not here.
 *
 * Four verbs act here: Applies, Deals, Heals and Removes. Anything else on a fight moment is inert.
 */

/**
 * The enemy Token's own rules that are on: one whose upkeep the Bank has not paid is off until stock
 * returns, as it is on any Token.
 */
function enemyTokenRules(fight) {
    const own = statementsOf(getTokenType(fight.enemyId));
    const isPaid = paidTestFor(BoardState.getTokenById(fight.instanceId));
    return isPaid ? own.filter(isPaid) : own;
}

/** Every rule one side of a fight carries, in the order they run. */
function rulesOf(fight, side) {
    if (side === SIDE.ENEMY) {
        return [
            ...enemyTokenRules(fight),
            ...kindRules(fight.enemy?.kindEffects),
            ...LiveEffects.liveStatements(fight),
            ...moveStatements(fight)
        ];
    }
    const hero = HeroManager.getHero(fight.assignedHeroId);
    if (!hero) return [];
    return [...HeroEffects.loadoutStatements(hero), ...arrowStatements(fight), ...LiveEffects.liveStatements(hero)];
}

/**
 * The rules of the arrow the hero's swing shoots (`talliesOf(fight).arrowId`, set for the swing by
 * the combat engine): an arrow carried lends nothing, and its moment rules count on its own shot
 * ("On Hit: applies Sunder to the enemy" on a bodkin), even when that shot spent the last one.
 */
function arrowStatements(fight) {
    const arrowId = talliesOf(fight).arrowId;
    if (!arrowId) return [];
    return HeroEffects.itemStatements(arrowId).filter(s => s?.when?.event);
}

/**
 * The effect of the move the enemy's swing makes (`talliesOf(fight).move`, set for the swing by the
 * combat engine), as one Applies on the moment it lands: on itself as the move is made, hit or miss
 * (before the roll, so a heavy strike counts); on the hero only with the attack that lands, a hit that
 * leaves them standing or, for a move that does not hit, its accuracy roll (`MOVE_LANDS`, run in
 * place of the hit: `moment` says when it runs, `when` still reads as a hit, so the hero is the
 * one it names). No chance of its own (so no draw), and says nothing over the enemy: the move's name
 * is said with its swing.
 *
 * "For one attack" lasts through the next attack on its bearer: on itself, the hero's next swing; on
 * the hero, the enemy's next swing after this one.
 */
const MOVE_STATEMENT_ID = 'enemy_move';

function moveStatements(fight) {
    const tallies = talliesOf(fight);
    const move = tallies.move;
    if (!move?.effectId) return [];
    const onSelf = move.target === 'self';
    const lifetime = move.lasts === 'swing' ? { forSwing: true }
        : move.lasts === 'attack' ? { forAttack: (onSelf ? tallies.swings.hero : tallies.swings.enemy) + 1 }
            : { forFight: true };
    return [{
        id: MOVE_STATEMENT_ID,
        keyword: KEYWORD.APPLIES,
        when: { event: onSelf ? FIGHT_MOMENT.SWING : FIGHT_MOMENT.HIT, scope: 'self' },
        moment: onSelf ? FIGHT_MOMENT.SWING : move.hits ? FIGHT_MOMENT.HIT : MOVE_LANDS,
        target: { role: onSelf ? ROLE.OPPONENT : ROLE.ACTOR },
        payload: { effectId: move.effectId, chance: 100, ...lifetime }
    }];
}

/**
 * What a rule that acted is called over the enemy Token. An enemy's own rule landing an effect (its
 * passive: Enrage below half health) is called by the effect it lands, not by the effect holding its
 * rules ("Wolf Alpha Moves"); any other rule keeps its holder's name, a hero's gear rule its item's.
 */
function announced(statement, side) {
    if (side !== SIDE.ENEMY || statement.keyword !== KEYWORD.APPLIES) return statement;
    const effectId = statement.payload?.effectId;
    return effectId ? { ...statement, effectTitle: effectName(effectId) } : statement;
}

/** Who a side's rules name. */
function rolesOf(fight, side) {
    const heroId = fight.assignedHeroId;
    return side === SIDE.ENEMY
        ? { self: fight.instanceId, selfFightId: fight.instanceId, selfHeroId: null, actor: heroId, source: null }
        : { self: fight.instanceId, selfHeroId: heroId, actor: heroId, source: null };
}

/** A side's health as a percentage of its most, or 100 when it has none to read. */
function healthShare(fight, side) {
    if (side === SIDE.ENEMY) {
        const hp = fight.combat?.enemyHp;
        return hp?.max ? (hp.current / hp.max) * 100 : 100;
    }
    const hp = HeroManager.getHero(fight.assignedHeroId)?.hp;
    return hp?.max ? (hp.current / hp.max) * 100 : 100;
}

/**
 * Whether a rule waiting on this moment fires now: a hero's every Nth swing or hit (a moment with no
 * count, When Struck, every time), or the first time this fight that its side's health (`share`, read
 * once for the whole moment) is below its share.
 * An enemy's swing and hit rules fire on every one, whatever `every` they carry: an enemy's attacks
 * are its moves, picked by weight, with no every-Nth timing (the content audit names a stray count).
 * ⚠️ A health rule is marked as fired the moment its share is crossed, whatever it then does: once
 * per fight is once.
 */
function fires(statement, fight, side, momentId, count, share) {
    const when = statement.when;
    if (momentId === FIGHT_MOMENT.HP_BELOW) {
        if (!(share < healthBelowOf(when))) return false;
        const fired = talliesOf(fight).healthFired;
        const key = `${side}:${statement.sourceEffectId || ''}:${statement.id}`;
        if (fired[key]) return false;
        fired[key] = true;
        return true;
    }
    const every = side === SIDE.HERO && getTriggerEvent(momentId)?.countNoun ? everyOf(when) : 1;
    return count > 0 && count % every === 0;
}

/**
 * The part of a loadout rule that is paid for in items: the statement narrowed to the sources that
 * are spent from the Bank (food, drinks, potions), or null when none is, so gear is never touched
 * even where a spare copy sits in the Bank.
 */
function spentPart(statement, loadout) {
    if (!loadout?.has(statement)) return null;
    const spent = (statement.sourceItemIds || []).filter(id => isSpentCategory(getItem(id)?.equipSlot));
    return spent.length ? { ...statement, sourceItemIds: spent } : null;
}

/** Run one rule. @returns {boolean} whether it did anything */
function act(statement, roles, fight) {
    switch (statement.keyword) {
        case KEYWORD.APPLIES:
            // No role: the filter and reach, measured from the enemy Token (a boss's howl).
            return statement.target?.role
                ? StatusApplication.applyToRole(statement, roles) > 0
                : StatusApplication.applyToNeighbours(fight.instanceId, statement) > 0;
        case KEYWORD.DEALS:
            return DealDamage.deal(statement, roles) > 0;
        case KEYWORD.HEALS:
            return EffectActions.heal(statement, roles) > 0;
        case KEYWORD.REMOVES:
            return EffectActions.remove(statement, roles) > 0;
        default:
            return false;
    }
}

/**
 * Run the rules waiting on `momentId` for `side` of `fight`.
 * @param {number} count the swing or hit's number in this fight (for When Struck, the striker's hit
 * number; 0 for health)
 * @returns {number} how many rules did something
 */
export function run(fight, side, momentId, count = 0) {
    if (!fight?.combat) return 0;
    const roles = rolesOf(fight, side);
    // ⚠️ Read once: every rule on this moment sees the health that set it off, so a heal earlier in
    // the list cannot lift the boss back over the share before its armour rule is read.
    const share = momentId === FIGHT_MOMENT.HP_BELOW ? healthShare(fight, side) : 100;
    const hero = side === SIDE.HERO ? HeroManager.getHero(fight.assignedHeroId) : null;
    const loadout = hero ? new Set(HeroEffects.loadoutStatements(hero)) : null;
    let acted = 0;
    for (const statement of rulesOf(fight, side)) {
        if ((statement?.moment ?? statement?.when?.event) !== momentId) continue;
        const spent = spentPart(statement, loadout);
        // The rule does not fire on credit: nothing left to use up, no firing (and no mark made).
        if (spent && !HeroEffects.canPayLoadoutCost(spent)) continue;
        if (!fires(statement, fight, side, momentId, count, share)) continue;
        if (!rolledToFire(statement)) continue;
        if (!act(statement, roles, fight)) continue;
        if (spent) CycleSavings.payItemRule(fight.instanceId, spent);
        // A move's own name was said with its swing.
        if (statement.id !== MOVE_STATEMENT_ID) EffectFeedback.announce(fight.instanceId, announced(statement, side));
        acted += 1;
    }
    return acted;
}

/**
 * Wire the combat engine's fight moments to this module, and tell the effect clock who is fighting
 * (a status lands only on a fighter) and the loadout who is trading blows (no gear changes then).
 * Idempotent; `TriggerSystem.init` calls it.
 */
export function init() {
    setFightMomentRunner(run);
    LiveEffects.setFightCheck((heroId) => !!BoardCombat.fightOfHero(heroId));
    EquipmentManager.setFightCheck(BoardCombat.tradingBlows);
}
