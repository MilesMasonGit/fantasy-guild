// drinks and scrolls never give the same effect, and XP is a scroll's alone

import { KEYWORD, statementsOf } from '../effects/statements.js';
import { expandBearer } from '../effects/effectLibrary.js';
import { EFFECT_TYPES } from '../effects/constants.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { isDrinkLike, isScroll } from './consumableRule.js';

/**
 * Drinks are for the body, scrolls for the mind (owner 2026-12-02): a hero carries one of each, and
 * the two never give the same effect. XP is a scroll's alone.
 *
 * "The same effect" is the same kind of number: the modifier type an item's rules provide, read
 * through the effects they apply (a drink applying Refreshed gives Refreshed's Yield). Two items
 * aimed at different skills still share a kind: a Mining drink's Speed and a Forestry scroll's Speed
 * are both Speed. Rules that heal, deal damage or grant an item give no kind here.
 *
 * Pure: the caller hands in the items and the effect library keyed by id. Output as the other rule
 * modules': `[{ entityType, entityId, entityName, field, message, rule }]`, `rule` one of
 * {@link SCROLL_RULE}. The boot audit lets an XP drink through (the content pack moving XP to the
 * scrolls lands after the slot); the pack check and the ledger refuse both.
 */

/** Which rule a finding breaks. */
export const SCROLL_RULE = Object.freeze({ SHARED: 'shared', XP_DRINK: 'xp-drink' });

/** The kinds of number that are XP: a scroll's alone. */
export const XP_KINDS = Object.freeze([EFFECT_TYPES.XP_BONUS]);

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
const listText = (names) => (names.length < 2 ? names[0] || '' : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);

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
 * Every scroll giving a kind some drink gives (said on the scroll, naming the drinks), and every
 * drink giving XP.
 */
export function drinkScrollFindings({ items = {}, effects = {} } = {}) {
    const out = [];
    const { drinks, scrolls } = carriers(items, effects);
    for (const scroll of scrolls) {
        for (const kind of scroll.kinds) {
            const sharing = drinks.filter(d => d.kinds.has(kind)).map(d => nameOf(d.def, d.id));
            if (!sharing.length) continue;
            out.push({
                entityType: 'Item', entityId: scroll.id, entityName: nameOf(scroll.def, scroll.id), field: 'effects', rule: SCROLL_RULE.SHARED,
                message: `is a scroll giving ${kindLabel(kind)}, as the drink${sharing.length === 1 ? '' : 's'} ${listText(sharing)} ${sharing.length === 1 ? 'does' : 'do'}. Drinks and scrolls never give the same effect: give one of them another effect.`
            });
        }
    }
    for (const drink of drinks) {
        const xp = XP_KINDS.filter(kind => drink.kinds.has(kind));
        if (!xp.length) continue;
        out.push({
            entityType: 'Item', entityId: drink.id, entityName: nameOf(drink.def, drink.id), field: 'effects', rule: SCROLL_RULE.XP_DRINK,
            message: `is a drink giving ${xp.map(kindLabel).join(' and ')}, and XP is a scroll's alone: give the drink a body effect (Speed, Yield, Double Loot, Preservation) and the XP to a scroll.`
        });
    }
    return out;
}
