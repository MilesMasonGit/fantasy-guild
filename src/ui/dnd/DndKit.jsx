import React, { useCallback, useEffect, useId, useRef, useState } from 'react';
import {
    DndContext, DragOverlay, PointerSensor, useSensor, useSensors,
    useDraggable, useDroppable, getClientRect
} from '@dnd-kit/core';
import { CSS } from '@dnd-kit/utilities';
import { motion } from 'framer-motion';
import { cn } from '../utils/cn.js';
import { EventBus } from '../../systems/core/EventBus.js';
import { DragGhost } from './DragGhost.jsx';
import { DND_SURFACE, DRAG_OVERLAY_Z, DRAG_SFX, DROP_REFUSED } from './dragConstants.js';
import { createPickupFlight } from './pickupFlight.js';

/**
 * DndKit: drag-and-drop on dnd-kit.
 * Drop resolution is deliberately decentralised: each target declares what it
 * `accepts(payload)` and what to `onDrop(payload)`, so there is no central router to grow
 * stale.
 */

const sfx = (clip) => EventBus.publish(ENGINE_EVENTS.AUDIO_PLAY, { clip });

/**
 * Drop-target boxes without reading the page's layout, neither while the pointer moves nor
 * while the targets are measured.
 * ⚠️ dnd-kit's own boxes re-read the scroll position of every scrolling box around a target
 * each time one of its sides is asked for, and the target under the pointer is worked out on
 * every pointer move and on every render of the drag system: hundreds of `scrollTop` reads per
 * pickup, any of which can force the whole page's layout. Instead the boxes are used as
 * measured, moved only by the boxes that actually scroll during the drag, which are followed
 * from their own scroll events. A box that scrolls during a drag moves every target inside it.
 * Nothing scrolls in most drags, and then nothing is added at all.
 */
const ZERO = Object.freeze({ x: 0, y: 0 });
/** Every box that has ever scrolled: where it was left. A box never seen has not scrolled. */
const lastScroll = new WeakMap();
/** Boxes scrolled during the live drag: box → { start, now }. */
const dragScrolled = new Map();
/** Each target as measured: where the boxes scrolled so far in the drag stood then. */
const measuredAt = new WeakMap();
let dragLive = false;

function noteScroll(e) {
    const el = e.target === document ? document.scrollingElement : e.target;
    if (!el || el.nodeType !== 1) return;
    const now = { x: el.scrollLeft, y: el.scrollTop };
    if (dragLive) {
        const seen = dragScrolled.get(el);
        if (seen) seen.now = now;
        else dragScrolled.set(el, { start: lastScroll.get(el) || ZERO, now });
    }
    lastScroll.set(el, now);
}
if (typeof document !== 'undefined') document.addEventListener('scroll', noteScroll, { capture: true, passive: true });

/** Whether a drag is live, for `dropBox`: its scrolling is counted from its start. */
export function followDropTargetScroll(on) {
    dragLive = on;
    dragScrolled.clear();
}

/**
 * Where each target can be seen, as measured with it: the boxes of the scrolling lists around it
 * (`data-scroll-list`), the z-index of the layer it is drawn in (`data-dnd-layer` or
 * `data-dnd-cover`), and the covers measured in the same pass.
 * ⚠️ dnd-kit's boxes know nothing of clipping or of what is drawn over them: a tile scrolled out of
 * its list, or under the Hero drawer, still has its box, and being small it wins the drop.
 */
const sightOf = new WeakMap();
/** One measuring pass (dnd-kit measures every target at once): boxes read once, the covers once. */
let pass = null;
const LAYER_SELECTOR = '[data-dnd-layer],[data-dnd-cover]';
const layerZ = (el) => Number.parseInt(getComputedStyle(el).zIndex, 10) || 0;

function measuringPass() {
    if (pass) return pass;
    const covers = [];
    for (const el of document.querySelectorAll('[data-dnd-cover]')) {
        covers.push({ el, z: layerZ(el), rect: el.getBoundingClientRect() });
    }
    pass = { boxes: new Map(), zs: new Map(covers.map(c => [c.el, c.z])), covers };
    queueMicrotask(() => { pass = null; });
    return pass;
}

function sightAround(node) {
    const p = measuringPass();
    const lists = [];
    for (let list = node.parentElement?.closest('[data-scroll-list]'); list; list = list.parentElement?.closest('[data-scroll-list]')) {
        let rect = p.boxes.get(list);
        if (!rect) { rect = list.getBoundingClientRect(); p.boxes.set(list, rect); }
        lists.push({ el: list, rect });
    }
    const layer = node.closest(LAYER_SELECTOR);
    let z = Number.NEGATIVE_INFINITY;
    if (layer) {
        if (!p.zs.has(layer)) p.zs.set(layer, layerZ(layer));
        z = p.zs.get(layer);
    }
    return lists.length || p.covers.length ? { lists, z, covers: p.covers } : null;
}

/** dnd-kit's own measure for a drop target (its box, transforms ignored), noting the drag's scrolling so far. */
export function measureDropTarget(node) {
    measuredAt.set(node, dragScrolled.size ? new Map([...dragScrolled].map(([el, at]) => [el, at.now])) : null);
    sightOf.set(node, sightAround(node));
    return getClientRect(node, { ignoreTransform: true });
}

/** How far the boxes around `node` have scrolled it since it was measured (`at`). */
function scrollShift(node, at) {
    let dx = 0;
    let dy = 0;
    for (const [el, { start, now }] of dragScrolled) {
        // A box that scrolls itself does not move; only the boxes around it move it.
        if (el === node || !el.contains(node)) continue;
        const from = at?.get(el) || start;
        dx += from.x - now.x;
        dy += from.y - now.y;
    }
    return { dx, dy };
}

/**
 * A drop target's box as it is drawn now, as plain numbers: the box measured at drag start,
 * moved by however far the boxes around it have scrolled since.
 */
function dropBox(container, rect) {
    // dnd-kit keeps the box as measured under `rect`, beside its scroll-reading getters.
    const raw = rect?.rect || rect;
    if (!raw) return null;
    const node = container?.node?.current;
    if (!dragScrolled.size || !node) return raw;
    return shifted(raw, scrollShift(node, measuredAt.get(node)));
}

function shifted(raw, { dx, dy }) {
    if (!dx && !dy) return raw;
    return {
        left: raw.left + dx, right: raw.right + dx, top: raw.top + dy, bottom: raw.bottom + dy,
        width: raw.width, height: raw.height
    };
}

/**
 * The part of a target's box `r` that can be seen through the scrolling lists around it, or null
 * when none can.
 */
function visibleBox(container, r) {
    const node = container?.node?.current;
    const sight = node && sightOf.get(node);
    if (!sight?.lists.length) return r;
    const at = measuredAt.get(node);
    let { left, top, right, bottom } = r;
    for (const list of sight.lists) {
        const c = dragScrolled.size ? shifted(list.rect, scrollShift(list.el, at)) : list.rect;
        left = Math.max(left, c.left);
        top = Math.max(top, c.top);
        right = Math.min(right, c.right);
        bottom = Math.min(bottom, c.bottom);
    }
    if (left > right || top > bottom) return null;
    return { left, top, right, bottom, width: right - left, height: bottom - top };
}

/** Whether a cover drawn over the target (a higher z-index, not holding it) lies under the pointer. */
function coveredAt(container, x, y) {
    const node = container?.node?.current;
    const sight = node && sightOf.get(node);
    if (!sight) return false;
    for (const { el, z, rect: c } of sight.covers) {
        if (z > sight.z && c.left <= x && x <= c.right && c.top <= y && y <= c.bottom && !el.contains(node)) return true;
    }
    return false;
}

/**
 * dnd-kit's `pointerWithin`, on `dropBox`es: the targets under the pointer, nearest corners first.
 * A target is under the pointer only where it can be seen there: inside its lists' visible boxes
 * and under no cover drawn over it.
 */
function pointerWithinBoxes({ droppableContainers, droppableRects, pointerCoordinates }) {
    if (!pointerCoordinates) return [];
    const { x, y } = pointerCoordinates;
    const hits = [];
    for (const container of droppableContainers) {
        const r = dropBox(container, droppableRects.get(container.id));
        if (!r || !(r.top <= y && y <= r.bottom && r.left <= x && x <= r.right)) continue;
        const seen = visibleBox(container, r);
        if (!seen || !(seen.top <= y && y <= seen.bottom && seen.left <= x && x <= seen.right)) continue;
        if (coveredAt(container, x, y)) continue;
        const corners = [[r.left, r.top], [r.left + r.width, r.top], [r.left, r.top + r.height], [r.left + r.width, r.top + r.height]];
        const distances = corners.reduce((sum, [cx, cy]) => sum + Math.sqrt((x - cx) ** 2 + (y - cy) ** 2), 0);
        hits.push({ id: container.id, data: { droppableContainer: container, value: Number((distances / 4).toFixed(4)) } });
    }
    return hits.sort((a, b) => a.data.value - b.data.value);
}

/**
 * Collision: the pointer's containing targets, smallest-area first, so a nested child target
 * (e.g. a Bank tile) wins over its parent while the parent still resolves over its own empty
 * space.
 */
export function smallestWithin(args) {
    const hits = pointerWithinBoxes(args);
    if (hits.length > 0) {
        if (hits.length === 1) return hits;

        const area = (c) => {
            const r = c?.data?.droppableContainer?.rect?.current;
            return r ? r.width * r.height : Number.MAX_SAFE_INTEGER;
        };
        const surfaceOf = (c) => c?.data?.droppableContainer?.data?.current?.surface;

        /**
         * ⚠️ Drawers beat the board where they overlap, the same rule `surfaceAtPoint` states
         * below. Among drawer targets the smaller wins: the hero bar, drawn over the Bank, is
         * smaller than the Bank's own target.
         */
        const rank = (c) => (surfaceOf(c) === DND_SURFACE.DRAWER ? 0 : 1);

        return [...hits].sort((a, b) => rank(a) - rank(b) || area(a) - area(b));
    }

    const { droppableContainers, pointerCoordinates } = args;
    if (!pointerCoordinates || !droppableContainers || droppableContainers.length === 0) {
        return [];
    }

    const { x: px, y: py } = pointerCoordinates;
    const candidates = droppableContainers.filter((c) => !c.disabled && c.rect?.current);
    if (candidates.length === 0) return [];

    let bestContainer = null;
    let minDistanceSq = Number.POSITIVE_INFINITY;

    for (const c of candidates) {
        // Measured to the part in sight; one out of sight, or under a cover here, is no candidate.
        const r = visibleBox(c, dropBox(c, c.rect.current));
        if (!r || coveredAt(c, px, py)) continue;
        const dx = Math.max(r.left - px, 0, px - r.right);
        const dy = Math.max(r.top - py, 0, py - r.bottom);
        const distSq = dx * dx + dy * dy;

        if (distSq < minDistanceSq) {
            minDistanceSq = distSq;
            bestContainer = c;
        }
    }

    if (bestContainer && minDistanceSq <= 240 * 240) {
        return [bestContainer];
    }

    return [];
}

/**
 * Which surface the pointer is over ('drawer' | 'board' | null), by rect containment against
 * the big `data-dnd-region` containers. Geometric because elementFromPoint was flaky over the
 * board's stacked overlays. Drawers win over the board where they overlap. Queries the DOM
 * fresh every call; the provider's per-move check uses a snapshot taken at drag start instead.
 */
export function surfaceAtPoint(x, y) {
    if (typeof document === 'undefined') return null;
    return surfaceWithinRegions(x, y, snapshotDndRegions());
}

export function snapshotDndRegions() {
    if (typeof document === 'undefined') return [];
    const out = [];
    for (const el of document.querySelectorAll('[data-dnd-region]')) {
        out.push({ surface: el.getAttribute('data-dnd-region'), rect: el.getBoundingClientRect() });
    }
    return out;
}

/**
 * The same priority rule as `surfaceAtPoint` (a drawer over the board), against rects already
 * measured. Nothing can open, close or resize a drawer mid-drag, so a snapshot taken at drag
 * start stays exact for the whole drag.
 */
export function surfaceWithinRegions(x, y, regions) {
    let board = null;
    for (const { surface, rect: r } of regions) {
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) {
            if (surface === DND_SURFACE.DRAWER) return DND_SURFACE.DRAWER;
            if (surface === DND_SURFACE.BOARD) board = DND_SURFACE.BOARD;
        }
    }
    return board;
}


/**
 * Drops taken before any drop target is asked: each `fn(payload, { pointer })` returns null to
 * pass, or `{ success, sfx? }` to take the drop. For a surface that moves during a drag, which
 * dnd-kit's targets (measured at drag start) cannot follow: the Shop, which drops to its strip.
 */
const dropInterceptors = new Set();

/** Add a drop interceptor; returns the call that removes it. */
export function interceptDrops(fn) {
    dropInterceptors.add(fn);
    return () => { dropInterceptors.delete(fn); };
}

/** The first interceptor's answer for this drop, or null when none takes it. */
export function interceptedDrop(payload, info) {
    if (!payload) return null;
    for (const fn of dropInterceptors) {
        const taken = fn(payload, info);
        if (taken) return taken;
    }
    return null;
}

/**
 * Static, so passing it to <DndContext> never counts as a changed prop.
 * ⚠️ The page itself never scrolls (`body` is `overflow: hidden`; panels scroll inside), yet
 * dnd-kit counts it among every target's scrolling boxes and asks it, on every pointer move,
 * whether it can scroll: a layout read per move. Only the panels are asked.
 */
const AUTO_SCROLL = {
    enabled: true,
    threshold: { x: 0, y: 0.18 },
    canScroll: (el) => typeof document === 'undefined' || el !== document.scrollingElement
};

/**
 * A drag source's box where it is drawn, its own transform included: the carried ghost is laid
 * on this box and flies from it to the cursor.
 * ⚠️ Not dnd-kit's default, which takes the source's own transform off (it expects a source
 * to be moved by the drag itself; here only the overlay moves). Enemies and heroes on the mat are
 * placed by a transform from the mat's corner, so that box was the mat's corner, and their ghosts
 * flew in from there.
 */
export function measureDragSource(node) {
    return getClientRect(node);
}

// Static, so passing it to <DndContext> never counts as a changed prop.
const MEASURING = { draggable: { measure: measureDragSource }, droppable: { measure: measureDropTarget } };

/**
 * ⚠️ Static too: a fresh options object on each provider render gives dnd-kit a new sensor, so
 * every drag source gets new listeners, and every memoised one redraws, at each drag start
 * and end.
 */
const SENSOR_OPTIONS = { activationConstraint: { distance: 8 } };

export const DeckDndContext = React.createContext({ activePayload: null, isDragging: false });
export const useActiveDrag = () => React.useContext(DeckDndContext);

/**
 * Where the cursor is while a drag is live, in viewport coordinates, or null when nothing is
 * in the hand.
 * ⚠️ Its own context on purpose: this changes every animation frame, and many board Tokens
 * read `useActiveDrag`, so putting the pointer there would re-render them all 60 times a
 * second for a value only the range rings care about. Consumers of this one are leaves.
 */
export const DragPointerContext = React.createContext(null);
export const useDragPointer = () => React.useContext(DragPointerContext);

/**
 * Which big region ('board' | 'drawer' | null) the pointer is over while a drag is live.
 * Changes only when the pointer crosses a region boundary, so a dedicated context is cheap,
 * unlike `DragPointerContext` above.
 */
export const DragSurfaceContext = React.createContext(undefined);
export const useDragSurface = () => React.useContext(DragSurfaceContext);
import { isElementOpaqueAtPoint, onFigurePart } from '../utils/alphaHitTest.js';
import { isMapModeOn } from '../hooks/useMapMode.js';
import { isMatBankLocked } from '../hooks/useMatBankLock.js';
import { ENGINE_EVENTS } from '../../systems/core/engineEvents.js';

/**
 * Owns the per-frame cursor publish, so a frame where only the cursor moved re-renders just
 * this component and the context's consumers, not `DeckDndProvider`. The `children` it hands
 * down stay the same element across in-between frames, and React bails out of re-rendering an
 * unchanged child element.
 */
export function DragPointerProvider({ activePayload, pointerRef, children }) {
    const [dragPointer, setDragPointer] = useState(null);
    const frameRef = useRef(0);

    useEffect(() => {
        if (!activePayload) {
            setDragPointer(null);
            return undefined;
        }
        // Seed immediately: handleDragStart already stamped pointerRef with the activator
        // event's coordinates before this effect can run.
        setDragPointer(pointerRef.current);
        const onMove = (e) => {
            pointerRef.current = { x: e.clientX, y: e.clientY };
            if (!frameRef.current && typeof requestAnimationFrame === 'function') {
                frameRef.current = requestAnimationFrame(() => {
                    frameRef.current = 0;
                    setDragPointer(pointerRef.current);
                });
            }
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => {
            window.removeEventListener('pointermove', onMove);
            if (frameRef.current && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frameRef.current);
            frameRef.current = 0;
        };
    }, [activePayload, pointerRef]);

    return (
        <DragPointerContext.Provider value={dragPointer}>
            {children}
        </DragPointerContext.Provider>
    );
}

export class AlphaPointerSensor extends PointerSensor {
    static activators = [
        {
            eventName: 'onPointerDown',
            handler: ({ nativeEvent: event }) => {
                if (!event.isPrimary || event.button !== 0) {
                    return false;
                }
                // Dragging ON THE MAT pauses in a map mode: Tokens, heroes and flags all
                // live inside the mat's `data-board-origin` box. The dock and the Bank still
                // drag. A refused press stays a plain click, which the mode acts on.
                // While the Bank is open the mat is not interactive at all, so nothing on it
                // may even start a drag.
                if ((isMapModeOn() || isMatBankLocked()) && event.target?.closest?.('[data-board-origin]')) return false;
                const target = event.target;
                const alphaEl = target?.closest?.('[data-alpha-test]');
                if (alphaEl && !onFigurePart(alphaEl, target) && !isElementOpaqueAtPoint(alphaEl, event.clientX, event.clientY)) return false;
                return true;
            }
        }
    ];
}

/**
 * The one dnd-kit draggable every drag source (`useEntityDrag`) presses, as every mat Token
 * presses `MatTokenGrab`'s.
 * ⚠️ One for all on purpose: dnd-kit re-renders every holder of one of its drag hooks each time
 * its own state changes (three times at a pickup, twice at a drop, at every change of target)
 * and the holder of the one in the hand at every pointer move. A source holds no dnd-kit hook: a
 * press says which source it is and points this draggable at the source's own element, and the
 * source redraws only when it is itself picked up or put down. What a drag carries, which
 * element dnd-kit measures and where a missed drop springs back to are the source's, as before.
 */
export const ENTITY_DRAG_ID = 'entity-drag';
const SOURCE_ID = Symbol('drag source id');

/** One provider's shared source: its dnd-kit handles, the source pressed last and the one in the hand. */
function createEntityDrags() {
    const drags = { grab: null, pressed: null, held: null, data: null };
    const read = () => drags.pressed?.payload;
    // What dnd-kit hands out as the drag's data (`active.data.current`): the pressed source's
    // payload as it was last drawn, read when asked, as dnd-kit's own hook keeps it.
    drags.data = new Proxy({}, {
        get: (_, key) => (key === SOURCE_ID ? drags.pressed?.id : read()?.[key]),
        has: (_, key) => { const p = read(); return !!p && key in p; },
        ownKeys: () => { const p = read(); return p ? Reflect.ownKeys(p) : []; },
        getOwnPropertyDescriptor: (_, key) => {
            const p = read();
            if (!p || !Object.prototype.hasOwnProperty.call(p, key)) return undefined;
            return { value: p[key], writable: true, enumerable: true, configurable: true };
        }
    });
    return drags;
}

const EntityDragContext = React.createContext(null);

/** The drag source's own id (`useEntityDrag`'s `id`) for a drag dnd-kit reports: tests name what started by it. */
export function dragSourceId(active) {
    return active?.id === ENTITY_DRAG_ID ? active.data?.current?.[SOURCE_ID] ?? null : active?.id ?? null;
}

function SharedEntityDrag({ drags }) {
    const { setNodeRef, listeners, attributes } = useDraggable({ id: ENTITY_DRAG_ID, data: drags.data });
    drags.grab = { setNodeRef, listeners, describedBy: attributes['aria-describedby'] };
    return null;
}

function pressEntity(drags, source, e) {
    const native = e?.nativeEvent;
    // A source inside this one took the press (dnd-kit marks the event a drag is starting from).
    if (native?.dndKit) return;
    // Presses dnd-kit refuses must not repoint the drag in the hand: a second pointer, another
    // button, any press while a drag is live.
    if (drags.held || native?.isPrimary === false || (native?.button ?? 0) !== 0) return;
    const grab = drags.grab;
    const press = grab?.listeners?.onPointerDown;
    if (!press) return;
    drags.pressed = source;
    grab.setNodeRef(source.node ?? e?.currentTarget ?? null);
    press(e);
}

export const DeckDndProvider = ({ children }) => {
    const [activePayload, setActivePayload] = useState(null);
    const [surface, setSurface] = useState(DND_SURFACE.BOARD);
    const pointerRef = useRef({ x: 0, y: 0 });
    const glideTargetRef = useRef(null);
    const regionsRef = useRef([]);
    const startPayloadRef = useRef(null);
    const [drags] = useState(createEntityDrags);
    // The ghost on the cursor from its first frame, its picture flying there from its source (T-154).
    const [pickup] = useState(createPickupFlight);
    const overlayModifiers = React.useMemo(() => [pickup.modifier], [pickup]);

    const sensors = useSensors(useSensor(AlphaPointerSensor, SENSOR_OPTIONS));

    // While a drag is live, track which surface the cursor is over: the ghost is told `bold`
    // over the board (`DragGhost` says which ghosts read it).
    useEffect(() => {
        if (!activePayload) return;
        regionsRef.current = snapshotDndRegions();
        const onMove = (e) => {
            const s = surfaceWithinRegions(e.clientX, e.clientY, regionsRef.current);
            if (s) setSurface(prev => (prev === s ? prev : s));
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
    }, [activePayload]);

    const handleDragStart = useCallback((event) => {
        // A copy as it is now: a shared source's payload reads what was pressed (`MatTokenGrab`).
        const live = event.active?.data?.current;
        const payload = live ? { ...live } : null;
        startPayloadRef.current = payload;
        const a = event.activatorEvent;
        if (a && 'clientX' in a) pointerRef.current = { x: a.clientX, y: a.clientY };
        setSurface(payload?.sourceSurface || DND_SURFACE.BOARD);
        setActivePayload(payload);
        if (event.active?.id === ENTITY_DRAG_ID && drags.pressed) {
            drags.held = drags.pressed;
            drags.held.setDragging(true);
        }
        glideTargetRef.current = null;
        if (typeof document !== 'undefined') document.body.classList.add('gi-dnd-active');
        followDropTargetScroll(true);
        sfx(DRAG_SFX.pickup);
    }, [drags]);

    const finishDrag = useCallback(() => {
        startPayloadRef.current = null;
        setActivePayload(null);
        if (drags.held) {
            drags.held.setDragging(false);
            drags.held = null;
        }
        // dragPointer itself is cleared by DragPointerProvider's own effect, which re-runs the
        // moment activePayload goes null.
        if (typeof document !== 'undefined') document.body.classList.remove('gi-dnd-active');
        followDropTargetScroll(false);
    }, [drags]);

    const handleDragEnd = useCallback((event) => {
        const { active, over } = event;
        const payload = startPayloadRef.current || active?.data?.current;
        let success = false;
        // A refusal whose reason was said where it happened (an interceptor's, or a target's
        // `DROP_REFUSED`): the source's miss handler, for a drop let go where nothing took it, is not asked.
        let said = false;
        let clip = null;
        const intercepted = interceptedDrop(payload, { pointer: pointerRef.current });

        if (intercepted) {
            said = intercepted.success === false;
            success = intercepted.success !== false;
            clip = intercepted.sfx || null;
            // A taken drop: the ghost vanishes where it was let go (see `dropAnimation`); a refused
            // one springs back to where it came from.
            glideTargetRef.current = success ? { ...pointerRef.current } : null;
        } else if (payload && over) {
            const data = over.data?.current;
            if (data?.accepts?.(payload)) {
                const node = document.querySelector(`[data-dnd-droppable-id="${over.id}"]`);
                if (node) {
                    const r = node.getBoundingClientRect();
                    glideTargetRef.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
                }
                // Hand the drop point to the target. Free-surface targets need to
                // know WHERE inside themselves the drop landed; `pointerRef` is the live
                // cursor in viewport coordinates. Every other target ignores the second
                // argument. A target that can only tell at drop time that it will not take it
                // (the playmat, for a Token dropped well outside the landing area) returns
                // `false`: the drop counts as a miss and the ghost flies back; `DROP_REFUSED` when it
                // has said why.
                const answer = data.onDrop?.(payload, { pointer: pointerRef.current });
                said = answer === DROP_REFUSED;
                success = answer !== false && !said;
                if (!success) glideTargetRef.current = null;
            }
        }

        if (success) {
            sfx(clip || DRAG_SFX.dropByKind[payload.kind] || DRAG_SFX.dropDefault);
        } else {
            if (payload.onMiss && !said) {
                const target = payload.onMiss(payload, { pointer: pointerRef.current });
                if (target) glideTargetRef.current = target;
                else glideTargetRef.current = null;
                sfx(DRAG_SFX.dropDefault);
            } else {
                glideTargetRef.current = null; 
                sfx(DRAG_SFX.invalid);
            }
        }

        finishDrag();
    }, [finishDrag]);

    const handleDragCancel = useCallback(() => {
        glideTargetRef.current = null;
        finishDrag();
    }, [finishDrag]);

    // Drop animation: on a MISS, spring the ghost back to where it came from; on a SUCCESS,
    // hand over to the destination instantly (see below). A `useMemo` with no dependencies:
    // `glideTargetRef` and `pointerRef` are read at CALL time, so memoising never serves a
    // stale value, and a fresh object every render would count as a changed prop for dnd-kit.
    const dropAnimation = React.useMemo(() => ({
        duration: 280,
        easing: 'cubic-bezier(0.2, 1.25, 0.5, 1)', // slight overshoot → settle
        keyframes({ transform }) {
            const t = glideTargetRef.current;
            const c = pointerRef.current;
            if (!t || !c) {
                return [
                    { transform: CSS.Transform.toString(transform.initial), opacity: 1 },
                    { transform: CSS.Transform.toString(transform.final), opacity: 1 }
                ];
            }
            // ⚠️ On a SUCCESSFUL drop the ghost must vanish at once, not glide. State updates
            // synchronously in `handleDragEnd`, so the real Token is already in place, and
            // a glide would draw the same sprite twice in the same place. The destination's
            // landing animation starts raised and drops where the ghost was, so the instant
            // handover is invisible. A MISS still animates: the branch above springs the ghost
            // back, the one case where the ghost is the only thing that can tell the story.
            return [{ opacity: 0 }, { opacity: 0 }];
        },
        sideEffects() { return () => { glideTargetRef.current = null; }; }
    }), []);

    const bold = surface === DND_SURFACE.BOARD;

    // Memoised so consumers re-render only when the active payload changes.
    const activeValue = React.useMemo(
        () => ({ activePayload, isDragging: !!activePayload }),
        [activePayload]
    );

    return (
        <EntityDragContext.Provider value={drags}>
        <DeckDndContext.Provider value={activeValue}>
            <DragSurfaceContext.Provider value={activePayload ? surface : null}>
            <DragPointerProvider activePayload={activePayload} pointerRef={pointerRef}>
            <DndContext
                sensors={sensors}
                collisionDetection={smallestWithin}
                measuring={MEASURING}
                onDragStart={handleDragStart}
                onDragEnd={handleDragEnd}
                onDragCancel={handleDragCancel}
                autoScroll={AUTO_SCROLL}
            >
                {/* Before `children`, so its handles are ready when they first draw. */}
                <SharedEntityDrag drags={drags} />
                {children}

                <DragOverlay dropAnimation={dropAnimation} modifiers={overlayModifiers} zIndex={DRAG_OVERLAY_Z} className="pointer-events-none">
                    {activePayload ? (
                        <motion.div
                            initial={{ opacity: 0.6 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.15, ease: 'easeOut' }}
                            className="w-full h-full flex items-center justify-center origin-center will-change-transform"
                        >
                            <div data-carried-ghost className="w-full h-full flex items-center justify-center">
                                <div ref={pickup.holder} data-pickup-flight className="w-full h-full flex items-center justify-center">
                                    <DragGhost payload={activePayload} bold={bold} />
                                </div>
                            </div>
                        </motion.div>
                    ) : null}
                </DragOverlay>
            </DndContext>
            </DragPointerProvider>
            </DragSurfaceContext.Provider>
        </DeckDndContext.Provider>
        </EntityDragContext.Provider>
    );
};


/**
 * Make a node a drag source, pressed through the provider's shared draggable
 * (`ENTITY_DRAG_ID`). `payload` is merged into the drag data under the given `kind`;
 * `sourceSurface` seeds the ghost's compact/bold state at pickup. `id` names the source
 * (`dragSourceId`).
 * `keyboardAccessible` (default false): whether dnd-kit's own attributes (`role="button"`,
 * `tabIndex={0}`, aria text about pressing the space bar) are spread onto the node. ⚠️ Leave it
 * off while no keyboard sensor is registered (`DeckDndProvider` wires only `AlphaPointerSensor`):
 * that text would describe a drag that cannot happen, and the node would be a Tab stop that does
 * nothing.
 * Outside a `DeckDndProvider` a source draws but cannot be picked up.
 */
export function useEntityDrag({
    id, kind, payload, sourceSurface = DND_SURFACE.DRAWER, disabled = false, keyboardAccessible = false
}) {
    const rid = useId();
    const drags = React.useContext(EntityDragContext);
    const [isDragging, setDragging] = useState(false);
    const self = useRef(null);
    if (!self.current) self.current = { id: null, node: null, payload: null, setDragging };
    self.current.id = id || `${kind}-${rid}`;
    // As dnd-kit's own hook keeps it: a pickup carries what the source was last drawn with.
    self.current.payload = { kind, sourceSurface, ...payload };

    // The source's element; dnd-kit's while this source is the one pressed.
    const setNodeRef = useCallback((el) => {
        const me = self.current;
        me.node = el;
        if (drags && drags.pressed === me) drags.grab?.setNodeRef(el);
    }, [drags]);

    useEffect(() => () => {
        const me = self.current;
        if (!drags) return;
        if (drags.pressed === me) drags.pressed = null;
        if (drags.held === me) drags.held = null;
    }, [drags]);

    const describedBy = drags?.grab?.describedBy;
    // The same object while nothing it holds changes, so a memoised drag source is not redrawn
    // for a fresh copy of the same handlers.
    const handleProps = React.useMemo(() => {
        const listeners = disabled || !drags ? null : { onPointerDown: (e) => pressEntity(drags, self.current, e) };
        if (!keyboardAccessible) return { ...listeners };
        return {
            ...listeners,
            role: 'button',
            tabIndex: 0,
            'aria-disabled': disabled,
            'aria-pressed': isDragging ? true : undefined,
            'aria-roledescription': 'draggable',
            'aria-describedby': describedBy
        };
    }, [drags, disabled, keyboardAccessible, isDragging, describedBy]);
    return { setNodeRef, isDragging, handleProps };
}

/**
 * Make a node a drop target. Returns validity flags for the hovered state (only the target
 * under the cursor is ever `isOver`, via pointerWithin) plus the props the provider needs to
 * find and resolve the drop.
 */
export function useEntityDrop({ id, surface = DND_SURFACE.BOARD, accepts, onDrop, disabled = false }) {
    const { setNodeRef, isOver, active } = useDroppable({
        id,
        disabled,
        data: { surface, accepts, onDrop }
    });
    const payload = active?.data?.current || null;
    const canAccept = !!(payload && accepts?.(payload));
    // The same object while the id and surface hold, so a memoised drop target is not redrawn
    // for a fresh copy.
    const droppableProps = React.useMemo(
        () => ({ 'data-dnd-droppable-id': id, 'data-dnd-surface': surface }),
        [id, surface]
    );
    return {
        setNodeRef,
        isOver,
        valid: isOver && canAccept,
        invalid: isOver && !canAccept,
        activePayload: payload,
        droppableProps
    };
}

export const ACCEPT_CLS = 'ring-2 ring-gi-success/80 bg-gi-success/10';
export const REJECT_CLS = 'ring-2 ring-gi-danger/80 bg-gi-danger/10';

export const DropTarget = ({
    id, surface, accepts, onDrop, disabled,
    as: Tag = 'div', className, acceptClassName = ACCEPT_CLS, rejectClassName = REJECT_CLS,
    style, children, ...rest
}) => {
    const { setNodeRef, valid, invalid, droppableProps } = useEntityDrop({ id, surface, accepts, onDrop, disabled });
    return (
        <Tag
            ref={setNodeRef}
            style={style}
            className={cn(className, valid && acceptClassName, invalid && rejectClassName)}
            {...droppableProps}
            {...rest}
        >
            {children}
        </Tag>
    );
};

/** Compose multiple refs (callback or object) onto one node. */
export function mergeRefs(...refs) {
    return (node) => {
        for (const ref of refs) {
            if (typeof ref === 'function') ref(node);
            else if (ref && typeof ref === 'object') ref.current = node;
        }
    };
}
