import { cn } from '../../utils/cn.js';
import {
    BookOpen, Castle, Compass, Landmark, Map as MapIcon,
    Settings
} from 'lucide-react';
import { t } from '../../../i18n/index.js';
import { NavLimes } from '../limes/NavLimes.jsx';
import { Bubble, BUBBLE_TUCK_CLS } from './Bubble.jsx';

export { BUBBLE_TUCK_CLS };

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
 * Limes is the orb above Settings (`NavLimes`): the open screen's tip on hover, and the lessons.
 * The Bank bubble also carries `id="bank-bubble-target"`, the fallback landing spot
 * `ParticleOverlay.jsx` flies collected loot toward when the Guild Hall is not on screen.
 */

export const BubbleMenu = ({ ui, side = 'left', limesScreens }) => {
    const nav = ui.nav;

    return (
        <nav
            className={cn(
                // `relative` so the z-index below actually applies: it is what keeps the nav
                // ABOVE the bank drawer. ⚠️ The pointer passes through the menu's own box, which lies
                // over the mat's edge (`MAT_COLUMN_REACH_CLS`): only the bubbles take it.
                'pointer-events-none relative shrink-0 flex flex-col items-center gap-4 py-6 px-3 min-w-[80px] md:min-w-[150px] md:[@media(max-height:900px)]:gap-3 md:[@media(max-height:900px)]:py-4 md:[@media(max-height:900px)]:min-w-[116px]',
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
