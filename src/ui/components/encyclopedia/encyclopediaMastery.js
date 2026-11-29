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

/**
 * The Encyclopedia's mastery page: every kind with mastery the book has an entry for, as
 * `{ nodes, enemies }` (a Field's crops among the nodes). Each row is `{ key, entry, kind, name,
 * level, maxLevel, intoLevel, levelXp, progress, mastered, next, levelText, progressText, nextText }`,
 * `next` the next ladder step (`{ level, buff }`, null at the top or with no ladder). Kinds studied
 * furthest come first, the rest by name.
 *
 * @param {{byKind: Record<string, object[]>}} book the Encyclopedia (`encyclopediaModel.encyclopedia`)
 */
export function masteryPageOf(book, { view = (kind) => masteryViewOf(kind), isKind = Mastery.isMasteryKind } = {}) {
    const masteryRowOf = (entry) => {
        const mastery = isKind(entry.id) ? view(entry.id) : null;
        if (!mastery) return null;
        const into = Math.max(0, Math.floor(mastery.intoLevel || 0));
        const need = Math.max(0, Math.floor(mastery.levelXp || 0));
        return {
            key: entry.key,
            entry,
            kind: entry.id,
            name: mastery.name || entry.name,
            level: mastery.level,
            maxLevel: mastery.maxLevel,
            xp: mastery.xp,
            intoLevel: into,
            levelXp: need,
            mastered: mastery.mastered,
            next: mastery.next ? { level: mastery.next.level, buff: mastery.next.buff } : null,
            levelText: t('encyclopedia.masteryPage.level', { level: mastery.level }),
            progressText: mastery.mastered
                ? t('encyclopedia.masteryFull')
                : t('encyclopedia.masteryPage.progress', { into: into.toLocaleString('en-US'), need: need.toLocaleString('en-US'), level: mastery.level + 1 }),
            nextText: mastery.mastered
                ? t('encyclopedia.masteryFull')
                : mastery.next ? t('encyclopedia.masteryPage.next', { level: mastery.next.level, buff: mastery.next.buff }) : null
        };
    };
    const rowsOf = (entries) => entries.map(masteryRowOf).filter(Boolean)
        .sort((a, b) => (b.level - a.level) || ((b.xp || 0) - (a.xp || 0)) || a.name.localeCompare(b.name));
    const byKind = book?.byKind || {};
    return {
        nodes: rowsOf([...(byKind[KIND.TOKEN] || []), ...(byKind[KIND.RECIPE] || [])]),
        enemies: rowsOf(byKind[KIND.ENEMY] || [])
    };
}
