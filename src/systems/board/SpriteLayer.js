// loot sprites

import { GameState } from '../../state/GameState.js';
import { createEmptyBoard } from '../../state/StateSchema.js';
import { EventBus } from '../core/EventBus.js';
import { SettingsManager } from '../core/SettingsManager.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import { addCoins } from '../inventory/Coins.js';
import { BOARD_EVENTS } from './boardEvents.js';
import { TOKEN_PX, MAT_STEP_U } from '../../config/matGeometry.js';
import { matW, matH } from '../../config/matGeometry.js';
import { getItem } from '../../config/registries/itemRegistry.js';
import * as BoardState from './BoardState.js';
import { taskRingOf, oneHeroReachOf } from './jobArea.js';
import { ItemRateTracker } from '../inventory/ItemRateTracker.js';
import { logger } from '../../utils/Logger.js';
import { warnMissingContent } from '../../utils/missingContent.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import * as GameClock from '../core/GameClock.js';

/**
 * SpriteLayer: loose item loot floating above the mat. Sprites are not banked until collected.
 * 1. Loot presentation: items pop out on an arc and settle beside their source, and are collected
 * by hovering over them.
 * 2. ⚠️ Overflow storage: nothing is ever lost to a full Bank. When there is no slot, the item
 * stays on the mat until the player makes room, so a full Bank announces itself visibly, as litter
 * piling up, rather than through an error message.
 *
 * Only items: a Token a recipe makes stands on the mat beside its station
 * (`Placement.placeProduct`).
 *
 * ⚠️ Sprites are PERSISTED, unlike every other piece of board runtime state. Cycle timers are
 * deliberately not saved, but loot sitting on the floor because the Bank was full cannot evaporate
 * on reload.
 *
 * Collection confers no mechanical advantage: manual and automatic pickup are identical in outcome,
 * and nothing here may ever pay a bonus for collecting by hand.
 */

/** The piles that pay the guild's coins when collected: the coin item (`coinCosts.COIN_ITEM_ID`) and older names for it. */
const COIN_REFS = new Set(['item_coins', 'item_coin', 'coins', 'coin']);

/** Same-type sprites merge into counted stacks after this long. */
const MERGE_GRACE_MS = 1100;

/** Guards the collect → bank → overflow → collect loop. */
let collecting = false;

/**
 * Items the player has been told the Bank refused (`BANK_FULL`). A full Bank refuses the same pile
 * on every sweep, so each item is said once, until the Bank takes some of it again.
 */
const refusedSaid = new Set();

/**
 * Say the Bank refused an item, and why (`InventoryManager.refusalOf`): `'slots'`, no slot for a
 * new kind, or `'stack'`, the item's stack is at its limit while slots may be free.
 */
function sayBankFull(itemId, reason) {
    if (!itemId || !reason || refusedSaid.has(itemId)) return;
    refusedSaid.add(itemId);
    EventBus.publish(ENGINE_EVENTS.BANK_FULL, { itemId, reason });
}

/**
 * Sweep batching.
 *
 * A sweep is one player-visible event, the floor tidying itself, not forty. While `sweepDepth > 0`,
 * `collectSprite` records that the floor changed instead of announcing it, and the sweep publishes
 * once at the end. The Bank's news is held the same way (`InventoryManager.batch`): one
 * `inventory_updated` per item, after the last pile.
 *
 * ⚠️ `board:sprite_collected` is NOT batched and must not be: it is per-sprite by design (it
 * carries the position the particle flies from, and Limes's lessons count it). Only
 * `board:sprites_changed`, which just means re-read the floor, collapses here.
 */
let sweepDepth = 0;
let sweepDirty = false;

/**
 * Say the sprite layer changed, now or once at the end of the sweep.
 *
 * ⚠️ Call this only when something actually changed. A full Bank with litter on the floor is the
 * designed steady state, so announcing on the refused-collection path would republish on every
 * sweep forever having changed nothing.
 */
function announceSpriteChange() {
    if (sweepDepth > 0) {
        sweepDirty = true;
        return;
    }
    EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, {});
}

/**
 * Run `fn` as one sweep: every collection inside it announces once, at the end,
 * and only if something moved.
 */
function asSweep(fn) {
    sweepDepth++;
    try {
        return InventoryManager.batch(fn);
    } finally {
        sweepDepth--;
        if (sweepDepth === 0 && sweepDirty) {
            sweepDirty = false;
            EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, {});
        }
    }
}

let autoCollectTimer = 0;
let initialized = false;

/**
 * The live sprite list, created if a save predates it.
 *
 * ⚠️ Builds the same board shape everything else does; a private shape would drop the other board
 * fields.
 */
function sprites() {
    const state = GameState.state;
    if (!state) return null;
    if (!state.board) state.board = createEmptyBoard();
    if (!Array.isArray(state.board.sprites)) state.board.sprites = [];
    return state.board.sprites;
}

/** Every sprite currently on the board. */
export function getSprites() {
    return sprites() || [];
}

/**
 * Clamp a position to the mat so nothing lands off the edge. The size is read per call, because the
 * mat can be resized while the game runs.
 */
const clampX = (v) => Math.max(TOKEN_PX * 0.25, Math.min(matW() - TOKEN_PX * 0.25, v));
const clampY = (v) => Math.max(TOKEN_PX * 0.25, Math.min(matH() - TOKEN_PX * 0.25, v));

/**
 * Max distance (in mat units) between a drop's source and an existing stack of its item for the two
 * to merge (2¼ mat steps, 360 u). A wide job's own edge can reach past it: see `mergeReachOf`.
 */
const MAX_STACK_MERGE_DISTANCE_PX = 2.25 * MAT_STEP_U;

/** How far from its stack a merging drop lands before it slides in, at most. */
const MERGE_LANDING_MAX_PX = 48;

/**
 * Mat units per art pixel the engine measures a job's area at: the board's natural scale, as the
 * mat draws it at a fit of 1 (`TOKEN_SCALE` in the UI). The drawn area's pad follows the window's
 * fit, a few units either way.
 */
const LANDING_ART_SCALE = 2;

/**
 * Where a sprite comes from, as a mat point. A source is one of:
 * - a Token instance id (string): that Token's centre, while it is on the mat;
 * - `{ centre: { x, y } }`: a mat point, e.g. where a Token that has just left stood;
 * - `{ x, y, width?, height? }`: a box's top-left corner.
 */
export function sourcePoint(source) {
    if (source == null) return null;
    if (typeof source === 'string') {
        const instance = BoardState.getTokenById(source);
        return instance && Number.isFinite(instance.x) && Number.isFinite(instance.y)
            ? { x: instance.x, y: instance.y }
            : null;
    }
    if (typeof source !== 'object') return null;
    if (source.centre && Number.isFinite(source.centre.x) && Number.isFinite(source.centre.y)) {
        return { x: source.centre.x, y: source.centre.y };
    }
    if (typeof source.x === 'number' && typeof source.y === 'number') {
        return {
            x: source.x + (source.width != null ? source.width / 2 : TOKEN_PX / 2),
            y: source.y + (source.height != null ? source.height / 2 : TOKEN_PX / 2)
        };
    }
    return null;
}

/**
 * Where a drop from `source` really comes from: a Token whose hero works it from beside another (a
 * Hideout's thief at the camp it robs, `BoardState.workSiteOf`) drops there; any other source is
 * itself.
 */
function landingSiteOf(source) {
    if (typeof source !== 'string') return source;
    // One hero works a Token, so its claim's hero is the one to ask.
    const heroId = BoardState.heroOfInstance(source);
    const site = heroId && BoardState.workTokenOf(heroId) === source ? BoardState.workSiteOf(heroId) : null;
    return site || source;
}

/**
 * The ground a drop lands round, `{ x, y, r }` in mat units, or null for a source with no point.
 * A Token being worked: its job's area (`jobArea.taskRingOf`), round it and every hero standing at
 * it (where its work is done, {@link landingSiteOf}: a Hideout's loot lands round the camp robbed). A
 * Token nobody works, a fight's Token whose hero has gone, or any other source point: a circle round
 * that point as wide as a one-hero job's area round it would be.
 */
export function landingAreaOf(source) {
    return landingAreaAt(landingSiteOf(source));
}

function landingAreaAt(source) {
    const pos = sourcePoint(source);
    if (!pos) return null;
    const token = typeof source === 'string' ? BoardState.getTokenById(source) : null;
    if (token) {
        const heroes = [];
        for (const [heroId, body] of BoardState.heroBodies()) {
            if (!body || body.moving || !Number.isFinite(body.x) || !Number.isFinite(body.y)) continue;
            if (BoardState.workSiteOf(heroId) === token.id) heroes.push({ x: body.x, y: body.y });
        }
        if (heroes.length) {
            const { x, y, r } = taskRingOf(token, heroes, LANDING_ART_SCALE);
            return { x, y, r };
        }
    }
    return { x: pos.x, y: pos.y, r: oneHeroReachOf(token?.typeId, LANDING_ART_SCALE) };
}

/**
 * How far from its source a drop looks for a stack of its item to join: at least
 * {@link MAX_STACK_MERGE_DISTANCE_PX}, and always far enough to reach any stack on its own area's
 * edge, so a busy job's drops still pile up together.
 */
function mergeReachOf(sourcePos, area) {
    if (!sourcePos || !area) return MAX_STACK_MERGE_DISTANCE_PX;
    const far = Math.hypot(area.x - sourcePos.x, area.y - sourcePos.y) + area.r + MERGE_LANDING_MAX_PX;
    return Math.max(MAX_STACK_MERGE_DISTANCE_PX, far);
}

/**
 * Where a sprite lands, and where it flies from (`fromX`/`fromY`, which is what makes the arc
 * possible):
 * - joining `existingTarget`, a stack of its item: close beside that stack;
 * - with a source: on the edge of its landing area (`landingAreaOf`), in a random direction,
 * clamped onto the mat;
 * - with no source (the overflow case): anywhere on the mat, appearing in place.
 */
function scatterFrom(sourcePos, area, existingTarget = null) {
    if (existingTarget) {
        const fx = sourcePos ? sourcePos.x : existingTarget.x;
        const fy = sourcePos ? sourcePos.y : existingTarget.y;
        const offsetAngle = Math.random() * Math.PI * 2;
        const offsetDistance = 24 + Math.random() * (MERGE_LANDING_MAX_PX - 24);
        return {
            x: clampX(existingTarget.x + Math.cos(offsetAngle) * offsetDistance),
            y: clampY(existingTarget.y + Math.sin(offsetAngle) * offsetDistance),
            fromX: fx,
            fromY: fy
        };
    }

    if (!sourcePos || !area) {
        const x = clampX(Math.random() * matW());
        const y = clampY(Math.random() * matH());
        return { x, y, fromX: x, fromY: y };
    }

    const angle = Math.random() * Math.PI * 2;
    // ⚠️ Every landing draws two numbers, as it did when the distance was random too: the seeded
    // runs (tests, the bench's work check) keep every later roll where it was.
    Math.random();

    return {
        x: clampX(area.x + Math.cos(angle) * area.r),
        y: clampY(area.y + Math.sin(angle) * area.r),
        fromX: sourcePos.x,
        fromY: sourcePos.y
    };
}

let idCounter = 0;
const nextId = () => `sprite_${Date.now().toString(36)}_${++idCounter}`;
const absorptionTimers = new Map();

/**
 * Absorb a lingering sprite into its parent stack.
 *
 * @param {string} spriteId
 */
export function absorbSprite(spriteId) {
    const list = sprites();
    if (!list) return;
    const index = list.findIndex(s => s.id === spriteId);
    if (index === -1) return;
    const sprite = list[index];
    if (!sprite.targetStackId) return;

    const parent = list.find(s => s.id === sprite.targetStackId);
    if (parent) {
        parent.quantity += sprite.quantity;
        list.splice(index, 1);
        EventBus.publish(BOARD_EVENTS.SPRITE_ABSORBED, {
            parentId: parent.id,
            absorbedId: sprite.id,
            quantity: sprite.quantity
        });
        EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, {});
    } else {
        delete sprite.targetStackId;
        delete sprite.absorbAt;
        EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, {});
    }
}

function scheduleAbsorption(spriteId, delayMs) {
    // In a catch-up this real-time timer would fire an hour of game time late; `tick` absorbs on
    // the game clock instead.
    if (typeof window === 'undefined' || GameClock.isCatchingUp()) return;
    if (absorptionTimers.has(spriteId)) {
        clearTimeout(absorptionTimers.get(spriteId));
    }
    const timer = setTimeout(() => {
        absorptionTimers.delete(spriteId);
        absorbSprite(spriteId);
    }, delayMs);
    absorptionTimers.set(spriteId, timer);
}

/**
 * Drop a sprite onto the board.
 *
 * Same-type sprites within about two mat steps merge into nearby stacks after lingering, sliding in
 * smoothly. Sprites further away establish their own separate stacks.
 *
 * @param {'item'} kind only `'item'`: any other kind is refused
 * @param {string} refId item id
 * @param {number} quantity
 * @param {string|object|null} source where it came from: a Token instance id, `{ centre: {x, y} }`
 * or a box (see `sourcePoint`), or null for overflow
 */
export function addSprite(kind, refId, quantity = 1, source = null) {
    const list = sprites();
    if (!list || !refId || quantity <= 0) return null;
    if (kind !== 'item') {
        logger.warn('SpriteLayer', `Refused a ${kind} sprite for ${refId}: only items drop as loot`);
        return null;
    }

    // The sprite is still created (warn-only): a nameless thing on the board is better than loot
    // silently evaporating. But an id nothing answers to draws no artwork and no name, so it reads
    // as a glitch rather than as content that needs re-pointing.
    if (!getItem(refId)) {
        warnMissingContent('SpriteLayer', 'item', refId,
            'the loot that just dropped has no name or artwork to show');
    }

    // A coin pile is counted when it pays (`Coins.addCoins`), with sales and refunds.
    if (!COIN_REFS.has(refId)) ItemRateTracker.recordGain(refId, quantity);
    const from = landingSiteOf(source);
    const sourcePos = sourcePoint(from);
    const area = landingAreaAt(from);
    const mergeReach = mergeReachOf(sourcePos, area);

    // Find primary stacks of the same item
    let targetExisting = null;
    const candidates = list.filter(s =>
        s.kind === 'item' && s.refId === refId && !s.targetStackId
    );

    if (candidates.length > 0) {
        if (sourcePos) {
            let closest = null;
            let closestDist = Infinity;
            for (const cand of candidates) {
                const dist = Math.hypot(cand.x - sourcePos.x, cand.y - sourcePos.y);
                if (dist <= mergeReach && dist < closestDist) {
                    closest = cand;
                    closestDist = dist;
                }
            }
            targetExisting = closest;
        } else {
            targetExisting = candidates[0];
        }
    }

    const { x, y, fromX, fromY } = scatterFrom(sourcePos, area, targetExisting);
    const sprite = {
        id: nextId(),
        kind,
        refId,
        quantity,
        x,
        y,
        fromX,
        fromY,
        targetStackId: targetExisting ? targetExisting.id : null,
        absorbAt: targetExisting ? GameClock.now() + MERGE_GRACE_MS : null,
        usesRemaining: null,
        bornAt: GameClock.now()
    };
    list.push(sprite);

    if (targetExisting) {
        scheduleAbsorption(sprite.id, MERGE_GRACE_MS);
    }

    EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, { spriteId: sprite.id });
    return sprite;
}

/** Remove a sprite by id, returning it. */
function takeSprite(id) {
    const list = sprites();
    if (!list) return null;
    const index = list.findIndex(s => s.id === id);
    if (index === -1) return null;

    if (absorptionTimers.has(id)) {
        clearTimeout(absorptionTimers.get(id));
        absorptionTimers.delete(id);
    }

    // If taking a parent stack, any child targeting it becomes independent
    for (const s of list) {
        if (s.targetStackId === id) {
            delete s.targetStackId;
            delete s.absorbAt;
        }
    }

    return list.splice(index, 1)[0];
}

/**
 * Tell the UI a sprite was actually taken, and from where. Position travels with the event because
 * the sprite is gone by the time anything can look it up: the particle has to know where it flew
 * from, and `x`/`y` are board coordinates the overlay converts to the screen.
 */
function announceCollected(sprite, destination = null, extra = {}) {
    EventBus.publish(BOARD_EVENTS.SPRITE_COLLECTED, {
        kind: sprite.kind,
        refId: sprite.refId,
        quantity: sprite.quantity,
        x: sprite.x,
        y: sprite.y,
        destination,
        ...extra
    });
}

/**
 * Collect one item sprite into the Bank.
 *
 * ⚠️ Collection can fail, and failing is not an error. Auto-collect cannot collect into a full
 * Bank, so sprites pile up once the player hits their slot cap. That accumulation is the signal:
 * leave the sprite where it is.
 *
 * ⚠️ A refusal announces nothing. Every path that changes the floor sets `changed`; the ones that
 * leave it alone do not. The two announcing publishes are collapsed into `announceSpriteChange` so
 * a sweep can hold them to one round.
 * @returns {boolean} whether it was taken off the board
 */
export function collectSprite(id) {
    const sprite = getSprites().find(s => s.id === id);
    if (!sprite) return false;

    collecting = true;
    let changed = false;
    try {
        if (sprite.kind === 'item' || sprite.kind === 'gold' || sprite.kind === 'currency') {
            if (COIN_REFS.has(sprite.refId) || sprite.kind === 'gold' || sprite.kind === 'currency') {
                // A coin pile pays the guild's coins, never the Bank: coins are a number on the
                // guild (`inventory/Coins.js`), so a pile is always swept, whatever the Bank holds.
                // A pile from before gold left pays the same.
                takeSprite(id);
                addCoins(sprite.quantity || 1);
                announceCollected(sprite, 'bank');
                changed = true;
                return true;
            }

            const added = InventoryManager.addItem(sprite.refId, sprite.quantity);
            if (added <= 0) {                           // Bank full — it stays put
                // An item with no definition is refused too, but not for want of room.
                if (getItem(sprite.refId)) sayBankFull(sprite.refId, InventoryManager.refusalOf(sprite.refId));
                return false;
            }
            refusedSaid.delete(sprite.refId);
            if (added < sprite.quantity) {
                // A partial fit: the banked part flies and counts as collected; the rest waits.
                sprite.quantity -= added;
                announceCollected({ ...sprite, quantity: added }, 'bank');
                sayBankFull(sprite.refId, InventoryManager.refusalOf(sprite.refId));
                changed = true;
                return false;
            }
            takeSprite(id);
            announceCollected(sprite, 'bank');
            changed = true;
            return true;
        }

        return false;
    } finally {
        collecting = false;
        if (changed) announceSpriteChange();
    }
}

/**
 * Why a sweep can skip this pile, or null: the Bank would certainly refuse it. An item pile whose
 * item the Bank has no slot for, or whose stack is at its limit (`InventoryManager.refusalOf`, the
 * very tests `addItem` refuses by), is refused by {@link collectSprite} with nothing changed and
 * nothing announced, so skipping it is exact. Coins (always swept) and items with no definition
 * (which `addItem` reports) are never skipped. Read live per pile, so room made any way at all is
 * seen at once.
 *
 * Without it, a full Bank under a big loot flood re-tries every pile every tick, each through a
 * linear lookup.
 */
function bankRefusal(sprite) {
    if (sprite.kind !== 'item' || COIN_REFS.has(sprite.refId)) return null;
    if (!getItem(sprite.refId)) return null;
    return InventoryManager.refusalOf(sprite.refId);
}

/**
 * Why the Bank would refuse floor pile `id` now (`'slots'` or `'stack'`), or null when it would take
 * some of it (or there is no such pile). Read live, so room made any way is seen at once.
 */
export function refusalOfSprite(id) {
    const sprite = getSprites().find(s => s.id === id);
    return sprite ? bankRefusal(sprite) : null;
}

/** {@link collectSprite}, skipping a pile the Bank would refuse. For the sweeps. */
function sweepOne(sprite) {
    const refusal = bankRefusal(sprite);
    if (!refusal) return collectSprite(sprite.id);
    sayBankFull(sprite.refId, refusal);
    return false;
}

/**
 * Collect everything that will fit. Whatever does not fit stays put.
 *
 * One sweep, one announcement (see `asSweep`). Each sprite still publishes its own
 * `board:sprite_collected`, so particles and lesson counters are untouched.
 *
 * @returns {number} how many sprites were taken
 */
export function collectAll() {
    return asSweep(() => {
        let taken = 0;
        for (const sprite of [...getSprites()]) {
            if (sweepOne(sprite)) taken++;
        }
        return taken;
    });
}

/**
 * Pull items off the floor to feed a Token.
 *
 * Loot on the ground never starves a chain: if the Bank lacks an item a Token needs, any matching
 * sprite is consumed, otherwise a player whose Bank is full would watch their board deadlock while
 * the missing ingredient sat on the floor.
 *
 * @returns {number} how many units were actually taken
 */
export function consumeFromSprites(itemId, amount) {
    let remaining = amount;
    for (const sprite of [...getSprites()]) {
        if (remaining <= 0) break;
        if (sprite.kind !== 'item' || sprite.refId !== itemId) continue;

        const take = Math.min(sprite.quantity, remaining);
        sprite.quantity -= take;
        remaining -= take;
        if (sprite.quantity <= 0) takeSprite(sprite.id);
    }
    const taken = amount - remaining;
    if (taken > 0) {
        // Spent off the floor, never through the Bank: the item's per hour counts it here.
        ItemRateTracker.recordLoss(itemId, taken);
        EventBus.publish(BOARD_EVENTS.SPRITES_CHANGED, {});
    }
    return taken;
}

/** How many units of an item are lying on the board. */
export function countOnBoard(itemId) {
    return getSprites()
        .filter(s => s.kind === 'item' && s.refId === itemId)
        .reduce((n, s) => n + s.quantity, 0);
}

/**
 * The auto-collect clock.
 *
 * Two independent behaviours share it: auto-collect, if enabled, sweeps sprites into storage on a
 * delay; the stack cap collects the OLDEST first once visible stacks exceed `maxItemStacks`, so a
 * producing board cannot bury itself. A cap of 0 disables the visual mechanic entirely: everything
 * goes straight to storage.
 *
 * The cap runs whether or not auto-collect is on: it is a rendering guard, not a convenience.
 */
export function tick(deltaMs) {
    const list = sprites();
    if (!list?.length) return;

    const cap = SettingsManager.get('gameplay.maxItemStacks') ?? 40;
    if (cap === 0) {
        collectAll();
        return;
    }
    const now = GameClock.now();
    for (const sprite of [...list]) {
        if (sprite.targetStackId && sprite.absorbAt && now >= sprite.absorbAt) {
            absorbSprite(sprite.id);
        }
    }

    // Both sweeps below are batched: they run every tick against a full Bank, and would otherwise
    // republish `sprites_changed` per refused sprite while nothing moved.
    if (list.length > cap) {
        const excess = [...list].sort((a, b) => a.bornAt - b.bornAt).slice(0, list.length - cap);
        asSweep(() => {
            for (const sprite of excess) sweepOne(sprite);
        });
    }

    if (!SettingsManager.get('gameplay.autoCollectLoot')) return;
    autoCollectTimer += deltaMs;
    const delay = SettingsManager.get('gameplay.autoCollectDelayMs') ?? 2500;
    if (autoCollectTimer < delay) return;
    autoCollectTimer = 0;

    asSweep(() => {
        for (const sprite of [...list]) {
            if (now - sprite.bornAt >= delay) sweepOne(sprite);
        }
    });
}

/**
 * Wire the overflow guarantee: `InventoryManager` publishes `inventory_overflow` rather than
 * importing this module (the two would otherwise import each other). That means the guarantee is
 * one subscriber away from being silently untrue, so this subscription is the thing to check first
 * if items ever start disappearing.
 */
export function init() {
    // ⚠️ Idempotent: subscribing twice would create TWO sprites per overflow, and because each
    // sprite is individually valid it would read as an economy bug rather than a wiring one.
    if (initialized) return;
    initialized = true;

    EventBus.subscribe(ENGINE_EVENTS.INVENTORY_OVERFLOW, ({ itemId, amount, reason = 'slots' }) => {
        // Ignore overflow raised by our own collect attempt: the sprite is
        // already on the board and re-adding it would duplicate it every sweep.
        if (collecting) return;
        addSprite('item', itemId, amount, null);
        sayBankFull(itemId, reason);
        logger.debug('SpriteLayer', `Bank full — ${amount}× ${itemId} stays on the board (D-138)`);
    });
    // Another save: what it refuses has not been said yet.
    EventBus.subscribe(ENGINE_EVENTS.GAME_LOADED, () => refusedSaid.clear());
    logger.info('SpriteLayer', 'Loot sprite layer ready');
}
