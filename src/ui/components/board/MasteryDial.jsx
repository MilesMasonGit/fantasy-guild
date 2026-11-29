import { memo } from 'react';
import { DIAL_ART, DIAL_SCALE, dialRuns, dialProgress } from './masteryDial.js';

const SIZE = DIAL_ART * DIAL_SCALE;

/**
 * A kind's mastery dial (the owner's pick A): the level written in the middle, a ring of gold
 * filling clockwise from the top as the next level nears, all gold and the level gold once mastered.
 * Hard pixels: each art pixel a 2 px square.
 * @param {{ level: number, intoLevel: number, levelXp: number, mastered: boolean }} mastery
 */
export const MasteryDial = memo(function MasteryDial({ mastery }) {
    const progress = dialProgress(mastery);
    const runs = dialRuns(progress);
    return (
        <span
            data-mastery-dial={mastery.level}
            data-dial-progress={Math.round(progress * 100)}
            data-dial-mastered={mastery.mastered ? 'true' : undefined}
            className="relative shrink-0 inline-block"
            style={{ width: SIZE, height: SIZE }}
        >
            <svg
                aria-hidden="true"
                width={SIZE}
                height={SIZE}
                viewBox={`0 0 ${DIAL_ART} ${DIAL_ART}`}
                shapeRendering="crispEdges"
                className="absolute inset-0"
            >
                {runs.map(run => <rect key={`${run.x}_${run.y}`} x={run.x} y={run.y} width={run.w} height={1} fill={run.colour} />)}
            </svg>
            <span
                data-dial-level
                className="absolute inset-0 flex items-center justify-center ui-text-body tabular-nums leading-none"
                style={{ color: mastery.mastered ? 'var(--color-ui-gold)' : '#ffffff' }}
            >
                {mastery.level}
            </span>
        </span>
    );
});
