// What each item tag means. The meanings are words for the player, so
// they live in the strings file, section `itemTags` of `src/i18n/en.json`, one line a tag, keyed
// by the tag's name in camelCase ("Seafood" -> `seafood`). Edit them there.

import { t } from '../../../i18n/index.js';
import { doseLengthText } from '../../../systems/hero/ConsumptionSystem.js';
import { DOSE } from '../../../systems/core/consumableRule.js';

/** A tag's key in the strings file's `itemTags` section: its letters and digits, first one lower case. */
export function tagKey(tag) {
    const word = String(tag ?? '').replace(/[^A-Za-z0-9]/g, '');
    return word ? word[0].toLowerCase() + word.slice(1) : '';
}

/**
 * What a tag does in the game, in one line; null when nobody has written one yet. A line may say
 * how long a drink (`{cycles}`) or an elixir (`{fights}`) lasts: the guild's now, Long-lasting
 * Brews included ("10–11" while a fresh one may last either), or a scroll (`{scrollCycles}`,
 * `{scrollFights}`). Draws nothing.
 */
export function tagExplanation(tag) {
    const key = tagKey(tag);
    if (!key) return null;
    const path = `itemTags.${key}`;
    const line = t(path, {
        cycles: doseLengthText(DOSE.DRINK), fights: doseLengthText(DOSE.ELIXIR),
        scrollCycles: doseLengthText(DOSE.SCROLL), scrollFights: doseLengthText(DOSE.FIGHT_SCROLL)
    });
    return line === path ? null : line;
}
