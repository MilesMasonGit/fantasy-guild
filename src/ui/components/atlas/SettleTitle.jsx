import { useLayoutEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { EventBus } from '../../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { BannerArt } from '../base/BannerArt.jsx';
import { REGION_BANNER_SCALE } from '../board/MatRegionName.jsx';

/**
 * Settling's timing, in ms: the title waits for the gold banner to drop and the view to glide back
 * from the world map (`WorldCamera`), stays, and opens and closes in held frames. The heroes' walk
 * in is the engine's (`HeroMotion.WALK_IN`), timed to start once the title is up.
 */
export const SETTLE_TITLE = Object.freeze({ delayMs: 850, holdMs: 2600, openMs: 200, closeMs: 150 });

/** The clip the title plays as it opens (`AudioSystem`). */
export const SETTLE_FANFARE = 'settle_fanfare';

/** Where the band lies over the screen: above the Guild Hall, so the heroes walking in to it are seen, and under the banners. */
export const SETTLE_BAND = Object.freeze({ top: '17%', height: 'min(22%, 200px)' });

/** {@link SETTLE_BAND} in numbers (shares of the box, pixels), the gap it keeps from the Hall, and the least top it takes. */
export const SETTLE_BAND_FIT = Object.freeze({ top: 0.17, height: 0.22, maxPx: 200, gapPx: 12, leastTop: 0.04, rowBelow: 0.85 });

/**
 * Where the band lies, in pixels from the top of its box `boxH` high, round a Hall whose art spans `hall.top` to
 * `hall.bottom` there (the Hall roams on a new place's ground, so it is not always at the middle): at its usual
 * place when that is above the Hall; else just above the Hall when there is room; else just below the row the
 * heroes walk in to in front of it. {@link SETTLE_BAND} as it is when the Hall's art is unknown.
 */
export function settleBandFor(boxH, hall) {
    if (!(boxH > 0) || !hall || !(hall.bottom > hall.top)) return SETTLE_BAND;
    const f = SETTLE_BAND_FIT;
    const height = Math.min(f.height * boxH, f.maxPx);
    const usual = f.top * boxH;
    if (usual + height + f.gapPx <= hall.top) return { top: `${usual}px`, height: `${height}px` };
    const above = hall.top - f.gapPx - height;
    if (above >= f.leastTop * boxH) return { top: `${above}px`, height: `${height}px` };
    const below = hall.bottom + f.rowBelow * (hall.bottom - hall.top) + f.gapPx;
    return { top: `${Math.max(0, Math.min(below, boxH - height))}px`, height: `${height}px` };
}

/** The band round the Hall as the mat shows it now, measured against the band's own box. */
function bandOnScreen(box) {
    const hallArt = typeof document !== 'undefined' ? document.querySelector('[data-token-type="token_guild_hall"][data-token-art]') : null;
    if (!box || !hallArt) return SETTLE_BAND;
    const b = box.getBoundingClientRect();
    const h = hallArt.getBoundingClientRect();
    return settleBandFor(b.height, { top: h.top - b.top, bottom: h.bottom - b.top });
}

const STEPS = 4;
const held = (t) => Math.min(1, Math.ceil(t * STEPS) / STEPS);
const SHUT = 'inset(50% 0% 50% 0%)';
const OPEN = 'inset(0% 0% 0% 0%)';
/** The banner fades into the band at both ends. */
const FADE_ENDS = 'linear-gradient(to right, transparent 0%, #000 30%, #000 70%, transparent 100%)';

/** Play the fanfare. ⚠️ No pitch variance: that would draw from the game's random stream. */
export function playFanfare() {
    EventBus.publish(ENGINE_EVENTS.AUDIO_PLAY, { clip: SETTLE_FANFARE, options: { pitchVariance: 0 } });
}

/**
 * The title on settling a place: a dark band across the mat, opening from its middle line, the
 * place's banner at the top bar's 3× in it fading out at both ends, gold lines at its edges, and
 * over it the place's name in the display size with the hard outline, its land and line under it.
 * A press skips it (`onSkip`); under reduced motion (`still`) it neither opens nor closes. `band`
 * places it; by default it is placed round the Hall as it stands, measured once as it opens
 * ({@link settleBandFor}).
 *
 * @param {{ title: {id: string, name: string, practical: string, banner: string|null},
 *   closing?: boolean, still?: boolean, onSkip?: () => void, band?: object }} props
 */
export const SettleTitle = ({ title, closing = false, still = false, onSkip, band = null }) => {
    const root = useRef(null);
    const [fitted, setFitted] = useState(SETTLE_BAND);
    // Before the first paint, so the band never shows over the Hall for a frame.
    useLayoutEffect(() => {
        if (!band) setFitted(bandOnScreen(root.current?.offsetParent || root.current?.parentElement));
    }, [band]);
    return (
        <div ref={root} className="absolute inset-x-0 z-(--z-atlas) pointer-events-none" style={band || fitted}>
            <motion.div
                role="status"
                data-arrival-card={title.id}
                data-settle-title={title.id}
                data-settle-closing={closing ? 'true' : undefined}
                onPointerDown={onSkip}
                className="relative w-full h-full pointer-events-auto cursor-pointer bg-black/80"
                initial={still ? false : { clipPath: SHUT }}
                animate={{ clipPath: closing && !still ? SHUT : OPEN }}
                transition={{ duration: (closing ? SETTLE_TITLE.closeMs : SETTLE_TITLE.openMs) / 1000, ease: held }}
            >
                <BannerArt banner={title.banner} scale={REGION_BANNER_SCALE} focusY={0.6} style={{ maskImage: FADE_ENDS, WebkitMaskImage: FADE_ENDS }} />
                <div className="absolute inset-x-0 top-0 h-[2px] bg-[var(--color-ui-gold)] pointer-events-none" />
                <div className="absolute inset-x-0 bottom-0 h-[2px] bg-[var(--color-ui-gold)] pointer-events-none" />
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 px-4 text-center pointer-events-none">
                    <div data-arrival-name className="font-pixel ui-text-display ui-text-outline-2 font-bold tracking-[0.15em] text-white">{title.name}</div>
                    {title.practical && title.practical !== title.name && (
                        <div data-settle-terrain className="font-pixel ui-text-title ui-text-outline-2 tracking-[0.1em] text-white">{title.practical}</div>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
