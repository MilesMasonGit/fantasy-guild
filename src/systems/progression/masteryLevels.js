// Science's mastery levels, read only: each kind's XP in the save and the level it reaches on the curve

import { GameState } from '../../state/GameState.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { masteryCurve } from '../../config/registries/masteryLadderRegistry.js';
import { masteryLevelAt, kindOfToken } from '../../config/registries/mastery.js';

/**
 * The read side of mastery, kept apart from `Mastery.js` (which rebuilds the mat) so a rare-table
 * roll can ask a Token's level without an import cycle through the modifier caches.
 *
 * The guild's mastery XP is the save's own record, `progress.mastery = { [kind]: xp }`, kept across
 * every Region. A save from before levels holds study points there, one a study: they read as XP,
 * one a study, as a study gives now.
 */

/** The guild's XP by kind: the save's own record, made on first write. */
export function xpStore(create = false) {
    const progress = GameState.state?.progress;
    if (!progress) return null;
    const held = progress.mastery;
    if (held && typeof held === 'object' && !Array.isArray(held)) return held;
    if (!create) return null;
    progress.mastery = {};
    return progress.mastery;
}

/** The guild's mastery XP in a kind (0 with none). */
export function xpOf(kind) {
    const n = Number(xpStore()?.[kind]);
    return Number.isFinite(n) && n > 0 ? n : 0;
}

/** The guild's mastery level in a kind, 1 to 99. */
export function masteryLevelOf(kind) {
    return kind ? masteryLevelAt(xpOf(kind), masteryCurve()) : 1;
}

/** The mastery level of the kind a Token on the mat counts as now (1 for a Token of no kind). */
export function masteryLevelOfToken(instance) {
    return masteryLevelOf(instance ? kindOfToken(instance, getTokenType(instance.typeId), getTokenType) : null);
}
