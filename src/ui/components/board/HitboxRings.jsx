import { memo, useMemo } from 'react';
import { useActiveDrag } from '../../dnd/DndKit.jsx';
import { DRAG_KIND } from '../../dnd/dragConstants.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { useMatFit } from './MatFitContext.jsx';
import { boardScaleAt } from '../base/TokenSprite.jsx';
import { MAT_Z } from './matLayers.js';
import { MAT_EDGE } from './groundScreen.js';
import { pixelRingCells } from './pixelRing.js';
import { snapToArt } from './reachDot.js';
import { useTokenDragLanding } from './MatRings.jsx';
import * as BoardState from '../../../systems/board/BoardState.js';
import { hitRadiusOf, minGap, roomRadiusOf } from '../../../systems/board/MatPlacement.js';

/**
 * The hitbox rings of a Token drag (owner's look C, 2026-12-01): the carried Token's hitbox
 * (`hitRadiusOf`) as a faint pale blue pixel circle, two art pixels wide, on its landing, and the
 * same round each Token near it (within one Token's width of touching). Where two circles meet or
 * would meet, both brighten in a wide soft glow, more the closer they are.
 * The carried Token's own ring is drawn on the mat, so it shows round its ghost, not over it.
 */
export const RING_LOOK = Object.freeze({ colour: '#bfefff', base: 0.16, peak: 0.95, width: 2, spread: 60 });

/** How far beyond touching a neighbour still shows its ring: one Token's width (the carried one's). */
export const nearRange = (typeId) => 2 * roomRadiusOf(typeId);

/**
 * The rings a drag shows, in mat units: the carried Token's first, then each neighbour's, each with
 * the directions it meets the other in and how close (`k`, 0 at the range's edge, 1 touching).
 * Pure apart from the Token list it is handed.
 */
export function hitboxRingsAt(typeId, landing, tokens, movingId = null) {
    const range = nearRange(typeId);
    const mine = { id: movingId, x: landing.x, y: landing.y, r: hitRadiusOf(typeId), meets: [] };
    const out = [mine];
    for (const t of tokens) {
        if (t.id === movingId || !Number.isFinite(t.x) || !Number.isFinite(t.y)) continue;
        const dx = t.x - landing.x;
        const dy = t.y - landing.y;
        const gap = Math.hypot(dx, dy) - minGap(typeId, t.typeId);
        if (gap > range) continue;
        const k = Math.max(0, Math.min(1, 1 - gap / range));
        const angle = Math.atan2(dy, dx);
        mine.meets.push({ angle, k });
        out.push({ id: t.id, x: t.x, y: t.y, r: hitRadiusOf(t.typeId), meets: [{ angle: angle + Math.PI, k }] });
    }
    return out;
}

/**
 * One ring's cells (`rPx` art pixels, `RING_LOOK.width` wide) as SVG paths grouped by opacity: faint
 * everywhere, rising in a soft cosine glow towards each meeting direction.
 * @returns {Array<[number, string]>} [opacity, path] pairs
 */
export function ringPaths(rPx, meets) {
    const levels = new Map();
    const spread = (RING_LOOK.spread * Math.PI) / 180;
    for (let w = 0; w < RING_LOOK.width; w++) {
        for (const [x, y] of pixelRingCells(rPx - w)) {
            const a = Math.atan2(y + 0.5, x + 0.5);
            let s = 0;
            for (const m of meets) {
                let d = Math.abs(a - m.angle);
                if (d > Math.PI) d = 2 * Math.PI - d;
                if (d < spread) s = Math.max(s, m.k * (Math.cos((d / spread) * Math.PI) + 1) / 2);
            }
            // Ten steps of opacity keep a ring to a handful of paths.
            const alpha = Math.round((RING_LOOK.base + (RING_LOOK.peak - RING_LOOK.base) * s) * 10) / 10;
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
        return list.map(ring => ({ ...ring, paths: ringPaths(Math.round(ring.r / artScale), ring.meets) }));
    }, [lx, ly, artScale, payload, boardTokens]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!rings) return null;
    return (
        <div
            data-hitbox-rings
            aria-hidden="true"
            className="absolute left-0 top-0 pointer-events-none overflow-hidden"
            style={{ width: mat.w, height: mat.h, zIndex: MAT_Z.RINGS, borderRadius: MAT_EDGE.radius }}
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
        </div>
    );
}
