// A Shop Token's price by copy: bands of copies, each its own items, coins and coin step a copy
//
// ⚠️ THE CMS IMPORTS THIS FILE ACROSS THE PROJECT BOUNDARY (`cms/src/utils/constants.js`): the
// Token editor's Shop block and the audit read it. Pure; it imports only `coinCosts.js`.

import { coinsOf } from './registries/coinCosts.js';

/**
 * A Token sold at the Shop asks a price that rises with the copies of it standing in the current
 * place. The price is a list of bands, each covering the copies from its `from` up to the next
 * band's:
 *
 * - **The first band** (copies from 1) is the Shop block itself: `shop.price` (items), `shop.coins`
 *   and `shop.coinStep`. A Token with no other band asks this price for every copy, as it always
 *   has when `coinStep` is absent.
 * - **Each later band** is a line of `shop.bands: [{ from, price, coins, coinStep }]`: `from` the
 *   copy it starts at (a whole number of 2 or more), `price` its items `[{ itemId, quantity }]`,
 *   `coins` what its first copy asks, `coinStep` what each further copy in it adds.
 *
 * Copy `n` in a band from `f` asks the band's items and `coins + coinStep × (n − f)` coins. Items
 * do not step. A band that is not read (no whole `from` of 2 or more, or a `from` already taken) is
 * left out, and {@link shopBandFindings} says why.
 */

/** The first copy number a later band may start at. */
export const FIRST_LATER_BAND_FROM = 2;

const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

const itemsOf = (price) => (Array.isArray(price) ? price : []);

/** A later band's `from` as read: a whole number of 2 or more, else null. */
function fromOf(value) {
    const n = Number(value);
    return value !== '' && value !== null && Number.isInteger(n) && n >= FIRST_LATER_BAND_FROM ? n : null;
}

/**
 * A Shop block's bands as the game reads them, lowest `from` first: `[{ from, price, coins,
 * coinStep }]`, the first always from 1 (the block's own price). Empty when `shop` is no block.
 */
export function bandsOfShop(shop) {
    if (!isObject(shop)) return [];
    const out = [{ from: 1, price: itemsOf(shop.price), coins: coinsOf(shop.coins), coinStep: coinsOf(shop.coinStep) }];
    const later = Array.isArray(shop.bands) ? shop.bands : [];
    const taken = new Set([1]);
    for (const band of later) {
        if (!isObject(band)) continue;
        const from = fromOf(band.from);
        if (from == null || taken.has(from)) continue;
        taken.add(from);
        out.push({ from, price: itemsOf(band.price), coins: coinsOf(band.coins), coinStep: coinsOf(band.coinStep) });
    }
    return out.sort((a, b) => a.from - b.from);
}

/** A Token type's Shop bands ({@link bandsOfShop}). */
export function shopBandsOf(def) {
    return bandsOfShop(def?.shop);
}

/** The band copy `copy` (1 for the first) falls in, or null when the block has none. */
export function bandForCopy(shop, copy) {
    const bands = bandsOfShop(shop);
    const n = Math.max(1, Math.floor(Number(copy) || 1));
    let found = bands[0] || null;
    for (const band of bands) if (band.from <= n) found = band;
    return found;
}

/**
 * What copy `copy` asks as authored, before any Build Discount: `{ items, coins }`, items as the
 * band lists them. Null when `shop` is no block.
 */
export function shopPriceAtCopy(shop, copy) {
    const band = bandForCopy(shop, copy);
    if (!band) return null;
    const n = Math.max(1, Math.floor(Number(copy) || 1));
    return { items: band.price, coins: band.coins + band.coinStep * (n - band.from) };
}

/** Whether a Shop block's price changes with its copies: a coin step or a later band. */
export function priceRisesWithCopies(shop) {
    const bands = bandsOfShop(shop);
    return bands.length > 1 || bands.some(b => b.coinStep > 0);
}

/** Why a written amount is not a whole number of 0 or more, or null when it is (or is absent). */
function amountProblem(value, label) {
    if (value == null) return null;
    const n = Number(value);
    return value !== '' && Number.isInteger(n) && n >= 0 ? null : `its ${label} "${value}" is not a whole number of 0 or more, so it counts as 0`;
}

/**
 * Every problem with a Token's Shop bands: `{ path, message }` with `path` under `shop` (`coinStep`,
 * `bands[1].from`, ...). The item lines themselves are the lifecycle audit's to check, as the first
 * band's are.
 */
export function shopBandFindings(shop) {
    if (!isObject(shop)) return [];
    const out = [];
    const step = amountProblem(shop.coinStep, 'coin step');
    if (step) out.push({ path: 'coinStep', message: step });
    if (shop.bands === undefined) return out;
    if (!Array.isArray(shop.bands)) {
        out.push({ path: 'bands', message: 'its price bands are not a list, so only its first price is asked' });
        return out;
    }
    const taken = new Set([1]);
    shop.bands.forEach((band, i) => {
        const at = `bands[${i}]`;
        if (!isObject(band)) { out.push({ path: at, message: `price band ${i + 1} is not a band, so it is left out` }); return; }
        const from = fromOf(band.from);
        if (from == null) {
            out.push({ path: `${at}.from`, message: `price band ${i + 1} starts at copy "${band.from ?? ''}", which is not a whole number of ${FIRST_LATER_BAND_FROM} or more, so it is left out` });
        } else if (taken.has(from)) {
            out.push({ path: `${at}.from`, message: `price band ${i + 1} starts at copy ${from}, as an earlier band does, so it is left out` });
        } else {
            taken.add(from);
        }
        if (band.price !== undefined && !Array.isArray(band.price)) {
            out.push({ path: `${at}.price`, message: `price band ${i + 1}'s items are not a list, so it asks none` });
        }
        const coins = amountProblem(band.coins, `band ${i + 1} coins`);
        if (coins) out.push({ path: `${at}.coins`, message: coins });
        const bandStep = amountProblem(band.coinStep, `band ${i + 1} coin step`);
        if (bandStep) out.push({ path: `${at}.coinStep`, message: bandStep });
    });
    return out;
}
