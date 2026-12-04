import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../utils/cn.js';
import { t } from '../../../i18n/index.js';
import { availableOf } from '../../../systems/board/InputAllocator.js';
import { lifetimeOf } from '../../../systems/progression/collectionLog.js';
import { COMBAT } from '../../../systems/progression/ledger/engine.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { SkillIcon } from '../base/SkillIcon.jsx';
import { Tooltip } from '../base/Tooltip.jsx';
import { ItemInfo } from '../drawer/ItemInfo.jsx';
import { lengthText, chanceText } from '../../../utils/Formatters.js';
import { panDrag } from '../../utils/panDrag.js';
import { cubicBezier, playPixelGlide, shownTranslate } from '../board/fx/pixelGlide.js';
import { devicePixelRatioNow } from '../../utils/devicePixel.js';
import { KIND } from './encyclopediaModel.js';
import {
    layoutChart, grownBox, keepInSight, centreOn, clampPan, needText, entryOfKey, oneOffWays, farSideOf,
    litLinks, yieldText, ranksText, ROOT, STATIONS
} from './encyclopediaChart.js';
import { EntrySprite, Tick, heroHas, isCollected, unscroll, SPRITE_PX } from './encyclopediaParts.jsx';
import { levelNeed } from '../../../systems/core/levelNeed.js';
import { entryMasteryOf } from './encyclopediaMastery.js';
import { MasterySection } from '../board/LaboratoryCard.jsx';

/**
 * The ink the chart's lines are drawn in on the parchment: `--color-ui-ink`'s value, written out.
 * ⚠️ A literal, never `var(...)`: where the variable does not resolve, an SVG stroke falls back
 * to none and every line vanishes while the boxes stay (the owner's third look).
 */
const INK = '#3b2614';

/** The faint wash a way's band lays on the page: the ink, very thin. */
const BAND_WASH = 'rgba(59, 38, 20, 0.08)';

/** The page under a band's wash: a mark on a band breaks its line in this tone, not the bare page's. */
const BAND_PAGE = '#d4c597';

/** An arrow tab: a slightly deeper page, edged in ink on its outer sides. */
const TAB_WASH = '#d3c290';

/** The lines on the path under the pointer: twice the ink. */
const LIT_STROKE = 4;

/**
 * A mark on a line: light words with the game's hard 2 px outline for words over a picture (the
 * parchment is one), the title size, bold; the skill icon at 2×.
 */
const MARK_WORDS = 'ui-text-title ui-text-outline-2 font-bold text-white';

/** The grow and regrow marks are drawn in code, so they take the outline as a filter: 2 px, hard. */
const GLYPH_OUTLINE = 'drop-shadow(2px 0 0 #000) drop-shadow(-2px 0 0 #000) drop-shadow(0 2px 0 #000) drop-shadow(0 -2px 0 #000)';

/**
 * The parchment's main tone, behind a mark that sits on a line so the line breaks around it.
 * ⚠️ Matches the Atlas book's page art; a recoloured Encyclopedia book needs its own.
 */
const PARCHMENT = '#e1d3a2';

/** The words on the parchment: dark ink, no outline, the body size, bold. */
const INK_WORDS = 'ui-text-ink ui-text-body font-bold';

/**
 * Whole-pixel line heights, so a box's height is whole and even and its words, centred, land on
 * whole pixels: a pixel font half a pixel off goes soft.
 */
const BODY_LINE = { lineHeight: 'calc(var(--font-size-xs) + 2px)' };

/** How far the pointer moves before a press becomes a drag (and the click is dropped). */
const DRAG_START_PX = 5;

/** The glide to the focus: its length and curve, played as held poses on whole device pixels. */
const GLIDE_MS = 320;
const GLIDE_EASE = cubicBezier(0.2, 0.8, 0.2, 1);

const reducedMotion = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A count as the chart says it: whole numbers as they are, others to one decimal. */
export function amountText(q) {
    const n = Number(q) || 0;
    const shown = Number.isInteger(n) ? n : Math.round(n * 10) / 10;
    return `×${shown.toLocaleString('en-US')}`;
}

/**
 * How many the way along a box's line gives, as the card shows it ("×6", "×2–4"), or what a Guild
 * Hall track pays at its ranks ("rank 1 ×2, rank 2 ×5, rank 3 ×8"). Nothing where the card shows none.
 */
export function yieldsText(node) {
    return node.ranks ? ranksText(node.ranks, { short: true }) : yieldText(node.yields);
}

/**
 * A line's odds on the box it reaches, labelled base ("40% base"): a reference page has no one
 * Token or hero to count bonuses from. Nothing when sure.
 */
export function oddsText(node) {
    if (!Number.isFinite(node.chance) || node.chance >= 1) return null;
    return t('encyclopedia.chance', { chance: chanceText(node.chance * 100) });
}

const haveOf = (entry) => (entry?.kind === KIND.ITEM ? Math.floor(availableOf(entry.id) || 0) : null);
const count = (n) => Number(n || 0).toLocaleString('en-US');

/** A pan moved `dx` to the right. */
const shifted = (view, dx) => (dx ? { x: view.x + dx, y: view.y } : view);

/**
 * The pan that keeps `target` (and `focus` in it) in `sight`, the part of the window `sight.shift`
 * in from its left edge, moving `view` no further than it must.
 */
const keepInPart = (view, sight, target, focus = target) => shifted(keepInSight(shifted(view, -sight.shift), sight, target, focus), sight.shift);

/**
 * A box centred in the whole window, as with no pane, then out from under the pane: the chart stays
 * where it always stands unless the pane would cover the box.
 */
const centreClear = (viewport, sight, box) => keepInPart(centreOn(viewport, box), sight, box);

/** The box of a node in a layout, by id. */
function boxOf(layout, id) {
    const n = layout.nodes.find(x => x.id === id);
    return n ? { left: n.x, top: n.y, right: n.x + n.w, bottom: n.y + n.h } : null;
}

/** How long the growing stages a mark folds take, end to end. */
const growMsOf = (book, through) => (through || []).reduce((sum, k) => sum + (Number(book.entryOf(k)?.def?.grows?.afterMs) || 0), 0);

/**
 * The card a box shows while the pointer rests on it: what it is, what you have, this run's totals;
 * its mastery unless the inspection pane already shows it (`paneShows`).
 */
const EntryCard = ({ book, entry, node, have, startName, got, hint, paneShows }) => {
    const lines = [];
    if (have != null) {
        const need = node.side === 'in' ? needText(node.need) : null;
        lines.push(need != null
            ? t('encyclopedia.haveNeed', { have: count(have), need: count(need), name: startName })
            : t('encyclopedia.have', { count: count(have) }));
    }
    const totals = lifetimeOf(entry.key);
    if (entry.kind === KIND.ITEM) lines.push(t('encyclopedia.collectedCount', { count: count(totals.collected) }));
    if (entry.kind === KIND.TOKEN) lines.push(t('encyclopedia.builtCount', { count: count(totals.built) }));
    if (entry.kind === KIND.ENEMY) lines.push(t('encyclopedia.killedCount', { count: count(totals.killed) }));
    if (entry.kind === KIND.RECIPE) lines.push(t(isCollected(got, entry) ? 'encyclopedia.made' : 'encyclopedia.notMade'));
    const starts = oneOffWays(book, entry.key);
    if (starts.length) lines.push(t('encyclopedia.alsoFrom', { ways: starts.map(w => t(`encyclopedia.via.${w}`)).join(', ') }));
    // A Guild Hall track's every rank, which its box has room only to sum up.
    if (node.ranks) lines.push(t('encyclopedia.hallRanks', { star: node.star ?? '', ranks: ranksText(node.ranks) }));
    const mastery = paneShows ? null : entryMasteryOf(entry);
    return (
        <div data-codex-card={entry.key} className="flex flex-col gap-1">
            {entry.kind === KIND.ITEM && <ItemInfo item={entry.def} name={false} details />}
            {(entry.kind === KIND.TOKEN || entry.kind === KIND.ENEMY) && entry.def?.description && (
                <p className="text-white/85 leading-snug">{entry.def.description}</p>
            )}
            {entry.kind === STATIONS && (
                <p className="text-white/85 leading-snug">{t('encyclopedia.stations', { count: entry.members.length, names: entry.members.map(k => book.nameOf(k)).join(', ') })}</p>
            )}
            {lines.map(line => <div key={line} className="text-white">{line}</div>)}
            {mastery && <MasterySection mastery={mastery} />}
            {hint &&<div className="ui-text-small text-white/55">{hint}</div>}
        </div>
    );
};

/**
 * The lines on one side of a box that are not on the chart: a tab on that side pointing the way,
 * the count inside ("‹2" on the left, "›6" on the right), in ink. A click opens that side.
 */
const ArrowTab = memo(function ArrowTab({ stem, onStem }) {
    const node = stem.node;
    const words = t(stem.side === 'in' ? 'encyclopedia.hiddenIn' : 'encyclopedia.hiddenOut', { count: stem.count });
    const opensHere = stem.side === farSideOf(node) && !node.farOpen;
    const clickable = !node.repeat;
    const Tag = clickable ? 'button' : 'span';
    const edge = `2px solid ${INK}`;
    return (
        <Tooltip lines={clickable ? [words, t(opensHere ? 'encyclopedia.openThem' : 'encyclopedia.showThem')] : [words]}>
        <Tag
            {...(clickable ? { type: 'button', onClick: () => onStem(node, stem.side) } : {})}
            data-codex-stem={stem.side}
            data-codex-stem-of={node.id}
            data-codex-stem-far={stem.side === farSideOf(node) ? 'true' : undefined}
            aria-label={words}
            className={cn(
                'absolute flex items-center justify-center tabular-nums whitespace-nowrap', INK_WORDS,
                clickable ? 'cursor-pointer hover:underline' : 'cursor-default'
            )}
            style={{
                left: stem.x, top: stem.y, width: stem.w, height: stem.h, lineHeight: `${stem.h - 4}px`,
                background: TAB_WASH, borderTop: edge, borderBottom: edge,
                ...(stem.side === 'in' ? { borderLeft: edge } : { borderRight: edge })
            }}
        >
            {stem.side === 'in' ? '‹' : '›'}{stem.count}
        </Tag>
        </Tooltip>
    );
});

/**
 * What a step asks of a hero, on its line: the skill icon and the level, in ink (deeper red when no
 * hero has it; never red for a fight); and, where growing stages fold, the grow or regrow mark and
 * the time. Hover names the skill, the stations and the stages.
 */
const LineMark = memo(function LineMark({ label, book, heroes }) {
    const req = label.req;
    const isCombat = req?.skill === COMBAT;
    const short = !!req && !isCombat && !heroHas(req, heroes);
    const skill = req ? (isCombat ? t('encyclopedia.combat') : getSkill(req.skill)?.name || req.skill) : null;
    const stations = (req?.stations || []).map(k => book.nameOf(k));
    const growMs = growMsOf(book, label.through);
    const an = (name) => (/^[aeiou]/i.test(name) ? `an ${name}` : `a ${name}`);
    const near = (label.through || []).flatMap(k => book.ownersOf(k)).map(id => book.nameOf(`token:${id}`));
    const lines = [
        req ? (isCombat ? t('encyclopedia.combatTip', { level: req.level }) : levelNeed(req.skill, req.level).text) : null,
        short ? t('encyclopedia.noHero', { skill, level: req.level }) : null,
        stations.length ? t('encyclopedia.madeAtNames', { names: stations.join(', ') }) : null,
        label.through && label.regrow
            ? t('encyclopedia.regrows', { stage: an(book.nameOf(label.through[0])), near: near.length ? t('encyclopedia.beside', { name: an(near[0]) }) : '', time: lengthText(growMs) })
            : label.through ? t('encyclopedia.grows', { stage: an(book.nameOf(label.through[label.through.length - 1])), time: lengthText(growMs) }) : null
    ].filter(Boolean);
    return (
        <Tooltip lines={lines}>
            <span
                data-codex-line-label={label.id}
                data-codex-req={req?.skill}
                data-codex-req-short={short ? 'true' : undefined}
                data-codex-made-at={stations.length ? t('encyclopedia.madeAtNames', { names: stations.join(', ') }) : undefined}
                className={cn('absolute flex items-center justify-center gap-1 whitespace-nowrap tabular-nums', MARK_WORDS)}
                style={{
                    left: label.x, top: label.y, width: label.w, height: label.h, lineHeight: `${label.h}px`, background: label.onBand ? BAND_PAGE : PARCHMENT,
                    ...(short ? { color: 'var(--color-ui-red, #ff2d55)' } : {})
                }}
            >
                {label.through && <PixelGlyph name={label.regrow ? 'regrow' : 'grow'} scale={4} style={{ filter: GLYPH_OUTLINE }} />}
                {label.through && growMs > 0 && <span>{lengthText(growMs)}</span>}
                {req && <SkillIcon skillId={isCombat ? 'melee' : req.skill} size={32} />}
                {req && <span>{req.level}</span>}
            </span>
        </Tooltip>
    );
});

/**
 * What a line means, in a small ink word: above a way in's line by the box it comes from; on a use's
 * line before the arrow, the line broken round it like a mark. Hover says it in a sentence.
 */
const LineWord = memo(function LineWord({ word, book }) {
    const name = (key) => entryOfKey(book, key)?.name ?? book.nameOf(key);
    const sentence = t(`encyclopedia.lineTip.${word.tip}`, { from: name(word.from), to: name(word.to), ...(word.args || {}) });
    return (
        <span
            className={cn('absolute flex items-center pointer-events-none', word.side === 'out' ? 'justify-end' : 'justify-start')}
            style={{ left: word.x, top: word.y, width: word.w, height: word.h }}
        >
            <Tooltip lines={[sentence]}>
                <span
                    data-codex-line-word={word.id}
                    data-codex-word={word.word}
                    data-on-line={word.onLine ? 'true' : undefined}
                    className="pointer-events-auto whitespace-nowrap ui-text-ink ui-text-small font-bold"
                    style={{ lineHeight: `${word.h}px`, padding: '0 2px', ...(word.onLine ? { background: PARCHMENT } : {}) }}
                >
                    {t(`encyclopedia.line.${word.word}`)}
                </span>
            </Tooltip>
        </span>
    );
});

/**
 * One entry on the chart: its sprite and name; under them how many one of the start needs (red
 * when you have fewer), or how many its line gives ("×4 · 70% base", as the card: amount, then
 * odds); the collected tick. Resting the pointer on it shows its card.
 */
const ChartNode = memo(function ChartNode({ book, box, entry, focused, collected, have, startName, got, paneShows, onPick, onHover }) {
    const node = box.node;
    const need = node.side === 'in' ? needText(node.need) : null;
    const short = need != null && have != null && have < need;
    const odds = oddsText(node);
    const gives = yieldsText(node);
    const grows = node.side === 'in' ? 'encyclopedia.growIn' : 'encyclopedia.growOut';
    const hint = node.repeat ? null : (node.grown || node.farOpen) && node.side !== 'start' ? t('encyclopedia.fold') : node.canGrow ? t(grows) : null;
    return (
        <Tooltip title={entry.name} content={<EntryCard book={book} entry={entry} node={node} have={have} startName={startName} got={got} hint={hint} paneShows={paneShows} />} maxWidth={300}>
            <button
                type="button"
                data-codex-node={node.id}
                data-codex-key={node.key}
                data-codex-side={node.side}
                data-focus={focused ? 'true' : undefined}
                data-grown={node.grown ? 'true' : undefined}
                data-far-open={node.farOpen ? 'true' : undefined}
                aria-pressed={focused}
                onClick={() => onPick(node)}
                onPointerEnter={(e) => { if (!e.buttons) onHover(node.id); }}
                onPointerLeave={() => onHover(null)}
                className={cn(
                    'absolute flex items-center gap-2 px-1.5 text-left cursor-pointer bg-gi-surface border-2',
                    focused ? 'border-[var(--color-ui-white)]' : 'border-[var(--color-ui-frame)] hover:border-[var(--color-ui-white)]'
                )}
                style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
            >
                <span className="shrink-0 flex items-center justify-center" style={{ width: SPRITE_PX, height: SPRITE_PX }}>
                    <EntrySprite entry={entry} />
                </span>
                <span className="flex-1 min-w-0 flex flex-col">
                    <span className="ui-text-body font-bold text-white break-words" style={BODY_LINE}>{entry.name}</span>
                    {(need != null || gives || odds) && (
                        <span className="ui-text-body tabular-nums flex flex-wrap gap-x-2" style={BODY_LINE}>
                            {need != null && (
                                <span data-codex-need data-short={short ? 'true' : undefined} style={{ color: short ? 'var(--color-ui-red)' : 'rgba(255, 255, 255, 0.8)' }}>
                                    {amountText(need)}
                                </span>
                            )}
                            {gives && <span data-codex-gives className="text-white">{odds ? `${gives} ·` : gives}</span>}
                            {odds && <span data-codex-chance className="text-white">{odds}</span>}
                        </span>
                    )}
                </span>
                {collected && <span className="self-end pb-1"><Tick /></span>}
            </button>
        </Tooltip>
    );
});

/**
 * The ways' faint bands, then the lines between the boxes in ink, an arrowhead where each reaches
 * a box. While a box is under the pointer, the lines on its path to the start are drawn twice as
 * thick, over the rest; nothing fades.
 * ⚠️ The drawing is sized to the whole chart (its own box, a margin round it), never a 1 px SVG
 * leaning on `overflow: visible`, and its colours are literals: either way a browser can lose
 * every line.
 */
const Links = memo(function Links({ layout, lit }) {
    const nodeIds = useMemo(() => new Set(layout.nodes.map(n => n.id)), [layout]);
    const pad = 12;
    const x0 = Math.floor(layout.box.left) - pad;
    const y0 = Math.floor(layout.box.top) - pad;
    const w = Math.ceil(layout.box.right) + pad - x0;
    const h = Math.ceil(layout.box.bottom) + pad - y0;
    return (
        <svg
            aria-hidden="true"
            data-codex-links
            className="absolute pointer-events-none"
            style={{ left: x0, top: y0 }}
            width={w}
            height={h}
            viewBox={`${x0} ${y0} ${w} ${h}`}
            shapeRendering="crispEdges"
        >
            {layout.bands.map(b => <rect key={b.id} data-codex-band={b.id} x={b.x} y={b.y} width={b.w} height={b.h} fill={BAND_WASH} />)}
            {[...layout.links].sort((a, b) => (lit?.has(a.id) ? 1 : 0) - (lit?.has(b.id) ? 1 : 0)).map(link => {
                const [x, y] = link.points[link.points.length - 1];
                const on = !!lit && lit.has(link.id);
                const arrow = on ? 2 : 0;
                return (
                    <g key={link.id} data-codex-link={link.id} data-lit={on ? 'true' : undefined}>
                        <polyline points={link.points.map(p => p.join(',')).join(' ')} fill="none" stroke={INK} strokeWidth={on ? LIT_STROKE : 2} />
                        {nodeIds.has(link.into) && <polygon points={`${x - 8 - arrow},${y - 5 - arrow} ${x},${y} ${x - 8 - arrow},${y + 5 + arrow}`} fill={INK} />}
                    </g>
                );
            })}
        </svg>
    );
});

/**
 * The flowchart, panned inside its window on the pages: the start in the middle at first; a drag
 * moves it (a press that moves is never a click); the wheel scrolls it; when the focus moves the
 * view glides just far enough to keep it, and what it grew, in sight.
 *
 * @param {object} props
 * @param {object} props.chart       `chartOf(...)`
 * @param {{ kind: 'centre'|'keep', at: string, seq: number }} props.glide  a request to move the view
 * @param {string|null} props.focusAt  the node in focus
 * @param {{ left, top, width, height, reserveLeft?, reserveRight? }} props.rect  the window, in the
 *   book's pixels; `reserveLeft` and `reserveRight` strips on its sides (under the inspection pane,
 *   under a panel) where the focus is never kept
 * @param {string|null} props.paneKey  the entry whose mastery dial the inspection pane's card shows:
 *   its box's hover card leaves the dial out
 */
export const ChartView = ({ book, chart, metrics, rect, focusAt, glide, got, heroes, startName, paneKey = null, onNode, onStem }) => {
    const growText = useCallback((label) => lengthText(growMsOf(book, label.through)), [book]);
    const layout = useMemo(() => layoutChart(chart, metrics, growText), [chart, metrics, growText]);
    // The box under the pointer, and what of the chart lies on its path to the start: no new layout.
    const [hoverAt, setHoverAt] = useState(null);
    const path = useMemo(() => {
        if (!hoverAt || !layout.nodes.some(n => n.id === hoverAt)) return null;
        return { links: litLinks(layout, hoverAt) };
    }, [hoverAt, layout]);
    const viewport = { w: Math.max(0, rect.width), h: Math.max(0, rect.height) };
    // The part of the window the focus is kept in, `shift` in from its left edge.
    const shift = Math.max(0, rect.reserveLeft || 0);
    const sight = { w: Math.max(0, viewport.w - shift - (rect.reserveRight || 0)), h: viewport.h, shift };
    const startBox = boxOf(layout, ROOT);
    const [view, setView] = useState(() => centreClear(viewport, sight, startBox));
    const [gliding, setGliding] = useState(false);
    const viewRef = useRef(view);
    viewRef.current = view;
    const layoutRef = useRef(layout);
    layoutRef.current = layout;
    const viewportRef = useRef(viewport);
    viewportRef.current = viewport;
    const sightRef = useRef(sight);
    sightRef.current = sight;

    useLayoutEffect(() => {
        if (!glide) return;
        const lay = layoutRef.current;
        const vp = sightRef.current;
        const focus = boxOf(lay, glide.at) || boxOf(lay, ROOT);
        const next = glide.kind === 'centre'
            ? centreClear(viewportRef.current, vp, focus)
            : keepInPart(viewRef.current, vp, grownBox(lay, glide.at) || focus, focus);
        setGliding(!reducedMotion());
        setView(clampPan(next, viewportRef.current, lay.box));
    }, [glide]);

    // The pane opened, closed or changed width: the focus moves out from under it, no further.
    const focusRef = useRef(focusAt);
    focusRef.current = focusAt;
    const firstShift = useRef(true);
    useLayoutEffect(() => {
        if (firstShift.current) { firstShift.current = false; return; }
        const lay = layoutRef.current;
        const vp = sightRef.current;
        const focus = boxOf(lay, focusRef.current) || boxOf(lay, ROOT);
        setGliding(!reducedMotion());
        setView(clampPan(keepInPart(viewRef.current, vp, focus), viewportRef.current, lay.box));
    }, [shift]);

    // The glide to a new view (`fx/pixelGlide.js`), from wherever the chart is drawn now. A drag or
    // the wheel stops it at once.
    const canvasRef = useRef(null);
    const drawnView = useRef(view);
    const glideAnim = useRef(null);
    useLayoutEffect(() => {
        const was = drawnView.current;
        drawnView.current = view;
        const el = canvasRef.current;
        const moving = glideAnim.current;
        if (!gliding || !el) {
            moving?.cancel();
            glideAnim.current = null;
            return;
        }
        if (was.x === view.x && was.y === view.y) return;
        const from = moving && moving.playState === 'running' ? (shownTranslate(el) ?? was) : was;
        moving?.cancel();
        const anim = playPixelGlide(el, from, view, { ms: GLIDE_MS, ease: GLIDE_EASE, ratio: devicePixelRatioNow() });
        glideAnim.current = anim;
        if (!anim) {
            setGliding(false);
            return;
        }
        anim.onfinish = () => {
            if (glideAnim.current !== anim) return;
            glideAnim.current = null;
            setGliding(false);
        };
    }, [view.x, view.y, gliding]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => () => glideAnim.current?.cancel(), []);

    // The window changes size with the screen: keep some of the chart in it.
    useEffect(() => {
        setView(v => clampPan(v, viewportRef.current, layoutRef.current.box));
    }, [viewport.w, viewport.h]);

    // A drag pans; it listens on the window so it follows the pointer anywhere.
    const dropClick = useRef(false);
    const onPointerDown = (e) => {
        if (e.button !== 0) return;
        dropClick.current = false;
        const from = viewRef.current;
        panDrag(e, {
            thresholdPx: DRAG_START_PX,
            onPan: (dx, dy) => {
                setGliding(false);
                setView(clampPan({ x: from.x + dx, y: from.y + dy }, viewportRef.current, layoutRef.current.box));
            },
            onEnd: (moved) => { if (moved) dropClick.current = true; }
        });
    };
    const onClickCapture = (e) => {
        if (!dropClick.current) return;
        dropClick.current = false;
        e.stopPropagation();
        e.preventDefault();
    };
    const onWheel = (e) => {
        const dx = e.shiftKey ? e.deltaY : e.deltaX;
        const dy = e.shiftKey ? 0 : e.deltaY;
        setGliding(false);
        setView(v => clampPan({ x: v.x - dx, y: v.y - dy }, viewportRef.current, layoutRef.current.box));
    };

    return (
        <div
            data-codex-chart
            data-codex-view={`${view.x},${view.y}`}
            data-codex-hover={hoverAt ?? undefined}
            className="absolute overflow-hidden select-none cursor-grab active:cursor-grabbing"
            style={{ left: rect.left, top: rect.top, width: viewport.w, height: viewport.h, touchAction: 'none' }}
            onPointerDown={onPointerDown}
            // ⚠️ The browser starts dragging a pressed picture and the pan dies after one step.
            onDragStart={(e) => e.preventDefault()}
            onClickCapture={onClickCapture}
            onWheel={onWheel}
            onScroll={unscroll}
        >
            <div
                ref={canvasRef}
                data-codex-canvas
                className="absolute left-0 top-0"
                style={{ transform: `translate(${view.x}px, ${view.y}px)` }}
            >
                <Links layout={layout} lit={path?.links ?? null} />
                {layout.captions.map(c => (
                    <span
                        key={c.id}
                        data-codex-caption={c.words}
                        className={cn('absolute flex items-center pointer-events-none', INK_WORDS, c.label ? 'justify-center whitespace-nowrap' : 'justify-end pr-2 whitespace-pre-line text-right leading-tight')}
                        style={c.label
                            ? { left: c.x - 40, top: c.y - 11, width: 80, height: 22, lineHeight: '22px' }
                            : { left: c.x, top: c.y, width: c.w, height: c.h }}
                    >
                        {t(`encyclopedia.via.${c.words}`, c.args ?? {})}
                    </span>
                ))}
                {layout.labels.map(l => <LineMark key={l.id} label={l} book={book} heroes={heroes} />)}
                {layout.words.map(w => <LineWord key={w.id} word={w} book={book} />)}
                {layout.nodes.map(box => {
                    const entry = entryOfKey(book, box.node.key);
                    if (!entry) return null;
                    return (
                        <ChartNode
                            key={box.id}
                            book={book}
                            box={box}
                            entry={entry}
                            focused={focusAt === box.id}
                            collected={isCollected(got, entry)}
                            have={haveOf(entry)}
                            startName={startName}
                            got={got}
                            paneShows={entry.key === paneKey}
                            onPick={onNode}
                            onHover={setHoverAt}
                        />
                    );
                })}
                {layout.stems.map(stem => <ArrowTab key={stem.id} stem={stem} onStem={onStem} />)}
            </div>
        </div>
    );
};
