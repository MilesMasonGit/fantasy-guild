import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../utils/cn.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { ENEMY_SHEET_GRID } from '../../../config/spriteFx.js';
import { useSpriteFxVersion, sheetOutlineLayer, sheetCellPosition } from '../../utils/spriteFx.js';
import { isDrawn } from '../../dev/perf/drawSwitches.js';
import { onDue } from './frameClock.js';
import { RingCopies } from '../base/RingCopies.jsx';

/**
 * Renders a 64px enemy sprite sheet, 4 columns × 4 rows: rows 0–1 are the **idle** cycle (8
 * frames), rows 2–3 are **attack** (8 frames).
 * ⚠️ A different grid from a hero's sheet (`AnimatedHeroSprite.jsx`: 8 columns × 3 rows, one
 * row per state). Enemy sheets read two rows per cycle, wrapping row 0 into row 1 for 8
 * frames, and row 2 into row 3, so both cycles are the same length and the frame index alone
 * (`0..7`) always picks the right column and row-within-cycle.
 * No engine coupling beyond reading: which cycle plays and which way the enemy faces are pure
 * presentation (the facing reads `BoardState.heroBodyOf`). Nothing here writes to `BoardState`, subscribes to the board's event bus, or runs on the
 * engine tick; an enemy that isn't rendered costs nothing, and one that is steps on the shared
 * sprite clock (`frameClock.js` `onDue`), like a hero's.
 * Which cycle plays: `heroId` is the Token's current worker, already tracked reactively by
 * `MatToken` (`BoardState.workerOf`). An enemy Token's only worker is a hero mid-fight, so
 * `heroId` truthy already means 'this fight is live', with no separate subscription and no
 * risk of missing a silent end-of-fight (`BoardCombat.endFight` publishes nothing to key off).
 * Facing: the sheet's native, unflipped pose faces **left**, the opposite of a hero's sheet.
 * While fought, the enemy turns to face the working hero's own side (`HeroMotion`'s `side`).
 * Otherwise it turns on its own now and then, after a random 12–24 s pause.
 * ⚠️ The art is ONE element with a CSS `background-image`, not an absolutely-positioned `<img>`
 * cropped by a clipped, transformed ancestor: that nested approach makes the sprite vanish
 * while flipped in some browsers. `background-position` picking the frame and
 * `background-size` fixing the sheet's scale, both on the flipped element itself, leaves no
 * nested transform, no `overflow: hidden` and no absolutely-positioned child for a browser to
 * get wrong.
 */

const COLS = ENEMY_SHEET_GRID.cols;
const ROWS = ENEMY_SHEET_GRID.rows;
const IDLE_ROW = 0;
const ATTACK_ROW = 2;
const FACING = { LEFT: -1, RIGHT: 1 };

/** How long an idle, unfought enemy waits before turning the other way. */
const TURN_PAUSE_MS = Object.freeze({ min: 12000, max: 24000 });

export const AnimatedEnemySprite = ({
    src,
    heroId = null,
    walkFacing = null,
    alt,
    size = 64,
    frameMs = 125,
    outline = null,
    // A facing kept whatever the mat says (the fight panel's enemy always faces left, at the hero).
    facing: fixedFacing = null,
    className
}) => {
    const [ownFacing, setFacing] = useState(FACING.LEFT);
    const fixed = fixedFacing === FACING.LEFT || fixedFacing === FACING.RIGHT;
    const facing = fixed ? fixedFacing : ownFacing;

    // The frame is written to the element, not kept in React state: `background-position` is
    // set directly on each step, so an animating enemy costs no React commits. `frameRef`
    // keeps counting across a change of cycle.
    // The coloured outline (`outline`) is a second sheet in the same grid as the art, its cells
    // padded one art pixel a side (`sheetOutlineLayer`), drawn from the generated images under
    // it, so the same frame step moves both and nothing is ever filtered.
    const artRef = useRef(null);
    const ringRef = useRef(null);
    const frameRef = useRef(0);
    const paintRef = useRef(null);
    useSpriteFxVersion();
    const ring = outline ? sheetOutlineLayer(src, outline, size) : null;
    const ringCell = ring ? ring.cell : size;
    paintRef.current = () => {
        const frame = frameRef.current;
        const row = (heroId ? ATTACK_ROW : IDLE_ROW) + Math.floor(frame / COLS);
        const col = frame % COLS;
        if (artRef.current) artRef.current.style.backgroundPosition = sheetCellPosition(col, row, size);
        // An outline that is off draws nothing; it takes the cell when it comes on (below).
        if (ringRef.current?.hasAttribute('data-sprite-ring')) {
            ringRef.current.style.backgroundPosition = sheetCellPosition(col, row, ringCell);
        }
    };

    // The cycle (fought or not), the cell size and an outline coming on show at once.
    useLayoutEffect(() => { paintRef.current(); }, [heroId, size, ring?.url, ringCell]);

    // Frame advance: a clock of its own, unrelated to the game's tick: one frame every
    // `frameMs` from when it started, stepped on the shared sprite clock (`onDue`) like a
    // hero's. 8 frames either cycle; a change of cycle keeps counting.
    useEffect(() => {
        if (!isDrawn('enemyAnim')) return undefined;
        const start = performance.now();
        const first = frameRef.current;
        let n = 0;
        return onDue((now) => {
            // Called only once its step is due, so at least one more; the division alone can
            // land a hair short of a boundary it is exactly on.
            n = Math.max(n + 1, Math.floor((now - start) / frameMs));
            frameRef.current = (first + n) % 8;
            paintRef.current();
            return start + (n + 1) * frameMs;
        }, start + frameMs);
    }, [frameMs]);

    // Facing: forced to the working hero's side while fought; an idle enemy's own occasional
    // turn otherwise, due on the same clock. Switching between the two always cancels whatever
    // the other one was waiting for.
    useEffect(() => {
        if (fixed) return undefined;
        if (heroId) {
            const side = BoardState.heroBodyOf(heroId)?.side;
            if (side === FACING.LEFT || side === FACING.RIGHT) setFacing(side);
            return undefined;
        }

        const pause = () => TURN_PAUSE_MS.min + Math.random() * (TURN_PAUSE_MS.max - TURN_PAUSE_MS.min);
        return onDue((now) => {
            setFacing(f => -f);
            return now + pause();
        }, performance.now() + pause());
    }, [heroId, fixed]);

    // Walking by its spawner, it faces the way it walks, and keeps that facing when it stops.
    // The sheets have no walk cycle, so the idle cycle plays while it glides.
    useEffect(() => {
        if (heroId || fixed) return;
        if (walkFacing === FACING.LEFT || walkFacing === FACING.RIGHT) setFacing(walkFacing);
    }, [walkFacing, heroId, fixed]);

    const flip = facing === FACING.RIGHT ? 'scaleX(-1)' : 'none';
    return (
        <div
            className={cn('relative pointer-events-none select-none', className)}
            style={{ width: size, height: size }}
            data-sprite-outline={outline || undefined}
        >
            {/* The outline sheet: always in the tree (an empty box when off),
                so the frame step has it to write to the moment it is wanted.
                It reaches one art pixel past the frame on every side, centred on
                it, so the flip mirrors it about the same middle as the art. */}
            <div
                ref={ringRef}
                aria-hidden="true"
                data-sprite-ring={ring ? outline : undefined}
                className="absolute"
                style={{
                    left: -(ring?.pad || 0),
                    top: -(ring?.pad || 0),
                    width: ringCell,
                    height: ringCell,
                    backgroundImage: ring ? `url("${ring.url}")` : 'none',
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: `${ringCell * COLS}px ${ringCell * ROWS}px`,
                    imageRendering: 'pixelated',
                    transform: flip
                }}
            >
                {ring && <RingCopies thick={ring.thick} unit={ring.unit} />}
            </div>
            {/**
             * A separate element from the one `className` lands on: MatToken's own
             * landing-bounce animation (`gi-token-land`) sets `transform` too, and a CSS
             * animation on the same element would override this inline flip for its 380ms,
             * every time a fought or freshly-turned enemy is re-placed.
             */}
            <div
                ref={artRef}
                className="relative w-full h-full"
                style={{
                    backgroundImage: `url(${src})`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: `${size * COLS}px ${size * ROWS}px`,
                    imageRendering: 'pixelated',
                    transform: flip
                }}
                role="img"
                aria-label={alt}
            />
        </div>
    );
};
