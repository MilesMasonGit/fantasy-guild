import { t } from '../../../i18n/index.js';
import { isPass, within, heldWord } from './encyclopediaChart.js';

// ── where everything sits ─────────────────────────────────────────────────────────────────────

/**
 * The chart's measures in screen pixels at the default text size. `chartMetrics` scales them with
 * the Text size setting so the words keep their room.
 */
export const CHART_METRICS = Object.freeze({
    /** Room for a two-line name in capitals ("Fire Elemental Chief") beside the sprite. */
    nodeW: 220,
    nodeH: 60,
    /**
     * Between two columns: an arrow tab each side, the join and trunk, and between them a mark and
     * a line's word side by side, never one over the other. The widest pair in the content needs
     * 242 (a grow mark and its time with "beside" or "spawns"; a two-figure skill mark with "tool
     * for"), in the widest of the game's fonts, with a grow time of four figures; 310 holds a grow
     * time up to `59m 59s`.
     */
    gapX: 310,
    /** From a box's side to the line that joins or splits there: room for its arrow tab ("›30"). */
    reach: 48,
    stemH: 20,
    /** A mark on a line: its height; its icon (a 16 px skill icon at 2×) and its words' size (the title size). */
    markH: 32,
    markIcon: 32,
    markText: 18,
    /** The tabs' ink words' size. */
    ink: 16,
    /** A line's word: the small size; how far a word on the left rides above its line, and its room from what it sits beside. */
    word: 14,
    wordLift: 4,
    wordPad: 6,
    /** A use's word ends this far before the box: the arrowhead, a little thicker on the lit path, and a stretch of line. */
    wordStop: 16,
    rowGap: 8,
    /** Between two ways in: the plain page between their bands. */
    orGap: 20,
    /** A way's band reaches this far round its boxes. */
    bandPad: 4,
    /** Where a line that is no way in meets its box: this far down its side. */
    highEntry: 14
});

/** `CHART_METRICS` at a body text size of `bodyPx` (16 by default), in whole pixels. */
export function chartMetrics(bodyPx = 16) {
    const k = Math.max(1, (Number(bodyPx) || 16) / 16);
    const out = {};
    for (const [name, value] of Object.entries(CHART_METRICS)) out[name] = Math.round(value * k);
    return out;
}

/** Ink words' widths in the game's font, in `u` (the words' size): a figure 0.8, a colon 0.4, else 0.7. */
const wordsWidth = (s, u) => [...String(s)].reduce((w, c) => w + (c === ':' ? 0.4 : /\d/.test(c) ? 0.8 : 0.7), 0) * u;

/**
 * How wide a mark on a line is: the grow mark and its time, the skill icon and the level, the
 * padding. Measured against the game's own font: an icon (`m.markIcon`) and a 4 px gap, then the
 * words at `m.markText`, a figure 0.8 of the size (the pixel font's figures are wide), a colon 0.4.
 */
export function markWidth(mark, m = CHART_METRICS) {
    const u = m.markText;
    const icon = m.markIcon + 4;
    let w = 8;
    if (mark.through) w += icon + wordsWidth(mark.growText ?? '0s', u);
    if (mark.req) w += icon + wordsWidth(mark.req.level, u) + (mark.through ? 4 : 0);
    return Math.round(w);
}

/** How wide the arrow tab with `count` inside is: its arrow, the figures, padding and its outer edge. */
export function tabWidth(count, m = CHART_METRICS) {
    const u = m.ink;
    return Math.round(0.5 * u + 0.5 * u + wordsWidth(count, u) + 2);
}

/**
 * How much room a line's word takes, with 2 px of page each side: a letter 0.8 of the size, a space
 * 0.4. ⚠️ Set by the widest of the game's fonts in capitals (Silkscreen's "spawns", 66.5 px at 14):
 * the default font leaves room to spare.
 */
export function wordWidth(words, m = CHART_METRICS) {
    return Math.ceil([...String(words)].reduce((w, c) => w + (c === ' ' ? 0.4 : 0.8), 0) * m.word + 4);
}

/** A node id and the ids above it, to the start: `s<0.1<0f` → [`s<0.1<0f`, `s<0.1`, `s`]. */
export function pathIds(id) {
    const out = [id];
    let at = id;
    for (;;) {
        const cut = Math.max(at.lastIndexOf('<'), at.lastIndexOf('>'));
        if (cut <= 0) return out;
        at = at.slice(0, cut);
        out.push(at);
    }
}

const parentOf = (id) => pathIds(id)[1] ?? null;
const onPath = (items, id) => {
    const path = new Set(pathIds(id));
    return new Set(items.filter(x => (x.pairs || []).some(([child, parent]) => path.has(child) && path.has(parent))).map(x => x.id));
};

/** The lines that carry `id` to the start: each joins two boxes on its path. */
export const litLinks = (layout, id) => onPath(layout.links, id);

/** The marks on those lines. */
export const litLabels = (layout, id) => onPath(layout.labels, id);

/** The words on those lines. */
export const litWords = (layout, id) => onPath(layout.words, id);

/** An empty box and the call that grows it to hold each rectangle given, edge by edge. */
function boundsOf() {
    const box = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
    const grow = (x0, y0, x1, y1) => {
        box.left = Math.min(box.left, x0); box.top = Math.min(box.top, y0);
        box.right = Math.max(box.right, x1); box.bottom = Math.max(box.bottom, y1);
    };
    return { box, grow };
}

/**
 * Where every box of a chart sits, in pixels around the start (its box centred on 0, 0):
 * `{ nodes: [{ id, node, x, y, w, h }], captions, links: [{ id, points: [[x, y], …], into, pairs }],
 * bands: [{ id, x, y, w, h }], stems: [{ id, node, side, count, x, y, w, h }], labels: [{ id, side,
 * x, y, w, h, req, through, regrow, pairs }], words: [{ id, side, way, word, tip, args, from, to, onLine,
 * overMark, below, x, y, w, h, pairs }], box }`. A line's, mark's or word's `pairs` are the boxes it joins, `[child,
 * parent]` ids: on the path from a box to the start when both are.
 *
 * Columns are `nodeW + gapX` apart. Each node stands in the middle of the row band its sides take;
 * ways in stack top to bottom in order, each on a faint band of its own when there are several. A
 * box's left side takes as many columns as its deepest way in, its right side as its deepest use; a
 * far side opened pushes the box out by its width, so a use with its ways in open stands further
 * right, its things between it and its neighbour, and the neighbour's line runs through the pass's
 * row to the branch it joins. Lines are square-cornered; a mark sits on its own line (a branch's
 * between its join and the trunk, a use's just past the trunk); `growText(mark)` gives a grow mark's
 * words, for its width.
 *
 * A line that is not used up carries its word once, on the stretch only it draws: a way in's from
 * its box, just above it by the box; a use's on the line itself (`onLine`, breaking it like a mark),
 * right-aligned before the arrow, or before the far side's bands when the line runs on through a
 * pass. A line running through a pass carries none: its word is on the stretch it continues. A word
 * with no room on its line beside the mark rides above the mark instead. `wordText(key)` gives a
 * word's text, for its width.
 */
export function layoutChart(chart, m = CHART_METRICS, growText = () => null, wordText = (key) => t(`encyclopedia.line.${key}`)) {
    const pitch = m.nodeW + m.gapX;
    const slot = m.nodeH;
    const half = m.nodeW / 2;
    const reach = m.reach;
    const nodes = [];
    const captions = [];
    const links = [];
    const bands = [];
    const stems = [];
    const labels = [];
    const words = [];
    const r = (v) => Math.round(v);

    const itemsOf = (b) => (b.from ? [b.from, ...b.inputs] : b.inputs);
    const stackH = (list, gap, each) => list.reduce((sum, x) => sum + each(x), 0) + gap * Math.max(0, list.length - 1);
    const memoOn = (fn) => {
        const seen = new Map();
        return (n) => {
            if (!seen.has(n.id)) seen.set(n.id, fn(n));
            return seen.get(n.id);
        };
    };
    const bandIn = (n) => n.passBand?.side === 'in';
    const bandOut = (n) => n.passBand?.side === 'out';

    // How many columns each side of a node takes.
    const colsL = memoOn((n) => {
        if (!n.ins) return 0;
        let most = bandIn(n) ? 1 : 0;
        for (const b of n.ins) {
            const items = itemsOf(b);
            if (!items.length) most = Math.max(most, 1);
            for (const it of items) most = Math.max(most, isPass(it) ? 1 : 1 + colsR(it) + colsL(it));
        }
        return most;
    });
    const colsR = memoOn((n) => {
        if (!n.outs) return 0;
        let most = bandOut(n) ? 1 : 0;
        for (const u of n.outs) most = Math.max(most, isPass(u.node) ? 1 : 1 + colsL(u.node) + colsR(u.node));
        return most;
    });

    // How tall each side, and a node's whole band, is.
    const itemH = (it) => (isPass(it) ? slot : bandH(it));
    const branchH = (b) => (itemsOf(b).length ? stackH(itemsOf(b), m.rowGap, itemH) : slot);
    const leftH = (n) => (n.ins ? stackH(n.ins, m.orGap, branchH) + (bandIn(n) ? slot + m.rowGap : 0) : 0);
    const rightH = (n) => (n.outs ? stackH(n.outs, m.rowGap, u => itemH(u.node)) + (bandOut(n) ? slot + m.rowGap : 0) : 0);
    const bandH = memoOn((n) => Math.max(slot, leftH(n), rightH(n)));

    const leftEdge = (col) => col * pitch - half;
    const rightEdge = (col) => col * pitch + half;

    /** Where the line from a node's left neighbour reaches it (a pass, or the box), and where its line to a right neighbour leaves. */
    const entry = new Map();
    const exit = new Map();

    const mark = (id, side, x, y, req, through, regrow, pairs, anchor, onBand = false) => {
        if (!req && !through) return null;
        const label = { id, side, req: req ?? null, through: through ?? null, regrow: !!regrow };
        label.growText = through ? growText(label) : null;
        const w = markWidth(label, m);
        const placed = { ...label, pairs, onBand, x: r(anchor === 'start' ? x : x - w / 2), y: r(y - m.markH / 2), w, h: m.markH };
        labels.push(placed);
        return placed;
    };

    const word = (id, side, line, from, to, pairs, at, way = null) => {
        const w = wordWidth(wordText(line.word), m);
        const { onLine, overMark = false, below = false, x, y } = at(w);
        words.push({ id, side, way, word: line.word, tip: line.tip, args: line.args ?? null, from, to, pairs, onLine, overMark, below, x: r(x), y: r(y), w, h: m.word });
    };

    const place = (node, col, cy) => {
        const box = { id: node.id, node, x: r(leftEdge(col)), y: r(cy - slot / 2), w: m.nodeW, h: m.nodeH };
        nodes.push(box);
        const sy = box.y + box.h - m.stemH;
        if (node.hiddenIn) {
            const w = tabWidth(node.hiddenIn, m);
            stems.push({ id: `${node.id}|in`, node, side: 'in', count: node.hiddenIn, x: box.x - w, y: sy, w, h: m.stemH });
        }
        if (node.hiddenOut) {
            const w = tabWidth(node.hiddenOut, m);
            stems.push({ id: `${node.id}|out`, node, side: 'out', count: node.hiddenOut, x: box.x + box.w, y: sy, w, h: m.stemH });
        }
        placeLeft(node, col, cy, box);
        placeRight(node, col, cy, box);
    };

    const placeLeft = (node, col, cy, box) => {
        if (!node.ins) return;
        const a = r(cy);
        const intoX = box.x;
        const trunkX = intoX - reach;
        const itemsRight = rightEdge(col - 1);
        const joinX = itemsRight + reach;
        const blockLeft = leftEdge(col - colsL(node));
        // The line through a pass joins this node to its own neighbour, the one it opened toward.
        const passPair = [node.id, parentOf(node.id)];
        let top = cy - leftH(node) / 2;
        if (bandIn(node)) {
            // The neighbour is no way in: its line runs above them and meets the box high on its side.
            const y = r(top + slot / 2);
            const high = box.y + m.highEntry;
            links.push({ id: `${node.passBand.id}>`, into: node.id, pairs: [passPair], points: [[blockLeft, y], [intoX - 8, y], [intoX - 8, high], [intoX, high]] });
            entry.set(node.id, { y, into: node.passBand.id });
            top += slot + m.rowGap;
        }
        const several = node.ins.length > 1;
        node.ins.forEach((b) => {
            const h = branchH(b);
            const bc = top + h / 2;
            const items = itemsOf(b);
            const pairOf = (it) => (isPass(it) ? passPair : [it.id, node.id]);
            let wayY;
            let fromEnd = null;
            const heldEnds = [];
            let leftmost = col - 1;
            if (!items.length) {
                wayY = r(bc);
                captions.push({ id: b.id, words: b.way.caption, args: b.way.captionArgs, label: false, x: r(leftEdge(col - 1)), y: r(bc - slot / 2), w: m.nodeW, h: m.nodeH });
                links.push({ id: `${b.id}~`, into: b.id, pairs: [], points: [[itemsRight, wayY], [joinX, wayY]] });
            } else {
                let itemTop = bc - stackH(items, m.rowGap, itemH) / 2;
                const ends = [];
                for (const it of items) {
                    const ih = itemH(it);
                    const ic = itemTop + ih / 2;
                    if (isPass(it)) {
                        const y = r(ic);
                        ends.push([blockLeft, y]);
                        entry.set(node.id, { y, into: it.id });
                        leftmost = Math.min(leftmost, col - colsL(node));
                    } else {
                        const at = col - 1 - colsR(it);
                        place(it, at, ic);
                        ends.push([itemsRight, exit.get(it.id) ?? r(ic)]);
                        if (it.held) heldEnds.push([it, ends[ends.length - 1]]);
                        leftmost = Math.min(leftmost, at - colsL(it));
                    }
                    itemTop += ih + m.rowGap;
                }
                wayY = r((ends[0][1] + ends[ends.length - 1][1]) / 2);
                items.forEach((it, j) => {
                    links.push({ id: `${it.id}>`, into: b.id, pairs: [pairOf(it)], points: [ends[j], [joinX, ends[j][1]], [joinX, wayY]] });
                });
                // The box is the branch's first thing: its join only ever runs down from its line.
                if (b.from && !isPass(b.from)) fromEnd = ends[0];
                if (b.way.caption) captions.push({ id: `${b.id}~`, words: b.way.caption, args: b.way.captionArgs, label: true, x: r((joinX + trunkX) / 2), y: wayY - 10, w: 0, h: 0 });
            }
            const pairs = items.map(pairOf);
            links.push({ id: `${b.id}>`, into: node.id, pairs, points: [[joinX, wayY], [trunkX, wayY], [trunkX, a], [intoX, a]] });
            const placed = mark(`${b.id}@`, 'in', (joinX + trunkX) / 2, wayY, b.req, b.through, b.way.regrow, pairs, 'centre', several);
            // A word rides just above the line from its box, or above the mark when the two would meet.
            const wordAbove = ([x, y]) => (w) => {
                const at = { onLine: false, x: x + m.wordPad, y: y - m.wordLift - m.word };
                const clash = placed && at.x + w + m.wordPad > placed.x && at.y < placed.y + placed.h && at.y + m.word > placed.y;
                return clash ? { ...at, overMark: true, y: placed.y - m.wordLift - m.word } : at;
            };
            if (b.word && fromEnd) word(`${b.id}^`, 'in', b.word, b.from.key, node.key, [pairOf(b.from)], wordAbove(fromEnd), b.id);
            // A held tool stands last: its line climbs to the way's from its end, so its word rides below
            // it, past the box's tab of uses not shown.
            for (const [it, [x, y]] of heldEnds) {
                const tab = it.hiddenOut ? tabWidth(it.hiddenOut, m) : 0;
                word(`${it.id}^`, 'in', heldWord(), it.key, node.key, [pairOf(it)], () => ({ onLine: false, below: true, x: x + tab + m.wordPad, y: y + m.wordLift }), b.id);
            }
            if (several) {
                // Each way on its own faint band: its boxes, their tabs, its line and mark; the trunk stays bare.
                const x0 = r(leftEdge(leftmost) - reach + m.bandPad);
                const y0 = r(top - m.bandPad);
                bands.push({ id: `${b.id}#`, x: x0, y: y0, w: r(trunkX - 2) - x0, h: r(top + h + m.bandPad) - y0 });
            }
            top += h + m.orGap;
        });
    };

    const placeRight = (node, col, cy, box) => {
        if (!node.outs) return;
        const a = r(cy);
        const fromX = box.x + box.w;
        const trunkX = fromX + reach;
        const usesLeft = leftEdge(col + 1);
        const blockRight = rightEdge(col + colsR(node));
        const passPair = [node.id, parentOf(node.id)];
        let top = cy - rightH(node) / 2;
        if (bandOut(node)) {
            // The neighbour is no use of it: its line leaves high on its side and runs above them.
            const y = r(top + slot / 2);
            const high = box.y + m.highEntry;
            links.push({ id: `${node.passBand.id}>`, into: node.passBand.id, pairs: [passPair], points: [[fromX, high], [fromX + 8, high], [fromX + 8, y], [blockRight, y]] });
            exit.set(node.id, y);
            top += slot + m.rowGap;
        }
        for (const u of node.outs) {
            const h = itemH(u.node);
            const uc = top + h / 2;
            if (isPass(u.node)) {
                const y = r(uc);
                links.push({ id: `${u.id}>`, into: u.node.id, pairs: [passPair], points: [[fromX, a], [trunkX, a], [trunkX, y], [blockRight, y]] });
                exit.set(node.id, y);
            } else {
                place(u.node, col + 1 + colsL(u.node), uc);
                const into = entry.get(u.node.id);
                const y = into?.y ?? r(uc);
                const pairs = [[u.node.id, node.id]];
                links.push({ id: `${u.id}>`, into: into?.into ?? u.node.id, pairs, points: [[fromX, a], [trunkX, a], [trunkX, y], [usesLeft, y]] });
                // An opened far side carries this step's mark on its own branch.
                const onBranch = !!into && !u.node.passBand;
                const placed = onBranch ? null : mark(`${u.id}@`, 'out', trunkX + 6, y, u.req, u.through, false, pairs, 'start');
                if (u.word) {
                    // Before the arrow; or, running on through a pass, before the bands its ways lie on.
                    const stop = !into ? usesLeft - m.wordStop : onBranch ? usesLeft - reach : usesLeft - m.wordPad;
                    const after = (placed ? placed.x + placed.w : trunkX) + m.wordPad;
                    word(`${u.id}^`, 'out', u.word, node.key, u.node.key, pairs, (w) => (stop - w >= after
                        ? { onLine: true, x: stop - w, y: y - m.word / 2 }
                        : { onLine: false, overMark: !!placed, x: Math.max(stop - w, trunkX + m.wordPad), y: (placed ? placed.y : y) - m.wordLift - m.word }));
                }
            }
            top += h + m.rowGap;
        }
    };

    place(chart, 0, 0);

    const { box, grow } = boundsOf();
    for (const n of nodes) grow(n.x, n.y, n.x + n.w, n.y + n.h);
    for (const c of captions) if (!c.label) grow(c.x, c.y, c.x + c.w, c.y + c.h);
    for (const s of stems) grow(s.x, s.y, s.x + s.w, s.y + s.h);
    for (const l of labels) grow(l.x, l.y, l.x + l.w, l.y + l.h);
    for (const w of words) grow(w.x, w.y, w.x + w.w, w.y + w.h);
    for (const b of bands) grow(b.x, b.y, b.x + b.w, b.y + b.h);
    for (const l of links) for (const [x, y] of l.points) grow(x, y, x, y);
    return { nodes, captions, links, bands, stems, labels, words, box };
}

/** The box a node and everything grown from it take, from a layout. */
export function grownBox(layout, id) {
    const { box, grow: add } = boundsOf();
    for (const n of layout.nodes) if (within(n.id, id)) add(n.x, n.y, n.x + n.w, n.y + n.h);
    for (const c of layout.captions || []) if (!c.label && within(c.id, id)) add(c.x, c.y, c.x + c.w, c.y + c.h);
    return Number.isFinite(box.left) ? box : null;
}

/**
 * The pan that keeps `target` (chart pixels) in sight with the least move: none when it already
 * shows inside `pad`; when it is bigger than the view, `focus` (its own node) is kept in sight,
 * as near the side the target grew toward as it goes. `view` is the chart's offset in the
 * viewport (`w` × `h`): a chart point p shows at p + view.
 */
export function keepInSight(view, viewport, target, focus = target, pad = 24) {
    const axis = (offset, size, lo, hi, flo, fhi) => {
        const room = size - 2 * pad;
        if (hi - lo <= room) {
            if (lo + offset < pad) return pad - lo;
            if (hi + offset > size - pad) return size - pad - hi;
            return offset;
        }
        // Too big: keep the focus in, with as much of the rest on the side it grew as fits;
        // grown both ways about evenly (a tall stack around it), centred.
        const before = flo - lo;
        const after = hi - fhi;
        if (Math.abs(before - after) <= pad) return size / 2 - (flo + fhi) / 2;
        return before > after ? size - pad - fhi : pad - flo;
    };
    return {
        x: Math.round(axis(view.x, viewport.w, target.left, target.right, focus.left, focus.right)),
        y: Math.round(axis(view.y, viewport.h, target.top, target.bottom, focus.top, focus.bottom))
    };
}

/** The pan that centres a box. */
export const centreOn = (viewport, box) => ({
    x: Math.round(viewport.w / 2 - (box.left + box.right) / 2),
    y: Math.round(viewport.h / 2 - (box.top + box.bottom) / 2)
});

/** A pan held so some of the chart (`margin` px) always shows: a drag can't lose it. */
export function clampPan(view, viewport, box, margin = 96) {
    const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi);
    return {
        x: Math.round(clamp(view.x, margin - box.right, viewport.w - margin - box.left)),
        y: Math.round(clamp(view.y, margin - box.bottom, viewport.h - margin - box.top))
    };
}
