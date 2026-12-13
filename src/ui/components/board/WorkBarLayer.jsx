import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MAT_Z } from './matLayers.js';
import { useMatFit } from './MatFitContext.jsx';
import { useTokenState } from './tokenEvents.js';
import { watchWorkBar } from './workBar.js';
import { nodeWaitOf, COUNTDOWN_POLL_MS } from './nodeCountdown.js';
import { onPoll } from './frameClock.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { BAR, barCells, barPlace, cycleText, plateUnit, workBarOf } from './matMarks.js';
import { boardScaleAt } from '../base/TokenSprite.jsx';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { countdownText } from '../../../utils/Formatters.js';

/** The slot a bar is centred in, in mat units: wider than any bar, so it never wraps. */
const SLOT_W = 200;

/** How many art pixels of a bar's inside a wait `left` of `total` fills: rounded up, so it empties only at the end. */
export const drainSteps = (left, total, steps) => (total > 0 ? Math.ceil(Math.max(0, Math.min(1, left / total)) * steps - 1e-9) : 0);

/**
 * Widen a bar to its time in whole art pixels when the time is wider than it (`barCells`), heard
 * from a ResizeObserver on the time: the size comes after the browser's own layout, never read by
 * a frame of ours, and only when the time's width changes. `onCells(cells)` hears the outside width.
 */
function useBarCells(outerRef, textRef, art, onCells) {
    const hear = useRef(onCells);
    hear.current = onCells;
    useLayoutEffect(() => {
        const outer = outerRef.current;
        const text = textRef.current;
        if (!outer || !text || typeof ResizeObserver !== 'function') return undefined;
        let cells = barCells(0);
        const ro = new ResizeObserver((entries) => {
            const box = entries[entries.length - 1]?.contentRect;
            const next = barCells(box ? box.width / art : 0);
            if (next === cells) return;
            cells = next;
            outer.style.width = `${cells * art}px`;
            hear.current?.(cells);
        });
        ro.observe(text);
        return () => ro.disconnect();
    }, [outerRef, textRef, art]);
}

/**
 * One bar on the mat at `art` mat units an art pixel (`kind` `work` or `wait`): the stepped black
 * edge, the dark inside (`trackRef`, whose fill its owner writes) and the time on it (`textRef`, or
 * `text`), in the mat's small bold type at plate unit `u`. `onCells` hears its outside width when
 * the time widens it.
 */
const MatBar = memo(function MatBar({ kind, art, u, trackRef, textRef, text = null, onCells, outerProps, trackProps, textProps }) {
    const outerRef = useRef(null);
    const ownText = useRef(null);
    const timeRef = textRef || ownText;
    useBarCells(outerRef, timeRef, art, onCells);
    return (
        <div
            ref={outerRef}
            className={kind === 'work' ? 'gi-bar gi-bar-work shrink-0' : 'gi-bar gi-bar-wait shrink-0'}
            style={{ '--bar-u': `${art}px`, width: barCells(0) * art, height: (BAR.H + 2 * BAR.EDGE) * art }}
            {...outerProps}
        >
            <div ref={trackRef} aria-hidden="true" className="gi-bar-track" {...trackProps} />
            <span
                className="gi-bar-time font-bold tabular-nums text-white"
                // The kit's small size, counter-scaled so the pixel font lands on whole screen pixels.
                style={{ fontSize: `calc(var(--font-size-xxs, 14px) * ${u})` }}
            >
                <span ref={timeRef} {...textProps}>{text}</span>
            </span>
        </div>
    );
});

/**
 * The work bar itself, at `art` mat units an art pixel: white with the names' shimmer, its fill
 * painted by the Token's own work bar model (`TokenBubbles` keeps it and feeds it the engine's
 * events) on the shared step clock, the time one cycle takes (`time`) written on it. Grey while
 * `blocked`.
 */
export const WorkBarTrack = memo(function WorkBarTrack({ instanceId, blocked = false, art = 2, u = 1, time = null }) {
    const elRef = useRef(null);
    const steps = useRef(BAR.W);
    const held = useRef(null);
    useLayoutEffect(() => {
        const stop = watchWorkBar(instanceId, (bar) => {
            held.current?.attach(null);
            held.current = bar;
            bar?.attach(elRef.current, steps.current);
        });
        return () => {
            stop();
            held.current?.attach(null);
            held.current = null;
        };
    }, [instanceId]);
    const onCells = (cells) => {
        steps.current = cells - 2 * BAR.EDGE;
        held.current?.attach(elRef.current, steps.current);
    };
    return (
        <MatBar
            kind="work"
            art={art}
            u={u}
            trackRef={elRef}
            text={time}
            onCells={onCells}
            outerProps={{ 'data-work-bar-outline': '' }}
            trackProps={{ 'data-work-bar': instanceId, 'data-work-bar-blocked': blocked ? 'true' : undefined }}
            textProps={time ? { 'data-work-cycle': instanceId } : undefined}
        />
    );
});

/** The cycle's length the Token's bar model knows: set when the engine says one, never per tick. */
function useCycleLength(instanceId) {
    const [ms, setMs] = useState(null);
    useEffect(() => {
        let stopLength = null;
        const stop = watchWorkBar(instanceId, (bar) => {
            stopLength?.();
            stopLength = bar ? bar.watchLength(setMs) : null;
        });
        return () => {
            stop();
            stopLength?.();
        };
    }, [instanceId]);
    return ms;
}

const BAR_ROUTES = Object.freeze([
    BOARD_EVENTS.ALERT_CHANGED,             // blocked, or going again
    BOARD_EVENTS.HERO_MOVED                 // the hero arrived, or came round the other side
]);

/**
 * One worked Token's work bar, the time one cycle takes on it ("3s"). Read only on the events
 * about that Token. Takes no pointer: nothing on it is a button, and it has no tooltip (the
 * Token's card says the rest).
 */
const WorkBar = memo(function WorkBar({ tokenId, heroId, x, y, typeId, fit, matH }) {
    const bar = useTokenState(tokenId, () => workBarOf(tokenId), () => ({
        byId: BAR_ROUTES,
        byKey: [{ event: BOARD_EVENTS.HERO_MOVED, field: 'heroId', key: heroId }],
        broadcast: [ENGINE_EVENTS.GAME_RESET]
    }));
    const ms = useCycleLength(tokenId);
    if (!bar || x == null) return null;
    const art = boardScaleAt(fit);
    const place = barPlace({ x, y, typeId: bar.typeId || typeId, side: bar.side, fit, matH, width: SLOT_W });
    return (
        <div
            data-work-bar-slot={tokenId}
            className="absolute flex justify-center pointer-events-none"
            style={{ left: place.left, top: place.top, width: place.width }}
        >
            <div data-work-strip={tokenId} className="flex">
                <WorkBarTrack instanceId={tokenId} blocked={bar.blocked} art={art} u={plateUnit(fit)} time={cycleText(ms)} />
            </div>
        </div>
    );
});

/**
 * A hovered Token's wait (`nodeCountdown.js` says which): a violet bar draining as its time runs
 * out, the time left on it ("34s"), centred under the Token. Re-read from the engine once a second
 * on the poll clock and written only when the filled length or the time shown changes; mounted
 * only for the Token the pointer rests on.
 */
const WaitBar = memo(function WaitBar({ tokenId, x, y, typeId, fit, matH }) {
    const trackRef = useRef(null);
    const textRef = useRef(null);
    const steps = useRef(BAR.W);
    const repaint = useRef(null);
    const art = boardScaleAt(fit);
    useLayoutEffect(() => {
        let fill = null;
        let words = null;
        const paint = (force = false) => {
            const at = nodeWaitOf(BoardState.getTokenById(tokenId));
            const n = at ? drainSteps(at.inMs, at.totalMs, steps.current) : 0;
            const text = at ? countdownText(at.inMs) : '';
            const bar = trackRef.current;
            if (bar && (force || n !== fill)) {
                fill = n;
                bar.style.setProperty('--work-bar-fill', String(n / steps.current));
                bar.setAttribute('data-wait-bar-fill', String(n));
            }
            if (textRef.current && text !== words) {
                words = text;
                textRef.current.textContent = text;
            }
        };
        repaint.current = () => paint(true);
        paint();
        return onPoll(paint, COUNTDOWN_POLL_MS);
    }, [tokenId]);
    const onCells = (cells) => {
        steps.current = cells - 2 * BAR.EDGE;
        repaint.current?.();
    };
    if (x == null) return null;
    const place = barPlace({ x, y, typeId, side: 0, fit, matH, width: SLOT_W });
    return (
        <div
            data-wait-bar-slot={tokenId}
            className="absolute flex justify-center pointer-events-none"
            style={{ left: place.left, top: place.top, width: place.width }}
        >
            <div data-work-strip={tokenId} className="flex">
                <MatBar
                    kind="wait"
                    art={art}
                    u={plateUnit(fit)}
                    trackRef={trackRef}
                    textRef={textRef}
                    onCells={onCells}
                    trackProps={{ 'data-wait-bar': tokenId }}
                    textProps={{ 'data-wait-time': tokenId }}
                />
            </div>
        </div>
    );
});

/**
 * The bars on the mat, in one layer over the floor loot (`MAT_Z.WORK_BAR`): in a Token's own box
 * the loot lying at its feet would cover it. `bars` are `{ tokenId, heroId, typeId, x, y, wait? }`: a
 * work bar for each hero at work (not in a fight), and the wait bar of the Token the pointer rests
 * on (`wait`), which stands in its work bar's place for the hover. The layer takes no pointer: a
 * press goes to whatever is under the bar.
 * A fight has none: its button stands between the two fighters' health bars (`FightLayer`).
 */
export const WorkBarLayer = memo(function WorkBarLayer({ bars }) {
    const fit = useMatFit() || 1;
    const mat = useMatSize();
    return (
        <div
            data-work-bars
            className="absolute left-0 top-0 w-0 h-0 pointer-events-none"
            style={{ zIndex: MAT_Z.WORK_BAR }}
        >
            {bars.map(b => (b.wait ? (
                <WaitBar
                    key={`wait-${b.tokenId}`}
                    tokenId={b.tokenId}
                    typeId={b.typeId}
                    x={b.x}
                    y={b.y}
                    fit={fit}
                    matH={mat.h}
                />
            ) : (
                <WorkBar
                    key={b.tokenId}
                    tokenId={b.tokenId}
                    heroId={b.heroId}
                    typeId={b.typeId}
                    x={b.x}
                    y={b.y}
                    fit={fit}
                    matH={mat.h}
                />
            )))}
        </div>
    );
});
