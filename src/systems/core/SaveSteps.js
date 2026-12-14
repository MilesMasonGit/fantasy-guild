/**
 * How a save of an older version reaches this one: the owner's switch, and the version steps that
 * `SaveMigration.carryForward` runs in order as a save loads.
 */

/**
 * ⚠️ The owner's switch. While it is on, a save of any other version than `GAME_VERSION` is refused
 * at its slot, whatever steps there are: before the first public version a rework may break saves
 * on purpose. It goes off at the first public version, from when every save carries over.
 */
export const REFUSE_OTHER_VERSIONS = true;

/**
 * The version steps, oldest first. Each takes a saved state (a save's `state`) of version `from` to
 * the shape of version `to`, and is handed a copy it may change. An update that changes the save's
 * shape moves `GAME_VERSION` to a new version and adds one step to it from the version before; the
 * save bank (`src/tests/SaveBank.test.js`) checks that every banked save still reaches this version.
 *
 * ⚠️ A step reads and writes the saved JSON alone, and imports nothing from the game whose behaviour
 * may change later: it must carry a save of its version the same way in every later build.
 *
 * @type {ReadonlyArray<{ from: string, to: string, carry: (state: object) => object }>}
 */
export const SAVE_STEPS = Object.freeze([]);
