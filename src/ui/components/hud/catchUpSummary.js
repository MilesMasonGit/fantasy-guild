import { getItem } from '../../../config/registries/itemRegistry.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { getRecipe } from '../../../config/registries/recipePoolRegistry.js';
import { effectName } from '../../../config/registries/effectRegistry.js';
import { effectTitle } from '../../../systems/effects/effectLibrary.js';
import { COIN_ITEM_ID } from '../../../config/registries/coinCosts.js';
import { CATCH_UP } from '../../../config/loopConstants.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as EventTokens from '../../../systems/board/EventTokens.js';
import { countdownText, elapsedText, lengthText, copiesText } from '../../../utils/Formatters.js';
import { t } from '../../../i18n/index.js';

const MINUTE = 60 * 1000;

/** A readable name for an id nothing names (`enemy_wolf` → `Wolf`). */
function fallbackName(id) {
    const words = String(id || '').replace(/^(item|enemy|token)_/, '').split('_').filter(Boolean);
    return words.map(w => w[0].toUpperCase() + w.slice(1)).join(' ') || String(id);
}

const itemName = (id) => getItem(id)?.name || fallbackName(id);
const tokenName = (id) => getTokenType(id)?.name || fallbackName(id);

/** A mastery step's row: the kind's picture is its Token's, or for a crop its first output's. */
function masteryRow({ kind, kindName, level, effectId, scale }) {
    return {
        kind,
        spriteId: getTokenType(kind) ? kind : (getRecipe(kind)?.outputs?.[0]?.itemId || kind),
        name: t('science.stepReachedPlain', { kind: kindName || kind, level: Math.max(1, Math.floor(level) || 1) }),
        buff: effectId ? effectTitle(effectName(effectId), scale ?? 1) : null
    };
}

/** `{ id: n }` → rows biggest first, then by name; zero and negative amounts are left out. */
function rows(amounts, nameOf, key) {
    return Object.entries(amounts || {})
        .filter(([, n]) => n > 0)
        .map(([id, n]) => ({ [key]: id, name: nameOf(id), count: n }))
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/**
 * What the Bank paid out, per item: the announced amounts, raised to the Bank's own loss
 * (`net`) where that is more, since two Bank paths announce no amounts.
 */
function bankSpent(counted, net) {
    const out = { ...(counted || {}) };
    for (const [id, diff] of Object.entries(net || {})) {
        if (-diff > (out[id] || 0)) out[id] = -diff;
    }
    return out;
}

/**
 * Every item that changed, once each: `{ itemId, name, net, gained, spent, onMat }`, from a
 * catch-up's `summary.items` (`CatchUp.js`).
 *
 * `net` is how much more (or less) of it the player has, the Bank and the mat together: the
 * Bank's own before/after difference (`items.net`) plus the loot lying on the mat's
 * (`items.floor`). Loot that lay on the mat before and was carried to the Bank while away
 * counts once: the Bank's gain and the mat's loss cancel.
 *
 * `gained` and `spent` are the hover's two halves, and always `gained − spent = net`: the
 * announced gains (less what only moved from the mat to the Bank) or what the totals say came
 * in, whichever is more; spent is the rest. `onMat` is how many more lie on the mat than before
 * (with auto-collect off, most of a long absence's production).
 *
 * Coins (`COIN_ITEM_ID`, the guild's count rather than a Bank stack) are the top line whatever
 * their size, and none when they did not change. Then gains first, biggest first; then losses, biggest first; an item gained and spent evenly last.
 */
export function itemChanges(items = {}) {
    const net = items.net || {};
    const floor = items.floor || {};
    const counted = items.gained || {};
    const paid = bankSpent(items.spent, net);
    const ids = new Set([...Object.keys(net), ...Object.keys(floor), ...Object.keys(counted), ...Object.keys(paid)]);
    const out = [];
    for (const itemId of ids) {
        const total = (net[itemId] || 0) + (floor[itemId] || 0);
        const movedOff = Math.min(0, floor[itemId] || 0);
        const gained = Math.max(0, (counted[itemId] || 0) + movedOff, total + Math.max(0, paid[itemId] || 0));
        const spent = gained - total;
        if (!gained && !spent) continue;
        if (itemId === COIN_ITEM_ID && !total) continue;
        out.push({ itemId, name: itemName(itemId), net: total, gained, spent, onMat: Math.max(0, floor[itemId] || 0) });
    }
    const rank = (r) => (r.net > 0 ? 0 : r.net < 0 ? 1 : 2);
    const top = (r) => (r.itemId === COIN_ITEM_ID ? 0 : 1);
    return out.sort((a, b) => top(a) - top(b) || rank(a) - rank(b) || Math.abs(b.net) - Math.abs(a.net) || a.name.localeCompare(b.name));
}

/**
 * The event Tokens on the mat now and how long until each leaves (`EventTokens.leavesInMs`, null
 * only for a Token that is no event). A seam for tests.
 */
export const LIVE_EVENTS = Object.freeze({
    standing: () => BoardState.tokens().filter(EventTokens.isEventToken),
    leavesInMs: (instanceId) => {
        const instance = BoardState.getTokenById(instanceId);
        return instance ? EventTokens.leavesInMs(instance) : null;
    }
});

/**
 * The return report's events, one row per kind of event (its Token type), in the order each kind
 * first came, any that stood through the whole time away first: `{ key, typeId, name, count,
 * expired, demolished, here, countText, leavesInMs, leavesText }`. `countText` is the row's line:
 * for one event its word (Expired, Demolished, Still here) or, still here with its clock running,
 * how long it has left; for several, `×3 · 2 expired · 1 still here`, with `leavesText` the
 * soonest of those still here to leave.
 */
function eventRows(summaryEvents, live) {
    const seen = new Set(summaryEvents.map(e => e.instanceId));
    const before = live.standing()
        .filter(instance => !seen.has(instance.id))
        .map(instance => ({
            instanceId: instance.id, typeId: instance.typeId,
            name: EventTokens.eventOf(instance)?.name, ended: null
        }));
    const kinds = new Map();
    for (const e of [...before, ...summaryEvents]) {
        const key = e.typeId || e.name || e.instanceId;
        if (!kinds.has(key)) {
            kinds.set(key, {
                key, typeId: e.typeId, name: e.name || tokenName(e.typeId),
                count: 0, expired: 0, demolished: 0, here: 0, leavesInMs: null, word: null
            });
        }
        const row = kinds.get(key);
        row.count++;
        if (!e.ended) {
            row.here++;
            const ms = live.leavesInMs(e.instanceId);
            if (ms != null && (row.leavesInMs == null || ms < row.leavesInMs)) row.leavesInMs = ms;
            row.word = t('catchUp.news.eventState.here');
        } else if (e.ended === EventTokens.ENDED.DEMOLISHED) {
            row.demolished++;
            row.word = EventTokens.endedWord(e.ended);
        } else {
            row.expired++;
            row.word = EventTokens.endedWord(e.ended);
        }
    }
    return [...kinds.values()].map(({ word, ...row }) => {
        const leavesText = row.leavesInMs == null ? null : t('catchUp.news.leavesIn', { time: countdownText(row.leavesInMs) });
        const countText = row.count === 1
            ? leavesText || word
            : [
                copiesText(row.count),
                row.expired ? EventTokens.endedCountText(EventTokens.ENDED.TIME_UP, row.expired) : null,
                row.demolished ? EventTokens.endedCountText(EventTokens.ENDED.DEMOLISHED, row.demolished) : null,
                row.here ? t('catchUp.news.eventState.hereCount', { n: row.here }) : null
            ].filter(Boolean).join(' · ');
        return { ...row, countText, leavesText };
    });
}

/**
 * The "While you were away" panel's content, from a catch-up's result (`CatchUp.run`), in two
 * columns. `items` is the left one (`itemChanges`). The right one is the news, in this order:
 * `knockouts` (the defeats), `events`, `broken`, `bankFull`, `stackFull`, `recipes`, `finds`, `levelUps`, `mastery`, `depleted`, `kills`. Every list is
 * empty when there is nothing to say, so the panel can leave that section out; `hasNews` says
 * whether the right column has anything at all. The news the banners and stubs also get once it
 * closes (`summary.news`) are the knock-outs, `bankFull`, `stackFull`, `recipes`, `finds` and `mastery`.
 */
export function summaryView(result, live = LIVE_EVENTS) {
    const summary = result?.summary || {};
    const levelUps = new Map();
    for (const row of summary.levelUps || []) {
        if (!(row.to > row.from)) continue;
        if (!levelUps.has(row.heroId)) levelUps.set(row.heroId, { heroId: row.heroId, heroName: row.heroName, skills: [] });
        levelUps.get(row.heroId).skills.push({ skillId: row.skillId, skillName: row.skillName, from: row.from, to: row.to });
    }
    const news = summary.news || {};
    // The news hears what each knock-out cost; a catch-up without it still counts them.
    const knockouts = (news.knockouts?.length ? news.knockouts : summary.wounded || [])
        .filter(w => w.times > 0)
        .map(w => ({ heroId: w.heroId, heroName: w.heroName, times: w.times, fled: w.fled || 0, lost: w.lost || [] }));
    const view = {
        awayText: elapsedText(result?.awayMs),
        droppedText: result?.droppedMs >= MINUTE
            ? `${elapsedText(result.droppedMs)} past the ${lengthText(CATCH_UP.CAP_MS)} limit was skipped.`
            : null,
        items: itemChanges(summary.items),
        /** Heroes knocked out: `{ heroId, heroName, times, fled, lost }`, `lost` the gear it cost, `fled` how often Valiant let them flee. */
        knockouts,
        /** Tools and weapons that broke, each stopping its hero: `{ key, heroId, heroName, itemId, name, times }`. */
        broken: (summary.broken || []).map(b => ({
            key: `${b.heroId}|${b.itemId}`, heroId: b.heroId, heroName: b.heroName, itemId: b.itemId, name: itemName(b.itemId), times: b.times || 1
        })),
        /** Items a full Bank refused: they wait on the mat. */
        bankFull: (news.bankFull || []).map(itemId => ({ itemId, name: itemName(itemId) })),
        /** Items whose stack in the Bank is at its limit: they wait on the mat too. */
        stackFull: (news.stackFull || []).map(itemId => ({ itemId, name: itemName(itemId) })),
        /** Recipes unlocked, one row each in the order unlocked: `{ key, heroId, heroName, recipeId, name, itemId }`. */
        recipes: (news.recipes || []).flatMap(row => (row.recipes || []).map(r => ({
            key: `${row.heroId}|${r.id}`, heroId: row.heroId, heroName: row.heroName, recipeId: r.id, name: r.name, itemId: r.itemId
        }))),
        /** Items found for the first time, in the order found, with how many came in. */
        finds: (news.finds || []).map(f => ({ itemId: f.itemId, name: itemName(f.itemId), count: f.count })),
        levelUps: [...levelUps.values()],
        /** Science mastery steps reached, one row a kind at its highest: `{ kind, spriteId, name, buff }`. */
        mastery: (news.mastery || []).map(masteryRow),
        depleted: rows(summary.depleted?.byType, tokenName, 'typeId'),
        /** The fights: each enemy beaten, with how many times. */
        kills: rows(summary.fightsWon?.byEnemy, tokenName, 'enemyId'),
        /** Events that landed or left while away, and those still on the mat, one row per kind (`eventRows`). */
        events: eventRows(summary.events || [], live)
    };
    view.hasNews = ['knockouts', 'events', 'broken', 'bankFull', 'stackFull', 'recipes', 'finds', 'levelUps', 'mastery', 'depleted', 'kills'].some(k => view[k].length > 0);
    return view;
}

/** The loading bar's title: `Catching up on 3h 12m away`. */
export function catchUpTitle(awayMs) {
    return `Catching up on ${elapsedText(awayMs)} away`;
}
