// The guild's coins, and selling from the Bank

import { GameState } from '../../state/GameState.js';
import { EventBus } from '../core/EventBus.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import { stackWorth } from '../../config/registries/itemCoins.js';
import { InventoryManager } from './InventoryManager.js';
import { ItemRateTracker } from './ItemRateTracker.js';
import { COIN_ITEM_ID } from '../../config/registries/coinCosts.js';

/**
 * Coins are a whole number on the guild (`state.progress.coins`), not an item in the Bank. Selling
 * takes only the Bank's stack: worn copies stay worn, and a carried food, drink or potion reads the
 * Bank's count, so it shows empty until the Bank holds more.
 */

/** The guild's coins now. */
export function getCoins() {
    const n = Number(GameState.state?.progress?.coins);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** Add `amount` coins (a whole number above 0; anything else adds nothing) and announce the count. */
export function addCoins(amount) {
    const n = Math.floor(Number(amount) || 0);
    const progress = GameState.state?.progress;
    if (n <= 0 || !progress) return getCoins();
    progress.coins = getCoins() + n;
    ItemRateTracker.recordGain(COIN_ITEM_ID, n);
    EventBus.publish(ENGINE_EVENTS.COINS_UPDATED, { coins: progress.coins, added: n });
    return progress.coins;
}

/**
 * Take `amount` coins, all or nothing: true when paid (0 always is), false, taking nothing, when
 * the guild holds fewer. Announces the new count.
 */
export function spendCoins(amount) {
    const n = Math.max(0, Math.floor(Number(amount) || 0));
    const progress = GameState.state?.progress;
    if (n === 0) return true;
    if (!progress || getCoins() < n) return false;
    progress.coins = getCoins() - n;
    EventBus.publish(ENGINE_EVENTS.COINS_UPDATED, { coins: progress.coins, spent: n });
    return true;
}

/** What the Bank's stack of `itemId` would sell for: `{ count, coins }`. */
export function bankStackWorth(itemId) {
    const count = InventoryManager.getItemCount(itemId);
    return { count, coins: stackWorth(getItem(itemId), count) };
}

/** What the Bank's stacks of `itemIds` would sell for together: `{ stacks, count, coins }`. */
export function bankStacksWorth(itemIds) {
    let stacks = 0, count = 0, coins = 0;
    for (const id of new Set(itemIds || [])) {
        const worth = bankStackWorth(id);
        if (worth.count <= 0) continue;
        stacks++;
        count += worth.count;
        coins += worth.coins;
    }
    return { stacks, count, coins };
}

/**
 * The sale lines `[{ itemId, count }]` as the Bank can fill them: one line an item (a repeat adds
 * to its line), each count a whole number from 1 up to what the Bank holds; lines that come to
 * nothing drop out.
 */
function saleLines(lines) {
    const asked = new Map();
    for (const line of lines || []) {
        const n = Math.floor(Number(line?.count) || 0);
        if (!line?.itemId || n <= 0) continue;
        asked.set(line.itemId, (asked.get(line.itemId) || 0) + n);
    }
    const out = [];
    for (const [itemId, n] of asked) {
        const count = Math.min(n, InventoryManager.getItemCount(itemId));
        if (count > 0) out.push({ itemId, count });
    }
    return out;
}

/** What selling `lines` `[{ itemId, count }]` from the Bank would pay: `{ stacks, count, coins }`. */
export function bankSaleWorth(lines) {
    let stacks = 0, count = 0, coins = 0;
    for (const line of saleLines(lines)) {
        stacks++;
        count += line.count;
        coins += stackWorth(getItem(line.itemId), line.count);
    }
    return { stacks, count, coins };
}

/** Take `count` of `itemId` out of the Bank (at most what it holds); the coins they are worth, or null. */
function take(itemId, count) {
    const n = Math.min(Math.floor(Number(count) || 0), InventoryManager.getItemCount(itemId));
    if (n <= 0 || !InventoryManager.removeItem(itemId, n)) return null;
    return { count: n, coins: stackWorth(getItem(itemId), n) };
}

/**
 * Sell `lines` `[{ itemId, count }]` from the Bank, each at most what it holds, announced once:
 * `{ sold: { itemId, count }[], coins }`.
 */
export function sellFromBank(lines) {
    const sold = [];
    let coins = 0;
    InventoryManager.batch(() => {
        for (const line of saleLines(lines)) {
            const taken = take(line.itemId, line.count);
            if (!taken) continue;
            sold.push({ itemId: line.itemId, count: taken.count });
            coins += taken.coins;
        }
    });
    addCoins(coins);
    return { sold, coins };
}

/** Sell the Bank's whole stack of `itemId`: the coins it paid, or null when the Bank holds none. */
export function sellBankStack(itemId) {
    const { sold, coins } = sellFromBank([{ itemId, count: InventoryManager.getItemCount(itemId) }]);
    return sold.length ? coins : null;
}

/** Sell the Bank's whole stacks of `itemIds`, announced once: `{ sold: itemId[], coins }`. */
export function sellBankStacks(itemIds) {
    const lines = [...new Set(itemIds || [])].map(itemId => ({ itemId, count: InventoryManager.getItemCount(itemId) }));
    const { sold, coins } = sellFromBank(lines);
    return { sold: sold.map(line => line.itemId), coins };
}
