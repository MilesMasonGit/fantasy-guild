import { useLayoutEffect, useRef, useState } from 'react';
import { useOptionalImage } from '../../hooks/useOptionalImage.js';
import { PixelFrame, FRAME_KIND, FRAME_BAND_PX } from '../base/PixelFrame.jsx';
import { KitButton, KIT_BUTTON_TONE } from '../base/KitButton.jsx';
import { t } from '../../../i18n/index.js';
import { TITLE_LOGO_SRC, fitScale } from './titleArt.js';

/**
 * The menu panel's measures, px. The panel stands at the left over the live mat, centred down the
 * screen, and leaves the mat's middle clear.
 */
export const LANDING_PANEL = Object.freeze({
    /**
     * One width for the menu and the slots: a 24-letter guild name in words fits its slot row
     * beside the away ring and the Load button (only a name of the widest letters is cut).
     */
    widthPx: 656,
    leftPx: 64,
    /** Room the panel keeps from the screen's top and foot; on a short screen the panel scrolls. */
    marginPx: 24,
    /** The logo's box: the name written out now, the owner's picture later, the same height. */
    logoHeightPx: 128,
    padXPx: 40
});

/** The logo box's inner width: the panel's, less its frame and its side room. */
const LOGO_WIDTH_PX = LANDING_PANEL.widthPx - 2 * FRAME_BAND_PX - 2 * LANDING_PANEL.padXPx;

/**
 * The game's name at the panel's head: the owner's logo (`TITLE_LOGO_SRC`) once that file exists,
 * at the largest whole multiple that fits its box; until then the name written in the font's
 * largest step. The box keeps one height either way, so the picture drops in with nothing moving.
 */
const LandingLogo = () => {
    const logo = useOptionalImage(TITLE_LOGO_SRC);
    const scale = logo ? fitScale(logo, { width: LOGO_WIDTH_PX, height: LANDING_PANEL.logoHeightPx }) : 1;
    return (
        <div data-landing-logo className="flex items-center justify-center" style={{ height: LANDING_PANEL.logoHeightPx }}>
            {logo ? (
                <h1 data-title-name="logo" className="m-0">
                    <img
                        src={logo.src}
                        alt={t('titleScreen.gameName')}
                        draggable={false}
                        style={{ width: logo.width * scale, height: logo.height * scale, maxWidth: 'none', imageRendering: 'pixelated' }}
                    />
                </h1>
            ) : (
                <h1 data-title-name="text" className="m-0 text-2xl leading-tight ui-text-outline-2 font-bold text-white tracking-widest text-center">
                    {t('titleScreen.gameName')}
                </h1>
            )}
        </div>
    );
};

/**
 * One of the panel's big buttons: the kit's button across the panel, its word in the display
 * size. `main` is the gold one (Continue).
 */
export const LandingButton = ({ id, main = false, onClick, children }) => (
    <KitButton
        tone={main ? KIT_BUTTON_TONE.MAIN : KIT_BUTTON_TONE.PLAIN}
        data-landing-item={id}
        onClick={onClick}
        className="w-full"
        buttonClassName="py-3 ui-text-display leading-tight tracking-widest uppercase"
    >
        {children}
    </KitButton>
);

/**
 * The panel's top, px: centred down the screen and rounded down to a whole pixel (a half-pixel
 * top blurs the frame's pixel art), never nearer the top than the margin.
 */
export function landingPanelTop(viewportHeight, panelHeight) {
    return Math.max(LANDING_PANEL.marginPx, Math.floor((viewportHeight - panelHeight) / 2));
}

/** {@link landingPanelTop} for the panel in `ref`, kept current as the window or the panel changes size. */
function useWholePixelTop(ref) {
    const [top, setTop] = useState(LANDING_PANEL.marginPx);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return undefined;
        const measure = () => setTop(landingPanelTop(window.innerHeight, Math.ceil(el.getBoundingClientRect().height)));
        measure();
        const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
        observer?.observe(el);
        window.addEventListener('resize', measure);
        return () => {
            observer?.disconnect();
            window.removeEventListener('resize', measure);
        };
    }, [ref]);
    return top;
}

/**
 * The title's panel over the live mat: the logo, then `children` (the menu, or the slots). The
 * screen-wide layer under it takes the pointer, so nothing reaches the mat; on a screen too short
 * for the panel it scrolls.
 */
export const LandingPanel = ({ view, children }) => {
    const panelRef = useRef(null);
    const top = useWholePixelTop(panelRef);
    return (
        <div
            data-title-screen
            data-title-over-scene
            className="fixed inset-0 z-(--z-modal) text-white overflow-y-auto bg-transparent"
        >
            <div style={{ paddingLeft: LANDING_PANEL.leftPx, paddingTop: top, paddingBottom: LANDING_PANEL.marginPx }}>
                <PixelFrame
                    ref={panelRef}
                    kind={FRAME_KIND.CHAMFER}
                    backdrop="bank"
                    data-landing-panel
                    data-landing-view={view}
                    style={{ width: LANDING_PANEL.widthPx }}
                    frameClassName="flex flex-col"
                >
                    <div className="pt-8 pb-6 border-b border-gi-border/40" style={{ paddingLeft: LANDING_PANEL.padXPx, paddingRight: LANDING_PANEL.padXPx }}>
                        <LandingLogo />
                    </div>
                    {children}
                </PixelFrame>
            </div>
        </div>
    );
};
