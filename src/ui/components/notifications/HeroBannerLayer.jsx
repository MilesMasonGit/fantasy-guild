import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import * as Banners from '../../../systems/notifications/banners.js';
import { useDrawn } from '../../dev/perf/drawSwitches.js';
import { t } from '../../../i18n/index.js';
import { Banner, LEAVE_MS, subscribeBanners } from './BannerStack.jsx';
import { useLeaving, useSlides } from './bannerMotion.js';
import { placeHeroColumns, samePlaces, HERO_BANNER_WIDTH_PX, HERO_BANNER_GAP_PX } from './heroBannerPlace.js';
import { subscribeHeroBarBubbles, heroBarBubblesVersion } from '../dock/heroBarBubbles.js';
import { heldSubscribe } from '../../hooks/commitHold.js';

const subscribeBubbles = heldSubscribe(subscribeHeroBarBubbles);

/**
 * The banners about a hero, over the mat: each rises from under that hero's figure in the hero bar
 * and stands above them (above the name and the bubbles), stays a few seconds (while hovered, as
 * long as the pointer is on it) and sinks back behind the bar. A click clears one. One column per
 * hero, newest nearest the hero, at most {@link HERO_COLUMN_SHOWN} at once with a "+N more" over
 * them; a column for a hero near a side is nudged in so it is never cut off, and one that would
 * cover a neighbour's stands above it instead (`heroBannerPlace.js`).
 *
 * ⚠️ The layer ends where the hero bar's strip begins and hides what is below that line: a banner
 * rises from it, and sinks behind it. Under the bar's own layer, so the heroes' heads and names
 * stay in front of a banner passing them.
 * Where each hero stands is read off the hero bar once the layer has drawn (a layout effect: only
 * when its banners change, a bubble on the bar changes or the screen is resized), never in a render.
 */

/** The most banners a hero's column shows at once. */
export const HERO_COLUMN_SHOWN = 4;

/** Where a hero's things on the bar end and where its middle is, in screen px, or null. */
function heroAnchor(heroId) {
    const v = String(heroId).replace(/["\\]/g, '\\$&');
    const figure = document.querySelector(`[data-dock-hero="${v}"]`);
    if (!figure) return null;
    const rect = figure.getBoundingClientRect();
    let top = rect.top;
    for (const el of document.querySelectorAll(`[data-dock-hero="${v}"] [data-dock-label], [data-dock-speech="${v}"]`)) {
        const r = el.getBoundingClientRect();
        if (r.height > 0) top = Math.min(top, r.top);
    }
    return { centreX: rect.left + rect.width / 2, top };
}

/** Each hero's banners up, as columns in drawing order (oldest at the top). */
function columnsOf(heroes) {
    const out = [];
    for (const list of heroes.values()) out.push(...[...list].reverse());
    return out.sort((a, b) => String(a.heroId).localeCompare(String(b.heroId)));
}

const HeroColumn = ({ heroId, items, place }) => {
    const boxRef = useRef(null);
    useSlides(boxRef);
    const live = items.filter(d => !d.leaving);
    const hidden = Math.max(0, live.length - HERO_COLUMN_SHOWN);
    const shown = new Set(live.slice(hidden).map(d => d.banner.id));
    const drawn = items.filter(d => d.leaving || shown.has(d.banner.id));
    return (
        <div
            data-hero-banners={heroId}
            data-hero-banners-left={place?.left}
            data-hero-banners-bottom={place?.bottom}
            className="absolute flex flex-col items-center gap-1"
            style={{
                width: HERO_BANNER_WIDTH_PX,
                left: place?.left ?? 0,
                bottom: place?.bottom ?? 0,
                visibility: place ? undefined : 'hidden',
                '--gi-rise': `${(place?.bottom ?? 0) + (place?.height ?? 0)}px`
            }}
        >
            {hidden > 0 && (
                <span
                    data-hero-banners-more={hidden}
                    className="shrink-0 px-2 font-pixel ui-text-body font-bold text-gi-gold bg-black/60"
                >
                    {t('banners.more', { count: hidden })}
                </span>
            )}
            <div ref={boxRef} className="flex flex-col items-center gap-1">
                {drawn.map(d => <Banner key={d.banner.id} banner={d.banner} variant="hero" leaving={d.leaving} />)}
            </div>
        </div>
    );
};

export const HeroBannerLayer = memo(function HeroBannerLayer() {
    const drawn = useDrawn('notifications');
    useSyncExternalStore(subscribeBanners, Banners.getVersion);
    // A bubble on the bar coming or going moves where a hero's things end.
    useSyncExternalStore(subscribeBubbles, heroBarBubblesVersion);
    const { heroes } = Banners.getView();
    const list = useMemo(() => columnsOf(heroes), [heroes]);
    const items = useLeaving(list, LEAVE_MS);
    const boxRef = useRef(null);
    const [places, setPlaces] = useState(() => new Map());
    const [, setResized] = useState(0);

    const byHero = new Map();
    for (const d of items) {
        const id = d.banner.heroId;
        if (!byHero.has(id)) byHero.set(id, []);
        byHero.get(id).push(d);
    }

    // After every draw: a placing that says the same keeps the state as it is, so it settles at once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    useLayoutEffect(() => {
        const box = boxRef.current;
        if (!box || typeof document === 'undefined') return;
        const boxRect = box.getBoundingClientRect();
        const columns = [];
        for (const el of box.querySelectorAll('[data-hero-banners]')) {
            const heroId = el.getAttribute('data-hero-banners');
            const anchor = heroAnchor(heroId);
            columns.push({
                heroId,
                centreX: anchor ? anchor.centreX - boxRect.left : boxRect.width / 2,
                baseline: (anchor ? Math.max(0, boxRect.bottom - anchor.top) : 0) + HERO_BANNER_GAP_PX,
                height: el.offsetHeight
            });
        }
        const next = placeHeroColumns(columns, { boxWidth: box.clientWidth });
        setPlaces(prev => (samePlaces(prev, next) ? prev : next));
    });

    useEffect(() => {
        const box = boxRef.current;
        if (!box || typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(() => setResized(n => n + 1));
        ro.observe(box);
        return () => ro.disconnect();
    }, [drawn]);

    if (!drawn) return null;
    return (
        <div
            ref={boxRef}
            data-hero-banner-layer
            className="absolute inset-0 overflow-hidden pointer-events-none z-30"
        >
            {[...byHero].map(([heroId, list]) => (
                <HeroColumn key={heroId} heroId={heroId} items={list} place={places.get(String(heroId))} />
            ))}
        </div>
    );
});
