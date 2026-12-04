import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { useOptionalImage } from '../../hooks/useOptionalImage.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { useWholeWidth } from '../../hooks/useWholeWidth.js';
import { useLiveMatFit, useLiveMatEdges } from './MatFitContext.jsx';
import { PixelFrame, FRAME_KIND, FRAME_BAND_PX } from '../base/PixelFrame.jsx';
import { cn } from '../../utils/cn.js';
import { t } from '../../../i18n/index.js';
import { TITLE_LOGO_SRC } from '../title/titleArt.js';

/**
 * The bar's height in px: the signboard and its hard shadow. The mat does not sit under it:
 * `ReactRoot` stacks the bar above `Board` in a column, so the box `Board` measures for its fit
 * (`useBoardScale`) is this much shorter and the mat shrinks to match.
 */
export const MAT_TOP_BAR_PX = 64;

/** The signboard's framed box: the bar's height less the frame's hard shadow under it. */
export const TOP_BAR_BOARD_PX = MAT_TOP_BAR_PX - 4;

/** The room inside the signboard's frame, px: where the logo, the coins and the banner stand. */
export const TOP_BAR_INNER_PX = TOP_BAR_BOARD_PX - 2 * FRAME_BAND_PX;

/**
 * Whether the bar's middle shows the Token cap and Upkeep while no map mode is on. Off for now
 * (owner: not used enough); the badges' code stays for their return.
 */
export const SHOW_MAT_COUNTS = false;

/** The widest the logo's picture may stand, px, once the owner draws it. */
export const MAT_LOGO_SLOT_PX = 288;

/** Between the signboard's three parts, px. */
export const TOP_BAR_GAP_PX = 12;

/**
 * Under this bar width the logo keeps its crest and drops its words, so the coins keep the middle
 * on a small window (1024 px wide).
 */
export const LOGO_WORDS_MIN_BAR_PX = 1100;

/** The share of the bar the place's banner window takes, before its name asks for more. */
export const TOP_BAR_WINDOW_SHARE = 0.27;

/** The banner window's narrowest, px. */
export const TOP_BAR_WINDOW_MIN_PX = 200;

/** The banner window's width for a bar `barW` px wide: whole px, from the mat's width. */
export function topBarWindowPx(barW) {
    return Math.max(TOP_BAR_WINDOW_MIN_PX, Math.floor((barW || 0) * TOP_BAR_WINDOW_SHARE));
}

/** Wood between the banner window and the signboard's frame at the right, px. */
export const TOP_BAR_WINDOW_MARGIN_PX = 4;

/**
 * The widest the banner window may be, px, so the middle keeps `middleNeed` px on the mat's centre
 * line (the coin slot's width); null while nothing in the middle has said what it needs. A longer
 * name is cut with an ellipsis (the whole name is on hover).
 */
export function topBarWindowMaxPx(innerW, middleNeed) {
    if (!(middleNeed > 0)) return null;
    return Math.max(0, Math.floor((innerW - middleNeed) / 2) - TOP_BAR_GAP_PX - TOP_BAR_WINDOW_MARGIN_PX);
}

/** How the middle's content tells the bar its width (`useReportTopBarMiddle`). */
const TopBarMiddleContext = createContext(null);

/** Reports `w` px as what the bar's middle needs, while mounted; 0 again after. */
export function useReportTopBarMiddle(w) {
    const report = useContext(TopBarMiddleContext);
    useLayoutEffect(() => {
        report?.(w);
        return () => report?.(0);
    }, [report, w]);
}

/** The wood inside the frame: two hard bands, no gradient (UI_STYLE). */
export const TOP_BAR_WOOD = 'linear-gradient(#3b2414 0 50%, #331f11 50% 100%)';

/**
 * The bar's own icons, drawn at 32 px, their art's own size. Placeholders until the owner draws the
 * Token, upkeep and coin icons (owner_art_list.md).
 */
export const TOP_BAR_ICON = Object.freeze({
    TOKENS: '/assets/ui/u_tree.png',
    UPKEEP: '/assets/ui/u_coin_small.png',
    COINS: '/assets/ui/u_coin_small.png'
});

/** One of {@link TOP_BAR_ICON}, crisp at the item bar's 32 px. */
export const TopBarIcon = ({ src }) => (
    <img src={src} alt="" draggable={false} width={32} height={32} className="select-none pointer-events-none" style={{ imageRendering: 'pixelated' }} />
);

/**
 * The bar's width in px: the mat's own on-screen width (its size in mat units times the fit
 * `Board` reports). Only until `Board` has reported the mat's drawn edges, which the bar takes
 * once it has them.
 */
export function useMatScreenWidth() {
    const mat = useMatSize();
    const fit = useLiveMatFit();
    return Math.round(mat.w * fit);
}

/**
 * Where the bar stands, from the mat's drawn edges: both rounded to whole px, so the bar is as
 * wide as the mat and its edges are crisp. Null until `Board` has reported them.
 */
export function barSpanFromEdges(edges) {
    if (!edges) return null;
    const left = Math.round(edges.left);
    const right = Math.round(edges.right);
    return right > left ? { left, width: right - left } : null;
}

/** The placeholder crest's art, 12 x 15 art pixels: a gold-rimmed red shield with a die's face. */
const CREST_ART = Object.freeze({
    w: 12,
    h: 15,
    rects: [
        ['#1f120a', [[0, 0, 12, 9], [1, 9, 10, 2], [2, 11, 8, 2], [4, 13, 4, 2]]],
        ['#e0a526', [[1, 1, 10, 8], [2, 9, 8, 2], [3, 11, 6, 2], [5, 13, 2, 1]]],
        ['#8b1e1e', [[2, 2, 8, 7], [3, 9, 6, 2], [4, 11, 4, 1]]],
        ['#f8fafc', [[3, 3, 2, 2], [7, 3, 2, 2], [5, 6, 2, 2], [3, 9, 2, 1], [7, 9, 2, 1]]]
    ]
});
/** The crest's scale: the biggest whole multiple that fits inside the frame. */
export const CREST_SCALE = Math.floor(TOP_BAR_INNER_PX / CREST_ART.h);

/** The owner's crest picture: drawn, it replaces the crest drawn in code, words kept. */
export const TOP_BAR_CREST_SRC = '/assets/ui/u_top_bar_crest.png';

/** The biggest whole multiple of a `w` x `h` picture that fits `maxW` x `maxH`, never below 1. */
export const fitScale = (w, h, maxW, maxH) => Math.max(1, Math.floor(Math.min(maxW / w, maxH / h)));

/**
 * Stands a picture `h` px tall on a whole pixel in the frame's room: centring an odd leftover
 * would put it half a pixel down.
 */
const wholeTop = (h) => ({ alignSelf: 'flex-start', marginTop: Math.max(0, Math.floor((TOP_BAR_INNER_PX - h) / 2)), flex: 'none' });

const Crest = ({ crestSrc }) => {
    const art = useOptionalImage(crestSrc);
    if (art) {
        const k = fitScale(art.width, art.height, TOP_BAR_INNER_PX, TOP_BAR_INNER_PX);
        return (
            <img data-mat-logo-crest="art" src={art.src} alt="" draggable={false}
                style={{ width: art.width * k, height: art.height * k, maxWidth: 'none', imageRendering: 'pixelated', ...wholeTop(art.height * k) }} />
        );
    }
    const k = CREST_SCALE;
    return (
        <svg data-mat-logo-crest="code" aria-hidden="true" width={CREST_ART.w * k} height={CREST_ART.h * k}
            viewBox={`0 0 ${CREST_ART.w} ${CREST_ART.h}`} shapeRendering="crispEdges" style={wholeTop(CREST_ART.h * k)}>
            {CREST_ART.rects.map(([fill, rs]) => rs.map(([x, y, w, h]) => (
                <rect key={`${fill}${x},${y}`} x={x} y={y} width={w} height={h} fill={fill} />
            )))}
        </svg>
    );
};

/**
 * The signboard's left end: the game's logo. Once the owner draws it (`u_title_logo.png`, the
 * title screen's) it stands alone at a whole multiple that fits; until then a crest (drawn in
 * code until `u_top_bar_crest.png` exists) and the game's name in the display type. On a narrow
 * bar the name drops and the crest stays.
 * @param {{ logoSrc?: string, crestSrc?: string }} props  both for tests
 */
export const MatLogo = ({ logoSrc = TITLE_LOGO_SRC, crestSrc = TOP_BAR_CREST_SRC }) => {
    const logo = useOptionalImage(logoSrc);
    if (logo) {
        const scale = fitScale(logo.width, logo.height, MAT_LOGO_SLOT_PX, TOP_BAR_INNER_PX);
        return (
            <div data-mat-logo="logo" className="shrink-0 h-full flex items-center">
                <img
                    src={logo.src}
                    alt={t('matTopBar.logoText')}
                    draggable={false}
                    style={{ width: logo.width * scale, height: logo.height * scale, maxWidth: 'none', imageRendering: 'pixelated', ...wholeTop(logo.height * scale) }}
                />
            </div>
        );
    }
    return (
        <div data-mat-logo="text" className="shrink-0 h-full flex items-center gap-3">
            <Crest crestSrc={crestSrc} />
            <span
                data-mat-logo-text
                // ⚠️ Written out whole so Tailwind finds it: the number is LOGO_WORDS_MIN_BAR_PX.
                className="ui-text-display ui-text-outline-2 font-bold text-white tracking-widest whitespace-nowrap @max-[1100px]:hidden"
            >
                {t('matTopBar.logoText')}
            </span>
        </div>
    );
};

/**
 * The mat's top bar, one signboard as wide as the mat: a studs frame round two hard bands of wood,
 * its shadow under it. Three parts inside:
 * * **left**: the game's logo ({@link MatLogo}),
 * * **middle**, on the mat's centre line: the map mode's banner while a mode is on, else the
 *   guild's coins in their sunk slot (`MatCoinCount`; the Token cap and Upkeep instead while
 *   {@link SHOW_MAT_COUNTS}),
 * * **right**, at the mat's right edge: the place's banner in a framed window
 *   (`MatRegionName`), {@link topBarWindowPx} wide unless its name needs more.
 * The bar takes its place and width from the mat's drawn edges (`useLiveMatEdges`), rounded to
 * whole px; the middle is as wide as the wider end leaves on both sides, so it stays centred.
 * Only drawn on the playmat, never on the Guild Hall upgrade screen (ReactRoot lays it on the
 * table side of the Hall camera, with the mat).
 * @param {{ left?: React.ReactNode, middle?: React.ReactNode, right?: React.ReactNode, width?: number }} props
 *   `width` for tests; the mat's on-screen width otherwise
 */
export const MatTopBar = ({ left = null, middle = null, right = null, width }) => {
    const matWidth = useMatScreenWidth();
    const span = barSpanFromEdges(useLiveMatEdges());
    const barRef = useRef(null);
    const leftRef = useRef(null);
    const rightRef = useRef(null);
    const leftW = useWholeWidth(leftRef);
    const rightW = useWholeWidth(rightRef);

    // The bar's left margin in its column, so it starts on the mat's rounded left edge.
    const [shift, setShift] = useState(null);
    useLayoutEffect(() => {
        const measure = () => {
            const row = barRef.current?.parentElement;
            if (!row || !span || width != null) return;
            const next = span.left - row.getBoundingClientRect().left;
            setShift(prev => (prev === next ? prev : next));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [span?.left, width]); // eslint-disable-line react-hooks/exhaustive-deps

    const [middleNeed, setMiddleNeed] = useState(0);
    const barW = width ?? span?.width ?? matWidth;
    const inner = Math.max(0, barW - 2 * FRAME_BAND_PX);
    const windowMax = topBarWindowMaxPx(inner, middleNeed);
    const side = Math.max(leftW, rightW) + TOP_BAR_GAP_PX;
    const roomW = Math.max(0, inner - 2 * side);
    // ⚠️ Even, so an even-width slot centred in it lands on a whole pixel.
    const middleW = roomW - (roomW % 2);
    const placed = shift != null;
    return (
        <div
            ref={barRef}
            data-mat-top-bar
            data-bar-width={barW}
            style={{
                height: MAT_TOP_BAR_PX,
                width: barW,
                maxWidth: '100%',
                marginLeft: placed ? shift : undefined,
                '--top-bar-window': `${topBarWindowPx(barW)}px`,
                '--top-bar-window-max': windowMax == null ? 'none' : `${windowMax}px`
            }}
            // ⚠️ `overflow-x: clip` trims the frame's shadow at the mat's right edge, the bar's own
            // width, while the coin icon's hover zoom may still grow past the bar's foot.
            // A size container, so the logo drops its words on a narrow bar.
            className={cn(
                'relative shrink-0 select-none pointer-events-auto z-20 ui-text-title text-amber-100 [overflow-x:clip] @container',
                placed ? 'self-start' : 'self-center'
            )}
        >
            <PixelFrame
                kind={FRAME_KIND.STUDS}
                data-mat-top-bar-board
                className="absolute left-0 top-0 w-full"
                style={{ height: TOP_BAR_BOARD_PX }}
                frameClassName="isolate"
            >
                <div aria-hidden="true" data-mat-top-bar-wood className="absolute inset-0 -z-10 pointer-events-none" style={{ background: TOP_BAR_WOOD }} />
                <div ref={leftRef} data-mat-top-bar-left className="absolute left-0 top-0 h-full w-max flex items-center pl-3">{left}</div>
                <div
                    data-mat-top-bar-middle
                    className="absolute top-0 h-full flex items-center justify-center gap-2 min-w-0"
                    style={{ left: side, width: middleW }}
                >
                    <TopBarMiddleContext.Provider value={setMiddleNeed}>{middle}</TopBarMiddleContext.Provider>
                </div>
                <div ref={rightRef} data-mat-top-bar-right className="absolute right-0 top-0 h-full w-max flex items-center justify-end">{right}</div>
            </PixelFrame>
        </div>
    );
};

export default MatTopBar;
