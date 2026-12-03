import { KEYWORD, WHEN, getKeyword, statementsOf, effectEntryOf, firingChanceOf } from './statements.js';
import { statusBlockOf, statusHasStrength } from './effectLibrary.js';
import { MODIFIER_SHAPES } from '../../config/registries/modifierPalette.js';
import { getTriggerEvent, isFightMoment, isCarriedMoment, everyOf, healthBelowOf, momentWords } from '../../config/registries/triggerRegistry.js';
import { getRestrictionKind, limitOf } from '../../config/registries/restrictionPalette.js';
import { getSkill, isGatheringSkill, COMBAT_SKILL_IDS } from '../../config/registries/skillRegistry.js';
import { REACH, reachOf } from '../../config/registries/reachRegistry.js';
import { getRole } from '../../config/registries/roleRegistry.js';
import { filtersPhrase } from '../../config/registries/filterRegistry.js';
import { magnitudeParts, MAGNITUDE_KIND } from '../../config/registries/magnitudeRegistry.js';
import { getPlacement, placementOf } from '../../config/registries/placementRegistry.js';
import { EFFECT_TYPES, FIGHT_SIDE } from './constants.js';
import { CONSUME_THRESHOLD } from '../../config/loopConstants.js';
import { damageTypeLabel } from '../../config/registries/damageTypes.js';
import { articleOf } from './toolNames.js';
import { stationKindLabel } from '../../config/registries/tokenConstants.js';
import { getCategoryInfo } from '../../config/registries/equipmentCategories.js';
import { getCarriedKind, getDoseKind, doseKindsPhrase } from '../../config/registries/carriedKinds.js';
import { chanceText, chanceFigure, timesText, lengthText } from '../../utils/Formatters.js';
import { effectAmount, effectName } from '../../config/registries/effectWords.js';

/**
 * The rules text: generated, read-only, and the only text a Token has. The sentence IS the
 * rule, rendered: one function used by the CMS editor, the CMS rules panel and the in-game
 * tooltip, so a wrong statement reads wrong (a flipped sign says "work 5% slower", an
 * unfinished one says "…").
 *
 * The renderer builds a list of segments, not a string. A segment is part of the sentence
 * itself, or IS a decision and names the editor slot it lives in (`slotsOf`). The string
 * everyone else reads is those segments joined, so the editor can never show a sentence the
 * game would not print.
 *
 * ⚠️ A word is tagged with a slot only if that statement's editor HAS that slot (a `Converts`
 * rule says "nearby" but has no reach to change, so there it is plain text).
 * `RenderSegments.test.js` holds every tag to that.
 *
 * ⚠️ The text is pinned byte for byte by `RenderGolden.test.js`. Change a word on purpose and
 * that golden must be regenerated and its diff read.
 */

/**
 * Names, supplied by whoever is rendering — the registries, or the CMS store.
 *
 * `carried: true` says who carries the rules: a hero (an item's or a perk's rules), not a Token. A
 * carried rule reaches its hero, and the work or fight the hero is doing, never the Tokens around
 * it (`TileModifiers.heroContributions`, `LoadoutMoments`), so its line names no place ("A 5% chance a
 * Mining cycle gives all its loot twice."). An effect is a library entry shared by Tokens and
 * items alike, so the bearer is the caller's to say.
 */
const DEFAULT_NAMES = {
    carried: false,
    token: id => id || 'a Token',
    item: id => id || 'an item',
    // A library effect's own title. Resolved by the caller for the same reason
    // Token and item names are: this module never reaches into a registry.
    effect: id => id || 'an effect'
};

/**
 * A run of text: a decision when `slot` is given, part of the sentence when it
 * is not. A falsy slot is deliberate and common — it is how a word stays plain
 * text on a keyword whose editor has no slot for it.
 */
const d = (text, slot) => (slot ? { text, slot } : { text });

/** A run that names an effect (`effect`), so a screen can hang the effect's explanation on it. */
const fx = (seg, effect) => ({ ...seg, effect });

/**
 * Flatten parts into segments. A part may be a string (sentence text), a
 * segment, a nested array of parts, or nothing at all.
 */
function segs(...parts) {
    const out = [];
    const walk = (part) => {
        if (part == null || part === false || part === '') return;
        if (Array.isArray(part)) { part.forEach(walk); return; }
        if (typeof part === 'string') { out.push({ text: part }); return; }
        if (part.text) out.push(part);
    };
    parts.forEach(walk);
    return out;
}

/**
 * Make a segment list clean enough to click, without changing a character.
 *
 * * Whitespace at either end of a decision moves out into the sentence, so what
 *   an author clicks is the word and only the word.
 * * Nearby runs of the same kind merge — two literals, or two pieces of one
 *   decision — so one run of text is one click target, never several.
 */
function tidy(list) {
    const split = [];
    for (const seg of list) {
        if (!seg.text) continue;
        const effect = seg.effect ? { effect: seg.effect } : null;
        if (!seg.slot) { split.push({ text: seg.text, ...effect }); continue; }
        const lead = seg.text.match(/^\s*/)[0];
        const rest = seg.text.slice(lead.length);
        const trail = rest.match(/\s*$/)[0];
        const core = rest.slice(0, rest.length - trail.length);
        if (lead) split.push({ text: lead });
        if (core) split.push({ text: core, slot: seg.slot, ...effect });
        if (trail) split.push({ text: trail });
    }
    const merged = [];
    for (const seg of split) {
        const prev = merged[merged.length - 1];
        if (prev && (prev.slot || null) === (seg.slot || null) && (prev.effect || null) === (seg.effect || null)) prev.text += seg.text;
        else merged.push({ ...seg });
    }
    return merged;
}

const textOf = (list) => list.map(s => s.text).join('');

/**
 * Split a phrase built by someone else around the value WE handed it.
 *
 * `reads.up(n)` and `restriction.sentence(payload, subject)` are templates owned
 * by their registries. Calling them with a marker instead of the real value
 * shows exactly where that value lands, so the words either side can be tagged
 * with no second copy of the template living here.
 *
 * ⚠️ If a template ever transforms its argument rather than placing it, the
 * marker will not appear and this returns null — the caller then keeps the
 * whole phrase as one decision, and the golden test catches any text change.
 */
const MARK = '\u0000';
function around(phrase) {
    const at = phrase.indexOf(MARK);
    if (at < 0 || phrase.indexOf(MARK, at + 1) >= 0) return null;
    return [phrase.slice(0, at), phrase.slice(at + 1)];
}

/**
 * Which target slots this statement's editor actually has.
 *
 * Read from `KEYWORDS` — the same declarations `slotsOf` reads — so a keyword
 * gains or loses clickable target words by changing its declaration, never by
 * editing this file.
 */
function targetSlots(statement) {
    const keyword = getKeyword(statement?.keyword);
    const mode = statement?.to?.mode;
    return {
        R: keyword?.reach ? 'reach' : null,
        M: keyword?.filter ? 'filterMode' : null,
        V: keyword?.filter && (mode === 'tag' || mode === 'id') ? 'filterValue' : null,
        F: keyword?.filter ? 'filters' : null
    };
}

/** The keyword's own slot — the verb — if the keyword is one the editor knows. */
const verbSlot = (statement) => (getKeyword(statement?.keyword) ? 'keyword' : null);

/** `0.05` → `5%`, `-0.05` → `5%` (the direction word carries the sign). */
function asPercent(value) {
    return chanceText(Math.abs(Number(value) * 100));
}

/** A number effect's magnitude, in the words of the bucket it pushes into. */
function magnitude(entry, payload) {
    const value = Number(payload?.value) || 0;
    if (entry?.shape === MODIFIER_SHAPES.PROC) return chanceText(Math.abs(value));
    // Lucky's percentage is a share of the rare table's chance: as `+20%` it would read as points.
    if (entry?.type === EFFECT_TYPES.LUCKY && payload?.bucket !== 'flat') {
        return timesText(payload?.bucket === 'multiplier' ? Math.abs(value) : Math.max(0, 1 + value));
    }
    switch (payload?.bucket) {
        case 'flat': return `${Math.abs(value)}`;
        case 'multiplier': return `×${Math.abs(value)}`;
        default: return asPercent(value);
    }
}

/**
 * An effect's action phrase: "work 5% faster", "3 more armor", "a 25% chance of double loot". Rule
 * lines lead with the effect's name instead (`headSegments`); this phrase is kept for what a Hall
 * star does in words with no number (`effectParts`, `hallStarText.starSentence`).
 *
 * ⚠️ An axis owns how it reads, in both directions: it may declare `reads.up` and
 * `reads.down`, as every filter in `filterRegistry` owns its positive and negative wording.
 * Negating mechanically produced "a 10% failure chance" for a rule that removes failure.
 *
 * ⚠️ This keeps the sign on chance-shaped axes: `magnitude()` takes `Math.abs`, so a PROC
 * axis would render -25 and +25 identically. An axis with `reads` picks the wording by sign
 * before the size is absolute-valued.
 */
function actionSegments(statement, names) {
    const entry = effectEntryOf(statement);
    const payload = statement?.payload || {};
    if (!entry) return segs(d('…', 'type'));
    const size = magnitude(entry, payload);

    /**
     * ⚠️ `BONUS_DROP` names its item (read from the payload; `TriggerSystem` honours
     * `modifier.itemId`). Always a percentage, whatever bucket it was authored in: the value
     * IS a chance. The item and quantity have no slot here, so they stay plain text.
     */
    if (payload.type === EFFECT_TYPES.BONUS_DROP) {
        const qty = Math.max(1, Number(payload.quantity) || 1);
        const item = payload.itemId ? names.item(payload.itemId) : '…';
        return segs('a ', d(chanceText(Math.abs(Number(payload.value) || 0)), 'value'), ` chance to drop ${qty} ${item}`);
    }

    // "a 10% chance of double Raw Beef": the item is the narrowing, so it reads inside the phrase.
    if (payload.type === EFFECT_TYPES.DOUBLE_DROP) {
        const item = payload.category ? names.item(payload.category) : 'any item';
        return segs('a ', d(size, 'value'), ' chance of double ', d(item, categorySlot(statement)));
    }

    // "50% more bites of Dolphin": the fish is the narrowing, so it reads inside the phrase.
    if (payload.type === EFFECT_TYPES.CATCH_WEIGHT) {
        const fish = payload.category ? names.item(payload.category) : 'any fish';
        const more = Number(payload.value) < 0 ? 'fewer' : 'more';
        return segs(d(`${size} ${more}`, 'value'), ' ', d(size === '1' ? 'bite' : 'bites', 'type'), ' of ', d(fish, categorySlot(statement)));
    }

    // "250 XP in every skill": whole XP, never below 0, as `hallModifiers.xpForEveryoneOf` gives it.
    if (payload.type === EFFECT_TYPES.XP_FOR_EVERYONE) {
        const xp = Math.max(0, Math.round(Number(payload.value) || 0));
        return segs(d(String(xp), 'value'), ' ', d('XP in every skill', 'type'));
    }

    // "no change to XP": an all-capitals name stays as written.
    const label = entry.label === entry.label.toUpperCase() ? entry.label : entry.label.toLowerCase();
    const value = Number(payload.value);

    if (!value) return segs('no change to ', d(label, 'type'));

    // "last 2 more cycles": a flat Long-lasting Brews adds whole cycles or fights, by the kind it names.
    if (payload.type === EFFECT_TYPES.LONG_LASTING_BREWS && payload.bucket && payload.bucket !== 'percentage') {
        if (payload.bucket === 'multiplier') return segs(d('last ', 'type'), d(`×${Math.abs(value)}`, 'value'), d(' as long', 'type'));
        const n = Math.abs(value);
        const unit = getDoseKind(payload.category)?.unit;
        const units = unit ? `${unit}${n === 1 ? '' : 's'}` : (n === 1 ? 'cycle or fight' : 'cycles or fights');
        return segs(d('last ', 'type'), d(`${n} ${value < 0 ? 'fewer' : 'more'}`, 'value'), d(` ${units}`, 'type'));
    }

    // "a 25% chance a Mining cycle uses none of its materials", "a 25% chance ammo is not used up":
    // Preservation's narrowing changes what it keeps, so the phrase says it. With none it keeps all.
    if (payload.type === EFFECT_TYPES.PRESERVATION && payload.category) {
        const C = categorySlot(statement);
        const lead = value < 0
            ? segs(d('have ', 'type'), d(size, 'value'), d(' less chance ', 'type'))
            : segs(d('have a ', 'type'), d(size, 'value'), d(' chance ', 'type'));
        const skill = getSkill(payload.category);
        if (skill) return segs(lead, d(`${articleOf(skill.name)} `, 'type'), d(skill.name, C), d(' cycle uses none of its materials', 'type'));
        const kind = getCarriedKind(payload.category);
        if (kind) return segs(lead, d(kind.phrase, C), d(' is not used up', 'type'));
        const item = names.item(payload.category);
        return segs(lead, d(`${articleOf(item)} `, 'type'), d(item, C), d(' is not used up', 'type'));
    }

    // "have 1% added to their rare drop table's chance": a flat Lucky adds points to the table's
    // chance, unlike its percentage and multiplier (`reads`), which raise it in proportion.
    if (payload.type === EFFECT_TYPES.LUCKY && payload.bucket === 'flat') {
        const change = value < 0 ? ' taken off ' : ' added to ';
        return segs(d('have ', 'type'), d(chanceText(Math.abs(value)), 'value'), d(`${change}their rare drop table's chance`, 'type'));
    }

    const reads = entry.reads;
    if (reads) {
        const read = value < 0 ? reads.down : reads.up;
        // The real size rides beside the marker, so a template can agree with it ("1 more harvest").
        const parts = around(read(MARK, size));
        return parts
            ? segs(d(parts[0], 'type'), d(size, 'value'), d(parts[1], 'type'))
            : segs(d(read(size, size), 'type'));
    }

    if (entry.shape === MODIFIER_SHAPES.PROC) return segs('a ', d(size, 'value'), ' ', d(label, 'type'));
    // "5 more" is one click: the number and its direction are one decision, the
    // sign of the value.
    return segs(d(`${size} ${value < 0 ? 'less' : 'more'}`, 'value'), ' ', d(label, 'type'));
}

/**
 * An effect's action phrase in three parts, "work", "6%", "faster": the words before its size, the
 * size and the words after, so a reader can say what the effect does without its number. Null for
 * an effect with no size (no change, or an axis worded another way).
 */
export function effectParts(statement, names = {}) {
    const list = tidy(actionSegments(statement, { ...DEFAULT_NAMES, ...names }));
    const at = list.findIndex(s => s.slot === 'value');
    if (at < 0) return null;
    return {
        before: textOf(list.slice(0, at)).trim(),
        size: list[at].text.trim(),
        after: textOf(list.slice(at + 1)).trim()
    };
}

/**
 * A rule line's lead: the effect's name and number as its badge writes them (`effectWords`), then
 * the item an item-narrowed effect names: "Speed +5%", "Lucky ×1.2", "Double Item 10% on Raw Beef",
 * "Preservation 25% on ammo", "Bird Nest 5%".
 */
function headSegments(statement, names) {
    const entry = effectEntryOf(statement);
    const payload = statement?.payload || {};
    if (!entry) return segs(d('…', 'type'));
    const value = Number(payload.value) || 0;

    // A bonus drop is named by its item, its value the chance; the item has no slot here.
    if (payload.type === EFFECT_TYPES.BONUS_DROP) {
        const qty = Math.max(1, Number(payload.quantity) || 1);
        const item = payload.itemId ? names.item(payload.itemId) : '…';
        return segs(`${qty > 1 ? `${qty} ` : ''}${item} `, d(chanceText(Math.abs(value)), 'value'));
    }
    // "250 XP in every skill": a gift, not an effect with a badge.
    if (payload.type === EFFECT_TYPES.XP_FOR_EVERYONE) return actionSegments(statement, names);

    const name = fx(d(effectName(entry, payload.type), 'type'), payload.type);
    // An on-or-off effect (a palette entry marked `flag`) has no number, so no amount to click.
    if (entry.flag) return value > 0 ? segs(name) : segs(name, ' off');
    if (!value) return segs(name, ' ', d('unchanged', 'value'));
    const amount = d(effectAmount(entry, payload).text, 'value');

    // "Long-lasting Brews +2 cycles": a flat one adds whole cycles or fights, by the kind it names.
    if (payload.type === EFFECT_TYPES.LONG_LASTING_BREWS && payload.bucket === 'flat') {
        const n = Math.abs(value);
        const unit = getDoseKind(payload.category)?.unit;
        const units = unit ? `${unit}${n === 1 ? '' : 's'}` : (n === 1 ? 'cycle or fight' : 'cycles or fights');
        return segs(name, ' ', amount, ' ', d(units, 'type'));
    }

    const lead = segs(name, ' ', amount);
    const C = categorySlot(statement);
    if (payload.type === EFFECT_TYPES.DOUBLE_DROP) {
        return segs(lead, ' on ', d(payload.category ? names.item(payload.category) : 'any item', C));
    }
    if (payload.type === EFFECT_TYPES.CATCH_WEIGHT) {
        return segs(lead, ' on ', d(payload.category ? names.item(payload.category) : 'any fish', C));
    }
    // Preservation narrowed to a carried kind or one item keeps only those; a skill narrows as any rule's does.
    if (payload.type === EFFECT_TYPES.PRESERVATION && payload.category && !getSkill(payload.category)) {
        const kind = getCarriedKind(payload.category);
        return segs(lead, ' on ', d(kind ? kind.phrase : names.item(payload.category), C));
    }
    return lead;
}

/** A rule line's lead as text ("Speed +6%"). */
export function effectHead(statement, names = {}) {
    return textOf(tidy(headSegments(statement, { ...DEFAULT_NAMES, ...names })));
}

/**
 * "Coast Tokens" / "Forges" / "Tokens": the filter as a plural noun, with no preposition.
 * `Cannot` and `Applies` need the same set as the object of different prepositions, so the
 * noun is built once rather than by string surgery on another phrase.
 */
function subjectSegments(statement, names) {
    const { M, V } = targetSlots(statement);
    const to = statement?.to;
    if (!to || !to.mode || to.mode === 'all') return segs(d('Tokens', M));
    switch (to.mode) {
        case 'tag':
            return segs(d(to.value || '…', V), ' ', d('Tokens', M));
        case 'id':
            return segs(d(to.value ? names.token(to.value) : '…', V), ' ', d('Tokens', M));
        case 'tokenType':
            // Retired from the editor, so the value has no slot to open.
            return to.value ? segs(`${to.value} `, d('Tokens', M)) : segs(d('Tokens', M));
        default:
            return segs(d('Tokens', M));
    }
}

/**
 * "Coast Token" / "Kiln": the filter as a singular noun. Built separately because `Converts`
 * reaches exactly one destination, and de-pluralising the other would break on an irregular
 * plural.
 */
function singularSegments(statement, names) {
    const { M, V } = targetSlots(statement);
    const to = statement?.to;
    if (!to || !to.mode || to.mode === 'all') return segs(d('Token', M));
    switch (to.mode) {
        case 'tag':
            return segs(d(to.value || '…', V), ' ', d('Token', M));
        case 'id':
            // A Token's own name is already the specific thing — "the nearest
            // nearby Kiln", not "the nearest nearby Kiln Token".
            return segs(d(to.value ? names.token(to.value) : '…', V));
        case 'tokenType':
            return to.value ? segs(`${to.value} `, d('Token', M)) : segs(d('Token', M));
        default:
            return segs(d('Token', M));
    }
}

/** " tagged Wet and not being worked" — the stacked filters, one decision. */
function filterSegments(spec, names, slot) {
    return segs(d(filtersPhrase(spec, names), slot));
}

/**
 * "to nearby Coast Tokens": the reach frame, carrying the filter noun.
 *
 * ⚠️ Reach and filter are one phrase in words and two fields in data: rendering them
 * separately would give "to nearby Coast Tokens, on the board", which reads as two different
 * sets. In segments they stay distinguishable ("nearby" opens the reach, "Coast" the tag).
 *
 * ⚠️ The preposition is a parameter so the same frame can be a target or a SUBJECT; deriving
 * the subject by trimming "to " off the target would be string surgery on a sentence.
 */
function reachFrameSegments(statement, names, prep = 'to', skill = []) {
    const { R, M, V } = targetSlots(statement);
    const P = prep ? `${prep} ` : '';
    const reach = reachOf(statement);
    const to = statement?.to;
    const untargeted = !to || !to.mode || to.mode === 'all';

    if (reach === REACH.SELF) {
        // A filter is meaningless here — there is one Token and the rule is on
        // it — so the words say the thing that is true and nothing more.
        return segs(P, d('this Token', R));
    }

    // ⚠️ "every" takes the SINGULAR — "every Coast Token", never "every Coast
    // Tokens" — so the board frame reaches for the singular noun even though
    // the set it names is a plural one.
    if (reach === REACH.BOARD) {
        return segs(P, d('every', R), ' ',
            untargeted ? segs(skill, d('Token', M)) : singularSegments(statement, names), ' ', d('on the board', R));
    }

    if (reach === REACH.SELF_AND_NEARBY) {
        return untargeted
            ? segs(P, d('this Token and every nearby', R), ' ', d('Token', M))
            : segs(P, d('this Token and nearby', R), ' ', subjectSegments(statement, names));
    }

    // `nearby`: the default wording, left byte-for-byte identical on purpose.
    const everyNearby = segs(P, d('every', M), ' ', d('nearby', R), ' ', skill, d('Token', M));
    if (untargeted) return everyNearby;
    switch (to.mode) {
        case 'tag':
            return to.value
                ? segs(P, d('nearby', R), ' ', d(to.value, V), ' ', d('Tokens', M))
                : segs(P, d('nearby', R), ' ', d('Tokens tagged', M), ' ', d('…', V));
        case 'id':
            return segs(P, d('any', M), ' ', d('nearby', R), ' ', d(to.value ? names.token(to.value) : '…', V));
        // Retired from the editor but still renderable, so old content reads as what it does.
        case 'tokenType':
            return to.value ? segs(P, d('nearby', R), ` ${to.value} `, d('Tokens', M)) : everyNearby;
        default:
            return everyNearby;
    }
}

/** "to every nearby Token being worked" — the frame plus its stacked filters. */
function targetSegments(statement, names, prep = 'to', skill = []) {
    const { F } = targetSlots(statement);
    // ⚠️ Appended to whatever frame the reach chose, so "to every Coast Token on
    // the board" becomes "… on the board being worked" — one clause, not two
    // sentences stitched together.
    return segs(reachFrameSegments(statement, names, prep, skill), filterSegments(statement?.to, names, F));
}

/**
 * "heroes on nearby Coast Tokens" — who a status lands on, carrying the reach.
 *
 * The `Applies` counterpart to the reach frame. It needs its own because the
 * preposition differs — a status lands *on people*, not *to Tokens* — and
 * because `self` collapses to a single person: the one working this very Token.
 */
function occupantSegments(statement, names) {
    const { R, M, F } = targetSlots(statement);
    const reach = reachOf(statement);
    const to = statement?.to;
    const untargeted = !to || !to.mode || to.mode === 'all';

    let frame;
    switch (reach) {
        case REACH.SELF:
            // Singular and specific: one Token holds at most one hero.
            frame = segs(d('the hero working this Token', R));
            break;
        case REACH.BOARD:
            // Singular after "every", same as the reach frame.
            frame = segs('heroes on ', d('every', R), ' ',
                untargeted ? d('Token', M) : singularSegments(statement, names), ' ', d('on the board', R));
            break;
        case REACH.SELF_AND_NEARBY:
            frame = untargeted
                ? segs(d('the hero working this Token and', R), ' heroes on ', d('every', M), ' ', d('nearby', R), ' ', d('Token', M))
                : segs(d('the hero working this Token and', R), ' heroes on ', d('nearby', R), ' ', subjectSegments(statement, names));
            break;
        default:
            frame = segs('heroes on ', d('nearby', R), ' ', subjectSegments(statement, names));
    }
    return segs(frame, filterSegments(statement?.to, names, F));
}

/**
 * " for Melee fighters" — a combat style narrowing (`categories: 'combatStyle'`), or
 * nothing. Any other category there matches no fighter and is not said (the audit names it).
 */
function styleScopeSegments(statement, carried) {
    const category = statement?.payload?.category;
    if (effectEntryOf(statement)?.categories !== 'combatStyle' || !category) return [];
    const id = String(category).toLowerCase();
    if (!COMBAT_SKILL_IDS.includes(id)) return [];
    const style = d(getSkill(id)?.name || category, categorySlot(statement));
    return carried ? segs(' as a ', style, ' fighter') : segs(' for ', style, ' fighters');
}

/**
 * The `category` slot — but only on an axis whose editor offers one.
 *
 * ⚠️ `slotsOf` gives a `Provides` rule a category picker only when its palette
 * entry declares `categories`. `BONUS_DROP` and `CONVERT` declare none, so a
 * category authored on them still renders ("but only for Mining work") and is
 * still a word — just not one that can be clicked, because there is nothing for
 * it to open.
 */
const categorySlot = (statement) => (effectEntryOf(statement)?.categories ? 'category' : null);

/**
 * "the hero" — who a role-targeting statement acts on, in words.
 *
 * ⚠️ Deliberately the role's own label rather than a paraphrase. It is the same
 * phrase the editor offers and the same one `roleRegistry` defines, so the
 * sentence, the picker and the vocabulary all say one thing. A prettier synonym
 * here would read better in one sentence and be wrong in the next, because the
 * same role covers a hero harvesting a bush and a hero killing a monster.
 */
function roleSegments(statement) {
    const role = getRole(statement?.target?.role);
    const kw = getKeyword(statement?.keyword);
    const slot = kw?.targetsRole || kw?.optionalRole ? 'role' : null;
    return segs(d(role ? role.label : '…', slot));
}

/**
 * "nearby Coast Token" — the second, counted selector as a noun.
 *
 * ⚠️ Singular, because it follows "per": *"1 damage per nearby Coast Token"*.
 * The set it counts is plural; the thing each unit of damage is *per* is one of
 * them.
 */
function countedNounPhrase(statement, names) {
    const counted = statement?.counted;
    if (!counted) return '';
    const reach = counted.reach === REACH.BOARD ? 'Token on the board'
        : counted.reach === REACH.SELF ? 'this Token'
            : 'nearby Token';
    // ⚠️ The counted selector's FILTERS are honoured when the game counts matches, so the
    // sentence has to say them too, or the card over-promises.
    const filters = filtersPhrase(counted, names);
    if (!counted.mode || counted.mode === 'all') return `${reach}${filters}`;
    if (counted.mode === 'tag') {
        const noun = counted.value ? `nearby ${counted.value} Token` : 'nearby … Token';
        return `${noun}${filters}`;
    }
    const noun = counted.value ? `nearby ${names.token(counted.value)}` : 'nearby …';
    return `${noun}${filters}`;
}

/** "1 Coal and 2 Tin" — an item list with quantities. */
function itemList(entries, names) {
    if (!entries?.length) return '…';
    return entries
        .map(e => `${Math.max(1, e?.quantity || 1)} ${names.item(e?.itemId)}`)
        .join(' and ');
}

/**
 * "On Cycle" — the moment tag, with its parameter when it has one.
 *
 * ⚠️ The tag is printed as authored: no "When", no lowercasing. A tag is a label, not a
 * clause, so it keeps its capital and the sentence joins with a colon.
 */
function whenSegments(statement, names) {
    const when = statement?.when;
    if (!when?.event) return [];

    const keyword = getKeyword(statement?.keyword);
    const definition = getTriggerEvent(when.event);
    const label = momentWords(definition, !!names.carried).label || when.event;

    // The moment is a slot only on keywords that take one; its detail (the item
    // watched, the threshold) is a slot whenever the moment itself is known.
    const momentSlot = keyword && keyword.when !== WHEN.NEVER ? 'moment' : null;
    const detail = keyword && definition;

    /**
     * ⚠️ Two moments carry a **parameter**, and the tag has to keep it. "On Bank
     * Holds" on its own names the picker rather than the rule — the whole point
     * of a threshold is the number and the item.
     */
    if (when.event === 'ITEM_THRESHOLD') {
        const item = when.watchItemId ? names.item(when.watchItemId) : '…';
        return segs(d(label, momentSlot), ' ',
            d(String(when.threshold || 1), detail && 'threshold'), ' ', d(item, detail && 'watchItem'));
    }
    if (definition?.needsItem) {
        return segs(d(label, momentSlot), ' ',
            d(when.watchItemId ? names.item(when.watchItemId) : '…', detail && 'watchItem'));
    }
    // "On Every 4th Swing": a counted fight moment says its count; every one is the plain tag.
    if (definition?.countNoun) {
        const every = everyOf(when);
        if (every <= 1) return segs(d(label, momentSlot));
        return segs(d('On Every', momentSlot), ' ', d(ordinal(every), detail && 'every'), ' ',
            d(definition.countNoun, momentSlot));
    }
    // "On Health Below 50%".
    if (definition?.needsPercent) {
        return segs(d(label, momentSlot), ' ', d(`${healthBelowOf(when)}%`, detail && 'belowPct'));
    }
    // "On Forestry Work Start": a carried work moment says its skill inside the tag; none is any.
    if (definition?.skillParam && when.skill) {
        const [first, ...rest] = label.split(' ');
        return segs(d(first, momentSlot), ' ', d(getSkill(when.skill)?.name || when.skill, detail && 'skill'), ' ',
            d(rest.join(' '), momentSlot));
    }
    return segs(d(label, momentSlot));
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th … 21st. */
function ordinal(n) {
    const teen = n % 100 >= 11 && n % 100 <= 13;
    const suffix = teen ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' }[n % 10] || 'th');
    return `${n}${suffix}`;
}

/**
 * A length as the time writer spells it (`lengthText`: "5s", "2.5s", "1m 30s"), its slot word the
 * seconds under a minute, so the word an author clicks is the number the editor retypes.
 */
function lengthSegments(ms, slot) {
    const seconds = Math.round(ms / 100) / 10;
    return seconds < 60 ? segs(d(String(seconds), slot), 's') : segs(d(lengthText(ms), slot));
}

/** ", at most once every 5s" — the cooldown, when there is one. */
function cooldownSegments(statement) {
    const ms = statement?.when?.cooldownMs;
    if (!ms) return [];
    // A fight moment has no cooldown (its own count is its rhythm), nor a carried moment (a hero's
    // items have none), so a stray one is not said.
    if (isFightMoment(statement?.when?.event) || isCarriedMoment(statement?.when?.event)) return [];
    const known = getKeyword(statement?.keyword) && getTriggerEvent(statement?.when?.event);
    return segs(', at most once every ', lengthSegments(ms, known && 'cooldown'));
}

/**
 * "Consumes 1 Coal every 30s." — upkeep, as its own sentence, so an ongoing drain on the
 * Bank is not buried at the tail of a rule about something else.
 *
 * Returns an empty string when there is no upkeep, so callers concatenate without checking.
 */
export function upkeepLine(statement, names = {}) {
    const resolve = { ...DEFAULT_NAMES, ...names };
    const upkeep = statement?.upkeep;
    if (!upkeep?.items?.length) return '';
    return `Consumes ${itemList(upkeep.items, resolve)} every ${lengthText(upkeep.cadenceMs || 0)}.`;
}

/** A status a rule names by its effect id, in the author's words: its effect's name. */
const statusName = (effectId, names) => (effectId ? names.effect(effectId) : '…');

/** A combat rule not carried reaches a hero: an item's its holder, an enemy's the hero fighting it. */
const COMBAT_REACH = ' (on an item, for the hero who has it; on an enemy, for the hero fighting it)';

/**
 * "Copper Ore Vein" / "Ore node": one place a rule's filter names, in the player's words (TERMS.md:
 * a tag groups nodes, never "Token").
 */
function placeNounSegments(statement, names) {
    const { M, V } = targetSlots(statement);
    const to = statement?.to;
    switch (to?.mode) {
        case 'tag': return segs(d(to.value || '…', V), ' ', d('node', M));
        case 'id': return segs(d(to.value ? names.token(to.value) : '…', V));
        case 'tokenType': return to.value ? segs(`${to.value} `, d('node', M)) : segs(d('node', M));
        default: return segs(d('node', M));
    }
}

/**
 * The parts of where a building's rule reaches: the named kind ("Ore nodes", "any Copper Ore Vein"),
 * its filters and the reach words. Reach and filter are one phrase in words and two fields in data,
 * so "in reach" opens the reach and "Ore" the tag.
 */
function placeOf(statement, names) {
    const { R, M, V, F } = targetSlots(statement);
    const reach = reachOf(statement);
    const to = statement?.to;
    const filters = filterSegments(to, names, F);
    let noun;
    let singular = false;
    switch (to?.mode) {
        case 'tag': noun = segs(d(to.value || '…', V), ' ', d('nodes', M)); break;
        case 'id': noun = segs(d(reach === REACH.BOARD ? 'every' : 'any', M), ' ', d(to.value ? names.token(to.value) : '…', V)); singular = true; break;
        case 'tokenType': noun = to.value ? segs(`${to.value} `, d('nodes', M)) : null; break;
        default: noun = null;
    }
    // A filter needs a noun to hang on even when no kind is named.
    if (!noun && filters.length) noun = segs(d('anything', M));
    const reachWords = segs(' ', d(reach === REACH.BOARD ? 'anywhere on the mat' : 'in reach', R));
    return { self: reach === REACH.SELF, R, noun, singular, filters, reachWords, bothHere: reach === REACH.SELF_AND_NEARBY };
}

/** Where a building's rule reaches, ending its line: " in reach", " here", " at Ore nodes in reach", " anywhere on the mat". */
function whereSegments(statement, names) {
    const p = placeOf(statement, names);
    if (p.self) return segs(' ', d('here', p.R));
    const at = p.noun ? segs(' at ', p.noun, p.filters) : [];
    if (p.bothHere) return p.noun ? segs(' ', d('here and', p.R), at, ' ', d('in reach', p.R)) : segs(' ', d('here and in reach', p.R));
    return segs(at, p.reachWords);
}

/**
 * The place a building's rule reaches as the subject of its line: "Fields in reach", "Field nodes in
 * reach", "Any Beehive in reach", "This node"; with `singular` for the verb. A placeless rule (a
 * hero's) keeps the row's own plural.
 */
function subjectPlace(c, plural, selfNoun) {
    if (c.placeless) return { words: plural, singular: false };
    const p = placeOf(c.statement, c.names);
    if (p.self) return { words: c.T(selfNoun), singular: true };
    const cap = (list) => (list.length ? [{ ...list[0], text: list[0].text.charAt(0).toUpperCase() + list[0].text.slice(1) }, ...list.slice(1)] : list);
    const noun = p.noun ? cap(segs(p.noun, p.filters)) : plural;
    const reach = p.bothHere ? segs(' ', d('here and in reach', p.R)) : p.reachWords;
    return { words: segs(noun, reach), singular: p.singular };
}

/** The side of a fight a rule names (`'hero'` or `'enemy'`), or null for any other word or none. */
const fightSideOf = (payload) => (payload?.side === FIGHT_SIDE.HERO || payload?.side === FIGHT_SIDE.ENEMY ? payload.side : null);

/**
 * Who a building's fight rule, Regen or eat point changes, in words: "heroes fighting in reach",
 * "enemies in reach", "heroes in reach" ("here", "anywhere on the mat" by its reach). The people,
 * never the Tokens its filter names: a fight rule reaches the fights at enemies, a hero's rule the
 * heroes at a place. `one`: "a hero fighting in reach"; `capital` opens a line.
 */
function whoSegments(c, { one = false, capital = false } = {}) {
    const p = placeOf(c.statement, c.names);
    const reach = p.self ? segs(' ', d('here', p.R)) : p.bothHere ? segs(' ', d('here and in reach', p.R)) : p.reachWords;
    const noun = c.side === FIGHT_SIDE.ENEMY ? (one ? 'an enemy' : 'enemies')
        : c.side === FIGHT_SIDE.HERO ? (one ? 'a hero fighting' : 'heroes fighting')
            : (one ? 'a hero' : 'heroes');
    const word = capital ? noun.charAt(0).toUpperCase() + noun.slice(1) : noun;
    return segs(d(word, c.side ? 'side' : null), reach);
}

/** "a 5% chance", "an 8% chance", "an 11% chance": the article as the number is said aloud. */
function chanceArticle(size, capital = true) {
    const an = /^8/.test(size) || /^1[18](\D|$)/.test(size);
    return capital ? (an ? 'An' : 'A') : (an ? 'an' : 'a');
}

/** Time axes: a flat amount is milliseconds. */
const LINE_TIME_AXES = new Set([
    EFFECT_TYPES.WORK_TIME, EFFECT_TYPES.GROW_TIME, EFFECT_TYPES.WOUND_TIME, EFFECT_TYPES.PASSIVE_LAP, EFFECT_TYPES.SWING_TIME
]);

/** "20%", "5 points", "2", "1.5s": a size without its sign; the verb says which way. */
function lineSize(entry, payload, unit) {
    const v = Math.abs(Number(payload?.value) || 0);
    if (unit === 'points') {
        const f = chanceFigure(v);
        return `${f} ${f === 1 ? 'point' : 'points'}`;
    }
    // A proc's value is a chance in percent, whatever its bucket.
    if (unit === 'percent' || entry?.shape === MODIFIER_SHAPES.PROC) return chanceText(v);
    if (payload?.bucket === 'flat') return LINE_TIME_AXES.has(payload.type) ? lengthText(v) : String(chanceFigure(v));
    if (payload?.bucket === 'multiplier') return String(chanceFigure(v));
    return chanceText(v * 100);
}

/**
 * A clipped chance line (TERMS.md, no article): "10% chance a Mining cycle's loot comes one step up";
 * below nothing "Decreases chance … by 5 points".
 */
function clippedChance(c, what) {
    return c.up
        ? segs(c.n, ' ', c.T('chance'), ' ', what)
        : segs(c.T('Decreases chance'), ' ', what, ' by ', d(lineSize(null, c.payload, 'points'), 'value'));
}

const TIMES_WORDS = ['', 'once', 'twice', 'three times', 'four times', 'five times', 'six times', 'seven times', 'eight times', 'nine times', 'ten times'];

/** "twice", "three times", "ten times", "12 times": a whole factor in words (TERMS.md, Numbers). */
function timesWord(n) {
    return TIMES_WORDS[n] || `${n} times`;
}

/** A making skill's task, by building kind (TERMS.md): "a Cooking recipe", "a Faith prayer". */
const TASK_NOUNS = {
    faith: 'prayer', farming: 'crop', construction: 'building', science: 'research', crime: 'heist',
    summoning: 'summon', fishing: 'catch', mining: 'cycle', forestry: 'cycle'
};

/**
 * Each effect's one line, generated from its target and number in the words of TERMS.md and the
 * owner's approved list (`docs/active/effect_explanations.md`). A row is either:
 *
 * * a number line, `{ verbs: [up, down], thing, tail?, unit? }`: "Increases Forestry node loot by 20%
 *   per cycle." `verbs[0]` reads a positive stored value, so an axis that stores a time or a cost
 *   (Speed) says "Increases" for a slower one;
 * * a chance line, `{ chance, after?, prefix? }`: "A 10% chance a Mining cycle gives nothing", and
 *   below nothing "Decreases the chance … by 5 points";
 * * a whole line, `{ line }`, for one whose words are its own.
 *
 * `placed` says the row puts the rule's place (`c.where`) inside its words; otherwise it ends the line.
 * `saysZero` says the row words a zero itself; any other reads "No change to Speed" at zero.
 */
const EFFECT_LINES = {
    [EFFECT_TYPES.YIELD]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.making
            ? segs(c.T('items made by'), ' ', c.S(), ' ', c.T('recipes'))
            : segs(c.S(' '), c.T(c.skill ? 'node loot' : 'loot'))),
        tail: (c) => (c.making ? '' : ' per cycle')
    },
    [EFFECT_TYPES.WORK_TIME]: { verbs: ['Increases', 'Reduces'], thing: (c) => segs(c.S(' '), c.T('cycle time')) },
    [EFFECT_TYPES.INPUT_COST]: {
        line: (c) => segs(c.skill ? segs(c.S(), ' ', c.T('recipes')) : c.T('Recipes'), ' ', c.T('consume'), ' ', c.n, ' ',
            c.T(c.up ? 'more' : 'fewer'), ' ', c.T('input items'))
    },
    [EFFECT_TYPES.GROW_TIME]: {
        placed: true,
        line: (c) => {
            const who = subjectPlace(c, c.skill ? segs(c.S(), ' ', c.T('nodes')) : c.T('Nodes'), 'This node');
            return segs(who.words, ' ', c.T(who.singular ? 'recharges' : 'recharge'), ' ', c.n, ' ',
                c.T(c.up ? 'later' : 'sooner'), ' ', c.T('after depleting'));
        }
    },
    [EFFECT_TYPES.CROP_LOAD]: {
        placed: true,
        line: (c) => {
            const one = c.payload.bucket === 'flat' && Math.abs(Number(c.payload.value)) === 1;
            const who = subjectPlace(c, c.skill ? segs(c.S(), ' ', c.T('nodes')) : c.T('Nodes'), 'This node');
            return segs(who.words, ' ', c.T(who.singular ? 'recharges with' : 'recharge with'), ' ', c.n, ' ',
                c.T(`${c.up ? 'more' : 'fewer'} ${one ? 'charge' : 'charges'}`));
        }
    },
    [EFFECT_TYPES.CAMP_REACH]: { saysZero: true, line: (c) => segs(c.T('Camp Reach'), ' does nothing') },
    [EFFECT_TYPES.WOUND_TIME]: {
        line: (c) => segs(c.T('Defeated heroes recover'), ' ', c.n, ' ', c.T(c.up ? 'later' : 'sooner'))
    },
    [EFFECT_TYPES.LOADOUT_SLOTS]: {
        line: (c) => {
            const n = Number(c.payload.value) || 0;
            const kind = d(c.payload.category ? getCategoryInfo(c.payload.category).label : '…', c.C);
            if (n === 1) return segs(c.T('Each hero can carry a'), ' ', d('second', 'value'), ' ', kind);
            return segs(c.T('Each hero can carry'), ' ', d(`${Math.abs(n)} ${n < 0 ? 'fewer' : 'more'}`, 'value'), ' ', kind);
        }
    },
    [EFFECT_TYPES.PASSIVE_LAP]: { verbs: ['Increases', 'Reduces'], thing: (c) => c.T('Guild Hall cycle time') },
    [EFFECT_TYPES.XP_FOR_EVERYONE]: {
        saysZero: true,
        // A rank lists the star's whole gift so far, so the line says the whole.
        line: (c) => segs(c.T('Gives every hero'), ' ', d(String(Math.max(0, Math.round(Number(c.payload.value) || 0))), 'value'), ' ',
            c.T('XP in every skill, once; heroes who join later get it too'))
    },
    [EFFECT_TYPES.LONG_LASTING_BREWS]: {
        line: (c) => {
            const phrase = doseKindsPhrase(c.payload.category);
            // The approved line says "elixirs" for the fight elixirs.
            const said = phrase.replace(/fight elixirs/, 'elixirs');
            const kinds = d(said.charAt(0).toUpperCase() + said.slice(1), c.C);
            if (c.payload.bucket === 'multiplier') return segs(kinds, ' ', c.T('last'), ' ', d(`×${Math.abs(Number(c.payload.value) || 0)}`, 'value'), ' ', c.T('as long'));
            const n = Math.abs(Number(c.payload.value) || 0);
            const unit = getDoseKind(c.payload.category)?.unit;
            const flat = c.payload.bucket === 'flat';
            const units = unit ? `${unit}${flat && n === 1 ? '' : 's'}` : (flat && n === 1 ? 'cycle or fight' : 'cycles or fights');
            return segs(kinds, ' ', c.T('last'), ' ', c.n, ' ', c.T(`${c.up ? 'more' : 'fewer'} ${units}`));
        }
    },
    [EFFECT_TYPES.STRONG_DRINK]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => segs(c.T('the strength of'), ' ', d(doseKindsPhrase(c.payload.category), c.C))
    },
    [EFFECT_TYPES.XP_BONUS]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.style
            ? segs(c.S(), ' ', c.T('XP per defeat'))
            : segs(c.T('XP from'), ' ', c.S(' '), c.T('tasks')))
    },
    [EFFECT_TYPES.LOOT_MULT]: {
        placed: true,
        chance: (c) => segs(c.T(c.a), ' ', c.S(' '), c.T('cycle'), c.where, ' ', c.T('gives all its loot twice'))
    },
    [EFFECT_TYPES.COIN_FIND]: {
        placed: true,
        verbs: ['Increases', 'Decreases'],
        thing: (c) => segs(c.T('coins from enemies defeated'), c.where, ' ', c.T('and from heists'), c.where)
    },
    [EFFECT_TYPES.FAIL_CHANCE]: {
        placed: true,
        chance: (c) => segs(c.T(c.a), ' ', c.S(' '), c.T('cycle'), c.where, ' ', c.T('gives nothing')),
        after: (c) => segs('; ', c.T('its items are still consumed'))
    },
    [EFFECT_TYPES.DOUBLE_DROP]: {
        placed: true,
        chance: (c) => segs(d(c.payload.category ? c.names.item(c.payload.category) : 'any item', c.C), ' ',
            c.T('drops twice when a cycle or defeat'), c.where, ' ', c.T('gives it'))
    },
    [EFFECT_TYPES.REFRESH]: {
        placed: true,
        chance: (c) => segs(c.T(c.a), ' ', c.S(' '), c.T('cycle'), c.where, ' ', c.T('uses no charge'))
    },
    [EFFECT_TYPES.PRESERVATION]: {
        placed: true,
        chance: (c) => {
            const category = c.payload.category;
            if (!category) return segs(c.T('a cycle'), c.where, ' ', c.T('consumes nothing'));
            const skill = getSkill(category);
            if (skill) {
                const noun = TASK_NOUNS[skill.id] || 'recipe';
                return segs(c.T(c.a), ' ', c.S(), ' ', c.T(noun), c.where, ' ', c.T('consumes nothing'));
            }
            const kind = getCarriedKind(category);
            return segs(d(kind ? kind.phrase : c.names.item(category), c.C), c.where, ' ', c.T('isn\'t consumed'));
        }
    },
    [EFFECT_TYPES.LUCKY]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => c.T('the chance of Rare Loot'),
        unit: (c) => (c.payload.bucket === 'flat' ? 'points' : null)
    },
    [EFFECT_TYPES.GIANT_HARVEST]: {
        placed: true,
        chance: (c) => segs(c.T('a Farming cycle'), c.where, ' ', c.T('gives ten times its loot'))
    },
    [EFFECT_TYPES.QUIET]: {
        verbs: ['Decreases', 'Increases'],
        thing: (c) => c.T('the chance of being caught during a heist'),
        unit: () => 'points'
    },
    // ⚠️ The approved line ("Reduces cycle time … when fishing for") waits for its mechanic: until
    // then the line says what the game does, a fish biting more often.
    [EFFECT_TYPES.CATCH_WEIGHT]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => segs(c.T('how often'), ' ', d(c.payload.category ? c.names.item(c.payload.category) : 'any fish', c.C), ' ', c.T('bites'))
    },
    [EFFECT_TYPES.ECHO]: {
        placed: true,
        chance: (c) => segs(c.T('a finished'), ' ', c.S(' '), c.T('cycle'), c.where, ' ',
            c.T('repeats at once, giving its loot and XP again and consuming nothing'))
    },
    [EFFECT_TYPES.FORTUNE]: {
        saysZero: true,
        placed: true,
        line: (c) => {
            const v = Number(c.payload.value) || 0;
            if (v <= 0) return segs(c.T('Fortune'), ' ', d('does nothing', 'value'));
            const every = chanceFigure(100 / v);
            const count = every === 1 ? segs(c.T('Every'), ' ', d('cycle', 'value')) : segs(c.T('Every'), ' ', d(String(every), 'value'), ' ', c.T('cycles'));
            return segs(count, ', ', c.T(c.a), ' ', c.S(' '), c.T('node'), c.where, ' ', c.T('gives its rarest loot'));
        }
    },
    [EFFECT_TYPES.VALIANT]: {
        placed: true,
        chance: (c) => segs(c.T('a hero beaten by an enemy'), c.where, ' ', c.T('flees instead of being Defeated, losing nothing'))
    },
    [EFFECT_TYPES.WISDOM]: {
        placed: true,
        line: (c) => segs(c.T('Heroes on tasks'), c.where, ' ', c.T('each get'), ' ', c.n, ' ', c.T(c.up ? 'of the' : 'less of the'), ' ',
            c.S(' '), c.T('XP the others earn'))
    },
    [EFFECT_TYPES.FREE_REPLANT]: {
        placed: true,
        chance: (c) => segs(c.T('a depleted Field'), c.where, ' ', c.T('replants itself, consuming no seeds'))
    },
    [EFFECT_TYPES.GROVE_FELLING]: { chance: (c) => c.T('a falling tree fells the touching trees of its kind') },
    [EFFECT_TYPES.BETTER_CATCH]: { chance: (c) => c.T('a catch is the next fish up') },
    [EFFECT_TYPES.SALVAGE]: {
        unit: () => 'percent',
        line: (c) => segs(c.T('Demolishing a building you bought or built gives back'), ' ', c.n, ' ', c.T(c.up ? 'of its cost' : 'less of its cost'))
    },
    [EFFECT_TYPES.BUILD_DISCOUNT]: {
        verbs: ['Reduces', 'Increases'],
        thing: (c) => c.T('the cost of Foundations and their builds'),
        tail: () => ' while the hero is in the guild',
        unit: () => 'percent'
    },
    [EFFECT_TYPES.SECOND_RECIPE]: {
        line: (c) => {
            if (!(Number(c.payload.value) > 0)) return segs(c.T('No second recipe'));
            if (c.carried) return segs(c.T('This hero\'s'), ' ', c.S(' '), c.T('station runs a second recipe of your choice beside the first'));
            const who = subjectPlace(c, c.skill ? segs(c.S(), ' ', c.T('stations')) : c.T('Stations'), 'This station');
            return segs(who.words, ' ', c.T(who.singular ? 'runs' : 'run'), ' ', c.T('a second recipe of your choice beside the first'));
        },
        placed: true
    },
    // The work specials, in TERMS.md's clipped words: a hero's own ("Hero …"), else every hero's.
    [EFFECT_TYPES.OVERREACH]: {
        line: (c) => {
            const levels = Math.abs(Number(c.payload.value) || 0) === 1 ? 'level' : 'levels';
            return segs(c.T(c.carried ? 'Hero works' : 'Every hero works'), ' ', c.S(' '), c.T('tasks up to'), ' ', c.n, ' ',
                c.T(`${c.up ? '' : 'fewer '}${levels} above their level`));
        }
    },
    [EFFECT_TYPES.TRANSMUTE]: {
        line: (c) => clippedChance(c, segs(c.T(c.a), ' ', c.S(' '), c.T('cycle\'s loot comes one step up')))
    },
    [EFFECT_TYPES.REFINE]: {
        line: (c) => (Number(c.payload.value) > 0
            ? segs(c.T(c.carried ? 'Hero\'s' : 'Every hero\'s'), ' ', c.S(' '), c.T('loot comes processed'))
            : segs(c.T('Refine does nothing')))
    },
    [EFFECT_TYPES.GOLDEN_TOUCH]: {
        unit: (c) => (c.payload.bucket === 'flat' ? 'percent' : null),
        line: (c) => segs(c.T(c.carried ? 'Turns hero\'s' : 'Turns every hero\'s'), ' ', c.S(' '), c.T('loot into coins,'), ' ', c.n, ' ',
            c.T(c.up ? 'over its sell price' : 'under its sell price'))
    },
    [EFFECT_TYPES.TREASURE_FIND]: {
        line: (c) => clippedChance(c, segs(c.T(c.a), ' ', c.S(' '), c.T('cycle also gives a'), ' ', c.S(' '), c.T('Treasure Chest')))
    },
    [EFFECT_TYPES.WALK_SPEED]: {
        unit: (c) => (c.payload.bucket === 'flat' ? 'percent' : null),
        line: (c) => {
            const value = Number(c.payload.value) || 0;
            const factor = 1 + value / 100;
            if (c.payload.bucket === 'flat' && value > 0 && Number.isInteger(factor)) {
                return segs(c.T(c.carried ? 'Hero walks' : 'Every hero walks'), ' ', d(timesWord(factor), 'value'), ' ', c.T('as fast'));
            }
            return segs(c.T(c.up ? 'Increases' : 'Decreases'), ' ', c.T(c.carried ? 'hero\'s walking speed' : 'every hero\'s walking speed'), ' by ', c.n);
        }
    },
    // A building's combat rule (a `side`) says who it changes in reach (`c.who`); any other names the hero.
    [EFFECT_TYPES.ACCURACY]: {
        verbs: ['Decreases', 'Increases'],
        thing: (c) => (c.who ? segs(c.T('chance to miss'), ' of ', c.who) : c.T('the hero\'s chance to miss')),
        unit: () => 'points'
    },
    [EFFECT_TYPES.DAMAGE]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.who ? segs(c.T('damage'), ' of ', c.who) : c.T('the hero\'s damage')),
        tail: (c) => (c.payload.bucket === 'flat' ? ' per hit' : '')
    },
    [EFFECT_TYPES.DODGE]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.who ? segs(c.T('chance attacks on'), ' ', c.who, ' ', c.T('miss')) : c.T('the chance attacks on the hero miss')),
        unit: () => 'points'
    },
    [EFFECT_TYPES.CRIT_CHANCE]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.who ? segs(c.T('chance to crit'), ' of ', c.who) : c.T('the chance to crit')),
        unit: () => 'points'
    },
    [EFFECT_TYPES.TYPE_DAMAGE]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => segs(c.payload.category
            ? segs(d(damageTypeLabel(c.payload.category), c.C), ' ', c.T('damage'))
            : segs(c.T('damage of'), ' ', d('every type', c.C)), c.who ? segs(' of ', c.who) : []),
        unit: () => 'percent'
    },
    [EFFECT_TYPES.TYPE_RESIST]: {
        verbs: ['Decreases', 'Increases'],
        thing: (c) => {
            if (c.who) {
                const type = c.payload.category ? segs(d(damageTypeLabel(c.payload.category), c.C), ' ', c.T('damage')) : segs(c.T('damage of'), ' ', d('every type', c.C));
                return segs(type, ' ', c.who, ' ', c.T('take'));
            }
            return c.payload.category
                ? segs(d(damageTypeLabel(c.payload.category), c.C), ' ', c.T('damage taken'))
                : segs(c.T('damage taken of'), ' ', d('every type', c.C));
        },
        unit: () => 'percent'
    },
    [EFFECT_TYPES.SUNDER]: {
        saysZero: true,
        // Below 1 it does nothing (`CombatFormulas.sunderOf`).
        line: (c) => {
            if (!(Number(c.payload.value) > 0)) return segs(c.T('Sunder'), ' ', d('does nothing', 'value'));
            const size = d(String(Number(c.payload.value)), 'value');
            return c.who
                ? segs(c.T('Decreases each resistance of'), ' ', c.who, ' by ', size, ', never below 0')
                : segs(c.T('Decreases each of the target\'s resistances by'), ' ', size, ', never below 0');
        }
    },
    [EFFECT_TYPES.SWING_TIME]: {
        verbs: ['Increases', 'Reduces'],
        thing: (c) => (c.who ? segs(c.T('time between attacks'), ' of ', c.who) : c.T('the time between attacks'))
    },
    [EFFECT_TYPES.FOOD_HEALING]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.who ? segs(c.T('how much Food heals'), ' ', c.who) : c.T('how much Food heals in a fight'))
    },
    [EFFECT_TYPES.HP_REGEN]: {
        placed: true,
        verbs: ['Increases', 'Decreases'],
        thing: (c) => (c.who ? segs(c.T('healing outside fights'), ' of ', c.who) : c.T('the hero\'s healing outside fights'))
    },
    [EFFECT_TYPES.EAT_THRESHOLD]: {
        placed: true,
        unit: () => 'points',
        line: (c) => {
            const way = c.T(c.up ? 'sooner' : 'later');
            if (c.carried) return segs(c.T('Hero eats Food'), ' ', c.n, ' ', way);
            // The eat point it makes, from the base (`CONSUME_THRESHOLD`); a hero never eats at full HP.
            const below = c.payload.bucket === 'flat'
                ? ` (below ${chanceFigure(Math.min(100, Math.max(0, CONSUME_THRESHOLD * 100 + (Number(c.payload.value) || 0))))}% HP)`
                : '';
            const who = c.who ? whoSegments(c, { capital: true }) : c.T('Every hero');
            return segs(who, ' ', c.T(c.who ? 'eat Food' : 'eats Food'), ' ', c.n, ' ', way, below);
        }
    },
    // A fighter's own, from a status: never a place.
    [EFFECT_TYPES.THORNS]: {
        placed: true,
        line: (c) => segs(c.T('Attackers take'), ' ', c.n, ' ', c.T(c.up ? 'damage each hit' : 'less damage each hit'))
    },
    [EFFECT_TYPES.KILL_HEAL]: {
        line: (c) => (c.who
            ? segs(whoSegments(c, { capital: true }), ' ', c.T('heal'), ' ', c.n, ' ', c.T(c.up ? 'health on each defeat' : 'less health on each defeat'))
            : segs(c.T('The hero heals'), ' ', c.n, ' ', c.T(c.up ? 'health on each defeat' : 'less health on each defeat')))
    },
    [EFFECT_TYPES.LAST_STAND]: {
        prefix: 'Once a fight,',
        chance: (c) => (c.who
            ? segs(c.T('a defeating blow leaves'), ' ', whoSegments(c, { one: true }), ' ', c.T('at 1 health'))
            : c.T('a defeating blow leaves the hero at 1 health'))
    },
    [EFFECT_TYPES.TWIN_STRIKE]: {
        chance: (c) => (c.who
            ? segs(c.T('an attack by'), ' ', whoSegments(c, { one: true }), ' ', c.T('hits twice, consuming ammo once'))
            : c.T('an attack hits twice, consuming ammo once'))
    },
    [EFFECT_TYPES.DODGE_CRIT]: {
        chance: (c) => (c.who
            ? segs(c.T('that after a dodge, the next hit of'), ' ', whoSegments(c, { one: true }), ' ', c.T('is a crit'))
            : c.T('that after a dodge, the hero\'s next hit is a crit'))
    },
    // The combat specials, in TERMS.md's clipped words. `moment`: the line the effect sits under,
    // since it works at a moment of its own (`momentLineOf`); its own line says only what happens.
    [EFFECT_TYPES.BERSERK]: {
        line: (c) => {
            if (!(Number(c.payload.value) > 0)) return segs(c.T('Berserk does nothing'));
            return c.who
                ? segs(whoSegments(c, { capital: true }), ' ', c.T('deal and take twice the damage'))
                : segs(c.T('Hero deals and takes twice the damage'));
        }
    },
    [EFFECT_TYPES.ELEMENTAL_EDGE]: {
        line: (c) => {
            if (!(Number(c.payload.value) > 0)) return segs(c.T('Elemental Edge does nothing'));
            const type = d(c.payload.category ? damageTypeLabel(c.payload.category) : '…', c.C);
            return c.who
                ? segs(c.T('Hits by'), ' ', c.who, ' ', c.T('deal'), ' ', type, ' ', c.T('damage'))
                : segs(c.T('Hero\'s hits deal'), ' ', type, ' ', c.T('damage'));
        }
    },
    [EFFECT_TYPES.VAMPIRIC]: {
        moment: 'Used on hit',
        unit: (c) => (c.payload.bucket === 'flat' ? 'percent' : null),
        line: (c) => {
            const share = c.T(c.up ? 'of the damage dealt' : 'less of the damage dealt');
            return c.who
                ? segs(whoSegments(c, { capital: true }), ' ', c.T('heal'), ' ', c.n, ' ', share)
                : segs(c.T('Hero heals'), ' ', c.n, ' ', share);
        }
    },
    [EFFECT_TYPES.PICKPOCKET]: {
        moment: 'Used on hit',
        line: (c) => clippedChance(c, c.who
            ? segs(whoSegments(c, { one: true }), ' ', c.T('takes an item from the enemy\'s loot'))
            : c.T('hero takes an item from the enemy\'s loot'))
    },
    [EFFECT_TYPES.BOUNTY]: {
        moment: 'Used on defeat',
        line: (c) => {
            const coins = c.T(`${c.up ? '' : 'fewer '}${Math.abs(Number(c.payload.value) || 0) === 1 ? 'coin' : 'coins'}`);
            return c.who
                ? segs(whoSegments(c, { capital: true }), ' ', c.T('give the guild'), ' ', c.n, ' ', coins)
                : segs(c.T('Gives the guild'), ' ', c.n, ' ', coins);
        }
    },
    [EFFECT_TYPES.STATUS_IMMUNITY]: {
        saysZero: true,
        // A switch, read as `> 0`: the words name the status, never a number.
        line: (c) => (Number(c.payload.value) > 0
            ? segs(d(statusName(c.payload.category, c.names), c.C), ' ', c.T(c.who ? 'can\'t be applied to' : 'can\'t be applied to the hero'), c.who ? segs(' ', c.who) : [])
            : segs(c.T('No immunity to'), ' ', d(statusName(c.payload.category, c.names), c.C)))
    },
    [EFFECT_TYPES.STATUS_MAX_STACKS]: {
        verbs: ['Increases', 'Decreases'],
        thing: (c) => segs(c.T('how many times'), ' ', d(statusName(c.payload.category, c.names), c.C), ' ', c.T(c.who ? 'stacks on' : 'stacks on the hero'), c.who ? segs(' ', c.who) : [])
    },
    [EFFECT_TYPES.BONUS_DROP]: {
        placed: true,
        line: (c) => {
            const qty = Math.max(1, Number(c.payload.quantity) || 1);
            const item = c.T(`${qty} ${c.payload.itemId ? c.names.item(c.payload.itemId) : '…'}`);
            const v = Math.abs(Number(c.payload.value) || 0);
            const lead = v >= 100 ? segs('Each ', c.S(' '), 'cycle') : segs(chanceArticle(chanceText(v)), ' ', d(chanceText(v), 'value'), ' chance a ', c.S(' '), 'cycle');
            return segs(lead, c.where, ' ', c.T('also gives'), ' ', item);
        }
    }
};

/**
 * A Provides rule as its one effect line: "Increases Forestry node loot by 20% per cycle." The words
 * that say what the effect does carry its `effect` mark, so a screen can hang its definition there.
 */
function effectLineSegments(statement, names) {
    const entry = effectEntryOf(statement);
    const payload = statement?.payload || {};
    const row = EFFECT_LINES[payload.type];
    if (!entry || !row) return segs(d('Provides', verbSlot(statement)), ' ', headSegments(statement, names));

    const carried = !!names.carried;
    const C = categorySlot(statement);
    const value = Number(payload.value) || 0;
    const skillDef = payload.category ? getSkill(payload.category) : null;
    const skillVocabulary = ['skill', 'skillOrCarried', 'combatStyle'].includes(entry.categories);
    const skill = skillVocabulary && skillDef ? skillDef : null;
    const style = !!skill && COMBAT_SKILL_IDS.includes(skill.id);
    // A guild rule and a hero's own reach no place; a building's says where (TERMS: "in reach"). A
    // combat rule reaches a place only through its side; Regen and the eat point from a building in
    // reach (`lentInReach`), the whole mat's reading as the guild's.
    const side = !carried && entry.heroOnly ? fightSideOf(payload) : null;
    const lent = !carried && !!entry.lentInReach && reachOf(statement) !== REACH.BOARD;
    const placeless = carried || !!entry.guildOnly || (!!entry.heroOnly && !side) || (!!entry.heroOrGuild && !lent);
    const c = {
        names, payload, statement, carried, C, placeless, side,
        up: value > 0,
        skill: skill?.name || null,
        // "an Alchemy cycle": the article agrees with the skill that follows it.
        a: skill ? articleOf(skill.name) : 'a',
        style,
        making: !!skill && !style && !isGatheringSkill(skill.id),
        where: placeless ? [] : whereSegments(statement, names),
        T: (text) => fx(d(text, 'type'), payload.type),
        S: (after = '') => (skill ? segs(d(skill.name, C), after) : [])
    };
    c.who = side || lent ? whoSegments(c) : null;
    const unit = row.unit ? row.unit(c) : null;
    c.n = d(lineSize(entry, payload, unit), 'value');

    // "No change to Speed": a zero says nothing, so it names no place either.
    if (!value && !entry.flag && !row.saysZero) return segs(c.T(`No change to ${effectName(entry, payload.type)}`), entry.heroOnly && !carried && !side ? COMBAT_REACH : '');
    let line;
    if (row.line) {
        line = row.line(c);
    } else if (row.chance) {
        line = c.up
            ? segs(row.prefix ? `${row.prefix} ${chanceArticle(c.n.text, false)}` : chanceArticle(c.n.text), ' ', c.n, ' ', c.T('chance'), ' ',
                row.chance(c), row.after ? row.after(c) : [])
            : segs(c.T('Decreases the chance'), ' ', row.chance(c), ' by ', d(lineSize(entry, payload, 'points'), 'value'));
    } else if (payload.bucket === 'multiplier') {
        line = segs(c.T('Multiplies'), ' ', row.thing(c), ' by ', d(String(chanceFigure(Math.abs(value))), 'value'), row.tail ? row.tail(c) : '');
    } else {
        line = segs(c.T(row.verbs[c.up ? 0 : 1]), ' ', row.thing(c), ' by ', c.n, row.tail ? row.tail(c) : '');
    }
    const where = row.placed ? [] : c.where;
    if (!entry.heroOnly) return segs(line, where);
    return segs(line, styleScopeSegments(statement, carried), carried || side ? '' : COMBAT_REACH);
}

/** The body of the sentence — keyword, payload, filter. */
function bodySegments(statement, names) {
    const payload = statement?.payload || {};
    const K = verbSlot(statement);

    switch (statement?.keyword) {
        case KEYWORD.PROVIDES:
            return effectLineSegments(statement, names);

        case KEYWORD.GRANTS: {
            const quantity = Math.max(1, payload.quantity || 1);
            // A bonus drop's item is what names it, so its explanation hangs there.
            const item = fx(d(payload.itemId ? names.item(payload.itemId) : '…', 'itemId'), payload.type);
            const chance = payload.chance ?? 100;
            const odds = chance >= 100 ? [] : segs(', ', d(chanceText(chance), 'chance'), ' of the time');
            // At a moment it lands as the moment comes: no cycle to hang a chance on.
            if (statement.when?.event) {
                const to = names.carried ? ' to the hero' : segs(' ', targetSegments(statement, names));
                return segs(d('Grants', K), ' ', d(String(quantity), 'quantity'), ' ', item, to, odds);
            }
            const where = names.carried ? [] : whereSegments(statement, names);
            const lead = chance >= 100
                ? segs('Each cycle')
                : segs(chanceArticle(chanceText(chance)), ' ', d(chanceText(chance), 'chance'), ' chance a cycle');
            return segs(lead, where, ' ', d('also gives', K), ' ', d(String(quantity), 'quantity'), ' ', item);
        }

        case KEYWORD.STATION: {
            const skill = getSkill(payload.skill);
            const kind = payload.stationKind ? segs(': ', d(stationKindLabel(payload.stationKind), 'stationKind')) : [];
            return segs(d('Works as', K), ' a ', d(payload.skill ? (skill?.name || payload.skill) : '…', 'skill'), ' station', kind);
        }

        // "Promotes the hero to Knight." Jobs are retired, so the rule does nothing: its words stay
        // as they were (a Token's description is written from them, so a Sync changes nothing) and
        // the audits and the CMS say it is retired. A former job id is one lowercase word.
        case KEYWORD.PROMOTES: {
            const job = payload.jobId || '…';
            return segs(d('Promotes', K), ' the hero to ', /^[a-z]+$/.test(job) ? job[0].toUpperCase() + job.slice(1) : job);
        }

        /**
         * ⚠️ Two wordings. The CMS editor passes no `tool` name and shows the tier as a number to
         * click; the player's text (`names.tool`, see `toolNames.js`) never says "tier": a tool's
         * place on the ladder shows in what requires it.
         */
        case KEYWORD.ACTS_AS:
            if (payload.tag && names.tool) {
                const tool = names.tool(payload.tag, 1);
                return segs(d('Acts as', K), ` ${articleOf(tool)} `, d(tool, 'tag'), ' for nearby stations');
            }
            return payload.tag
                ? segs(d('Acts as', K), ' a Tier ', d(String(payload.tier || 1), 'tier'), ' ', d(payload.tag, 'tag'), ' for nearby stations')
                : segs(d('Acts as', K), ' ', d('…', 'tag'), ' for nearby stations');

        case KEYWORD.REQUIRES: {
            if (payload.tokenIds?.length) {
                return segs(d('Requires', K), ` a nearby ${payload.tokenIds.map(names.token).join(' or ')}`);
            }
            if (payload.tag && names.tool) {
                const tool = names.tool(payload.tag, payload.minTier || 1);
                return segs(d('Requires', K), ' a nearby ', d(tool, 'tag'));
            }
            return payload.tag
                ? segs(d('Requires', K), ' a nearby Tier ', d(String(payload.minTier || 1), 'minTier'), ' ', d(payload.tag, 'tag'))
                : segs(d('Requires', K), ' a nearby ', d('…', 'tag'));
        }

        case KEYWORD.CONVERTS: {
            const exchange = segs(d('Consumes', K), ' ', d(itemList(payload.consumes, names), 'payload'),
                ' from the Bank to make ', d(itemList(payload.produces, names), 'payload'));
            /**
             * ⚠️ "onto the nearest", singular and deliberate: a conversion's filter picks one destination,
             * so borrowing the reach frame's "to every nearby Token" would promise a broadcast the runtime
             * refuses. No filter reads as nothing, because landing where it was made is the default.
             */
            const to = statement?.to;
            if (!to || !to.mode || to.mode === 'all') return exchange;
            return segs(exchange, ', onto the nearest ', placeNounSegments(statement, names), ' in reach');
        }

        case KEYWORD.DEALS: {
            /**
             * A computed magnitude says where its number came from:
             *
             *   flat   "deals 1 damage to the hero"
             *   stat   "deals damage equal to 10% of the hero's max HP to …"
             *   count  "deals 1 damage per nearby Coast Token to the hero"
             *
             * and a chance last: "deals 1 damage to the hero, 10% of the time".
             *
             * ⚠️ A count is NOT "equal to": the amount is per-match, so it keeps its place in front of
             * "damage".
             */
            const flat = Math.max(0, Number(payload.amount) || 0);
            let amount;
            if (payload.magnitude === MAGNITUDE_KIND.STAT) {
                const parts = magnitudeParts(payload);
                amount = segs(d('damage equal to', 'magnitude'), ' ', d(parts.amount, 'amount'), ' of ', d(parts.stat, 'stat'));
            } else if (payload.magnitude === MAGNITUDE_KIND.COUNT) {
                amount = segs(d(String(flat), 'amount'), ' damage ', d('per', 'magnitude'), ' ',
                    d(countedNounPhrase(statement, names) || '…', 'counted'));
            } else {
                amount = segs(d(String(flat), 'amount'), ' damage');
            }
            const chance = firingChanceOf(statement);
            const odds = chance == null ? [] : segs(', ', d(chanceText(chance), 'chance'), ' of the time');
            return segs(d('Deals', K), ' ', amount, ' to ', roleSegments(statement), odds);
        }

        case KEYWORD.HEALS: {
            // ⚠️ `Heals` has an amount and nothing else to click: no magnitude,
            // stat or counted slot. So a computed heal keeps its number clickable
            // and says the rest as plain text.
            let amount;
            if (payload.magnitude === MAGNITUDE_KIND.STAT) {
                const parts = magnitudeParts(payload);
                amount = segs('health equal to ', d(parts.amount, 'amount'), ` of ${parts.stat}`);
            } else if (payload.magnitude === MAGNITUDE_KIND.COUNT) {
                amount = segs('health equal to per …');
            } else {
                amount = segs(d(String(Math.max(0, Number(payload.amount) || 0)), 'amount'), ' health');
            }
            return segs(d('Heals', K), ' ', amount, ' on ', roleSegments(statement));
        }

        case KEYWORD.RESTORES: {
            const n = Math.max(0, Number(payload.amount) || 0);
            return segs(d('Restores', K), ' ', d(String(n), 'amount'), ` ${n === 1 ? 'charge' : 'charges'} to `, roleSegments(statement));
        }

        case KEYWORD.REMOVES: {
            // ⚠️ A blank effect is the cure-all, and the sentence says which of
            // the two it is rather than leaving a bare "Removes …".
            const named = payload.effectId
                ? (names.effect ? names.effect(payload.effectId) : payload.effectId)
                : null;
            return segs(d('Removes', K), ' ', d(named || 'every lingering effect', 'effectId'), ' from ', roleSegments(statement));
        }

        case KEYWORD.SPAWNS: {
            const where = getPlacement(placementOf(payload));
            const what = segs(d(payload.typeId ? names.token(payload.typeId) : '…', 'typeId'),
                ' ', d(where ? where.label : '…', 'placement'));
            // A rule that rolls before it fires says so first: "a 5% chance to spawn …".
            const chance = firingChanceOf(statement);
            if (chance != null) return segs('A ', d(chanceText(chance), 'chance'), ' chance to ', d('spawn', K), ' ', what);
            return segs(d('Spawns', K), ' ', what);
        }

        case KEYWORD.TRANSFORMS:
            return segs(d('Transforms into', K), ' ', d(payload.typeId ? names.token(payload.typeId) : '…', 'typeId'));

        case KEYWORD.CANNOT: {
            // The wording belongs to the restriction kind, not to this switch,
            // so a second kind can read completely differently — "cannot be
            // placed in the outer ring", say — without this function growing a
            // branch per rule.
            const kind = getRestrictionKind(payload.kind);
            if (!kind) return segs(d('Cannot', K), ' ', d('…', 'kind'));
            const { F } = targetSlots(statement);
            const subject = segs(subjectSegments(statement, names), filterSegments(statement?.to, names, F));
            /**
             * The limit is its own word. The kind's template is filled with two markers (number, subject)
             * so "2" is clickable apart from the rest, with no second copy of the wording here.
             */
            if (kind.template) {
                const LIMIT = '\u0001';
                const pieces = [];
                let run = '';
                for (const ch of kind.template(LIMIT, MARK)) {
                    if (ch !== LIMIT && ch !== MARK) { run += ch; continue; }
                    if (run) pieces.push(d(run, 'kind'));
                    pieces.push(ch === LIMIT ? d(String(limitOf(payload)), 'max') : subject);
                    run = '';
                }
                if (run) pieces.push(d(run, 'kind'));
                return segs(d('Cannot', K), ' ', pieces);
            }
            const parts = around(kind.sentence(payload, MARK));
            return parts
                ? segs(d('Cannot', K), ' ', d(parts[0], 'kind'), subject, d(parts[1], 'kind'))
                : segs(d('Cannot', K), ' ', d(kind.sentence(payload, textOf(subject)), 'kind'));
        }

        case KEYWORD.APPLIES: {
            const chance = payload.chance ?? 100;
            const odds = chance >= 100 ? [] : segs(', ', d(chanceText(chance), 'chance'), ' of the time');

            /**
             * Aimed at a role instead of its filter: the role is the whole of who it reaches, so the
             * sentence names it and nothing else: "applies Poison to the enemy".
             */
            const byRole = !!statement?.target?.role;
            /**
             * A carried rule with no role, on its hero's own moment (a fight or work starting), lands on
             * whoever works the Token where it happened: its hero (`LoadoutMoments`). ⚠️ Not on a fight
             * moment: there it reaches the heroes around the enemy (`FightMoments`), as an enemy's does.
             */
            const onHero = names.carried && !isFightMoment(statement?.when?.event);
            const who = () => (byRole ? roleSegments(statement)
                : onHero ? segs('the hero') : occupantSegments(statement, names));

            /**
             * A library effect (a status included). "For the fight" it lasts until its fight ends,
             * "for the swing" until the swing being made is over, "for the cycle" until the work
             * cycle starting is over, "for N attacks" (a poison's) that many of its hero's attacks;
             * without any it fires immediately (chaining). A status's own lifetime is its effect's,
             * and the editor offers none for one. ⚠️ A time left on a rule from before timed effects
             * were retired is not said: nothing reads it (`ContentAudit` names it).
             */
            if (payload.effectId) {
                const title = names.effect ? names.effect(payload.effectId) : payload.effectId;
                const attacks = Math.floor(Number(payload.forAttacks)) || 0;
                const lasting = payload.forSwing
                    ? segs(' ', d('for the swing', 'forSwing'))
                    : attacks > 0
                        ? segs(' ', d(`for ${attacks} attack${attacks === 1 ? '' : 's'}`, 'forAttacks'))
                    : payload.forFight
                        ? segs(' ', d('for the fight', 'forFight'))
                        : payload.forCycle
                            ? segs(' ', d('for the cycle', 'forCycle'))
                            : [];
                return segs(d('Applies', K), ' ', d(title || '…', 'effectId'), ' to ', who(), lasting, odds);
            }

            /**
             * ⚠️ No effect named: half-authored, or a retired `statusId` from the old status engine,
             * which reaches nobody. It clicks through to the effect picker.
             */
            return segs(d('Applies', K), ' ', d('…', 'effectId'), ' to ', who());
        }

        default:
            return segs('Does nothing');
    }
}

/** Slots whose word is a name (a skill, a tag, an item, a status), so it keeps its capital after a moment. */
const NAMING_SLOTS = new Set(['category', 'filterValue', 'itemId', 'effectId', 'typeId']);

/**
 * One statement, as the segments of its sentence: join the text for the sentence the game
 * prints; the `slot` on a segment names the decision that word is.
 *
 * @param {object} statement
 * @param {{token?: (id: string) => string, item?: (id: string) => string, effect?: (id: string) => string}} [names]
 * @returns {Array<{text: string, slot?: string}>}
 */
export function renderSegments(statement, names = {}) {
    const resolve = { ...DEFAULT_NAMES, ...names };
    const when = whenSegments(statement, resolve);
    const body = tidy(bodySegments(statement, resolve));

    /**
     * ⚠️ A colon, not a comma: "On Cycle, deals 1 damage" reads as a sentence missing its
     * subject; the colon says the tag is a label. The verb after it is lowered, one character,
     * never the whole word, so no proper noun is touched; a name leading the rule (a skill, a
     * status) keeps its capital.
     */
    if (when.length && body.length && !NAMING_SLOTS.has(body[0].slot)) {
        body[0] = { ...body[0], text: body[0].text.charAt(0).toLowerCase() + body[0].text.slice(1) };
    }
    return tidy(segs(when, when.length ? ': ' : '', body, cooldownSegments(statement), '.'));
}

/**
 * The moment line a Provides rule's effect sits under when it works at a moment of its own
 * (TERMS.md: "Used on hit", above "Hero heals 20% of the damage dealt."), or null.
 */
export function momentLineOf(statement) {
    if (statement?.keyword !== KEYWORD.PROVIDES) return null;
    return EFFECT_LINES[statement?.payload?.type]?.moment || null;
}

/** The effects a statement's sentence names, in order, each once (the segments `effect` marks). */
export function effectTypesIn(statement, names = {}) {
    return [...new Set(renderSegments(statement, names).map(s => s.effect).filter(Boolean))];
}

/**
 * One statement, as one sentence: the joined text of `renderSegments`.
 *
 *
 * @param {object} statement
 * @param {{token?: (id: string) => string, item?: (id: string) => string}} [names]
 */
export function renderStatement(statement, names = {}) {
    return textOf(renderSegments(statement, names));
}

/**
 * A Token's whole rules text, one sentence per line.
 */
export function rulesLinesOf(def, names = {}) {
    const lines = [];
    // A status effect says first how it lasts and stacks: its rules below count once per stack.
    const status = statusLineOf(def);
    if (status) lines.push(status);
    for (const statement of statementsOf(def)) {
        lines.push(renderStatement(statement, names));
        // Its own line, immediately under the rule it belongs to.
        const upkeep = upkeepLine(statement, names);
        if (upkeep) lines.push(upkeep);
    }
    return lines;
}

/**
 * A status effect's own line ("A status: stacks up to 3, its rules once per stack; lasts until the
 * fight ends."), or '' for an ordinary effect.
 */
export function statusLineOf(entry) {
    const block = statusBlockOf(entry);
    if (!block) return '';
    const strong = statusHasStrength(entry);
    const stacking = strong
        ? (block.stacks > 1
            ? `each landing adds its tier, up to ${block.stacks} landings, and its rules count once per tier`
            : 'only its first landing counts, at its tier')
        : block.stacks > 1
            ? `stacks up to ${block.stacks}, its rules once per stack`
            : 'does not stack (landing again renews it)';
    const lasting = block.ticks
        ? `lasts ${block.ticks} ${block.ticks === 1 ? 'tick' : 'ticks'}, never past the fight`
        : 'lasts until the fight ends';
    return `A status: ${stacking}; ${lasting}.`;
}

/** The rules text as one string — what gets written into `description`. */
export function rulesTextOf(def, names = {}) {
    return rulesLinesOf(def, names).join(' ');
}
