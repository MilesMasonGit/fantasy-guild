import {
    getTokenType, getAllTokenTypes, getProvidedTagsWithTiers, outputRange, productionRoutes, neverWearsOutType
} from '../../../config/registries/tokenRegistry.js';
import { contextRequirementsOf, getRecipe } from '../../../config/registries/recipePoolRegistry.js';
import { getAllItems } from '../../../config/registries/itemRegistry.js';
import { neededToolOf, toolNeedPhrase, toolItemFor, toolKindLabel } from '../../../config/registries/toolKinds.js';
import { hasCatchPools, catchPoolsOf } from '../../../config/registries/catchPools.js';
import { rareTableOf, rareEntryChances } from '../../../config/registries/rareTables.js';
import { enemyProfileOf } from '../../../config/registries/enemyProfile.js';
import { kindView } from '../combat/fightView.js';
import { fieldOf, cropTermsOf, campOf, isWarCamp, chargesOf } from '../../../config/registries/tokenConstants.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { stationSkillOf } from '../../../systems/effects/statements.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as BoardCombat from '../../../systems/board/BoardCombat.js';
import * as StationRecipe from '../../../systems/board/StationRecipe.js';
import * as SecondRecipe from '../../../systems/board/SecondRecipe.js';
import * as Fields from '../../../systems/board/Fields.js';
import * as NodeLife from '../../../systems/board/NodeLife.js';
import * as Fishing from '../../../systems/board/Fishing.js';
import * as Demolition from '../../../systems/board/Demolition.js';
import * as RareTables from '../../../systems/board/RareTables.js';
import * as Planting from '../../../systems/board/Planting.js';
import { effectBreakdown } from '../../../systems/board/EffectBreakdown.js';
import { exactInputQuantity } from '../../../systems/board/InputCost.js';
import { mostByChance } from '../../../utils/RNG.js';
import { workTimeOf, resolveAxis, heroItemGrants } from '../../../systems/board/TileModifiers.js';
import { canPayLoadoutCost } from '../../../systems/hero/HeroEffects.js';
import { EFFECT_TYPES } from '../../../systems/effects/constants.js';
import { GameState } from '../../../state/GameState.js';
import { effectiveIO } from '../../../systems/board/RecipeResolver.js';
import { availableOf } from '../../../systems/board/InputAllocator.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { chanceFigure } from '../../../utils/Formatters.js';
import { landmarkLines } from '../drawer/landmarkLines.js';
import * as SupportLinks from '../../../systems/board/supportLinks.js';
import { reachRadius } from '../../../systems/board/nearby.js';
import { effectTagOf, effectTagText } from './effectBadgeText.js';
import { spotFishRows, luresIn } from './spotFish.js';
import { byLikelihood, mostLikelyDrop } from './dropBubble.js';
import { summonOf } from '../../../config/registries/summonRules.js';
import { hasAsset } from '../../../systems/core/AssetPreloader.js';
import { isHideout } from '../../../systems/board/Hideouts.js';
import { t } from '../../../i18n/index.js';
import { theftBlockOf } from './hideoutCard.js';
import { isLaboratory } from '../../../systems/board/Laboratories.js';
import { problemOf, problemText } from './problemMark.js';
import { studyBlockOf, nodeMasteryOf, campMasteryOf } from './laboratoryCard.js';
import {
    liveTimerSources, demolitionLine, leaveLine, spawnLine, growthLine, fieldTimerLine, respawnLine, produceLine, litLine
} from './tokenTimers.js';
import { statusStrips } from './statusStrip.js';
import { isEnemyDef } from '../../../config/registries/isEnemyDef.js';

/**
 * The Token card's content as plain data: which blocks it shows, top to bottom, and what each
 * says. The card component only draws this. Every engine read comes through `src`, so a test can
 * pin the order without a mat.
 */

/** The card's blocks, in the order a Token's card shows them. */
export const CARD_BLOCK = Object.freeze({
    NAME: 'name',
    STATUS: 'status',
    HP: 'hp',
    COMBAT: 'combat',
    WORK: 'work',
    CYCLE: 'cycle',
    RECIPE: 'recipe',
    SECOND: 'second',
    THEFT: 'theft',
    STUDY: 'study',
    MASTERY: 'mastery',
    LIFECYCLE: 'lifecycle',
    SUPPORT: 'support',
    DROPS: 'drops',
    MORE: 'more'
});

/**
 * Each skill's card scene until the owner draws its own: an existing picture that roughly fits.
 * A drawing saved as `assets/backgrounds/skills/b_<skill>.png` replaces it with
 * no change here. The combat styles are an enemy's and an enemy camp's.
 */
export const CARD_SCENES = Object.freeze({
    mining: 'b_mine',
    forestry: 'b_lush_forest',
    fishing: 'b_fishing',
    farming: 'b_farmland',
    smithing: 'b_smithy',
    crafting: 'b_clay_kiln',
    cooking: 'b_kitchen',
    alchemy: 'b_cellar',
    construction: 'b_guild_hall_castle',
    fletching: 'b_forest_ruins',
    tailor: 'b_fishing_village',
    enchanting: 'b_village_occult',
    faith: 'b_wishing_well',
    summoning: 'b_hidden_valley',
    crime: 'b_tavern',
    science: 'b_library',
    melee: 'b_invasion_battlefield',
    ranged: 'b_invasion_forest',
    magic: 'b_jungle_temple',
    stealth: 'b_swamp'
});

/** Where the owner's own scene for a skill goes. */
export const skillScenePath = (skill) => `assets/backgrounds/skills/b_${skill}.png`;

/** Its work is Passive Production, on the guild's lap whatever is near it (`PassiveProduction.lapMs`). */
const GUILD_HALL = 'token_guild_hall';

/** How far a spawner's activity is looked for through what it spawns and what that grows into. */
const ACTIVITY_DEPTH = 3;

/**
 * The skill or trade a Token is for: its work skill, a station's or Foundation's skill, or for a
 * spawner the activity of what it spawns (a Copper Mine spawns veins, so mining). An enemy has
 * none: its fights have no scene.
 */
export function activityOf(def, typeOf = getTokenType, depth = 0) {
    if (!def || isEnemyDef(def)) return null;
    const own = def.config?.skill || def.foundation?.skill || stationSkillOf(def);
    if (own) return own;
    if (depth >= ACTIVITY_DEPTH) return null;
    const next = [
        ...(Array.isArray(def.spawner?.spawns) ? def.spawner.spawns.map(s => s?.typeId) : []),
        def.grows?.into
    ].filter(Boolean);
    for (const id of next) {
        const found = activityOf(typeOf(id), typeOf, depth + 1);
        if (found) return found;
    }
    return null;
}

/**
 * The skill whose scene a card wears: its activity, or for an enemy its combat style, and for an
 * enemy camp the style of what it sends.
 */
export function sceneSkillOf(def, typeOf = getTokenType) {
    if (!def) return null;
    const own = enemyProfileOf(def)?.combatType;
    if (own) return own;
    const activity = activityOf(def, typeOf);
    if (activity) return activity;
    for (const s of Array.isArray(def.spawner?.spawns) ? def.spawner.spawns : []) {
        const style = enemyProfileOf(typeOf(s?.typeId))?.combatType;
        if (style) return style;
    }
    return null;
}

/**
 * The card's backdrop: the Token's own picture when the CMS names one (`cardArt`) and it
 * resolves, else its skill's scene (the owner's drawing when the art has one, else the stand-in),
 * else null (a plain card).
 * @returns {{ path: string, source: 'override'|'activity' }|null}
 */
export function cardArtOf(def, { typeOf = getTokenType, resolve = resolveSpritePath, drawn = hasAsset } = {}) {
    if (!def) return null;
    const own = typeof def.cardArt === 'string' && def.cardArt.trim() ? resolve(def.cardArt.trim()) : null;
    if (own) return { path: own, source: 'override' };
    const skill = sceneSkillOf(def, typeOf);
    if (!skill) return null;
    const scene = (drawn(skillScenePath(skill)) ? skillScenePath(skill) : null)
        || resolve(`b_${skill}`)
        || (CARD_SCENES[skill] ? resolve(CARD_SCENES[skill]) : null);
    return scene ? { path: scene, source: 'activity' } : null;
}

/**
 * A recipe's main output as the choice's picture: the Token it builds or calls, else its most likely
 * item. Null for a recipe that makes nothing (an offering).
 */
export function mainOutputOf(outputs) {
    const token = (Array.isArray(outputs) ? outputs : []).find(o => o?.tokenId);
    if (token) return { typeId: token.tokenId };
    const itemId = mostLikelyDrop(outputs);
    return itemId ? { itemId } : null;
}

/** The skills a summon works, as its choice's line: "Farming 10". */
function summonSkillsText(typeId, src) {
    const skills = summonOf(src.typeOf(typeId))?.skills || {};
    return Object.entries(skills).map(([id, level]) => t('tokenCard.skillLevel', { skill: getSkill(id)?.name || id, level })).join(', ') || null;
}

/**
 * ⚠️ The card's one read of an enemy's kinds, each with its name and what it does, shown from the
 * start. A change to how kinds are authored changes this reader alone.
 */
export function enemyKindsOnCard(profile) {
    return (profile?.kinds || []).map(kindView).filter(Boolean);
}

/** The live readers the card takes. */
export function liveCardSources() {
    return {
        ...liveTimerSources(),
        instanceOf: BoardState.getTokenById,
        heroName: (id) => (GameState.state?.heroes || []).find(h => h?.id === id)?.name || null,
        fishingOf: Fishing.fishingOf,
        poolsHere: Fishing.poolsHere,
        catchLevel: Fishing.catchLevelOf,
        bestLevel: (skillId) => Math.max(0, ...(GameState.state?.heroes || []).map(h => Number(h?.skills?.[skillId]?.level) || 0)),
        catchWeight: (instanceId, itemId, weight) => resolveAxis(instanceId, EFFECT_TYPES.CATCH_WEIGHT, weight, itemId),
        rareChance: RareTables.rareChanceAt,
        rareTable: RareTables.tableAt,
        effects: effectBreakdown,
        // The most a cycle can take of an input, as the check before it starts asks (`InputCost.costedInputs`).
        inputMost: (instance, quantity) => mostByChance(exactInputQuantity(
            instance.id, quantity, StationRecipe.workConfigOf(getTokenType(instance.typeId), instance)?.skill
        )),
        effectiveIO,
        workTime: workTimeOf,
        available: availableOf,
        selectedRecipe: StationRecipe.selectedRecipe,
        plantsOn: Planting.plantsOn,
        growingRecipe: Planting.growingRecipe,
        poolFor: StationRecipe.poolFor,
        fieldCrop: Fields.cropOf,
        charges: NodeLife.chargesOf,
        recipeOf: getRecipe,
        fightOf: BoardCombat.getFight,
        supports: (instanceId) => ({ boosts: SupportLinks.boosts(instanceId) }),
        // The engine's own list (`OutputRules.dropBonusGrants`), less a grant whose item has run out:
        // that one would not land.
        bonusGrants: (instanceId) => heroItemGrants(instanceId, EFFECT_TYPES.BONUS_DROP).filter(canPayLoadoutCost),
        demolitionConfig: Demolition.DEMOLITION_CONFIG,
        allItems: getAllItems,
        art: (def) => cardArtOf(def),
        theft: (instance, def) => theftBlockOf(instance, def),
        study: (instance, def) => studyBlockOf(instance, def),
        mastery: (instance, def) => nodeMasteryOf(instance, def),
        campMastery: (def) => campMasteryOf(def),
        workConfig: StationRecipe.workConfigOf,
        takesSecond: StationRecipe.takesSecondRecipe,
        secondOpen: SecondRecipe.isOpenNow,
        secondProblem: (instance) => {
            const problem = problemOf({ alert: instance.secondAlert || null, typeId: instance.typeId });
            return problem ? { kind: problem.kind, severity: problem.severity, text: problemText(problem, instance.id, StationRecipe.LANE.SECOND) } : null;
        }
    };
}

/** The cheapest Token type that provides `tag` at `minTier` or better, for naming a tool. */
export function toolTokenFor(tag, minTier = 1, allTypes = getAllTokenTypes()) {
    const ranked = Object.entries(allTypes || {})
        .map(([id, def]) => ({ id, rank: Number(getProvidedTagsWithTiers(def)?.[tag]) || 0 }))
        .filter(c => c.rank && c.rank >= minTier)
        .sort((a, b) => a.rank - b.rank);
    return ranked[0]?.id || null;
}

/**
 * The Token types whose work a tool or support Token `def` serves: any with a recipe that needs a
 * tag it provides. Empty for one nothing uses any more (an old save's retired anvil).
 */
export function drivenBy(def, allTypes = getAllTokenTypes(), routesOf = productionRoutes) {
    const tags = new Set(Object.keys(getProvidedTagsWithTiers(def) || {}));
    if (!tags.size) return [];
    return Object.entries(allTypes || {})
        .filter(([id]) => routesOf(id).some(r => (r.requiresContext || []).some(t => tags.has(t))))
        .map(([id]) => id);
}

function toolsOf(def, recipe, src) {
    const out = [];
    const seen = new Set();
    const add = (entry) => {
        const key = entry.typeId || entry.itemId || entry.name;
        if (seen.has(key)) return;
        seen.add(key);
        out.push(entry);
    };
    // The tool a hero must hold to work it, named by the first tool item that will do.
    const need = neededToolOf(def);
    if (need) {
        const items = src.allItems?.() || {};
        add({ itemId: toolItemFor(need, items), name: toolNeedPhrase(need, items), tag: need.kind, inHand: true });
    }
    for (const req of contextRequirementsOf(recipe)) {
        const typeId = toolTokenFor(req.tag, req.minTier, src.allTypes());
        add({ typeId, name: typeId ? src.tokenName(typeId) : req.tag, tag: req.tag });
    }
    return out;
}

/**
 * "Makes" rows, the card's Loot: item outputs only (a currency output pays nothing), most likely
 * first as the hover bubble picks (`dropBubble.byLikelihood`), the chance under 100 %.
 */
function makesOf(outputs) {
    return byLikelihood(outputs)
        .map(o => {
            const { min, max } = outputRange(o);
            const chance = o.chance == null ? 100 : Number(o.chance);
            return { itemId: o.itemId, min, max, chance: chance < 100 ? chanceFigure(chance) : null };
        });
}

/**
 * The bonus drops the working hero brings (their gear, a potion carried for the cycle), one row per
 * grant, each with its source: the gear piece's name, or the carried effect's (the item that applied
 * it is not kept with it). The card groups them by source under the Loot. Empty with nobody at work.
 */
function bonusOf(instance, src) {
    const heroId = instance && src.bonusGrants ? src.workerOf?.(instance.id) : null;
    if (!heroId) {
        if (instance) carriedHeld.delete(instance);
        return [];
    }
    const heroName = src.heroName(heroId) || heroId;
    const rows = src.bonusGrants(instance.id).map(grant => {
        const items = (grant.sourceItemIds || []).map(id => src.itemName(id));
        const quantity = Math.max(1, Number(grant.quantity) || 1);
        const chance = grant.chance == null ? 100 : Number(grant.chance);
        return {
            itemId: grant.itemId, heroId, heroName, carried: !items.length,
            source: items.length ? items.join(', ') : (grant.effectTitle || ''),
            min: quantity, max: quantity, chance: chance < 100 ? chanceFigure(chance) : null,
            text: effectTagText(grant, src.itemName)
        };
    });
    return withCarriedHeld(instance, heroId, rows);
}

/**
 * The carried bonus rows each Token's card last showed, by the Token's instance:
 * `{ heroId, rows: Map<key, row> }`. Weak, so a Token gone from the mat (or a game left) drops it.
 */
const carriedHeld = new WeakMap();

/**
 * ⚠️ A potion's effect comes off its hero as a cycle completes and goes back on as the next
 * starts (`LoadoutMoments`), so between the two the grant is gone and its row would blink. A
 * carried row once shown is held while the same hero works the Token and no cycle is under way
 * (`cycleElapsedMs` is zero only between cycles). A cycle that starts without it (the potion ran
 * out) or another hero ends the hold. Display only: the engine's grants are read as they are.
 * Gear rows never blink and are not held, so gear running out goes at once.
 */
function withCarriedHeld(instance, heroId, rows) {
    const keyOf = (r) => `${r.itemId}|${r.text}|${r.source}`;
    const prev = carriedHeld.get(instance);
    const between = !(Number(instance.cycleElapsedMs) > 0);
    const out = rows.slice();
    if (prev && prev.heroId === heroId && between) {
        const live = new Set(rows.map(keyOf));
        for (const [key, row] of prev.rows) if (!live.has(key)) out.push(row);
    }
    const carried = out.filter(r => r.carried);
    if (carried.length) carriedHeld.set(instance, { heroId, rows: new Map(carried.map(r => [keyOf(r), r])) });
    else carriedHeld.delete(instance);
    return out;
}

/** Every drop with its chance, 100 % included: a drop table reads as odds. */
function dropsOf(outputs) {
    return (Array.isArray(outputs) ? outputs : [])
        .filter(o => o?.itemId && !o.currency)
        .map(o => {
            const { min, max } = outputRange(o);
            return { itemId: o.itemId, min, max, chance: o.chance == null ? 100 : chanceFigure(o.chance) };
        });
}

/**
 * The Rare finds group: the rare drop table's chance (Lucky counted, on a Token on the mat) and its
 * entries, each at the table's chance times its share. Null for a Token with no table.
 * @returns {{ chance: number, rows: Array<{itemId: string, min: number, max: number, chance: number}> }|null}
 */
function rareBlockOf(def, instance, src, skill) {
    // On the mat, its mastery finds as open by the level of its kind.
    const table = instance && src.rareTable ? src.rareTable(instance.id, def) : rareTableOf(def);
    if (!table) return null;
    const chance = instance && src.rareChance ? src.rareChance(instance.id, def, skill) : table.chance;
    const rows = rareEntryChances(table, chance).map(({ entry, chance: c }) => ({
        itemId: entry.itemId, min: entry.minQty, max: entry.maxQty, chance: chanceFigure(Math.max(0, c))
    }));
    return { chance: chanceFigure(Math.max(0, chance)), rows };
}

/**
 * The Needs rows: on the mat, what a cycle can take of each input once Efficiency counts (its cost
 * rounded up, as the check before a cycle asks), coloured against that; off it, the recipe's own.
 */
function needsOf(inputs, src, instance) {
    return (Array.isArray(inputs) ? inputs : [])
        .filter(i => i?.itemId && Number(i.quantity) > 0)
        .map(i => {
            const authored = Number(i.quantity);
            const need = instance && src.inputMost ? src.inputMost(instance, authored) : authored;
            return { itemId: i.itemId, need, have: Math.floor(src.available(i.itemId) || 0) };
        });
}

/** Weights as a pool's odds in percent, written by the chance rule, most likely first (ties in pool order), as the hover bubble picks. */
function catchRows(catches, weightOf = (c) => c.weight) {
    const weights = catches.map(c => Math.max(0, Number(weightOf(c)) || 0));
    const total = weights.reduce((sum, w) => sum + w, 0);
    return catches
        .map((c, i) => ({ itemId: c.itemId, weight: weights[i], i }))
        .sort((a, b) => (b.weight - a.weight) || (a.i - b.i))
        .map(({ itemId, weight }) => ({ itemId, chance: total > 0 ? chanceFigure((weight / total) * 100) : 0 }))
        .filter(row => row.chance > 0);
}

/**
 * What a water's card says it catches. With a hero on it: `setup`, what that hero's tool and bait
 * land now, at the odds the engine rolls (`Fishing.catchOf`), and `groups`, the water's other
 * pools by tool at their authored odds. With none, every pool is in `groups`. `unable` names a
 * hero on it whose hands give them no pool here. A spot lists only the pools that hold where it
 * stands (`Fishing.poolsHere`).
 */
function catchBlockOf(def, instance, src) {
    const heroId = instance ? src.workerOf?.(instance.id) : null;
    const plan = heroId ? src.fishingOf?.(def, heroId, instance) : null;
    const setup = plan && {
        toolId: plan.tool.itemId,
        toolName: src.itemName(plan.tool.itemId),
        baitId: plan.bait,
        baitName: plan.bait ? src.itemName(plan.bait) : null,
        catches: catchRows(plan.catches, (c) => src.catchWeight(instance.id, c.itemId, c.weight))
    };
    const groups = [];
    for (const pool of (src.poolsHere ? src.poolsHere(def, instance) : catchPoolsOf(def))) {
        if (plan && pool === plan.pool) continue;
        let group = groups.find(g => g.tool === pool.tool);
        if (!group) {
            group = { tool: pool.tool, label: toolKindLabel(pool.tool), pools: [] };
            groups.push(group);
        }
        group.pools.push({ bait: pool.bait, baitName: pool.bait ? src.itemName(pool.bait) : null, catches: catchRows(pool.catches) });
    }
    return { heroName: heroId ? (src.heroName?.(heroId) || t('tokenCard.thisHero')) : null, setup: setup || null, unable: !!heroId && !plan, groups };
}

/**
 * A water's fish list: every fish it can give where it stands, each with the tool kinds that catch
 * it, its Fishing level (out of reach while no hero has it) and the lures that pick it.
 */
function fishBlockOf(def, instance, src) {
    const pools = src.poolsHere ? src.poolsHere(def, instance) : catchPoolsOf(def);
    const skillId = def.config?.skill || 'fishing';
    const best = src.bestLevel ? src.bestLevel(skillId) : 0;
    const rows = spotFishRows(pools, {
        levelOf: (itemId) => (src.catchLevel ? src.catchLevel(def, itemId) : 1),
        best,
        lures: luresIn(src.allItems?.() || {})
    }).map(row => ({
        ...row,
        toolNames: row.tools.map(toolKindLabel),
        lureNames: row.lures.map(id => src.itemName(id))
    }));
    return rows.length ? { skillId, best, rows } : null;
}

/** "1 Oak Seedling", "1 Oak Seedling and 2 Resin". */
function itemsSpoken(lines, src) {
    return lines.map(l => `${l.quantity} ${src.itemName(l.itemId)}`).join(t('tokenCard.and'));
}

/**
 * A Field's card lines: its crop ripening or stopped for a seed (the timer writer's), or about to
 * be sown; and, after a change of pick, what it sows next. A ripe Field's harvests are its Charges
 * cell.
 */
function fieldCardLines(field, src) {
    const name = (id) => (id ? src.recipeName(id) : t('tokenCard.itsCrop'));
    const out = [];
    const timer = fieldTimerLine(field, src);
    if (timer) {
        out.push(timer);
    } else if (field.pickId && field.stage !== 'ripe') {
        out.push({ icon: 'grow', label: t('tokenCard.sowing', { crop: name(field.pickId) }), text: '–' });
    }
    if (field.pickId && field.cropId && field.pickId !== field.cropId) {
        out.push({ icon: 'grow', label: t('tokenCard.sowsNext'), text: name(field.pickId) });
    }
    const pick = field.pickId ? src.recipeOf?.(field.pickId) : null;
    const seeds = pick ? cropTermsOf(pick).seeds : [];
    if (seeds.length) out.push({ icon: 'grow', label: t('tokenCard.sowingCosts'), text: itemsSpoken(seeds, src), tip: t('tokenCard.sowingCostsTip', { seeds: itemsSpoken(seeds, src) }) });
    return out;
}

/**
 * The lifecycle lines as icon + short text, each with the sentence its hover gives when that adds
 * to the line. Every timer and stuck reason is the timer writer's (`tokenTimers.js`), worded as
 * the idle hover words it.
 * @returns {{ icon: string, text: string, tip?: string, tone?: 'warning'|'danger' }[]}
 */
export function cardLifecycle(instance, def, src) {
    if (!instance || !def) return [];
    const out = [];
    if (instance.demolish === true) return [demolitionLine(instance, src)];

    const leave = src.eventLeave?.(instance);
    if (leave) out.push(leaveLine(leave));

    if (def.spawner) {
        const status = src.spawnerStatus?.(instance.id);
        if (status) out.push(spawnCardLine(def, status, src));
    }
    const growth = src.nextGrowth?.(instance);
    if (growth) out.push(growthLine(instance, growth, src));

    // A camp: what its heroes work and how far it reaches (the one standard reach). A War Camp's
    // style is only its mark: its heroes fight in their own.
    const camp = campOf(def);
    if (camp && isWarCamp(def)) {
        const reach = Math.round(reachRadius());
        out.push({
            icon: 'reach', label: t('tokenCard.warCamp'), text: t('tokenCard.warCampReach', { reach }),
            tip: t('tokenCard.warCampTip', { reach })
        });
    } else if (camp) {
        const skill = getSkill(camp.skill)?.name || camp.skill;
        const reach = Math.round(reachRadius());
        out.push({
            icon: 'reach', label: t('tokenCard.camp'), text: t('tokenCard.campReach', { skill, reach }),
            tip: t('tokenCard.campTip', { skill, reach })
        });
    }

    const field = src.field?.(instance);
    if (field) out.push(...fieldCardLines(field, src));

    const r = src.respawn?.(instance);
    if (r) out.push(respawnLine(instance, r, src));

    const produce = produceLine(src.passive?.(instance), src);
    if (produce) out.push(produce);

    // A shrine: how long it stays lit, or that it is out (its wait bar on the card and on hover).
    const shrine = src.shrine?.(instance);
    if (shrine) out.push(litLine(shrine));
    return out;
}

/** A spawner's family count: its own line, which stays in the Events while the next spawn is a strip. */
export const FAMILY_LINE = 'family';

/** What a spawner waiting on something says after its count; a full or spawning one says nothing more. */
const SPAWN_HELD = { needs_item: 'tokenCard.heldNeedsItems', no_room: 'tokenCard.heldNoRoom', mat_full: 'tokenCard.heldMatFull' };

/** A spawner's card line, "Spawns Oak Tree: 3/4", with the timer writer's sentence as its hover. */
function spawnCardLine(def, status, src) {
    const line = spawnLine(def, status, src);
    const names = (def.spawner?.spawns || []).filter(e => e?.typeId).map(e => src.tokenName(e.typeId)).join(t('tokenCard.or'));
    const held = SPAWN_HELD[status.state];
    return {
        ...line, kind: FAMILY_LINE, label: names ? t('tokenCard.spawnsNames', { names }) : t('tokenCard.spawns'),
        text: held ? t('tokenCard.familyHeld', { count: status.count, cap: status.cap, held: t(held) }) : t('tokenCard.family', { count: status.count, cap: status.cap })
    };
}

/**
 * The card for one Token, as `{ enemy, name, art, blocks, effects }`. `blocks` is in display order
 * and holds only the blocks that apply; `effects` is the badges' breakdown, on the mat only.
 *
 * A Token's card: name; work (skill, level, XP); cycle (time, and the charges it holds); the current recipe
 * (needs, tools, makes, rare finds or a water's fish and catches, and a station's Change recipe), or a
 * Hideout's theft (its camp, what it steals, the odds of a catch, Change Target); lifecycle lines;
 * what it boosts.
 * An enemy's card: name; HP; combat (style, level, XP a kill, its kinds' names); drops
 * and rare finds; its kind's mastery. Its fight numbers are the fight window's.
 * The card draws `hp`, `combat`, `work` and `cycle` together as its stat block.
 * After them, `more`: what the card's layout has no block for yet (a landmark's challenge, a
 * buff, the stations a tool Token drives).
 */

/**
 * A Token's work as its card reads it (not an enemy's): whether it is marked for demolition, a
 * station, a Field or Farmland that plants, the recipe chosen, the work config, its skill and the
 * level that work asks (null for a station with nothing chosen).
 */
function workOf(def, instance, src) {
    const marked = instance?.demolish === true;
    const stationSkill = def.foundation?.skill || stationSkillOf(def);
    const isStation = !!stationSkill && !marked && src.poolFor(def).length > 0;
    // A Field shows its crop: the one in the ground, else the one it sows next.
    const isField = !!fieldOf(def);
    // Farmland shows what grows in it: no hero works it, so it has no skill, level, XP or time.
    const planting = !!def.foundation && !!src.plantsOn?.(def);
    const recipe = instance && isStation
        ? (planting ? (src.growingRecipe?.(instance, def) ?? null) : isField ? (src.fieldCrop?.(instance, def) ?? null) : src.selectedRecipe(instance, def))
        : null;
    // A Laboratory's level is its chosen node's, as a station's is its recipe's.
    const work = marked ? src.demolitionConfig : (instance && isLaboratory(def) && src.workConfig ? src.workConfig(def, instance) : def.config);
    const skillId = marked ? work?.skill : planting ? null : (def.config?.skill || def.foundation?.skill || null);
    // A station with nothing chosen has no work yet: its type's own config is only the engine's
    // fallback, and no recipe runs at that time, level or XP.
    const unchosen = isStation && !recipe;
    const level = !skillId || unchosen ? null : Math.max(1, Number(work?.skillRequired) || 0, marked ? 0 : StationRecipe.recipeLevel(recipe));
    return { marked, isStation, isField, planting, recipe, work, skillId, unchosen, level };
}

/**
 * The skill and level a Token's card shows (`{ skillId, level }`, the level null while a station
 * has nothing chosen): an enemy's fighting style and its level, else its work's. Null for a Token
 * with no skill.
 */
export function skillLevelOf(typeId, instanceId = null, src = liveCardSources()) {
    const def = src.typeOf(typeId);
    if (!def) return null;
    const enemy = enemyProfileOf(def);
    if (enemy) return enemy.combatType ? { skillId: enemy.combatType, level: enemy.level ?? null } : null;
    const instance = instanceId != null ? src.instanceOf(instanceId) : null;
    const { skillId, level } = workOf(def, instance, src);
    return skillId ? { skillId, level } : null;
}

export function tokenCardModel(typeId, instanceId = null, src = liveCardSources()) {
    const def = src.typeOf(typeId);
    if (!def) return null;
    const instance = instanceId != null ? src.instanceOf(instanceId) : null;
    const name = src.tokenName(typeId);
    const art = src.art(def);
    const blocks = [{ id: CARD_BLOCK.NAME, name }];
    // What is under way over time, near the top; a line a strip carries leaves the Events.
    const strips = instance ? (src.strips || statusStrips)(instance, src) : [];
    if (strips.length) blocks.push({ id: CARD_BLOCK.STATUS, strips });

    const enemy = enemyProfileOf(def);
    if (enemy) {
        const fight = instance ? src.fightOf?.(instance.id) : null;
        const hp = fight?.combat?.enemyHp;
        // Out of a fight, a hurt enemy's kept health (`fightHp`), healing back.
        const kept = Number(instance?.fightHp?.current);
        const cur = hp ? hp.current : (kept > 0 && kept < enemy.hp ? kept : enemy.hp);
        blocks.push({ id: CARD_BLOCK.HP, cur, max: hp ? hp.max : enemy.hp });
        // Its combat numbers (hit, moves, resistances, speed) are the fight window's, not the card's:
        // the card keeps its style, level, XP and its kinds' names.
        const kinds = enemyKindsOnCard(enemy);
        blocks.push({ id: CARD_BLOCK.COMBAT, skillId: enemy.combatType, level: enemy.level, xp: enemy.xpAwarded, kinds: kinds.map(k => k.name) });
        const drops = dropsOf(def.config?.outputs);
        const rare = rareBlockOf(def, instance, src, def.config?.skill || '');
        if (drops.length || rare) blocks.push({ id: CARD_BLOCK.DROPS, drops, rare });
        // Its kind's mastery dial, as a node's.
        const kindMastery = src.mastery?.(instance, def);
        if (kindMastery) blocks.push({ id: CARD_BLOCK.MASTERY, ...kindMastery });
        return { enemy: true, name, art, blocks, effects: effectsOf(instance, src) };
    }

    const io = instance ? src.effectiveIO(instance.id, instance) : null;
    const { marked, isStation, isField, planting, recipe, work, skillId, unchosen, level } = workOf(def, instance, src);
    if (skillId) {
        // Demolishing pays nothing, whatever the Token's own work would.
        const xp = unchosen ? 0 : Number(marked ? work?.xp : (io?.xp ?? recipe?.xp ?? work?.xp)) || 0;
        blocks.push({ id: CARD_BLOCK.WORK, skillId, level, xp });
    }

    const baseMs = unchosen || (planting && !marked) ? 0 : Number(marked ? src.demolishMs : (io?.cycleTimeMs ?? recipe?.durationMs ?? def.config?.cycleTimeMs)) || 0;
    // The time the work really takes on the mat, sped up by what is in reach and the hero on it.
    const cycleMs = baseMs > 0 && instance && !marked && typeId !== GUILD_HALL && src.workTime
        ? Number(src.workTime(instance.id, baseMs, skillId)) || baseMs
        : baseMs;
    // A node that comes back holds a count and a full count; any other Token its own count, if any.
    const held = instance ? (src.charges?.(instance) ?? null) : typeCharges(def);
    // A depleted node shows its coming back as a status strip instead of a count of none.
    const charges = held && held.left <= 0 ? null : held;
    const uses = held ? (charges ? charges.left : null) : instance ? (instance.usesRemaining ?? null) : (def.uses ?? null);
    const full = charges ? charges.full : null;
    // A station with nothing chosen keeps its Charges cell: only the time goes.
    if (cycleMs > 0 || uses != null || (unchosen && !planting)) blocks.push({ id: CARD_BLOCK.CYCLE, cycleMs, baseMs, uses, full });

    if (!marked && planting) {
        // Its seeds were taken at the pick, so it needs and makes nothing: only what grows, or the pick.
        const block = plantingBlockOf(recipe, instance);
        if (block) blocks.push(block);
    } else if (!marked) {
        // A crop's inputs are its seed, paid once per sowing (its lifecycle line says so), not per harvest.
        const inputs = isField ? [] : isStation ? (recipe?.inputs || []) : (def.config?.inputs || []);
        // Water makes no Outputs: what bites depends on the tool and bait (`catches`).
        const water = hasCatchPools(def);
        const outputs = isStation ? (recipe?.outputs || []) : water ? [] : (def.config?.outputs || []);
        const needs = needsOf(inputs, src, instance);
        const tools = toolsOf(def, recipe, src);
        // A build drops nothing, so a Foundation's rare table (if one were authored) never rolls.
        const makes = makesOf(outputs);
        // The Hall pays no output rules, so no bonus drop either (`BoardRunner`).
        const bonus = typeId === GUILD_HALL ? [] : bonusOf(instance, src);
        // A Hideout rolls the camp's steal table's rare finds, never its own (its theft block shows them).
        const rare = def.foundation || isHideout(def) ? null : rareBlockOf(def, instance, src, def.config?.skill);
        const change = isStation && instance
            ? {
                label: def.foundation ? (recipe ? t('tokenCard.changeBuilding') : t('tokenCard.chooseBuild')) : isField ? t('tokenCard.changeCrop') : t('tokenCard.changeRecipe'),
                chosen: !!recipe,
                empty: def.foundation ? t('tokenCard.noBuild') : isField ? t('tokenCard.noCrop') : t('tokenCard.noRecipe')
            }
            : null;
        const catches = water ? catchBlockOf(def, instance, src) : null;
        const fish = water ? fishBlockOf(def, instance, src) : null;
        const out = recipe ? mainOutputOf(recipe.outputs) : null;
        const heading = def.foundation ? t('tokenCard.headingBuilds') : isField ? t('tokenCard.headingCrop') : def.summonCircle ? t('tokenCard.headingSummon') : t('tokenCard.headingRecipe');
        const sub = out?.typeId ? summonSkillsText(out.typeId, src) : null;
        if (needs.length || tools.length || makes.length || bonus.length || rare || change || catches || fish) {
            blocks.push({ id: CARD_BLOCK.RECIPE, recipeName: recipe?.name || null, recipeId: recipe?.id || null, heading, out, sub, needs, tools, makes, bonus, rare, change, catches, fish });
        }
        // A Many Hands station's second recipe, right after its first.
        const second = isStation ? secondBlockOf(def, instance, src) : null;
        if (second) blocks.push(second);
        // A Hideout: the camp it robs, what a theft takes, the odds of a catch (`hideoutCard.js`).
        if (isHideout(def) && src.theft) blocks.push({ id: CARD_BLOCK.THEFT, ...src.theft(instance, def) });
        // A Laboratory: the kind it studies, its mastery, Change Target (`laboratoryCard.js`).
        if (isLaboratory(def) && src.study) blocks.push({ id: CARD_BLOCK.STUDY, ...src.study(instance, def) });
    }

    // A node's kind's mastery dial: its level, progress and the next buff.
    const mastery = src.mastery?.(instance, def);
    if (mastery) blocks.push({ id: CARD_BLOCK.MASTERY, ...mastery });
    // An enemy camp's card: the mastery of the enemies it sends.
    for (const kindMastery of src.campMastery?.(def) || []) blocks.push({ id: CARD_BLOCK.MASTERY, ...kindMastery });

    const carried = new Set(strips.map(s => s.kind));
    const lifecycle = cardLifecycle(instance, def, src).filter(line => !carried.has(line.kind));
    if (lifecycle.length) blocks.push({ id: CARD_BLOCK.LIFECYCLE, lines: lifecycle });

    const support = instance ? supportBlock(src.supports?.(instance.id), src) : null;
    if (support) blocks.push(support);

    const more = {
        landmark: !!landmarkLines(def, { skillName: (id) => id, itemName: src.itemName }),
        buff: !!def.buff,
        drives: drivenBy(def, src.allTypes()).length > 0
    };
    if (more.landmark || more.buff || more.drives) blocks.push({ id: CARD_BLOCK.MORE, ...more });
    return { enemy: false, name, art, blocks, effects: effectsOf(instance, src) };
}

/**
 * Farmland's choice: what grows in it (its picture and name), or on the mat while empty the button
 * to its planting list. Growing, it has no button: clearing is the only way to change it.
 */
function plantingBlockOf(recipe, instance) {
    if (!recipe && !instance) return null;
    return {
        id: CARD_BLOCK.RECIPE, planting: true, heading: t('planting.heading'),
        recipeName: recipe?.name || null, recipeId: recipe?.id || null, out: recipe ? mainOutputOf(recipe.outputs) : null, sub: null,
        needs: [], tools: [], makes: [], bonus: [], rare: null, catches: null, fish: null,
        change: recipe ? null : { label: t('planting.choose'), chosen: false, empty: t('planting.nothing') }
    };
}

/** The second recipe's problem when no hero holding Second Recipe works the station. */
export const SECOND_CLOSED = 'second_closed';

/**
 * A Many Hands station's second recipe (`SecondRecipe.js`): shown while the hero working it holds
 * Second Recipe, or once a second recipe is set, else null. What it needs and
 * makes, its time here, how far its cycle is, its own problem (the mat's mark is the first's), and
 * its Change button. `open`: it runs while its hero is there; not open, its problem says so.
 */
function secondBlockOf(def, instance, src) {
    if (!instance || !src.takesSecond?.(def)) return null;
    const open = !!src.secondOpen?.(instance, def);
    if (!open && instance.secondRecipeId === undefined) return null;
    const recipe = src.selectedRecipe(instance, def, StationRecipe.LANE.SECOND);
    const skillId = def.config?.skill || null;
    const baseMs = Number(recipe?.durationMs ?? def.config?.cycleTimeMs) || 0;
    const cycleMs = recipe && baseMs > 0 && src.workTime ? Number(src.workTime(instance.id, baseMs, skillId)) || baseMs : (recipe ? baseMs : 0);
    const problem = !open
        ? { kind: SECOND_CLOSED, severity: 'waiting', text: t('tokenCard.secondClosed') }
        : (recipe ? src.secondProblem?.(instance) ?? null : null);
    return {
        id: CARD_BLOCK.SECOND,
        open,
        recipeName: recipe?.name || null,
        recipeId: recipe?.id || null,
        level: recipe ? Math.max(1, StationRecipe.recipeLevel(recipe)) : null,
        skillId,
        xp: Number(recipe?.xp) || 0,
        needs: needsOf(recipe?.inputs || [], src, instance),
        // The tool in hand is the first recipe's Requires; here only what this recipe wants beside it.
        tools: recipe ? toolsOf(def, recipe, src).filter(t => !t.inHand) : [],
        makes: makesOf(recipe?.outputs || []),
        cycleMs,
        elapsedMs: Number(instance.secondElapsedMs) || 0,
        problem,
        change: {
            label: recipe ? t('tokenCard.changeSecond') : t('tokenCard.chooseSecond'),
            chosen: !!recipe,
            empty: t('tokenCard.noSecond')
        }
    };
}

/** A node type's charges off the mat (a shop, the Encyclopedia), full, as `{ left, full }`, or null. */
function typeCharges(def) {
    if (!def?.id || neverWearsOutType(def.id)) return null;
    const full = chargesOf(def);
    return full == null ? null : { left: full, full };
}

/** The effect badges' numbers for a Token on the mat (`effectBreakdown`), else null. */
function effectsOf(instance, src) {
    return instance && src.effects ? (src.effects(instance.id) || null) : null;
}

/**
 * What this Token boosts, one row per Token in reach with its effects as tags. Null when it boosts
 * nothing. What boosts it is the badge row's hovers (`effectBreakdown`).
 */
function supportBlock(links, src) {
    if (!links) return null;
    const boosts = (links.boosts || []).map(r => ({
        id: r.id, typeId: r.typeId, name: src.tokenName(r.typeId), tags: r.payloads.map(p => effectTagOf(p, src.itemName))
    }));
    if (!boosts.length) return null;
    return { id: CARD_BLOCK.SUPPORT, boosts };
}

