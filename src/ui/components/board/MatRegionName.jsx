import { useRef } from 'react';
import * as Atlas from '../../../systems/atlas/Atlas.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { Tooltip } from '../base/Tooltip.jsx';
import { useRefreshOn } from './MatCapBadge.jsx';
import { BannerArt } from '../base/BannerArt.jsx';
import { liveRegionBanner } from '../atlas/regionBanner.js';
import { useWholeWidth } from '../../hooks/useWholeWidth.js';
import { cn } from '../../utils/cn.js';
import { TOP_BAR_WINDOW_MARGIN_PX } from './MatTopBar.jsx';

/** What changes the name: a rename, travel or a new Region (`ATLAS_CHANGED`), a load or a new game. */
export const REGION_NAME_EVENTS = Object.freeze([
    ENGINE_EVENTS.ATLAS_CHANGED,
    ENGINE_EVENTS.GAME_LOADED,
    ENGINE_EVENTS.GAME_RESET
]);

/** The Region the guild is in, as the bar names it: its flavour name (the one the player renames) and its practical name. */
export function liveRegionName() {
    const region = Atlas.activeRegion();
    if (!region) return null;
    return { name: region.flavourName || region.practicalName || '', practical: region.practicalName || '' };
}

const signatureOf = (r, banner) => (r ? `${r.name}|${r.practical}|${banner || ''}` : '');

/** The banner's scale in the bar: a whole number, so its pixels stay whole. */
export const REGION_BANNER_SCALE = 3;
/** Which band of the picture shows (0 top … 1 bottom): a little below the middle, where most banners have their horizon rather than sky. */
const BANNER_FOCUS_Y = 0.6;

/** The window's height, px: inside the signboard's frame with 4 px of wood above and below. */
export const REGION_WINDOW_PX = 40;
/** The window's two lines, px: the frames' line outside, black inside, both hard. */
export const REGION_WINDOW_LINE_PX = 2;
/** Room between the name and the window's ends, px. */
const NAME_PAD_LEFT_PX = 24;
const NAME_PAD_RIGHT_PX = 14;
const NAME_CLS = 'ui-text-bar-name ui-text-outline-2 font-bold whitespace-nowrap text-white';

/** The window's width for a name `nameW` px wide: room for it with its padding and lines, whole px. */
export const regionWindowNeedPx = (nameW) => (nameW ? nameW + NAME_PAD_LEFT_PX + NAME_PAD_RIGHT_PX + 4 * REGION_WINDOW_LINE_PX : 0);

const RegionWindow = ({ region, banner, onOpenAtlas }) => {
    const nameRef = useRef(null);
    const need = regionWindowNeedPx(useWholeWidth(nameRef));
    const lines = [region.practical && region.practical !== region.name ? region.practical : null, 'Click to open the Atlas.'];
    return (
        <Tooltip title={region.name} lines={lines}>
            <span
                data-mat-region-banner={banner || ''}
                data-mat-region-name
                role="button"
                tabIndex={0}
                onClick={() => onOpenAtlas?.()}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpenAtlas?.(); } }}
                className="relative isolate flex items-center justify-end cursor-pointer hover:outline-2 hover:outline-solid hover:-outline-offset-2 hover:outline-[var(--color-ui-white)] focus-visible:outline-2 focus-visible:outline-solid focus-visible:-outline-offset-2 focus-visible:outline-[var(--color-ui-white)]"
                style={{
                    // The bar sets the window's share of the mat (`--top-bar-window`, whole px); a long name
                    // widens it, up to what leaves the coins their room (`--top-bar-window-max`).
                    width: `max(var(--top-bar-window, 256px), ${need}px)`,
                    maxWidth: 'var(--top-bar-window-max, none)',
                    height: REGION_WINDOW_PX,
                    marginRight: TOP_BAR_WINDOW_MARGIN_PX,
                    paddingLeft: NAME_PAD_LEFT_PX,
                    paddingRight: NAME_PAD_RIGHT_PX,
                    border: `${REGION_WINDOW_LINE_PX}px solid var(--color-ui-frame)`
                }}
            >
                {banner && (
                    <BannerArt banner={banner} className="-z-10" focusY={BANNER_FOCUS_Y} scale={REGION_BANNER_SCALE} />
                )}
                <span aria-hidden="true" data-mat-region-window-line className="absolute inset-0 pointer-events-none"
                    style={{ border: `${REGION_WINDOW_LINE_PX}px solid #000` }} />
                {/* ⚠️ Measured apart from the name shown, which may be cut: measuring that one would shrink the window step by step. */}
                <span ref={nameRef} aria-hidden="true" data-mat-region-name-measure className={cn(NAME_CLS, 'absolute invisible w-max pointer-events-none')}>{region.name}</span>
                <span data-mat-region-name-text className={cn(NAME_CLS, 'relative min-w-0 overflow-hidden text-ellipsis')}>{region.name}</span>
            </span>
        </Tooltip>
    );
};

/**
 * The signboard's right end: the place the guild is in, its banner (the one the Atlas shows) in a
 * framed window with hard edges and its name at the window's right. A click on it opens the Atlas
 * (a second way in besides its bubble). Nothing while there is no Region (before a game starts).
 * @param {{ onOpenAtlas?: () => void, readName?: () => ({ name: string, practical: string }|null),
 *   readBanner?: () => (string|null) }} props  `readName` and `readBanner` for tests
 */
export const MatRegionName = ({ onOpenAtlas, readName = liveRegionName, readBanner = liveRegionBanner }) => {
    useRefreshOn(REGION_NAME_EVENTS, true, () => signatureOf(readName(), readBanner()));
    const region = readName();
    const banner = readBanner();
    if (!region?.name) return null;
    return <RegionWindow region={region} banner={banner} onOpenAtlas={onOpenAtlas} />;
};

export default MatRegionName;
