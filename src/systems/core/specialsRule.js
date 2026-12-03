// the scroll and drink specials: a rule giving one the game does not read yet, and the loot links Transmute and Refine follow

import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { getSkill, COMBAT_SKILL_IDS } from '../../config/registries/skillRegistry.js';
import { normaliseHallSky } from '../../config/hallStars.js';
import { catchItemIds } from '../../config/registries/catchPools.js';
import { fishLevel } from '../../config/registries/fishRules.js';
import { nextTierOf, refinedByOf, refineProblemOf, REFINE_PROBLEM, LOOT_LINK_FIELDS } from '../../config/registries/lootLinks.js';
import { KEYWORD, statementsOf } from '../effects/statements.js';
import { expandBearer } from '../effects/effectLibrary.js';
import { EFFECT_TYPES, TARGET_CATEGORIES } from '../effects/constants.js';
import { givenKindsOf } from './scrollRule.js';
import { isDrinkLike, workSkillOf } from './consumableRule.js';

/**
 * One rule shared by the boot audit, the CMS's data integrity tab and its pack check (the change
 * pack's own refusal and the ledger's game rules, which the pack gate blocks on), so the three name
 * the same things in the same words.
 *
 * Refused (no `severity`, a Block): a rule giving a `pending` row (the palette's: its reader is not
 * built, so it would do nothing), on an effect, the item or Token carrying it, or a Guild Hall star;
 * an item's next tier that is no item, itself, or comes back round to it; an item's Refined by
 * recipe that does not exist, is a build, a crop or an offering, does not consume the item, or does
 * not make an item every time with its first output (`lootLinks.refineProblemOf`).
 *
 * Warned (`severity: 'warning'`, an Info): a link on an item no work cycle gives, so never read; a
 * next tier at no higher level than the item, or from another skill's work; a work special
 * narrowed to a combat style; a drink giving Swift Feet that names a skill.
 *
 * Pure: the caller hands in the catalogues keyed by id (recipes as a list or keyed), the effect
 * library and the Hall's sky. Output as the other rule modules':
 * `[{ entityType, entityId, entityName, field, message, rule, severity? }]`.
 */

/** Which rule a finding breaks. */
export const SPECIALS_RULE = Object.freeze({
    PENDING: 'pending',
    NEXT_TIER: 'next-tier',
    REFINED_BY: 'refined-by',
    UNREAD_LINK: 'unread-link',
    NEXT_TIER_STEP: 'next-tier-step',
    COMBAT_STYLE: 'combat-style',
    SWIFT_FEET_SKILL: 'swift-feet-skill'
});

/** The specials read at a work cycle: narrowed to a combat style, they reach nothing. */
const WORK_SPECIALS = new Set([
    EFFECT_TYPES.OVERREACH, EFFECT_TYPES.TRANSMUTE, EFFECT_TYPES.REFINE, EFFECT_TYPES.GOLDEN_TOUCH, EFFECT_TYPES.TREASURE_FIND
]);

const WARNING = 'warning';

// ⚠️ Not `enemyProfile.isEnemyDef`: that module loads the registries, and the change pack check
// (`cms/changePackTool.mjs`) imports this file in plain Node, where they cannot load.
const isEnemy = (def) => def?.enemy?.level != null;

const asList = (collection) => (Array.isArray(collection) ? collection : Object.values(collection || {}));
const nameOf = (def, id) => def?.name || id;
const listText = (names) => (names.length < 2 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const skillName = (id) => getSkill(id)?.name || id || 'no skill\'s';

/** The pending palette rows `statements` give, each once, followed through the effects they apply. */
export function pendingRowsIn(statements, effects = {}) {
    return [...givenKindsOf(statements, effects)].map(getPaletteEntry).filter(entry => entry?.pending);
}

/** What is wrong with giving the pending `rows`, in a sentence. */
export function pendingMessage(rows) {
    const labels = rows.map(entry => entry.label);
    return `gives ${listText(labels)}, which the game does not read yet: the rule does nothing. Leave ${labels.length === 1 ? 'it' : 'them'} out until the special is in the game`;
}

/** A combat style a category names (`melee`, `combat`), or null for anything else. */
function combatStyleOf(category) {
    const id = String(category || '').toLowerCase();
    if (id === TARGET_CATEGORIES.COMBAT) return 'combat';
    return COMBAT_SKILL_IDS.includes(id) ? id : null;
}

/** A work special narrowed to a combat style, as a sentence for each such rule among `statements`. */
function combatStyleProblems(statements) {
    const out = [];
    for (const statement of statements) {
        if (statement?.keyword !== KEYWORD.PROVIDES || !WORK_SPECIALS.has(statement.payload?.type)) continue;
        const style = combatStyleOf(statement.payload?.category);
        if (!style) continue;
        const label = getPaletteEntry(statement.payload.type)?.label || statement.payload.type;
        const said = style === 'combat' ? 'every combat style' : `${skillName(style)}, a combat style`;
        out.push(`narrows ${label} to ${said}, and no work cycle is fought, so it reaches nothing. Narrow it to a gathering or making skill`);
    }
    return out;
}

/** The statements written on a bearer itself, not those its library effects bring. */
const ownStatements = (def) => statementsOf(def).filter(statement => !statement?.sourceEffectId);

/**
 * Where work cycles give each item, `Map<itemId, [{ skill, level, sure }]>`: a node's lines, a
 * water's catches, a Token's rare table and every recipe's outputs (an offering gives none). A
 * defeat's loot is no work cycle's.
 */
function workSourcesOf(tokens, items, recipes) {
    const sources = new Map();
    const add = (itemId, skill, level, sure) => {
        if (!itemId) return;
        if (!sources.has(itemId)) sources.set(itemId, []);
        sources.get(itemId).push({ skill: skill || null, level, sure });
    };
    for (const def of asList(tokens)) {
        if (!def || isEnemy(def)) continue;
        const skill = def.config?.skill;
        const level = Math.max(1, Number(def.config?.skillRequired) || 1);
        for (const line of asList(def.config?.outputs)) add(line?.itemId, skill, level, (line?.chance ?? 100) >= 100);
        for (const itemId of catchItemIds(def)) add(itemId, skill, fishLevel(items?.[itemId], level), true);
        for (const entry of asList(def.rareTable?.entries)) add(entry?.itemId, skill, level, false);
    }
    for (const recipe of asList(recipes)) {
        if (!recipe) continue;
        const level = Math.max(1, Number(recipe.levelRequirement) || 1);
        for (const line of asList(recipe.outputs)) add(line?.itemId, recipe.skill, level, (line?.chance ?? 100) >= 100);
    }
    return sources;
}

/** The lowest level among `sources`, its sure lines first: a side line at a low level says little. */
function lowestLevel(sources) {
    const sure = sources.filter(s => s.sure);
    return Math.min(...(sure.length ? sure : sources).map(s => s.level));
}

/** The items following `id`'s next tiers back round to it, in order, or null when they never come back. */
function tierLoop(id, items) {
    const path = [id];
    let at = nextTierOf(items[id]);
    while (at && items[at] && !path.includes(at)) {
        path.push(at);
        at = nextTierOf(items[at]);
    }
    return at === id ? path : null;
}

/** What a Refine problem means, after "which". */
const REFINE_WORDS = Object.freeze({
    [REFINE_PROBLEM.BUILD]: () => 'is a build, which makes a building',
    [REFINE_PROBLEM.CROP]: () => 'is a crop, grown in a Field',
    [REFINE_PROBLEM.OFFERING]: () => 'is an offering, burnt at a shrine',
    [REFINE_PROBLEM.NOT_CONSUMED]: (name) => `does not consume ${name}`,
    [REFINE_PROBLEM.NO_SURE_ITEM]: () => 'does not make an item every time with its first output'
});

/** The loot links' findings for one item. */
function linkFindings(id, def, { items, recipesById, sources, push }) {
    const name = nameOf(def, id);
    const next = nextTierOf(def);
    const refinedBy = refinedByOf(def);
    if (!next && !refinedBy) return;
    const own = sources.get(id);

    if (next) {
        const target = items[next];
        const loop = next !== id && target ? tierLoop(id, items) : null;
        if (next === id) {
            push(SPECIALS_RULE.NEXT_TIER, LOOT_LINK_FIELDS.NEXT_TIER, `is its own next tier, so Transmute would change nothing. Pick the item above it, or clear the link`);
        } else if (!target) {
            push(SPECIALS_RULE.NEXT_TIER, LOOT_LINK_FIELDS.NEXT_TIER, `has the next tier "${next}", which is no item, so Transmute would land nothing. Pick an item, or clear the link`);
        } else if (loop) {
            const chain = [...loop, id].map(itemId => nameOf(items[itemId], itemId)).join(' → ');
            push(SPECIALS_RULE.NEXT_TIER, LOOT_LINK_FIELDS.NEXT_TIER, `has next tiers that come back round to it (${chain}), so Transmute would go down again. Break the loop`);
        } else if (own?.length && sources.get(next)?.length) {
            const theirs = sources.get(next);
            const ownSkills = new Set(own.map(s => s.skill));
            const shared = theirs.filter(s => ownSkills.has(s.skill));
            const nextName = nameOf(target, next);
            if (!shared.length) {
                push(SPECIALS_RULE.NEXT_TIER_STEP, LOOT_LINK_FIELDS.NEXT_TIER,
                    `has the next tier ${nextName}, which comes from ${listText([...new Set(theirs.map(s => skillName(s.skill)))])} work, not ${listText([...ownSkills].map(skillName))}. Pick an item of the same work, or clear the link`, WARNING);
            } else {
                const sharedSkills = new Set(shared.map(s => s.skill));
                const ownLevel = lowestLevel(own.filter(s => sharedSkills.has(s.skill)));
                const nextLevel = lowestLevel(shared);
                if (nextLevel <= ownLevel) {
                    push(SPECIALS_RULE.NEXT_TIER_STEP, LOOT_LINK_FIELDS.NEXT_TIER,
                        `has the next tier ${nextName}, which comes at level ${nextLevel}, no higher than its own ${ownLevel}, so Transmute brings nothing better. Pick an item further up, or clear the link`, WARNING);
                }
            }
        }
    }

    if (refinedBy) {
        const recipe = recipesById.get(refinedBy);
        const problem = recipe ? refineProblemOf(id, recipe) : null;
        if (!recipe) {
            push(SPECIALS_RULE.REFINED_BY, LOOT_LINK_FIELDS.REFINED_BY, `is Refined by "${refinedBy}", which is no recipe, so Refine would leave it raw. Pick a recipe, or clear the link`);
        } else if (problem) {
            push(SPECIALS_RULE.REFINED_BY, LOOT_LINK_FIELDS.REFINED_BY,
                `is Refined by ${recipe.name || refinedBy}, which ${REFINE_WORDS[problem](name)}, so Refine would leave it raw. Pick the recipe that makes the next step from it`);
        }
    }

    if (!own?.length) {
        const links = [next && 'a next tier', refinedBy && 'a Refined by recipe'].filter(Boolean).join(' and ');
        push(SPECIALS_RULE.UNREAD_LINK, next ? LOOT_LINK_FIELDS.NEXT_TIER : LOOT_LINK_FIELDS.REFINED_BY,
            `has ${links}, but no work cycle gives it, so Transmute and Refine never read ${next && refinedBy ? 'them' : 'it'}`, WARNING);
    }
}

/** A drink giving Swift Feet from a work moment that names a skill: walking is to any task. */
function swiftFeetSkill(def, library) {
    const statements = statementsOf(def);
    if (!isDrinkLike(def?.equipSlot, statements)) return null;
    for (const statement of statements) {
        const skill = workSkillOf(statement?.when);
        if (statement?.when?.event !== 'WORK_START' || !skill) continue;
        if (givenKindsOf([statement], library).has(EFFECT_TYPES.WALK_SPEED)) {
            return `is a drink giving Swift Feet that names a skill (${skillName(skill)}), but walking is to any task. Name no skill, so it reads Used in tasks`;
        }
    }
    return null;
}

/**
 * Every finding over the content: see the module's note.
 * @returns {{ entityType: string, entityId: string, entityName: string, field: string, message: string, rule: string, severity?: 'warning' }[]}
 */
export function specialsFindings({ tokens = {}, items = {}, effects = {}, recipes = [], sky = null } = {}) {
    const out = [];
    const library = effects || {};
    const catalogue = {};
    for (const [key, def] of Object.entries(items || {})) if (def) catalogue[def.id || key] = def;
    const finder = (entityType, entityId, entityName) => (rule, field, message, severity) => out.push({
        entityType, entityId, entityName, field, message, rule, ...(severity ? { severity } : {})
    });

    for (const [key, effect] of Object.entries(library)) {
        if (!effect) continue;
        const id = effect.id || key;
        const push = finder('Effect', id, nameOf(effect, id));
        const rows = pendingRowsIn(statementsOf(effect), library);
        if (rows.length) push(SPECIALS_RULE.PENDING, 'statements', pendingMessage(rows));
        for (const problem of combatStyleProblems(statementsOf(effect))) push(SPECIALS_RULE.COMBAT_STYLE, 'statements', problem, WARNING);
    }

    const bearers = (entityType, collection, each) => {
        for (const [key, raw] of Object.entries(collection || {})) {
            if (!raw) continue;
            const def = expandBearer(raw, library);
            const id = def.id || key;
            const push = finder(entityType, id, nameOf(def, id));
            const rows = pendingRowsIn(statementsOf(def), library);
            if (rows.length) push(SPECIALS_RULE.PENDING, 'effects', pendingMessage(rows));
            for (const problem of combatStyleProblems(ownStatements(def))) push(SPECIALS_RULE.COMBAT_STYLE, 'effects', problem, WARNING);
            each?.(id, def, push);
        }
    };

    bearers('Token', tokens);

    const recipeList = asList(recipes).filter(Boolean);
    const context = {
        items: catalogue,
        recipesById: new Map(recipeList.filter(r => r.id).map(r => [r.id, r])),
        sources: workSourcesOf(tokens, catalogue, recipeList)
    };
    bearers('Item', catalogue, (id, def, push) => {
        const feet = swiftFeetSkill(def, library);
        if (feet) push(SPECIALS_RULE.SWIFT_FEET_SKILL, 'effects', feet, WARNING);
        linkFindings(id, def, { ...context, push: (rule, field, message, severity) => push(rule, field, message, severity) });
    });

    if (sky) {
        for (const star of normaliseHallSky(sky).stars) {
            const push = finder('Hall star', star.id, star.name || star.id);
            const rules = star.ranks.flatMap(rank => rank.rules || []);
            const rows = pendingRowsIn(rules, library);
            if (rows.length) push(SPECIALS_RULE.PENDING, 'ranks', pendingMessage(rows));
            for (const problem of combatStyleProblems(rules)) push(SPECIALS_RULE.COMBAT_STYLE, 'ranks', problem, WARNING);
        }
    }
    return out;
}
