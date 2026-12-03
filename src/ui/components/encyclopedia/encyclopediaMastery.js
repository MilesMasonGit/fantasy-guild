// the Encyclopedia's reading of a node's, enemy's or crop's Science mastery

import * as Mastery from '../../../systems/progression/Mastery.js';
import { masteryViewOf } from '../board/laboratoryCard.js';
import { KIND } from './encyclopediaModel.js';

/**
 * The guild's mastery of an entry's kind, as the cards' dial shows it (`laboratoryCard.masteryViewOf`),
 * or null for an entry whose kind has no mastery. A Token's or enemy's kind is its type's (an Oak
 * Stump's is Oak's); a crop recipe's is the recipe.
 *
 * @param {{kind: string, id: string}} entry an Encyclopedia entry
 */
export function entryMasteryOf(entry, view = (kind) => masteryViewOf(kind)) {
    if (!entry?.id) return null;
    const kind = entry.kind === KIND.TOKEN || entry.kind === KIND.ENEMY ? Mastery.kindOfTypeId(entry.id)
        : entry.kind === KIND.RECIPE ? entry.id : null;
    return kind ? view(kind) : null;
}
