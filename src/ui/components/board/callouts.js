/**
 * Callouts: the quick speech-bubble popups the mat says things in. One style for every kind
 * (a spawn, an effect firing, a refused drop, a demolition), each appearing over the thing it is about and
 * gone by itself. Pure, so the rules are tested without a screen.
 */

import { EFFECTS } from '../../../config/registries/effectRegistry.js';
import { t } from '../../../i18n/index.js';

/** How long one callout lives, in ms. ⚠️ Must match `callout-pop`'s duration in `components.css`. */
export const CALLOUT_MS = 2200;

/** Callouts over one Token at once; the oldest give way. */
export const MAX_PER_ANCHOR = 3;

/** Callouts on the whole mat at once, so a busy mat cannot pile up DOM. */
export const MAX_TOTAL = 24;

/** The words for each kind. */
export const calloutText = {
    spawned: (name) => t('callouts.spawned', { name }),
    demolished: (name) => t('callouts.demolished', { name }),
    // A Token that ran out of charges and left the mat, said where it stood: "Oak Forest used up".
    usedUp: (name) => t('messages.usedUp', { token: name }),
    // A Foundation handed back to the Shop: what came back, "Refunded 20 Oak Wood, 5 Stone".
    refunded: (lines) => (lines.length ? t('callouts.refunded', { lines: lines.join(', ') }) : t('callouts.refundedNone')),
    effect: (title) => title,
    // Over a Token a hero would work but holds no tool for: "Needs Pickaxe".
    needsTool: (tool) => t('callouts.needsTool', { tool }),
    // Over a Token stopped for want of an item: "Needs Oak Seedling". A hero stopped so says it
    // in a waiting bubble in the same words (`heroNeeds.js`).
    needsInput: (item) => t('messages.needs', { item }),
    // A Token run dry and resting, said over it: "Copper Vein exhausted".
    exhausted: (name) => t('messages.exhausted', { token: name }),
    // A Token that has just become another, said over it: its new name, or "Sawmill built".
    became: (name, cause) => t(cause === 'build' ? 'messages.built' : 'messages.became', { token: name }),
    // A status landing on a fighter, over their bar: "Venom!".
    statusLands: (statusId) => t('fight.float.lands', { status: EFFECTS[statusId]?.name || statusId }),
    // A theft, over the camp robbed: "Stole 2 Wheat, 1 Milk from Cow Pasture", or the catch over its guard.
    stole: (items, camp) => (items.length ? t('crime.stole', { items: items.join(', '), camp }) : t('crime.stoleNothing', { camp })),
    caught: (camp) => t('crime.caught', { camp }),
    // A Laboratory's study, over the Token studied: "+3 Oak mastery".
    studied: (xp, kind) => t('science.studied', { xp, kind }),
    // A Summoned worker gone at no charges, said where it stood: "Summoned Small Slime is spent".
    summonSpent: (name) => t('messages.summonSpent', { name })
};

/** Whether a fired effect's title names a status: in a fight its landing is said over whoever it lands on instead. */
export function namesStatus(title) {
    return Object.values(EFFECTS).some(e => e?.status && e.name && (title === e.name || title.startsWith(`${e.name} `)));
}

/**
 * How long a Token waits before saying "Needs Pickaxe" again. A flag with nothing else to do looks
 * again every second, and each look is a reason to say it; once in this long reminds the player
 * without a bubble that never goes away.
 */
export const TOOL_CALLOUT_GAP_MS = 8000;

/** How long a Stump waits before saying "Needs Oak Seedling" again: the same reminder as the tool's. */
export const INPUT_CALLOUT_GAP_MS = TOOL_CALLOUT_GAP_MS;

/** Whether a reminder last said at `lastAt` (or never: null) may be said again at `now`. */
export function dueAgain(lastAt, now, gapMs = TOOL_CALLOUT_GAP_MS) {
    return lastAt == null || now - lastAt >= gapMs;
}

/** Where a callout is said: over a Token (by id), or over a bare mat point. */
export function anchorKeyOf({ anchorId = null, x, y }) {
    return anchorId ? `t:${anchorId}` : `p:${Math.round(x)}_${Math.round(y)}`;
}

/**
 * Add a callout, oldest first. Past `MAX_PER_ANCHOR` over one anchor the oldest of that anchor
 * goes; past `MAX_TOTAL` the oldest overall.
 * @param {{id: number, key: string}[]} list
 * @returns a new list; the input is untouched
 */
export function addCallout(list, entry) {
    let next = [...list, entry];
    const same = next.filter(c => c.key === entry.key);
    if (same.length > MAX_PER_ANCHOR) {
        const drop = new Set(same.slice(0, same.length - MAX_PER_ANCHOR).map(c => c.id));
        next = next.filter(c => !drop.has(c.id));
    }
    return next.length > MAX_TOTAL ? next.slice(next.length - MAX_TOTAL) : next;
}
