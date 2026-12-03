import { memo, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { useActiveDrag } from '../../dnd/DndKit.jsx';
import { DRAG_KIND, DRAG_OVERLAY_Z } from '../../dnd/dragConstants.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { useMatFit } from './MatFitContext.jsx';
import { boardScaleAt } from '../base/TokenSprite.jsx';
import { MAT_EDGE } from './groundScreen.js';
import { matW } from '../../../config/matGeometry.js';
import { pixelRingCells } from './pixelRing.js';
import { snapToArt } from './reachDot.js';
import { matRectForDrag } from './matPoint.js';
import { useTokenDragLanding } from './MatRings.jsx';
import * as BoardState from '../../../systems/board/BoardState.js';
import { hitRadiusOf, minGap } from '../../../systems/board/MatPlacement.js';

/**
 * The hitbox arcs of a Token drag (the owner's look C, as arcs): where the carried Token's hitbox
 * (`hitRadiusOf`) and a neighbour's nearly touch, a short pale blue arc, two art pixels wide, on
 * each of the two circles, brightest where they are closest and fading out along the circle. Only
 * the stretch of each circle within `RING_LOOK.reach` of the other hitbox is drawn, so two Tokens
 * further apart than that show nothing, and a full circle is never drawn.
 * Drawn over the Token in the hand (above the drag overlay), so the arc between the two reads.
 */
export const RING_LOOK = Object.freeze({
    colour: '#bfefff',
    /** Opacity where the two hitboxes touch or overlap. */
    peak: 0.95,
    /** Art pixels wide. */
    width: 2,
    /**
     * How close, in mat units, a stretch of one circle must come to the other hitbox to be drawn:
     * the arc fades from `peak` where they touch to nothing at this distance. Two 1×1 Tokens edge to
     * edge light about 40° either side of the touching point; 24 u apart, nothing.
     */
    reach: 24
});

/** Over the drag overlay, so the arcs show on the carried sprite too. */
const OVER_THE_HAND_Z = DRAG_OVERLAY_Z + 1;

/** Smooth 0 → 1, flat at both ends, so the arc's tips fade softly. */
const smooth = (t) => t * t * (3 - 2 * t);

/**
 * The rings a drag shows, in mat units: the carried Token's first, then each neighbour whose hitbox
 * is within `RING_LOOK.reach` of touching it. Each ring lists what it meets: the other's centre as
 * an offset from its own (`dx`, `dy`) and `touch`, how far from that centre this circle touches it
 * (the closest the two may legally stand, less this ring's radius).
 * Pure apart from the Token list it is handed.
 */
export function hitboxRingsAt(typeId, landing, tokens, movingId = null) {
    const r = hitRadiusOf(typeId);
    const mine = { id: movingId, x: landing.x, y: landing.y, r, meets: [] };
    const out = [mine];
    for (const t of tokens) {
        if (t.id === movingId || !Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;
        const dx = t.x - landing.x;
        const dy = t.y - landing.y;
        const closest = minGap(typeId, t.typeId);
        if (Math.hypot(dx, dy) - closest > RING_LOOK.reach) continue;
        const rt = hitRadiusOf(t.typeId);
        mine.meets.push({ dx, dy, touch: closest - r });
        out.push({ id: t.id, x: t.x, y: t.y, r: rt, meets: [{ dx: -dx, dy: -dy, touch: closest - rt }] });
    }
    return out;
}

/**
 * One ring's arcs as SVG paths grouped by opacity, in art pixels round its centre: of the ring's
 * cells (`rPx` art pixels, `RING_LOOK.width` wide), only those within `RING_LOOK.reach` of a hitbox
 * it meets, brighter the closer. `artScale` is mat units per art pixel.
 * @returns {Array<[number, string]>} [opacity, path] pairs; none when nothing is near
 */
export function ringPaths(rPx, meets, artScale) {
    const levels = new Map();
    if (!meets.length) return [];
    for (let w = 0; w < RING_LOOK.width; w++) {
        for (const [x, y] of pixelRingCells(rPx - w)) {
            let s = 0;
            for (const m of meets) {
                const off = Math.hypot(x * artScale - m.dx, y * artScale - m.dy) - m.touch;
                const t = 1 - Math.max(0, off) / RING_LOOK.reach;
                if (t > 0) s = Math.max(s, smooth(t));
            }
            // Ten steps of opacity keep a ring to a handful of paths.
            const alpha = Math.round(RING_LOOK.peak * s * 10) / 10;
            if (alpha <= 0) continue;
            levels.set(alpha, (levels.get(alpha) || '') + `M${x} ${y}h1v1h-1z`);
        }
    }
    return [...levels.entries()];
}

export const HitboxRings = memo(function HitboxRings({ matRef, boardTokens = null }) {
    const { isDragging, activePayload } = useActiveDrag();
    if (!isDragging || activePayload?.kind !== DRAG_KIND.TOKEN) return null;
    return <Rings matRef={matRef} payload={activePayload} boardTokens={boardTokens} />;
});

function Rings({ matRef, payload, boardTokens }) {
    const landing = useTokenDragLanding(matRef);
    const mat = useMatSize();
    const artScale = boardScaleAt(useMatFit());
    // ⚠️ Worked out only when the landing moves a whole mat unit or the mat changes, never per frame.
    const lx = landing ? Math.round(landing.x) : null;
    const ly = landing ? Math.round(landing.y) : null;
    const rings = useMemo(() => {
        if (lx === null) return null;
        const list = hitboxRingsAt(payload.typeId, { x: lx, y: ly }, BoardState.tokens(), payload.from?.instanceId || null);
        return list
            .map(ring => ({ ...ring, paths: ringPaths(Math.round(ring.r / artScale), ring.meets, artScale) }))
            .filter(ring => ring.paths.length);
    }, [lx, ly, artScale, payload, boardTokens]); // eslint-disable-line react-hooks/exhaustive-deps
    const rect = matRef?.current ? matRectForDrag(matRef.current, payload) : null;
    if (!rings?.length || !rect || !(rect.width > 0) || typeof document === 'undefined') return null;
    const s = rect.width / matW();
    // The drag overlay is outside the mat's stacking context, so to draw over it the arcs leave the
    // mat too: a layer on the page, over the mat's box on screen, at the mat's own scale.
    return createPortal(
        <div
            data-hitbox-rings
            aria-hidden="true"
            className="fixed pointer-events-none overflow-hidden"
            style={{
                left: rect.left,
                top: rect.top,
                width: mat.w,
                height: mat.h,
                transform: `scale(${s})`,
                transformOrigin: '0 0',
                zIndex: OVER_THE_HAND_Z,
                borderRadius: MAT_EDGE.radius
            }}
        >
            <svg className="absolute left-0 top-0 overflow-visible" width={mat.w} height={mat.h}>
                <g shapeRendering="crispEdges">
                    {rings.map(ring => {
                        const ox = snapToArt(ring.x, artScale);
                        const oy = snapToArt(ring.y, artScale);
                        return (
                            <g key={ring.id || 'carried'} data-hitbox-ring={ring.id || 'carried'}>
                                {ring.paths.map(([alpha, d]) => (
                                    <path key={alpha} d={d} transform={`translate(${ox} ${oy}) scale(${artScale})`} fill={RING_LOOK.colour} fillOpacity={alpha} />
                                ))}
                            </g>
                        );
                    })}
                </g>
            </svg>
        </div>,
        document.body
    );
}
