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
 * ⚠️ PROTOTYPE for the owner's pick (brief 1020 H2, T-821), off unless a look is switched on:
 * `globalThis.__hitboxRingLook = 'A' | 'B' | 'C'` before a drag (the capture script's switch,
 * `docs/active/research/hitbox_rings/capture_game.mjs`). Not a feature yet: the real build waits for
 * the owner's pick, and this file goes or becomes it.
 *
 * During a Token drag, its hitbox (`hitRadiusOf`) as a faint pixel circle on its landing, and the
 * same round each Token near it (within one Token's width of touching). Where two circles meet or
 * would meet, both brighten at the meeting point, more the closer they are.
 */
export const HITBOX_LOOKS = Object.freeze({
    // Faint white, one art pixel; the meeting point a short, sharp white arc.
    A: { colour: '#ffffff', base: 0.22, peak: 1, width: 1, spread: 24, soft: false, shadow: false, spark: false },
    // Gold over its black shadow, as the reach ring; the meeting point a solid gold arc with a spark between.
    B: { colour: '#f2c14e', base: 0.4, peak: 1, width: 1, spread: 32, soft: false, shadow: true, spark: true },
    // Pale blue, two art pixels; the meeting point a wide, soft glow.
    C: { colour: '#bfefff', base: 0.16, peak: 0.95, width: 2, spread: 60, soft: true, shadow: false, spark: false }
});

const lookNow = () => HITBOX_LOOKS[globalThis.__hitboxRingLook] || null;

export const HitboxRings = memo(function HitboxRings({ matRef }) {
    const { isDragging, activePayload } = useActiveDrag();
    if (!isDragging || activePayload?.kind !== DRAG_KIND.TOKEN || !lookNow()) return null;
    return <Rings matRef={matRef} payload={activePayload} />;
});

/** Each ring's cells grouped by how bright they are, so a ring is a handful of paths. */
function ringPaths(rPx, meets, look) {
    const levels = new Map();
    const cells = [];
    for (let w = 0; w < look.width; w++) cells.push(...pixelRingCells(rPx - w));
    const spread = (look.spread * Math.PI) / 180;
    for (const [x, y] of cells) {
        const a = Math.atan2(y + 0.5, x + 0.5);
        let s = 0;
        for (const m of meets) {
            let d = Math.abs(a - m.angle);
            if (d > Math.PI) d = 2 * Math.PI - d;
            if (d >= spread) continue;
            const t = d / spread;
            const fall = look.soft ? (Math.cos(t * Math.PI) + 1) / 2 : 1 - t * t;
            s = Math.max(s, m.k * fall);
        }
        const alpha = Math.round((look.base + (look.peak - look.base) * s) * 10) / 10;
        if (!levels.has(alpha)) levels.set(alpha, '');
        levels.set(alpha, levels.get(alpha) + `M${x} ${y}h1v1h-1z`);
    }
    return [...levels.entries()];
}

function Rings({ matRef, payload }) {
    const landing = useTokenDragLanding(matRef);
    const mat = useMatSize();
    const artScale = boardScaleAt(useMatFit());
    const look = lookNow();
    const key = landing ? `${Math.round(landing.x)}|${Math.round(landing.y)}|${artScale}|${globalThis.__hitboxRingLook}` : '';
    const rings = useMemo(() => {
        if (!landing || !look) return null;
        const typeId = payload.typeId;
        const movingId = payload.from?.instanceId || null;
        const range = 2 * roomRadiusOf(typeId);
        const mine = { x: landing.x, y: landing.y, r: hitRadiusOf(typeId), meets: [] };
        const out = [mine];
        const sparks = [];
        for (const t of BoardState.tokens()) {
            if (t.id === movingId || !Number.isFinite(t.x)) continue;
            const dx = t.x - landing.x;
            const dy = t.y - landing.y;
            const d = Math.hypot(dx, dy);
            const gap = d - minGap(typeId, t.typeId);
            if (gap > range) continue;
            const k = Math.max(0, Math.min(1, 1 - gap / range));
            const angle = Math.atan2(dy, dx);
            const r = hitRadiusOf(t.typeId);
            mine.meets.push({ angle, k });
            out.push({ x: t.x, y: t.y, r, meets: [{ angle: angle + Math.PI, k }] });
            if (look.spark && k >= 0.85 && d > 0) {
                const mid = mine.r + (d - mine.r - r) / 2;
                sparks.push({ x: landing.x + (dx / d) * mid, y: landing.y + (dy / d) * mid, k });
            }
        }
        return { rings: out.map(ring => ({ ...ring, paths: ringPaths(Math.round(ring.r / artScale), ring.meets, look) })), sparks };
    }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
    if (!rings) return null;
    const off = (ring) => ({ ox: snapToArt(ring.x, artScale), oy: snapToArt(ring.y, artScale) });
    return (
        <div
            data-hitbox-rings={globalThis.__hitboxRingLook}
            aria-hidden="true"
            className="absolute left-0 top-0 pointer-events-none overflow-hidden"
            style={{ width: mat.w, height: mat.h, zIndex: MAT_Z.RINGS, borderRadius: MAT_EDGE.radius }}
        >
            <svg className="absolute left-0 top-0 overflow-visible" width={mat.w} height={mat.h}>
                <g shapeRendering="crispEdges">
                    {rings.rings.map((ring, i) => {
                        const { ox, oy } = off(ring);
                        return (
                            <g key={i}>
                                {look.shadow && ring.paths.map(([alpha, d]) => (
                                    <path key={`s${alpha}`} d={d} transform={`translate(${ox + artScale} ${oy + artScale}) scale(${artScale})`} fill="#000" fillOpacity={alpha * 0.7} />
                                ))}
                                {ring.paths.map(([alpha, d]) => (
                                    <path key={alpha} d={d} transform={`translate(${ox} ${oy}) scale(${artScale})`} fill={look.colour} fillOpacity={alpha} />
                                ))}
                            </g>
                        );
                    })}
                    {rings.sparks.map((s, i) => {
                        const { ox, oy } = off(s);
                        return (
                            <path
                                key={`k${i}`}
                                d="M0 -1h1v1h1v1h-1v1h-1v-1h-1v-1h1z"
                                transform={`translate(${ox} ${oy}) scale(${artScale})`}
                                fill="#fff6c8"
                            />
                        );
                    })}
                </g>
            </svg>
        </div>
    );
}
