// Global EventBus event names, declared once.

/** The `source` of a `HERO_LEVELED` a Guild Hall gift (XP for Everyone) caused. */
export const XP_FOR_EVERYONE_SOURCE = 'xpForEveryone';

/**
 * ⭐ **Every global EventBus event, declared once.** The board's own events
 * (`board:*`, plus the bare `token_placed`) live in `board/boardEvents.js`;
 * everything else lives here. A publish or subscribe by raw string anywhere in
 * `src/` fails `EngineEventNames.test.js`, because a typo in a raw string is a
 * subscription that silently never fires.
 *
 * Two groups, split by **who may publish**:
 *
 * * `ENGINE_EVENTS` — published by the engine (`src/systems`). The rule:
 *   **an engine command announces its own change; the
 *   UI never publishes an engine event.** The only exceptions are the dev
 *   panels listed in `UiEventOwnership.test.js` (they fake engine changes
 *   on purpose).
 * * `UI_EVENTS` — published by the UI. All are UI-to-UI (`ui:*`, `dev:*`,
 *   `inspect_hero`). A game starts by a call, not a notice:
 *   `EngineBootstrap.startSlot`.
 *
 * `audio:play` is shared: the engine and the UI both ask for a sound.
 *
 * Payloads below are what the publishers actually send.
 *
 * ## Announced with no listener
 * Some engine events have no subscriber today. Each is listed in
 * `NO_LISTENER` with the reason it is kept; the guard test fails if an event
 * gains or loses a listener without that list changing, so "sent to nobody" is
 * always a decision, never an accident.
 *
 * @see board/boardEvents.js for `BOARD_EVENTS`
 */
export const ENGINE_EVENTS = Object.freeze({
    /**
     * ⚠️ **Retired.** The old "something changed, everyone re-check". Nothing listens to it: every
     * change has its own event, and `GAME_RESET` covers "everything may have changed". Its one
     * remaining publisher is the guild's travel in `atlas/Atlas.js`, which already publishes
     * `GAME_RESET` too. Never subscribe to it; delete it once that publish goes.
     */
    STATE_CHANGED: 'state_changed',

    /**
     * ⭐ **The one "everything may have changed" event**:
     * a new game or a load has finished booting, a stress scenario was built,
     * or a dev tool rewrote the board. Payload: `{ reason }` — `'new_game'`,
     * `'load'`, `'travel'`, `'dev_stress'` or `'dev_clear'`. Every
     * surface listens to this beside the events that name what it draws. Also
     * `'catch_up'`: time the loop could not deliver was caught up with the UI's
     * listeners quiet.
     */
    GAME_RESET: 'game_reset',

    /** A save slot was loaded. Payload: `{ slot, savedAt }`. */
    GAME_LOADED: 'game_loaded',

    /**
     * ⭐ The guild travelled: `state.board` is now another Region's board. Payload:
     * `{ fromRegionId, toRegionId }`. ⚠️ Whatever rebuilds runtime state from the board on
     * `GAME_LOADED` must hear this too, or a Region comes back different from how it was left
     * (`AtlasTravel.test.js` guards it). `GAME_RESET` (`reason: 'travel'`) follows, for the screen.
     */
    BOARD_SWAPPED: 'board_swapped',
    /**
     * The Atlas's Regions changed. Payload: `{ reason, regionId }`, `reason` one of `'created'`,
     * `'renamed'`, `'travelled'`, or
     * `'arrived'` once the guild stands on a place just settled (after its `'travelled'`), never on
     * travel to one settled before: the screen's ceremony. `'created'` and `'arrived'` also carry
     * `cellId`, the world cell the Region is settled on (null for none).
     */
    ATLAS_CHANGED: 'atlas_changed',

    /** Any hero field changed (HP, state, roster, equipment, xp). Payload: usually none; sometimes `{ heroId }`. */
    HEROES_UPDATED: 'heroes_updated',
    /** Payload: `{ heroId, name }`. */
    HERO_RECRUITED: 'hero_recruited',
    /**
     * A skill gained a level, one event a level. Payload: `{ heroId, heroName, skillId, newLevel,
     * oldLevel, startLevel, skillName }`, plus `source: XP_FOR_EVERYONE_SOURCE` when a Guild Hall gift
     * gave the XP (its purchase sounds once, not once a level).
     */
    HERO_LEVELED: 'hero_leveled',
    /** A hero arrived at a Token to work it. Payload: `{ heroId, instanceId, typeId }` (`instanceId` null when none). */
    HERO_DEPLOYED: 'hero_deployed',
    /** A hero's HP reached zero. Payload: `{ heroId, cause }` ('effect' | 'status' | …). */
    HERO_DOWNED: 'hero_downed',
    /** Payload: `{ heroId, heroName, recoveredHp }`. */
    HERO_RECOVERED: 'hero_recovered',
    /** A hero ate, drank or drank an elixir from the Bank (the mat's "used" bubble). Payload: `{ heroId, itemId, category, amount, elixir? }`. */
    HERO_CONSUMED: 'hero_consumed',
    /** Payload: `{ heroId, slot, itemId, action: 'equip' }` or `{ heroId, slot, itemId: null, previousItemId, action: 'unequip' }`. */
    HERO_EQUIPMENT_CHANGED: 'hero_equipment_changed',

    /** The Bank changed. Payload: `{ itemId, amount, added|removed }`, or none for a bulk change. */
    INVENTORY_UPDATED: 'inventory_updated',
    /** The guild's coins changed. Payload: `{ coins, added }` (`added` below 0 for a spend). */
    COINS_UPDATED: 'coins_updated',
    /** Items did not fit in the Bank. Payload: `{ itemId, amount }`. */
    INVENTORY_OVERFLOW: 'inventory_overflow',
    /**
     * The Bank has no room for an item, so it waits on the mat. Payload: `{ itemId }`. Said once
     * per item until the Bank takes that item again (`SpriteLayer`).
     */
    BANK_FULL: 'bank_full',

    /** Payload: `{ upgradeId, rank }`. */
    GUILD_UPGRADES_UPDATED: 'guild_upgrades_updated',
    /**
     * The guild's mastery of a kind reached a step of the shared ladder (`progression/Mastery.js`),
     * one event a step. Payload: `{ kind, kindName, level, effectId, scale, heroId, instanceId }`:
     * `level` the step's mastery level, `instanceId` the Laboratory whose study reached it,
     * `effectId` and `scale` the step's buff.
     */
    MASTERY_STEP_REACHED: 'mastery_step_reached',
    /** First time an item was seen. Payload: `{ itemId, itemName }`. */
    ITEM_DISCOVERED: 'item_discovered',
    /** First time an enemy was seen. Payload: `{ enemyId, enemyName }`. */
    ENEMY_DISCOVERED: 'enemy_discovered',

    /**
     * Limes's lessons moved on (`quests/LimesLessons.js`): a step was done, or a big moment came
     * due or was heard. Payload: `{ stepId, arrived, moment }`: the step Limes is on now (null once
     * every step and the goal are done), whether it just became the one, the moment waiting to be
     * said (or null).
     */
    LIMES_LESSON: 'limes_lesson',

    /** Payload: `{ typeId, instanceId, price }`. */
    TOKEN_PURCHASED: 'token_purchased',
    /**
     * An unbuilt Foundation went back to the Shop and its price to the Bank (`Shop.refund`).
     * Payload: `{ typeId, instanceId, price, x, y, heroId }`; `heroId` is who was working it, or null.
     */
    TOKEN_REFUNDED: 'token_refunded',

    /**
     * The loop could not deliver all the time since its last tick (a sleep, a throttled
     * background tab); `CatchUp` plays it. Payload: `{ overflowMs, deltaMs }` (`deltaMs`: what
     * the tick itself delivers).
     */
    TIME_OVERFLOW: 'time_overflow',

    /**
     * A catch-up began playing time the game was not running. Payload: `{ awayMs, playMs, show }`;
     * `show` is true for a gap long enough for the loading bar and the summary. ⚠️ Delivered to UI
     * listeners even though the bus is quiet while a catch-up runs.
     */
    CATCH_UP_STARTED: 'catch_up_started',
    /**
     * Between a catch-up's slices. Payload: `{ fraction, playedMs, targetMs, show }`. ⚠️ Delivered
     * to UI listeners even though the bus is quiet while a catch-up runs.
     */
    CATCH_UP_PROGRESS: 'catch_up_progress',
    /**
     * A catch-up finished. Payload: the result, `{ awayMs, simulatedMs, droppedMs, steps, wallMs,
     * show, summary }` (`CatchUp.js` describes the summary).
     */
    CATCH_UP_FINISHED: 'catch_up_finished',
    /**
     * A loaded save had been closed on a "While you were away" summary not yet answered: it is
     * shown again (`CatchUp.slotLoaded`). Payload: `{ result, news }`, `result` that catch-up's
     * result as it was shown, `news` every `summary.news` still waiting for the banners.
     */
    CATCH_UP_OFFERED_AGAIN: 'catch_up_offered_again',

    /** A slot-screen message was raised. Payload: the message, `{ id, message, type, … }`. */
    NOTIFICATION_ADDED: 'notification_added',
    /** Payload: `{ id }`. */
    NOTIFICATION_DISMISSED: 'notification_dismissed',

    /** Payload: `{ cardId, instanceId, heroId, enemyId, damage, hit, … }`. */
    COMBAT_HERO_ATTACK: 'combat_hero_attack',
    /** Payload: `{ cardId, instanceId, heroId, enemyId, damage, hit, crit, heroHpRemaining }` (`instanceId`: the enemy Token). */
    COMBAT_ENEMY_ATTACK: 'combat_enemy_attack',
    /** Payload: `{ cardId, heroId, itemId, healed }`. */
    COMBAT_HERO_ATE: 'combat_hero_ate',
    /**
     * A hero's combat trick acted (`CombatTricks.TRICK`): a heal on a kill or from a hit (`amount`
     * healed), a defeating blow held at 1 health, an attack striking twice, a sure crit after a
     * dodge, an item taken from the enemy's loot (`itemId`, landed beside it as a drop).
     * Payload: `{ cardId, instanceId, heroId, trick, amount?, itemId? }` (`instanceId`: the enemy Token).
     */
    COMBAT_TRICK: 'combat_trick',
    /**
     * A hit landed on a fighter carrying Thorns, and the striker took it (`CombatAttackProcessor`).
     * Payload: `{ cardId, instanceId, heroId, enemyId, on, by, damage, heroHpRemaining | enemyHpRemaining }`:
     * `on` is the side hurt (the striker), `by` the side whose Thorns it was, `damage` the Thorns
     * taken; the health left is the side hurt's. Published only when Thorns is above 0.
     */
    COMBAT_THORNS: 'combat_thorns',
    /** Payload: `{ cardId, heroId, instanceId, enemyId, enemyName, drops }`. */
    COMBAT_VICTORY: 'combat_victory',
    /** Payload: `{ cardId, heroId, enemyId, enemyName, instanceId?, drops }`. */
    LOOT_GENERATED: 'loot_generated',

    /**
     * A status (a library effect with a `status` block) landed a stack. `statusId` is its effect
     * id; `targetId` a hero id, or the enemy Token's instance id.
     * Payload: `{ targetType: 'hero' | 'enemy', targetId, statusId, stacks }`.
     */
    STATUS_APPLIED: 'status_applied',
    /** Immunity, or a stack cap of 0, kept a status off. Payload: `{ targetType, targetId, statusId }`. */
    STATUS_BLOCKED: 'status_blocked',
    /**
     * A status ticked on its bearer, said after its On Tick rules ran. Payload: `{ targetType, targetId,
     * statusId, stacks, hpChange }` (`hpChange`: the bearer's health after the rules less before, null
     * when it has none).
     */
    STATUS_DOT_TICK: 'status_dot_tick',

    /** The player changed a setting. Payload: the whole settings object. */
    SETTINGS_UPDATED: 'settings_updated',
    /** Payload: `{ track }`. */
    BGM_TRACK_CHANGED: 'bgm:track_changed',
    /** Shared engine/UI channel: play a sound. Payload: `{ clip, options? }`. */
    AUDIO_PLAY: 'audio:play',
});

/**
 * The events a quiet bus (a catch-up) still delivers to UI listeners: the catch-up's own start and
 * progress, for the loading bar.
 */
export const HEARD_WHILE_QUIET = Object.freeze([ENGINE_EVENTS.CATCH_UP_STARTED, ENGINE_EVENTS.CATCH_UP_PROGRESS]);

export const UI_EVENTS = Object.freeze({
    /** Payload: `{ heroId }`. */
    INSPECT_HERO: 'inspect_hero',
    /** "While you were away" was closed: what it covered may now play on the mat. No payload. */
    CATCH_UP_SUMMARY_CLOSED: 'ui:catch_up_summary_closed',
    /** A collect particle reached its Token. Payload: `{ instanceId, … }`. */
    PARTICLE_LANDED: 'particle_landed',
    /**
     * A message on one Token that the engine did not raise — the Guild Hall
     * dragged off the mat. Same payload as the board's `TILE_EVENT_ALERT`
     * (`{ instanceId, severity, type, title, message, … }`); the mat says its `title` as a
     * callout over that Token.
     */
    UI_TOKEN_ALERT: 'ui:token_alert',
    /**
     * A refusal off the mat (an equip a hero cannot take): said as a callout where the pointer
     * let go. Payload: `{ text }`.
     */
    UI_SCREEN_CALLOUT: 'ui:screen_callout',
    /**
     * Play one of the mat's effects on one Token, for the eye only: the QA panel's effect buttons
     * and the Region settle. Payload: `{ instanceId, fx, ...that effect's options }`
     * (`tokenFx.js`).
     */
    UI_TOKEN_FX: 'ui:token_fx',

    /**
     * Show something on the mat: a banner that points to its Token was clicked (an event's). From
     * the World Map or the Guild Hall the view goes back to the mat, then the subjects pulse gold.
     * Payload: `{ subjects: [{ type: 'token'|'hero', id }] }`.
     */
    SHOW_ON_MAT: 'ui:show_on_mat',

    /** Open the Encyclopedia at one entry: a "look it up" link. Payload: `{ key }` (a ledger key, `item:<id>`). */
    OPEN_ENCYCLOPEDIA: 'ui:open_encyclopedia',

    /** Dev stress harness. Payload: `{ name, id }`. */
    DEV_STRESS_STARTED: 'dev:stress_started',
});

/**
 * Engine events published with **no subscriber**, and why each is kept rather
 * than deleted: each marks a moment a rule, the Perf HUD or the console
 * (`Game.EventBus.setLogging(true)`) can hook without touching the engine.
 */
export const NO_LISTENER = Object.freeze({
    [ENGINE_EVENTS.STATE_CHANGED]: 'retired: every surface listens to a specific event and GAME_RESET; one Atlas publish remains',
    [ENGINE_EVENTS.ENEMY_DISCOVERED]: 'first-seen moment, for a future bestiary notice',
    [ENGINE_EVENTS.BGM_TRACK_CHANGED]: 'console affordance for the music system',
    [ENGINE_EVENTS.HERO_RECOVERED]: 'a hero back from a wound says nothing on the mat; kept for a banner or sound',
});
