// How a Summoned worker is drawn: its own art, or the enemy it copies until its own is drawn

import { resolveSpritePath } from '../../utils/AssetManager.js';
import { isSummonType, summonOf } from './summonRules.js';

/**
 * The look a borrowed enemy sprite wears, so a summon reads as the guild's and not a hostile copy.
 * Null draws the enemy's art as it is. The owner picks it from a screenshot page
 * (`docs/active/research/summon_look/`); the pick is this value and the generated images it names.
 */
export const BORROWED_LOOK = null;

/** A Token's own art name, as `tokenSpritePath` reads it: its `sprite`, else its id. */
function ownArtOf(def) {
    return def?.sprite || def?.id || null;
}

/** `isEnemyDef`'s test, repeated: `enemyProfile.js` imports the Token registry, which imports this. */
function isEnemy(def) {
    return def?.enemy?.level != null;
}

/**
 * How summon Token `def` is drawn, everywhere a summon is drawn (its Token art and the Summoned
 * worker's figure): `{ sprite, borrowed, look }`.
 *
 * - Its own art when that resolves to a file: a summon sprite dropped into `public/assets/` wins.
 * - Else the art of the enemy its block names (`summon.of`), `borrowed`, wearing {@link BORROWED_LOOK}.
 * - Else `sprite` null: nothing to draw, as before (the content audit names an `of` that is no enemy).
 *
 * `tokenOf(typeId)` looks a Token type up, so this module needs no registry. Null for a Token that
 * is no summon.
 */
export function summonLook(def, tokenOf) {
    if (!isSummonType(def)) return null;
    const own = ownArtOf(def);
    if (own && resolveSpritePath(own)) return { sprite: own, borrowed: false, look: null };
    const of = summonOf(def).of;
    const enemy = of && typeof tokenOf === 'function' ? tokenOf(of) : null;
    const enemyArt = isEnemy(enemy) ? ownArtOf(enemy) : null;
    if (enemyArt && resolveSpritePath(enemyArt)) return { sprite: enemyArt, borrowed: true, look: BORROWED_LOOK };
    return { sprite: null, borrowed: false, look: null };
}
