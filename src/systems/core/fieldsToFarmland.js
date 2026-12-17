import { getTokenType, getAllTokenTypes, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { getRecipe, recipesForFoundation } from '../../config/registries/recipePoolRegistry.js';
import { fieldOf, plantTermsOf, returnsToFoundation } from '../../config/registries/tokenConstants.js';
import { logger } from '../../utils/Logger.js';

/**
 * A save written while a Field grew its own crop (`Fields.js`: a station with a `field` block,
 * its crops its recipes), loaded after the content made it Farmland's work (a Farmland Foundation,
 * its crops planting recipes that keep their ids, the Field an ordinary Token that goes back to its
 * Farmland, `Planting.js`). Each old Field on every mat is carried over as the content now says:
 *
 * - **growing**: the Farmland, growing that crop's planting, with the time it has grown so far
 *   (`clocks.fieldMs` becomes `clocks.plantMs`);
 * - **ripe**, whole or part harvested: what the planting grows into, standing on its Farmland
 *   (`builtOn`, `planted`), holding the harvests it had left;
 * - **empty**, stopped for a seed, or holding a crop the content no longer plants: the Farmland,
 *   empty.
 *
 * It keeps its instance id, so a hero's order, a demolition mark and the mat's place stay with it.
 * What the Field cost (`paid`: the Farmland's price and the build's materials) stays on the
 * Farmland, or on what grew as the Farmland's (`planted.foundationPaid`), so selling the Farmland
 * back gives all of it. A seed a crop still owed (the old Field paid it at the first harvest) is
 * forgiven: the planting holds no seeds it never took.
 *
 * An old Field is a Token whose type is no Field now and that holds a Field's saved state, a pick
 * that is now a planting (stopped before it ever sowed), or, on a type that goes back to its
 * Foundation, no charge count and nothing planted (a station's copy, which never counted any: it
 * would otherwise never run out). A Token of a type the content no longer has, standing on a
 * Foundation that plants (a Herb Garden never sown), becomes that Foundation, empty.
 *
 * ⚠️ Keyed on the content in force, not on the save's version: while a Field is still a Field it
 * does nothing. A Farmland is a Foundation whose planting recipes it can find: the one it stands
 * on (`builtOn`), else the first that plants the crop, else the first that grows the Token's type,
 * else the first that plants anything. With none, the Token is left as it was.
 *
 * Pure apart from the registries it reads and one log line; returns the same object when nothing
 * needed changing.
 */
export function fieldsToFarmland(state) {
    if (!isPlainObject(state)) return state;
    const carried = [];
    const out = onEveryBoard(state, board => boardCarried(board, carried));
    if (carried.length) logger.info('SaveMigration', `Carried ${carried.length} old Field(s) over to Farmland: ${carried.join(', ')}`);
    return out;
}

function boardCarried(board, carried) {
    if (!isPlainObject(board) || !isPlainObject(board.tokens)) return board;
    let tokens = board.tokens;
    for (const [id, t] of Object.entries(board.tokens)) {
        const next = tokenCarried(t);
        if (next === t) continue;
        if (tokens === board.tokens) tokens = { ...board.tokens };
        tokens[id] = next;
        carried.push(`${t.typeId} → ${next.typeId}`);
    }
    return tokens === board.tokens ? board : { ...board, tokens };
}

/** One saved Token as the content now says, or the same object when it is no old Field. */
export function tokenCarried(t) {
    if (!isPlainObject(t)) return t;
    const def = getTokenType(t.typeId);
    if (def && fieldOf(def)) return t;
    const saved = isPlainObject(t.field) ? t.field : null;
    const pick = typeof t.selectedRecipeId === 'string' && t.selectedRecipeId ? t.selectedRecipeId : null;
    const pickPlants = !!pick && !def?.foundation && plantTermsOf(getRecipe(pick)) != null;
    const uncounted = !!def && returnsToFoundation(def) && t.usesRemaining == null && !isPlainObject(t.planted);
    const goneOnFoundation = !def && !!plantingFoundation(t.builtOn);
    if (!saved && !pickPlants && !uncounted && !goneOnFoundation) return t;

    const cropId = typeof saved?.cropId === 'string' && saved.cropId ? saved.cropId : null;
    const farmland = farmlandFor(t, cropId || (pickPlants ? pick : null));
    if (!farmland) return t;
    const recipe = cropId ? recipesForFoundation(getTokenType(farmland)).find(r => r.id === cropId && plantTermsOf(r)) : null;
    const terms = plantTermsOf(recipe);
    const ripe = !!saved && (saved.ripe === true || Number(saved.load) > 0);

    const next = { ...t };
    delete next.field;
    delete next.selectedRecipeId;
    const clocks = isPlainObject(t.clocks) ? { ...t.clocks } : null;
    const grown = clocks && Number.isFinite(Number(clocks.fieldMs)) ? Math.max(0, Number(clocks.fieldMs)) : 0;
    if (clocks) delete clocks.fieldMs;

    if (terms && ripe && getTokenType(terms.tokenId)) {
        next.typeId = terms.tokenId;
        next.builtOn = farmland;
        next.planted = { recipeId: recipe.id, ...(isPlainObject(t.paid) ? { foundationPaid: t.paid } : {}) };
        delete next.paid;
        next.usesRemaining = harvestsLeft(saved) ?? tokenStartingUses(terms.tokenId);
    } else {
        next.typeId = farmland;
        delete next.builtOn;
        delete next.usesRemaining;
        delete next.cycleElapsedMs;
        if (terms) {
            next.growing = { recipeId: recipe.id, seeds: saved.seedOwed ? [] : terms.seeds.map(s => ({ itemId: s.itemId, quantity: s.quantity })) };
            (clocks || (next.clocks = {})).plantMs = grown;
        }
    }
    if (clocks) next.clocks = clocks;
    if (next.clocks && !Object.keys(next.clocks).length) delete next.clocks;
    return next;
}

/** The Foundation type `typeId`, when the content has it and it plants something; else null. */
function plantingFoundation(typeId) {
    const def = typeof typeId === 'string' ? getTokenType(typeId) : null;
    return def?.foundation && recipesForFoundation(def).some(r => plantTermsOf(r)) ? typeId : null;
}

/** The Farmland an old Field becomes, as the module note says, or null. */
function farmlandFor(t, cropId) {
    if (typeof t.builtOn === 'string' && getTokenType(t.builtOn)?.foundation) return t.builtOn;
    const foundations = Object.entries(getAllTokenTypes())
        .filter(([, def]) => def?.foundation)
        .map(([id, def]) => ({ id, plantings: recipesForFoundation(def).filter(r => plantTermsOf(r)) }))
        .filter(f => f.plantings.length);
    const first = (test) => foundations.find(f => f.plantings.some(test))?.id || null;
    return (cropId && first(r => r.id === cropId))
        || first(r => plantTermsOf(r).tokenId === t.typeId)
        || foundations[0]?.id
        || null;
}

/** The harvests a ripe Field's saved state still holds (`Fields.harvestsLeft`), or null when it names none. */
function harvestsLeft(saved) {
    for (const value of [saved.left, saved.load, saved.full]) {
        const n = Math.floor(Number(value));
        if (Number.isFinite(n) && n >= 1) return n;
    }
    return null;
}

/** `state` with `edit` applied to the live board and every Region's, sharing what it leaves alone. */
function onEveryBoard(state, edit) {
    let out = state;
    const board = edit(state.board);
    if (board !== state.board) out = { ...out, board };
    const regions = state.atlas?.regions;
    if (isPlainObject(regions)) {
        let changed = false;
        const next = {};
        for (const [id, r] of Object.entries(regions)) {
            const b = isPlainObject(r?.board) ? edit(r.board) : r?.board;
            if (b !== r?.board) { changed = true; next[id] = { ...r, board: b }; } else next[id] = r;
        }
        if (changed) out = { ...out, atlas: { ...state.atlas, regions: next } };
    }
    return out;
}

function isPlainObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}
