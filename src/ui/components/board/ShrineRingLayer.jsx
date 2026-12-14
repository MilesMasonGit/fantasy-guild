import { memo, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from 'react';
import { useMatSize } from '../../hooks/useMatSize.js';
import { useMatFit } from './MatFitContext.jsx';
import { boardScaleAt } from '../base/TokenSprite.jsx';
import { MAT_Z } from './matLayers.js';
import { MAT_EDGE } from './groundScreen.js';
import { snapToArt } from './reachDot.js';
import { onFrame } from './frameClock.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { UI_EVENTS } from '../../../systems/core/engineEvents.js';
import { isDrawn } from '../../dev/perf/drawSwitches.js';
import {
    subscribeShrineRings, currentShrineRings, dropShrineRings, watchShrineRings, shrineRingFrame, drawShrineRingFrame,
    shrineRingExtent, ringReachArt, lightsDue, SHRINE_RING_END_MS
} from './shrineRing.js';

/**
 * The shrine rings playing (`shrineRing.js`), each a canvas of one pixel per art pixel centred on
 * its shrine's centre cell, scaled up to the mat's art scale with no smoothing. Over the Tokens with
 * the reach rings (`MAT_Z.RINGS`), clipped to the mat, never in the pointer's way. On the frame clock
 * only while a ring plays, and written only on a frame whose radius or strength has changed; each
 * Token the ring passes is told to light up (`UI_TOKEN_FX` `blessed`). A ring is let go once played
 * out; with none left the layer draws nothing and asks for no frames.
 */
export const ShrineRingLayer = memo(function ShrineRingLayer() {
    const list = useSyncExternalStore(subscribeShrineRings, currentShrineRings);
    const mat = useMatSize();
    const artScale = boardScaleAt(useMatFit());
    const canvases = useRef(new Map());
    /** By ring id: how far its lights have got (`next`) and what it last drew. */
    const progress = useRef(new Map());

    useEffect(() => watchShrineRings(), []);

    useLayoutEffect(() => {
        const live = new Set(list.map(r => r.id));
        for (const id of [...progress.current.keys()]) if (!live.has(id)) progress.current.delete(id);
        if (!list.length) return undefined;
        let stop = null;
        const draw = (now) => {
            const done = [];
            for (const ring of list) {
                const t = now - ring.at;
                let p = progress.current.get(ring.id);
                if (!p) {
                    p = { next: 0, drawn: null };
                    progress.current.set(ring.id, p);
                }
                for (const instanceId of lightsDue(ring, p, t)) {
                    if (isDrawn('tokenFx')) EventBus.publish(UI_EVENTS.UI_TOKEN_FX, { instanceId, fx: 'blessed' });
                }
                if (t >= SHRINE_RING_END_MS) { done.push(ring.id); continue; }
                const el = canvases.current.get(ring.id);
                const g = el?.getContext?.('2d');
                if (!g) continue;
                const reachArt = ringReachArt(ring, artScale);
                const frame = shrineRingFrame(Math.max(0, t), reachArt);
                const drawn = `${frame.r}|${frame.alpha}|${artScale}`;
                if (drawn === p.drawn) continue;
                p.drawn = drawn;
                const e = shrineRingExtent(reachArt);
                el.style.transform = `translate(${snapToArt(ring.x, artScale) - e * artScale}px, ${snapToArt(ring.y, artScale) - e * artScale}px)`;
                el.style.visibility = '';
                g.clearRect(0, 0, el.width, el.height);
                drawShrineRingFrame(g, frame, e, e);
            }
            if (done.length) {
                if (stop) stop();
                stop = null;
                dropShrineRings(done);
            }
        };
        draw(performance.now());
        stop = onFrame(draw);
        return () => {
            if (stop) stop();
            stop = null;
        };
    }, [list, artScale]);

    if (!list.length) return null;
    return (
        <div
            data-shrine-ring-layer
            aria-hidden="true"
            className="absolute left-0 top-0 pointer-events-none overflow-hidden"
            style={{ width: mat.w, height: mat.h, zIndex: MAT_Z.RINGS, borderRadius: MAT_EDGE.radius }}
        >
            {list.map(ring => {
                const side = 2 * shrineRingExtent(ringReachArt(ring, artScale)) + 1;
                return (
                    <canvas
                        key={ring.id}
                        data-shrine-ring={ring.instanceId}
                        ref={el => { if (el) canvases.current.set(ring.id, el); else canvases.current.delete(ring.id); }}
                        width={side}
                        height={side}
                        className="absolute left-0 top-0 pointer-events-none"
                        style={{ width: side * artScale, height: side * artScale, imageRendering: 'pixelated', visibility: 'hidden' }}
                    />
                );
            })}
        </div>
    );
});
