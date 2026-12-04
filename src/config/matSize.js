// The mat's shipped size: the game values, in a file that imports nothing.

/**
 * A leaf, so the save's schema (a new save says the width its points stand on) and the Mat Tuner (its
 * rows start at these) can name the game's mat without the Token registry behind `matGeometry.js`,
 * which re-exports them and owns the rules about them.
 */

/** One step of the mat, in mat units. */
export const MAT_STEP_U = 160;

/** ⭐ The mat's size in 160 u steps: a game value (a Guild Hall upgrade may raise it one day). */
export const MAT_STEPS = 13;

/** ⭐ The mat's height over its width: a game value, like {@link MAT_STEPS}. 1/2 is 6.5 steps tall at 13 wide. */
export const MAT_ASPECT = 1 / 2;
