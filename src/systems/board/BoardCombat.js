// combat on the board

import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS } from './boardEvents.js';
import { enemyProfileOf, isEnemyDef } from '../../config/registries/enemyProfile.js';
import { ModifierAggregator } from '../effects/ModifierAggregator.js';
import { registerKinds } from '../effects/enemyKindEffects.js';
import * as LiveEffects from '../effects/LiveEffects.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { processCombat } from '../combat/CombatProcessor.js';
import * as CombatTricks from '../combat/CombatTricks.js';
import { applyDefeatPenalties } from '../combat/DefeatPenalties.js';
import * as Breakage from '../equipment/Breakage.js';
import * as HeroManager from '../hero/HeroManager.js';
import * as HeroEffects from '../hero/HeroEffects.js';
import { statementsOf } from '../effects/statements.js';
import * as BoardState from './BoardState.js';
import * as Charges from './Charges.js';
import * as CycleSavings from './CycleSavings.js';
import * as FightRoom from './FightRoom.js';
import * as FightReach from './FightReach.js';
import { momentSupplies } from '../../config/registries/triggerRegistry.js';
import { ROLE, opponentSeekerOf } from '../../config/registries/roleRegistry.js';
import { logger } from '../../utils/Logger.js';
import * as CombatFormulas from '../combat/CombatFormulas.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { ENEMY_REGEN } from '../../config/FormulaRegistry.js';
import { GameState } from '../../state/GameState.js';
import * as GameClock from '../core/GameClock.js';

/**
 * Combat on the board: an adapter, not an engine. The combat numbers, status effects, damage
 * resolution, the Wounded state and passive regen carry over unchanged; only the trigger differs: a
 * hero is dropped onto an enemy Token.
 *
 * `CombatProcessor.processCombat(fight, trait, delta)` operates on a rich fight object
 * (`fight.combat`, `fight.status`). A Token instance is deliberately light (typeId,
 * charges, elapsed). Rather than fatten every Token to satisfy a signature, this keeps one
 * ephemeral combat object per fought enemy Token, in a runtime-only map keyed by the enemy's
 * instance id. At most a handful exist at once.
 *
 * An enemy that steps aside keeps its fight: a fight is keyed by the enemy Token's instance id, and a
 * move keeps the id. One the player lifts does not: the board runner ends its fight, as the hero
 * walking away would (`BoardRunner`, the in-hand branch).
 *
 * Every enemy is one use: its kill takes it off the mat, and only its camp's clock brings another.
 *
 * An enemy's health lives on its Token (`fightHp`, {@link keepHp}), so it is saved, and a fight that
 * ends without a kill (the hero recalled, swapped, knocked out, the guild leaving the Region) leaves
 * the enemy as hurt as it was. Out of a fight it heals `ENEMY_REGEN` a second ({@link rest}), so a
 * misclick costs little but a hero must stay to win. Everything else of a fight (swing timers,
 * statuses) starts again.
 *
 * Production is the idle half; combat is the active half: there is no difficulty warning, no level
 * gate and no preview on an enemy Token. The player is expected to watch the first few fights of
 * any new enemy and judge whether their hero can sustain it. Leaving a hero in a fight they cannot
 * win means death, and death costs equipment.
 */

/** Ephemeral combat state, one per fought enemy, keyed by its instance id. Never saved. */
const fights = new Map();

/**
 * Mirror a fight's enemy health onto its Token, `fightHp: { current, heroId }`, so a save holds
 * it. Only while the enemy is hurt and still standing: a whole enemy saves nothing.
 * `heroId` stands only while the fight is live ({@link settleHp} takes it off when the fight ends):
 * a mark loaded with it is that hero's fight going on, already counted when it began.
 */
function keepHp(instance, hp, heroId) {
    if (hp.current > 0 && hp.current < hp.max) {
        const kept = instance.fightHp;
        if (kept && kept.heroId === heroId) kept.current = hp.current;
        else instance.fightHp = { current: hp.current, heroId };
    } else if (instance.fightHp) {
        delete instance.fightHp;
    }
}

/** A fight on this Token is over: its enemy keeps its health and starts resting from now. */
function settleHp(instance) {
    const kept = instance?.fightHp;
    if (!kept) return;
    if ('heroId' in kept) {
        delete kept.heroId;
        kept.restMs = 0;
    } else if (kept.restMs == null) {
        kept.restMs = 0;
    }
}

/** The health a new fight starts from: the Token's kept health, or null for a whole enemy. */
function keptHp(kept, max) {
    if (!kept) return null;
    const current = Number(kept.current);
    return Number.isFinite(current) && current > 0 && current < max ? current : null;
}

/** What one second of rest heals: a share of the enemy's max health, rounded up. */
function regenStep(max) {
    return Math.ceil(max * ENEMY_REGEN.shareOfMax);
}

/**
 * Out of a fight, a hurt enemy heals {@link regenStep} for every whole second of `ms` (carried
 * over between ticks in `restMs`, saved with it), until it is whole and its mark goes. Played by
 * the board's tick, so time away is caught up by the catch-up's own ticks; a Region's frozen board
 * is caught up as it comes back ({@link catchUpRegion}).
 */
function rest(instance, ms) {
    const kept = instance?.fightHp;
    if (!kept) return;
    if (kept.heroId != null) settleHp(instance);
    const max = enemyFor(instance)?.hp;
    const current = keptHp(kept, max);
    if (!(max > 0) || current == null) {
        delete instance.fightHp;
        return;
    }
    const total = (Number(kept.restMs) || 0) + Math.max(0, ms);
    const seconds = Math.floor(total / ENEMY_REGEN.intervalMs);
    if (seconds <= 0) {
        kept.restMs = total;
        return;
    }
    const next = Math.min(max, current + seconds * regenStep(max));
    if (next >= max) {
        delete instance.fightHp;
    } else {
        kept.current = next;
        kept.restMs = total - seconds * ENEMY_REGEN.intervalMs;
    }
    // `resting`: the fight window's heal line is for a fight, and this enemy is in none.
    EventBus.publish(BOARD_EVENTS.PROGRESS, {
        instanceId: instance.id,
        percent: Math.max(0, Math.min(100, (1 - next / max) * 100)),
        combat: true,
        resting: true,
        enemyHp: next,
        enemyMaxHp: max
    });
}

/**
 * An enemy Token's health as the player should see it, `{ current, max }`, or null for a Token that
 * is no enemy: its live fight's, else its kept health, else whole.
 */
export function enemyHealthOf(instance) {
    const max = enemyFor(instance)?.hp;
    if (!(max > 0)) return null;
    const fight = instance?.id ? fights.get(instance.id) : null;
    const hp = fight?.combat?.enemyHp;
    if (hp) return { current: Math.max(0, hp.current), max: hp.max };
    return { current: keptHp(instance.fightHp, max) ?? max, max };
}

/**
 * Whether this hero is able to fight anything at all: everyone can, barehanded as Melee
 * (`CombatFormulas.getHeroCombatStyle`).
 */
export function canFight(heroId) {
    return CombatFormulas.canHeroFight(HeroManager.getHero(heroId));
}

/** Whether a Token is something a hero can fight. */
export function isEnemyToken(instance) {
    return isEnemyDef(getTokenType(instance?.typeId));
}

/**
 * The creature a Token *is*.
 *
 * Built fresh from the Token each call rather than cached: it is cheap, wanted once per tick per
 * fighting tile, and an enemy re-authored in the CMS is correct on the next tick with nothing to
 * invalidate. Its kinds go on the fight's aggregator once, as the fight starts (`createFight`).
 */
function enemyFor(instance) {
    return enemyProfileOf(getTokenType(instance?.typeId));
}

/**
 * The card-shaped object the ported engine works on: only the fields `CombatProcessor`,
 * `CombatAttackProcessor` and `CombatResolutionProcessor` actually read. A kill's loot comes from the
 * Token's outputs (`LootSystem`).
 *
 * `enemy` is carried, not looked up: the fight holds the stat block built from the Token. Its drops
 * are not: `LootSystem` reads them off the Token at the kill.
 *
 * `enemyId` is the Token's id. It is what the Bestiary, the kill counts and the discovery
 * notifications key on.
 */
function createFight(instanceId, heroId, enemy) {
    const aggregator = new ModifierAggregator(`enemy_${instanceId}`);
    const effects = [];
    // Its kinds, the traits it always carries, for the whole fight (`enemyKindEffects.js`).
    registerKinds(aggregator, enemy.kindEffects);

    // Wired onto the stat block here as well as on every later tick, so that
    // `fight.enemy` is never the one profile in the game without them.
    enemy.aggregator = aggregator;
    enemy.effects = effects;

    return {
        id: `fight_${instanceId}`,
        /** The enemy Token this fight is against, also the fight's key. */
        instanceId,
        enemyId: enemy.id,
        enemy,
        /**
         * What makes an enemy an effect bearer.
         *
         * The list and the aggregator live on the FIGHT, not on the stat block: `enemyFor` derives
         * a fresh profile every tick on purpose, so an enemy re-authored in the CMS takes effect
         * immediately, and anything stored there would be thrown away next tick. Living on the
         * fight also gives them the right lifetime: a fight is dropped when the hero leaves, when a
         * different hero arrives, and on teardown, so a poison cannot survive a monster walking away
         * from it.
         */
        effects,
        aggregator,
        assignedHeroId: heroId,
        status: 'idle',
        combat: {
            enemyHp: { current: enemy.hp, max: enemy.hp },
            enemyTickProgress: 0,
            heroTickProcesses: {}
        }
    };
}

/**
 * The source id under which a fight's enemy lends the hero its numbers.
 *
 * Per enemy Token, so two heroes fighting two enemies never share an entry, and
 * so ending one fight cannot strip the other's.
 */
const fightSource = (instanceId) => `fight:${instanceId}`;

/**
 * An enemy's own rules, applied to the hero fighting it.
 *
 * An enemy is a Token, and a Token's rules are named library effects. Its combat-axis `Provides`
 * are registered onto the hero's aggregator for as long as the fight lasts, so an enemy authored
 * with `Provides -25 Type Resistance % on Crush` makes its hero softer, using numbers
 * `CombatFormulas` already reads.
 * Registered per fight and removed with it, so the debuff cannot outlive the creature that imposed
 * it.
 */
function applyEnemyCombatModifiers(instanceId, heroId) {
    const hero = HeroManager.getHero(heroId);
    if (!hero?.aggregator) return;

    const source = fightSource(instanceId);
    hero.aggregator.removeModifiersBySource(source);

    const def = getTokenType(BoardState.getTokenById(instanceId)?.typeId);
    for (const { type, value, category } of HeroEffects.combatContributions(statementsOf(def))) {
        hero.aggregator.addModifier({
            type, value, bucket: 'flat', source,
            ...(category ? { target: { category } } : {})
        });
    }
}

/** Take back whatever the fight against this enemy lent its hero: the enemy's own rules and the buildings' in reach. */
function clearEnemyCombatModifiers(instanceId) {
    const heroId = fights.get(instanceId)?.assignedHeroId;
    const hero = heroId ? HeroManager.getHero(heroId) : null;
    hero?.aggregator?.removeModifiersBySource(fightSource(instanceId));
    FightReach.takeBack(instanceId, hero);
}

/**
 * The bearer descriptor for a live fight's enemy.
 *
 * ⚠️ `self` is the enemy TOKEN (its instance id), not a person: the opposite of a hero's
 * descriptor, where `self` is `selfHeroId`. `selfFightId` says which of the two this is, so a
 * carried `Deals ... to this entity` on a monster hits the monster rather than whoever is working
 * it.
 */
function enemyBearer(instanceId, fight) {
    return {
        target: fight,
        name: fight.enemy?.name || fight.enemyId,
        roles: { self: instanceId, selfFightId: instanceId, selfHeroId: null, actor: null, source: null },
        suspended: () => false,
        notify: () => {}
    };
}

/**
 * Hand every live fight to the effects clock.
 *
 * Registered here rather than imported there so `LiveEffects` stays free of the
 * board — the same injection `fire` uses.
 */
LiveEffects.registerBearerSource(
    () => Array.from(fights, ([instanceId, fight]) => enemyBearer(instanceId, fight))
);

/** The bearer for the live fight against enemy Token `instanceId`, if any. */
export function enemyBearerOfToken(instanceId) {
    const fight = instanceId ? fights.get(instanceId) : null;
    return fight ? enemyBearer(instanceId, fight) : null;
}

/**
 * The fight a hero is in, found by HERO, never by place.
 *
 * `the enemy` is looked up here. Where the hero is recorded as standing does not enter into it: a
 * hero's flag and the Token they fight can differ, and a rule aimed at their enemy must not quietly
 * hit whatever stands where their flag is instead.
 *
 * At most one fight names a hero: `tickToken` ends any other on creation.
 */
export function fightOfHero(heroId) {
    if (!heroId) return null;
    for (const fight of fights.values()) {
        if (fight.assignedHeroId === heroId) return fight;
    }
    return null;
}

/** Whether a hero is in a fight. */
export function tradingBlows(heroId) {
    return !!fightOfHero(heroId);
}

/**
 * The fight a statement aimed at `the enemy` reaches, or null: what every verb resolves `opponent`
 * through.
 *
 * ⚠️ Only on a moment that supplies the role. The picker never offers the enemy elsewhere, and this
 * makes the runtime agree: a rule on a cycle moment reaches nobody even if its hero happens to be
 * mid-fight, rather than hitting a creature its sentence could not have meant. With no fight it
 * also reaches nobody, and never falls back to the hero.
 */
export function opponentFightOf(statement, roles) {
    if (!momentSupplies(statement?.when?.event, ROLE.OPPONENT)) return null;
    return fightOfHero(opponentSeekerOf(roles));
}

/** The same, as a `LiveEffects` bearer. */
export function opponentBearerOf(statement, roles) {
    const fight = opponentFightOf(statement, roles);
    return fight ? enemyBearer(fight.instanceId, fight) : null;
}

/** Drop the fight against enemy Token `instanceId`; its enemy keeps the health it had. */
export function endFight(instanceId) {
    if (!instanceId) return;
    settleHp(BoardState.getTokenById(instanceId));
    clearEnemyCombatModifiers(instanceId);
    const heroId = fights.get(instanceId)?.assignedHeroId;
    LiveEffects.endHeroFightEffects(heroId);
    if (heroId) CombatTricks.forgetFight(heroId);
    fights.delete(instanceId);
    standDown(heroId);
}

/**
 * A hero whose fight has ended without a win is no longer fighting: `RegenSystem` skips a hero
 * marked `'combat'`, so one left marked would never heal or eat again.
 * ⚠️ Only `'combat'` changes: a knock-out's `'wounded'` (set before its `endFight`) stays, and a
 * win has already set `'idle'`.
 */
function standDown(heroId) {
    const hero = heroId ? HeroManager.getHero(heroId) : null;
    if (hero?.status === 'combat' && !fightOfHero(heroId)) HeroManager.setHeroStatus(heroId, 'idle');
}

/**
 * End whatever fight `heroId` is in, now.
 *
 * Called by `Flags` whenever a hero lets go of an enemy (a recall, a defeat, a re-plant, moving
 * on). It has to be synchronous: waiting for the next tick would leave `fightOfHero` answering for
 * a hero already in the Dock, and a re-plant onto the same enemy would resume the old fight
 * (its swing timers, statuses and for-the-fight effects) instead of starting a new one.
 *
 * @returns {boolean} whether there was a fight to end
 */
export function endFightOfHero(heroId) {
    const fight = fightOfHero(heroId);
    if (!fight) return false;
    endFight(fight.instanceId);
    return true;
}

/** The live fight against enemy Token `instanceId`, or null. */
export function getFight(instanceId) {
    return (instanceId && fights.get(instanceId)) || null;
}

/** Drop every fight (on teardown, and in tests). */
export function clearAll() {
    // Hand every fight's borrowed numbers back before dropping them, or a teardown would leave an
    // enemy's debuff on a hero with no fight to explain it.
    for (const [instanceId, fight] of fights) {
        clearEnemyCombatModifiers(instanceId);
        LiveEffects.endHeroFightEffects(fight.assignedHeroId);
    }
    fights.clear();
    // Every hero, not only those just in a fight: a fight itself is never saved, so this also frees
    // a hero a save left marked as fighting (this runs on load).
    for (const hero of HeroManager.getAllHeroes() || []) standDown(hero.id);
}

/**
 * Advance combat on one enemy Token. Called from the board runner's tick for every enemy Token on
 * the mat.
 *
 * An enemy never starts a fight by itself: with no hero on it, it does nothing at all. Only the
 * player sends a hero at an enemy.
 */
export function tickToken(instance, delta, heroId) {
    const id = instance?.id;

    // A fight that stepped to open space began as its enemy got there, part-way through the last
    // tick (`FightRoom`), so its first tick runs that much longer. Taken whatever happens below, so
    // a leftover never waits for a later fight.
    const owed = id ? FightRoom.takeLeftover(id) : 0;

    // No hero: any fight is over, and the enemy rests. Asked before the stat block is built: most
    // enemies stand unfought and whole, and a block for each of them every tick was a measurable
    // share of the tick (`enemyFor` is pure).
    if (!heroId) {
        if (id && fights.has(id) && enemyFor(instance)) endFight(id);
        rest(instance, delta);
        return;
    }

    const enemy = enemyFor(instance);
    if (!enemy || !id) return;

    // A hero id with no hero record behind it cannot fight; the fight ends rather than reading
    // an absent hero.
    if (!canFight(heroId)) {
        if (fights.has(id)) endFight(id);
        rest(instance, delta);
        return;
    }

    // Keyed by the enemy's instance id, so a Token that was moved finds its own fight here with
    // nothing carried across.
    let fight = fights.get(id);
    let combatMs = delta;

    // ⚠️ Every fight is one-on-one, bosses and guardians included. A Token holds one claim, so a
    // second hero flagged at a busy enemy waits or works elsewhere (`Flags`) and never joins this
    // fight. A different hero here means the last one has let go, which ended their fight already;
    // should one still be found, it ends and the newcomer starts a clean duel at full HP.
    if (fight && fight.assignedHeroId !== heroId) {
        endFight(id);
        fight = null;
    }

    if (!fight) {
        // ⚠️ A hero already healing starts no fight. Their wounded status is what the defeat check
        // below reads, so a fight begun with one would resolve a second knock-out at once: the
        // banner, the food and drink share and the gear roll again, with nobody swinging.
        if (HeroManager.getHero(heroId)?.status === 'wounded') {
            rest(instance, delta);
            return;
        }
        // ⚠️ One fight per hero. A hero fighting somewhere else is no longer fighting there: end
        // that fight first, which also takes back the numbers its enemy lent the hero. Without this
        // two fights could name one hero and `fightOfHero` would have to guess.
        for (const [otherId, other] of [...fights]) {
            if (otherId !== id && other.assignedHeroId === heroId) endFight(otherId);
        }
        const kept = instance.fightHp;
        fight = createFight(id, heroId, enemy);
        const current = keptHp(kept, fight.combat.enemyHp.max);
        if (current != null) fight.combat.enemyHp.current = current;
        // A mark still naming this hero comes only from a load: its engagement below is the saved
        // fight going on, already counted when it began (`LoadoutMoments`).
        if (current != null && kept.heroId === heroId) fight.resumed = true;
        if (kept) delete kept.restMs;
        fights.set(id, fight);
        applyEnemyCombatModifiers(id, heroId);
        combatMs += owed;
    }

    fight.assignedHeroId = heroId;

    // ⚠️ The stat block is re-derived every tick and the aggregator is not, so they have to be
    // joined back up here. Without this line `heroBlow` reads a profile with no aggregator and an
    // enemy's carried resistances are silently zero, which looks exactly like the feature working.
    enemy.aggregator = fight.aggregator;
    enemy.effects = fight.effects;

    // The buildings in reach of the enemy lend their fight rules, from the fight's first tick and
    // again whenever the enemy's Token was rebuilt (`FightReach`).
    FightReach.refresh(fight);

    // A fight's first tick turns it from `idle` to `active`: that is its engagement. Read before and
    // compared after, rather than published from inside `CombatProcessor`, because that engine is a
    // port and board events are this adapter's job.
    const wasActive = fight.status === 'active';

    processCombat(fight, { enemy }, combatMs);

    // A rule inside the fight (a boss's move, a status) may have knocked the hero out, and the
    // defeat has already been resolved and this fight ended: resolving it again here would roll
    // the gear loss twice.
    if (fights.get(id) !== fight) return;

    const engaged = fight.status === 'active' && !wasActive;

    if (engaged) {
        // `LoadoutMoments.init` subscribes to `COMBAT_ENGAGED` and fires carried rules itself; it
        // is registered in EngineBootstrap after `TriggerSystem.init` so it still runs last.
        EventBus.publish(BOARD_EVENTS.COMBAT_ENGAGED, {
            instanceId: id,
            typeId: instance.typeId,
            heroId,
            ...(fight.resumed ? { resumed: true } : {})
        });
    }
    fight.resumed = false;

    // The ring tracks the CURRENT FIGHT: one kill is one cycle for every board system outside the
    // combat engine, so the same ring means the same thing whether the Token is a Forest or a Bear.
    const hp = fight.combat.enemyHp;
    if (hp) keepHp(instance, hp, heroId);
    if (hp?.max) {
        EventBus.publish(BOARD_EVENTS.PROGRESS, {
            instanceId: id,
            percent: Math.max(0, Math.min(100, (1 - hp.current / hp.max) * 100)),
            combat: true,
            enemyHp: hp.current,
            enemyMaxHp: hp.max
        });
    }

    // Defeat: the attack processor routes 0 HP through `handleHeroWounded`,
    // which sets the hero's status. Detect it and get them off the board.
    const hero = HeroManager.getHero(heroId);
    if (!hero || hero.status === 'wounded' || (hero.hp?.current ?? 1) <= 0) {
        resolveDefeat(instance, heroId);
        return;
    }

    if (fight.status === 'victory') {
        resolveVictory(instance, fight, enemy, heroId);
    }
}

/**
 * A kill.
 *
 * A kill is a cycle of its own kind, a combat cycle: it publishes `CYCLE_COMPLETE` marked `kill`,
 * with the loot it landed as `produced`, so On Neighbour Produces hears kill loot. A rule on a
 * work cycle does not hear it (On Neighbour's Cycle, the enemy's own On Cycle): a neighbour hears a
 * kill as On Neighbour's Kill. Nothing beside it wears for it, as nothing beside a craft does: help
 * is free. The enemy is used up by it.
 */
function resolveVictory(instance, fight, enemy, heroId) {
    const id = instance.id;

    // What either side had "for the fight" ends with the kill; the next enemy is a new fight.
    LiveEffects.endHeroFightEffects(heroId);
    LiveEffects.endFightEffects(enemyBearer(id, fight));

    // Every enemy is one use, whatever its type or a saved copy says (`tokenStartingUses`): the
    // kill spends it, and only its camp brings another.
    if (instance.usesRemaining !== 0) {
        instance.usesRemaining = 0;
        EventBus.publish(BOARD_EVENTS.TOKEN_CHARGES_CHANGED, {
            instanceId: id,
            delta: -1,
            remaining: 0,
            typeId: instance.typeId
        });
    }

    // ⚠️ Nothing beside the enemy pays for the kill: help is free (owner, 2026-10-24). Supports
    // never wear out, and a gathering node that helps spends its charges only on its own gathering.

    EventBus.publish(BOARD_EVENTS.CYCLE_COMPLETE, {
        instanceId: id,
        typeId: instance.typeId,
        heroId: heroId || null,
        failed: false,
        kill: true,
        produced: fight.produced || []
    });
    // The Token-type tally counts a kill as the enemy Token's cycle, as it counts a work cycle.
    const counts = GameState.state?.collection?.cyclesByTokenType;
    if (counts) counts[instance.typeId] = (counts[instance.typeId] || 0) + 1;
    // `heroId` and `typeId` ride along so a rule reacting to a fight ending can name the victor and
    // the creature, as `CYCLE_COMPLETE` (published just above from the same function) can.
    EventBus.publish(BOARD_EVENTS.COMBAT_RESOLVED, {
        instanceId: id, outcome: 'victory', heroId: heroId || null, typeId: instance.typeId
    });

    // The kill is the fight's cycle: the weapon swung may break now, never mid-fight. A broken one
    // ends the hero's order (`Flags`, on `GEAR_BROKE`), and with it this fight.
    Breakage.afterKill(heroId, instance);

    endFight(id);
    // ⚠️ A rule on the kill's cycle that spends a charge of its own may have taken the Token
    // already, announced: saying it again would count the depletion twice.
    if (BoardState.getTokenById(id) === instance) Charges.destroyToken(instance, { heroId: heroId || null });
}

/**
 * The hero lost.
 *
 * Death costs equipment: this is the only way gear ever leaves a hero.
 *
 * ⚠️ This is the one implementation of dying. Poison kills route here too, via
 * `resolveStatusDefeat` below, so `instance` may be null: a hero can be downed by a DoT while
 * sitting in the Dock, with no Token to tidy up.
 */
function resolveDefeat(instance, heroId) {
    // VALIANT (a shrine's blessing): a hero brought down in a fight it reaches flees instead, carried
    // home wounded as ever but losing nothing. Read at the enemy they fought, before the fight ends;
    // a hero downed out of a fight (a poison in the Dock) is Defeated as ever.
    const fight = fightOfHero(heroId);
    const fled = !!fight && CycleSavings.fleesDefeat(fight.instanceId, heroId);
    endFight(instance?.id);
    CombatTricks.forgetFight(heroId);

    const hero = HeroManager.getHero(heroId);
    if (hero && hero.status !== 'wounded') HeroManager.setHeroStatus(heroId, 'wounded');

    // Whatever the hero had for the fight (statuses, an elixir's effect) ends with it, even when the
    // Token they worked was not the enemy they fought.
    LiveEffects.endHeroFightEffects(heroId);
    const lost = fled ? [] : (applyDefeatPenalties(heroId) || []);

    // Off the board. Recovery is tracked on the HERO (`woundedRemainingMs`), never on the tile, so
    // the tile is immediately free for someone else and simply idles until re-staffed. A defeated
    // hero genuinely LEAVES, unlike one whose Token merely ran dry: they are carried home, and
    // their flag comes down with them.
    // `Flags.init` subscribes to the defeat event and furls the hero's flag; `EventBus.publish` is
    // synchronous, so the furl happens here, before the `TILE_CHANGED` / `COMBAT_RESOLVED`
    // publishes below.
    // The knock-out banner says who fell and what it cost from this one event (`fled`: Fled).
    EventBus.publish(BOARD_EVENTS.HERO_DEFEATED, { heroId, heroName: hero?.name || null, lost, ...(fled ? { fled: true } : {}) });
    if (instance) {
        instance.cycleElapsedMs = 0;
        EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: instance.id, typeId: instance.typeId });
        EventBus.publish(BOARD_EVENTS.COMBAT_RESOLVED, {
            instanceId: instance.id, outcome: fled ? 'fled' : 'defeat', heroId: heroId || null, typeId: instance.typeId || null
        });
    }
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'board_combat_defeat' });

    logger.info('BoardCombat', `Defeat against ${instance?.id ?? 'nothing'}: ${heroId}`);
}

/**
 * A hero dropped to 0 HP away from a fight: a damage-over-time effect killed them. One rule for
 * dying however it happens, so it cannot be dodged by dying to a DoT.
 *
 * Deliberately not a second death path. All it does is work out which Token the hero was working
 * and hand them to `resolveDefeat`, the same function an enemy Token uses, so the wound, the
 * cleanse, the gear roll and the trip home stay written once. A hero downed while off the board
 * passes a null Token, which `resolveDefeat` tolerates.
 *
 * Guarded against re-entry: an already-`wounded` hero is ignored, so a second status tick in the
 * same frame cannot roll their gear twice.
 */
export function resolveStatusDefeat(heroId) {
    const hero = HeroManager.getHero(heroId);
    if (!hero || hero.status === 'wounded') return;

    resolveDefeat(BoardState.getTokenById(BoardState.workTokenOf(heroId)), heroId);
}

/**
 * The guild has left Region `regionId`: its board, frozen, keeps each hurt enemy's health, its
 * fight ended, and the moment it was left (`leftAt`), so the rest it missed is played on return.
 */
function leaveRegion(regionId) {
    const tokens = regionId ? GameState.state?.atlas?.regions?.[regionId]?.board?.tokens : null;
    if (!tokens) return;
    const now = GameClock.now();
    for (const t of Object.values(tokens)) {
        if (!t?.fightHp) continue;
        settleHp(t);
        t.fightHp.leftAt = now;
    }
}

/**
 * A board has come in: each hurt enemy on it rests for the time since its Region was left. A frozen
 * Region otherwise does not tick, so without this its enemies would come back as hurt as they were.
 */
function catchUpRegion() {
    const now = GameClock.now();
    for (const t of BoardState.tokens()) {
        const kept = t.fightHp;
        if (!kept) continue;
        const away = Number.isFinite(kept.leftAt) ? Math.max(0, now - kept.leftAt) : 0;
        delete kept.leftAt;
        settleHp(t);
        rest(t, away);
    }
}

export function init() {
    // Ending a fight is handled by `tickToken` seeing no hero, and by `Flags` calling
    // `endFightOfHero` when a hero lets go, NOT by an event: `HERO_MOVED` on a recall names where
    // the hero WENT (the Dock), not the Token they left.
    // A fight is not saved, nor anything a hero had for one: only its enemy's health, on the Token,
    // which the first tick picks up (`tickToken`). The engagement it publishes puts the rest back.
    EventBus.subscribe(ENGINE_EVENTS.GAME_LOADED, () => {
        clearAll();
        for (const hero of HeroManager.getAllHeroes() || []) LiveEffects.endFightEffects(LiveEffects.heroBearer(hero));
    });
    EventBus.subscribe(ENGINE_EVENTS.BOARD_SWAPPED, ({ fromRegionId } = {}) => {
        // Every fight ends with the board, and what it noted on its hero with it. A load keeps them
        // (`GAME_LOADED` above): the fight it saved goes on.
        for (const hero of HeroManager.getAllHeroes() || []) CombatTricks.forgetFight(hero);
        clearAll();
        leaveRegion(fromRegionId);
        catchUpRegion();
    });

    // A rule's damage (a poison tick, a Deals) cannot call us directly: the verbs and the effect
    // clock import this file's neighbours, so importing back would be a static cycle. They announce
    // the death instead and this is the single subscriber that acts on it.
    EventBus.subscribe(ENGINE_EVENTS.HERO_DOWNED, ({ heroId }) => resolveStatusDefeat(heroId));

    // `LootSystem` lands a kill's loot inside the combat engine's victory, before `resolveVictory`
    // publishes the kill's cycle: what landed is kept on the fight for that cycle's `produced`.
    EventBus.subscribe(ENGINE_EVENTS.LOOT_GENERATED, ({ instanceId, drops } = {}) => {
        const fight = getFight(instanceId);
        if (fight) fight.produced = (drops || []).map(d => d.itemId);
    });

    logger.info('BoardCombat', 'Board combat ready');
}
