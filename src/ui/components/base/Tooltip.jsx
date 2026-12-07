import { Children, cloneElement, forwardRef, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { PixelFrame, FRAME_KIND } from './PixelFrame.jsx';

/** Gap between the pointer and the tooltip, so the tip never covers what is under the cursor. */
export const TIP_OFFSET_X = 16;
export const TIP_OFFSET_Y = 20;
/** Closest the tooltip comes to a window edge. */
export const TIP_EDGE = 8;

/**
 * Where the tooltip's top-left corner goes for a pointer at (x, y): below and right of it, or
 * flipped to the left and/or above when that would run past the window's right or bottom edge,
 * and never off the window.
 */
export function tipPosition(x, y, width, height, viewW, viewH) {
    let left = x + TIP_OFFSET_X;
    if (left + width > viewW - TIP_EDGE) left = x - TIP_OFFSET_X - width;
    let top = y + TIP_OFFSET_Y;
    if (top + height > viewH - TIP_EDGE) top = y - TIP_OFFSET_Y - height;
    left = Math.max(TIP_EDGE, Math.min(left, viewW - TIP_EDGE - width));
    top = Math.max(TIP_EDGE, Math.min(top, viewH - TIP_EDGE - height));
    return { left, top };
}

/**
 * Where the pointer last was, so a tip that opens without a pointer event of its own (a Token's,
 * a flag's) starts beside the cursor.
 */
let lastPointer = null;
if (typeof window !== 'undefined') {
    window.addEventListener('pointermove', (e) => { lastPointer = { x: e.clientX, y: e.clientY }; }, { passive: true, capture: true });
}

/** Under the middle of an element, for a tip shown before the pointer has moved at all. */
const pointUnder = (anchor) => {
    const r = anchor?.getBoundingClientRect?.();
    return r ? { x: r.left + r.width / 2, y: r.bottom } : null;
};

const place = (el, pointer) => {
    if (!el || !pointer) return;
    const { left, top } = tipPosition(pointer.x, pointer.y, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight);
    el.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
};

/**
 * The game's one tooltip: a dark box in the chamfer pixel frame that follows the pointer. Wraps a single child
 * element and adds pointer handlers to it (the child's own handlers still run).
 *
 * No browser `title` tips anywhere (the lint keeps them out): a rich tip wraps its control in
 * this, a one-line tip on a plain element is its `data-tip` (`TipLayer`).
 *
 * ⚠️ Following the pointer moves the box directly (a transform on its own node), never through
 * React state, so the panel underneath does not re-render while the cursor moves. Only this
 * component re-renders, on show and hide. The tip stays hidden while a mouse button is held, so
 * it never shows over a drag.
 *
 * @param {{ title?: string, lines?: string[], content?: React.ReactNode, disabled?: boolean,
 *   maxWidth?: number, children: React.ReactElement }} props
 */
export const Tooltip = ({ title, lines, content, disabled = false, maxWidth = 280, children }) => {
    const [open, setOpen] = useState(false);
    const pointerRef = useRef(null);
    const tipRef = useRef(null);
    const child = Children.only(children);
    const ownRef = useRef(child.props);
    ownRef.current = child.props;

    const shownLines = lines ? lines.filter(Boolean) : [];
    const hasContent = !!(title || shownLines.length || content);
    const shown = open && hasContent && !disabled;

    useLayoutEffect(() => {
        if (shown) place(tipRef.current, pointerRef.current);
    }, [shown, title, lines, content]);

    const onPointerEnter = useCallback((e) => {
        ownRef.current.onPointerEnter?.(e);
        if (e.pointerType === 'touch' || e.buttons) return;
        pointerRef.current = { x: e.clientX, y: e.clientY };
        setOpen(true);
    }, []);
    const onPointerMove = useCallback((e) => {
        ownRef.current.onPointerMove?.(e);
        pointerRef.current = { x: e.clientX, y: e.clientY };
        if (e.buttons) { setOpen(false); return; }
        place(tipRef.current, pointerRef.current);
    }, []);
    const onPointerLeave = useCallback((e) => {
        ownRef.current.onPointerLeave?.(e);
        setOpen(false);
    }, []);
    const onPointerDown = useCallback((e) => {
        ownRef.current.onPointerDown?.(e);
        setOpen(false);
    }, []);

    const wrapped = cloneElement(child, { onPointerEnter, onPointerMove, onPointerLeave, onPointerDown });
    // ⚠️ The same shape shown or hidden, or React would remount the child on every hover.
    return (
        <>
            {wrapped}
            {shown && typeof document !== 'undefined' && createPortal(
                <TipBox ref={tipRef} title={title} lines={shownLines} content={content} maxWidth={maxWidth} />,
                document.body
            )}
        </>
    );
};

/** The tooltip's box, in the chamfer pixel frame: gold title, muted lines, then any content. */
const TipBox = forwardRef(function TipBox({ title, lines = [], content, maxWidth, tipProps }, ref) {
    return (
        <div
            ref={ref}
            role="tooltip"
            data-tooltip
            className="fixed left-0 top-0 z-(--z-tooltip) w-max pointer-events-none"
            style={{ maxWidth, transform: 'translate3d(-9999px, -9999px, 0)' }}
            {...tipProps}
        >
            <PixelFrame kind={FRAME_KIND.CHAMFER} frameClassName="p-0.5 leading-snug text-white">
                {title && <div className="ui-text-title font-bold text-gi-gold">{title}</div>}
                {lines.map((line, i) => <div key={i} className="ui-text-body text-white/70">{line}</div>)}
                {content && <div className="ui-text-body">{content}</div>}
            </PixelFrame>
        </div>
    );
});

/** The attribute that gives a plain element a one-line game tooltip (`TipLayer`). */
export const TIP_ATTR = 'data-tip';

/** The attribute that gives an element an item's full tooltip, by the item's id (`TipLayer`). */
export const ITEM_TIP_ATTR = 'data-item-tip';
/** Lines under an item's tooltip, one to a line break: the place's own note ("3 cycles left"). */
export const ITEM_NOTE_ATTR = 'data-item-note';

/**
 * The one way to give an element an item's full tooltip (the Bank tile's): spread these on it.
 * `note` is a line or a list of lines shown under the item's own; empty ones are left out.
 */
export function itemTipProps(itemId, note = null) {
    if (!itemId) return {};
    const lines = (Array.isArray(note) ? note : [note]).filter(Boolean);
    return lines.length
        ? { [ITEM_TIP_ATTR]: itemId, [ITEM_NOTE_ATTR]: lines.join('\n') }
        : { [ITEM_TIP_ATTR]: itemId };
}

/**
 * The element whose `data-tip` or `data-item-tip` speaks for `target`: the nearest one up its
 * tree. An empty `data-tip` stops the search, so a control can keep an outer element's tip off itself.
 */
export function tipOwner(target) {
    const el = target?.closest?.(`[${TIP_ATTR}],[${ITEM_TIP_ATTR}]`);
    return el && (el.getAttribute(ITEM_TIP_ATTR) || el.getAttribute(TIP_ATTR)) ? el : null;
}

/** What an owner's tip says, as one string that changes when the tip does. */
const tipKey = (el) => (el ? `${el.getAttribute(ITEM_TIP_ATTR) || ''}|${el.getAttribute(ITEM_NOTE_ATTR) || ''}|${el.getAttribute(TIP_ATTR) || ''}` : null);

/**
 * The one listener behind every `data-tip` and `data-item-tip`: the game's tooltip, at once, for
 * whatever plain element under the pointer carries one, so a control needs one attribute where it
 * used to need a browser `title`. Mounted once at the root. Like `Tooltip`: never for touch, hidden
 * while a button is held, and after a press it stays hidden until the pointer moves to another element.
 * `itemTip` draws an item's tooltip (`{ itemId, note }`); it is handed in from the root because the
 * item's layout sits above this file. Without it an item's tip falls back to its plain `data-tip`.
 */
export const TipLayer = ({ itemTip: ItemTipContent = null }) => {
    const [tip, setTip] = useState(null);
    useEffect(() => {
        let current = null;
        let currentText = null;
        let pressed = null;
        const show = (el) => {
            const text = tipKey(el);
            if (el === current && text === currentText) return;
            current = el;
            currentText = text;
            setTip(el ? {
                el,
                text: el.getAttribute(TIP_ATTR),
                itemId: el.getAttribute(ITEM_TIP_ATTR),
                note: el.getAttribute(ITEM_NOTE_ATTR)
            } : null);
        };
        const onMove = (e) => {
            if (e.pointerType === 'touch' || e.buttons) { show(null); return; }
            const el = tipOwner(e.target);
            if (el !== pressed) pressed = null;
            show(pressed ? null : el);
        };
        const onDown = (e) => { pressed = tipOwner(e.target); show(null); };
        const onLeave = () => { pressed = null; show(null); };
        document.addEventListener('pointerover', onMove, true);
        document.addEventListener('pointermove', onMove, { capture: true, passive: true });
        document.addEventListener('pointerdown', onDown, true);
        document.documentElement.addEventListener('pointerleave', onLeave);
        window.addEventListener('blur', onLeave);
        return () => {
            document.removeEventListener('pointerover', onMove, true);
            document.removeEventListener('pointermove', onMove, { capture: true });
            document.removeEventListener('pointerdown', onDown, true);
            document.documentElement.removeEventListener('pointerleave', onLeave);
            window.removeEventListener('blur', onLeave);
        };
    }, []);
    // An element removed under a still pointer leaves its tip up until the pointer moves; a press,
    // the usual way a control goes, has already hidden it.
    if (!tip || !tip.el.isConnected) return null;
    if (tip.itemId && ItemTipContent) {
        return (
            <FloatingTip
                content={<ItemTipContent itemId={tip.itemId} note={tip.note ? tip.note.split('\n') : null} />}
                maxWidth={300}
                anchor={tip.el}
                tipProps={{ 'data-tip-layer': true, 'data-item-tip-layer': tip.itemId }}
            />
        );
    }
    if (!tip.text) return null;
    return <FloatingTip title={tip.text} anchor={tip.el} tipProps={{ 'data-tip-layer': true }} />;
};

/**
 * The same tooltip for a caller that decides itself when it shows (a Token resting under the
 * pointer, a flag, a hero tab after a pause): mounted while shown, it follows the pointer from
 * wherever it is, or starts under `anchor` until the pointer moves.
 * `tipProps` lands on the box (the callers' `data-*` hooks).
 * @param {{ title?: string, lines?: string[], content?: React.ReactNode, maxWidth?: number|string,
 *   anchor?: Element|null, tipProps?: object }} props
 */
export const FloatingTip = ({ title, lines, content, maxWidth = 280, anchor = null, tipProps }) => {
    const tipRef = useRef(null);
    const shownLines = lines ? lines.filter(Boolean) : [];
    useLayoutEffect(() => {
        place(tipRef.current, lastPointer || pointUnder(anchor));
    });
    useEffect(() => {
        const onMove = (e) => place(tipRef.current, { x: e.clientX, y: e.clientY });
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
    }, []);
    if (typeof document === 'undefined') return null;
    return createPortal(
        <TipBox ref={tipRef} title={title} lines={shownLines} content={content} maxWidth={maxWidth} tipProps={tipProps} />,
        document.body
    );
};
