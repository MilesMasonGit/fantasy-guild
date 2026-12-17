// can this Token run for this hero?

import { ALERT } from './boardEvents.js';
import * as RecipeResolver from './RecipeResolver.js';
import { RECIPE } from './RecipeResolver.js';
import * as InputCost from './InputCost.js';
import * as Charges from './Charges.js';
import * as Respawn from './Respawn.js';
import * as Fields from './Fields.js';
import { isGrowing } from './plantingState.js';
import * as Fishing from './Fishing.js';
import * as Shrines from './Shrines.js';
import * as Laboratories from './Laboratories.js';
import * as Demolition from './Demolition.js';
import * as SiteRules from './SiteRules.js';
import * as SkillSystem from '../hero/SkillSystem.js';
import * as HeroTools from '../equipment/HeroTools.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../../config/registries/enemyProfile.js';
import * as Ammo from '../combat/Ammo.js';
import { toolNeedOf } from './toolNeed.js';
import { workConfigOf, LANE } from './StationRecipe.js';
import * as SecondRecipe from './SecondRecipe.js';
import { overreachOf } from '../hero/doseSpecials.js';

/**
 * One answer to why a Token can't run, shared by the board runner (while a hero works a Token) and
 * `Flags` (while a flag chooses which Token to work). The two must agree or heroes get sent to
 * Tokens that then sit stuck; `WorkCheck.test.js` pins it.
 *
 * ⚠️ Pure: it never publishes, never charges. The runner keeps the side
 * effects (the alert mark, `TILE_EVENT_ALERT`) because they describe a hero
 * actually standing there; a flag merely considering a Token must not raise them.
 */

/** Reasons a player can fix from the board: these keep a red badge. */
export const FIXABLE = new Set([
    ALERT.INPUTS, ALERT.CHARGES, ALERT.NO_RECIPE, ALERT.CHOOSE_BUILD, ALERT.CHOOSE_RECIPE, ALERT.BUILD_SITE,
    ALERT.CHOOSE_CAMP, ALERT.GUARDED, ALERT.CHOOSE_NODE, ALERT.NODE_MASTERED
]);

/** The hero's own gates: a hero stopped by one lets go of the Token at once. Never a badge, except a hero ordered onto a
 * Token without its tool (`Flags.hasToolSkip`). */
export const HERO_GATES = new Set([ALERT.ACCESS, ALERT.UNSKILLED, ALERT.NO_TOOL]);

/**
 * The Token's own reasons that no hero fixes by standing there: it rests until it respawns, its
 * crop grows, its Field is stopped for want of a seed, or its shrine is lit too full for another
 * offering. Its hero lets go; it never draws a badge.
 */
export const AWAY = new Set([ALERT.RESTING, ALERT.GROWING, ALERT.GROW_NEEDS_ITEM, ALERT.SHRINE_FULL, ALERT.NODE_AWAY]);

/**
 * Whether a Token is away in that sense ({@link AWAY}), read from its state alone (cheap: `Flags`
 * asks it of every held Token on every pass).
 */
export function isAway(instance, def = getTokenType(instance?.typeId)) {
    return Respawn.isResting(instance, def) || Fields.workReason(instance, def) != null
        || (instance?.growing != null && isGrowing(instance, def))
        || (!!def?.shrine && Shrines.isFull(instance, def)) || Laboratories.isWaiting(instance, def);
}

/**
 * Why `heroId` cannot work a Token with this `config`, or null if they can.
 *
 * Three gates, in order: possession, then level, then the gathering tool the Token's work needs
 * (`needsTool`), held in the hero's hands. Possession is checked even when the Token sets no level
 * requirement. The tool is read from `instance`'s type; without an instance, or on a Token marked
 * for demolition (Construction work, whatever the Token is), no tool is asked for.
 *
 * A Token naming no `skill` needs nothing but a body here; whether such a Token is workable at all
 * is `Flags`' question.
 *
 * @returns {'access'|'unskilled'|'no_tool'|null} an `ALERT` reason, or null
 */
export function heroReason(heroId, config, instance = null) {
    if (!config?.skill) return null;
    if (!heroId) return ALERT.UNSKILLED;

    const failure = skillFailure(heroId, config, instance?.id ?? null);

    if (failure === 'POSSESSION') return ALERT.UNSKILLED;
    if (failure === 'LEVEL') return ALERT.ACCESS;
    if (!HeroTools.holdsToolFor(heroId, toolNeedOf(instance))) return ALERT.NO_TOOL;
    return null;
}

/**
 * {@link heroReason}'s level gate on its own: `'POSSESSION'`, `'LEVEL'`, or null when the hero
 * passes (and when `config` names no skill). The drag hints read each gate apart, through these.
 *
 * A hero short of the level passes when their Overreach for the skill at Token `at` covers the gap
 * (`doseSpecials.overreachOf`; `at` as it reads it). ⚠️ Read only once the plain level fails, so a
 * hero who qualifies, or one with no Overreach, gets the same answer by the same path.
 */
export function skillFailure(heroId, config, at = null) {
    const level = config?.skillRequired || 0;
    const failure = SkillSystem.requirementFailure(heroId, { skill: config?.skill, level });
    if (failure !== 'LEVEL') return failure;
    const gap = level - (SkillSystem.getSkillLevel(heroId, config.skill) || 0);
    return overreachOf(heroId, config.skill, at) >= gap ? null : failure;
}

/**
 * `ALERT.FISH_LEVEL` when `heroId` holds a tool the water `instance` takes but its fish are above
 * their Fishing level (`Fishing.levelNeededOf`); `ALERT.NO_BAIT` when they have too little Bait
 * (`Fishing.lacksBait`), else null. Not a {@link heroReason}: an order onto the water still stands,
 * and the hero lets go of it and waits, as by a resting vein, until given bait.
 */
export function baitReason(heroId, instance, def = getTokenType(instance?.typeId)) {
    if (!heroId || !def || Demolition.isMarked(instance)) return null;
    const stop = Fishing.stopOf(def, heroId, instance);
    if (!stop) return null;
    return stop === 'level' ? ALERT.FISH_LEVEL : ALERT.NO_BAIT;
}

/**
 * `ALERT.NO_AMMO` when `heroId`'s bow has no arrow to shoot (`Ammo.leavesWithout`), else null. A
 * Mote or a Kunai never stops a fight: the hero fights on at half.
 */
function ammoReason(heroId) {
    return heroId && Ammo.leavesWithout(heroId) ? ALERT.NO_AMMO : null;
}

/**
 * The one stop for work that wants something its hero carries: why `heroId` lets go of Token
 * `instance` and waits by it, keeping the order, until given what they need; null when nothing
 * stops them. At a water, the bait (or the level its fish ask, {@link baitReason}); at an enemy, the
 * arrows ({@link ammoReason}), the enemy keeping its wounds. Never a badge and never a refusal:
 * the hero says "Needs X" (`Flags`, `INPUT_NEEDED`).
 */
export function carriedStop(heroId, instance, def = getTokenType(instance?.typeId)) {
    if (isEnemyDef(def)) return ammoReason(heroId);
    return baitReason(heroId, instance, def);
}

/** {@link heroReason}'s tool gate (`toolNeed.js`). */
export { toolNeedOf };

/**
 * Why the Token itself cannot run a cycle right now — whoever works it — as
 * `{ reason, io, inputCheck? }`. `reason` is null when it can. Every reason but the {@link AWAY}
 * ones is fixable.
 *
 * In the runner's order: the Token must not be resting, the recipe must resolve, then the inputs
 * must be available, then the charges must be affordable. `io` is returned so the runner does
 * not resolve the recipe twice (null for a resting Token, which resolves nothing).
 *
 * Resting comes first: a Token that ran out and is waiting to respawn cannot run whatever else
 * is true of it, and it is not a problem to fix, so it must not surface as one of the reasons
 * below (`ALERT.RESTING` is not in {@link FIXABLE}).
 *
 * ⚠️ Before even that, a Token marked for demolition always can: demolishing needs no recipe,
 * inputs or charges, and a resting Token can still be cleared away. `io` is null; the runner
 * advances a demolition on its own path and never reads it.
 *
 * `heroId`, when given, is whose Efficiency the inputs are costed with (a flag weighing the Token
 * for that hero); otherwise whoever works it. `lane` names the station's recipe asked about
 * (`StationRecipe.LANE`): the first, or a Many Hands station's second, whose own inputs and context
 * are checked.
 */
export function fixableReason(instanceId, instance, heroId = undefined, lane = undefined) {
    if (Demolition.isMarked(instance)) return { reason: null, io: null };
    if (Respawn.isResting(instance)) return { reason: ALERT.RESTING, io: null };
    // A Field with nothing ripe: its crop grows (or is about to be sown), or it is stopped for
    // want of a seed. Neither is fixed by a hero standing there.
    const field = Fields.workReason(instance);
    if (field) return { reason: field, io: null };
    // Farmland with a crop in the ground: nothing to build on it until it has grown.
    if (instance?.growing != null && isGrowing(instance)) return { reason: ALERT.GROWING, io: null };

    const io = RecipeResolver.effectiveIO(instanceId, instance, lane);

    if (io.status === RECIPE.NONE) {
        // A Foundation with nothing picked says so in its own words rather than as a missing Token.
        if (io.reason === 'choose_build') return { reason: ALERT.CHOOSE_BUILD, io };
        // A station with nothing picked likewise.
        if (io.reason === 'choose_recipe') return { reason: ALERT.CHOOSE_RECIPE, io };
        // A Hideout with no camp it may rob chosen, or whose camp a guard stands on.
        if (io.reason === 'choose_camp') return { reason: ALERT.CHOOSE_CAMP, io };
        if (io.reason === 'guarded') return { reason: ALERT.GUARDED, io };
        // A Laboratory with no kind it may study chosen, its kind mastered, or none of its kind to study in reach.
        if (io.reason === 'choose_node') return { reason: ALERT.CHOOSE_NODE, io };
        if (io.reason === 'mastered') return { reason: ALERT.NODE_MASTERED, io };
        if (io.reason === 'node_away') return { reason: ALERT.NODE_AWAY, io };
        return { reason: ALERT.NO_RECIPE, io };
    }

    // A shrine lit too full for its offering waits, before its inputs are asked: a full shrine with
    // no offering in the Bank is not short of anything yet.
    const shrine = Shrines.workReason(instance, undefined, io.recipe);
    if (shrine) return { reason: shrine, io };

    // A Foundation set to build what may not stand where it is: asked before the inputs, so it never
    // pays for a build that would have to land somewhere else.
    if (io.recipe && getTokenType(instance?.typeId)?.foundation
        && SiteRules.buildRefusal(instance, SiteRules.builtTypeOf(io.recipe))) {
        return { reason: ALERT.BUILD_SITE, io };
    }

    // The most a cycle can take once Efficiency is counted, as the cycle itself checks it.
    if (io.inputs?.length) {
        const inputCheck = InputCost.checkCost(instance, io.inputs, heroId);
        if (!inputCheck.ok) return { reason: ALERT.INPUTS, io, inputCheck };
    }

    if (!Charges.cyclePayable(instanceId, instance, io)) return { reason: ALERT.CHARGES, io };

    return { reason: null, io };
}

/**
 * The first reason `heroId` cannot run Token `instanceId` — the hero's gate
 * first, then their bait, then the Token's — or null if they can. What a flag records as a skip.
 *
 * A Many Hands station is work while either of its recipes can run for this hero: its first waiting
 * for something the player can fix, a second the hero holds Second Recipe for and can run carries
 * on, so the hero takes it and the first keeps its mark.
 */
export function whyCannotRun(instanceId, instance, heroId, config) {
    const hero = heroReason(heroId, config, instance) || baitReason(heroId, instance);
    if (hero) return hero;
    // Costed with this hero's own Efficiency: they are the one who would pay.
    const reason = fixableReason(instanceId, instance, heroId).reason;
    if (reason && instance?.secondRecipeId !== undefined && FIXABLE.has(reason)
        && secondCanRun(instanceId, instance, heroId)) return null;
    return reason;
}

/** Whether `heroId` would run station `instance`'s second recipe now: open to them, their level, its own needs. */
function secondCanRun(instanceId, instance, heroId) {
    const def = getTokenType(instance.typeId);
    if (!SecondRecipe.runsSecond(instance, def, heroId)) return false;
    if (heroReason(heroId, workConfigOf(def, instance, LANE.SECOND), instance)) return false;
    return fixableReason(instanceId, instance, heroId, LANE.SECOND).reason == null;
}
