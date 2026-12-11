import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Feather } from 'lucide-react';
import { t } from '../../../i18n/index.js';
import * as Atlas from '../../../systems/atlas/Atlas.js';
import * as World from '../../../systems/world/World.js';
import { FLAVOUR_NAME_MAX } from '../../../systems/atlas/regionNames.js';
import { CELL_STATE } from '../../../systems/world/frontier.js';
import { matW, matH } from '../../../config/matGeometry.js';
import { elapsedText } from '../../../utils/Formatters.js';
import { SideDrawer } from '../base/SideDrawer.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { EntityRibbon } from '../base/EntityRibbon.jsx';
import { ScrollingName } from '../base/ScrollingName.jsx';
import { KitButton, KIT_BUTTON_TONE } from '../base/KitButton.jsx';
import { CloseX, PANEL_TITLE_CLASS, PANEL_STRIP_CLASS } from '../base/CloseX.jsx';
import { cn } from '../../utils/cn.js';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { Tooltip } from '../base/Tooltip.jsx';
import { FlagMark } from '../board/FlagMark.jsx';
import { onPoll } from '../board/frameClock.js';
import { MapPreview } from './MapPreview.jsx';
import { previewFit, mapOnly } from './mapPreview.js';
import { regionPlan } from './regionPreview.js';
import { GroundDials } from './GroundDials.jsx';
import { PriceRows, shortWords, lockWords } from './WorldPrice.jsx';
import { SCREEN_TEXT } from './atlasScreenText.js';
import { useWorldArrived } from './WorldCamera.jsx';
import { useWorldInspection } from './worldInspection.js';
import { useEscapeLayer } from '../../utils/escapeLayers.js';

const HERE_FLAG_PX = 48;
const PREVIEW_MARGIN_PX = 4;
const PREVIEW_MAX_H = 180;
/** The preview box's width before the drawer has been measured (a test, a hidden pane). */
const PREVIEW_FALLBACK_W = 224;
/** How often a settled place's Token count and playtime are read again while shown. */
const LIVE_READ_MS = 1000;

const headingCls = 'font-pixel ui-text-small uppercase tracking-wide text-white/60';

/** Re-read `read()` every {@link LIVE_READ_MS} while mounted (and whenever `key` changes); a value React compares. */
function useLiveRead(read, key) {
    const [value, setValue] = useState(read);
    const latest = useRef(read);
    latest.current = read;
    useEffect(() => {
        setValue(latest.current());
        return onPoll(() => setValue(latest.current()), LIVE_READ_MS);
    }, [key]);
    return value;
}

/** A box's inner width, read when it mounts and when the window resizes. */
function useBoxWidth(fallback) {
    const ref = useRef(null);
    const [width, setWidth] = useState(0);
    useLayoutEffect(() => {
        const measure = () => setWidth(ref.current?.clientWidth || 0);
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, []);
    return [ref, width > 0 ? width : fallback];
}

/** The place's name, and its rename behind the quill: Enter or leaving the box keeps it, Escape does not. */
const PlaceName = ({ cell, region, onMessage }) => {
    const [draft, setDraft] = useState(null);
    // Enter or Escape unmounts the box, and a browser may blur it on the way out: that blur must do nothing.
    const dropped = useRef(false);
    useEffect(() => { setDraft(null); }, [cell.id]);
    const editing = draft != null;
    useEffect(() => { if (editing) dropped.current = false; }, [editing]);
    const drop = () => {
        dropped.current = true;
        setDraft(null);
    };
    // The box is its own Escape layer: Escape drops the draft and leaves the map open.
    useEscapeLayer(editing, drop);
    const commit = () => {
        if (draft == null || dropped.current) return;
        dropped.current = true;
        const result = Atlas.rename(region.id, draft);
        setDraft(null);
        onMessage?.(result.success ? null : result.reason);
    };
    if (editing) {
        return (
            <input
                autoFocus
                data-world-rename-input={cell.id}
                aria-label={SCREEN_TEXT.RENAME}
                value={draft}
                maxLength={FLAVOUR_NAME_MAX}
                onChange={e => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={e => { if (e.key === 'Enter') commit(); }}
                className="min-w-0 w-full px-1 bg-black/80 border border-gi-gold/50 text-white outline-none font-pixel ui-text-title"
            />
        );
    }
    return (
        <div className="min-w-0 flex items-start gap-1">
            <ScrollingName as="h2" data-world-name data-panel-title className={cn('m-0 font-pixel', PANEL_TITLE_CLASS)}>{cell.name}</ScrollingName>
            {region && (
                <button
                    type="button"
                    data-world-rename={cell.id}
                    aria-label={SCREEN_TEXT.RENAME}
                    data-tip={SCREEN_TEXT.RENAME}
                    onClick={() => setDraft(cell.name)}
                    className="shrink-0 w-7 h-7 flex items-center justify-center text-gi-muted hover:text-[var(--color-ui-white)] transition-colors cursor-pointer"
                >
                    {/* ⚠️ Placeholder quill until the owner draws one (the hero panel's). */}
                    <Feather size={16} />
                </button>
            )}
        </div>
    );
};

/** The plan a place on the frontier would be written from, or null when it cannot be laid out. */
function frontierPlan(cellId) {
    try {
        return World.placePlan(cellId);
    } catch {
        return null;
    }
}

/**
 * A place's mat drawn small, its map only (ground and water, no Tokens): a settled place's from its
 * Region, with its Tokens over the cap in the corner (`28/128`, no label: the guild's cap, the same
 * in every place, `Atlas.capStatusOf`); a place on the frontier's from the plan settling it would
 * write, with no count.
 */
const PlacePreview = ({ cell, region, version }) => {
    const record = region ? Atlas.getRegion(region.id) : null;
    const activeId = Atlas.activeRegionId();
    // Drawn once the camera has arrived: drawing it mid-glide would stall the glide.
    const arrived = useWorldArrived();
    const settledPlan = useMemo(() => (record ? mapOnly(regionPlan(record)) : null), [record, activeId]); // eslint-disable-line react-hooks/exhaustive-deps
    // ⚠️ A frontier place is laid out (about a tenth of a second, once per place) after the click
    // has painted, and only once the camera rests, so neither the click nor the glide waits on it.
    const [laid, setLaid] = useState(null);
    useEffect(() => {
        if (record || !arrived) return undefined;
        const timer = setTimeout(() => setLaid({ id: cell.id, plan: mapOnly(frontierPlan(cell.id)) }), 0);
        return () => clearTimeout(timer);
    }, [record, arrived, cell.id]);
    const plan = record ? settledPlan : (laid?.id === cell.id ? laid.plan : null);
    const wide = matW();
    const high = matH();
    const mat = useMemo(() => ({ w: wide, h: high }), [wide, high]);
    const [boxRef, boxW] = useBoxWidth(PREVIEW_FALLBACK_W);
    const fit = useMemo(() => previewFit(mat, boxW - 2 * PREVIEW_MARGIN_PX, PREVIEW_MAX_H), [mat, boxW]);
    const count = useLiveRead(() => {
        const status = region ? Atlas.capStatusOf(region.id) : null;
        return status ? `${status.count}/${status.cap}` : '';
    }, `${region?.id || cell.id}|${version}`);
    return (
        <div ref={boxRef} data-world-facts={region?.id || cell.id} className="w-full">
            <div data-world-preview className="relative flex items-center justify-center overflow-hidden bg-black/40" style={{ height: fit.height + 2 * PREVIEW_MARGIN_PX }}>
                {plan && arrived && <MapPreview plan={plan} mat={mat} fit={fit} />}
                {count && (
                    <Tooltip title={t('worldMap.tokensTip')}>
                        <span data-world-count className="absolute right-1 bottom-1 px-1 bg-black/75 font-pixel ui-text-small font-bold tabular-nums text-white">{count}</span>
                    </Tooltip>
                )}
            </div>
        </div>
    );
};

/** How long the guild has spent on a settled place, time away included, read live. */
const PlacePlaytime = ({ regionId }) => {
    const text = useLiveRead(() => elapsedText(Atlas.playtimeOf(regionId)), regionId);
    return (
        <Tooltip title={t('worldMap.playtime')} lines={[t('worldMap.playtimeTip')]} maxWidth={240}>
            <div data-world-playtime={regionId} className="flex items-center gap-1.5 font-pixel ui-text-body text-white cursor-help">
                <span className="text-white/60"><PixelGlyph name="clock" /></span>
                <span className="tabular-nums">{text}</span>
            </div>
        </Tooltip>
    );
};

/**
 * What the World Map drawer holds for the chosen place. Its header: the guild's flag when the guild
 * is there, the place's name (renamed behind the quill once settled), its land and line, the X that
 * closes the map. Then, settled or on the frontier, its mat drawn small, the map only (once settled
 * with its Token count over the cap in the corner); the three ground dials (Water, Grass, Stone),
 * settled or not; once settled, the time spent there; what it yields; its enemy camps, a boss's
 * among them; its price while not settled. At the foot a large Settle on the frontier (greyed with what
 * is short, or the Guild Hall star its ring waits for), which asks to confirm in its place before
 * it settles, or Travel to a settled place elsewhere, which does not ask.
 *
 * @param {object} props
 * @param {object|null} props.cell a `worldView()` cell
 */
export const WorldDrawerBody = ({ cell, version, message, onMessage, onSettle, onTravel, onClose }) => {
    const settled = cell?.state === CELL_STATE.SETTLED;
    const frontier = cell?.state === CELL_STATE.FRONTIER;
    const region = cell?.regionId ? Atlas.getRegion(cell.regionId) : null;
    const locked = frontier && !!cell.lock;
    const short = frontier ? (lockWords(cell.lock) || shortWords(cell.price)) : null;
    const shares = useMemo(() => (cell ? World.placeGround(cell.id) : null), [cell?.id, version]); // eslint-disable-line react-hooks/exhaustive-deps
    // Settling asks first: the place Settle was pressed for, or null. Another place drops the question.
    const [asking, setAsking] = useState(null);
    useEffect(() => { setAsking(null); }, [cell?.id]);
    const askingHere = frontier && asking === cell.id && !locked && cell.price.met;
    // The question is on top: Escape takes it back first, the map on the next press.
    useEscapeLayer(askingHere, () => setAsking(null));
    return (
        <>
            <header data-panel-header className={cn('shrink-0 flex items-start gap-2 px-3', PANEL_STRIP_CLASS)}>
                {cell?.here && (
                    <span data-world-detail-here className="shrink-0">
                        <FlagMark size={HERE_FLAG_PX} alt={t('worldMap.here')} />
                    </span>
                )}
                <div className="min-w-0 flex-1 flex flex-col">
                    {cell
                        ? <PlaceName cell={cell} region={settled ? region : null} onMessage={onMessage} />
                        : <h2 data-panel-title className={cn('m-0 font-pixel', PANEL_TITLE_CLASS)}>{t('worldMap.label')}</h2>}
                    {cell && <div data-world-terrain className="font-pixel ui-text-body text-white/70">{cell.terrain}</div>}
                </div>
                <CloseX data-world-close onClick={onClose} label={SCREEN_TEXT.CLOSE} />
            </header>
            {/* The arrow bars are siblings of the list: this column holds all three. */}
            <div className="flex-1 min-h-0 flex flex-col">
                <ArrowScrollList step={80} compact className="flex-1 min-h-0">
                    <div className="flex flex-col gap-3 px-3 py-2">
                        {!cell && <p className="font-pixel ui-text-body text-white/60">{t('worldMap.pickCell')}</p>}
                        {cell && (
                            <section data-world-detail={cell.id} className="flex flex-col gap-3">
                                {cell.state === CELL_STATE.BEYOND && (
                                    <p data-world-detail-state className="font-pixel ui-text-small text-white/60">{t('worldMap.beyond')}</p>
                                )}
                                {((settled && region) || frontier) && <PlacePreview cell={cell} region={settled ? region : null} version={version} />}
                                {shares && <GroundDials shares={shares} />}
                                {settled && region && <PlacePlaytime regionId={region.id} />}
                                {cell.outputs.length > 0 && (
                                    <div className="flex flex-col gap-1" data-world-yields>
                                        <h3 className={headingCls}>{t('worldMap.yields')}</h3>
                                        {cell.outputs.map(id => <EntityRibbon key={id} kind="item" id={id} size="sm" wrap />)}
                                    </div>
                                )}
                                {cell.camps?.length > 0 && (
                                    <div className="flex flex-col gap-1" data-world-enemies>
                                        <h3 className={headingCls}>{t('worldMap.enemies')}</h3>
                                        {cell.camps.map(id => <EntityRibbon key={id} kind="token" id={id} size="sm" wrap data-world-enemy={id} />)}
                                    </div>
                                )}
                                {!settled && (
                                    <div className="flex flex-col gap-1" data-world-price>
                                        <h3 className={headingCls}>{t('worldMap.price')}</h3>
                                        <PriceRows price={cell.price} />
                                    </div>
                                )}
                                {cell.state === CELL_STATE.BEYOND && cell.lock && (
                                    <p data-world-detail-lock className="font-pixel ui-text-small text-white/60">{lockWords(cell.lock)}</p>
                                )}
                            </section>
                        )}
                    </div>
                </ArrowScrollList>
            </div>
            {cell && (frontier || (settled && !cell.here && cell.regionId) || message) && (
                <footer className="shrink-0 px-3 pt-2 pb-3 flex flex-col gap-1">
                    {askingHere && (
                        <div data-world-settle-confirm={cell.id} role="alertdialog" aria-label={t('worldMap.settle')} className="flex flex-col gap-1.5">
                            <p className="font-pixel ui-text-small text-amber-200 leading-snug">{t('worldMap.settleConfirm', { place: cell.name })}</p>
                            <div className="flex items-center gap-2">
                                <KitButton
                                    tone={KIT_BUTTON_TONE.MAIN}
                                    data-world-settle-yes={cell.id}
                                    onClick={() => { setAsking(null); onSettle?.(cell.id); }}
                                    className="flex-1"
                                    buttonClassName="font-pixel ui-text-body py-1.5"
                                >
                                    {t('common.confirm')}
                                </KitButton>
                                <KitButton
                                    tone={KIT_BUTTON_TONE.PLAIN}
                                    data-world-settle-no={cell.id}
                                    onClick={() => setAsking(null)}
                                    className="flex-1"
                                    buttonClassName="font-pixel ui-text-body py-1.5"
                                >
                                    {t('common.cancel')}
                                </KitButton>
                            </div>
                        </div>
                    )}
                    {frontier && !askingHere && (
                        <KitButton
                            tone={KIT_BUTTON_TONE.MAIN}
                            data-world-settle={cell.id}
                            data-world-settle-locked={locked || undefined}
                            disabled={locked || !cell.price.met}
                            onClick={() => setAsking(cell.id)}
                            className="w-full"
                            buttonClassName="font-pixel ui-text-title py-2"
                        >
                            {t('worldMap.settle')}
                        </KitButton>
                    )}
                    {settled && !cell.here && cell.regionId && (
                        <KitButton
                            tone={KIT_BUTTON_TONE.MAIN}
                            data-world-travel={cell.id}
                            onClick={() => onTravel?.(cell.regionId)}
                            className="w-full"
                            buttonClassName="font-pixel ui-text-title py-2"
                        >
                            {t('worldMap.travel')}
                        </KitButton>
                    )}
                    {(message || short) && (
                        <p role="status" data-world-message className="font-pixel ui-text-small" style={{ color: 'var(--color-ui-red)' }}>{message || short}</p>
                    )}
                </footer>
            )}
        </>
    );
};

/**
 * The World Map drawer: the side drawer (`SideDrawer`) in the world's blue, open while the world
 * map is (`open`) and its screen shows a world. The screen picks the place and does what is pressed
 * (`worldInspection.js`); the X closes the map.
 *
 * @param {{ open: boolean, menuRight?: boolean, onClose: () => void }} props
 */
export const WorldDrawer = ({ open, menuRight = false, onClose }) => {
    const shown = useWorldInspection();
    return (
        <SideDrawer
            open={open && !!shown}
            menuRight={menuRight}
            backdrop="world"
            label={t('worldMap.label')}
            data-world-panel={shown?.cell?.id || ''}
        >
            {shown && <WorldDrawerBody {...shown} onClose={onClose} />}
        </SideDrawer>
    );
};

export default WorldDrawer;
