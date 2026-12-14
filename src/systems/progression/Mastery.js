// Science's mastery: each kind's level, guild-wide, and the shared ladder's steps on every Token of the kind

import { EventBus } from '../core/EventBus.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { getTokenType, tokenName } from '../../config/registries/tokenRegistry.js';
import { getRecipe } from '../../config/registries/recipePoolRegistry.js';
import { getEffect } from '../../config/registries/effectRegistry.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { eventTable } from '../../config/registries/eventRegistry.js';
import { masteryLadder, masteryCurve } from '../../config/registries/masteryLadderRegistry.js';
import {
    MAX_MASTERY_LEVEL, masteryLevelAt, masteryProgressAt, xpForMasteryLevel, stepsHeldAt, stepsReachedBetween,
    nextStepAbove, kindOfToken, kindOfType, isMasteryKindDef, isMasteryCrop
} from '../../config/registries/mastery.js';
import { statementsFromStack, normaliseScale } from '../effects/effectLibrary.js';
import { KEYWORD } from '../effects/statements.js';
import { EFFECT_TYPES } from '../effects/constants.js';
import { setKindModifiers, setAgainstKindModifiers } from '../effects/GuildModifiers.js';
import * as TileModifiers from '../board/TileModifiers.js';
import { xpStore, xpOf, masteryLevelOf } from './masteryLevels.js';
import { isEnemyDef } from '../../config/registries/isEnemyDef.js';

export { xpOf, masteryLevelOf } from './masteryLevels.js';

/**
 * **Mastery belongs to one kind, guild-wide.** A Laboratory's study gives its kind mastery XP
 * (`Studies.js`); the guild's XP is the save's, `progress.mastery = { [kind]: xp }`
 * (`masteryLevels.js`), kept across every Region. A kind is a node's or an enemy's Token type (a
 * Stump counts as its tree, `mastery.kindOfType`) or, for a Field, the crop in its ground (its recipe
 * id). Every gathering node kind and every enemy kind has one (`isMasteryKind`).
 *
 * Each kind climbs **one shared ladder** (`masteryLadderRegistry.js`): its level, read off its XP on
 * the curve, holds every step at or below it, and each held step's library effect is in force on
 * every Token of the kind, now and later, wherever it stands. Its `Provides` rules go into each such
 * Token's own aggregator as it is rebuilt (`GuildModifiers.setKindModifiers`), so a badge, a cycle,
 * a kill's XP and loot read them as any rule. On an **enemy** kind, Speed (Work Time) reads as the
 * hero's swing time against that kind (`GuildModifiers.setAgainstKindModifiers`), never as a rule on
 * the enemy. Levels are read off the XP every time, never saved, so a ladder the CMS changes holds at
 * once.
 *
 * ⚠️ Not saved: {@link apply} puts the rules in on every load, new game, travel and catch-up
 * (`GAME_LOADED`, `GAME_RESET`) and on every step reached, and rebuilds the mat only when they changed.
 */

const OWNER = 'mastery';

/** The source id a mastery rule registers under; `masterySourceOf` reads it back. */
const sourceFor = (kind, effectId, statementId) => `mastery:${kind}|${effectId}|${statementId || 'rule'}`;

/**
 * Where a modifier came from, read off its `source`: `{ kind, level }`, the kind and the lowest
 * level of a step held that gives its effect; null for any other source.
 */
export function masterySourceOf(source) {
    const match = /^mastery:([^|]+)\|([^|]+)\|/.exec(typeof source === 'string' ? source : '');
    if (!match) return null;
    const [, kind, effectId] = match;
    const level = masteryLevelOf(kind);
    const step = stepsHeldAt(masteryLadder(), level).find(s => s.effectId === effectId);
    return { kind, level: step?.level ?? level };
}

/** What a kind is in content: its Token type, or the crop recipe a Field grows it from. */
function holderOf(kind) {
    if (!kind) return null;
    return getTokenType(kind) || getRecipe(kind) || null;
}

/** The Token types the event table lands: they come and go, and hold no mastery. Kept per table. */
let eventTypes = { table: null, ids: new Set() };

function isEventType(kind) {
    const table = eventTable();
    if (eventTypes.table !== table) {
        eventTypes = { table, ids: new Set(Object.values(table || {}).map(e => e?.typeId).filter(Boolean)) };
    }
    return eventTypes.ids.has(kind);
}

/**
 * Whether a kind has mastery: every enemy kind and every gathering node kind (`mastery.isMasteryKindDef`),
 * and every crop a Field grows, but no event Token.
 */
export function isMasteryKind(kind) {
    if (!kind) return false;
    const def = getTokenType(kind);
    if (def) return isMasteryKindDef(def, kind, getTokenType) && !isEventType(kind);
    return isMasteryCrop(getRecipe(kind));
}

/** Whether a kind is an enemy's: its Speed is the hero's swing time against it. */
function isEnemyKind(kind) {
    return isEnemyDef(getTokenType(kind));
}

/** The kind's name: its Token's, or its crop's. */
export function kindName(kind) {
    if (!kind) return '';
    if (getTokenType(kind)) return tokenName(kind) || kind;
    return getRecipe(kind)?.name || kind;
}

/**
 * The gathering level of a kind: its Token's `skillRequired` (an enemy's level), or its crop's
 * `levelRequirement`, at least 1. A Laboratory studies a kind up to its own reach, and only a hero of
 * that Science level.
 */
export function levelOf(kind) {
    const def = getTokenType(kind);
    const level = def
        ? Number(def.enemy?.level ?? def.config?.skillRequired)
        : Number(holderOf(kind)?.levelRequirement);
    return Number.isFinite(level) && level >= 1 ? Math.floor(level) : 1;
}

/** The kind a Token on the mat counts as now (`mastery.kindOfToken`). */
export function kindOf(instance) {
    return instance ? kindOfToken(instance, getTokenType(instance.typeId), getTokenType) : null;
}

/** The kind a Token type counts as (`mastery.kindOfType`). */
export function kindOfTypeId(typeId) {
    return kindOfType(typeId, getTokenType);
}

/** Whether the guild has reached level 99 in a kind: then there is nothing left to study. */
export function isMastered(kind) {
    return masteryLevelOf(kind) >= MAX_MASTERY_LEVEL;
}

/**
 * Where a kind stands, for a card or the Encyclopedia: `{ kind, name, xp, level, maxLevel,
 * intoLevel, levelXp, toNext, progress, next, nextXp, held, mastered }`, `next` the next step of the
 * ladder (null at its top), `nextXp` the XP that reaches it, `held` the steps held. Null for a kind
 * with no mastery.
 */
export function standingOf(kind) {
    if (!isMasteryKind(kind)) return null;
    const curve = masteryCurve();
    const ladder = masteryLadder();
    const xp = xpOf(kind);
    const at = masteryProgressAt(xp, curve);
    const next = nextStepAbove(ladder, at.level);
    return {
        kind,
        name: kindName(kind),
        xp,
        level: at.level,
        maxLevel: MAX_MASTERY_LEVEL,
        intoLevel: at.intoLevel,
        levelXp: at.levelXp,
        toNext: at.toNext,
        progress: at.progress,
        next,
        nextXp: next ? xpForMasteryLevel(next.level, curve) : null,
        held: stepsHeldAt(ladder, at.level),
        mastered: at.level >= MAX_MASTERY_LEVEL
    };
}

/**
 * Add `xp` to a kind (a study cycle's). A kind with no mastery takes none. Each ladder step reached
 * puts its rule in force at once and says so (`MASTERY_STEP_REACHED`, one event a step).
 * @returns {{ xp: number, gained: number, level: number, from: number }|null}
 */
export function addXp(kind, xp, { heroId = null, instanceId = null } = {}) {
    const n = Number(xp);
    if (!isMasteryKind(kind) || !(n > 0)) return null;
    const held = xpStore(true);
    if (!held) return null;
    const curve = masteryCurve();
    const before = xpOf(kind);
    const from = masteryLevelAt(before, curve);
    held[kind] = before + n;
    const level = masteryLevelAt(held[kind], curve);
    if (level > from) {
        const reached = stepsReachedBetween(masteryLadder(), from, level);
        if (reached.length) apply();
        for (const step of reached) {
            EventBus.publish(ENGINE_EVENTS.MASTERY_STEP_REACHED, {
                kind, kindName: kindName(kind), level: step.level,
                effectId: step.effectId, scale: step.scale, heroId, instanceId
            });
        }
    }
    return { xp: held[kind], gained: n, level, from };
}

/** The modifiers the steps held at `level` put on a kind's Tokens, by effect: `[effectId, scale][]`. */
function heldEffects(level) {
    const scales = new Map();
    for (const step of stepsHeldAt(masteryLadder(), level)) {
        scales.set(step.effectId, (scales.get(step.effectId) || 0) + normaliseScale(step.scale));
    }
    return scales;
}

/**
 * The modifiers one kind's held steps put on its Tokens: every `Provides` rule of every held step's
 * effect, a step naming an effect again adding its scale (as perks do), as `TileModifiers.rebuildToken`
 * registers a Token's own rules. A rule the guild cannot carry on a Token (another keyword, a
 * triggered one, no number, a retired axis) is left out; the audit names it (`masteryRule.js`).
 */
export function modifiersOfKind(kind, level = masteryLevelOf(kind)) {
    if (!isMasteryKind(kind)) return [];
    const out = [];
    for (const [effectId, scale] of heldEffects(level)) {
        const entry = getEffect(effectId);
        if (!entry) continue;
        for (const statement of statementsFromStack(entry, { effectId, scale })) {
            if (statement?.keyword !== KEYWORD.PROVIDES || statement.when?.event) continue;
            const payload = statement.payload;
            const value = Number(payload?.value);
            if (!payload?.type || !Number.isFinite(value) || getPaletteEntry(payload.type)?.retired) continue;
            const { category, ...rest } = payload;
            out.push({
                ...rest,
                value,
                source: sourceFor(kind, effectId, statement.id),
                ...(category ? { target: { category } } : {})
            });
        }
    }
    return out;
}

/**
 * An enemy kind's rules split between its Token and the hero who fights it: a percentage Work Time
 * (Speed) becomes the hero's Attack Speed against the kind; every other rule stays on the Token,
 * where a kill's XP and loot read it. A flat Work Time has no meaning in a fight and is left out.
 */
function splitForEnemy(list) {
    const onToken = [];
    const onHero = [];
    for (const modifier of list) {
        if (modifier.type !== EFFECT_TYPES.WORK_TIME) onToken.push(modifier);
        else if (modifier.bucket === 'percentage') onHero.push({ ...modifier, type: EFFECT_TYPES.SWING_TIME });
    }
    return { onToken, onHero };
}

/** What the kind rules were last made of, so the mat is rebuilt only when they change. */
let appliedKey = '';

/**
 * Make every Token of every kind hold exactly the rules of the steps the guild holds now, and
 * rebuild the mat when that changed.
 * @returns {number} how many kinds hold a rule
 */
export function apply() {
    const byKind = new Map();
    const against = new Map();
    for (const kind of Object.keys(xpStore() || {})) {
        const list = modifiersOfKind(kind);
        if (!list.length) continue;
        if (isEnemyKind(kind)) {
            const { onToken, onHero } = splitForEnemy(list);
            if (onToken.length) byKind.set(kind, onToken);
            if (onHero.length) against.set(kind, onHero);
        } else {
            byKind.set(kind, list);
        }
    }
    const keyOf = (map) => [...map].map(([kind, list]) => `${kind}=${list.map(m => `${m.source}:${m.type}:${m.value}:${m.bucket}`).join(',')}`).join('|');
    const key = `${keyOf(byKind)}#${keyOf(against)}`;
    setKindModifiers(OWNER, byKind);
    setAgainstKindModifiers(OWNER, against);
    if (key !== appliedKey) {
        appliedKey = key;
        TileModifiers.rebuildAll();
    }
    return byKind.size + against.size;
}

let unsubscribers = [];

/** Listen for a load, a new game, a travel and a catch-up: the XP or the mat may be new. */
export function init() {
    teardown();
    unsubscribers.push(EventBus.subscribe(ENGINE_EVENTS.GAME_LOADED, () => apply()));
    unsubscribers.push(EventBus.subscribe(ENGINE_EVENTS.GAME_RESET, () => apply()));
}

export function teardown() {
    for (const off of unsubscribers) off();
    unsubscribers = [];
}
