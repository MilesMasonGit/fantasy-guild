// a Field grows its own crop: empty, growing, ripe

import { getTokenType, registryVersion } from '../../config/registries/tokenRegistry.js';
import { fieldOf, cropTermsOf } from '../../config/registries/tokenConstants.js';
import { recipesForToken, listRecipes } from '../../config/registries/recipePoolRegistry.js';
import { EFFECT_TYPES, TARGET_CATEGORIES } from '../effects/constants.js';
import { EventBus } from '../core/EventBus.js';
import { BOARD_EVENTS, ALERT } from './boardEvents.js';
import * as Growth from './Growth.js';
import { growTimeOf, resolveAxis, kindMayHaveChanged } from './TileModifiers.js';
import * as EffectFeedback from './EffectFeedback.js';
import * as SupportLinks from './supportLinks.js';
import { sureOrRolled } from './CycleSavings.js';

/**
 * A Field is one Token that grows itself (brief 230 S4): a station (Works as Farming, kind `field`
 * or `herb_garden`) with a `field` block (`tokenConstants.fieldOf`). Its recipes are the crops it can
 * sow (`tokenConstants.cropTermsOf`); the player picks one on the Field with the station's recipe
 * picker, and the pick sticks for every sowing after.
 *
 * * **Empty**: nothing in the ground. With a crop picked it sows it on the next tick if the crop's
 *   seed (its recipe's `inputs`) is in the Bank or on the mat, taking nothing yet: the seed is owed
 *   and paid by the first harvest ({@link seedOwedOf}). Without the seed it is **stopped**: tried again every tick, saying "Needs Wheat Seed" on the growth alert channel
 *   (`Growth.setGrowthAlert`, `GROW_NEEDS_ITEM`). With nothing picked it waits for the player, as
 *   any station does ("Choose a recipe").
 * * **Growing**: its clock (`clocks.fieldMs`, a row of `TimedChanges.HANDLERS`) counts up to the
 *   crop's grow time, shortened by Grow Time from Tokens in reach (a Well) down to the standard
 *   floor (`TileModifiers.growTimeOf`, cached per Token).
 * * **Ripe**: its harvests are its charges: it ripens holding the crop's `harvests` plus the Crop
 *   Load from Tokens in reach (a Composter), read once as it ripens, and each harvest spends one. A
 *   Farming hero harvests it like any work: each cycle makes the crop's outputs; the first also
 *   takes the seed the crop was sown with, as any work cycle takes its inputs as it ends (it waits
 *   while the seed is gone); and **the last harvest sows again** with the pick ({@link harvested},
 *   from `BoardRunner`), or stops without a seed.
 *
 * Saved on the instance as `field: { cropId, ripe, left, full, seedOwed }`: `cropId` is the crop in
 * the ground (absent: empty), `ripe` true once it has ripened, `left` the harvests it still holds,
 * `full` the harvests it ripened with, `seedOwed` true until the first harvest has paid the seed.
 * ⚠️ Older saves: a ripe state with no `left` holds the harvests it ripened with (`full`, an average
 * then, rounded); one older still counted them in `load`, which reads as ripe with that many left.
 * ⚠️ An absent `seedOwed` means nothing is owed: a crop saved while seeds were paid at sowing has
 * paid already, and a wild patch never pays for the crop it starts with. A change of pick while a crop grows or stands ripe applies at the next sowing: the crop in
 * the ground is not dug up.
 *
 * A Field that has never been touched has no `field` yet: it reads as empty, or, when its type
 * `startsWith` a crop (a map's wild wheat patch), as ripe with that crop, which is also its pick.
 * The engine writes that state on its first change ({@link settle}); reading never writes.
 *
 * ⚠️ A Field never wears out (it is a station, `wearRule.js`): its harvests are kept here, never
 * in `usesRemaining`.
 */

export const STAGE = Object.freeze({ EMPTY: 'empty', GROWING: 'growing', RIPE: 'ripe' });

/** The clock a growing crop counts on, in `instance.clocks`. */
export const CLOCK = 'fieldMs';

/** Whether a Token type is a Field (it has a `field` block). */
export function isField(def) {
    return fieldOf(def) != null;
}

/**
 * Each Field type's crops by recipe id, for the Token registry's version and the recipe count.
 * ⚠️ A station's pool is a filter over every recipe, and a Field asks for its crop on every tick, so
 * it is looked up once per type, not per ask.
 */
let crops = { version: -1, count: -1, byDef: new WeakMap() };

function cropsOf(def) {
    const version = registryVersion();
    const count = listRecipes().length;
    if (crops.version !== version || crops.count !== count) crops = { version, count, byDef: new WeakMap() };
    let byId = crops.byDef.get(def);
    if (!byId) {
        byId = new Map(recipesForToken(def).map(r => [r.id, r]));
        crops.byDef.set(def, byId);
    }
    return byId;
}

/** A crop this Field type can sow, by recipe id, or null. */
export function cropById(def, recipeId) {
    if (!recipeId || !def) return null;
    return cropsOf(def).get(recipeId) || null;
}

const EMPTY_STATE = Object.freeze({});
const wildStates = new WeakMap();

/** The crop a new copy of this type starts ripe with (`field.startsWith`), or null. */
function wildCrop(def) {
    return cropById(def, fieldOf(def)?.startsWith);
}

/** A Field's state: as saved, or what a copy never yet changed starts with. Never written here. */
function stateOf(instance, def) {
    const saved = instance?.field;
    if (saved && typeof saved === 'object') return saved;
    const wild = wildCrop(def);
    if (!wild) return EMPTY_STATE;
    let state = wildStates.get(wild);
    if (!state) {
        const { harvests } = cropTermsOf(wild);
        state = Object.freeze({ cropId: wild.id, ripe: true, left: harvests, full: harvests });
        wildStates.set(wild, state);
    }
    return state;
}

/** Whether a saved state is ripe: it has ripened, or an older save still counts harvests left. */
function isRipeState(state) {
    return state.ripe === true || Number(state.load) > 0;
}

/** The crop in the ground (growing or ripe), or null when the Field is empty. */
export function plantedCrop(instance, def = getTokenType(instance?.typeId)) {
    const { cropId } = stateOf(instance, def);
    return cropId ? cropById(def, cropId) : null;
}

/**
 * Where a Field stands: `STAGE.EMPTY`, `GROWING` or `RIPE`, or null for a Token that is not a
 * Field. A crop no longer among the Field's recipes (renamed or deleted in the CMS) reads as empty.
 */
export function stageOf(instance, def = getTokenType(instance?.typeId)) {
    if (!instance || !isField(def)) return null;
    const state = stateOf(instance, def);
    if (!state.cropId || !cropById(def, state.cropId)) return STAGE.EMPTY;
    return isRipeState(state) ? STAGE.RIPE : STAGE.GROWING;
}

/**
 * The crop picked for the next sowing: the player's pick (`selectedRecipeId`, set through the
 * station's picker), or a never-changed wild Field's starting crop. Null when nothing (valid) is
 * picked.
 */
export function pickOf(instance, def = getTokenType(instance?.typeId)) {
    const id = instance?.selectedRecipeId;
    if (id) return cropById(def, id);
    return instance && instance.field === undefined ? wildCrop(def) : null;
}

/** What the Field works and shows: the crop in the ground, or else the one picked. */
export function cropOf(instance, def = getTokenType(instance?.typeId)) {
    return plantedCrop(instance, def) || pickOf(instance, def);
}

/** Whether an empty Field is stopped: its pick's seed is not in the Bank (or on the mat). */
export function isStopped(instance) {
    return Growth.growthAlertOf(instance?.id)?.alert === ALERT.GROW_NEEDS_ITEM;
}

/**
 * The seed a stopped Field cannot sow for, as `{ itemId, needed }` (the first it is short of, and
 * what one sowing takes of it), or null when it is not stopped.
 */
export function seedNeededOf(instance, def = getTokenType(instance?.typeId)) {
    if (!isStopped(instance)) return null;
    const itemId = Growth.growthAlertOf(instance.id)?.needs?.[0];
    if (!itemId) return null;
    const seed = cropTermsOf(pickOf(instance, def)).seeds.find(s => s.itemId === itemId);
    return { itemId, needed: seed?.quantity || 1 };
}

/**
 * Why nobody can harvest this Field now, or null when they can (ripe) or when it is not the
 * Field's own business (not a Field, or nothing picked: the station's "Choose a recipe"):
 * * `ALERT.GROWING` while its crop grows, and on an empty Field about to sow its pick: on its way,
 *   so a Farming hero waits for it silently;
 * * `ALERT.GROW_NEEDS_ITEM` while it is stopped for want of a seed: nothing is on its way.
 */
export function workReason(instance, def = getTokenType(instance?.typeId)) {
    const stage = stageOf(instance, def);
    if (stage === null || stage === STAGE.RIPE) return null;
    if (stage === STAGE.GROWING) return ALERT.GROWING;
    if (!pickOf(instance, def)) return null;
    return isStopped(instance) ? ALERT.GROW_NEEDS_ITEM : ALERT.GROWING;
}

/** How long the crop in the ground takes to ripen here: its `growMs` with the Grow Time in reach, floored. */
export function growMsOf(instance, def = getTokenType(instance?.typeId)) {
    return growTimeOf(instance, cropTermsOf(plantedCrop(instance, def)).growMs);
}

/**
 * The harvests a crop ripens to hold on this Field: its `harvests` with the Crop Load in reach (a
 * Composter), a whole number, never under one. Read once, as it ripens.
 */
export function harvestsAtRipening(instance, def, crop) {
    const base = cropTermsOf(crop).harvests;
    const skill = typeof def?.config?.skill === 'string' && def.config.skill ? def.config.skill : TARGET_CATEGORIES.ALL;
    const harvests = Math.round(resolveAxis(instance.id, EFFECT_TYPES.CROP_LOAD, base, skill));
    return Number.isFinite(harvests) && harvests >= 1 ? harvests : 1;
}

/** A whole count of 0 or more from a saved number, or null when it holds none. */
function wholeCount(value) {
    const n = Number(value);
    return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

/**
 * The harvests a ripe Field still holds: as saved (`left`), else, from an older save, its old count
 * (`load`) or the harvests it ripened with (`full`), else its crop's. Null unless it is ripe.
 */
export function harvestsLeft(instance, def = getTokenType(instance?.typeId)) {
    if (stageOf(instance, def) !== STAGE.RIPE) return null;
    const state = stateOf(instance, def);
    const left = wholeCount(state.left);
    if (left != null) return left;
    const load = Math.floor(Number(state.load));
    if (load >= 1) return load;
    const full = wholeCount(state.full);
    if (full >= 1) return full;
    return cropTermsOf(plantedCrop(instance, def)).harvests;
}

/** The harvests a ripe Field ripened with, never below what it holds. Null unless it is ripe. */
export function harvestsFull(instance, def = getTokenType(instance?.typeId)) {
    const left = harvestsLeft(instance, def);
    if (left == null) return null;
    const full = wholeCount(stateOf(instance, def).full);
    return Math.max(left, full >= 1 ? full : cropTermsOf(plantedCrop(instance, def)).harvests);
}

/**
 * The state the engine is about to change, made the instance's own: a never-changed copy takes
 * its starting state (and a wild Field its pick).
 *
 * ⚠️ A crop no longer among the Field's recipes reads as empty ({@link stageOf}) but stays in the
 * save, so a crop that comes back in the next Sync is in the ground again; only a sowing of the
 * player's pick replaces it.
 */
function settle(instance, def) {
    const saved = instance.field;
    if (saved && typeof saved === 'object') return saved;
    const start = stateOf(instance, def);
    instance.field = { ...start };
    if (start.cropId && !instance.selectedRecipeId) instance.selectedRecipeId = start.cropId;
    return instance.field;
}

function announce(instance) {
    // The crop in the ground is the Field's node kind: Science's mastery of it follows (`Mastery.js`).
    kindMayHaveChanged(instance.id);
    EventBus.publish(BOARD_EVENTS.TILE_CHANGED, { instanceId: instance.id, typeId: instance.typeId });
}

/**
 * Sow the pick: with its seed in the Bank or on the mat, start it growing, its clock at `clockMs`,
 * the seed owed to the first harvest. Short of the seed the Field is stopped and says what it lacks;
 * returns null then (and when nothing is picked). `free` (Free Replant) needs no seed and owes none.
 */
function sow(instance, def, clockMs = 0, { free = false } = {}) {
    const crop = pickOf(instance, def);
    if (!crop) return null;
    const { seeds } = cropTermsOf(crop);
    const short = free ? [] : Growth.shortOfCost(seeds);
    if (short.length) {
        Growth.setGrowthAlert(instance.id, ALERT.GROW_NEEDS_ITEM, short);
        return null;
    }
    settle(instance, def);
    instance.field = seeds.length && !free ? { cropId: crop.id, seedOwed: true } : { cropId: crop.id };
    const clocks = instance.clocks && typeof instance.clocks === 'object' ? instance.clocks : (instance.clocks = {});
    clocks[CLOCK] = Math.max(0, clockMs);
    if (Growth.anyGrowthAlert()) Growth.setGrowthAlert(instance.id, null);
    announce(instance);
    return instance;
}

/** A growing crop ripens: the Field holds its harvests. */
function ripen(instance, def) {
    const crop = plantedCrop(instance, def);
    if (!crop) return null;
    const { seedOwed } = settle(instance, def);
    const full = harvestsAtRipening(instance, def, crop);
    instance.field = seedOwed ? { cropId: crop.id, ripe: true, left: full, full, seedOwed } : { cropId: crop.id, ripe: true, left: full, full };
    announce(instance);
    // Harvests a Composter added pop over the Field as it ripens.
    EffectFeedback.popBonus(instance.id, full - cropTermsOf(crop).harvests,
        () => SupportLinks.firstSupportOf(instance.id, EFFECT_TYPES.CROP_LOAD));
    return instance;
}

const NO_SEED = Object.freeze([]);

/**
 * What a harvest cycle on this Field takes as its inputs: the seed its crop was sown with while the
 * crop stands ripe and the seed is still owed, otherwise nothing. `RecipeResolver.effectiveIO` makes
 * this the Field's inputs, so the harvest is checked and paid like any work cycle.
 */
export function seedOwedOf(instance, def = getTokenType(instance?.typeId)) {
    if (stageOf(instance, def) !== STAGE.RIPE || !stateOf(instance, def).seedOwed) return NO_SEED;
    return cropTermsOf(plantedCrop(instance, def)).seeds;
}

/** Whether the Field's clock stands at zero: ripe, or empty with nothing picked to sow. */
export function clockIdle(instance, def) {
    const stage = stageOf(instance, def);
    return stage === STAGE.RIPE || (stage === STAGE.EMPTY && !pickOf(instance, def));
}

/**
 * When the Field's clock falls due: a growing crop at its grow time; an empty Field with a crop
 * picked at once; otherwise never.
 */
export function clockDueMs(instance, def) {
    const stage = stageOf(instance, def);
    if (stage === STAGE.GROWING) return growMsOf(instance, def);
    if (stage === STAGE.EMPTY && pickOf(instance, def)) return 0;
    return Infinity;
}

/**
 * The Field's clock fell due (`TimedChanges`' field row): a growing crop ripens; an empty Field
 * sows its pick. Returns the Field, or null when it could not (stopped for want of a seed: the
 * row holds the clock and tries again next tick).
 */
export function clockFired(instance, def) {
    const stage = stageOf(instance, def);
    if (stage === STAGE.GROWING) return ripen(instance, def);
    if (stage === STAGE.EMPTY) return sow(instance, def);
    return instance;
}

/**
 * A harvest cycle on this Field completed (`BoardRunner.completeCycle`, failed or not: a cycle
 * spent is a harvest spent). The cycle has paid its inputs by then, an owed seed among them. It
 * spends one of the Field's harvests; the last sows the pick again, its growth counting from the
 * moment the cycle ended (`overMs` of the tick after it), or stops the Field without a seed. A
 * `refreshed` harvest (Refresh hit) spends nothing and stays ripe; the seed it paid is still paid.
 * A `preserved` harvest (Preservation hit) paid nothing, and a seed it owed is never paid for this
 * crop (owner, 2026-11-11): the next crop owes its own as usual.
 * Free Replant (Evergreen) reaching the harvest that ends it, for `heroId`, sows the crop just
 * harvested again with no seed, if it is still the pick ({@link replantsFree}).
 */
export function harvested(instance, def, { overMs = 0, refreshed = false, heroId = null } = {}) {
    if (stageOf(instance, def) !== STAGE.RIPE) return;
    const left = harvestsLeft(instance, def) - (refreshed ? 0 : 1);
    const full = harvestsFull(instance, def);
    const cropId = plantedCrop(instance, def)?.id ?? null;
    const state = settle(instance, def);
    // Paid or, on a Preservation hit, forgiven: either way this crop owes nothing more.
    delete state.seedOwed;
    if (left > 0) {
        // An older save's state takes today's shape as it is first harvested.
        delete state.load;
        state.ripe = true;
        state.left = left;
        state.full = full;
        return;
    }
    const free = replantsFree(instance, def, cropId, heroId);
    instance.field = {};
    if (instance.clocks && CLOCK in instance.clocks) instance.clocks[CLOCK] = 0;
    // The cycle's own outputs have already landed, so a seed it dropped counts for the sowing.
    if (!sow(instance, def, overMs, { free })) announce(instance);
}

/**
 * Free Replant: whether the harvest that has just ended this Field sows crop `cropId` again with no
 * seed, by the rules that reach it for `heroId` (their perk, a Token in reach, a Hall star), narrowed
 * to its skill. Only while that crop is still the pick: a pick the player changed is a new crop,
 * sown as always. Asked only then, so it draws nothing otherwise, and nothing at 100.
 */
function replantsFree(instance, def, cropId, heroId) {
    if (!cropId || pickOf(instance, def)?.id !== cropId) return false;
    const skill = typeof def?.config?.skill === 'string' && def.config.skill ? def.config.skill : TARGET_CATEGORIES.ALL;
    return sureOrRolled(resolveAxis(instance.id, EFFECT_TYPES.FREE_REPLANT, 0, skill, heroId || undefined));
}

/**
 * The picture the Field is drawn as now, or null for its own art: its type's empty or growing
 * sprite, or the ripe sprite of the crop it holds. Null for a Token that is not a Field.
 */
export function stateSpriteOf(instance, def = getTokenType(instance?.typeId)) {
    const stage = stageOf(instance, def);
    if (!stage) return null;
    const terms = fieldOf(def);
    if (stage === STAGE.RIPE) return cropTermsOf(plantedCrop(instance, def)).ripeSprite;
    if (stage === STAGE.GROWING) return terms.growingSprite || terms.emptySprite;
    return terms.emptySprite;
}

/**
 * When a growing crop ripens, for the idle plate's timer: `{ inMs, totalMs, cropId }`, `totalMs` the
 * whole growth as sped up. Null unless the Field is growing.
 */
export function nextRipening(instance) {
    const def = getTokenType(instance?.typeId);
    if (stageOf(instance, def) !== STAGE.GROWING) return null;
    const totalMs = growMsOf(instance, def);
    const clockMs = Number(instance.clocks?.[CLOCK]) || 0;
    return { inMs: Math.max(0, totalMs - clockMs), totalMs, cropId: plantedCrop(instance, def).id };
}

/**
 * What the card and the inspection say about a Field, or null for any other Token: `{ stage,
 * cropId, pickId, left, harvests, inMs, totalMs, stopped, short }`. `cropId` is the crop in the
 * ground, `pickId` the one the next sowing uses (they differ after a change of pick); `left` the
 * harvests a ripe Field still holds and `harvests` those it ripened with (both null unless ripe);
 * `inMs`, `totalMs` count down a growing crop; `stopped` and `short` (the item ids it lacks) an
 * empty Field waiting for a seed.
 */
export function fieldState(instance) {
    const def = getTokenType(instance?.typeId);
    const stage = stageOf(instance, def);
    if (!stage) return null;
    const growing = stage === STAGE.GROWING ? nextRipening(instance) : null;
    const stopped = stage === STAGE.EMPTY && isStopped(instance);
    return {
        stage,
        cropId: plantedCrop(instance, def)?.id ?? null,
        pickId: pickOf(instance, def)?.id ?? null,
        left: harvestsLeft(instance, def),
        harvests: harvestsFull(instance, def),
        inMs: growing ? growing.inMs : null,
        totalMs: growing ? growing.totalMs : null,
        stopped,
        short: stopped ? [...(Growth.growthAlertOf(instance.id)?.needs || [])] : []
    };
}
