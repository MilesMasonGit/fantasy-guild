import { KEYWORD, statementsOf } from '../effects/statements.js';
import { expandBearer } from '../effects/effectLibrary.js';
import { EFFECT_TYPES } from '../effects/constants.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { isDrinkLike, isScroll } from './consumableRule.js';
import { joinWords } from '../../utils/Formatters.js';

/**
 * A hero carries one drink and one scroll, and the two never give the same effect. A drink may give
 * XP; a scroll never does.
 *
 * "The same effect" is the same kind of number: the modifier type an item's rules provide, read
 * through the effects they apply (a drink applying Refreshed gives Refreshed's Yield). Two items
 * aimed at different skills still share a kind: a Mining drink's Speed and a Forestry scroll's Speed
 * are both Speed. Rules that heal, deal damage or grant an item give no kind here.
 *
 * Pure: the caller hands in the items and the effect library keyed by id. Output as the other rule
 * modules': `[{ entityType, entityId, entityName, field, message, rule }]`, `rule` one of
 * {@link SCROLL_RULE}. A scroll giving XP is one finding, said on the scroll, even beside a drink
 * giving XP: taking the XP off the scroll settles both rules.
 */

/** Which rule a finding breaks. */
export const SCROLL_RULE = Object.freeze({ SHARED: 'shared', XP_SCROLL: 'xp-scroll' });

/** The kinds of number that are XP: a scroll never gives them. */
const XP_KINDS = Object.freeze([EFFECT_TYPES.XP_BONUS]);

/**
 * The modifier types `statements` give: each Provides' type, and the types of every effect an
 * Applies puts on, followed through the library (each effect once).
 * @returns {Set<string>}
 */
export function givenKindsOf(statements, effects = {}, seen = new Set()) {
    const kinds = new Set();
    for (const s of Array.isArray(statements) ? statements : []) {
        if (s?.keyword === KEYWORD.PROVIDES && s.payload?.type) kinds.add(s.payload.type);
        const applied = s?.keyword === KEYWORD.APPLIES ? s.payload?.effectId : null;
        if (!applied || seen.has(applied)) continue;
        seen.add(applied);
        for (const kind of givenKindsOf(statementsOf(effects?.[applied]), effects, seen)) kinds.add(kind);
    }
    return kinds;
}

const kindLabel = (kind) => getPaletteEntry(kind)?.label || kind;
const nameOf = (def, id) => def?.name || id;

/** The drinks and scrolls among `items`, each with the kinds it gives. */
function carriers(items, effects) {
    const drinks = [];
    const scrolls = [];
    for (const [key, def] of Object.entries(items || {})) {
        if (!def) continue;
        const id = def.id || key;
        const statements = statementsOf(expandBearer(def, effects || {}));
        const scroll = isScroll(def.equipSlot);
        const drink = !scroll && isDrinkLike(def.equipSlot, statements);
        if (!drink && !scroll) continue;
        const row = { id, def, kinds: givenKindsOf(statements, effects) };
        (scroll ? scrolls : drinks).push(row);
    }
    return { drinks, scrolls };
}

/**
 * Every scroll giving XP, and every scroll giving another kind some drink gives (said on the scroll,
 * naming the drinks).
 */
export function drinkScrollFindings({ items = {}, effects = {} } = {}) {
    const out = [];
    const { drinks, scrolls } = carriers(items, effects);
    for (const scroll of scrolls) {
        const at = { entityType: 'Item', entityId: scroll.id, entityName: nameOf(scroll.def, scroll.id), field: 'effects' };
        const xp = XP_KINDS.filter(kind => scroll.kinds.has(kind));
        if (xp.length) {
            out.push({
                ...at, rule: SCROLL_RULE.XP_SCROLL,
                message: `is a scroll giving ${xp.map(kindLabel).join(' and ')}, and scrolls never give XP (drinks may): take the XP off the scroll and give it an effect no drink gives.`
            });
        }
        for (const kind of scroll.kinds) {
            if (XP_KINDS.includes(kind)) continue;
            const sharing = drinks.filter(d => d.kinds.has(kind)).map(d => nameOf(d.def, d.id));
            if (!sharing.length) continue;
            out.push({
                ...at, rule: SCROLL_RULE.SHARED,
                message: `is a scroll giving ${kindLabel(kind)}, as the drink${sharing.length === 1 ? '' : 's'} ${joinWords(sharing)} ${sharing.length === 1 ? 'does' : 'do'}. Drinks and scrolls never give the same effect: give one of them another effect.`
            });
        }
    }
    return out;
}
