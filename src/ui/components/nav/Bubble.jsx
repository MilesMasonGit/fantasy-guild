import React from 'react';
import { cn } from '../../utils/cn.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { useLiveMatEdges } from '../board/MatFitContext.jsx';
import { NameTag, NAME_TAG_CLS } from '../board/TokenBadges.jsx';

const ORB_OUTLINE_OFFSETS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/**
 * A resting bubble tucks in against the screen's edge: back by the column's padding (`px-3`) and
 * the orb picture's 2 see-through art pixels, so its drawn edge meets the edge of the screen.
 */
export const BUBBLE_TUCK_CLS = Object.freeze({
    left: '-translate-x-[calc(12px+2*var(--px))]',
    right: 'translate-x-[calc(12px+2*var(--px))]'
});

/**
 * How far the mat's column reaches under the bubble menu, as classes by the menu's side. On the left,
 * past the menu's padding (`px-3`) and the resting orbs' tuck ({@link BUBBLE_TUCK_CLS}, and the
 * picture's 2 see-through art pixels) to the orbs' drawn edge: 24 px and 4 art pixels, 32 / 40 / 36 px
 * as `--px` is 2 / 4 / 3. The mat, centred in its column, then leaves as much wood beside the resting
 * orbs as at the screen's other edge, where the banner corner and the item stubs stand on it and a
 * little onto the mat, as the orbs do when they pop out.
 * ⚠️ The reach past the padding moves the mat over and never grows it: the column names it
 * (`--mat-reach`) and `Board` fits the mat to its column less that much, so the fit, and with it every
 * Token's drawn size, is what it would be without the reach.
 * With the menu on the right the corner and the stubs share its edge, so the column reaches only under
 * its padding there.
 */
export const MAT_COLUMN_REACH_CLS = Object.freeze({
    left: '[--mat-reach:20px] md:[--mat-reach:28px] md:[@media(max-height:900px)]:[--mat-reach:24px] ml-[calc(-12px-var(--mat-reach))]',
    right: '-mr-3'
});

/** How far a popped-out orb's drawn edge reaches onto the mat, px. */
export const ORB_MAT_OVERLAP_PX = 8;

/**
 * How far a popped-out orb slides from its box's place, px, so its button's edge meets the point
 * `ORB_MAT_OVERLAP_PX` onto the mat; the picture's see-through rim is added in CSS (`ORB_POP_CLS`),
 * so the drawn edge lands there. The gap between the bubbles and the mat changes with the window
 * (a mat narrower than its column is centred in it), so it is measured, never a constant.
 */
export function orbReachPx({ side = 'left', boxLeft, boxWidth, orbWidth, matLeft, matRight }) {
    const centre = boxLeft + boxWidth / 2;
    if (side === 'right') return Math.round(matRight - ORB_MAT_OVERLAP_PX - (centre - orbWidth / 2));
    return Math.round(matLeft + ORB_MAT_OVERLAP_PX - (centre + orbWidth / 2));
}

/**
 * How far into the screen a popped-out orb and its name reach, px from the menu's own edge of the
 * screen: past the furthest of them, a window beside the nav (`useBesideNav`) covers nothing a
 * hovered orb shows. Per orb: its box's place and width, the orb's width, its `orbReachPx` (none
 * until the mat is measured: it pops to its box's place), the picture's see-through rim `rimPx`
 * (`ORB_POP_CLS` slides it that much further) and its name's width, centred under it.
 */
export function navPoppedReachPx({ side = 'left', viewWidth, orbs }) {
    let far = 0;
    for (const { boxLeft, boxWidth, orbWidth, reach, rimPx = 0, nameWidth = 0 } of orbs) {
        const slide = reach == null ? 0 : reach + (side === 'right' ? -rimPx : rimPx);
        const centre = boxLeft + boxWidth / 2 + slide;
        const half = Math.max(orbWidth, nameWidth) / 2;
        far = Math.max(far, side === 'right' ? viewWidth - (centre - half) : centre + half);
    }
    return Math.ceil(far);
}

/** `navPoppedReachPx` for the bubble menu on screen, read from its orbs as they stand. */
export function measureNavPoppedReach(nav, side, viewWidth) {
    const orbs = [];
    let probe = null;
    for (const box of nav.querySelectorAll('[data-nav-bubble]')) {
        const button = box.querySelector('[data-alpha-circle]');
        if (!button) continue;
        const r = box.getBoundingClientRect();
        const reachAttr = box.getAttribute('data-orb-reach');
        const slide = box.querySelector('[data-bubble-slide]');
        const rimPx = slide ? 2 * (parseFloat(getComputedStyle(slide).getPropertyValue('--px')) || 0) : 0;
        const label = button.getAttribute('aria-label') || '';
        if (label && !probe) {
            // The name is drawn only while hovered: measure one written the same way, unseen.
            probe = document.createElement('span');
            probe.className = `${NAME_TAG_CLS} absolute invisible pointer-events-none`;
            probe.style.left = '0';
            probe.style.top = '0';
            nav.appendChild(probe);
        }
        if (probe) probe.textContent = label;
        orbs.push({
            boxLeft: r.left,
            boxWidth: r.width,
            orbWidth: button.offsetWidth,
            reach: reachAttr == null ? null : Number(reachAttr),
            rimPx,
            nameWidth: label && probe ? probe.offsetWidth : 0
        });
    }
    probe?.remove();
    return navPoppedReachPx({ side, viewWidth, orbs });
}

/**
 * The orb popped out: `--orb-reach` (`orbReachPx`) plus the picture's 2 see-through art pixels, out
 * toward the mat. Selected, it stays there; tucked, it goes there while hovered or focused.
 */
export const ORB_POP_CLS = Object.freeze({
    left: Object.freeze({
        out: 'translate-x-[calc(var(--orb-reach)+2*var(--px))]',
        hover: 'group-hover:translate-x-[calc(var(--orb-reach)+2*var(--px))] group-focus-within:translate-x-[calc(var(--orb-reach)+2*var(--px))] has-[[data-limes-mark]]:translate-x-[calc(var(--orb-reach)+2*var(--px))]'
    }),
    right: Object.freeze({
        out: 'translate-x-[calc(var(--orb-reach)-2*var(--px))]',
        hover: 'group-hover:translate-x-[calc(var(--orb-reach)-2*var(--px))] group-focus-within:translate-x-[calc(var(--orb-reach)-2*var(--px))] has-[[data-limes-mark]]:translate-x-[calc(var(--orb-reach)-2*var(--px))]'
    })
});

/**
 * A strip behind the sliding orb, back to its box, counted as the bubble's for hovering.
 * ⚠️ Where the mat is far from the bubbles the orb slides clear of its box; without the strip the
 * pointer following it crossed a gap that was neither, the orb tucked back and fled it.
 */
const ORB_BRIDGE_CLS = {
    left: 'after:content-[""] after:absolute after:inset-y-0 after:right-full after:w-(--orb-bridge)',
    right: 'after:content-[""] after:absolute after:inset-y-0 after:left-full after:w-(--orb-bridge)'
};

/** Until the mat has been measured, the orb pops out to its box's own place. */
const POP_AT_BOX_CLS = 'group-hover:translate-x-0 group-focus-within:translate-x-0 has-[[data-limes-mark]]:translate-x-0';

/**
 * The strip of the column's padding beside a bubble, on the screen's side, counted as the bubble's
 * own for hovering. ⚠️ Without it a pointer there would hover the tucked orb, pop it out from under
 * itself, and flicker.
 */
const HOVER_PAD_CLS = {
    left: 'before:content-[""] before:absolute before:inset-y-0 before:-left-3 before:w-3',
    right: 'before:content-[""] before:absolute before:inset-y-0 before:-right-3 before:w-3'
};

/**
 * One circular menu button; `art` replaces the icon and `buttonProps` go on the button. `pip` reserves a
 * notification-pip slot. It rests tucked against the screen's edge and pops out, just onto the mat's edge, while hovered or focused; the
 * selected one (its screen open) stays out. Its box never moves: only the orb slides inside it.
 * While hovered or focused its `label` shows under the orb (`data-nav-name`), at once, as the mat
 * writes a Token's name; it rides on the sliding orb and takes no room in the column.
 */
export const Bubble = React.forwardRef(({ icon: Icon, art, buttonProps, label, color, onClick, active = false, disabled = false, pip = false, side = 'left', id, children, droppableProps, isValidDrop }, ref) => {
    const handleClick = (e) => {
        const rect = e.currentTarget?.getBoundingClientRect();
        if (rect) {
            const radius = Math.min(rect.width, rect.height) / 2;
            const dist = Math.hypot(e.clientX - (rect.left + rect.width / 2), e.clientY - (rect.top + rect.height / 2));
            if (dist > radius) {
                return; // Transparent corner outside the orb: ignore click
            }
        }
        EventBus.publish(ENGINE_EVENTS.AUDIO_PLAY, { clip: 'button_click' });
        onClick?.(e);
    };

    const orbSrc = `/assets/ui/u_orb_${color === 'blue' ? 'lblu' : color}.png`;

    // The box never moves, so the reach is measured from it against the mat's edges.
    const boxRef = React.useRef(null);
    const setBoxRef = React.useCallback((node) => {
        boxRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
    }, [ref]);
    const edges = useLiveMatEdges();
    const [reach, setReach] = React.useState(null);
    React.useLayoutEffect(() => {
        const measure = () => {
            const box = boxRef.current;
            const orb = box?.querySelector('[data-alpha-circle]');
            if (!edges || !orb) return;
            const r = box.getBoundingClientRect();
            if (!r.width || !orb.offsetWidth) return;
            const next = orbReachPx({ side, boxLeft: r.left, boxWidth: r.width, orbWidth: orb.offsetWidth, matLeft: edges.left, matRight: edges.right });
            setReach(prev => (prev === next ? prev : next));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [edges, side]);
    const pop = reach == null ? null : ORB_POP_CLS[side];

    // The same moments as the CSS that pops the orb out: the box hovered (strips included) or
    // anything in it focused.
    const [hovered, setHovered] = React.useState(false);
    const [focused, setFocused] = React.useState(false);
    const named = (hovered || focused) && !!label;

    const out = active;
    return (
        <div
            id={id}
            ref={setBoxRef}
            {...droppableProps}
            data-nav-bubble={out ? 'out' : 'tucked'}
            data-orb-reach={reach ?? undefined}
            onPointerEnter={(e) => { if (e.pointerType !== 'touch') setHovered(true); }}
            onPointerLeave={() => setHovered(false)}
            onFocus={() => setFocused(true)}
            onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false); }}
            className={cn('group relative isolate flex flex-col items-center rounded-full pointer-events-auto', HOVER_PAD_CLS[side], named && 'z-10', isValidDrop && 'ring-4 ring-gi-success')}
        >
            <div
                data-bubble-slide=""
                className={cn(
                    'relative isolate flex flex-col items-center transition-transform duration-200 ease-out motion-reduce:transition-none',
                    '[--px:2px] md:[--px:4px] md:[@media(max-height:900px)]:[--px:3px]',
                    !out && BUBBLE_TUCK_CLS[side],
                    out && pop?.out,
                    pop ? pop.hover : POP_AT_BOX_CLS,
                    pop && ORB_BRIDGE_CLS[side]
                )}
                style={pop ? { '--orb-reach': `${reach}px`, '--orb-bridge': `${Math.abs(reach)}px` } : undefined}
            >
            <button
                aria-label={label}
                {...buttonProps}
                onClick={handleClick}
                disabled={disabled}
                data-alpha-circle="true"
                className={cn(
                    'w-16 h-16 md:w-32 md:h-32 md:[@media(max-height:900px)]:w-24 md:[@media(max-height:900px)]:h-24 rounded-full flex items-center justify-center bg-center bg-no-repeat bg-contain outline-none',
                    'transition-all duration-200',
                    'peer',
                    !disabled && 'cursor-pointer',
                    disabled && 'opacity-40 cursor-not-allowed'
                )}
                style={{
                    backgroundImage: `url('${orbSrc}')`,
                    imageRendering: 'pixelated'
                }}
            >
                {art ?? <Icon
                    className="w-6 h-6 md:w-12 md:h-12 md:[@media(max-height:900px)]:w-9 md:[@media(max-height:900px)]:h-9 text-yellow-50 drop-shadow-[0_2px_0_rgba(0,0,0,0.75)] md:drop-shadow-[0_4px_0_rgba(0,0,0,0.75)]"
                />}
            </button>
            {!disabled && ORB_OUTLINE_OFFSETS.map(([dx, dy]) => (
                <span
                    key={`${dx}${dy}`}
                    data-orb-outline=""
                    aria-hidden="true"
                    className={cn('absolute top-0 left-1/2 -z-10 w-16 h-16 md:w-32 md:h-32 md:[@media(max-height:900px)]:w-24 md:[@media(max-height:900px)]:h-24 pointer-events-none [--px:2px] md:[--px:4px] md:[@media(max-height:900px)]:[--px:3px]', active ? 'block bg-gi-gold' : 'hidden peer-hover:block bg-white')}
                    style={{
                        translate: `calc(-50% + ${dx} * var(--px)) calc(${dy} * var(--px))`,
                        maskImage: `url("${orbSrc}")`,
                        WebkitMaskImage: `url("${orbSrc}")`,
                        maskSize: '100% 100%',
                        WebkitMaskSize: '100% 100%',
                        maskRepeat: 'no-repeat',
                        WebkitMaskRepeat: 'no-repeat',
                        imageRendering: 'pixelated'
                    }}
                />
            ))}
            {pip && (
                <span className="absolute top-1 right-2 w-2.5 h-2.5 rounded-full bg-gi-danger border border-black/50" />
            )}
            {children}
            {named && (
                <span data-nav-name={label} aria-hidden="true" className="absolute top-full left-1/2 -translate-x-1/2 z-20 flex pointer-events-none select-none">
                    <NameTag name={label} />
                </span>
            )}
            </div>
        </div>
    );
});

export default Bubble;
