import { getClientRect } from '@dnd-kit/core';
import { DND_SURFACE } from './dragConstants.js';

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
 * placed by a transform from the mat's corner, so that box would be the mat's corner, and their
 * ghosts would fly in from there.
 */
export function measureDragSource(node) {
    return getClientRect(node);
}

// Static, so passing it to <DndContext> never counts as a changed prop.
const MEASURING = { draggable: { measure: measureDragSource }, droppable: { measure: measureDropTarget } };

export { AUTO_SCROLL, MEASURING };
