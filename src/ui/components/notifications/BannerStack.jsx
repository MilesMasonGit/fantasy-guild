import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as Banners from '../../../systems/notifications/banners.js';
import { TONE, BANNER_KINDS } from '../../../systems/notifications/bannerKinds.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { UI_EVENTS } from '../../../systems/core/engineEvents.js';
import { t } from '../../../i18n/index.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { TokenSprite, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { PixelFrame, FRAME_KIND } from '../base/PixelFrame.jsx';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { BannerArt } from '../base/BannerArt.jsx';
import { useDrawn } from '../../dev/perf/drawSwitches.js';
import { cn } from '../../utils/cn.js';
import { outlineSubjects } from './bannerHighlight.js';
import { wholeBannersFit } from './bannerCorner.js';
import { BANNER_CORNER_TOP_PX as STACK_TOP_PX } from './stubGeometry.js';
import { MAT_TOP_BAR_PX } from '../board/MatTopBar.jsx';
import { useLeaving, useSlides } from './bannerMotion.js';
import { HERO_BANNER_WIDTH_PX } from './heroBannerPlace.js';
import { heldSubscribe, isCatchingUp } from '../../hooks/commitHold.js';

/**
 * The banners at the top centre, under where the mat's top bar sits: the guild's moments and
 * events (a place settled, a Hall star bought, an event arriving or leaving) and its problems.
 * Newest first, only whole ones: what does not fit waits behind a "+N more" and moves up as
 * others leave. A milestone drops in, stays a few seconds and lifts away by itself, with no
 * history to call it back; a problem stays until clicked or fixed. A click sends any one away.
 * A banner about a hero is not here: it rises over that hero (`HeroBannerLayer`).
 *
 * A banner: a big sprite on the left, a title and one line, in a studded frame over a gradient,
 * with a gold edge for a milestone and a red one for a problem. A milestone gets one pass of the
 * shine. Hovering a banner keeps it up and marks its heroes and Tokens on the mat with the "look
 * here" outline. A kind that `pointsTo` its Token (an event's) also asks, as it is clicked, for
 * that Token to be shown on the mat (`UI_EVENTS.SHOW_ON_MAT`): from the World Map or the Guild
 * Hall back to the mat, then a short gold pulse on it.
 *
 * Drawn outside the cameras, so a banner keeps its place on screen while the view glides between
 * the mat, the Guild Hall and the World Map; it shows over every one of them.
 */

export const BANNER_WIDTH_PX = 480;

/**
 * The banners, heard only while the window is shown: minimised, nothing comes, goes or slides, and
 * the restored window's one commit draws the banners up by then.
 */
export const subscribeBanners = heldSubscribe(Banners.subscribe);
/** The sprite box: item art (32 px) at 2x, hero faces and upgrade icons (64 px) at 1x. */
const SPRITE_PX = 64;
/** How long a banner takes to leave once it is out of the list (`gi-banner-lift`, `gi-hero-banner-sink`). */
export const LEAVE_MS = 260;
/** The "+N more" row's height, and the padding at each end of the list where banners fade out. */
const MORE_PX = 24;
const EDGE_PX = 8;

const BannerSprite = ({ sprite }) => {
    if (!sprite) return <div style={{ width: SPRITE_PX, height: SPRITE_PX }} />;
    if (sprite.kind === 'item') {
        return <ItemIcon item={sprite.id} size={SPRITE_PX} title={null} className="shrink-0" />;
    }
    // A Token (an event's): its board art at 1x.
    if (sprite.kind === 'token') {
        return (
            <span data-banner-token={sprite.id} className="shrink-0 flex items-center justify-center" style={{ width: SPRITE_PX, height: SPRITE_PX }}>
                <TokenSprite typeId={sprite.id} surface={TOKEN_SURFACE.INSPECT} size={SPRITE_PX} alt="" />
            </span>
        );
    }
    // A place: a square of its area banner at 1x, never shrunk.
    if (sprite.kind === 'area') {
        return (
            <div data-banner-area={sprite.id} className="relative shrink-0 overflow-hidden" style={{ width: SPRITE_PX, height: SPRITE_PX }}>
                <BannerArt banner={sprite.id} scale={1} />
            </div>
        );
    }
    return (
        <img
            src={sprite.src}
            alt=""
            draggable={false}
            width={SPRITE_PX}
            height={SPRITE_PX}
            className="select-none pointer-events-none"
            style={{ imageRendering: 'pixelated' }}
        />
    );
};

/**
 * One banner. `variant` `top` (the top-centre stack) or `hero` (a hero's column); `leaving`: out of
 * the list, drawn only while it goes.
 */
export const Banner = memo(function Banner({ banner, variant = 'top', leaving = false, waiting = false }) {
    const hovered = useRef(false);
    // ⚠️ Read once, as the banner is first drawn: one that came while minimised is simply up on
    // restore, no drop and no shine, and a later draw must not start them.
    const settled = useRef(isCatchingUp()).current;
    const problem = banner.tone === TONE.PROBLEM;
    const hero = variant === 'hero';
    useEffect(() => () => {
        if (!hovered.current) return;
        outlineSubjects([]);
        Banners.hold(banner.id, false);
    }, []);   // eslint-disable-line react-hooks/exhaustive-deps

    const enter = () => {
        if (leaving) return;
        hovered.current = true;
        Banners.hold(banner.id, true);
        if (banner.subjects.length) outlineSubjects(banner.subjects);
    };
    const leave = () => {
        if (!hovered.current) return;
        hovered.current = false;
        outlineSubjects([]);
        Banners.hold(banner.id, false);
    };

    return (
        <button
            type="button"
            data-banner={banner.kind}
            data-banner-slot={banner.id}
            data-banner-tone={banner.tone}
            data-banner-hero={banner.heroId ?? undefined}
            data-banner-leaving={leaving ? 'true' : undefined}
            data-banner-waiting={waiting ? 'true' : undefined}
            data-banner-settled={settled ? 'true' : undefined}
            className={cn(
                hero ? 'gi-hero-banner' : 'gi-banner',
                'block text-left cursor-pointer shrink-0',
                leaving || waiting ? 'pointer-events-none' : 'pointer-events-auto',
                waiting && 'invisible'
            )}
            style={{ width: hero ? HERO_BANNER_WIDTH_PX : BANNER_WIDTH_PX }}
            onMouseEnter={enter}
            onMouseLeave={leave}
            onClick={() => {
                if (leaving) return;
                leave();
                if (BANNER_KINDS[banner.kind]?.pointsTo) {
                    const subjects = banner.subjects.filter(s => s.type !== 'token' || BoardState.getTokenById(s.id));
                    if (subjects.length) EventBus.publish(UI_EVENTS.SHOW_ON_MAT, { subjects });
                }
                Banners.dismiss(banner.id);
            }}
        >
            <PixelFrame
                kind={FRAME_KIND.STUDS}
                frameClassName={cn(
                    'relative isolate overflow-hidden flex items-center gap-3 px-2 py-1 font-pixel text-amber-100',
                    problem ? 'ui-frame-studs-red' : 'ui-frame-studs-gold gi-banner-shine'
                )}
            >
                <div aria-hidden="true" data-banner-face={problem ? 'problem' : 'milestone'} className={cn('absolute inset-0 -z-10 pointer-events-none', problem ? 'gi-banner-face-problem' : 'gi-banner-face')} />
                <BannerSprite sprite={banner.sprite} />
                <div className="flex flex-col min-w-0 flex-1">
                    <span
                        data-banner-title
                        className="ui-text-title font-bold"
                        style={{ color: problem ? 'var(--color-ui-red)' : 'var(--color-ui-gold)' }}
                    >
                        {banner.title}
                    </span>
                    {banner.line && <span data-banner-line className="ui-text-body">{banner.line}</span>}
                </div>
            </PixelFrame>
        </button>
    );
});

/**
 * How many banners are shown whole: the rest stay laid out but unseen (so they can be measured, and
 * slide into place when they come up) and are counted in the "+N more" row. Also the stack's left
 * edge, in whole pixels, centring it in its box.
 * @param {number} n  banners drawn
 */
function useWholeBanners(clipRef, boxRef, outerRef, n) {
    const [fit, setFit] = useState(n);
    const [left, setLeft] = useState(null);
    const measure = () => {
        const outer = outerRef.current;
        if (outer) {
            const next = Math.max(0, Math.floor((outer.clientWidth - BANNER_WIDTH_PX) / 2));
            setLeft(l => (l === next ? l : next));
        }
        const clip = clipRef.current;
        const slots = boxRef.current ? [...boxRef.current.children] : [];
        // No box yet (not laid out, or not shown): nothing is measured, nothing waits.
        if (!clip || !slots.length || !clip.clientHeight) {
            setFit(f => (f === slots.length ? f : slots.length));
            return;
        }
        const top = slots[0].offsetTop;
        const bottoms = slots.map(el => el.offsetTop - top + el.offsetHeight);
        const more = clip.parentElement.querySelector('[data-banners-waiting]') ? MORE_PX : 0;
        const next = wholeBannersFit(bottoms, clip.clientHeight - 2 * EDGE_PX + more, MORE_PX);
        setFit(f => (f === next ? f : next));
    };
    useLayoutEffect(measure);
    useEffect(() => {
        const clip = clipRef.current;
        const outer = outerRef.current;
        if ((!clip && !outer) || typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(measure);
        if (outer) ro.observe(outer);
        if (clip) ro.observe(clip);
        for (const el of boxRef.current?.children || []) ro.observe(el);
        return () => ro.disconnect();
    });
    return { whole: Math.min(fit, n), left };
}

/** The top-centre stack. */
export const BannerStack = memo(function BannerStack() {
    const drawn = useDrawn('notifications');
    useSyncExternalStore(subscribeBanners, Banners.getVersion);
    const outerRef = useRef(null);
    const boxRef = useRef(null);
    const clipRef = useRef(null);
    const { top } = Banners.getView();
    const drawnOut = useLeaving(top, LEAVE_MS);
    const { whole, left } = useWholeBanners(clipRef, boxRef, outerRef, drawnOut.length);
    useSlides(boxRef);
    const live = useMemo(() => drawnOut.filter(d => !d.leaving).length, [drawnOut]);
    if (!drawn) return null;
    const waiting = Math.max(0, drawnOut.length - whole);
    return (
        <div ref={outerRef} className="absolute inset-x-0 bottom-0 pointer-events-none z-30" style={{ top: MAT_TOP_BAR_PX }}>
            {drawnOut.length > 0 && (
                <div
                    data-banners="top"
                    data-banners-up={live}
                    className="absolute flex flex-col items-center"
                    style={{ top: STACK_TOP_PX, bottom: STACK_TOP_PX, left: left ?? 0, width: BANNER_WIDTH_PX, visibility: left == null ? 'hidden' : undefined }}
                >
                    <div ref={clipRef} data-banners-clip className="gi-banner-clip min-h-0 overflow-hidden" style={{ padding: `${EDGE_PX}px 0` }}>
                        <div ref={boxRef} data-banners-list className="flex flex-col items-center gap-1.5">
                            {drawnOut.map((d, i) => <Banner key={d.banner.id} banner={d.banner} leaving={d.leaving} waiting={i >= whole} />)}
                        </div>
                    </div>
                    {waiting > 0 && (
                        <span
                            data-banners-waiting={waiting}
                            className="shrink-0 flex items-center px-2 font-pixel ui-text-body text-gi-muted"
                            style={{ height: MORE_PX }}
                        >
                            {t('banners.more', { count: waiting })}
                        </span>
                    )}
                </div>
            )}
        </div>
    );
});
