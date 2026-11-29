// the Encyclopedia's line on a node kind's Science mastery

import { t } from '../../../i18n/index.js';
import * as Mastery from '../../../systems/progression/Mastery.js';
import { masteryViewOf } from '../board/laboratoryCard.js';
import { KIND } from './encyclopediaModel.js';

/**
 * What a box's card says of the guild's mastery of its kind: its level and the next step's buff, or
 * that the kind is fully mastered. A Token's kind is its type's (an Oak Stump's is Oak's); a crop
 * recipe's is the recipe. None for an entry whose kind has no mastery.
 *
 * @param {{kind: string, id: string}} entry an Encyclopedia entry
 * @returns {string[]}
 */
export function masteryLinesOf(entry, view = (kind) => masteryViewOf(kind)) {
    if (!entry?.id) return [];
    const kind = entry.kind === KIND.TOKEN ? Mastery.kindOfTypeId(entry.id) : entry.kind === KIND.RECIPE ? entry.id : null;
    const mastery = kind ? view(kind) : null;
    if (!mastery) return [];
    const lines = [t('encyclopedia.mastery', { kind: mastery.name, level: mastery.level, maxLevel: mastery.maxLevel })];
    if (mastery.mastered) lines.push(t('encyclopedia.masteryFull'));
    else if (mastery.next) lines.push(t('encyclopedia.masteryNext', { level: mastery.next.level, buff: mastery.next.buff, toGo: mastery.next.toGo }));
    return lines;
}
