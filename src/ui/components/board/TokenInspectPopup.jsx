import { useRef, useLayoutEffect, useState, useEffect, useCallback } from 'react';
import { useEscapeLayer } from '../../utils/escapeLayers.js';
import { cn } from '../../utils/cn.js';
import { TokenCard, CARD_WIDTH_PX } from './TokenCard.jsx';
import { PixelFrame, FRAME_KIND, FRAME_BAND_PX } from '../base/PixelFrame.jsx';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { useTokenEvent } from './tokenEvents.js';
import { tailPlacement } from './cardTail.js';

/**
 * The Token card, floating beside the Token it is about. One at a time: clicking another Token
 * moves it there, clicking bare mat or pressing Escape closes it.
 * It follows the Token, not a remembered rectangle. On the mat a Token moves: it is pushed by
 * a 2×2 cascade, or dragged somewhere else, and the popup has to come along or it ends up
 * pointing at bare mat. So the anchor is looked up live by **instance id**
 * (`[data-token-id]`), and re-measured whenever something happens to that Token: once straight
 * away, and once more after the CSS move has finished, because a Token slides to its new point
 * over 220ms and measuring mid-slide would anchor to where it was passing through.
 * A tail on the card's edge facing the Token points at it (`cardTail.js`), and follows it the same way.
 */

/** Long enough for `MatToken`'s left/top transition to have settled. */
const MOVE_SETTLE_MS = 280;

export const TokenInspectPopup = ({ typeId, instanceId = null, anchorRect, onClose }) => {
    const popupRef = useRef(null);
    // The card inside its chamfer frame.
    const minWidth = CARD_WIDTH_PX + 2 * FRAME_BAND_PX;
    const [coords, setCoords] = useState({ top: 0, left: 0, w: 0, h: 0, dir: 'top' });
    const [isVisible, setIsVisible] = useState(false);
    const [targetRect, setTargetRect] = useState(anchorRect || null);
    // Bumped when the card changes size (it flips to its recipe list, a search narrows the
    // list), so the popup is placed again for its new size.
    const [layoutTick, setLayoutTick] = useState(0);
    const relayout = useCallback(() => setLayoutTick(t => t + 1), []);
    /** The Token rectangle the popup was last placed against; cleared to place it afresh. */
    const placedFor = useRef(null);
    const placedAt = useRef({ top: 0, left: 0 });
    // The card flipped between its blocks and its recipe list: place it afresh for its new face.
    const onFlip = useCallback(() => { placedFor.current = null; relayout(); }, [relayout]);

    useEffect(() => {
        const el = popupRef.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        let last = null;
        const ro = new ResizeObserver(() => {
            const size = `${el.offsetWidth}x${el.offsetHeight}`;
            if (size !== last) { last = size; relayout(); }
        });
        ro.observe(el);
        return () => ro.disconnect();
    }, [relayout]);

    /** Where the Token is on screen right now, falling back to where it was. */
    const measure = useCallback(() => {
        const el = instanceId && typeof document !== 'undefined'
            ? document.querySelector(`[data-token-id="${instanceId}"]`)
            : null;
        setTargetRect(el ? el.getBoundingClientRect() : (anchorRect || null));
    }, [instanceId, anchorRect]);

    useLayoutEffect(() => { measure(); }, [measure]);
    // A card that followed its Token into what it became may be told before the new Token is
    // drawn, and its first `TILE_CHANGED` came before this card listened: measure again once
    // the mat has drawn it.
    useEffect(() => {
        const timer = setTimeout(measure, MOVE_SETTLE_MS);
        return () => clearTimeout(timer);
    }, [measure]);

    // The Token moved, was replaced, or ran dry: re-anchor to wherever it is.
    useTokenEvent(BOARD_EVENTS.TILE_CHANGED, instanceId, () => {
        measure();
        setTimeout(measure, MOVE_SETTLE_MS);
    });

    useEffect(() => {
        if (typeof window === 'undefined') return undefined;
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [measure]);

    useLayoutEffect(() => {
        if (!targetRect || !popupRef.current) return;

        const popupEl = popupRef.current;
        const popupW = popupEl.offsetWidth || minWidth;
        const popupH = popupEl.offsetHeight || 320;

        const viewportW = window.innerWidth;
        const viewportH = window.innerHeight;
        const margin = 12;
        const tailGap = 10;

        // Only the card's size changed (a search narrowing the recipe list): stay put while it
        // still fits, so the search box does not slide away under the pointer.
        if (placedFor.current === targetRect
            && placedAt.current.left + popupW <= viewportW - margin && placedAt.current.top + popupH <= viewportH - margin) {
            setCoords(c => (c.w === popupW && c.h === popupH ? c : { ...c, w: popupW, h: popupH }));
            return;
        }
        placedFor.current = targetRect;

        const spaceTop = targetRect.top - margin;
        const spaceBottom = viewportH - targetRect.bottom - margin;
        const spaceRight = viewportW - targetRect.right - margin;
        const spaceLeft = targetRect.left - margin;

        // Favour top -> bottom, then right -> left
        let dir;
        if (spaceTop >= popupH + tailGap) {
            dir = 'top';
        } else if (spaceBottom >= popupH + tailGap) {
            dir = 'bottom';
        } else if (spaceRight >= popupW + tailGap && spaceRight >= spaceLeft) {
            dir = 'right';
        } else if (spaceLeft >= popupW + tailGap) {
            dir = 'left';
        } else {
            // Fallback to whichever vertical side has more room
            dir = spaceTop >= spaceBottom ? 'top' : 'bottom';
        }

        let top = 0;
        let left = 0;

        const tokenCenterX = targetRect.left + targetRect.width / 2;
        const tokenCenterY = targetRect.top + targetRect.height / 2;

        if (dir === 'top') {
            top = Math.max(margin, targetRect.top - tailGap - popupH);
            const idealLeft = tokenCenterX - popupW / 2;
            left = Math.max(margin, Math.min(viewportW - margin - popupW, idealLeft));
        } else if (dir === 'bottom') {
            top = Math.min(viewportH - margin - popupH, targetRect.bottom + tailGap);
            const idealLeft = tokenCenterX - popupW / 2;
            left = Math.max(margin, Math.min(viewportW - margin - popupW, idealLeft));
        } else if (dir === 'right') {
            left = Math.min(viewportW - margin - popupW, targetRect.right + tailGap);
            const idealTop = tokenCenterY - popupH / 2;
            top = Math.max(margin, Math.min(viewportH - margin - popupH, idealTop));
        } else if (dir === 'left') {
            left = Math.max(margin, targetRect.left - tailGap - popupW);
            const idealTop = tokenCenterY - popupH / 2;
            top = Math.max(margin, Math.min(viewportH - margin - popupH, idealTop));
        }

        // Whole pixels: a fractional position blurs the pixel-art icons inside.
        placedAt.current = { top: Math.round(top), left: Math.round(left) };
        setCoords({ top: Math.round(top), left: Math.round(left), w: popupW, h: popupH, dir });
        requestAnimationFrame(() => setIsVisible(true));
    }, [targetRect, typeId, layoutTick, minWidth]);

    useEffect(() => {
        const handleGlobalClick = (e) => {
            // The path as dispatched: a click that flips the card (Change recipe, a recipe row)
            // has already removed its own target by the time the click reaches the window.
            const path = typeof e.composedPath === 'function' ? e.composedPath() : [];
            const inside = popupRef.current && (path.includes(popupRef.current) || popupRef.current.contains(e.target));
            if (popupRef.current && !inside) {
                // Clicking another Token just moves the inspection to it.
                const onToken = e.target.closest('[data-token-id]');
                if (!onToken) {
                    onClose();
                }
            }
        };

        const timer = setTimeout(() => window.addEventListener('click', handleGlobalClick), 50);
        return () => {
            clearTimeout(timer);
            window.removeEventListener('click', handleGlobalClick);
        };
    }, [onClose]);

    // Read by the window's right-click listener, which is set once: re-adding it on every render
    // could drop the very right-click that re-rendered the card.
    const latest = useRef({ instanceId, onClose });
    latest.current = { instanceId, onClose };

    useEffect(() => {
        // Before anything else hears it (capture, on the window): a right-click on this card's own
        // Token must not reach that Token, whose own right-click would open the card again.
        const handleRightClick = (e) => {
            const popup = popupRef.current;
            if (!popup || popup.contains(e.target)) return;
            const { instanceId: shownId, onClose: close } = latest.current;
            const onToken = e.target?.closest?.('[data-token-id]');
            if (!onToken) { close(); return; }
            if (shownId != null && onToken.getAttribute('data-token-id') === String(shownId)) {
                e.preventDefault();
                e.stopPropagation();
                close();
            }
            // Another Token: its own right-click moves the card to it.
        };
        window.addEventListener('contextmenu', handleRightClick, true);
        return () => window.removeEventListener('contextmenu', handleRightClick, true);
    }, []);

    useEscapeLayer(true, onClose);

    const tail = tailPlacement(coords.dir, coords, targetRect);

    return (
        <div
            ref={popupRef}
            data-token-card-popup={coords.dir}
            className={cn(
                "fixed z-(--z-token-popup) transition-opacity duration-200 ease-out",
                isVisible ? "opacity-100" : "opacity-0 pointer-events-none"
            )}
            style={{ top: coords.top, left: coords.left, minWidth }}
        >
            <PixelFrame kind={FRAME_KIND.CHAMFER}>
                <TokenCard typeId={typeId} instanceId={instanceId} onClose={onClose} onViewChange={onFlip} />
            </PixelFrame>
            {tail && (
                <span
                    aria-hidden="true"
                    data-card-tail={tail.point}
                    className="absolute pointer-events-none"
                    style={{
                        left: tail.left,
                        top: tail.top,
                        width: tail.width,
                        height: tail.height,
                        backgroundImage: tail.uri,
                        backgroundSize: '100% 100%',
                        imageRendering: 'pixelated'
                    }}
                />
            )}
        </div>
    );
};
