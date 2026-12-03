// the eye-check scene for Science: a Laboratory beside QA Oaks and a Wolf, a scientist on it, a University; and a kind's mastery level set by hand
// ⚠️ QA BUILDS ONLY, and temporary: wired to a QA panel button for the owner's look, then deleted with
// its test once that eye-check is accepted.

import { EventBus } from '../../systems/core/EventBus.js';
import { GameState } from '../../state/GameState.js';
import { ENGINE_EVENTS } from '../../systems/core/engineEvents.js';
import * as BoardState from '../../systems/board/BoardState.js';
import * as Placement from '../../systems/board/Placement.js';
import * as MatPlacement from '../../systems/board/MatPlacement.js';
import * as TileModifiers from '../../systems/board/TileModifiers.js';
import * as Orders from '../../systems/board/Orders.js';
import * as HeroManager from '../../systems/hero/HeroManager.js';
import * as Mastery from '../../systems/progression/Mastery.js';
import { GuildUpgradeManager } from '../../systems/progression/GuildUpgradeManager.js';
import { generateHero } from '../../systems/hero/HeroGenerator.js';
import { registerTokenTypes, getTokenType, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { registerEffects } from '../../config/registries/effectRegistry.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { masteryLadder, masteryCurve, registerMasteryLadder } from '../../config/registries/masteryLadderRegistry.js';
import { LABORATORY_KIND, MAX_MASTERY_LEVEL, xpForMasteryLevel } from '../../config/registries/mastery.js';
import { EFFECT_TYPES } from '../../systems/effects/constants.js';
import { reachRadius, centreOf } from '../../systems/board/nearby.js';
import { matW, matH } from '../../config/matGeometry.js';
import { xpForLevel } from '../../utils/XPCurve.js';

/**
 * Made in memory for this check only (never written to `data/`, gone on reload):
 * - QA Oak Tree: an Oak Tree (its art, Oak Wood, Forestry 1) that runs out by chance at 2 % a study
 *   or a cut and rests 30 s where it stands, so it is seldom away; its rare table holds one mastery
 *   find, five Oak Wood at 50 % a cut, open only at Oak mastery 99;
 * - QA Laboratory (studies kinds up to level 20, a study every 4 s) and QA University (Speed 25 % for
 *   Science in its reach) beside it;
 * - while no ladder is authored, a QA ladder on a QA curve of one XP a level (a study a level): QA
 *   Skill XP (+10 % XP) and QA Lucky (+10 % rare finds) alternating every 5 levels, QA Speed (10 %
 *   faster work, and swings against an enemy kind) at 25, 50 and 75. An authored ladder is kept.
 * Two QA Oaks and a Wolf (the content's, when it has one) stand in the Laboratory's reach and one QA
 * Oak far off, to show the buff reaches every one. QA Scientist (Science 25) is ordered onto the
 * Laboratory, which has no kind chosen yet: the gear pulses until the owner picks QA Oak Tree or Wolf
 * on its card. ⚠️ Changes the game, like Spawn Party. Each run
 * clears the guild's QA Oak mastery, so the levels rise again from 1.
 */
export const QA_OAK = 'qa_science_oak';
const LAB = 'qa_science_lab';
const UNIVERSITY = 'qa_science_university';
const WOOD = 'item_oak_wood';
const WOLF = 'token_wolf';
const STUDY_MS = 4000;

const fx = (id, name, payload) => ({
    id, name, statements: [{ id: `stm_${id}`, keyword: 'provides', chargeDelta: 0, reach: 'self', target: null, when: null, upkeep: null, to: { mode: 'all', value: '' }, payload }]
});

/** The QA ladder: XP and Lucky alternating every 5 levels, Speed at the majors. */
function qaLadder() {
    const ladder = [];
    for (let level = 5; level < MAX_MASTERY_LEVEL; level += 5) {
        ladder.push({ level, effectId: (level / 5) % 2 ? 'qa_mastery_xp' : 'qa_mastery_lucky', scale: 1 });
    }
    for (const level of [25, 50, 75]) ladder.push({ level, effectId: 'qa_mastery_speed', scale: 1 });
    return { curve: { firstLevelXp: 1, stepPct: 0 }, ladder };
}

function register() {
    registerEffects({
        qa_mastery_xp: fx('qa_mastery_xp', 'QA Skill XP', { type: EFFECT_TYPES.XP_BONUS, bucket: 'percentage', value: 0.1 }),
        qa_mastery_lucky: fx('qa_mastery_lucky', 'QA Lucky', { type: EFFECT_TYPES.LUCKY, bucket: 'percentage', value: 0.1 }),
        qa_mastery_speed: fx('qa_mastery_speed', 'QA Speed', { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.1 })
    });
    if (!masteryLadder().length) registerMasteryLadder(qaLadder());
    const oak = getTokenType('token_oak_tree') || {};
    const { mastery: _retiredTrack, endChance: _retiredChance, ...oakBody } = oak;
    registerTokenTypes({
        [QA_OAK]: {
            ...oakBody, id: QA_OAK, name: 'QA Oak Tree', theme: 'qa', uses: 50,
            respawn: { mode: 'refill', afterMs: 30_000 }, effects: [], statements: [],
            config: { skill: 'forestry', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [{ itemId: WOOD, chance: 100, minQty: 1, maxQty: 2 }] },
            rareTable: { chance: 50, entries: [{ itemId: WOOD, weight: 1, minQty: 5, maxQty: 5, masteryLevel: MAX_MASTERY_LEVEL }] }
        },
        [LAB]: {
            id: LAB, name: 'QA Laboratory', tokenType: 'station', rarity: 'common', theme: 'qa', uses: null,
            sprite: 't_alembic_small', requiresHero: true, laboratory: { maxLevel: 20 },
            config: { skill: 'science', skillRequired: 1, cycleTimeMs: STUDY_MS, xp: 3, inputs: [], outputs: [] },
            statements: [{ id: `stm_${LAB}_works`, keyword: 'station', payload: { skill: 'science', stationKind: LABORATORY_KIND } }]
        },
        [UNIVERSITY]: {
            id: UNIVERSITY, name: 'QA University', tokenType: 'buff', rarity: 'common', theme: 'qa', uses: null,
            sprite: 't_school_wizard', requiresHero: false, config: null,
            statements: [{
                id: `stm_${UNIVERSITY}_speed`, keyword: 'provides', chargeDelta: 0, reach: 'nearby', target: null, when: null, upkeep: null,
                to: { mode: 'all', value: '' }, payload: { type: EFFECT_TYPES.WORK_TIME, bucket: 'percentage', value: -0.25, category: 'science' }
            }]
        }
    });
}

function qaHero(name, skill, level) {
    const ranks = GuildUpgradeManager.getRanks();
    ranks.roster_size = Math.max(ranks.roster_size || 0, (HeroManager.getAllHeroes() || []).length + 1);
    GuildUpgradeManager.recompute();
    const hero = generateHero({ name });
    hero.skills = { ...(hero.skills || {}), [skill]: { ...(hero.skills?.[skill] || {}), level, xp: xpForLevel(level) } };
    return HeroManager.addHero(hero) ? hero : null;
}

function placeNear(typeId, aim, reach = 200) {
    const at = MatPlacement.findSpot(typeId, aim, { reach });
    const instance = at ? BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)) : null;
    return instance && Placement.placeTokenAt(instance, at)?.success ? instance : null;
}

/**
 * The open ground furthest from every Token on the mat, on a lattice kept a reach from the edges, so
 * the Laboratory and its Oaks stand clear of the camp (a Token right beside the Guild Hall is
 * clicked as the Hall).
 */
function openGround(margin) {
    const centres = BoardState.tokens().map(centreOf).filter(Boolean);
    let best = Placement.centreOfBoard();
    let bestGap = -1;
    for (let y = margin; y <= matH() - margin; y += 40) {
        for (let x = margin; x <= matW() - margin; x += 40) {
            let gap = Infinity;
            for (const c of centres) gap = Math.min(gap, Math.hypot(c.x - x, c.y - y));
            if (gap > bestGap) { bestGap = gap; best = { x, y }; }
        }
    }
    return best;
}

/**
 * Lays the scene out on the current mat, the Laboratory on its most open ground.
 * @returns {{ok: boolean, error?: string, labId?: string, oakIds?: string[], farOakId?: string, wolfId?: string|null}}
 */
export function setUpScienceScene() {
    if (!getItem(WOOD)) return { ok: false, error: 'No Oak Wood in the content' };
    register();
    const lab = placeNear(LAB, openGround(Math.round(reachRadius())));
    if (!lab) return { ok: false, error: 'No room on the mat for the QA Laboratory' };
    const near = Math.round(reachRadius() * 0.6);
    const oaks = [placeNear(QA_OAK, { x: lab.x + near, y: lab.y }, 80), placeNear(QA_OAK, { x: lab.x, y: lab.y + near }, 80)];
    const university = placeNear(UNIVERSITY, { x: lab.x - near, y: lab.y }, 80);
    // Out of the Laboratory's reach, on whichever side of it has more mat.
    const side = lab.x < matW() / 2 ? 1 : -1;
    const far = placeNear(QA_OAK, { x: lab.x + side * reachRadius() * 1.6, y: lab.y }, 120);
    if (oaks.some(o => !o) || !university || !far) return { ok: false, error: 'No room on the mat around the QA Laboratory' };
    const wolf = getTokenType(WOLF)?.enemy ? placeNear(WOLF, { x: lab.x, y: lab.y - near }, 80) : null;
    // The levels rise again from 1 on each run.
    const mastery = GameState.state?.progress?.mastery;
    if (mastery && QA_OAK in mastery) delete mastery[QA_OAK];
    Mastery.apply();
    TileModifiers.rebuildAll();

    const scientist = qaHero('QA Scientist', 'science', 25);
    EventBus.publish(ENGINE_EVENTS.HEROES_UPDATED, { source: 'dev_science_scene' });
    if (!scientist) return { ok: false, error: 'The roster would not take the QA Scientist' };
    const order = Orders.orderAt(scientist.id, { x: lab.x, y: lab.y });
    if (!order?.success) return { ok: false, error: order?.reason || 'The scientist would not take the Laboratory' };
    return { ok: true, labId: lab.id, oakIds: oaks.map(o => o.id), farOakId: far.id, wolfId: wolf?.id ?? null };
}

/**
 * Every kind with mastery among the Tokens on the mat (a Stump as its tree, a Field as its crop), as
 * `{ kind, name, level }`, by name: what the QA panel's mastery picker lists.
 */
export function masteryKindsOnMat() {
    const seen = new Map();
    for (const instance of BoardState.tokens()) {
        const kind = Mastery.kindOf(instance);
        if (!kind || seen.has(kind) || !Mastery.isMasteryKind(kind)) continue;
        seen.set(kind, { kind, name: Mastery.kindName(kind), level: Mastery.masteryLevelOf(kind) });
    }
    return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Set the guild's mastery of `kind` to the start of `level` (1 to 99) and put the steps it holds in
 * force on every Token of the kind. ⚠️ Changes the game, like the scene.
 * @returns {{ok: boolean, error?: string, level?: number}}
 */
export function setMasteryLevel(kind, level) {
    if (!Mastery.isMasteryKind(kind)) return { ok: false, error: 'That kind has no mastery' };
    const progress = GameState.state?.progress;
    if (!progress) return { ok: false, error: 'No game open' };
    const target = Math.max(1, Math.min(MAX_MASTERY_LEVEL, Math.floor(Number(level)) || 1));
    if (!progress.mastery || typeof progress.mastery !== 'object') progress.mastery = {};
    progress.mastery[kind] = xpForMasteryLevel(target, masteryCurve());
    Mastery.apply();
    return { ok: true, level: Mastery.masteryLevelOf(kind) };
}
