// a hero's combat tricks: a heal on each kill, a defeating blow held at 1 health, an attack that strikes twice, a sure crit after a dodge, a heal from each hit, an item taken on a hit

import * as HeroManager from '../hero/HeroManager.js';
import { EventBus } from '../core/EventBus.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { sureOrRolled } from '../board/CycleSavings.js';
import * as SpriteLayer from '../board/SpriteLayer.js';
import * as BoardState from '../board/BoardState.js';
import * as CombatFormulas from './CombatFormulas.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { enemyDropsOf } from '../../config/registries/enemyProfile.js';
import { COIN_ITEM_ID } from '../../config/registries/coinCosts.js';
import { WHOLE_EPSILON } from '../../utils/RNG.js';

/**
 * Six effects (`EFFECT_TYPES.KILL_HEAL`, `LAST_STAND`, `TWIN_STRIKE`, `DODGE_CRIT`, `VAMPIRIC`,
 * `PICKPOCKET`), read off the hero for the style they fight in (`CombatFormulas`), from their gear,
 * perks, lingering effects and the guild's stars. Each says what it did with
 * `ENGINE_EVENTS.COMBAT_TRICK`, for the fight log.
 *
 * What lasts a fight (Last Stand spent, a sure crit waiting) is noted on the hero, `hero.fightTricks
 * = { at, lastStand?, sureCrit? }`, `at` the enemy Token: saved with them, so a game saved and loaded
 * mid-fight goes on with it, and forgotten when the fight ends (`BoardCombat.endFight`). A note for
 * another Token is a fight gone and reads as none. Nothing is written for a hero whose tricks never act.
 *
 * ⚠️ The draw order is part of the game's work. A chance draws through `sureOrRolled`: nothing with no
 * rule, nothing at 100 or more, one draw between, and each is asked only where it can act (a blow
 * that would defeat, a dodge with no sure crit waiting, an attack both sides stand after), so a hero
 * with no trick draws exactly what they drew before.
 */

/** The tricks, as `COMBAT_TRICK` names them. */
export const TRICK = Object.freeze({
    KILL_HEAL: 'killHeal',
    LAST_STAND: 'lastStand',
    TWIN_STRIKE: 'twinStrike',
    DODGE_CRIT: 'dodgeCrit',
    VAMPIRIC: 'vampiric',
    PICKPOCKET: 'pickpocket'
});

/** The key a fight's notes are kept under: its enemy Token (a bare fight in a test: its own id). */
const fightKey = (fight) => fight?.instanceId ?? fight?.id ?? null;

/** The hero's notes for this fight, or null. */
function notesFor(hero, fight) {
    const notes = hero?.fightTricks;
    return notes && notes.at === fightKey(fight) ? notes : null;
}

/** Note `key` on the hero for this fight; any note for another fight is dropped. */
function note(hero, fight, key) {
    const notes = notesFor(hero, fight);
    if (notes) notes[key] = true;
    else hero.fightTricks = { at: fightKey(fight), [key]: true };
}

/** Take `key` off the hero's notes for this fight; none left, the notes go. */
function unnote(hero, fight, key) {
    const notes = notesFor(hero, fight);
    if (!notes) return;
    delete notes[key];
    if (!notes.lastStand && !notes.sureCrit) delete hero.fightTricks;
}

/** The hero's fight is over: whatever it noted goes. */
export function forgetFight(heroOrId) {
    const hero = typeof heroOrId === 'object' ? heroOrId : HeroManager.getHero(heroOrId);
    if (hero?.fightTricks) delete hero.fightTricks;
}

function announce(fight, hero, trick, extra = null) {
    EventBus.publish(ENGINE_EVENTS.COMBAT_TRICK, {
        cardId: fight?.id ?? null, instanceId: fight?.instanceId ?? null, heroId: hero.id, trick, ...(extra || {})
    });
}

/**
 * Heal on Kill: the hero has won a kill, and heals what they hold of it, never past their most.
 * Said only when it healed something.
 * @returns {number} the health healed
 */
export function healOnKill(fight, hero) {
    const amount = CombatFormulas.heroKillHeal(hero);
    if (!(amount > 0) || !hero?.hp) return 0;
    const before = hero.hp.current;
    HeroManager.modifyHeroHp(hero.id, amount);
    const healed = hero.hp.current - before;
    if (healed > 0) announce(fight, hero, TRICK.KILL_HEAL, { amount: healed });
    return healed;
}

/**
 * Last Stand: an enemy's blow of `damage` is about to land. When it would defeat the hero and they
 * have not held on yet this fight, the chance is rolled; on a hit they hold on (the caller leaves them
 * at 1) and it is spent for the fight. Said by the caller, after the blow's own event.
 * @returns {boolean} whether the hero holds on
 */
export function holdsOn(fight, hero, damage) {
    const hp = hero?.hp?.current ?? 0;
    if (!(damage >= hp) || hp <= 0) return false;
    if (notesFor(hero, fight)?.lastStand) return false;
    if (!sureOrRolled(CombatFormulas.heroLastStandChance(hero))) return false;
    note(hero, fight, 'lastStand');
    return true;
}

/** Say that the hero held on at 1 health. */
export function sayHeldOn(fight, hero) {
    announce(fight, hero, TRICK.LAST_STAND);
}

/**
 * Twin Strike: the hero's attack is done and both still stand; whether it strikes again at once.
 * Said here when it does, before the second strike's own event.
 */
export function strikesAgain(fight, hero) {
    if (!sureOrRolled(CombatFormulas.heroTwinStrikeChance(hero))) return false;
    announce(fight, hero, TRICK.TWIN_STRIKE);
    return true;
}

/**
 * Crit After Dodge: an enemy's attack at the hero has missed. Unless a sure crit is already waiting,
 * the chance is rolled; on a hit the hero's next landed hit this fight crits.
 */
export function noteDodge(fight, hero) {
    if (!hero || notesFor(hero, fight)?.sureCrit) return;
    if (!sureOrRolled(CombatFormulas.heroDodgeCritChance(hero))) return;
    note(hero, fight, 'sureCrit');
}

/** Whether a sure crit waits for the hero's next landed hit this fight. Draws nothing. */
export function sureCritWaits(fight, hero) {
    return !!notesFor(hero, fight)?.sureCrit;
}

/** Whether the hero has held on at 1 health already this fight. Draws nothing. */
export function lastStandSpent(fight, hero) {
    return !!notesFor(hero, fight)?.lastStand;
}

/** The hero's waiting sure crit has landed: it is spent, and said before the hit's own event. */
export function spendSureCrit(fight, hero) {
    unnote(hero, fight, 'sureCrit');
    announce(fight, hero, TRICK.DODGE_CRIT);
}

/**
 * Vampiric: the hero's hit has landed and taken `taken` health off the enemy (after crit and
 * resistance, never the overkill). They heal their share of it, never past their most. The fraction
 * is carried on the fight's tallies (`tallies.vampiric`, lost with the fight) and paid whole once it
 * adds up, so it draws nothing. Said only when it healed something.
 * @returns {number} the health healed
 */
export function healFromHit(fight, hero, taken, tallies) {
    if (!(taken > 0) || !hero?.hp) return 0;
    const share = CombatFormulas.heroVampiric(hero);
    if (!(share > 0)) return 0;
    const owed = (tallies.vampiric || 0) + taken * share / 100;
    const whole = Math.floor(owed + WHOLE_EPSILON);
    tallies.vampiric = Math.max(0, owed - whole);
    if (whole <= 0) return 0;
    const before = hero.hp.current;
    HeroManager.modifyHeroHp(hero.id, whole);
    const healed = hero.hp.current - before;
    if (healed > 0) announce(fight, hero, TRICK.VAMPIRIC, { amount: healed });
    return healed;
}

/**
 * The enemy's loot lines a hand can reach (`enemyDropsOf`, read afresh as the kill's are): every
 * line that can give an item, never a coins line. Not its rare table.
 */
function pocketLinesOf(fight) {
    const typeId = fight?.instanceId != null ? BoardState.getTokenById(fight.instanceId)?.typeId : null;
    const def = typeId ? getTokenType(typeId) : null;
    if (!def) return [];
    return enemyDropsOf(def).filter(line => line.itemId !== COIN_ITEM_ID && line.chance > 0 && line.maxQty > 0);
}

/** One of `lines`, its chance its weight: no draw for one line. */
function pickLine(lines) {
    if (lines.length === 1) return lines[0];
    const total = lines.reduce((sum, line) => sum + line.chance, 0);
    let roll = Math.random() * total;
    for (const line of lines) {
        roll -= line.chance;
        if (roll < 0) return line;
    }
    return lines[lines.length - 1];
}

/**
 * Pickpocket: the hero's hit has landed and both still stand, after the hit's own rules. On the
 * chance, one item of one of the enemy's loot lines lands beside it, as any drop does; the kill's own
 * loot is untouched. With no chance, or nothing to take, it draws nothing.
 * @returns {string|null} the item taken
 */
export function pickPocket(fight, hero) {
    const chance = CombatFormulas.heroPickpocketChance(hero);
    if (!(chance > 0)) return null;
    const lines = pocketLinesOf(fight);
    if (!lines.length || !sureOrRolled(chance)) return null;
    const { itemId } = pickLine(lines);
    SpriteLayer.addSprite('item', itemId, 1, fight.instanceId);
    announce(fight, hero, TRICK.PICKPOCKET, { itemId });
    return itemId;
}
