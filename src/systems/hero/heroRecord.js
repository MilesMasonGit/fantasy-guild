// a roster record by id, read straight from state

import { GameState } from '../../state/GameState.js';

/**
 * The roster record `heroId` (a hero or a Summoned worker), or null.
 *
 * ⚠️ Not through `HeroManager.getHero`: that rehydrates the hero as a side effect, and the flag
 * chooser and the board runner ask this every tick; they must not rebuild a hero's modifiers (or
 * crash on a half-made record).
 */
export function heroRecord(heroId) {
    if (!heroId) return null;
    return (GameState.state?.heroes || []).find(h => h?.id === heroId) || null;
}
