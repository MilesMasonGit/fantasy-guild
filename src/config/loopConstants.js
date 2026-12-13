// Engine Tunables
// Gameplay numbers that the engine imports, so they can be tuned in one place.
// All times are in milliseconds.
// ⚠️ Only put a value here if code actually imports it: tuning an unread value changes nothing.

/** Milliseconds between game ticks (100 = 10 ticks/sec). Read by `GameLoop`. */
export const TICK_INTERVAL_MS = 100;

/**
 * Upper bound on the game-time a SINGLE tick may advance. Read by
 * `TimeManager.update()`; anything past it is caught up (`CatchUp`) rather
 * than discarded.
 *
 * **Why 1000 ms.** Every work cycle is floored at 1000 ms (`workTime.js`) and
 * `BoardRunner.tick` completes **at most one** cycle per tick, so a tick
 * carrying more than 1000 ms of game time cannot be fully credited to the board.
 *
 * It is also 10× a normal frame, which is ample headroom for a slow machine, a
 * heavy render, or a hidden tab whose timer Chrome has throttled to ~1/second.
 * A suspended tab or a sleeping laptop returns deltas orders of magnitude
 * larger, so those are what this catches.
 */
export const MAX_TICK_DELTA_MS = 1000;

/**
 * Catching up on time the game was not running (`CatchUp.js`): a closed game's time away on load,
 * and a gap the live loop could not deliver (a sleeping PC, a background browser tab).
 */
export const CATCH_UP = Object.freeze({
    /** The most time away that is played; anything beyond is dropped. */
    CAP_MS: 24 * 60 * 60 * 1000,
    /**
     * One step of the whole engine. The largest safe step is the live tick's own ceiling: a work
     * cycle completes at most once a tick and is floored at 1000 ms.
     */
    STEP_MS: MAX_TICK_DELTA_MS,
    /** Steps run in slices of about this much work, yielding between them so the page can draw. */
    SLICE_MS: 50,
    /**
     * Time away of at least this much is caught up with the loading bar and the summary. Shorter:
     * a load resumes as saved and plays none of it; a gap in live play (a background tab woken
     * once a minute, a stalled frame) is played quietly, so a minimised window loses no time.
     */
    SHOW_GAP_MS: 60 * 1000
});

/**
 * Consume Threshold — the fraction of max HP below which a hero
 * reaches for supplies on their own (the 25% rule).
 *
 * Food and drink are need-driven, not scheduled: consumption becomes a
 * SUPPLY-CHAIN concern (keep the Guild Bank stocked) rather than a timing
 * one, which is the right shape for an idle game.
 */
export const CONSUME_THRESHOLD = 0.25;

/**
 * Out of a fight a hero eats at most one meal per this much game time. Counted in game time, not
 * ticks, so a catch-up's 1,000 ms steps eat as often as live play's 100 ms ticks; a meal in a fight
 * is paid for with a skipped swing instead.
 */
export const REST_MEAL_GAP_MS = 1000;

/**
 * How many fights one elixir lasts. One number for every elixir, never per item: an elixir is
 * drunk as a fight starts and works for this many fights (each enemy engaged is one).
 */
export const ELIXIR_FIGHTS = 10;

/**
 * How many work cycles one drink lasts. One number for every drink, never per item, like
 * `ELIXIR_FIGHTS`: a drink is drunk as a work cycle starts and works for this many cycles
 * (BALANCE_RULES section 5).
 */
export const DRINK_CYCLES = 25;

/**
 * How many work cycles of its own skill one work potion lasts. One number for every work potion,
 * the same as a drink's (BALANCE_RULES section 5).
 */
export const WORK_POTION_CYCLES = 25;

/**
 * How many work cycles one scroll lasts, and how many fights one combat scroll does. One number for
 * every scroll, counted as a drink's and an elixir's are; the balancer may size
 * them apart from the drinks'.
 */
export const SCROLL_CYCLES = DRINK_CYCLES;
export const SCROLL_FIGHTS = ELIXIR_FIGHTS;

/**
 * The most that stacked speed-ups may cut from a time: 0.8 means a time never falls below a fifth
 * of itself (a 5 minute regrow never goes below 1 minute, a 10 s vein never below 2 s). One number
 * for every speed-up, work time and grow time alike, read by `workTime.floorSpeedUp` (and by `supportLinks` and the stacking audit, `effectStackRule`). A
 * slow-down is never capped.
 */
export const MAX_SPEED_UP_CUT = 0.8;

/**
 * Defeat penalties. Placeholder numbers, to be tuned.
 */
export const DEFEAT_PENALTY = {
    /** Portion of each slotted consumable's banked stack destroyed on defeat. */
    CONSUMABLE_LOSS_RATIO: 0.25,
    /** Chance, per equipped gear piece, that it is permanently lost on defeat. */
    GEAR_LOSS_CHANCE: 0.10
};
