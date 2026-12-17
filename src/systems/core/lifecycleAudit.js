import {
    FOUNDATION_KINDS, RESPAWN_MODES, respawnOf, foundationTierOf, foundationMinTierOf, foundationTierMeets,
    STATION_KINDS, stationKindOffers, isRetiredStationKind, retiredStationKindsOf, stationKindLabel,
    stationKindSkill, stationKindsOfSkill, recipeStationKinds,
    groveTieOf, shrineOf, offeringTermsOf, chargesOf, cropTermsOf, isPlantingRecipe, plantTermsOf, returnsToFoundation
} from '../../config/registries/tokenConstants.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { HIDEOUT_KIND } from '../../config/registries/crime.js';
import { LABORATORY_KIND } from '../../config/registries/mastery.js';
import { stationSkillOf, stationKindOf, getProvidedTagsWithTiers, statementsOf, KEYWORD } from '../effects/statements.js';
import { neverWearsReason, NEVER_WEARS_WHY } from './wearRule.js';
import { standsOnWords, groundsMeet, needsText } from '../atlas/TerrainMap.js';
import { shopBandFindings } from '../../config/shopBands.js';
import { isEnemyDef } from '../../config/registries/isEnemyDef.js';

/**
 * The one checker for the nine Token Lifecycle blocks (`spawner`, `grows`,
 * `foundation`, `shop`, `trickle` (Passive Production), `respawn`, `field`, `camp`, `shrine`), a Token's
 * `returnsToFoundation`, and the recipe fields `foundationKinds`, `foundationMinTier`, `crop`, `plant`
 * and `offering`, shared by the game's boot audit (`ContentAudit`) and the
 * CMS's Economy Audit (`connectivityAuditor`), so the two can never disagree.
 *
 * ⚠️ **It only reports.** Nothing here changes how the game runs.
 *
 * ## Input
 * A pure function over `{ tokens, items, recipes, skills }`:
 * * `tokens`  — Token definitions keyed by id (or a list), **expanded**: the
 *   "can it be worked" warning recognises a station by its Station rule, which
 *   lives in the effect library. The game's registry stores Tokens expanded;
 *   the CMS expands first.
 * * `items`   — item definitions keyed by id (or a list).
 * * `recipes` — recipes keyed by id (or a list).
 * * `skills`  — skill ids, skill objects with an `id`, or a map keyed by id.
 *
 * ## Output
 * A list of `{ severity, entityType, entityId, entityName, field, message }`,
 * `severity` being `'error'` or `'warning'` (warnings are allowed content), and
 * `message` a complete sentence naming the Token or recipe by name and id.
 */

const GUILD_HALL_ID = 'token_guild_hall';
const MIN_MS = 1000;

const BLOCKS_THAT_DEFINE = ['spawner', 'foundation'];

function asMap(collection) {
    if (!collection) return {};
    if (Array.isArray(collection)) {
        const out = {};
        for (const entry of collection) if (entry?.id) out[entry.id] = entry;
        return out;
    }
    return collection;
}

function skillIdSet(skills) {
    const ids = new Set();
    if (!skills) return ids;
    const list = Array.isArray(skills) ? skills : Object.entries(skills).map(([id, s]) => (s?.id ? s : id));
    for (const s of list) {
        if (typeof s === 'string') ids.add(s);
        else if (s?.id) ids.add(s.id);
    }
    return ids;
}

const isPositiveInteger = (v) => Number.isInteger(v) && v > 0;
const isTime = (v) => typeof v === 'number' && Number.isFinite(v) && v >= MIN_MS;
const hasValue = (v) => v !== undefined && v !== null && v !== '';
const show = (v) => (typeof v === 'string' ? v : JSON.stringify(v));
/** A Token's "Stands on" as placement reads it (`standsOnOf`): the known words, an old rock or sand as Stone. */
const groundOf = (def) => standsOnWords(def?.standsOn);
/** "stone", "the shore", "grass or stone", "dry land". */
const groundWords = (list) => needsText(list).slice('Needs '.length, -1);

/**
 * A spawner's family: every type in its `spawns` list plus everything they
 * grow into, following `grows.into` until it stops, and the Token a regrowing
 * one becomes when it runs out (`respawn.into`), as `SpawnerSystem.familyOf`
 * counts it. Loop-guarded.
 */
export function spawnerFamily(spawner, tokens) {
    const family = new Set();
    const walk = (id) => {
        if (!hasValue(id) || family.has(id)) return;
        family.add(id);
        walk(tokens[id]?.grows?.into);
        const respawn = respawnOf(tokens[id]);
        if (respawn?.mode === 'regrow') walk(respawn.into);
    };
    const spawns = Array.isArray(spawner?.spawns) ? spawner.spawns : [];
    for (const entry of spawns) walk(entry?.typeId);
    return family;
}

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * What keeps a recipe's `plant` block from working as the game reads it (`plantTermsOf`,
 * `Planting.js`), as `{ severity, field, text }`, each `text` a sentence to follow the recipe's name.
 * A planting needs a growing time, exactly one Token it becomes and at least one seed; a `plant`
 * block on a recipe that builds on no Foundation is never read. Shared by the content check and the
 * CMS's change packs, so the two say the same.
 */
export function plantingFaults(recipe) {
    if (!recipe || recipe.plant === undefined) return [];
    if (!isPlainObject(recipe.plant)) {
        return [{ severity: 'error', field: 'plant', text: `has a planting block of ${show(recipe.plant)}; it must be a block: { "growMs" }.` }];
    }
    if (!isPlantingRecipe(recipe)) {
        return [{ severity: 'warning', field: 'plant', text: 'has a growing time but names no Foundation kind, so nothing plants it and the growing time is never read. Tick Farmland under Builds on Foundation, or remove the growing time.' }];
    }
    const out = [];
    if (!(Number(recipe.plant.growMs) > 0)) {
        out.push({ severity: 'error', field: 'plant.growMs', text: `grows for ${show(recipe.plant.growMs ?? 'blank')} ms; a planting needs a growing time of more than 0.` });
    }
    const outputs = Array.isArray(recipe.outputs) ? recipe.outputs : [];
    if (outputs.length !== 1 || !hasValue(outputs[0]?.tokenId)) {
        out.push({ severity: 'error', field: 'outputs', text: 'is a planting, so it must become exactly one Token (one tokenId output) and nothing else.' });
    }
    if (!plantTermsOf(recipe).seeds.length) {
        out.push({ severity: 'error', field: 'inputs', text: 'is a planting that names no seeds; its inputs are the seeds the player puts in, so it needs at least one.' });
    }
    return out;
}

/**
 * Why a Token marked to turn back into Farmland after its last harvest (`returnsToFoundation`) cannot,
 * as `{ field, text }`, or null: one with no Charges never has a last harvest, and the mark takes
 * `true` or nothing.
 */
export function returnsHomeFault(def) {
    if (!def || def.returnsToFoundation === undefined) return null;
    if (def.returnsToFoundation !== true) {
        return { field: 'returnsToFoundation', text: `turns back into Farmland is ${show(def.returnsToFoundation)}; write true, or leave it out.` };
    }
    if (!returnsToFoundation(def)) return null;
    const charges = neverWearsReason(def) ? null : (chargesOf(def) ?? (isPositiveInteger(def.uses) ? def.uses : null));
    if (charges >= 1) return null;
    return { field: 'uses', text: 'turns back into Farmland after its last harvest, but holds no Charges, so it never has a last harvest. Give it Charges of 1 or more under Lifecycle → Charges, or untick Turns back into Farmland.' };
}

/** Whether following `grows.into` from `fromId` reaches `toId`. Loop-guarded. */
function growsBackInto(fromId, toId, tokens) {
    const seen = new Set();
    let id = tokens[fromId]?.grows?.into;
    while (hasValue(id) && !seen.has(id)) {
        if (id === toId) return true;
        seen.add(id);
        id = tokens[id]?.grows?.into;
    }
    return false;
}

/**
 * Every distinct `grows` loop, each once, as the list of ids in chain order
 * starting from its alphabetically first member.
 */
function growsLoops(tokens) {
    const loops = [];
    const seen = new Set();
    for (const start of Object.keys(tokens).sort()) {
        if (seen.has(start)) continue;
        const path = [];
        const onPath = new Map();
        let id = start;
        while (hasValue(id) && tokens[id]?.grows && !seen.has(id) && !onPath.has(id)) {
            onPath.set(id, path.length);
            path.push(id);
            id = tokens[id].grows.into;
        }
        if (hasValue(id) && onPath.has(id)) {
            const cycle = path.slice(onPath.get(id));
            const first = [...cycle].sort()[0];
            const at = cycle.indexOf(first);
            loops.push([...cycle.slice(at), ...cycle.slice(0, at)]);
        }
        for (const p of path) seen.add(p);
    }
    return loops;
}

export function auditLifecycleBlocks({ tokens: tokenInput, items: itemInput, recipes: recipeInput, skills } = {}) {
    const tokens = asMap(tokenInput);
    const items = asMap(itemInput);
    const recipes = Object.values(asMap(recipeInput));
    const skillIds = skillIdSet(skills);
    const groves = groveTieOf(Object.keys(tokens), (t) => tokens[t] || null);
    const out = [];

    const tokenLabel = (id) => {
        const name = tokens[id]?.name;
        return name && name !== id ? `${name} (${id})` : id;
    };
    const recipeLabel = (recipe) => {
        const name = recipe?.name;
        return name && name !== recipe.id ? `${name} (${recipe.id})` : recipe.id;
    };

    const push = (severity, entityType, entityId, entityName, field, message) =>
        out.push({ severity, entityType, entityId, entityName, field, message });
    const tokenError = (id, field, text) =>
        push('error', 'Token', id, tokens[id]?.name || id, field, `${tokenLabel(id)}: ${text}`);
    const tokenWarning = (id, field, text) =>
        push('warning', 'Token', id, tokens[id]?.name || id, field, `${tokenLabel(id)}: ${text}`);
    const recipeError = (recipe, field, text) =>
        push('error', 'Recipe', recipe.id, recipe.name || recipe.id, field, `${recipeLabel(recipe)}: ${text}`);
    const recipeWarning = (recipe, field, text) =>
        push('warning', 'Recipe', recipe.id, recipe.name || recipe.id, field, `${recipeLabel(recipe)}: ${text}`);

    /** A Token reference. Blank counts as broken: the block has nothing to point at. */
    const checkTokenRef = (report, field, what, value) => {
        if (!hasValue(value)) {
            report(field, `${what} names no Token.`);
        } else if (!tokens[value]) {
            report(field, `${what} ${show(value)}, which does not exist.`);
        }
    };
    /** An item reference: must exist AND be a live `item_*` id. */
    const checkItemRef = (report, field, what, value) => {
        if (!hasValue(value)) {
            report(field, `${what} names no item.`);
        } else if (!items[value]) {
            report(field, `${what} ${show(value)}, which does not exist.`);
        } else if (typeof value !== 'string' || !value.startsWith('item_')) {
            report(field, `${what} ${show(value)}, a legacy item id; use its live item_* id.`);
        }
    };
    const checkPositive = (report, field, what, value) => {
        if (!isPositiveInteger(value)) report(field, `${what} is ${show(value)}; it must be a whole number of 1 or more.`);
    };
    /** One `{ itemId, quantity }` line at `path`: a live item, and a whole quantity of 1 or more. */
    const checkItemLine = (report, path, what, entry) => {
        checkItemRef(report, `${path}.itemId`, `${what} names`, entry?.itemId);
        checkPositive(report, `${path}.quantity`, `${what} quantity of ${show(entry?.itemId ?? '?')}`, entry?.quantity);
    };
    const checkItemLines = (report, path, what, list) => list.forEach((entry, i) => checkItemLine(report, `${path}[${i}]`, what, entry));
    const checkTime = (report, field, what, value) => {
        if (!isTime(value)) report(field, `${what} is ${show(value)}; it must be at least ${MIN_MS} ms.`);
    };
    /** A chance to run out, in percent: above 0, 100 at most (`tokenConstants.chargesOf`'s bridge, `cropTermsOf`). */
    const checkEndChance = (report, field, what, value) => {
        const n = Number(value);
        if (typeof value !== 'number' || !Number.isFinite(n) || n <= 0 || n > 100) {
            report(field, `${what} is ${show(value)}; it must be a chance above 0 % and at most 100 %.`);
        }
    };
    const checkList = (report, field, what, list) => {
        if (!Array.isArray(list) || list.length === 0) {
            report(field, `${what} is empty; it needs at least one entry.`);
            return [];
        }
        return list;
    };
    /** A recipe a station runs: any that does not build on a Foundation. */
    const isStationRecipe = (r) => r && !(Array.isArray(r.foundationKinds) && r.foundationKinds.length > 0);
    /** The recipes a `skill` station of `kind` offers: a Field's crops, a shrine's offerings. */
    const stationRecipesOf = (skill, kind) =>
        recipes.filter((r) => r?.skill === skill && isStationRecipe(r) && stationKindOffers(kind, r));

    for (const [id, def] of Object.entries(tokens)) {
        if (!def || typeof def !== 'object') continue;
        const err = (field, text) => tokenError(id, field, text);
        const warn = (field, text) => tokenWarning(id, field, text);

        // ── At most one of spawner / foundation ──
        const defining = BLOCKS_THAT_DEFINE.filter((b) => def[b]);
        if (defining.length > 1) {
            err(defining.join(', '),
                `has ${defining.join(' and ')} blocks; a Token may have at most one of spawner and foundation (they would fight over what the Token is).`);
        }

        // ── charges on a station or a support: never spent (`wearRule.js`) ──
        const neverWears = neverWearsReason(def);
        if (neverWears && def.uses !== undefined && def.uses !== null) {
            warn('uses', `has ${show(def.uses)} Charges, which the game ignores. ${NEVER_WEARS_WHY[neverWears]} Clear them in the CMS, under Lifecycle → Charges (allowed).`);
        }

        // ── the retired chance to run out: read only as a count while no Charges are set (`tokenConstants.chargesOf`) ──
        const comesBack = !!respawnOf(def) && !isEnemyDef(def) && !def.spawner && !def.foundation;
        if (def.endChance !== undefined && def.endChance !== null) {
            checkEndChance(err, 'endChance', 'chance to run out', def.endChance);
            if (neverWears) {
                warn('endChance', `has a chance to run out, which the game ignores. ${NEVER_WEARS_WHY[neverWears]}`);
            } else if (!comesBack) {
                warn('endChance', `has a chance to run out but does not come back, so the chance does nothing: it ${def.uses == null ? 'never runs out' : `keeps its ${show(def.uses)} Charges`}.`);
            } else if (isPositiveInteger(def.uses)) {
                warn('endChance', `has a chance to run out, which is retired: it holds its ${show(def.uses)} Charges and the chance is ignored. Delete the chance.`);
            } else if (chargesOf(def) != null) {
                warn('endChance', `has a chance to run out, which is retired: until its Charges are set it holds ${chargesOf(def)}, its old average. Set its Charges under Lifecycle → Charges.`);
            }
        }

        // ── charges on a node that comes back: a whole count, spent one a cycle, given back on its return ──
        if (comesBack && !neverWears) {
            if (def.uses != null && !isPositiveInteger(def.uses)) {
                err('uses', `holds ${show(def.uses)} Charges; a node that comes back needs a whole number of 1 or more.`);
            } else if (def.uses == null && chargesOf(def) == null) {
                err('uses', 'comes back but holds no Charges, so it would never run out; give it Charges of 1 or more under Lifecycle → Charges, or remove its Respawns block to make it endless.');
            }
        }

        // ── turns back into Farmland after its last harvest: only one that has a last harvest ──
        const home = returnsHomeFault(def);
        // A node that comes back with no Charges is reported once, above.
        if (home && !(home.field === 'uses' && comesBack && !neverWears)) err(home.field, home.text);

        // ── spawner ──
        if (def.spawner) {
            const s = def.spawner;
            const spawns = checkList(err, 'spawner.spawns', 'spawner list', s.spawns);
            spawns.forEach((entry, i) => {
                checkTokenRef(err, `spawner.spawns[${i}].typeId`, 'spawner lists', entry?.typeId);
                checkPositive(err, `spawner.spawns[${i}].weight`, `spawner weight for ${show(entry?.typeId ?? '?')}`, entry?.weight);
            });
            checkPositive(err, 'spawner.allowance', 'spawner allowance', s.allowance);
            checkTime(err, 'spawner.intervalMs', 'spawner interval', s.intervalMs);

            const upkeep = Array.isArray(s.upkeep) ? s.upkeep : [];
            checkItemLines(err, 'spawner.upkeep', 'spawner upkeep', upkeep);
            // A Forest or an Orchard plants for free by rule, whatever its upkeep says.
            if (upkeep.length === 0 && !groves.isGrove(id)) {
                warn('spawner.upkeep', 'spawner has no upkeep, so it spawns for free (allowed; SP-70 is decided per Token).');
            }

            if (spawnerFamily(s, tokens).has(id)) {
                err('spawner.spawns', 'spawner family contains the spawner itself (through its spawn list or what those grow into).');
            }
        }

        // ── grows ──
        if (def.grows) {
            const g = def.grows;
            checkTokenRef(err, 'grows.into', 'grows into', g.into);
            checkTime(err, 'grows.afterMs', 'grow time', g.afterMs);
            // Who a Stump needs is worked out from the spawners (`tokenConstants.groveTieOf`); a named list is retired.
            if (g.needsNearby !== undefined) {
                const owners = groves.ownersOf(id);
                warn('grows.needsNearby', `names the Tokens it needs nearby to grow, which is retired: ${owners.length
                    ? `it grows only while the ${owners.map(tokenLabel).join(' or ')} that planted it stands, worked out from what plants it`
                    : 'what it needs is worked out from what plants it'}. Delete the list.`);
            }
            if (g.cost !== undefined) {
                if (!Array.isArray(g.cost)) {
                    err('grows.cost', `grow cost is ${show(g.cost)}; it must be a list of items.`);
                } else {
                    checkItemLines(err, 'grows.cost', 'grow cost', g.cost);
                }
            }
        }

        // ── foundation ──
        const f = def.foundation;
        const kindOk = !!f && FOUNDATION_KINDS.includes(f.kind);
        const skillOk = !!f && hasValue(f.skill) && skillIds.has(f.skill);
        if (f) {
            if (!kindOk) {
                err('foundation.kind', `foundation kind is ${show(f.kind ?? 'blank')}; it must be one of ${FOUNDATION_KINDS.join(', ')}.`);
            }
            if (!skillOk) {
                err('foundation.skill', `foundation skill is ${show(f.skill ?? 'blank')}, which is not a real skill.`);
            }
            if (hasValue(f.tier) && !isPositiveInteger(f.tier)) {
                err('foundation.tier', `foundation tier is ${show(f.tier)}; it must be a whole number of 1 or more.`);
            }
        }

        // ── shop ──
        if (def.shop) {
            checkItemLines(err, 'shop.price', 'shop price', checkList(err, 'shop.price', 'shop price', def.shop.price));
            for (const finding of shopBandFindings(def.shop)) err(`shop.${finding.path}`, `${finding.message}.`);
            if (Array.isArray(def.shop.bands)) {
                def.shop.bands.forEach((band, b) => {
                    if (Array.isArray(band?.price)) checkItemLines(err, `shop.bands[${b}].price`, `price band ${b + 1}`, band.price);
                });
            }
            if (def.shop.skills !== undefined) {
                if (!Array.isArray(def.shop.skills)) {
                    err('shop.skills', 'shop skill icons must be a list of skills.');
                } else {
                    def.shop.skills.forEach((skill, i) => {
                        if (!hasValue(skill) || !skillIds.has(skill)) {
                            err(`shop.skills[${i}]`, `shop skill icon ${show(skill ?? 'blank')} is not a real skill, so the Shop shows no icon for it.`);
                        }
                    });
                }
            }
            if (def.shop.order !== undefined && !isPositiveInteger(def.shop.order)) {
                err('shop.order', `shop place in the list is ${show(def.shop.order)}; it must be a whole number of 1 or more.`);
            }

            // A sold Foundation kind needs something to build or plant on it: a build of its own
            // skill, or a planting of any skill, as `recipesForFoundation` offers them. Skipped
            // when the kind or skill is itself broken: that is already reported.
            if (kindOk && skillOk) {
                const ofKind = recipes.filter((r) =>
                    Array.isArray(r?.foundationKinds) && r.foundationKinds.includes(f.kind) && (r.skill === f.skill || isPlantingRecipe(r)));
                if (ofKind.length === 0) {
                    err('foundation.kind',
                        `is a ${f.kind} Foundation sold at the Shop, but nothing is built or planted on ${f.kind} Foundations: no ${show(f.skill ?? '?')} recipe builds there and no planting recipe grows there.`);
                } else if (!ofKind.some((r) => foundationTierMeets(def, r))) {
                    err('foundation.tier',
                        `is a tier ${foundationTierOf(def)} ${f.kind} Foundation sold at the Shop, but every recipe that builds or plants on ${f.kind} Foundations needs a higher tier.`);
                }
            }

            const worksDirectly = (d) => !!d?.config || !!stationSkillOf(d);
            // A context provider (the Copper Anvil: an `Acts as`
            // rule or a legacy `provides` list) is used by sitting beside a
            // station, so it counts too. Read through the same
            // helper the engine gates recipes with.
            const providesContext = Object.keys(getProvidedTagsWithTiers(def)).length > 0;
            const workable = worksDirectly(def) || !!def.foundation || !!def.spawner || providesContext;
            if (!workable) {
                warn('shop', 'is sold at the Shop but has no way to be worked or to spawn anything.');
            }
        }

        // ── trickle: Passive Production, paid on one shared timer, so a line has no interval ──
        if (def.trickle !== undefined) {
            const lines = Array.isArray(def.trickle) ? def.trickle : [];
            lines.forEach((entry, i) => {
                checkItemLine(err, `trickle[${i}]`, 'Passive Production', entry);
                if (entry?.everyMs !== undefined) {
                    warn(`trickle[${i}].everyMs`, `has a Passive Production line for ${show(entry?.itemId ?? '?')} with a time of its own; every line is paid once a lap and the time is ignored.`);
                }
            });
            if (lines.length > 0 && id !== GUILD_HALL_ID) {
                warn('trickle', 'has Passive Production; only the Guild Hall is meant to have it for now (allowed).');
            }
        }

        // ── respawn: what comes back after it runs out ──
        if (def.respawn !== undefined && def.respawn !== null) {
            const r = def.respawn;
            // The engine ignores the block on these (`Respawn.respawnOf`), so it would do nothing.
            if (isEnemyDef(def)) {
                err('respawn', 'is an enemy and respawns; an enemy never respawns (its spawner replaces it), so the block does nothing.');
            } else if (def.spawner) {
                err('respawn', 'is a spawner and respawns; a spawner never respawns, so the block does nothing.');
            } else if (def.foundation) {
                err('respawn', 'is a Foundation and respawns; a Foundation never respawns, so the block does nothing.');
            } else if (!RESPAWN_MODES.includes(r?.mode)) {
                err('respawn.mode', `respawn mode is ${show(r?.mode ?? 'blank')}; it must be one of ${RESPAWN_MODES.join(', ')}.`);
            } else if (r.mode === 'refill') {
                checkTime(err, 'respawn.afterMs', 'refill time', r.afterMs);
            } else if (r.into === id) {
                err('respawn.into', 'regrows from itself; it must regrow from another Token that grows back into it.');
            } else {
                checkTokenRef(err, 'respawn.into', 'regrows from', r.into);
                if (hasValue(r.into) && tokens[r.into] && !growsBackInto(r.into, id, tokens)) {
                    err('respawn.into',
                        `regrows from ${tokenLabel(r.into)}, which never grows back into it; give that Token a Grows block that ends here.`);
                } else if (hasValue(r.into) && tokens[r.into] && !groves.ownersOf(id).length) {
                    warn('respawn',
                        `regrows from ${tokenLabel(r.into)}, but no Forest or Orchard plants it, so its ${tokenLabel(r.into)} never grows back; add it to a spawner's list.`);
                }
            }
            if (r?.needsNearby !== undefined && RESPAWN_MODES.includes(r?.mode)) {
                if (r.mode === 'regrow') {
                    warn('respawn.needsNearby', 'names Tokens it needs in reach but regrows; only a refill waits for one, so the list does nothing.');
                } else if (!Array.isArray(r.needsNearby)) {
                    err('respawn.needsNearby', `needs nearby is ${show(r.needsNearby)}; it must be a list of Tokens.`);
                } else {
                    r.needsNearby.forEach((typeId, i) => {
                        if (typeId === id) err(`respawn.needsNearby[${i}]`, 'needs itself nearby to refill, which it always is; name the Token it needs (its Orchard).');
                        else checkTokenRef(err, `respawn.needsNearby[${i}]`, 'needs nearby', typeId);
                    });
                }
            }
            if (r?.mode === 'regrow' && hasValue(r.restingSprite)) {
                warn('respawn.restingSprite', 'has a resting sprite but regrows; it becomes another Token with its own art, so the sprite is never drawn.');
            }
            if (neverWears && RESPAWN_MODES.includes(r?.mode)) {
                warn('respawn', 'respawns but never wears out, so it never rests and the block does nothing (allowed).');
            }
            if (def.shop && comesBack) {
                warn('shop', 'respawns and is still sold at the Shop; a place that comes back is laid by a map, not bought, so take it out of the Shop.');
            }
        }

        // ── field: a station that grows its own crop (`Fields.js`) ──
        if (def.field !== undefined && def.field !== null) {
            const f = def.field;
            const skill = stationSkillOf(def);
            if (typeof f !== 'object' || Array.isArray(f)) {
                err('field', `field is ${show(f)}; it must be a block.`);
            } else if (!skill) {
                err('field', 'is a Field but works as no station; give it a Works as rule (Farming, kind Field or Herb Garden): its crops are that station’s recipes.');
            } else {
                const kind = stationKindOf(def);
                const crops = stationRecipesOf(skill, kind);
                if (crops.length === 0) {
                    warn('field', `is a Field but no ${show(skill)} recipe${kind ? ` made at a ${kind}` : ''} gives it a crop yet (allowed while it is being authored).`);
                }
                if (hasValue(f.startsWith) && !crops.some((r) => r.id === f.startsWith)) {
                    err('field.startsWith', `starts ripe with ${show(f.startsWith)}, which is not one of its crops; a new copy would start empty.`);
                }
                if (def.spawner) {
                    warn('field', 'is a Field and a spawner; it grows its own crop and also spawns Tokens beside it (allowed, but likely a left-over spawner block).');
                }
            }
        }

        // ── camp: hands the heroes sent to it the Tokens of its skill in its reach (`Camps.js`) ──
        if (def.camp !== undefined && def.camp !== null) {
            const c = def.camp;
            if (typeof c !== 'object' || Array.isArray(c)) {
                err('camp', `camp is ${show(c)}; it must be a block.`);
            } else {
                if (!hasValue(c.skill) || !skillIds.has(c.skill)) {
                    err('camp.skill', `camp skill is ${show(c.skill ?? 'blank')}, which is not a real skill; heroes sent to it would have nothing to work.`);
                }
                if ('reach' in c) {
                    warn('camp.reach', 'camp carries a reach, which nothing reads: every camp works the standard reach. Remove it (the next Sync clears it).');
                }
                if (def.spawner) {
                    warn('camp', 'is a camp and a spawner; a hero sent to it works the Tokens of its skill, never what it spawns (allowed, but likely a left-over spawner block).');
                }
                if (def.config?.skill) {
                    warn('camp', 'is a camp with a work cycle of its own; no hero works a camp itself, only the Tokens in its reach (allowed, but the cycle does nothing).');
                }
            }
        }

        // ── shrine: its rules hold only while it is lit, offerings keep it lit (`Shrines.js`) ──
        if (def.shrine !== undefined && def.shrine !== null) {
            const s = def.shrine;
            const skill = stationSkillOf(def);
            if (typeof s !== 'object' || Array.isArray(s)) {
                err('shrine', `shrine is ${show(s)}; it must be a block.`);
            } else if (!skill) {
                err('shrine', 'is a shrine but works as no station; give it a Works as rule (Faith, kind Shrine): its offerings are that station’s recipes.');
            } else {
                if (hasValue(s.maxLitMs)) checkTime(err, 'shrine.maxLitMs', 'most lit time', s.maxLitMs);
                const kind = stationKindOf(def);
                const offerings = stationRecipesOf(skill, kind);
                if (!offerings.some((r) => r.offering)) {
                    warn('shrine', `is a shrine but no ${show(skill)} recipe${kind ? ` made at a ${stationKindLabel(kind)}` : ''} is an offering yet (allowed while it is being authored; each would keep it lit for the default time).`);
                }
                const most = shrineOf(def).maxLitMs;
                for (const r of offerings.filter((o) => offeringTermsOf(o).litMs > most)) {
                    warn('shrine.maxLitMs', `is lit at most ${Math.round(most / 1000)} s, less than one ${show(r.name || r.id)} (${Math.round(offeringTermsOf(r).litMs / 1000)} s): it is offered only when the shrine is out, and lit no longer than its most.`);
                }
                if (!statementsOf(def).some((st) => st?.keyword !== KEYWORD.STATION)) {
                    warn('shrine', 'is a shrine with no rule but its Works as: lit or out, it blesses nothing (allowed while it is being authored).');
                }
            }
        }

        // ── a blessing on a Token that is not a shrine: Faith's are effects no building gives ──
        if (def.shrine === undefined || def.shrine === null) {
            const blessings = [...new Set(statementsOf(def)
                .map((st) => getPaletteEntry(st?.payload?.type))
                .filter((entry) => entry?.blessing)
                .map((entry) => entry.label))];
            if (blessings.length) {
                warn('statements', `carries ${blessings.join(' and ')}, a shrine’s blessing, but is not a shrine: it works, always on, but the owner keeps blessings to shrines. Move it to a shrine, or give this Token a Shrine block.`);
            }
        }

        // ── a rule that spawns an enemy: refused, enemies come only from camps (`TriggerSystem`) ──
        for (const statement of statementsOf(def)) {
            if (statement?.keyword !== KEYWORD.SPAWNS) continue;
            const typeId = statement.payload?.typeId;
            if (!isEnemyDef(tokens[typeId])) continue;
            const rule = statement.sourceEffectId ? `its rule ${statement.sourceEffectId}` : 'one of its rules';
            warn('statements', `${rule} spawns ${tokenLabel(typeId)}, an enemy. No Token's rule spawns an enemy any more (no ambushes: enemies come only from camps and Summoning Circles), so the rule does nothing. Delete it from the Token's rules.`);
        }
    }

    // ── grows loops, once per loop ──
    for (const loop of growsLoops(tokens)) {
        const chain = [...loop, loop[0]].join(' → ');
        tokenError(loop[0], 'grows.into', `grows chain loops (${chain}).`);
    }

    // ── Recipes that build on a Foundation ──
    for (const recipe of recipes) {
        if (!recipe || !Array.isArray(recipe.foundationKinds) || recipe.foundationKinds.length === 0) continue;
        // A planting recipe is any skill's (Farming's Fields, Forestry's Forests): nobody builds it.
        // Its own faults are said once, below.
        const planting = isPlantingRecipe(recipe);
        const outputs = Array.isArray(recipe.outputs) ? recipe.outputs : [];
        if (outputs.length !== 1 || !hasValue(outputs[0]?.tokenId)) {
            if (!planting) recipeError(recipe, 'outputs', 'builds on a Foundation, so it must output exactly one Token (a tokenId) and nothing else.');
        } else if (!tokens[outputs[0].tokenId]) {
            recipeError(recipe, 'outputs[0].tokenId', `builds ${show(outputs[0].tokenId)}, which does not exist.`);
        }
        if (hasValue(recipe.foundationMinTier) && !isPositiveInteger(recipe.foundationMinTier)) {
            recipeError(recipe, 'foundationMinTier', `minimum Foundation tier is ${show(recipe.foundationMinTier)}; it must be a whole number of 1 or more.`);
        }
        for (const kind of recipe.foundationKinds) {
            if (!FOUNDATION_KINDS.includes(kind)) {
                recipeError(recipe, 'foundationKinds', `names the Foundation kind ${show(kind)}; it must be one of ${FOUNDATION_KINDS.join(', ')}.`);
                continue;
            }
            // Only once a Foundation of the kind exists: a kind with none says nothing here.
            const ofKind = Object.values(tokens).filter((t) => t?.foundation?.kind === kind);
            if (ofKind.length > 0 && !ofKind.some((t) => foundationTierMeets(t, recipe))) {
                recipeWarning(recipe, 'foundationMinTier',
                    `needs a tier ${foundationMinTierOf(recipe)} Foundation, but no ${kind} Foundation is tier ${foundationMinTierOf(recipe)} or higher yet, so nothing can build it there (allowed while it is being authored).`);
            }
            const skills = new Set(Object.values(tokens)
                // A Foundation whose own skill is not real is reported on that
                // Token; it says nothing about which skill this recipe needs.
                .filter((t) => t?.foundation?.kind === kind && skillIds.has(t.foundation.skill))
                .map((t) => t.foundation.skill));
            const mismatched = [...skills].filter((s) => s !== recipe.skill);
            if (!planting && mismatched.length > 0) {
                recipeError(recipe, 'skill',
                    `is a ${show(recipe.skill ?? 'blank')} recipe, but ${kind} Foundations are built with ${mismatched.join(', ')}.`);
            }
            // A Foundation with a "Stands on" of its own keeps it while it builds
            // (`GroundRules.siteRulesFor`), so a build that may stand on none of it never happens there.
            const builtId = outputs.length === 1 ? outputs[0]?.tokenId : null;
            const built = builtId ? tokens[builtId] : null;
            if (!built) continue;
            const builtGround = groundOf(built);
            for (const [fid, fdef] of Object.entries(tokens)) {
                if (fdef?.foundation?.kind !== kind) continue;
                const own = groundOf(fdef);
                if (!own.length || groundsMeet(own, builtGround)) continue;
                recipeError(recipe, 'foundationKinds',
                    `builds ${tokenLabel(builtId)} on ${kind} Foundations, but ${tokenLabel(fid)} stands on ${groundWords(own)} and ${built.name || builtId} on ${groundWords(builtGround)}: no ground is both, so it can never be built there.`);
            }
        }
    }

    // ── Plantings: a recipe grown on Farmland ──
    for (const recipe of recipes) {
        for (const fault of plantingFaults(recipe)) {
            (fault.severity === 'error' ? recipeError : recipeWarning)(recipe, fault.field, fault.text);
        }
    }

    // ── Crops: a recipe a Field grows ──
    for (const recipe of recipes) {
        if (!recipe || recipe.crop === undefined || recipe.crop === null) continue;
        const c = recipe.crop;
        if (typeof c !== 'object' || Array.isArray(c)) {
            recipeError(recipe, 'crop', `crop is ${show(c)}; it must be a block.`);
            continue;
        }
        const cropErr = (field, text) => recipeError(recipe, field, text);
        if (c.growMs !== undefined) checkTime(cropErr, 'crop.growMs', 'crop grow time', c.growMs);
        if (c.harvests !== undefined) checkPositive(cropErr, 'crop.harvests', 'crop harvests', c.harvests);
        // The retired load and chance to finish: read as the harvests only while none are set (`cropTermsOf`).
        const harvestsSet = isPositiveInteger(c.harvests);
        if (c.load !== undefined) {
            checkPositive(cropErr, 'crop.load', 'crop load', c.load);
            recipeWarning(recipe, 'crop.load', harvestsSet
                ? 'has a load, which is retired: its harvests stand and the load is ignored. Delete the load.'
                : `has a load, which is retired: until its harvests are set it gives ${cropTermsOf(recipe).harvests}. Set its Harvests in the crop row.`);
        }
        if (c.endChance !== undefined) {
            checkEndChance(cropErr, 'crop.endChance', 'crop chance to finish', c.endChance);
            recipeWarning(recipe, 'crop.endChance', harvestsSet || isPositiveInteger(c.load)
                ? 'has a chance to finish, which is retired and ignored. Delete it.'
                : `has a chance to finish, which is retired: until its harvests are set it gives ${cropTermsOf(recipe).harvests}. Set its Harvests in the crop row.`);
        }
        if (!Array.isArray(recipe.inputs) || recipe.inputs.length === 0) {
            recipeWarning(recipe, 'inputs', 'is a crop with no inputs, so sowing it costs no seed (allowed).');
        }
    }

    // ── Offerings: a recipe a shrine burns ──
    for (const recipe of recipes) {
        if (!recipe || recipe.offering === undefined || recipe.offering === null) continue;
        const o = recipe.offering;
        if (typeof o !== 'object' || Array.isArray(o)) {
            recipeError(recipe, 'offering', `offering is ${show(o)}; it must be a block.`);
            continue;
        }
        if (o.litMs !== undefined) checkTime((field, text) => recipeError(recipe, field, text), 'offering.litMs', 'offering lit time', o.litMs);
        if (!Array.isArray(recipe.inputs) || recipe.inputs.length === 0) {
            recipeWarning(recipe, 'inputs', 'is an offering with no inputs, so it keeps its shrine lit for nothing (allowed).');
        }
        if (Array.isArray(recipe.outputs) && recipe.outputs.length > 0) {
            recipeWarning(recipe, 'outputs', 'is an offering that also makes something; a shrine’s cycle lights it, and its outputs land as well (allowed, but likely a leftover).');
        }
    }

    // ── Station kinds: on a station's Works as rule and on a recipe ──
    // A retired kind narrows nothing, so it is a leftover to clear, not a fault.
    const skillName = skillNamesOf(skills);
    const kindsOf = (skill) => stationKindsOfSkill(skill).map(stationKindLabel).join(' or ');
    /** "can be a Smelter or a Blacksmith", or, for a skill with one station, "names no station kind". */
    const kindChoice = (skill) => (kindsOf(skill) ? `can be ${kindsOf(skill)}` : 'names no station kind');
    const stations = Object.entries(tokens)
        .filter(([, def]) => stationSkillOf(def) && !def?.foundation)
        .map(([id, def]) => ({ id, def, skill: stationSkillOf(def), kind: stationKindOf(def) }));
    for (const { id, def, skill, kind } of stations) {
        if (kind && isRetiredStationKind(kind)) {
            tokenWarning(id, 'stationKind', `works as a ${stationKindLabel(kind)}, a retired station kind that narrows nothing: it is a ${skillName(skill)} station with no kind, offering the ${skillName(skill)} recipes that name no station. Clear the kind (Any station) or pick one, or delete the Token if a building replaces it.`);
        } else if (kind && !STATION_KINDS.includes(kind)) {
            tokenError(id, 'stationKind', `works as the station kind ${show(kind)}; it must be one of ${STATION_KINDS.join(', ')}.`);
        } else if (kind && stationKindSkill(kind) !== skill) {
            tokenError(id, 'stationKind', `works as a ${skillName(skill)} ${stationKindLabel(kind)}, a ${skillName(stationKindSkill(kind))} station kind; a ${skillName(skill)} station ${kindChoice(skill)}.`);
        }
        // A Field's crops and a shrine's offerings have their own line above.
        if (runsNoRecipe(kind) || hasValue(def.field) || hasValue(def.shrine)) continue;
        const own = recipes.filter((r) => isStationRecipe(r) && r.skill === skill);
        if (own.length > 0 && !own.some((r) => stationKindOffers(kind, r))) {
            tokenWarning(id, 'stationKind', `works as a ${skillName(skill)} station${kind ? ` (${stationKindLabel(kind)})` : ' with no kind'} that offers nothing: every ${skillName(skill)} recipe names a station it is not. ${kindsOf(skill) ? `Pick its kind (${kindsOf(skill)}), or delete the Token.` : 'Clear the station named on those recipes, or delete the Token.'}`);
        }
    }
    for (const recipe of recipes) {
        if (!recipe || recipe.stationKinds === undefined) continue;
        if (!Array.isArray(recipe.stationKinds)) {
            recipeError(recipe, 'stationKinds', `station kinds are ${show(recipe.stationKinds)}; they must be a list.`);
            continue;
        }
        const retired = retiredStationKindsOf(recipe);
        if (retired.length) {
            recipeWarning(recipe, 'stationKinds', `is still marked Made at ${retired.map(stationKindLabel).join(', ')}, retired station kinds that narrow nothing: every ${recipe.skill} station offers it. Untick them.`);
        }
        for (const kind of recipe.stationKinds) {
            if (!STATION_KINDS.includes(kind) && !isRetiredStationKind(kind)) {
                recipeError(recipe, 'stationKinds', `names the station kind ${show(kind)}, which is no station: no station offers it. It must be one of ${STATION_KINDS.join(', ')}.`);
            } else if (recipe.skill && STATION_KINDS.includes(kind) && stationKindSkill(kind) !== recipe.skill) {
                recipeError(recipe, 'stationKinds', `is marked Made at ${stationKindLabel(kind)}, a ${skillName(stationKindSkill(kind))} station; a ${skillName(recipe.skill)} recipe is made at ${kindsOf(recipe.skill) || `any ${skillName(recipe.skill)} station (clear the mark)`}.`);
            }
        }
        const live = recipeStationKinds(recipe).filter((k) => STATION_KINDS.includes(k));
        if (live.length > 1) {
            recipeWarning(recipe, 'stationKinds', `is marked Made at ${live.map(stationKindLabel).join(', ')}; a recipe is made at one station. Keep one.`);
        }
    }

    return out;
}

/** A Hideout robs and a Laboratory studies: neither runs a recipe, so neither is asked what it offers. */
const runsNoRecipe = (kind) => kind === HIDEOUT_KIND || kind === LABORATORY_KIND;

/** Skill id to its name, from the audit's `skills` (ids, skill objects or a map); an unnamed skill reads as its id. */
function skillNamesOf(skills) {
    const names = new Map();
    const list = !skills ? [] : Array.isArray(skills) ? skills : Object.entries(skills).map(([id, s]) => (s?.id ? s : { id, ...(typeof s === 'object' ? s : {}) }));
    for (const s of list) if (s && typeof s === 'object' && s.id && s.name) names.set(s.id, s.name);
    return (id) => names.get(id) || id || 'skill-less';
}
