import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useActiveDrag, snapshotDndRegions, surfaceWithinRegions } from '../../dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE } from '../../dnd/dragConstants.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { useMatFit } from './MatFitContext.jsx';
import { boardScaleAt, tokenSizeFor, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { MAT_Z } from './matLayers.js';
import { pointerToMat, matRectForDrag } from './matPoint.js';
import { dashedLinePath, MARCH_PX_PER_S } from './orderLine.js';
import * as HeroMotion from '../../../systems/board/HeroMotion.js';
import { matW } from '../../../config/matGeometry.js';
import { createOrderAim } from './orderAim.js';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { SpeechFrame, tailInset, speechTailDrop } from './SpeechFrame.jsx';
import { keepInMat, guessCalloutSize } from './calloutPlace.js';
import { SPEECH_TONE } from './speechTone.js';
import { plateUnit } from './matMarks.js';
import { calloutTopOf } from './CalloutLayer.jsx';
import { setHintTarget, requirementOf, requirementWords } from './dragHints.js';
import { columnPlace, tokenSpeechAt, subscribeHeroColumns, heroColumnsVersion } from './speechColumns.js';
import { NeedWords, markMatPx } from './DragMarks.jsx';
import { opaqueBoundsOf } from '../../utils/alphaHitTest.js';
import { onFrame } from './frameClock.js';
import { createGhostSnap, snapShift } from './ghostSnap.js';

/** The line: one art pixel of gold over a black copy one art pixel down-right, as the camp ring. */
const LINE_GOLD = 'var(--color-gi-gold)';
const LINE_SHADOW = '#000';

const reducedMotion = () => typeof window !== 'undefined'
    && !!window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;

/** Whether a drag carries a hero (their flag, picked up by itself, their figure or their roster tab). */
const carriesHero = (payload) => !!payload?.heroId && payload.kind === DRAG_KIND.FLAG;

/**
 * While a hero is carried to a new job, a dashed line from where they stand on the mat to the
 * point they would be sent to (the pointer: the drop's own point), its dashes marching towards it.
 * Over a Token the hero can work, the carried flag and the line's end snap to the Token's centre;
 * over one they cannot, a red bubble over it says why ("Needs Pickaxe"), as the drop would. Over a
 * Token that asks a skill, what it asks ("Req. Mining 50, Pickaxe") stands centred over its sprite,
 * under that bubble; the carried hero's own marks stand over their head (`MatHero`).
 * Nothing is mounted at rest; while carried, one `<svg>` whose two paths are rewritten once per
 * animation frame (`frameClock.onFrame`, paused with the drawing), and the ghost moved, never
 * through React: only the bubble and marks are React's, redrawn as the Token under the pointer
 * changes (`orderAim.js`). A hero with no figure on the mat (none today: every hero stands on it)
 * draws no line. Under reduced motion the dashes stand still.
 */
export const OrderDragLine = memo(function OrderDragLine({ matRef }) {
    const { isDragging, activePayload } = useActiveDrag();
    if (!isDragging || !carriesHero(activePayload)) return null;
    return <MarchingLine heroId={activePayload.heroId} session={activePayload} matRef={matRef} />;
});

export { snapShift };

function MarchingLine({ heroId, session, matRef }) {
    const mat = useMatSize();
    const fit = useMatFit();
    const artScale = boardScaleAt(fit);
    const goldRef = useRef(null);
    const shadowRef = useRef(null);
    const [target, setTarget] = useState(null);

    useEffect(() => {
        let pointer = null;
        let stopFrames = null;
        let last = '';
        const ghost = createGhostSnap(`[data-order-ghost="${heroId}"]`);
        const regions = snapshotDndRegions();
        let aimed = null;
        const aim = createOrderAim(heroId);
        const still = reducedMotion();
        const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
        const stop = () => { stopFrames?.(); stopFrames = null; };
        const onMove = (e) => {
            pointer = { x: e.clientX, y: e.clientY };
        };
        function draw(now) {
            const from = HeroMotion.heroPointOf(heroId);
            const matEl = matRef?.current || null;
            // Over the bar, the Bank's column or a drawer a drop gives no order, so nothing here
            // says it would. Worked out here, not from the provider's surface, so crossing a region redraws nothing.
            const overDrawer = pointer && surfaceWithinRegions(pointer.x, pointer.y, regions) === DND_SURFACE.DRAWER;
            // The mat's box, read once per drag (`session`), never per frame.
            const rect = pointer && matEl && !overDrawer ? matRectForDrag(matEl, session) : null;
            const at = rect ? pointerToMat(pointer, rect) : null;
            // The drop's own hit test, on the pointer: snapping moves the flag, never the aim.
            const aimNow = aim(at);
            if (aimNow !== aimed) {
                aimed = aimNow;
                setTarget(aimed.instance ? { instance: aimed.instance, reason: aimed.reason, icons: aimed.icons } : null);
                // The carried hero's marks, worked out once per Token entered; the bar's at the rest (`dragHints.js`).
                setHintTarget(aimed.instance, heroId);
            }
            const to = aimed.snap ? { x: aimed.instance.x, y: aimed.instance.y } : at;
            if (aimed.snap && rect) {
                const s = rect.width / matW();
                ghost.stand({ x: rect.left + to.x * s, y: rect.top + to.y * s });
            } else ghost.stand(null);
            let d = '';
            if (from && to) {
                const cell = (p) => ({ x: Math.floor(p.x / artScale), y: Math.floor(p.y / artScale) });
                const phase = still ? 0 : ((now - t0) / 1000) * MARCH_PX_PER_S;
                d = dashedLinePath(cell(from), cell(to), phase);
            }
            if (d === last) return;
            last = d;
            goldRef.current?.setAttribute('d', d);
            shadowRef.current?.setAttribute('d', d);
        }
        window.addEventListener('pointermove', onMove, { passive: true });
        stopFrames = onFrame(draw);
        return () => {
            window.removeEventListener('pointermove', onMove);
            stop();
            ghost.stop();
            setHintTarget(null);
        };
    }, [heroId, session, matRef, artScale]);

    return (
        <>
        <svg
            data-order-line={heroId}
            aria-hidden="true"
            className="absolute left-0 top-0 overflow-visible pointer-events-none"
            width={mat.w}
            height={mat.h}
            style={{ zIndex: MAT_Z.RINGS }}
        >
            <g shapeRendering="crispEdges">
                <path ref={shadowRef} d="" transform={`translate(${artScale} ${artScale}) scale(${artScale})`} fill={LINE_SHADOW} />
                <path ref={goldRef} d="" transform={`scale(${artScale})`} fill={LINE_GOLD} />
            </g>
        </svg>
        {target && <AimedLabel instance={target.instance} reason={target.reason} icons={target.icons} fit={fit} mat={mat} />}
        </>
    );
}

/**
 * The top middle of Token `instance`'s drawn sprite, in mat units: its art (`artPx` across, centred
 * on the Token's point), narrowed to the picture's opaque part when `bounds` (`opaqueBoundsOf`)
 * is known, so a sprite drawn off-centre in its picture still gets the marks over its middle.
 * @returns {{x:number, top:number}}
 */
export function spriteTopMiddle(instance, artPx, bounds = null) {
    const b = bounds || { left: 0, top: 0, right: 1, bottom: 1 };
    const left = instance.x - artPx / 2;
    return { x: left + ((b.left + b.right) / 2) * artPx, top: instance.y - artPx / 2 + b.top * artPx };
}

/** The picture a Token draws on the mat, when it is one still sprite (an animated sheet is not). */
function drawnSpriteOf(instanceId) {
    if (typeof document === 'undefined') return null;
    const art = document.querySelector(`[data-token-art][data-token-id="${instanceId}"]`);
    const img = art?.querySelector('img:not([aria-hidden="true"])');
    if (!img?.naturalWidth || img.naturalWidth !== img.naturalHeight) return null;
    return img.getAttribute('src');
}

/**
 * Over the Token under the pointer, worked out once as it is entered: what its work asks of any
 * hero ("Req. Mining 50, Pickaxe", `dragHints.requirementOf`) centred just above its sprite and,
 * when the hero cannot be sent there, the drop's own refusal over it. Where a callout would be
 * lifted clear of a work bar or a fight's bars, the column is too, and it stands above the Token's
 * own speech, never on it.
 */
export function AimedLabel({ instance, reason, icons, fit, mat }) {
    const f = fit || 1;
    const u = plateUnit(f);
    const markPx = markMatPx(f);
    const matH = mat.h;
    const req = useMemo(() => requirementWords(requirementOf(instance)), [instance]);
    // The Token's own speech ("Pick ...", a reason, its hover bubble): the column stands above it.
    const columnsVersion = useSyncExternalStore(subscribeHeroColumns, heroColumnsVersion);
    const [speech, setSpeech] = useState(null);
    // Read before paint, as the column's own size is: never in a render.
    useLayoutEffect(() => {
        const now = tokenSpeechAt(instance.id);
        setSpeech(old => (old?.x === now?.x && old?.top === now?.top ? old : now));
    }, [instance.id, columnsVersion]);
    const place = useMemo(() => {
        const artPx = tokenSizeFor(TOKEN_SURFACE.BOARD, instance.typeId, boardScaleAt(f));
        const sprite = spriteTopMiddle(instance, artPx, opaqueBoundsOf(drawnSpriteOf(instance.id)));
        const at = { x: instance.x, y: instance.y, typeId: instance.typeId };
        // A callout over this Token is lifted above a work bar or a fight's bars: so is the column.
        const lifted = calloutTopOf({ ...at, anchorId: instance.id }, { fit: f, matH, u });
        const plain = calloutTopOf(at, { fit: f, matH, u });
        // The bubbles hang their tails down to the sprite.
        const top = sprite.top - markPx / 8 - speechTailDrop(u);
        const own = { x: sprite.x, top: lifted < plain ? Math.min(top, lifted) : top };
        return { ...columnPlace(own, null, speech), belowTop: instance.y + artPx / 2 + markPx / 8 };
    }, [instance, f, matH, u, markPx, speech]);
    // Measured as the reason changes, so the column is kept inside the mat as a callout is.
    const columnRef = useRef(null);
    const [size, setSize] = useState(null);
    useLayoutEffect(() => {
        const el = columnRef.current;
        const next = el && el.offsetWidth && el.offsetHeight ? { w: el.offsetWidth, h: el.offsetHeight } : null;
        setSize(old => (old && next && Math.abs(old.w - next.w) <= 1 && Math.abs(old.h - next.h) <= 1 ? old : next));
    }, [instance.id, reason, req]);
    const said = [reason, req?.text].filter(Boolean);
    const guess = guessCalloutSize(said);
    const { x, top, dx, below } = keepInMat({ ...place, ...(size || { w: said.length ? guess.w : markPx, h: said.length ? guess.h : markPx }) }, mat);
    const inset = tailInset(u);
    return (
        <div
            data-order-aim={instance.id}
            className="absolute left-0 top-0 w-0 h-0 pointer-events-none"
            style={{ zIndex: MAT_Z.CALLOUT }}
        >
            <div
                ref={columnRef}
                // Said below the Token, the row stays next to it and the reason goes under it.
                className={below ? 'absolute flex flex-col-reverse items-center' : 'absolute flex flex-col items-center'}
                style={{ left: 0, top: 0, gap: markPx / 4, transform: `translate(${x}px, ${top}px) translate(-50%, -100%)` }}
            >
                {reason && (
                    <div data-order-reason={instance.id}>
                        <SpeechFrame
                            tone={SPEECH_TONE.CANT}
                            u={u}
                            tail={!below}
                            tailLeft={`clamp(${inset}px, calc(50% - ${dx}px), calc(100% - ${inset}px))`}
                            className="order-reason-bubble whitespace-nowrap ui-text-title font-bold"
                        >
                            <SkillIconText text={reason} icons={icons} />
                        </SpeechFrame>
                    </div>
                )}
                {req && (
                    <div data-order-req={instance.id}>
                        <SpeechFrame
                            tone={SPEECH_TONE.PLAIN}
                            u={u}
                            tail={!below}
                            tailLeft={`clamp(${inset}px, calc(50% - ${dx}px), calc(100% - ${inset}px))`}
                            className="order-req-bubble whitespace-nowrap ui-text-title font-bold"
                        >
                            <NeedWords words={req} />
                        </SpeechFrame>
                    </div>
                )}
            </div>
        </div>
    );
}
