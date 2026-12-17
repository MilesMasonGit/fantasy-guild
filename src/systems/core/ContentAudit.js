import { TOKENS, getTokenType } from '../../config/registries/tokenRegistry.js';
import { statementsOf, hasRetiredEffectData, stationSkillOf, stationKindOf, KEYWORD, getKeyword, keywordAllowsRole } from '../effects/statements.js';
import { getTriggerEvent, momentSupplies, everyOf } from '../../config/registries/triggerRegistry.js';
import { getRole } from '../../config/registries/roleRegistry.js';
import { getReach, DEFAULT_REACH } from '../../config/registries/reachRegistry.js';
import { filtersOf, getFilterKind, FILTER_NEEDS } from '../../config/registries/filterRegistry.js';
import { deriveTokenType } from '../../config/registries/tokenTypeDerivation.js';
import { isOutputCurrency } from '../../config/registries/tokenConstants.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { isEnemyDef, enemyProfileOf, LEFTOVER_ENEMY_FIELDS } from '../../config/registries/enemyProfile.js';
import { EFFECTS, getEffect, cutRulesOf } from '../../config/registries/effectRegistry.js';
import { CUT_EFFECT_TYPES } from '../effects/effectMigration.js';
import { effectRefsOf, duplicateRefsOf, hasWorkingStatements, usedBy, statusBlockOf } from '../effects/effectLibrary.js';
import { ITEMS, getItem } from '../../config/registries/itemRegistry.js';
import { coinWorthFindings } from '../../config/registries/itemCoins.js';
import { itemUseDropsOf, itemUseProblem } from '../../config/registries/itemUse.js';
import { coinCostFindings } from '../../config/registries/coinCosts.js';
import { STANDS_ON_CHOICES, OLD_STANDS_ON, isStandsOnWord, standsOnWord } from '../atlas/TerrainMap.js';
import { START_GROUND_ID } from '../atlas/StartGround.js';
import { listPooledSkillIds, runsNoRecipe, getRecipe } from '../../config/registries/recipePoolRegistry.js';
import { SPRITE_MANIFEST } from '../../config/registries/sprite-manifest.js';
import { currentSpriteName } from '../../utils/AssetManager.js';
import { lengthText, joinWords } from '../../utils/Formatters.js';
import { warnMissingContent } from '../../utils/missingContent.js';
import { isWorkedWithoutSkill, WORK_SKILL_WHY } from './workSkillRule.js';
import { auditLifecycleBlocks } from './lifecycleAudit.js';
import { kindStatements } from '../effects/enemyKindEffects.js';
import { findUnknownRefs } from './unknownRefRule.js';
import { toolFindings } from './toolRule.js';
import { spotFindings } from './spotRule.js';
import { summonFindings } from './summonRule.js';
import { fishFindings } from './fishRule.js';
import { crimeFindings } from './crimeRule.js';
import { isSpentCategory, isAlwaysOn, ALWAYS_ON_IDLE_WHY } from './consumableRule.js';
import { SKILLS } from '../../config/registries/skillRegistry.js';
import { listRecipes } from '../../config/registries/recipePoolRegistry.js';
import { authoredSkillPerks } from '../../config/registries/perkRegistry.js';
import { perkFindings } from './perkRule.js';
import { masteryFindings } from './masteryRule.js';
import { authoredMasteryLadder, masteryLadder } from '../../config/registries/masteryLadderRegistry.js';
import { allEvents } from '../../config/registries/eventRegistry.js';
import { authoredHallSky } from '../../config/registries/hallStarRegistry.js';
import { hallStarFindings, hallRequiredFindings } from './hallStarRule.js';
import { gearDefenceFindings } from './gearDefenceRule.js';
import { effectStackFindings } from './effectStackRule.js';
import { fightReachFindings } from './fightReachRule.js';
import { thornsFindings } from './thornsRule.js';
import { drinkScrollFindings, SCROLL_RULE } from './scrollRule.js';
import { auditChests } from './chestAudit.js';
import { specialsFindings } from './specialsRule.js';
import { authoredEvents } from '../../config/registries/eventRegistry.js';
import { eventProblems, EVENT_BIOMES } from '../../config/eventTable.js';
import { worldTables } from '../../config/registries/worldTablesRegistry.js';
import { biomeTableProblems } from '../../config/worldTablesShape.js';

/**
 * ContentAudit — one pass over every cross-reference in the content set,
 * reporting the ones that do not resolve.
 *
 * Registry accessors end `return X[id] || null` and every caller survives a
 * null, so a missing definition looks like ordinary gameplay. This makes it
 * visible.
 *
 * It only WARNS: nothing here blocks boot, throws or repairs, because the
 * content set is deliberately half-authored. Every step is wrapped so a
 * malformed definition produces a report line, never an exception.
 * Output is written for the content author: what is broken, where, and what
 * it points at.
 */

/** Every reference kind the audit knows how to follow, and how to resolve it. */
const RESOLVERS = {
    Token: id => !!getTokenType(id),
    item: id => !!getItem(id),
    // `enemy` resolves through the Token registry: an enemy IS a Token, so its id is a Token id.
    enemy: id => !!getTokenType(id),
    sprite: id => !!SPRITE_MANIFEST[currentSpriteName(id)],
    // A status is a library effect carrying a `status` block.
    status: id => !!statusBlockOf(getEffect(id)),
    'recipe pool': id => listPooledSkillIds().includes(id),
    recipe: id => !!getRecipe(id)
};

/**
 * One finding. `where` is where a person would go to fix it; `what` says what
 * is wrong in a sentence they can act on.
 */
function finding(where, what) {
    return { where, what };
}

/**
 * Check one reference and, if it dangles, describe it.
 *
 * A blank or missing reference is NOT a finding: an unset field is how content
 * says "this Token has no enemy", and flagging those would bury the real
 * results under hundreds of lines of noise.
 */
function checkRef(out, where, kind, value, role) {
    if (value === null || value === undefined || value === '') return;
    const resolve = RESOLVERS[kind];
    if (!resolve) return;
    let ok;
    try {
        ok = resolve(value);
    } catch {
        // A resolver that throws means the reference is unusable, which is the
        // same practical answer as "does not exist".
        ok = false;
    }
    if (!ok) {
        out.push(finding(where, `${role} points at the ${kind} "${value}", which does not exist`));
    }
}

/**
 * Items: their effect references. An item is a bearer, so it can dangle
 * like a Token: a renamed or deleted entry, or one entry named twice.
 */
function auditItemEffects(out) {
    for (const [itemId, def] of Object.entries(ITEMS || {})) {
        const where = `Item "${itemId}"`;

        for (const { effectId } of effectRefsOf(def)) {
            if (!getEffect(effectId)) {
                out.push(finding(where,
                    `one of its rules points at the effect "${effectId}", which does not exist — ` +
                    `it was probably renamed or deleted in the CMS. The item carries no rule from it.`));
            }
        }

        for (const effectId of duplicateRefsOf(def)) {
            out.push(finding(where,
                `names the effect "${effectId}" more than once. A hero's loadout adds the two ` +
                `(their scales add in full), so one reference at the summed scale says the same — ` +
                `remove the second and raise the scale instead.`));
        }

        for (const { effectId } of effectRefsOf(def)) auditGuildOnlyAxes(out, where, getEffect(effectId));

        if (isSpentCategory(def?.equipSlot)) {
            const idle = effectRefsOf(def)
                .filter(({ effectId }) => statementsOf(getEffect(effectId)).some(isAlwaysOn))
                .map(({ effectId }) => effectId);
            if (idle.length) {
                out.push(finding(where, `carries an always-on rule (from ${idle.join(', ')}). ${ALWAYS_ON_IDLE_WHY}`));
            }
        }
    }
}

/** Tokens: their recipes, their effects, and the things they open onto. */
function auditTokens(out) {
    for (const [tokenId, def] of Object.entries(TOKENS || {})) {
        const where = `Token "${tokenId}"`;
        if (!def || typeof def !== 'object') {
            out.push(finding(where, 'has no definition behind it'));
            continue;
        }

        checkRef(out, where, 'sprite', def.sprite, 'Its artwork');
        // A Hideout robs a camp and a Laboratory studies a node: neither runs a recipe, so its skill needs no pool.
        if (!runsNoRecipe(stationKindOf(def))) checkRef(out, where, 'recipe pool', stationSkillOf(def), 'The skill it works as');

        if (isWorkedWithoutSkill(def)) {
            out.push(finding(where, `is worked by a hero but names no skill. ${WORK_SKILL_WHY}`));
        }

        for (const input of def.config?.inputs || []) {
            checkRef(out, where, 'item', input?.itemId, 'An ingredient it consumes');
        }
        for (const output of def.config?.outputs || []) {
            // An output names an item (a currency row is retired: nothing pays it).
            // A row with neither is an authoring slip that reads as a real payout
            // and quietly produces nothing.
            if (!output?.itemId && !output?.currency) {
                out.push(finding(where, 'has an output row that names neither an item nor a currency, so it produces nothing'));
                continue;
            }
            if (output.currency && !isOutputCurrency(output.currency)) {
                out.push(finding(where,
                    `pays out in "${output.currency}", which is not a currency the game knows (and a currency output pays nothing)`));
            }
            checkRef(out, where, 'item', output?.itemId, 'Something it produces');
        }
        for (const entry of Array.isArray(def.rareTable?.entries) ? def.rareTable.entries : []) {
            checkRef(out, where, 'item', entry?.itemId, 'A find on its rare drop table');
        }

        auditRetiredEffectShape(out, where, def);
        auditEffectRefs(out, where, def);
        auditGuildOnlyAxes(out, where, def);
        auditHeroOrGuildAxes(out, where, def);
        auditEnemyCounts(out, where, def);
        auditEnemyLeftovers(out, where, def);
        auditStatements(out, where, def);
        auditDerivedType(out, where, def);
        auditStandsOn(out, where, def);
        auditRetiredArtSize(out, where, def);
        for (const id of Array.isArray(def.standsNear) ? def.standsNear : []) {
            checkRef(out, where, 'Token', id, 'Its "Stands near"');
        }
    }

}

/**
 * The retired Token Size (`artSize`): every Token is one size, so the game reads a Token still
 * carrying it as standard. Harmless, so named here rather than among the CMS's blocking findings;
 * the CMS has no control for it, so a change pack removes it.
 */
function auditRetiredArtSize(out, where, def) {
    if (def.artSize === undefined) return;
    out.push(finding(where, `still carries a Token Size ("${def.artSize}"), which the game no longer reads: every Token is drawn and spaced at one size. A change pack removes it.`));
}

/** A "Stands on" word as the CMS's chip shows it, or a terrain the chips do not name as it is. */
function groundLabel(word) {
    return STANDS_ON_CHOICES.find(choice => choice.id === word)?.label || word;
}

/** "Water", "Shore or Stone", "Water, Shore, Grass or Stone". */
function groundLabels(words) {
    return joinWords(words.map(groundLabel), 'or');
}

/**
 * A "Stands on" word the game does not know. Placement drops it (`standsOnOf`), so a renamed or
 * hand-typed word never strands a Token, but the Token then stands somewhere its author did not
 * mean. An old Rock or Sand is read as Stone (`TerrainMap.OLD_STANDS_ON`) and named so the CMS can
 * tick Stone instead.
 */
function auditStandsOn(out, where, def) {
    const list = def.standsOn;
    if (list === undefined || list === null) return;
    if (!Array.isArray(list)) {
        out.push(finding(where,
            `has a "Stands on" that is not a list of grounds (${JSON.stringify(list)}), so it is ignored ` +
            `and the Token may stand anywhere dry. Tick its grounds again in the CMS.`));
        return;
    }
    const anyKnown = list.some(word => standsOnWord(word) !== null);
    for (const word of list) {
        if (isStandsOnWord(word)) continue;
        if (Object.prototype.hasOwnProperty.call(OLD_STANDS_ON, word)) {
            out.push(finding(where,
                `its "Stands on" names "${word}", which is no longer a ground of its own: the game reads it as ` +
                `${groundLabel(OLD_STANDS_ON[word])}. Tick ${groundLabel(OLD_STANDS_ON[word])} in the CMS instead.`));
            continue;
        }
        out.push(finding(where,
            `its "Stands on" names "${word}", which is not a ground the game knows ` +
            `(${groundLabels(STANDS_ON_CHOICES.map(choice => choice.id))}), so that word is ignored` +
            `${anyKnown ? '' : ' and the Token may stand anywhere dry'}. Tick its grounds again in the CMS.`));
    }
}

/**
 * A bearer's references into the named effect library. A ref naming a renamed
 * or deleted entry resolves to nothing: the Token still loads and plays, with
 * one rule fewer.
 */
function auditEffectRefs(out, where, def) {
    for (const { effectId } of effectRefsOf(def)) {
        if (!getEffect(effectId)) {
            out.push(finding(where,
                `one of its rules points at the effect "${effectId}", which does not exist — ` +
                `it was probably renamed or deleted in the CMS. The Token loads without that rule.`));
        }
    }

    /**
     * One bearer naming one entry twice.
     *
     * Not a style problem: both copies expand to statements carrying the **same
     * statement id**, and per-statement state (`instance.blockUpkeep[id]`,
     * `instance.blockCooldowns[id]`) is keyed by that id — so one upkeep clock
     * and one cooldown would be shared between two rules that are meant to be
     * separate. "Twice as strong" is the `scale` field, not the same effect
     * listed twice.
     */
    for (const effectId of duplicateRefsOf(def)) {
        out.push(finding(where,
            `names the effect "${effectId}" more than once. Two copies share one upkeep ` +
            `clock and one cooldown, so the second does not behave as its own rule — ` +
            `remove the duplicate and use the effect's scale instead.`));
    }
}

/**
 * An enemy's rule on its swings or hits fires on every one: its attacks are its moves, picked by
 * weight, with no every-Nth timing (`FightMoments`). A count left on one (an old "every 4th swing"
 * heavy strike) is ignored, so it is named.
 */
function auditEnemyCounts(out, where, def) {
    if (!isEnemyDef(def)) return;
    for (const statement of [...statementsOf(def), ...kindStatements(enemyProfileOf(def)?.kindEffects)]) {
        const moment = getTriggerEvent(statement?.when?.event);
        if (!moment?.fightMoment || !moment.countNoun || everyOf(statement.when) <= 1) continue;
        const holder = statement.sourceEffectId ? ` (in its effect "${statement.sourceEffectId}")` : '';
        const noun = moment.countNoun.toLowerCase();
        out.push(finding(where,
            `has a rule${holder} that fires once every ${everyOf(statement.when)} ${noun}s, but an enemy's rules ` +
            `fire on every ${noun}: the count is ignored. Set it to 1, or make it one of its moves.`));
    }
}

/**
 * Marks an enemy may still carry that the game no longer reads (`LEFTOVER_ENEMY_FIELDS`), and a work
 * cycle's XP on one, which a kill never pays. Harmless, so named here at boot (and removed with one
 * click in the CMS) rather than among the CMS's blocking findings.
 */
function auditEnemyLeftovers(out, where, def) {
    if (!isEnemyDef(def)) return;
    for (const field of LEFTOVER_ENEMY_FIELDS) {
        if (def.enemy[field] !== undefined) {
            out.push(finding(where, `still carries "${field}", which the game no longer reads (a boss is what a boss camp spawns; the level fills the numbers). Remove it in the CMS.`));
        }
    }
    if (Number(def.config?.xp) > 0) {
        out.push(finding(where, `carries a work cycle's XP (${def.config.xp}), which a kill never pays: a kill pays its level's XP. Remove it in the CMS, under Fight.`));
    }
}

/** A guild-only rule (Recovery, Loadout Slots) on a Token or an item: only a Guild Hall star's reaches anyone. */
function auditGuildOnlyAxes(out, where, def) {
    for (const statement of statementsOf(def)) {
        if (statement?.keyword !== KEYWORD.PROVIDES) continue;
        const entry = getPaletteEntry(statement.payload?.type);
        if (!entry?.guildOnly) continue;
        out.push(finding(where,
            `has a ${entry.label} rule, but only a Guild Hall star's reaches anyone — here it does nothing. ` +
            `Put it on a star in the Hall.`));
    }
}

/**
 * A hero-or-guild rule (Salvage) on a Token: only a hero's gear, perks or a Guild Hall star reach
 * anyone. One a building in reach lends (Regen, `lentInReach`) is not named.
 */
function auditHeroOrGuildAxes(out, where, def) {
    for (const statement of statementsOf(def)) {
        if (statement?.keyword !== KEYWORD.PROVIDES) continue;
        const entry = getPaletteEntry(statement.payload?.type);
        if (!entry?.heroOrGuild || entry.lentInReach) continue;
        out.push(finding(where,
            `has a ${entry.label} rule, but a Token's ${entry.label} reaches nobody: only a hero's gear, ` +
            `perks or a Guild Hall star give it. Put it on an item, a perk or a star.`));
    }
}

/**
 * The library itself: a named effect that wraps no working statement is
 * reported by name every boot. An unreferenced entry is a softer finding
 * (mid-authoring content is normal), reported so forgotten entries can be found.
 */
function auditEffects(out) {
    const perkEffects = new Set(Object.values(authoredSkillPerks() || {})
        .flatMap(record => (Array.isArray(record?.perks) ? record.perks : []).map(row => row?.effectId)));
    // An enemy's kinds are library effects too.
    const kindEffects = new Set(Object.values(TOKENS || {})
        .flatMap(def => (isEnemyDef(def) ? enemyProfileOf(def)?.kindEffects || [] : [])));
    // So are the mastery ladder's steps.
    const masteryEffects = new Set(masteryLadder().map(step => step.effectId));
    for (const [effectId, entry] of Object.entries(EFFECTS || {})) {
        const where = `Effect "${entry?.name || effectId}"`;

        const cut = cutRulesOf(effectId);
        if (cut.length) {
            out.push(finding(where, `(allowed) "${effectId}" carries ` +
                `${cut.map(type => `a ${CUT_EFFECT_TYPES[type]} rule`).join(' and ')}, an effect cut from the game: ` +
                'the rule gives nothing and is dropped as the game loads. Delete it in the CMS.'));
            // Its only rules were cut: said once, above, not again as an empty name.
            if (!statementsOf(entry).length) continue;
        }

        if (!hasWorkingStatements(entry)) {
            out.push(finding(where,
                'is a name with no working rule behind it. A named effect must wrap at least ' +
                'one statement that names a keyword — open it in the CMS and give it a rule, ' +
                'or delete it.'));
            continue;
        }

        // Items carry their rules here, not inline, so the target-shape
        // tripwires have to read the library too.
        auditAppliesTargetShape(out, where, entry);
        auditRetiredTime(out, where, entry);

        if (usedBy(effectId, TOKENS || {}, ITEMS || {}).length === 0 && !perkEffects.has(effectId) && !kindEffects.has(effectId) && !masteryEffects.has(effectId)) {
            out.push(finding(where, 'is not used by anything. Not a fault if you are still ' +
                'building what it is for — but nothing references it today.'));
        }
    }
}

/**
 * Old-shape effect data (`effectBlocks`) is deliberately not migrated and not
 * reinterpreted: a half-translation that quietly does something slightly
 * different is worse. Such a Token loads and plays with no rules, so this
 * must be impossible to miss.
 */
function auditRetiredEffectShape(out, where, def) {
    if (!hasRetiredEffectData(def)) return;

    const blocks = Array.isArray(def.effectBlocks) ? def.effectBlocks : [def.buff];
    const parts = [];
    for (const block of blocks) {
        for (const mod of block?.modifiers || []) {
            parts.push(mod?.type === 'BONUS_DROP' ? 'a Grants rule' : `a Provides rule (${mod?.type})`);
        }
        for (const tag of block?.provides || []) {
            parts.push(`an Acts as rule (${typeof tag === 'string' ? tag : tag?.tag})`);
        }
        if (block?.cost?.items?.length) parts.push('an upkeep cost');
    }

    const summary = parts.length
        ? `It needs re-authoring as: ${[...new Set(parts)].join(', ')}.`
        : 'It carried no working rule anyway, so nothing was lost — delete the empty block.';

    out.push(finding(where,
        'still uses the RETIRED "effect blocks" shape, so it currently does nothing in game. ' +
        `Open it in the CMS and rebuild its rules in the Rules section. ${summary}`));
}

/**
 * ⚠️ **Two tripwires on how a rule names who it reaches**.
 *
 * 1. **A leftover `payload.target`.** The retired `target: 'enemy'` flag is
 *    converted to the enemy role on load, by the game and the CMS alike, and
 *    the runtime no longer reads it. So one still present means a load path
 *    that skipped the conversion, or a value the flag never had — either way it
 *    is stored and read by nothing, which is exactly what this file names.
 * 2. **An `Applies` with a role AND a filter or reach.** A role replaces the
 *    filter and the reach, so an authored Coast filter or a board-wide
 *    reach beside it is silently ignored. The blank defaults every new
 *    statement is born with (`mode: 'all'`, nearby) say nothing and are not
 *    reported.
 */
function auditAppliesTargetShape(out, where, def) {
    for (const statement of statementsOf(def)) {
        const payload = statement?.payload;
        if (payload && typeof payload === 'object' && Object.prototype.hasOwnProperty.call(payload, 'target')) {
            out.push(finding(where,
                `one of its rules still carries the retired "target: ${String(payload.target)}" setting, ` +
                `which nothing reads any more — so it does not decide who the rule reaches. To aim at the ` +
                `creature a hero is fighting, set "aims at" to the enemy in the CMS.`));
        }

        if (statement?.keyword !== KEYWORD.APPLIES || !statement?.target?.role) continue;
        const to = statement.to;
        const filtered = (to?.mode && to.mode !== 'all') || filtersOf(to).length > 0;
        const reached = !!statement.reach && statement.reach !== DEFAULT_REACH;
        if (filtered || reached) {
            const role = getRole(statement.target.role)?.label || statement.target.role;
            const what = [filtered && 'a target filter', reached && 'a reach'].filter(Boolean).join(' and ');
            out.push(finding(where,
                `one of its "Applies" rules aims at ${role} and also carries ${what} — the role replaces ` +
                `both, so the ${filtered && reached ? 'filter and reach are' : filtered ? 'filter is' : 'reach is'} ` +
                `stored and read by nothing. Clear ${filtered && reached ? 'them' : 'it'}, or clear the role.`));
        }
    }
}

/**
 * ⚠️ **A time left on an `Applies` rule.** Timed effects are retired: what a rule applies lasts for
 * the fight, the swing or the work cycle, and with none of them fires once as the rule runs. A time
 * kept from before is read by nothing, so a buff meant to last a while is never carried. The blank 0
 * every rule was once born with (still in shipped effects) means no time, so only a real time is
 * named.
 */
function auditRetiredTime(out, where, def) {
    for (const statement of statementsOf(def)) {
        const ms = Number(statement?.payload?.durationMs);
        if (statement?.keyword !== KEYWORD.APPLIES || !(ms > 0)) continue;
        out.push(finding(where,
            `one of its "Applies" rules still asks for its effect to last ${lengthText(ms)}, and timed effects ` +
            `are retired: nothing reads that time, so the effect fires once as the rule runs and nobody ` +
            `carries it. In the CMS, tick "for the fight" or "for the cycle" instead, and untick the ` +
            `rule's old timer to clear it.`));
    }
}

/** Every reference a statement can make, followed. */
function auditStatements(out, where, def) {
    auditAppliesTargetShape(out, where, def);
    for (const statement of statementsOf(def)) {
        const payload = statement?.payload || {};

        if (statement?.to?.mode === 'id') {
            checkRef(out, where, 'Token', statement.to.value, 'The Token one of its rules targets');
        }
        checkRef(out, where, 'item', payload.itemId, 'An item one of its rules grants');
        for (const entry of [...(payload.consumes || []), ...(payload.produces || [])]) {
            checkRef(out, where, 'item', entry?.itemId, 'An item one of its Converts rules moves');
        }
        for (const tokenId of payload.tokenIds || []) {
            checkRef(out, where, 'Token', tokenId, 'A Token one of its rules names');
        }
        for (const entry of statement?.upkeep?.items || []) {
            checkRef(out, where, 'item', entry?.itemId, 'An item one of its rules costs to run');
        }
        checkRef(out, where, 'item', statement?.when?.watchItemId, 'The item one of its rules watches for');
        // A bare `statusId` names nothing: statuses are library effects.
        if (payload.statusId && !payload.effectId) {
            out.push(finding(where,
                `one of its rules applies the retired status "${payload.statusId}", so it does nothing. ` +
                `Statuses are effects now: pick one in its Applies rule.`));
        }
        if (statement?.keyword === KEYWORD.PROVIDES && getPaletteEntry(payload.type)?.categories === 'status') {
            checkRef(out, where, 'status', payload.category, 'The status one of its rules names');
        }

        // A trigger that watches for a *specific* item and was never told which
        // one fires on nothing — and reads in the picker as if it were the
        // coarse "a neighbour completes a cycle" trigger sitting above it.
        const trigger = getTriggerEvent(statement?.when?.event);
        if (trigger?.keywords && !trigger.keywords.includes(statement?.keyword)) {
            out.push(finding(where,
                `one of its rules waits on "${trigger.label}" but does something that moment never runs ` +
                `(${getKeyword(statement.keyword)?.label || statement.keyword}), so it does nothing`));
        }
        if (trigger?.needsItem && !statement.when.watchItemId) {
            out.push(finding(where,
                `one of its rules waits for a neighbour to produce a specific item but never says which, so it never fires`));
        }

        // A tag nothing carries reaches nothing — silent today, and the most
        // common authoring slip there is (a capital letter in the wrong place).
        if (statement?.to?.mode === 'tag' && statement.to.value && !tokenTagsInUse().has(statement.to.value)) {
            out.push(finding(where,
                `one of its rules aims at Tokens tagged "${statement.to.value}", and no Token carries that tag — so it reaches nothing`));
        }

        /**
         * ⚠️ **A filter on a keyword that cannot aim.**
         *
         * Checked structurally by *legality*, not by runtime: a `to` on a keyword
         * whose grammar declares `filter: false` is data no reader will ever
         * honour, whichever system consumes the keyword.
         */
        const keyword = getKeyword(statement?.keyword);
        if (statement?.to?.mode && keyword && !keyword.filter) {
            out.push(finding(where,
                `one of its rules is a "${keyword.label}" carrying a target filter, and that keyword cannot aim — ` +
                `the filter is stored, shown in the sentence, and read by nothing. Clear it, or use a keyword that targets.`));
        }

        // The same invariant on the reach axis: a reach on a keyword that cannot carry one is read by nothing.
        if (statement?.reach && keyword && !keyword.reach) {
            out.push(finding(where,
                `one of its rules is a "${keyword.label}" carrying a reach, and that keyword has no reach to vary — ` +
                `it is stored and read by nothing. Clear it.`));
        }

        /**
         * ⚠️ **A target may only name a role its moment supplies.**
         *
         * The rule that keeps the targeting vocabulary bounded, enforced here so
         * that content authored before a moment's roles narrowed — or through a
         * hand-edited file — cannot sit there aiming at nobody. A rule targeting
         * "the actor" on *"a neighbour runs out of charges"* reaches nothing
         * whatever the board looks like, because a Token running dry has no
         * actor: it is not a bad board state, it is a rule that can never work.
         */
        const targetRole = statement?.target?.role;
        if (targetRole && !momentSupplies(statement?.when?.event, targetRole)) {
            const moment = getTriggerEvent(statement?.when?.event);
            const where_ = moment ? `"${moment.label}"` : 'a rule with no firing moment';
            out.push(finding(where,
                `one of its rules aims at ${getRole(targetRole)?.label || targetRole}, but ${where_} ` +
                `never supplies one — so the rule reaches nobody, on any board. Pick a moment that has ` +
                `one, or aim somewhere else.`));
        }

        /**
         * ⚠️ **A keyword may only aim at the roles it allows.** The same
         * allowlist the role picker reads, so a "Restores … to the enemy" that
         * arrived by hand-edit or import is named rather than silently inert.
         */
        if (targetRole && keyword?.roles && !keywordAllowsRole(keyword.id, targetRole)) {
            out.push(finding(where,
                `one of its rules is a "${keyword.label}" aimed at ${getRole(targetRole)?.label || targetRole}, ` +
                `and a "${keyword.label}" can never aim there — so the rule reaches nobody. Aim somewhere else.`));
        }

        /**
         * ⚠️ **A state filter on a rule read at placement time can never pass.**
         *
         * `Cannot` is evaluated by `Placement.js` at the instant a Token is put
         * down, against the DEFINITIONS around it — there is no live instance to
         * ask how worn a neighbour is, and no cycle in progress to ask who is
         * working it. `matchesFilters` refuses a filter it cannot evaluate, so
         * such a rule refuses every placement check silently. The author is told
         * here rather than left to wonder why the restriction never triggers.
         */
        if (statement?.keyword === KEYWORD.CANNOT) {
            for (const entry of filtersOf(statement.to)) {
                const kind = getFilterKind(entry.kind);
                if (kind && kind.needs !== FILTER_NEEDS.DEF) {
                    out.push(finding(where,
                        `one of its "Cannot" rules filters on "${kind.label}", which is about a Token's ` +
                        `live state — and a placement rule is checked before any of that exists, so the ` +
                        `rule can never match. Filter on a tag or a kind of Token instead.`));
                }
            }
        }

        /**
         * ⚠️ **`EFFECT_TICK` only fires on a CARRIED effect.**
         *
         * `LiveEffects.tick` walks the instances a hero is carrying and fires
         * their `EFFECT_TICK` statements. Nothing walks a Token's or an item's
         * statements looking for that moment, so a rule authored with it on a
         * bearer renders a perfectly good sentence and never fires — the
         * authored-but-inert failure, arriving through the moment picker.
         *
         * The reverse is worth knowing too and is NOT an error: a library entry
         * may legitimately be both applied to somebody and sat on a Token, and
         * only its `EFFECT_TICK` half would be dormant in the second place.
         * So this is reported on the BEARER, where the mistake actually is.
         */
        if (statement?.when?.event === 'EFFECT_TICK') {
            out.push(finding(where,
                `one of its rules fires "every few seconds, while carried" — but that only happens to ` +
                `an effect somebody is CARRYING, and this is a Token. The rule never fires here. ` +
                `Apply the effect to a hero for it to tick, or pick a moment this Token has.`));
        }

        // A reach the vocabulary does not have resolves to "nearby" rather
        // than to nothing, so a typo does not switch a rule off — but it does
        // mean the rule is not doing what its author typed.
        if (statement?.reach && !getReach(statement.reach)) {
            out.push(finding(where,
                `one of its rules asks to reach "${statement.reach}", which is not a reach the game has — ` +
                `it falls back to nearby Tokens. Pick one from the list in the CMS.`));
        }
    }
}

/**
 * Whether the type written in the file still matches what the Token *is*.
 *
 * Since type is derived (`tokenTypeDerivation.js`) and written at sync, a
 * mismatch means the file was edited by hand or the Token has changed since its
 * last sync — either way the sidebar is grouping it wrongly.
 */
function auditDerivedType(out, where, def) {
    // A Token still on the retired shape already has its own line, which says
    // exactly what to rebuild. Adding "and by the way it now reads as a buff"
    // underneath it is the same news twice, and three lines per Token is how an
    // audit stops being read.
    if (hasRetiredEffectData(def)) return;

    const { type, why, warn } = deriveTokenType(def);

    if (def.tokenType && def.tokenType !== type) {
        out.push(finding(where,
            `is filed as a "${def.tokenType}" but reads as a "${type}", because ${why}. Re-syncing from the CMS will refile it`));
        return;
    }
    if (warn) {
        out.push(finding(where, `reads as a ${type} because ${why}`));
    }
}

/** Every tag any Token carries, for the targeting check above. */
function tokenTagsInUse() {
    const tags = new Set();
    for (const def of Object.values(TOKENS || {})) {
        for (const tag of def?.tags || []) tags.add(tag);
    }
    return tags;
}

/** Items: artwork, plus the authoring slips that produce a nameless entry. */
function auditItems(out) {
    for (const [itemId, def] of Object.entries(ITEMS || {})) {
        const where = `Item "${itemId}"`;
        if (!def || typeof def !== 'object') {
            out.push(finding(where, 'has no definition behind it'));
            continue;
        }
        // An item whose id is literally "item" with every field blank is an authoring slip that reads as a real item; a blank name is the tell.
        if (!def.name) {
            out.push(finding(where, 'has no name — it looks like a half-finished entry that was saved by accident'));
        }
        checkRef(out, where, 'sprite', def.sprite, 'Its artwork');
        for (const line of itemUseDropsOf(def)) {
            checkRef(out, where, 'item', line.itemId, 'Something its Use gives');
        }
        const problem = itemUseProblem(def);
        if (problem) out.push(finding(where, problem));
    }
}

// Enemy drops are not audited here: enemies are Tokens, so the Token walk
// already checks their outputs, and a second pass would report each finding twice.

/**
 * The Starter Camp a new game opens on (`StarterCamp.starterCamp()`): every Token and Bank item it
 * names exists, and every Token can stand where it says. Passed in rather than imported:
 * `EngineBootstrap` reads the camp and calls the audit, and importing it back would make the two
 * modules depend on each other in a circle.
 */
function auditStarterCamp(out, camp) {
    if (!camp || typeof camp !== 'object') return;
    const where = 'The Starter Camp';
    const tokens = Array.isArray(camp.tokens) ? camp.tokens : [];
    checkRef(out, where, 'Token', 'token_guild_hall', 'Its Guild Hall');
    tokens.forEach((t, i) => {
        const role = `Token ${i + 1} of ${tokens.length}, at (${t?.x}, ${t?.y}),`;
        const def = getTokenType(t?.typeId);
        if (!def) {
            checkRef(out, where, 'Token', t?.typeId, role);
            return;
        }
        const name = def.name || t.typeId;
        const w = camp.mat?.w;
        const h = camp.mat?.h;
        if (w && h && (t.x < 0 || t.y < 0 || t.x > w || t.y > h)) {
            out.push(finding(where, `${role} the ${name}, stands off the mat it was saved on (${w} × ${h})`));
        }
    });
    for (const itemId of Object.keys(camp.bank || {})) {
        checkRef(out, where, 'item', itemId, 'Its Bank');
    }
    if (camp.ground && camp.ground !== START_GROUND_ID) {
        out.push(finding(where, `was laid out on a ground the game does not have ("${camp.ground}"), so a new game grows a ground of its own round the camp instead`));
    }
}

/**
 * Token Lifecycle blocks: spawner, grows, foundation, shop, trickle (Passive Production), and
 * recipes that build on a Foundation. The rules live in `lifecycleAudit.js`,
 * shared with the CMS Economy Audit so both name the same problems in the same words.
 */
function auditLifecycle(out) {
    const findings = auditLifecycleBlocks({
        tokens: TOKENS,
        items: ITEMS,
        recipes: listRecipes(),
        skills: SKILLS,
    });
    for (const f of findings) {
        const where = `${f.entityType} "${f.entityId}"`;
        out.push(finding(where, f.severity === 'warning' ? `(allowed) ${f.message}` : f.message));
    }
}

/**
 * Skills named in content that the game does not have, retired Promotes rules and weapons naming
 * two styles. The rule lives
 * in `unknownRefRule.js`, shared with the CMS Economy Audit.
 */
function auditUnknownRefs(out) {
    for (const f of findUnknownRefs({ tokens: TOKENS, items: ITEMS, recipes: listRecipes(), effects: EFFECTS })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * Gathering tools: a tool no hero can hold, a need no tool answers, and content still written as
 * tool Tokens. The rule lives in `toolRule.js`, shared with the CMS Economy Audit.
 */
function auditTools(out) {
    for (const f of toolFindings({ tokens: TOKENS, items: ITEMS, recipes: listRecipes() })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * Fishing spots: a spot kind that can never land or catches nothing, a biome the game does not have,
 * and (allowed, a warning) the retired water kinds still written. The rule lives in `spotRule.js`,
 * shared with the CMS Economy Audit.
 */
function auditSpots(out) {
    for (const f of spotFindings({ tokens: TOKENS })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.severity === 'warning' ? `(allowed) ${f.message}` : f.message));
    }
}

/**
 * Summoned workers: a summon that can work nothing, names what the game lacks, works a skill that is not gathering
 * or is never called, and a recipe calling one wrongly. The rule lives in `summonRule.js`, shared
 * with the CMS Economy Audit.
 */
function auditSummons(out) {
    for (const f of summonFindings({ tokens: TOKENS, recipes: listRecipes(), effects: EFFECTS })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * Fishing's catch rules: a second Bait, a water with two Trap catches, a lure that never picks its
 * fish, two of one lure's fish on one map. The rule lives in `fishRule.js`, shared with the CMS
 * Economy Audit.
 */
function auditFish(out) {
    for (const f of fishFindings({ tokens: TOKENS, items: ITEMS })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * Crime: a steal table no thief can roll (on a Token that is no enemy, on a boss, naming a missing
 * item), a caught curve out of range, a Hideout's own outputs that never land. The rule lives in
 * `crimeRule.js`, shared with the CMS Economy Audit.
 */
function auditCrime(out) {
    const bossCampIds = (worldTables()?.kits || []).flatMap(k => k?.bossCamps || []);
    for (const f of crimeFindings({ tokens: TOKENS, items: ITEMS, recipes: listRecipes(), bossCampIds })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * Milestone perks: a table on a skill the game does not have, a perk at a level no hero reaches or
 * naming a missing effect, a rule that does nothing on a hero. The rule lives in `perkRule.js`,
 * shared with the CMS Economy Audit.
 */
function auditPerks(out) {
    for (const f of perkFindings({ skillPerks: authoredSkillPerks(), effects: EFFECTS })) {
        out.push(finding(`Skill "${f.entityId}"`, f.message));
    }
}

/**
 * Science: a ladder step no kind reaches, naming a missing effect or with a rule mastery cannot carry,
 * a curve it cannot use, a per-Token track the game no longer reads, a mastery find that never
 * opens, a Laboratory block that cannot work. The rule lives in `masteryRule.js`, shared with the
 * CMS Economy Audit.
 */
function auditMastery(out) {
    const eventTypeIds = Object.values(allEvents() || {}).map(e => e?.typeId).filter(Boolean);
    for (const f of masteryFindings({ tokens: TOKENS, recipes: listRecipes(), effects: EFFECTS, ladder: authoredMasteryLadder(), eventTypeIds })) {
        out.push(finding(f.entityType === 'Mastery Ladder' ? 'The Mastery Ladder' : `${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * The Guild Hall's authored stars: one that cannot open, names a missing item, Token or
 * constellation, or carries a rule the guild cannot hold; and each of Bunk Beds, Bank Tabs and the
 * Wishing Well the sky lacks. The rules live in `hallStarRule.js`.
 */
function auditHallStars(out) {
    for (const f of hallStarFindings({ sky: authoredHallSky(), items: ITEMS || {}, tokens: TOKENS || {} })) {
        out.push(finding(`Hall star "${f.entityId}"`, f.message));
    }
    for (const f of hallRequiredFindings({ sky: authoredHallSky() })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * Gear's defence: a piece's resistances or damage cut the game cannot read, an off-hand item
 * carrying weapon numbers, and a type the best stack of gear and perks resists 100 % or more. The
 * rule lives in `gearDefenceRule.js`, shared with the CMS Economy Audit.
 */
function auditGearDefence(out) {
    for (const f of gearDefenceFindings({ items: ITEMS, effects: EFFECTS, skillPerks: authoredSkillPerks() })) {
        out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    }
}

/**
 * An effect a hero's best stack of gear and perks pushes to its own limit (a chance at 100 %, the
 * speed-up floor, a cost cut at 100 %), where more stops helping. The rule lives in
 * `effectStackRule.js`, shared with the CMS Economy Audit.
 */
function auditEffectStacks(out) {
    for (const f of effectStackFindings({ items: ITEMS, effects: EFFECTS, skillPerks: authoredSkillPerks() })) {
        out.push(finding(f.entityId ? `${f.entityType} "${f.entityId}"` : f.entityType, f.message));
    }
}

/**
 * A building's fight rules: a combat number on a Token that is no enemy reaches the fights in its
 * reach only through its side, so one with none (or a side no fight reads there) does nothing; a
 * side anywhere else is ignored. The rule lives in `fightReachRule.js`, shared with the CMS's data
 * integrity tab and its pack check.
 */
function auditFightReach(out) {
    const findings = fightReachFindings({
        tokens: TOKENS, items: ITEMS, effects: EFFECTS, skillPerks: authoredSkillPerks(), ladder: authoredMasteryLadder(), sky: authoredHallSky()
    });
    for (const f of findings) {
        out.push(finding(f.entityType === 'Mastery Ladder' ? 'The Mastery Ladder' : `${f.entityType} "${f.entityId}"`, f.message));
    }
}

/** Thorns off a status (it does nothing), or on a status that cannot add its sources up (`thornsRule.js`). */
function auditThorns(out) {
    for (const f of thornsFindings({ effects: EFFECTS })) out.push(finding(`Effect "${f.entityName}"`, f.message));
}

/**
 * A drink and a scroll giving the same effect, and a drink giving XP (`scrollRule.js`, shared with
 * the CMS's pack check and ledger). ⚠️ A drink giving XP is only a warning here: the shipped drinks
 * give it.
 */
function auditDrinksAndScrolls(out) {
    for (const f of drinkScrollFindings({ items: ITEMS, effects: EFFECTS })) {
        const allowed = f.rule === SCROLL_RULE.XP_DRINK ? '(allowed) ' : '';
        out.push(finding(`${f.entityType} "${f.entityId}"`, `${allowed}${f.message}`));
    }
}

/**
 * The scroll and drink specials (`specialsRule.js`, shared with the CMS's data integrity tab and its
 * pack check): a rule giving one the game does not read yet, and a loot link that cannot work, are
 * errors; a link never read or a doubtful one is allowed.
 */
function auditSpecials(out) {
    const findings = specialsFindings({ tokens: TOKENS, items: ITEMS, effects: EFFECTS, recipes: listRecipes(), sky: authoredHallSky() });
    for (const f of findings) {
        const where = `${f.entityType} "${f.entityType === 'Effect' ? f.entityName : f.entityId}"`;
        out.push(finding(where, f.severity === 'warning' ? `(allowed) ${f.message}` : f.message));
    }
}

/** An item's Coin worth, a Shop Token's coins or an enemy's Coin drop the game cannot read, shared with the CMS Economy Audit. */
function auditCoinWorth(out) {
    for (const f of coinWorthFindings({ items: ITEMS })) out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
    for (const f of coinCostFindings({ tokens: TOKENS })) out.push(finding(`${f.entityType} "${f.entityId}"`, f.message));
}

/**
 * The events table: a row that can never land (no kind, no Token, a weight of 0), names a Token
 * that does not exist, a buff with no time, or ground and biomes the game does not know. The rule
 * lives in `eventTable.js`, shared with the CMS's Events page.
 */
function auditEvents(out) {
    const problems = eventProblems(authoredEvents(), {
        hasTokenType: (typeId) => !!getTokenType(typeId),
        groundWords: STANDS_ON_CHOICES.map(c => c.id),
        oldGround: OLD_STANDS_ON,
        biomes: EVENT_BIOMES
    });
    for (const p of problems) out.push(finding(`Event "${p.id}"`, p.message));
}

/** The world tables' biome table: a biome with no terrain row, a kit on a biome with none. */
function auditWorldBiomes(out) {
    for (const message of biomeTableProblems(worldTables())) out.push(finding('World tables', message));
}

/**
 * Walk everything and return the findings.
 * Exported separately from the reporting so a test can assert on the list.
 */
export function auditContent({ starterCamp = null } = {}) {
    const out = [];
    const steps = [
        auditTokens, auditEffects, auditItems, auditItemEffects, auditLifecycle, auditUnknownRefs, auditTools, auditSpots, auditSummons, auditFish, auditCrime, auditPerks, auditMastery, auditHallStars,
        auditGearDefence, auditEffectStacks, auditFightReach, auditThorns, auditDrinksAndScrolls, auditChests, auditSpecials, auditCoinWorth, auditEvents, auditWorldBiomes,
        (o) => auditStarterCamp(o, starterCamp)
    ];
    for (const step of steps) {
        try {
            step(out);
        } catch (error) {
            out.push(finding('The content check itself',
                `could not finish one of its passes (${error?.message || error}) — the results below may be incomplete`));
        }
    }
    return out;
}

/**
 * Run the audit and print it. Called once from `EngineBootstrap.init()`.
 *
 * Returns the findings so a caller can do something else with them; the game
 * ignores the return value on purpose.
 */
export function reportContentIntegrity(options) {
    let findings;
    try {
        findings = auditContent(options);
    } catch (error) {
        // The audit must never be the reason a boot fails.
        console.warn('[Content check] Could not run:', error);
        return [];
    }

    if (findings.length === 0) {
        console.info('[Content check] Every content reference resolves. Nothing broken.');
        return findings;
    }

    // Group by location so one broken Token reads as one entry with its
    // problems under it, rather than as five unrelated lines.
    const byWhere = new Map();
    for (const f of findings) {
        if (!byWhere.has(f.where)) byWhere.set(f.where, []);
        byWhere.get(f.where).push(f.what);
    }

    const lines = [];
    for (const [where, whats] of byWhere) {
        lines.push(`  ${where}`);
        for (const what of whats) lines.push(`      - ${what}`);
    }

    console.warn(
        `[Content check] ${findings.length} broken reference(s) across ${byWhere.size} place(s).\n` +
        'These point at content that does not exist. The game will run anyway — the\n' +
        'affected things will simply do nothing, quietly, which is why this is worth reading.\n\n' +
        lines.join('\n')
    );

    return findings;
}

/**
 * The same pass over a loaded SAVE. A save can hold ids of content that was later deleted, and loading it is
 * otherwise silent. (A rename the CMS recorded is followed before this runs,
 * `followRenames.js`, so what is left here was deleted or renamed unrecorded.)
 *
 * It REPORTS only: it never repairs or deletes. Dropping unresolvable entries
 * would delete the player's property on the strength of the registry being
 * complete, and content deleted by mistake comes back with its id.
 * Nothing in this section writes to the save.
 *
 * Reporting goes through `warnMissingContent`, so each name is said once per
 * page life, not once per slot loaded.
 */

/**
 * Every place in a save that names a piece of content, and how a person would
 * describe that place to themselves. The wording finishes the sentence
 * "your saved game still holds it …".
 */
function collectSaveRefs(state, note) {
    noteBoard(state?.board, note, 'the playmat');

    // The Region the guild is in keeps no board of its own (its board is the live one above).
    for (const region of Object.values(state?.atlas?.regions || {})) {
        if (!region?.board) continue;
        noteBoard(region.board, note, `the mat of ${region.flavourName || region.practicalName || region.id || 'a Region'}`);
    }

    noteWorld(state, note);

    for (const itemId of Object.keys(state?.inventory?.items || {})) {
        note('item', itemId, 'in the Bank');
    }
    // `true` (starters given before the list) names no item.
    const given = state?.progress?.starterTools;
    for (const itemId of Array.isArray(given) ? given : []) {
        note('item', itemId, 'in the list of starter tools already given');
    }
    for (const hero of state?.heroes || []) {
        for (const itemId of hero?.equipment || []) {
            note('item', itemId, `equipped by ${hero?.name || 'a hero'}`);
        }
        if (hero?.summon) note('Token', hero.summon.typeId, `as the kind of the Summoned worker ${hero?.name || ''}`.trim());
    }

    noteCollection(state?.collection, note);
}

/**
 * The collection's maps, keyed by content id, and the place each is said as. Every Encyclopedia
 * record is one place, so an id kept in several of them is still one place in one line. Enemies
 * are said as Tokens (an enemy is one), so a deleted enemy standing on a mat is one line too.
 */
const COLLECTION_RECORDS = [
    ['discoveredItems', 'item'], ['itemLifetimeCounts', 'item'],
    ['discoveredEnemies', 'Token'], ['enemyKillCounts', 'Token'], ['tokensHad', 'Token'], ['tokensBuilt', 'Token'],
    ['cyclesByTokenType', 'Token', 'in the count of cycles each kind of Token has worked'],
    ['recipesMade', 'recipe']
];

/** What the guild has found, made and beaten: history, kept for content that comes back with its id. */
function noteCollection(collection, note) {
    if (!collection || typeof collection !== 'object') return;
    for (const [key, kind, place = 'in the Encyclopedia\'s records'] of COLLECTION_RECORDS) {
        const record = collection[key];
        if (!record || typeof record !== 'object' || Array.isArray(record)) continue;
        for (const id of Object.keys(record)) note(kind, id, place);
    }
}

/** A mat's Tokens, the loot lying on it and its fishing spot kinds' arrival clocks. */
function noteBoard(board, note, mat) {
    for (const token of Object.values(board?.tokens || {})) {
        note('Token', token?.typeId, `on ${mat}`);
        if (token?.builtOn) note('Token', token.builtOn, `as the Foundation a Token stands on, on ${mat}`);
        if (token?.growing?.recipeId) note('recipe', token.growing.recipeId, `growing in Farmland on ${mat}`);
    }
    for (const sprite of Array.isArray(board?.sprites) ? board.sprites : []) {
        if (sprite?.kind === 'item') note('item', sprite.refId, `lying on ${mat}`);
    }
    // Kept like a Token of a deleted type: content that comes back with its id finds its clock.
    const clocks = board?.spotClocks;
    if (clocks && typeof clocks === 'object' && !Array.isArray(clocks)) {
        for (const typeId of Object.keys(clocks)) note('Token', typeId, `as a fishing spot's arrival clock on ${mat}`);
    }
}

/**
 * The world map's places not yet settled: what each would bring and what it asks for. A settled
 * place's lists are history (its Tokens stand on a Region's mat now), and so are the Hall's.
 */
function noteWorld(state, note) {
    const cells = state?.world?.cells;
    if (!cells) return;
    const settled = new Set(Object.values(state?.atlas?.regions || {}).map(r => r?.cellId).filter(Boolean));
    for (const cell of Array.isArray(cells) ? cells : Object.values(cells)) {
        if (!cell || cell.ring === 0 || settled.has(cell.id)) continue;
        const waiting = 'waiting at a place on the world map';
        for (const origin of cell.origins || []) note('Token', origin?.id, waiting);
        for (const camp of cell.camps || []) note('Token', typeof camp === 'string' ? camp : camp?.id, waiting);
        if (cell.extreme?.kind === 'composition') note('Token', cell.extreme.focus, waiting);
        for (const row of cell.requires?.items || []) note('item', row?.itemId, 'asked as the price of a place on the world map');
    }
}

/**
 * Walk a loaded save and return every content id in it that resolves to
 * nothing, one entry per id with all the places it was found.
 *
 * Exported separately from the reporting so a test can assert on the list.
 *
 * @param {object} state  A rehydrated game state (`GameState.state`).
 * @returns {Array<{kind: string, id: string, places: string[]}>}
 */
export function auditSaveContent(state) {
    /** @type {Map<string, {kind: string, id: string, places: Set<string>}>} */
    const ghosts = new Map();

    const note = (kind, id, place) => {
        if (id === null || id === undefined || id === '') return;
        const resolve = RESOLVERS[kind];
        if (!resolve) return;
        let ok;
        try {
            ok = resolve(id);
        } catch {
            ok = false;
        }
        if (ok) return;

        const key = `${kind}|${id}`;
        if (!ghosts.has(key)) ghosts.set(key, { kind, id, places: new Set() });
        ghosts.get(key).places.add(place);
    };

    collectSaveRefs(state, note);

    return [...ghosts.values()].map(g => ({ kind: g.kind, id: g.id, places: [...g.places] }));
}

/**
 * Run the save pass and say what it found. Called once per load, from the
 * `game_loaded` subscription in `EngineBootstrap`.
 *
 * A save with nothing wrong says nothing at all — the boot audit's "everything
 * resolves" line is worth printing once per session, but once per slot change
 * would be noise.
 *
 * @returns {Array} The ghosts found, for a caller that wants them.
 */
export function reportSaveContent(state) {
    let ghosts;
    try {
        ghosts = auditSaveContent(state);
    } catch (error) {
        // This must never be the reason a load fails.
        console.warn('[Saved game check] Could not run:', error);
        return [];
    }

    for (const ghost of ghosts) {
        warnMissingContent('Saved game', ghost.kind, ghost.id,
            `your saved game still holds it ${joinWords(ghost.places)}, and it can no longer be used`,
            'Nothing has been removed from your saved game. Renames made in the CMS are ' +
            'followed when a save loads, so this one was deleted, or renamed before the CMS ' +
            'kept a record of renames. It works again if content with this exact id comes back.');
    }

    return ghosts;
}
