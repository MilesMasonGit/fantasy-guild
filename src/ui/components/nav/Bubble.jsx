import React from 'react';
import { cn } from '../../utils/cn.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';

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
 * notification-pip slot. It rests tucked against the screen's edge and pops out to its place while hovered or focused; the selected one (its screen
 * open) stays out. Its box never moves: only the orb slides inside it.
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

    const out = active;
    return (
        <div
            id={id}
            ref={ref}
            {...droppableProps}
            data-nav-bubble={out ? 'out' : 'tucked'}
            className={cn('group relative isolate flex flex-col items-center rounded-full', HOVER_PAD_CLS[side], isValidDrop && 'ring-4 ring-gi-success')}
        >
            <div
                data-bubble-slide=""
                className={cn(
                    'relative isolate flex flex-col items-center transition-transform duration-200 ease-out motion-reduce:transition-none',
                    '[--px:2px] md:[--px:4px] md:[@media(max-height:900px)]:[--px:3px]',
                    !out && BUBBLE_TUCK_CLS[side],
                    'group-hover:translate-x-0 group-focus-within:translate-x-0 has-[[data-limes-mark]]:translate-x-0'
                )}
            >
            <button
                title={label}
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
            </div>
        </div>
    );
});

export default Bubble;
