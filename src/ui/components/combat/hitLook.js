import { FX_FRAME_MS } from '../board/fx/pixelSteps.js';
import { STRIKE_DELAY_MS } from '../board/hitAnimations.js';
import { CALLOUT_MS } from '../board/callouts.js';
import { GLYPH_COLOUR } from './combatGlyphs.js';
import { MOMENT, statusIcon } from './fightWatch.js';

/**
 * How a hit looks and how long it shows, the one set the fight window (`FightPanel`'s battle) and
 * the mat (`fightFloats.js`, `CalloutLayer`) both draw from: what landed, an enemy's move by name,
 * and a Venom or Burn tick with its drop or flame.
 */

/**
 * Whether a hero's blow on the enemy shows on the strike frame of their swing (true), when the
 * blade lands, or the moment the engine says it landed (false). Enemies' blows and ticks always
 * show at once.
 */
export const HIT_ON_STRIKE_FRAME = true;

/** How long what landed shows over its fighter, in ms: sixteen effect frames, about a second. */
export const LANDED_MS = 16 * FX_FRAME_MS;

/**
 * How a number splashes onto its fighter, in whole art pixels: dropped in two pixels high, a
 * one-pixel bounce under its place, then still where it landed until `LANDED_MS` is up. It never
 * rises.
 */
export const SPLASH_POSES = Object.freeze([
    Object.freeze({ ms: FX_FRAME_MS, y: -2 }),
    Object.freeze({ ms: FX_FRAME_MS, y: 1 }),
    Object.freeze({ ms: LANDED_MS - 2 * FX_FRAME_MS, y: 0 })
]);

/** A splash drop's size, and how far past the number's corner it flies on each of its frames, in art pixels. */
export const SPLASH_DROP_PX = 2;
export const SPLASH_DROP_STEPS = Object.freeze([1, 3]);
const SPLASH_CORNERS = Object.freeze([[-1, -1], [1, -1], [-1, 1], [1, 1]]);

/**
 * The splash's four drops, as held poses in art pixels from the number's middle (each drop's own
 * middle), for a number `hw` × `hh` art pixels from its middle to its edge: none while it drops in,
 * then out from its four corners a step a frame from the bounce on, and gone.
 * @returns {Array<Array<{ms: number, x: number, y: number, visibility: string}>>}
 */
export function splashDropPoses(hw, hh) {
    const w = Math.max(1, Math.round(hw));
    const h = Math.max(1, Math.round(hh));
    return SPLASH_CORNERS.map(([sx, sy]) => [
        { ms: FX_FRAME_MS, x: 0, y: 0, visibility: 'hidden' },
        ...SPLASH_DROP_STEPS.map(d => ({ ms: FX_FRAME_MS, x: sx * (w + d), y: sy * (h + d), visibility: 'visible' }))
    ]);
}

/** How long an enemy's move by name shows in its bubble: as long as every bubble the mat says. */
export const MOVE_MS = CALLOUT_MS;

/** How long after the moment arrives what landed first shows, in ms. */
export function landedDelayMs(m) {
    if (!HIT_ON_STRIKE_FRAME) return 0;
    // Thorns that prick the hero come from the hero's own blow: they show as it lands, not before.
    if (m?.kind === MOMENT.THORNS) return m.on === 'hero' ? STRIKE_DELAY_MS : 0;
    // So does a heal from it (Vampiric), else an enemy's hit in the same step would replace it unseen.
    if (m?.fromBlow) return STRIKE_DELAY_MS;
    return m?.by === 'hero' && m?.on === 'enemy' ? STRIKE_DELAY_MS : 0;
}

/**
 * Each tone as the fight window's CSS colour, a glyph colour, and the mat splash's colour class and
 * CSS colour (the pops' family, `.gi-pop`: a gain in the pops' green). Thorns is the kit's red on
 * either side, as a status's tick is: its thorn glyph tells it apart (a sixth colour needs the
 * owner's OK).
 */
export const LANDED_TONE = Object.freeze({
    white: Object.freeze({ css: 'var(--color-ui-white)', glyph: GLYPH_COLOUR.white, cls: 'gi-pop-white', popCss: 'var(--color-ui-white)' }),
    red: Object.freeze({ css: 'var(--color-ui-red)', glyph: GLYPH_COLOUR.red, cls: 'gi-pop-red', popCss: 'var(--color-ui-red)' }),
    green: Object.freeze({ css: 'var(--color-ui-green)', glyph: GLYPH_COLOUR.green, cls: 'gi-pop-green', popCss: 'var(--color-pop-green)' }),
    thorns: Object.freeze({ css: 'var(--color-ui-red)', glyph: GLYPH_COLOUR.red, cls: 'gi-pop-red', popCss: 'var(--color-ui-red)' })
});

/**
 * A moment's tone: one it names itself (`m.tone`, one of `LANDED_TONE`'s, for a splash of its own
 * kind on either side), else Thorns its own, a heal green, a tick red on anyone, a blow red on the
 * hero and white on the enemy.
 */
export function landedToneName(m) {
    if (m?.tone && Object.prototype.hasOwnProperty.call(LANDED_TONE, m.tone)) return m.tone;
    if (m?.kind === MOMENT.THORNS) return 'thorns';
    if (m?.kind === MOMENT.HEAL) return 'green';
    if (m?.kind === MOMENT.TICK) return 'red';
    return m?.on === 'hero' ? 'red' : 'white';
}

/** The glyph beside a moment's number: a tick's drop or flame (`statusIcon`), a Thorns prick's thorn, else none. */
export function landedIcon(m) {
    if (m?.kind === MOMENT.THORNS) return 'thorn';
    return m?.kind === MOMENT.TICK ? statusIcon(m.statusId) : null;
}
