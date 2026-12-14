import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useElementSize } from '../../hooks/useElementSize.js';
import { motion } from 'framer-motion';
import { t } from '../../../i18n/index.js';
import { countFull } from '../../../utils/Formatters.js';
import { GameState } from '../../../state/GameState.js';
import { collectedOf } from '../../../systems/progression/collectionLog.js';
import { PixelFrame, FRAME_KIND } from '../base/PixelFrame.jsx';
import { CloseX } from '../base/CloseX.jsx';
import { KitButton, KIT_BUTTON_TONE } from '../base/KitButton.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { ProgressBar } from '../base/ProgressBar.jsx';
import { Tooltip } from '../base/Tooltip.jsx';
import { TOME_ART, TOME_SCALE, COVER_ART, spreadSize, pageRects } from '../atlas/tomeArt.js';
import { prefersReducedMotion } from '../board/fx/pixelSteps.js';
import { SkillIcon } from '../base/SkillIcon.jsx';
import { MasteryDial } from '../board/MasteryDial.jsx';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { encyclopedia, progressOf, FILTERS, filterKindOf, KIND } from './encyclopediaModel.js';
import { chartOf, within, farSideOf, ROOT } from './encyclopediaChart.js';
import { chartMetrics } from './encyclopediaLayout.js';
import { takeLookUp, onLookUp } from './encyclopediaLink.js';
import { noteViewed, recentlyViewed } from './encyclopediaRecent.js';
import { ChartView } from './EncyclopediaChartView.jsx';
import { InspectPanel } from './EncyclopediaPanel.jsx';
import { EntryRow, unscroll } from './encyclopediaParts.jsx';
import { KitSearch } from '../base/KitSearch.jsx';
import { KitTab } from '../base/KitTab.jsx';
import { PanelHeader } from '../base/CloseX.jsx';
import { entryMasteryOf } from './encyclopediaMastery.js';
import { EntryPane, paneEntryOf } from './EncyclopediaPane.jsx';
import { availableOf } from '../../../systems/board/InputAllocator.js';

/**
 * The book's pictures: the Atlas's own for now. A recoloured Encyclopedia book replaces them here
 * (its parchment measured in `tomeArt.js`'s way).
 */
const BOOK_ART = TOME_ART;

/** A small overshoot at the top as the book rises. */
const SETTLE_EASE = [0.34, 1.32, 0.64, 1];
/** How long the book takes to rise, in seconds. */
const POP_UP_S = 0.3;

/**
 * The small panel describing the focus, off for now (everything goes on the
 * entry). ⚠️ Kept so it can come back: true shows it in the right page's corner again.
 */
const SHOW_PANEL = false;

/** The two pages the book shows. */
export const PAGE = Object.freeze({ OPENING: 'opening', CHART: 'chart' });

/** The search bar's row over the chart, and the panel's width, at the default text size. */
const TOOLBAR_H = 44;
const PANEL_W = 288;
const GAP = 12;

/** The progress bars' strip along the foot of the pages, at the default text size, and its bars' height. */
const PROGRESS_H = 34;
const PROGRESS_BAR_H = 10;
const PROGRESS_GAP = 16;

/** The item toasts' column at the mat's right edge, which lies over the book: the close X keeps left of it. */
const TOASTS_PX = 136;

/** A text size from the stylesheet, in pixels (the Text size setting moves it). */
function cssPx(name, fallback) {
    if (typeof document === 'undefined') return fallback;
    const v = parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name));
    return Number.isFinite(v) && v > 0 ? v : fallback;
}

/** A chart's own state: where it started, what was grown, opened on its far side and listed in full, the focus, and the last glide asked. */
function startState(key, seq = 0) {
    return { start: key, grown: new Set(), far: new Set(), opened: new Set(), focus: { key, at: ROOT }, glide: { kind: 'centre', at: ROOT, seq: seq + 1 } };
}

/** Grown ids without `id` and everything it grew; opened lists (`${id}<`, `${id}>`) likewise. */
const withoutGrown = (ids, id) => new Set([...ids].filter(x => !within(x, id)));
const withoutOpened = (ids, id) => new Set([...ids].filter(x => !within(x.slice(0, -1), id)));

function chartReducer(state, action) {
    const seq = (state?.glide?.seq ?? 0) + 1;
    switch (action.type) {
        case 'start':
            return startState(action.key, state?.glide?.seq ?? 0);
        case 'node': {
            // A closed box opens a step and becomes the focus; an open one (either side) folds away and stays it.
            if (!state) return state;
            const { node } = action;
            let { grown, far, opened } = state;
            if ((node.grown || node.farOpen) && node.id !== ROOT) {
                grown = withoutGrown(grown, node.id);
                far = withoutGrown(far, node.id);
                opened = withoutOpened(opened, node.id);
            } else if (node.canGrow) {
                grown = new Set(grown).add(node.id);
            }
            return { ...state, grown, far, opened, focus: { key: node.key, at: node.id }, glide: { kind: 'keep', at: node.id, seq } };
        }
        case 'stem': {
            // A count beside a box: on the side it grows, open it; on its far side, open that in place
            // (the box moves out, the line to its neighbour runs through); once open, show the rest.
            if (!state) return state;
            const { node, side } = action;
            const focus = { focus: { key: node.key, at: node.id }, glide: { kind: 'keep', at: node.id, seq } };
            const rest = { ...state, opened: new Set(state.opened).add(`${node.id}${side === 'in' ? '<' : '>'}`), glide: { kind: 'keep', at: node.id, seq } };
            if (side === farSideOf(node)) {
                if (node.farOpen) return rest;
                return node.canFar ? { ...state, far: new Set(state.far).add(node.id), ...focus } : state;
            }
            if (!node.grown) return node.canGrow ? { ...state, grown: new Set(state.grown).add(node.id), ...focus } : state;
            return rest;
        }
        case 'home':
            if (!state) return state;
            return { ...state, focus: { key: state.start, at: ROOT }, glide: { kind: 'centre', at: ROOT, seq } };
        default:
            return state;
    }
}

/** Where the book lies in its room: centred, cropped when bigger; `visible` the part of the spread on screen. */
function placeSpread(roomW, roomH) {
    const { w, h } = spreadSize(TOME_SCALE);
    if (!(roomW > 0) || !(roomH > 0)) return { left: 0, top: 0, w, h, visible: null };
    const left = Math.round((roomW - w) / 2);
    const top = Math.round((roomH - h) / 2);
    const x0 = Math.max(0, -left);
    const y0 = Math.max(0, -top);
    return { left, top, w, h, visible: { left: x0, top: y0, width: Math.max(0, Math.min(w, roomW - left) - x0), height: Math.max(0, Math.min(h, roomH - top) - y0) } };
}

/**
 * Where the opening page's two panels, and the chart page's bar, chart window and panel, lie on the
 * spread. The chart runs across both pages; the panel floats over its right end, and the view
 * keeps the focus clear of it (`chart.reserveRight`). The inspection pane stands at the chart's
 * left end, under the bar, as tall as the chart (`pane`); its width is its card's. The progress bars stand in a strip along the
 * pages' foot, under the left page's panel and under the chart, which ends above it on both
 * pages, so no box is ever drawn beneath them.
 */
export function bookLayout(visible, k = 1) {
    const pages = pageRects(TOME_SCALE, visible, 8);
    const { right } = pages;
    const top = Math.max(pages.left.top, right.top);
    const bottom = Math.min(pages.left.top + pages.left.height, right.top + right.height);
    const leftEdge = pages.left.width > 0 ? pages.left.left : right.left;
    const panelW = Math.round(PANEL_W * k);
    const toolbarH = Math.round(TOOLBAR_H * k);
    const progressH = Math.round(PROGRESS_H * k);
    const foot = bottom - progressH;
    const panelLeft = right.left + right.width - panelW;
    // The left page's own width, or the right page's when the screen crops the left one away.
    const progressPage = pages.left.width > 0 ? pages.left : right;
    return {
        left: { ...pages.left, height: Math.max(0, Math.min(pages.left.height, foot - GAP - pages.left.top)) },
        right,
        toolbar: { left: leftEdge, top, width: Math.max(0, panelLeft - GAP - leftEdge), height: toolbarH },
        chart: {
            left: leftEdge,
            top: top + toolbarH + GAP,
            width: Math.max(0, right.left + right.width - leftEdge),
            height: Math.max(0, foot - GAP - (top + toolbarH + GAP)),
            reserveRight: SHOW_PANEL ? panelW + GAP : 0
        },
        progress: { left: progressPage.left, top: foot, width: progressPage.width, height: progressH },
        panel: { left: panelLeft, top, width: panelW, maxHeight: Math.max(0, bottom - top) },
        pane: { left: leftEdge, top: top + toolbarH + GAP, maxHeight: Math.max(0, foot - GAP - (top + toolbarH + GAP)) }
    };
}

const PageArt = ({ side }) => {
    const size = BOOK_ART.pageArtPx * TOME_SCALE;
    return (
        <img
            aria-hidden="true"
            data-codex-page-art={side}
            src={BOOK_ART[side]}
            alt=""
            draggable={false}
            className="absolute top-0 select-none pointer-events-none"
            // ⚠️ Inline: a global img rule would cap the width and squash the art.
            style={{ left: side === 'right' ? size : 0, width: size, height: size, maxWidth: 'none', imageRendering: 'pixelated' }}
        />
    );
};

/**
 * This run's progress, one count and bar per kind, along the foot of the left page: ink on the
 * parchment, the counts over hard-pixel bars. Hover says what counts.
 */
const ProgressStrip = ({ progress, rect, k }) => {
    const gap = Math.round(PROGRESS_GAP * k);
    const cell = Math.max(0, Math.floor((rect.width - gap * (progress.length - 1)) / progress.length));
    const barW = cell - (cell % 2);
    return (
        <div data-codex-progress className="absolute flex items-end" style={{ ...rect, gap }}>
            {progress.map(({ kind, found, total }) => (
                <Tooltip key={kind} title={t(`encyclopedia.kind.${kind}`)} lines={[t('encyclopedia.progressTip', { found, total }), t(`encyclopedia.progressWhat.${kind}`), t('encyclopedia.progressScope')]}>
                    <div data-codex-progress-kind={kind} data-found={found} data-total={total} className="flex flex-col gap-1" style={{ width: barW }}>
                        <div className="flex items-baseline justify-between gap-1 text-white ui-text-small font-bold leading-none whitespace-nowrap">
                            <span>{t(`encyclopedia.kind.${kind}`)}</span>
                            <span className="tabular-nums">{t('encyclopedia.progress', { found: countFull(found), total: countFull(total) })}</span>
                        </div>
                        <ProgressBar value={found} max={total} width={barW} height={Math.round(PROGRESS_BAR_H * k / 2) * 2} />
                    </div>
                </Tooltip>
            ))}
        </div>
    );
};

const Heading = ({ children }) => <h3 className="ui-text-small font-bold gi-caps tracking-wider text-white/60 px-2 pt-1">{children}</h3>;
const Muted = ({ children }) => <p className="ui-text-body text-white/60 px-2 py-1">{children}</p>;

/**
 * The search box, the same on the opening page and over the chart: typing lists, Enter charts the
 * first hit.
 */
const BookSearch = ({ value, onChange, onEnter, focusOnMount = false, className }) => (
    <KitSearch
        value={value}
        onChange={onChange}
        onEnter={onEnter}
        focusOnMount={focusOnMount}
        className={className}
        placeholder={t('encyclopedia.searchPlaceholder')}
        clearLabel={t('encyclopedia.clearSearch')}
        inputProps={{ 'data-codex-search': true }}
    />
);

/** The kind chips: one or several on; none on lists every kind. */
const KindChips = ({ kinds, onToggle }) => (
    <div data-codex-chips className="flex flex-wrap gap-1">
        {FILTERS.map(kind => {
            const on = kinds.includes(kind);
            return (
                <Tooltip key={kind} lines={[t('encyclopedia.filter.chipTip', { kind: t(`encyclopedia.filter.${kind}`) })]}>
                    <KitTab
                        on={on}
                        data-codex-chip={kind}
                        onClick={() => onToggle(kind)}
                        className="px-2 py-0.5 ui-text-small font-bold whitespace-nowrap"
                    >
                        {t(`encyclopedia.filter.${kind}`)}
                    </KitTab>
                </Tooltip>
            );
        })}
    </div>
);

/** The skill picker: one skill at a time narrows whatever the chips show; a second click lets it go. */
const SkillPicker = ({ skills, skill, onPick }) => (
    <div data-codex-skills className="flex flex-wrap gap-1">
        {skills.map(id => {
            const on = skill === id;
            const name = getSkill(id)?.name || id;
            return (
                <Tooltip key={id} title={name} lines={[t(on ? 'encyclopedia.filter.skillOff' : 'encyclopedia.filter.skillTip', { skill: name })]}>
                    <KitTab
                        on={on}
                        data-codex-skill={id}
                        aria-label={name}
                        onClick={() => onPick(on ? null : id)}
                        className="p-0.5 flex items-center justify-center"
                    >
                        <SkillIcon skillId={id} size={32} alt="" />
                    </KitTab>
                </Tooltip>
            );
        })}
    </div>
);

/** The listed entries, a heading per chip kind. */
const Results = ({ results, emptyText, got, onPick }) => {
    if (!results.length) return <Muted>{emptyText}</Muted>;
    return FILTERS.map(kind => {
        const hits = results.filter(e => filterKindOf(e) === kind);
        if (!hits.length) return null;
        return (
            <div key={kind} data-codex-group={kind}>
                <Heading>{t(`encyclopedia.filter.${kind}`)}</Heading>
                {hits.map(e => <EntryRow key={e.key} entry={e} got={got} onPick={onPick} />)}
            </div>
        );
    });
};

/**
 * The chart's start's mastery, on the page beside the toolbar: the cards' dial, the kind's name and
 * its XP into the level, or Fully mastered; the next step on hover, the steps held on the dial.
 * White words with the hard outline, as the chart's marks on the parchment.
 */
const EntryMastery = ({ mastery }) => {
    const held = mastery.held.map(s => `${s.level}: ${s.buff}`);
    const heldTip = held.length
        ? [t('science.card.held', { kind: mastery.name }), ...held]
        : [t('science.card.noneHeld', { kind: mastery.name })];
    const nextTip = mastery.next ? [`${t('science.card.next', { level: mastery.next.level })}${mastery.next.buff}`, ...mastery.next.lines] : [];
    return (
        <div data-codex-entry-mastery={mastery.kind} data-level={mastery.level} className="shrink-0 flex items-center gap-2 ui-text-outline-2 text-white">
            <Tooltip lines={heldTip}>
                <span className="cursor-help inline-flex"><MasteryDial mastery={mastery} /></span>
            </Tooltip>
            <Tooltip lines={mastery.mastered ? heldTip : nextTip}>
                <span className="flex flex-col leading-tight cursor-help">
                    <span data-codex-entry-mastery-name className="ui-text-body font-bold whitespace-nowrap">{t('science.card.name', { kind: mastery.name })}</span>
                    {mastery.mastered ? (
                        <span data-codex-entry-mastery-full className="ui-text-small font-bold whitespace-nowrap" style={{ color: 'var(--color-ui-gold)' }}>{t('science.card.full')}</span>
                    ) : (
                        <span className="ui-text-small font-bold tabular-nums whitespace-nowrap">
                            <span data-codex-entry-mastery-xp>
                                {t('science.card.xp', { into: countFull(mastery.intoLevel), need: countFull(mastery.levelXp) })}
                            </span>
                            {mastery.next && (
                                <span data-codex-entry-mastery-next={mastery.next.level}>
                                    {' · '}{t('science.card.next', { level: mastery.next.level })}<span style={{ color: 'var(--color-ui-gold)' }}>{mastery.next.buff}</span>
                                </span>
                            )}
                        </span>
                    )}
                </span>
            </Tooltip>
        </div>
    );
};

/** A short list of entries, or a muted line when there is none. */
const RecentList = ({ id, title, entries, got, onPick }) => (
    <section data-codex-recent={id} className="flex flex-col">
        <Heading>{title}</Heading>
        {entries.length
            ? entries.map(e => <EntryRow key={e.key} entry={e} got={got} onPick={onPick} />)
            : <Muted>{t('encyclopedia.nothingYet')}</Muted>}
    </section>
);

/**
 * The Encyclopedia: a book (the Atlas's), search-first. Its **opening page** searches every item,
 * node, building, enemy and recipe, narrowed by kind chips (one or several) and a skill, and lists
 * what was looked at lately. Picking one opens its **chart**, a node's or enemy's with its mastery
 * dial by the toolbar: what it comes from flowing in from the left, what it goes into
 * flowing out to the right; a click grows the chart a step from that box and makes it the focus,
 * a second click folds it away again; the view glides to keep the focus in sight, drags to look
 * around, and goes back to the start. Each box says what it asks of a hero above it, and what you
 * have of it and this run's totals on its inspect mark. Everything is shown from the start; ticks
 * mark what this run has. It says what a thing comes from, never where on the world map. An item
 * toast clicked while the book is open turns to that item's chart. Selecting an item, a Token or an
 * enemy (a box, or an entry from the list) opens its info or card in a pane on the chart's left,
 * as the mat shows it; the pane's X closes it until the next selection.
 *
 * Mounted only while open: everything it reads is built the first time it opens.
 */
export const EncyclopediaScreen = ({ onClose }) => {
    const book = useMemo(() => encyclopedia(), []);
    const [chart, dispatch] = useReducer(chartReducer, null, () => {
        const key = takeLookUp();
        return key && book.entryOf(key) ? startState(key) : null;
    });
    const [page, setPage] = useState(() => (chart ? PAGE.CHART : PAGE.OPENING));
    const [term, setTerm] = useState('');
    // The pane shows the focus while open; its X shuts it until the next selection.
    const [paneOpen, setPaneOpen] = useState(true);
    const [paneW, setPaneW] = useState(0);

    const chartRef = useRef(chart);
    chartRef.current = chart;
    const startChart = useCallback((key) => {
        if (!book.entryOf(key)) return;
        // The chart already open on this entry comes back as it was left.
        if (chartRef.current?.start !== key) dispatch({ type: 'start', key });
        setPaneOpen(true);
        setTerm('');
        setPage(PAGE.CHART);
    }, [book]);

    // A link pressed while open (a card's book) starts a chart here.
    useEffect(() => onLookUp((key) => {
        takeLookUp();
        startChart(key);
    }), [startChart]);

    const focusKey = chart?.focus.key ?? null;
    useEffect(() => { if (focusKey) noteViewed(focusKey); }, [focusKey]);

    const onSearch = (value) => {
        setTerm(value);
        if (value.trim()) setPage(PAGE.OPENING);
    };
    const searching = term.trim().length > 0;
    // The chips and the skill stay as set while the book is open; search works inside them.
    const [kinds, setKinds] = useState([]);
    const [skill, setSkill] = useState(null);
    const filtering = kinds.length > 0 || skill != null;
    const toggleKind = (kind) => setKinds(on => (on.includes(kind) ? on.filter(k => k !== kind) : [...on, kind]));
    const listing = searching || filtering;
    const results = useMemo(() => (listing ? book.find({ term, kinds, skill }) : []), [book, term, kinds, skill, listing]);
    const skills = useMemo(() => book.skills(), [book]);
    // Read when the page changes: the run moves on behind an open screen, and nothing here listens.
    const got = useMemo(() => collectedOf(), [page, focusKey, term]); // eslint-disable-line react-hooks/exhaustive-deps
    const heroes = GameState.heroes;
    // Read once as the book opens: a count moves when the book is opened again.
    const progress = useMemo(() => progressOf(book, collectedOf()), [book]);
    // Read as the chart starts or the page turns: studies go on behind an open book.
    const startMastery = useMemo(
        () => (page === PAGE.CHART && chart ? entryMasteryOf(book.entryOf(chart.start)) : null),
        [book, page, chart?.start] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const tree = useMemo(
        () => (chart ? chartOf(book, chart.start, { grown: chart.grown, far: chart.far, opened: chart.opened }) : null),
        [book, chart?.start, chart?.grown, chart?.far, chart?.opened] // eslint-disable-line react-hooks/exhaustive-deps
    );

    const onNode = useCallback((node) => {
        setPaneOpen(true);
        dispatch({ type: 'node', node });
    }, []);
    const paneEntry = page === PAGE.CHART && paneOpen && chart ? paneEntryOf(book, chart.focus.key) : null;
    const closePane = useCallback(() => setPaneOpen(false), []);
    const onStem = useCallback((node, side) => dispatch({ type: 'stem', node, side }), []);

    // The room the book lies in, measured; the pane's own resize too (ResizeObserver can be silent).
    const stage = useRef(null);
    const room = useElementSize(stage);
    // The book rises over the mat's top bar: the stage reaches up past its parent by the bar's height.
    const [overBar, setOverBar] = useState(0);
    useLayoutEffect(() => {
        const mat = stage.current?.parentElement;
        const bar = mat ? mat.offsetTop : 0;
        setOverBar(prev => (prev === bar ? prev : bar));
    }, [room.w, room.h]);

    const body = useMemo(() => cssPx('--font-size-xs', 16), []);
    const metrics = useMemo(() => chartMetrics(body), [body]);
    const k = Math.max(1, body / 16);
    const spread = placeSpread(room.w, room.h);
    const at = bookLayout(spread.visible, k);
    const { visible } = spread;
    const coverRight = COVER_ART.x1 * TOME_SCALE;
    const coverTop = COVER_ART.y0 * TOME_SCALE;
    const closeLeft = visible ? Math.min(coverRight - 20, visible.left + visible.width - 44 - TOASTS_PX) : coverRight - 20;
    const closeTop = visible ? Math.max(coverTop - 12, visible.top + 8) : coverTop - 12;
    // The panel keeps clear of the close button when the screen crops the book to its corner.
    const panelTop = closeLeft < at.panel.left + at.panel.width && closeLeft + 32 > at.panel.left
        ? Math.max(at.panel.top, closeTop + 40) : at.panel.top;
    const still = prefersReducedMotion();
    const below = typeof window !== 'undefined' ? window.innerHeight : 1000;

    const viewed = recentlyViewed().map(key => book.entryOf(key)).filter(Boolean);
    const pickFirst = () => { if (results[0]) startChart(results[0].key); };
    const startName = chart ? book.nameOf(chart.start) : '';

    return (
        <div
            ref={stage}
            data-encyclopedia
            data-codex-page={page}
            // ⚠️ A sibling of the Board inside the mat's area, over the top bar and under the item stubs and banners (z-30).
            className="absolute inset-x-0 bottom-0 z-20 pointer-events-none overflow-hidden"
            style={{ top: -overBar }}
            onScroll={unscroll}
        >
            {/* A big screen: the empty room under the bar takes a stray click and closes nothing (the X and Escape do); the bar itself stays clickable. */}
            <div data-codex-backdrop className="absolute inset-x-0 bottom-0 pointer-events-auto" style={{ top: overBar }} />
            <motion.section
                role="dialog"
                aria-label={t('encyclopedia.title')}
                data-codex-book
                className="absolute text-white pointer-events-auto"
                style={{ left: spread.left, top: spread.top, width: spread.w, height: spread.h }}
                initial={still ? false : { y: below }}
                animate={{ y: 0 }}
                transition={{ duration: POP_UP_S, ease: SETTLE_EASE }}
            >
                <PageArt side="left" />
                <PageArt side="right" />
                {page === PAGE.OPENING && (
                    <>
                        <PixelFrame kind={FRAME_KIND.STUDS} backdrop="encyclopedia" data-codex-opening="search" className="absolute" style={at.left} frameClassName="h-full flex flex-col min-h-0 p-2 gap-2 bg-gi-surface/95">
                            {/* The X stands on the book's cover corner, not in this strip. */}
                            <PanelHeader title={t('encyclopedia.title')} titleProps={{ role: 'heading', 'aria-level': 2 }}>
                                <BookSearch value={term} onChange={onSearch} onEnter={pickFirst} focusOnMount />
                            </PanelHeader>
                            <KindChips kinds={kinds} onToggle={toggleKind} />
                            <SkillPicker skills={skills} skill={skill} onPick={setSkill} />
                            <ArrowScrollList step={160} compact className="flex-1 min-h-0" listProps={{ 'data-codex-list': searching ? 'search' : filtering ? 'filter' : 'none' }}>
                                {listing && <Results results={results} emptyText={t(searching ? 'encyclopedia.noResults' : 'encyclopedia.filter.none')} got={got} onPick={startChart} />}
                            </ArrowScrollList>
                        </PixelFrame>
                        <PixelFrame kind={FRAME_KIND.STUDS} backdrop="encyclopedia" data-codex-opening="recent" className="absolute" style={at.right} frameClassName="h-full flex flex-col min-h-0 p-2 gap-3 bg-gi-surface/95">
                            <ArrowScrollList step={160} compact className="flex-1 min-h-0">
                                <RecentList id="viewed" title={t('encyclopedia.recentlyViewed')} entries={viewed} got={got} onPick={startChart} />
                            </ArrowScrollList>
                        </PixelFrame>
                    </>
                )}
                {page === PAGE.CHART && tree && (
                    <>
                        <ChartView
                            book={book}
                            chart={tree}
                            metrics={metrics}
                            rect={paneEntry && paneW > 0 ? { ...at.chart, reserveLeft: paneW + GAP } : at.chart}
                            focusAt={chart.focus.at}
                            glide={chart.glide}
                            got={got}
                            heroes={heroes}
                            startName={startName}
                            onNode={onNode}
                            onStem={onStem}
                        />
                        <div data-codex-toolbar className="absolute flex items-center gap-2" style={at.toolbar}>
                            <BookSearch value={term} onChange={onSearch} onEnter={pickFirst} />
                            <KitButton tone={KIT_BUTTON_TONE.PLAIN} className="shrink-0" buttonClassName="whitespace-nowrap" data-codex-contents onClick={() => setPage(PAGE.OPENING)} data-tip={t('encyclopedia.contentsTip')}>
                                {t('encyclopedia.contents')}
                            </KitButton>
                            <KitButton tone={KIT_BUTTON_TONE.PLAIN} className="shrink-0" buttonClassName="whitespace-nowrap" data-codex-home onClick={() => dispatch({ type: 'home' })} data-tip={t('encyclopedia.backToStartTip', { name: startName })}>
                                {t('encyclopedia.backToStart')}
                            </KitButton>
                            {startMastery && <EntryMastery mastery={startMastery} />}
                        </div>
                        {paneEntry && (
                            <EntryPane
                                entry={paneEntry}
                                have={paneEntry.kind === KIND.ITEM ? Math.floor(availableOf(paneEntry.id) || 0) : null}
                                onClose={closePane}
                                onWidth={setPaneW}
                                style={at.pane}
                            />
                        )}
                        {SHOW_PANEL && (
                        <InspectPanel
                            book={book}
                            focusKey={chart.focus.key}
                            got={got}
                            heroes={heroes}
                            onChartFrom={startChart}
                            style={{ left: at.panel.left, top: panelTop, width: at.panel.width, maxHeight: at.panel.maxHeight - (panelTop - at.panel.top) }}
                        />
                        )}
                    </>
                )}
                <ProgressStrip progress={progress} rect={at.progress} k={k} />
                <CloseX onClick={() => onClose?.()} label={t('common.close')} data-codex-close className="absolute z-30" style={{ left: closeLeft, top: closeTop }} />
            </motion.section>
        </div>
    );
};
