import { getTokenType, tokenName } from '../../../config/registries/tokenRegistry.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { plantTermsOf, returnsToFoundation } from '../../../config/registries/tokenConstants.js';
import { isSpawner } from '../../../systems/board/SpawnerSystem.js';
import * as Planting from '../../../systems/board/Planting.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { availableOf } from '../../../systems/board/InputAllocator.js';
import { growTimeOf } from '../../../systems/board/TileModifiers.js';
import { recipeLevel } from '../../../systems/board/StationRecipe.js';
import { matchesSearch, SPOILER_COUNT } from '../../../systems/board/RecipeList.js';
import { levelNeed } from '../../../systems/core/levelNeed.js';
import { t } from '../../../i18n/index.js';

/**
 * The list Farmland's card flips to, as plain data: its planting recipes in three groups by what
 * each grows into, each row with its seeds, its growing time here and, when it cannot be picked
 * now, why (`Planting.pickRefusal`). Every engine read comes through `src`, so a test can pin the
 * list without a mat.
 */

/** The three groups, in the list's order. */
export const PLANT_GROUP = Object.freeze({ FIELD: 'field', BUSH: 'bush', ORCHARD: 'orchard' });

const GROUP_LABEL = Object.freeze({
    [PLANT_GROUP.FIELD]: 'planting.groupFields',
    [PLANT_GROUP.BUSH]: 'planting.groupBushes',
    [PLANT_GROUP.ORCHARD]: 'planting.groupOrchards'
});

/**
 * The group of what a planting grows into: a Token that goes back to its Farmland is a Field, a
 * spawner an Orchard or a Forest, anything else a Bush.
 */
export function plantGroupOf(def) {
    if (returnsToFoundation(def)) return PLANT_GROUP.FIELD;
    if (isSpawner(def)) return PLANT_GROUP.ORCHARD;
    return PLANT_GROUP.BUSH;
}

export function livePlantingSources() {
    return {
        typeOf: getTokenType,
        tokenName: (id) => tokenName(id) || id,
        itemName: (id) => getItem(id)?.name || id,
        instanceOf: BoardState.getTokenById,
        recipesOf: (def) => [...Planting.plantingRecipesOf(def).values()],
        refusal: Planting.pickRefusal,
        guildLevel: Planting.guildLevelIn,
        available: availableOf,
        growTime: growTimeOf
    };
}

/** "2 Wheat Seed", "2 Wheat Seed and 1 Acorn". */
function seedsSpoken(lines, src) {
    return lines.map(l => `${l.count} ${src.itemName(l.itemId)}`).join(t('tokenTimers.and'));
}

/**
 * Why a row cannot be picked, in words, or null when it can: the seeds short and by how many, the
 * skill and level (with the level writer's icons), the ground's own sentence, else a plain refusal.
 * @returns {{ code: string, text: string, icons?: object[] }|null}
 */
export function refusalWords(refusal, src = livePlantingSources()) {
    if (!refusal) return null;
    switch (refusal.code) {
        case Planting.REFUSAL.SEEDS: {
            const short = (refusal.missing || []).map(m => ({ itemId: m.itemId, count: Math.max(1, Math.ceil((Number(m.needed) || 0) - (Number(m.available) || 0))) }));
            return { code: refusal.code, text: t('planting.short', { seeds: seedsSpoken(short, src) }) };
        }
        case Planting.REFUSAL.LEVEL: {
            const words = refusal.skill ? levelNeed(refusal.skill, refusal.level) : null;
            return words ? { code: refusal.code, text: words.text, icons: words.icons } : { code: refusal.code, text: t('planting.cantNow') };
        }
        case Planting.REFUSAL.SITE:
            return { code: refusal.code, text: refusal.text || t('planting.cantNow') };
        default:
            return { code: refusal.code, text: t('planting.cantNow') };
    }
}

/**
 * Farmland's planting list: `[{ group, label, rows }]`, a group with no row left out. Rows are by
 * level within a group; those past the guild's level show up to `SPOILER_COUNT` per group, and none
 * while searching. A row: `{ id, recipe, level, skill, typeId, name, seeds: [{ itemId, name, need,
 * have, short }], growMs, baseGrowMs, best, refusal: refusalWords | null }`, `best` the guild's level
 * in the row's skill and `growMs` the growing time on this Farmland.
 */
export function plantingGroupsOf(def, instanceId = null, { query = '' } = {}, src = livePlantingSources()) {
    const instance = instanceId != null ? src.instanceOf(instanceId) : null;
    const searching = String(query || '').trim() !== '';
    const byGroup = new Map(Object.values(PLANT_GROUP).map(g => [g, []]));
    const rows = src.recipesOf(def)
        .map((recipe, order) => ({ recipe, order, level: recipeLevel(recipe) }))
        .sort((a, b) => (a.level - b.level) || (a.order - b.order));
    for (const { recipe, level } of rows) {
        const terms = plantTermsOf(recipe);
        const into = terms?.tokenId ? src.typeOf(terms.tokenId) : null;
        if (!into) continue;
        if (searching && !matchesSearch(recipe, query)) continue;
        const skill = typeof recipe.skill === 'string' && recipe.skill ? recipe.skill : null;
        const refusal = instance ? src.refusal(instance, recipe.id) : null;
        const growMs = instance ? (Number(src.growTime(instance, terms.growMs, skill)) || terms.growMs) : terms.growMs;
        byGroup.get(plantGroupOf(into)).push({
            id: recipe.id, recipe, level, skill, typeId: terms.tokenId, name: src.tokenName(terms.tokenId),
            seeds: terms.seeds.map(s => {
                const have = Math.floor(src.available(s.itemId) || 0);
                return { itemId: s.itemId, name: src.itemName(s.itemId), need: s.quantity, have, short: have < s.quantity };
            }),
            growMs, baseGrowMs: terms.growMs, best: skill ? src.guildLevel(skill) : 0,
            refusal: refusalWords(refusal, src)
        });
    }
    const out = [];
    for (const [group, list] of byGroup) {
        let ahead = 0;
        const shown = list.filter(row => {
            if (row.refusal?.code !== Planting.REFUSAL.LEVEL) return true;
            if (searching) return false;
            return ahead++ < SPOILER_COUNT;
        });
        if (shown.length) out.push({ group, label: t(GROUP_LABEL[group]), rows: shown });
    }
    return out;
}
