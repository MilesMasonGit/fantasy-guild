import React from 'react';
import { cn } from '../../utils/cn.js';
import {
    BookOpen, Castle, Compass, Landmark, Map as MapIcon,
    Settings
} from 'lucide-react';
import { t } from '../../../i18n/index.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { NavLimes } from '../limes/NavLimes.jsx';

/**
 * BubbleMenu: the vertical column of glassmorphic bubble buttons used for navigation.
 * Default-docked on the left; a Settings toggle (`ui.bubbleMenuRight`) swaps it to the right
 * edge (side is decided in ReactRoot and passed down).
 * Six bubbles: Guild Hall, the Item Bank, the Shop (its own drawer), the Atlas and the Encyclopedia
 * (overlays over the mat) and Settings. They share one 'only one view open at once' rule (`ui.nav`): clicking a
 * bubble closes whatever any of the others has open, and clicking the active one closes it. This applies only to the bubbles
 * themselves; a contextual 'open the drawer' prompt still opens the Bank pane independently,
 * without closing anything else. Heroes live in the always-visible Hero Dock and have no
 * bubble.
 * The bubbles rest tucked against the screen's edge and pop out one at a time on hover; the
 * selected one stays out (`Bubble`), and so does one a Limes lesson outlines.
 * Limes stands above Settings (`NavLimes`): the open screen's tip on hover, and the lessons.
 * The Bank bubble also carries `id="bank-bubble-target"`, the fallback landing spot
 * `ParticleOverlay.jsx` flies collected loot toward when the Guild Hall is not on screen.
 */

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
 * One circular menu button. `pip` reserves a notification-pip slot. It rests tucked against the
 * screen's edge and pops out to its place while hovered or focused; the selected one (its screen
 * open) stays out. Its box never moves: only the orb slides inside it.
 */
const Bubble = React.forwardRef(({ icon: Icon, label, color, onClick, active = false, disabled = false, pip = false, side = 'left', id, children, droppableProps, isValidDrop }, ref) => {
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
                <Icon
                    className="w-6 h-6 md:w-12 md:h-12 md:[@media(max-height:900px)]:w-9 md:[@media(max-height:900px)]:h-9 text-yellow-50 drop-shadow-[0_2px_0_rgba(0,0,0,0.75)] md:drop-shadow-[0_4px_0_rgba(0,0,0,0.75)]"
                />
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

export const BubbleMenu = ({ ui, side = 'left', limesScreens }) => {
    const nav = ui.nav;

    return (
        <nav
            className={cn(
                // `relative` so the z-index below actually applies: it is what keeps the nav
                // ABOVE the bank drawer.
                'pointer-events-auto relative shrink-0 flex flex-col items-center gap-4 py-6 px-3 min-w-[80px] md:min-w-[150px] md:[@media(max-height:900px)]:gap-3 md:[@media(max-height:900px)]:py-4 md:[@media(max-height:900px)]:min-w-[116px]',
                // The 32 px strip at a whole scale, never stretched to the menu's width: 2×, 4× from md.
                'bg-[length:64px_64px] md:bg-[length:128px_128px] md:[@media(max-height:900px)]:bg-[length:96px_96px]',
                'z-(--z-nav)'
            )}
            data-bubble-menu-side={side}
            style={{
                backgroundImage: `url('/assets/ui/u_bar.png')`,
                backgroundRepeat: 'repeat-y',
                backgroundPosition: 'left top',
                imageRendering: 'pixelated'
            }}
        >
            <Bubble id="guild-bubble-target" icon={Castle} label="Guild Hall" color="purple" side={side} active={nav.isActive('guild')} onClick={() => nav.toggle('guild')} />
            {/**
             * No Heroes bubble: the Hero Dock is always on screen, so there is nothing to
             * toggle.
             */}
            <Bubble id="bank-bubble-target" icon={Landmark} label="Item Bank" color="yellow" side={side} active={nav.isActive('bank')} onClick={() => nav.toggle('bank')} />
            {/**
             * The Shop: the one menu that is deliberately off-board. The design's rule is not
             * 'no menus' but 'no menu decides what the board does'; a Shop Token would have
             * permanently consumed a spot AND a hero purely to keep progression ticking.
             */}
            <Bubble id="shop-bubble-target" icon={MapIcon} label="Shop" color="green" side={side} active={nav.isActive('shop')} onClick={() => nav.toggle('shop')} />
            <Bubble id="atlas-bubble-target" icon={Compass} label="Atlas" color="blue" side={side} active={nav.isActive('atlas')} onClick={() => nav.toggle('atlas')} />
            <Bubble id="encyclopedia-bubble-target" icon={BookOpen} label={t('encyclopedia.open')} color="lime" side={side} active={nav.isActive('encyclopedia')} onClick={() => nav.toggle('encyclopedia')} />

            <div className="mt-auto" />
            <NavLimes screens={limesScreens} side={side} />
            <Bubble icon={Settings} label="Settings" color="red" side={side} active={nav.isActive('settings')} onClick={() => nav.toggle('settings')} />
        </nav>
    );
};

export default BubbleMenu;
