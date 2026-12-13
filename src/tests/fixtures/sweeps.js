/**
 * The one switch for the long sweeps: the everyday run checks a smaller sample of each, and
 * `FG_FULL_SWEEPS=1` runs them whole (TESTING.md, the merge gate's Tests item).
 */
export const FULL_SWEEPS = process.env.FG_FULL_SWEEPS === '1';

/** `full` when the switch is on, else `everyday`. */
export const sweep = (everyday, full) => (FULL_SWEEPS ? full : everyday);
