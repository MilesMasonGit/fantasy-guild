// board event names

/**
 * Board event naming convention: `board:<event_name>`. Every event names the thing it happened to,
 * so subscribers can filter on it and ignore the rest rather than recalculating the whole board.
 *
 * Events are by Token instance id and mat point, never by tile. An event about a Token names it by
 * `instanceId`. An event with no Token to name (a spot that ran dry, a refused drop) names the mat
 * point `x`, `y`; so does an event about a Token that has just left the mat, beside its
 * `instanceId`. A `tile` field in any payload published from `src/systems` fails
 * `FreeMatGuards.test.js`.
 *
 * Truly global changes (`inventory_updated`, `game_reset`, …) keep their global names. Those
 * must never trigger per-Token stat recalculation: only the events below do that.
 *
 * Always by constant, never by raw string: a raw `'board:…'` string outside this file fails
 * `BoardEventNames.test.js`, because a typo in one is a subscription that silently never fires. The
 * payloads below are what the publishers actually send.
 */
export const BOARD_EVENTS = {
    /**
     * A Token completed one cycle: a work cycle (`BoardRunner`) or a kill, a combat cycle
     * (`BoardCombat`, marked `kill: true`).
     *
     * Everything that happens per cycle hangs off this: context and buff Token wear, status decay,
     * and cycle counting. ⚠️ A reader that means work only must skip `kill` (On Neighbour's Cycle,
     * On Cycle, Limes's cycle steps).
     *
     * Payload: `{ instanceId, typeId, heroId, failed, produced, kill? }`; `produced` is the item ids
     * that landed, a kill's loot included.
     */
    CYCLE_COMPLETE: 'board:cycle_complete',

    /**
     * A Token began a new cycle: `{ instanceId, typeId, heroId }`.
     *
     * ⚠️ The moment work actually starts, not the moment a tick runs. Fired when `cycleElapsedMs`
     * is still zero and every guard above it has already passed: a hero is present, the inputs are
     * in the Bank, and the charges are affordable. A Token stalled for want of ore does not say it
     * is starting; it fires once when it genuinely resumes.
     *
     * Its mirror, `CYCLE_COMPLETE`, is for rules that care that work happened. This one is for
     * rules that act on the work about to be done: the buff that should already be up while the
     * hero swings.
     */
    CYCLE_START: 'board:cycle_start',

    /** A Token was placed, moved, removed or displaced. Payload: `{ instanceId, typeId }`, plus `x`, `y` for a Token that left (`typeId: null`) or a spot with none. */
    TILE_CHANGED: 'board:tile_changed',

    /**
     * A Token was placed on the mat: the player action, as opposed to `TILE_CHANGED`, which is
     * every redraw reason a Token has (cleared, depleted, pushed). Payload: `{
     * instanceId, typeId }`
     *
     * ⚠️ Deliberately a global name, not `board:`: publishers in `Placement.js` and subscribers
     * across the UI use `'token_placed'`, and a second `board:token_placed` would announce one
     * action twice.
     */
    TOKEN_PLACED: 'token_placed',

    /** A hero's drawn place changed. Payload: `{ heroId, instanceId?, x?, y?, reason? }` — the Token they work and the point they are drawn at (neither in the Dock). */
    HERO_MOVED: 'board:hero_moved',

    /**
     * Heroes took a step. No payload: read positions from `HeroMotion.heroPointOf`. Published at
     * most once per engine tick, and only when somebody moved.
     *
     * ⚠️ Deliberately NOT `HERO_MOVED`: that one makes `TileModifiers` rebuild neighbourhoods,
     * which must happen when a hero's job changes or they arrive, never on every step of a walk.
     */
    HEROES_WALKED: 'board:heroes_walked',

    /**
     * An enemy took a step to open space before a crowded fight. No payload: read positions off the Tokens, or
     * `EnemyMotion.bodyOf`. Published at most once per engine tick, and only when an enemy moved,
     * set off or stopped.
     *
     * ⚠️ Deliberately NOT `TILE_CHANGED` (every Token redraws and bounces, idle flags look again)
     * nor `ADJACENCY_DIRTY` (rebuilds neighbourhoods): `EnemyMotion` raises that one once per walk,
     * when the enemy stops.
     */
    ENEMIES_WALKED: 'board:enemies_walked',

    /**
     * A flag passed over a Token because its hero holds no tool that can work it (`ALERT.NO_TOOL`).
     * Payload: `{ instanceId, heroId, kind, minTier }`, the Token's need. Published by `Flags` each
     * time a flag records that skip, so an idle hero's flag says it about once a second; the mat's
     * "Needs Pickaxe" callout over the Token spaces itself out (`CalloutLayer`).
     */
    TOOL_NEEDED: 'board:tool_needed',

    /**
     * A Token a hero is ordered onto cannot start a cycle for want of an input (`ALERT.INPUTS`),
     * whether the hero stands at it (run dry) or never set off for it (never stocked), and likewise
     * a water the hero has no bait for (`ALERT.NO_BAIT`) and a Field stopped for want of its seed
     * (`ALERT.GROW_NEEDS_ITEM`). Payload: `{ instanceId, heroId, itemId, needed, carried?, left? }`,
     * the first item short and how many the work takes; `carried` when the hero must also carry it
     * (bait in a consumable cell); `left` when the hero let go of the Token for it (bait, seed), so
     * working it again means the need is met. Published by `Flags` each time the stopped hero's flag looks again
     * (about once a second), never for a hero who goes to other work; the hero's "Needs Coal"
     * bubble is raised once and waits (`heroNeeds.js`).
     */
    INPUT_NEEDED: 'board:input_needed',

    /**
     * A water a hero is ordered onto holds no fish they may land at their level: their lure picks
     * one above it, or with no lure every fish there is (`ALERT.FISH_LEVEL`). Payload: `{ instanceId,
     * heroId, skill, level }`, the level they need. Published by `Flags` as `INPUT_NEEDED` is; the
     * hero's "Needs Fishing 40" bubble is raised once and waits (`heroNeeds.js`).
     */
    CATCH_NEEDS_LEVEL: 'board:catch_needs_level',

    /**
     * A hero fishing with a lure whose fish the spot lacks fished as with no lure, the lure not
     * spent (`Fishing.catchOf`). Payload: `{ instanceId, heroId, lureId, fish }`, `fish` the lure's
     * fish. Nothing listens to it.
     */
    LURE_FISH_ABSENT: 'board:lure_fish_absent',

    /**
     * A Foundation finished its build and became the Token it built, in place (Farmland planted by
     * Farming included). Payload: `{ instanceId, typeId, fromTypeId, heroId }`: the new Token, what
     * it was built as, the Foundation's type, and the hero who built it.
     *
     * Published once by `BoardRunner`, after the transform has succeeded. `TILE_CHANGED` fires for
     * the same transform, but also for grows, turns and every redraw, so it cannot say something
     * was built.
     */
    TOKEN_BUILT: 'board:token_built',

    /**
     * A Token ran out of charges and left the board. Payload: `{ instanceId, x, y, typeId,
     * instance?, heroId?, exhaustedBy? }`; `exhaustedBy` is the hero whose work spent the last
     * charge (the one who says "{name} Depleted"), null when no hero did.
     */
    TOKEN_DEPLETED: 'board:token_depleted',

    /**
     * A Token whose type respawns ran out of charges and stays, resting (`Respawn.js`), instead
     * of leaving the board. Payload: `{ instanceId, typeId, mode, x, y, heroId, exhaustedBy }`,
     * `mode` `'refill'` or `'regrow'`. ⚠️ Never with `TOKEN_DEPLETED`: a resting Token is not
     * used up.
     */
    TOKEN_RESTING: 'board:token_resting',

    /**
     * A resting Token came back. Payload: `{ instanceId, typeId, mode, x, y }`. A refill names the
     * same Token, full again; a regrow names the Token it became (`instanceId`, `typeId`) and adds
     * `fromInstanceId`, `fromTypeId`, the one that rested.
     */
    TOKEN_RESPAWNED: 'board:token_respawned',

    /**
     * A Token became another in place (`EffectActions.transformInstance`): a growth, a regrow, a
     * rule's Transforms or a Foundation's build. Payload: `{ fromId, fromTypeId,
     * instanceId, typeId, cause }`, `cause` one of `grow`, `regrow`, `rule`, `build`. A
     * hero's order follows the Token through it when the new one is still their job
     * (`Flags.followTransform`).
     */
    TOKEN_TRANSFORMED: 'board:token_transformed',

    /**
     * A hero finished demolishing a marked Token and it left the board, or an event Token was
     * demolished at once (`Demolition.js`). Payload: `{ instanceId, typeId, x, y, heroId, event? }`,
     * `event` the event Token's `instance.event`. ⚠️ Never with `TOKEN_DEPLETED`: nothing ran out,
     * and nothing is refunded or dropped, but for its hero's Salvage, landed as loot after it.
     */
    TOKEN_DEMOLISHED: 'board:token_demolished',

    /**
     * An event landed on the mat (`EventClock.land`): `{ instanceId, typeId, eventId, kind, name,
     * x, y }`, `kind` being `'node'` or `'buff'`.
     */
    EVENT_LANDED: 'board:event_landed',

    /**
     * An event Token left the mat: `{ instanceId, typeId, eventId, kind, name, reason, x, y }`,
     * `reason` one of `EventTokens.ENDED` (worked out, time up, demolished).
     */
    EVENT_ENDED: 'board:event_ended',

    /**
     * A fishing spot arrived on the mat by itself (`FishingSpots`): `{ instanceId, typeId, water, x,
     * y }`, `water` the water kind it landed on.
     */
    SPOT_LANDED: 'board:spot_landed',

    /**
     * A fishing spot left the mat by itself: `{ instanceId, typeId, reason, x, y }`, `reason` one of
     * `FishingSpots.LEFT` (moved on after a catch, or drifted off unworked). A spot that landed as an
     * event says `EVENT_ENDED` instead.
     */
    SPOT_LEFT: 'board:spot_left',

    /**
     * Something new found no room on the mat and waits for it, said once per wait (`RoomWait.tell`):
     * `{ key, source, instanceId, typeId, name }`. `source` is `'station'`, `'spawner'`,
     * `'arrival'` or `'event'`; `instanceId` and `name` name the waiting station or spawner, null
     * for an arrival or an event, which have no Token on the mat to mark yet.
     */
    NO_ROOM_WAIT: 'board:no_room_wait',

    /** A neighbourhood changed, so modifiers need recomputing. Payload: `{ points }` — the mat points the change touched. */
    ADJACENCY_DIRTY: 'board:adjacency_dirty',

    /**
     * A Token's alert state changed: staffed-but-stuck, or resolved. Payload: `{ instanceId, alert
     * }`.
     */
    ALERT_CHANGED: 'board:alert_changed',

    /**
     * A spawner's waiting alert changed: `{ instanceId, alert, needs }`, where `alert` is
     * `ALERT.SPAWN_NEEDS_ITEM`, `ALERT.SPAWN_NO_ROOM`, `ALERT.SPAWN_MAT_FULL` or null, and `needs` lists the item ids the
     * Bank is short of. Published by `SpawnerSystem.syncAlerts` on a change only.
     *
     * ⚠️ Deliberately NOT `ALERT_CHANGED`: that one carries a hero-worked Token's `instance.alert`,
     * which the runner rewrites every tick, and its progress-bar subscriber draws a red bar for any
     * value it is given. A spawner has no hero, and a spawner a hero also works would have the two
     * marks fighting over one field.
     */
    SPAWNER_ALERT_CHANGED: 'board:spawner_alert_changed',

    /**
     * A growing Token's waiting alert changed: `{ instanceId, alert, needs }`, where `alert` is
     * `ALERT.GROW_NEEDS_NEARBY` (`needs`: the grove types, one of which must stand as its own owner;
     * empty when no grove plants its tree),
     * `ALERT.GROW_NEEDS_ITEM` (`needs`: the item ids the Bank is short of) or null. Published by
     * `Growth.setGrowthAlert` on a change only. Its own channel for the reasons
     * `SPAWNER_ALERT_CHANGED` gives: no hero is involved.
     */
    GROWTH_ALERT_CHANGED: 'board:growth_alert_changed',

    /**
     * A spawner put a new Token on the mat. Payload: `{
     * spawnerId, instanceId, typeId, name }`: the callout "Spawned {name}!" is said from the
     * spawner. A thief's catch says its guard's arrival on top of the camp with no `name`: it hops
     * out of the camp, and the catch is said once, as the theft (`Thefts.setGuard`).
     */
    TOKEN_SPAWNED: 'board:token_spawned',

    /**
     * A Hideout's hero robbed its camp (`Hideouts.js`). Payload: `{ instanceId, typeId, campId,
     * campTypeId, heroId, caught, guardId, items }`: `instanceId` the Hideout, `items` what landed
     * (`{ itemId, quantity }`, none when caught), `guardId` the guard a catch set on the camp, else
     * null. Said over the camp, where the thief works (the catch over its guard); a guard's fight
     * names it in the log.
     */
    THEFT: 'board:theft',

    /**
     * Loot just dropped from a line rolled at a low chance (`RareDrops.RARE_DROP_CHANCE`). Payload:
     * `{ spriteId, itemId, chance }`, and `find: true, instanceId` too when it came off a rare drop
     * table (the Token's own). For the eye only: the mat makes the item twinkle, and says "Rare!"
     * over the Token for a find.
     */
    RARE_DROP: 'board:rare_drop',

    /**
     * Combat on an enemy Token resolved. Payload: `{ instanceId, outcome: 'victory'|'defeat'|'fled',
     * heroId, typeId }` (`fled`: brought down under Valiant, losing nothing).
     */
    COMBAT_RESOLVED: 'board:combat_resolved',

    /**
     * High-frequency cycle progress, for ref-based UI updates only.
     * Payload: `{ instanceId, percent }`, plus `elapsedMs, cycleTimeMs` from the
     * work runner, or `combat: true, enemyHp, enemyMaxHp` from a fight (with
     * `resting: true` from a hurt enemy healing out of one). A reset to zero (a
     * flag moved) sends `percent: 0` alone.
     */
    PROGRESS: 'board:progress',

    /**
     * A station's second recipe's cycle progress (Many Hands), for its card alone: the mat draws
     * the first recipe's only. Payload as the work runner's `PROGRESS`: `{ instanceId, percent,
     * elapsedMs, cycleTimeMs }`; a reset to zero sends `percent: 0` alone.
     */
    SECOND_PROGRESS: 'board:second_progress',

    /** A loot sprite was dropped, merged, collected or consumed. Payload: `{ spriteId? }` */
    SPRITES_CHANGED: 'board:sprites_changed',

    /**
     * A sprite was successfully taken off the floor and into storage. Payload: `{ kind, refId,
     * quantity, x, y, destination }`, where `x`/`y` are board coordinates (the point it flew from)
     * and `destination` is where it went (`'bank'` for an item; `'dock'` for a recalled hero, which
     * adds `heroId`).
     *
     * ⚠️ Fires on success only, and that is load-bearing. Collection can legitimately fail: a full
     * Bank leaves the item on the floor as a visible-litter signal, and a Token with nowhere to go
     * waits. A particle that flew away while the sprite stayed put would be a lie about where the
     * player's things are.
     *
     * `SPRITES_CHANGED` cannot serve this purpose: it also fires on drops, merges and partial fits,
     * and carries no position.
     */
    SPRITE_COLLECTED: 'board:sprite_collected',

    /** A lingering loot sprite was absorbed into its parent stack. Payload: `{ parentId, absorbedId, quantity }` */
    SPRITE_ABSORBED: 'board:sprite_absorbed',

    /**
     * On-board event notification alert (missing items, missing tokens, token
     * exhausted, a skill level-up). Payload: `{ instanceId?, x?, y?, severity,
     * type, name, message }`, plus, by publisher: a `title` (a missing Token, a
     * refused drop), a `rulesText` (a refused drop, and the UI's
     * Guild Hall refusal in `MatToken`), or a level-up's `heroId, heroName,
     * skillId, skillName, startLevel, newLevel` (`NotificationSubscriptions`).
     */
    TILE_EVENT_ALERT: 'board:tile_event_alert',

    /** A token's charges changed (consumed cycle, support wear). Payload: `{ instanceId, delta, remaining, typeId }` */
    TOKEN_CHARGES_CHANGED: 'board:token_charges_changed',

    /**
     * A named effect just did something on a Token — `{ instanceId, title }`. Also, untitled, a
     * support's bonus landing (`{ instanceId, amount, bonus, fromTokenId? }`), a Giant Harvest
     * (`{ instanceId, giant: true }`), an Echo (`{ instanceId, echo: true, fromTokenId? }`) and
     * Fortune's sure find (`{ instanceId, fortune: true, fromTokenId? }`), all from `EffectFeedback`.
     *
     * ⚠️ **Not an alert.** `TILE_EVENT_ALERT` is for problems a player has to
     * act on (no inputs, no charges, a refused placement). An effect firing is
     * neither a problem nor persistent: it is a thing that happened, said once as
     * a quick callout and gone. Mixing them would spam the alert channel.
     */
    EFFECT_FIRED: 'board:effect_fired',

    /**
     * A hero engaged an enemy: `{ instanceId, typeId, heroId, resumed? }`, once per fight, as it
     * turns from `idle` to `active` (`BoardCombat.js`). An enemy is one use, so one engagement is one
     * enemy; a hero coming back to a hurt one engages it again. `resumed`: a fight saved mid-way
     * going on after a load, already counted.
     */
    COMBAT_ENGAGED: 'board:combat_engaged',

    /**
     * A hero was defeated: `{ heroId, heroName, lost, fled? }` (`lost`: the names of the gear it
     * cost; `fled`: Valiant reached the fight, so they fled, losing nothing, and are wounded as ever).
     *
     * Published by `BoardCombat.resolveDefeat` instead of a direct call into `Flags`, which would
     * make a `BoardCombat ↔ Flags` import cycle. `Flags.init` subscribes and furls the hero's flag;
     * `EventBus.publish` is synchronous, so the furl happens before
     * `TILE_CHANGED`/`COMBAT_RESOLVED`. `hero_downed` decouples the rules' damage (a poison
     * tick, a Deals) from `BoardCombat` the same way.
     */
    HERO_DEFEATED: 'board:hero_defeated',

    /**
     * A hero's tool or weapon broke as a cycle it was used for completed (`Breakage.js`): the copy
     * is gone from their hands. Payload: `{ heroId, heroName, itemId, slot, use, instanceId, typeId }`,
     * `use` being `'work'` (a tool, at a work cycle's end) or `'fight'` (a weapon, at a kill), and
     * the Token worked or fought.
     *
     * `Flags.init` subscribes: a broken weapon ends the order (fighting needs none, so a kept order
     * would punch on); a broken tool leaves the order, and the hero lets go for want of it.
     */
    GEAR_BROKE: 'board:gear_broke',

    /**
     * A shrine lit, or went out (`Shrines.js`): `{ instanceId, lit, litMs, maxLitMs, kindled }`, said
     * when an offering lands (lit, its lit time now; `kindled` when that offering lit it from out) and
     * when its lit time runs out (`lit: false`). Between the two its lit time runs down at game speed.
     * The mat's shrine ring plays on a kindling (`shrineRing.js`); the Token's lit line reads the
     * shrine's state itself (`tokenTimers.js`, `Shrines.shrineState`).
     */
    SHRINE_LIT: 'board:shrine_lit',

    /**
     * A Summoned worker changed (`Summons.js`): `{ heroId, typeId, circleId, charges, change,
     * added?, reason?, name?, x?, y? }`, `change` being `'called'` (a Circle's cycle called it beside the Circle),
     * `'charged'` (a cycle added `added` charges), `'spent'` (a work cycle spent one) or `'left'` (it
     * is gone from the roster and the mat: `reason` `'spent'` at no charges, `'replaced'` when its
     * Circle was set to call another; `name` and where it stood, `x`, `y`, null off the mat).
     */
    SUMMON_CHANGED: 'board:summon_changed',

    /**
     * A Laboratory's hero finished a study (`Studies.js`): `{ instanceId, typeId, nodeId, kind,
     * kindName, gained, xp, level, heroId }`, `instanceId` the Laboratory, `nodeId` the Token studied,
     * `gained` the mastery XP the study gave, `xp` and `level` the kind's after it.
     */
    STUDIED: 'board:studied'
};

/**
 * Why a staffed Token cannot work: the payload vocabulary of `ALERT_CHANGED`, and what drives a
 * Token's single alert mark.
 *
 * Lives beside `BOARD_EVENTS` rather than in `BoardRunner` because other board systems publish it
 * too, and the enum could not live in the runner without either a cycle or a second hardcoded copy
 * of the string.
 */
export const ALERT = {
    INPUTS: 'inputs',
    /** The hero holds the skill but is not high enough level yet. */
    ACCESS: 'access',
    /**
     * The hero does not hold the required skill at all (a skill the game no
     * longer has, which no hero holds), so no amount of levelling fixes it.
     */
    UNSKILLED: 'unskilled',
    /**
     * The Token's work needs a gathering tool (`needsTool`) and the hero holds none of that kind at
     * that tier in their hands. A hero gate like the two above: equipping the tool fixes it.
     */
    NO_TOOL: 'no_tool',
    /**
     * The hero holds a tool a water takes but carries no bait it takes that the Bank still holds,
     * and holds no Trap (`Fishing.lacksBait`). Like `RESTING`, never a Token's alert and never a
     * badge: the hero lets go of the water and says which bait they need. Unlike the gates above
     * it never refuses an order: the hero waits by the water until given bait.
     */
    NO_BAIT: 'no_bait',
    /**
     * At a water, the lure the hero carries picks a fish above their Fishing level, or with no lure
     * every fish there is (`Fishing.levelNeededOf`). Like `NO_BAIT`: never a badge, never a refusal;
     * the hero lets go and says the level they need.
     */
    FISH_LEVEL: 'fish_level',
    /**
     * At an enemy, the hero's bow has no arrow: none carried that the Bank still holds
     * (`Ammo.leavesWithout`). Like `NO_BAIT`: never a badge, never a refusal; the hero lets go of
     * the enemy (which keeps its wounds) and says which arrow they need.
     */
    NO_AMMO: 'no_ammo',
    /**
     * The station cannot run the recipe it is set to, because the context Tokens that recipe names
     * are not beside it. (A station with nothing picked says `CHOOSE_RECIPE` instead.)
     */
    NO_RECIPE: 'no_recipe',
    /**
     * The cycle is affordable in items but not in charges: the station itself, or a nearby context
     * Token the recipe draws on, holds fewer charges than one cycle costs. Nothing is deducted
     * while this is showing.
     */
    CHARGES: 'charges',
    /**
     * A Foundation with no recipe picked. A Foundation is never given a default: the player chooses
     * what it becomes, and until they do nobody works it.
     */
    CHOOSE_BUILD: 'choose_build',
    /**
     * A station with no recipe picked. Every station, however it arrives, waits for the player to
     * choose; until they do nobody works it. The station twin of `CHOOSE_BUILD`.
     */
    CHOOSE_RECIPE: 'choose_recipe',
    /**
     * A Hideout with no camp chosen to rob, or whose chosen camp is no longer one it can rob (out
     * of its reach, gone). The Hideout twin of `CHOOSE_RECIPE`: nobody works it until the player picks.
     */
    CHOOSE_CAMP: 'choose_camp',
    /**
     * A Hideout whose chosen camp has a guard standing on it, set by a thief caught there
     * (`Hideouts.js`): nobody robs the camp until the guard is beaten. Its thief waits by the Hideout.
     */
    GUARDED: 'guarded',
    /**
     * A Laboratory with no kind chosen to study, or whose chosen kind is no longer one it can (above
     * its level). The Laboratory twin of `CHOOSE_RECIPE`.
     */
    CHOOSE_NODE: 'choose_node',
    /**
     * A Laboratory whose kind the guild has fully mastered: nothing is left to learn from it,
     * so nobody studies it until the player picks another.
     */
    NODE_MASTERED: 'node_mastered',
    /**
     * A Laboratory with no Token of its kind in reach to study: none there, or each resting, a Stump
     * growing back, a Field with nothing ripe, the camp's next enemy not yet out. Like `RESTING`,
     * never a badge: its hero lets go and waits until one is back.
     */
    NODE_AWAY: 'node_away',
    /**
     * A Foundation is set to build a Token that may not stand where the Foundation is: a mine off
     * its Stone, a crystal with no leyline in reach (`SiteRules`). Nobody works it and nothing is
     * spent; moving the Foundation to fitting ground fixes it.
     */
    BUILD_SITE: 'build_site',
    /**
     * A finished cycle's Token has nowhere to go: a Foundation's build has nowhere legal to stand,
     * or a station's recipe makes a Token and the mat is full or crowded around it. It keeps its
     * full progress and nothing is spent; it tries again every tick.
     */
    NO_ROOM: 'no_room',
    /**
     * A spawner cannot pay one spawn's upkeep from the Bank. Carried by `SPAWNER_ALERT_CHANGED`,
     * never by `instance.alert`: no hero is involved, so it is an on-Token icon and never a speech
     * bubble.
     */
    SPAWN_NEEDS_ITEM: 'spawn_needs_item',
    /**
     * A spawner's last attempt found nowhere free to land, and it is waiting with its clock full.
     * Same channel as `SPAWN_NEEDS_ITEM`. A spawner at its cap raises nothing: that is its normal
     * resting state, not a problem.
     */
    SPAWN_NO_ROOM: 'spawn_no_room',
    /**
     * A spawner is waiting because the mat is at its Token cap (`MatCap`): spawned Tokens count
     * toward it. Same channel as `SPAWN_NEEDS_ITEM`.
     */
    SPAWN_MAT_FULL: 'spawn_mat_full',
    /**
     * A growth that needs its own grove (a Stump, its Forest: `Groves.ownersOf`), or a refill that
     * needs its Orchard, has none standing, so its clock stands still. Carried by
     * `GROWTH_ALERT_CHANGED`.
     */
    GROW_NEEDS_NEARBY: 'grow_needs_nearby',
    /**
     * A growth fell due but the Bank (and the loot on the mat) cannot pay its cost
     * (`grows.cost`: a Stump's seedling), so it is stopped, held at its finish, until it can.
     * Carried by `GROWTH_ALERT_CHANGED`.
     */
    GROW_NEEDS_ITEM: 'grow_needs_item',
    /**
     * The Token ran out and is resting until it respawns (`Respawn.js`). `WorkCheck`'s first
     * answer, so a flag skips it and its hero lets go, but ⚠️ never written as a Token's alert:
     * resting is not a problem the player fixes, so it draws no badge and stays out of
     * `WorkCheck.FIXABLE`.
     */
    RESTING: 'resting',
    /**
     * A Field's crop is growing (or about to be sown), so there is nothing to harvest yet
     * (`Fields.js`). Like `RESTING`: a flag skips it and its hero lets go and waits silently for it,
     * and it is never a Token's alert.
     */
    GROWING: 'growing',
    /**
     * A shrine is lit too full to take another whole offering (`Shrines.js`). Like `RESTING`: a flag
     * skips it and its hero lets go and waits by it, it is never a Token's alert, and the hero tends it
     * again once it has burned down enough, so no offering is spent for nothing.
     */
    SHRINE_FULL: 'shrine_full'
};
