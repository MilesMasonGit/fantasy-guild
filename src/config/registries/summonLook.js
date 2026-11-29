// How a Summoned worker is drawn: its own art, or the enemy it copies until its own is drawn

import { resolveSpritePath } from '../../utils/AssetManager.js';
import { isSummonType, summonOf } from './summonRules.js';
import { SUMMON_LOOK, summonLookPath } from '../spriteFx.js';

/**
 * The look a borrowed enemy sprite wears, so a summon reads as the guild's and not a hostile copy:
 * `SUMMON_LOOK`'s, a recoloured copy of the enemy's art the sprite-fx generator makes, with a ring
 * the mat draws while it rests. Null would draw the enemy's art as it is.
 */
export const BORROWED_LOOK = SUMMON_LOOK.name;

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
 * - Else the art of the enemy its block names (`summon.of`), `borrowed`, wearing {@link BORROWED_LOOK}:
 *   `sprite` is then the generated copy's path (`_gen/sprite-fx/summon-…/assets/…`), which
 *   `resolveSpritePath` hands back as it is, so every place that draws a summon draws the look.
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
    const enemyPath = enemyArt ? resolveSpritePath(enemyArt) : null;
    if (enemyPath) {
        // Art the generator makes no copy of (a sheet, art outside the enemies' folder) is drawn as it is.
        const tinted = BORROWED_LOOK ? summonLookPath(enemyPath) : null;
        return tinted ? { sprite: tinted, borrowed: true, look: BORROWED_LOOK } : { sprite: enemyArt, borrowed: true, look: null };
    }
    return { sprite: null, borrowed: false, look: null };
}
