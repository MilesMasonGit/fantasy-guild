// planting on Farmland: the pick that takes the seeds, what it grows into, a Field going back, clearing

import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS } from './boardEvents.js';
import { GameState } from '../../state/GameState.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { plantTermsOf } from '../../config/registries/tokenConstants.js';
import { EFFECT_TYPES, TARGET_CATEGORIES } from '../effects/constants.js';
import { guildHeroes } from '../hero/summoned.js';
import { noteTokenBuilt } from '../progression/collectionLog.js';
import * as BoardState from './BoardState.js';
import * as InputAllocator from './InputAllocator.js';
import * as EffectActions from './EffectActions.js';
import * as Foundations from './Foundations.js';
import * as SiteRules from './SiteRules.js';
import * as Demolition from './Demolition.js';
import * as StationRecipe from './StationRecipe.js';
import * as SpriteLayer from './SpriteLayer.js';
import * as Respawn from './Respawn.js';
import { heroSkillLevel } from './RecipeList.js';
import { resolveAxis } from './TileModifiers.js';
import { sureOrRolled } from './CycleSavings.js';
import {
    CLOCK, plantingRecipe, growingRecipe, isGrowing, seedsIn, foundationUnder, clearsToFoundation
} from './plantingState.js';

/**
 * ⭐ Farmland grows what the player picks (`tokenConstants.plantTermsOf`).
 *
 * - **The pick** ({@link plant}): the planting recipe's seeds leave the Bank, then the loot on the
 *   mat, at that moment (no hero works it; the guild's best level in the recipe's skill must reach
 *   its own), and the Farmland holds `growing: { recipeId, seeds }`.
 * - **Growing**: `TimedChanges`' `planting` row counts `clocks.plantMs` up to the recipe's
 *   `plant.growMs` with the Grow Time that reaches the Farmland (`plantingState.growMsOf`).
 * - **Becoming** ({@link grownUp}): the Farmland becomes the recipe's Token in place, its charges
 *   full with the Abundance in reach, standing on its Farmland (`builtOn`) and remembering what was
 *   planted and what the Farmland itself cost (`planted`). Counted as built (`TOKEN_BUILT`).
 * - **A Field's end** ({@link returnHome}): a Token that `returnsToFoundation`, standing on one, rests
 *   at its last charge in `Respawn`'s `return` mode and becomes its Farmland again, empty, on the next
 *   tick. The Evergreen perk (Free Replant) on that last harvest gives the seeds back
 *   ({@link lastHarvest}).
 * - **Clearing** ({@link finishClearing}): a demolition of growing Farmland empties it (its seeds
 *   lost); of a Token grown on Farmland gives the Farmland back. Anything else clears as before.
 *
 * Nothing here reads the wall clock; nothing draws but the Evergreen roll (only when a rule reaches
 * it, and not at a sure 100) and the seeds it drops as loot.
 */

/** Why a pick is refused ({@link pickRefusal}). */
export const REFUSAL = Object.freeze({
    GONE: 'gone',
    NOT_FOUNDATION: 'not_foundation',
    NOT_OFFERED: 'not_offered',
    MARKED: 'marked',
    GROWING: 'growing',
    LEVEL: 'level',
    SEEDS: 'seeds',
    SITE: 'site'
});

/** The guild's best level in `skill`: its heroes', never a Summoned worker's. */
export function guildLevelIn(skill) {
    let best = 0;
    for (const hero of guildHeroes(GameState.state?.heroes)) best = Math.max(best, heroSkillLevel(hero, skill));
    return best;
}

/**
 * Why `recipeId` cannot be planted on this Foundation now, or null when it can:
 * `{ code, ... }`, `code` one of {@link REFUSAL}.
 * - `level`: `{ skill, level, best }`, the recipe's skill and level and the guild's best in it;
 * - `seeds`: `{ missing: [{ itemId, needed, available }] }`, counting the Bank and the loot on the mat;
 * - `site`: `{ text }`, what the Token it grows into needs of the ground where the Farmland stands.
 */
export function pickRefusal(instance, recipeId) {
    const token = instance?.id ? BoardState.getTokenById(instance.id) : null;
    if (!token) return { code: REFUSAL.GONE };
    const def = getTokenType(token.typeId);
    if (!def?.foundation) return { code: REFUSAL.NOT_FOUNDATION };
    const recipe = plantingRecipe(def, recipeId);
    const terms = plantTermsOf(recipe);
    if (!recipe || !terms?.tokenId || !getTokenType(terms.tokenId)) return { code: REFUSAL.NOT_OFFERED };
    if (Demolition.isMarked(token)) return { code: REFUSAL.MARKED };
    if (isGrowing(token, def)) return { code: REFUSAL.GROWING };
    const level = StationRecipe.recipeLevel(recipe);
    const skill = typeof recipe.skill === 'string' && recipe.skill ? recipe.skill : null;
    if (level > 0) {
        const best = skill ? guildLevelIn(skill) : 0;
        if (best < level) return { code: REFUSAL.LEVEL, skill, level, best };
    }
    const check = InputAllocator.checkInputs(terms.seeds);
    if (!check.ok) return { code: REFUSAL.SEEDS, missing: check.missing };
    const site = SiteRules.buildRefusal(token, terms.tokenId);
    if (site) return { code: REFUSAL.SITE, text: site };
    return null;
}

/**
 * ⭐ Plant `recipeId` on this Foundation: its seeds are taken now and it starts growing. A build the
 * Foundation had picked (Construction's) is dropped, and its half-done cycle with it.
 *
 * @returns {{ success: true } | { success: false, refusal: object }}
 */
export function plant(instance, recipeId) {
    const refusal = pickRefusal(instance, recipeId);
    if (refusal) return { success: false, refusal };
    const token = BoardState.getTokenById(instance.id);
    const recipe = plantingRecipe(getTokenType(token.typeId), recipeId);
    const { seeds } = plantTermsOf(recipe);
    if (!InputAllocator.consumeInputs(seeds)) return { success: false, refusal: { code: REFUSAL.SEEDS, missing: InputAllocator.checkInputs(seeds).missing } };

    StationRecipe.clearSelection(token);
    StationRecipe.clearSecondRecipe(token);
    if (token.cycleElapsedMs > 0) {
        token.cycleElapsedMs = 0;
        EventBus.publish(BOARD_EVENTS.PROGRESS, { instanceId: token.id, percent: 0 });
    }
    token.growing = { recipeId: recipe.id, seeds: seeds.map(s => ({ itemId: s.itemId, quantity: s.quantity })) };
    const clocks = token.clocks && typeof token.clocks === 'object' ? token.clocks : (token.clocks = {});
    clocks[CLOCK] = 0;
    EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: token.id, typeId: token.typeId });
    return { success: true };
}

/**
 * The growth is done (`TimedChanges`' `planting` row): the Foundation becomes what was planted, in
 * place. Null, the clock held full and asked again next tick, while it has no room.
 */
export function grownUp(instance, def) {
    const recipe = growingRecipe(instance, def);
    const typeId = plantTermsOf(recipe)?.tokenId;
    if (!typeId || !Foundations.hasRoomToBuild(instance, typeId)) return null;
    const planted = { recipeId: recipe.id, ...(instance.paid ? { foundationPaid: instance.paid } : {}) };
    const next = EffectActions.transformInstance(instance, typeId, {
        fixPlaced: true, cause: 'grow', extra: { builtOn: instance.builtOn || instance.typeId, planted }
    });
    if (!next) return null;
    const full = Respawn.fullChargesOf(next);
    if (full != null && full !== next.usesRemaining) next.usesRemaining = full;
    noteTokenBuilt(typeId);
    EventBus.publish(BOARD_EVENTS.TOKEN_BUILT, { instanceId: next.id, typeId, fromTypeId: instance.typeId, heroId: null });
    return next;
}

/**
 * The Token this one stands on, back in its place, empty, with what that Foundation had cost, or
 * null when it has no room. `cause` is said with the change (`TOKEN_TRANSFORMED`).
 */
function backToFoundation(instance, cause) {
    const typeId = foundationUnder(instance);
    if (!typeId) return null;
    const paid = instance.planted?.foundationPaid;
    return EffectActions.transformInstance(instance, typeId, {
        fixPlaced: true, cause, extra: paid ? { paid } : undefined
    });
}

/** A Field's last harvest is done (`TimedChanges`' `return` row): it becomes its Farmland again. */
export function returnHome(instance) {
    return backToFoundation(instance, 'return');
}

/**
 * The cycle that has just ended spent this Token's last charge and it goes back to its Farmland
 * (`Respawn.restingMode` is `return`): the Evergreen perk, Free Replant, that reaches it for `heroId`,
 * narrowed to its skill, gives back the seeds it was planted with, dropped where it stands. Asked only
 * then, so it draws nothing otherwise, and nothing at 100.
 */
export function lastHarvest(instance, def, heroId = null) {
    if (Respawn.restingMode(instance, def) !== Respawn.RETURN) return;
    const recipe = plantingRecipe(getTokenType(foundationUnder(instance)), instance.planted?.recipeId);
    const seeds = plantTermsOf(recipe)?.seeds;
    if (!seeds?.length) return;
    const skill = typeof def?.config?.skill === 'string' && def.config.skill ? def.config.skill : TARGET_CATEGORIES.ALL;
    if (!sureOrRolled(resolveAxis(instance.id, EFFECT_TYPES.FREE_REPLANT, 0, skill, heroId || undefined))) return;
    const source = { centre: { x: instance.x, y: instance.y } };
    for (const { itemId, quantity } of seeds) {
        if (getItem(itemId)) SpriteLayer.addSprite('item', itemId, quantity, source);
    }
}

/**
 * What clearing this Token would lose, for the prompt that asks first: the seeds a growing Farmland
 * holds (`[{ itemId, quantity }]`), else none.
 */
export function clearLoses(instance) {
    return isGrowing(instance) ? seedsIn(instance) : [];
}

/**
 * What clearing this Token does, for the card: `'empty'` (growing Farmland: emptied, its seeds
 * lost), `'foundation'` (grown on Farmland: the Farmland comes back), or `'remove'` (as any
 * demolition).
 */
export function clearingOf(instance) {
    if (isGrowing(instance)) return 'empty';
    return clearsToFoundation(instance) ? 'foundation' : 'remove';
}

/**
 * A demolition's work is done (`BoardRunner`): growing Farmland is emptied, a Token grown on
 * Farmland becomes it again. True when handled here; false for anything else, which
 * `Demolition.finish` takes off the mat as before.
 */
export function finishClearing(instance, { heroId = null } = {}) {
    const token = instance?.id ? BoardState.getTokenById(instance.id) : null;
    if (!token) return false;
    const at = { x: token.x, y: token.y };
    if (isGrowing(token)) {
        delete token.growing;
        if (token.clocks && CLOCK in token.clocks) delete token.clocks[CLOCK];
        Demolition.unmark(token);
        if (heroId) EventBus.publish(BOARD_EVENTS.HERO_MOVED, { heroId, ...at });
        return true;
    }
    if (!clearsToFoundation(token)) return false;
    const back = backToFoundation(token, 'clear');
    if (!back) return false;
    EventBus.publish(BOARD_EVENTS.TOKEN_DEMOLISHED, { instanceId: token.id, typeId: token.typeId, ...at, heroId, into: back.id });
    if (heroId) EventBus.publish(BOARD_EVENTS.HERO_MOVED, { heroId, ...at });
    EventBus.publish(BOARD_EVENTS.ADJACENCY_DIRTY, { points: [at] });
    return true;
}

export { isGrowing, growingRecipe, nextGrowing, seedsIn, plantingRecipesOf, plantsOn, returnsHome, clearsToFoundation, foundationUnder } from './plantingState.js';
