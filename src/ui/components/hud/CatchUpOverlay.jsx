import { useEffect, useRef, useState } from 'react';
import { useClosing, CLOSES } from '../../utils/closing.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { ENGINE_EVENTS, UI_EVENTS } from '../../../systems/core/engineEvents.js';
import * as CatchUp from '../../../systems/core/CatchUp.js';
import { cn } from '../../utils/cn.js';
import { EntityRibbon } from '../base/EntityRibbon.jsx';
import { PixelFrame, FRAME_KIND } from '../base/PixelFrame.jsx';
import { KitButton, KIT_BUTTON_TONE } from '../base/KitButton.jsx';
import { CloseX, PANEL_TITLE_CLASS } from '../base/CloseX.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import SkillIcon from '../base/SkillIcon.jsx';
import { CombatGlyph } from '../combat/CombatGlyph.jsx';
import { GLYPH_COLOUR } from '../combat/combatGlyphs.js';
import { t } from '../../../i18n/index.js';
import { summaryView, catchUpTitle } from './catchUpSummary.js';
import { countFull, copiesText, elapsedText, awayWords } from '../../../utils/Formatters.js';
import { CATCH_UP } from '../../../config/loopConstants.js';

/**
 * While a catch-up plays (`CatchUp.run`, a closed game's time away or a sleeping PC), a loading
 * bar covers the game; when it ends, "While you were away" says what happened, in three columns:
 * the time away as a ring and the items on the left, level-ups and fights by hero in the centre,
 * the events on the right. Only catch-ups long enough to `show`; a silent one
 * shows nothing. Each of its two buttons asks first: "Return to the Guild" (or Esc) keeps the
 * catch-up, "Load as I left it" turns it down (`CatchUp.undoLast`); if that write fails the
 * summary stays, says so, and can try again. When the undo goes back past an earlier time away (a
 * second absence while the summary was open), the summary says how far. Closing the game is not an
 * answer: the next start shows the same summary again (`CATCH_UP_OFFERED_AGAIN`), and says so.
 *
 * ⚠️ The bar is moved by its fill's `transform` with a CSS transition, and a sheen runs across it
 * as a CSS animation: both stay on the compositor, so the bar keeps moving through a slice of
 * catch-up work, when the page cannot run any script.
 */
export function CatchUpOverlay() {
    const [run, setRun] = useState(null);
    const [result, setResult] = useState(null);
    /** Which button is being asked about: `'return'`, `'undo'` or null. */
    const [asking, setAsking] = useState(null);
    /** "Load as I left it" is writing the save back: nothing else may be pressed meanwhile. */
    const [restoring, setRestoring] = useState(false);
    /** The last "Load as I left it" could not write the save back; it can be tried again. */
    const [undoFailed, setUndoFailed] = useState(false);

    useEffect(() => {
        const offStart = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_STARTED, ({ awayMs, show } = {}) => {
            if (!show) return;
            setResult(null);
            setAsking(null);
            setUndoFailed(false);
            setRun({ awayMs, fraction: 0 });
        }, UI_LISTENER);
        const offProgress = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_PROGRESS, ({ fraction, show } = {}) => {
            if (!show) return;
            setRun(r => (r ? { ...r, fraction: Math.min(1, Math.max(0, Number(fraction) || 0)) } : r));
        }, UI_LISTENER);
        const offFinish = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_FINISHED, (finished) => {
            if (!finished?.show) return;
            setRun(null);
            setAsking(null);
            setUndoFailed(false);
            setResult(finished);
        }, UI_LISTENER);
        const offAgain = EventBus.subscribe(ENGINE_EVENTS.CATCH_UP_OFFERED_AGAIN, ({ result: again } = {}) => {
            if (!again) return;
            setRun(null);
            setAsking(null);
            setUndoFailed(false);
            setResult({ ...again, again: true });
        }, UI_LISTENER);
        return () => { offStart(); offProgress(); offFinish(); offAgain(); };
    }, []);

    const close = () => {
        CatchUp.keepCatchUp();
        setAsking(null);
        setUndoFailed(false);
        setResult(null);
        EventBus.publish(UI_EVENTS.CATCH_UP_SUMMARY_CLOSED);
    };

    // A failed write keeps the summary and its undo, so the player can try again.
    const undo = async () => {
        setRestoring(true);
        setUndoFailed(false);
        let written = false;
        try {
            written = await CatchUp.undoLast();
        } catch (err) {
            console.error('[CatchUpOverlay] Load as I left it failed', err);
        }
        if (written) return;                       // the page reloads into the game as it was left
        setRestoring(false);
        if (!CatchUp.canUndo()) {
            close();
            return;
        }
        setAsking(null);
        setUndoFailed(true);
    };

    // Esc is Return to the Guild's key, so it asks the same question; while a question is asked,
    // Esc only cancels it. Nothing underneath hears it.
    useClosing(!!result && !run, () => {
        if (!restoring) setAsking(a => (a ? null : 'return'));
    }, { kind: CLOSES.BIG });

    if (!run && !result) return null;

    return (
        <div
            data-catch-up-overlay
            className="fixed inset-0 z-(--z-catch-up) flex items-center justify-center p-4 bg-black/75"
        >
            {run
                ? <LoadingBar run={run} />
                : (
                    <Summary
                        result={result}
                        asking={asking}
                        restoring={restoring}
                        undoFailed={undoFailed}
                        onClose={close}
                        onAsk={setAsking}
                        onCancel={() => setAsking(null)}
                        onUndo={undo}
                    />
                )}
        </div>
    );
}

function LoadingBar({ run }) {
    return (
        <PixelFrame kind={FRAME_KIND.CHAMFER} data-catch-up-bar role="status" className="w-80 max-w-full" frameClassName="px-3 py-2 flex flex-col gap-2 text-white">
            <div data-catch-up-title className="ui-text-title font-bold text-gi-gold">{catchUpTitle(run.awayMs)}</div>
            <div className="relative h-2.5 overflow-hidden bg-white/10">
                <div
                    data-catch-up-fill
                    className="catch-up-fill absolute inset-0 bg-gi-gold"
                    style={{ transform: `scaleX(${run.fraction})` }}
                />
                <div className="catch-up-sheen absolute inset-y-0 w-1/3 bg-white/25" />
            </div>
            <div className="ui-text-title text-white/60">Your heroes kept working while you were gone.</div>
        </PixelFrame>
    );
}

/** The bars' entrance: each bar's delay, the stagger stopping at `STAGGER_CAP` bars. */
const ROW_IN = Object.freeze({ STAGGER_MS: 35, STAGGER_CAP: 14, DURATION_MS: 220 });

/**
 * The summary's bars fade and slide in one after another, then lose the entrance class, so a
 * later re-render never plays it again. `enter()` is called once per bar, in drawing order.
 * Opacity and transform only, and the stagger stops at `STAGGER_CAP`, so a long summary costs
 * no more than a short one.
 */
function useRowEntrance() {
    const [entering, setEntering] = useState(true);
    const count = useRef(0);
    count.current = 0;
    useEffect(() => {
        const ms = Math.min(count.current, ROW_IN.STAGGER_CAP) * ROW_IN.STAGGER_MS + ROW_IN.DURATION_MS + 50;
        const timer = setTimeout(() => setEntering(false), ms);
        return () => clearTimeout(timer);
    }, []);
    return () => {
        if (!entering) return { className: undefined, style: undefined };
        const delay = Math.min(count.current++, ROW_IN.STAGGER_CAP) * ROW_IN.STAGGER_MS;
        return {
            className: 'catch-up-row-in',
            style: { animationDelay: `${delay}ms`, animationDuration: `${ROW_IN.DURATION_MS}ms` }
        };
    };
}

/** A section: a small heading over its bars, set apart by a faint line (never boxed). */
function Section({ id, title, enter, children }) {
    const e = enter();
    return (
        <div data-summary-section={id} className="mt-2 pt-1.5 border-t border-white/10 first:mt-0 first:pt-0 first:border-t-0">
            <div
                data-summary-heading
                style={e.style}
                className={cn('px-1 mb-1 ui-text-body uppercase tracking-wide text-white/50', e.className)}
            >
                {title}
            </div>
            <div data-summary-list className="flex flex-col gap-1">{children}</div>
        </div>
    );
}

/** One Item Bar (the Token inspection's) per `{ [idKey]: id, name, count }`. */
function CountBars({ rows, idKey, idAttr, kind, sign, enter, tip }) {
    return rows.map(row => {
        const e = enter();
        return (
            <EntityRibbon
                key={row[idKey]}
                {...{ [idAttr]: row[idKey] }}
                kind={kind}
                id={row[idKey]}
                name={row.name}
                amount={row.count}
                sign={sign}
                size="sm"
                title={tip?.(row)}
                className={e.className}
                style={e.style}
            />
        );
    });
}

const netSign = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±');
const netColour = (n) => (n > 0 ? 'text-gi-success' : n < 0 ? 'text-gi-danger' : 'text-gi-muted');
/** The hover's amount: copies for a gain, the minus kept for a loss so it never reads as gained. */
const tipAmount = (n) => (n > 0 ? copiesText(n) : `${netSign(n)}${countFull(Math.abs(n))}`);

/**
 * The items, each once, its net change in green or red (`itemChanges` says how the mat and the
 * Bank add up). The hover is just the name and the amount, not the item's full tooltip.
 */
function ItemRows({ rows, enter }) {
    return rows.map(row => {
        const e = enter();
        return (
            <EntityRibbon
                key={row.itemId}
                data-item-id={row.itemId}
                data-summary-net={row.net}
                kind="item"
                id={row.itemId}
                name={row.name}
                amount={Math.abs(row.net)}
                sign={netSign(row.net)}
                countClassName={netColour(row.net)}
                size="sm"
                fullItemTip={false}
                title={t('catchUp.items.tip', { name: row.name, amount: tipAmount(row.net) })}
                className={e.className}
                style={e.style}
            />
        );
    });
}

/** The ring's measures, in CSS pixels. */
const RING = Object.freeze({ SIZE: 104, STROKE: 9 });

/**
 * The time away as a ring that fills up to the limit of time caught up (a full ring is the whole
 * limit), the time in its middle; under it, any time past the limit that was skipped.
 */
function AwayRing({ view }) {
    const r = (RING.SIZE - RING.STROKE) / 2;
    const round = 2 * Math.PI * r;
    const fraction = Math.min(1, Math.max(0, view.awayFraction || 0));
    return (
        <div data-summary-ring={Math.round(fraction * 1000) / 1000} className="flex flex-col items-center gap-1 pb-2">
            <div
                role="img"
                aria-label={t('catchUp.away', { time: view.awayText })}
                data-tip={t('catchUp.ringTip', { limit: awayWords(CATCH_UP.CAP_MS) })}
                className="relative"
                style={{ width: RING.SIZE, height: RING.SIZE }}
            >
                <svg width={RING.SIZE} height={RING.SIZE} viewBox={`0 0 ${RING.SIZE} ${RING.SIZE}`} aria-hidden="true">
                    <circle cx={RING.SIZE / 2} cy={RING.SIZE / 2} r={r} fill="rgba(0,0,0,0.35)" stroke="rgba(255,255,255,0.12)" strokeWidth={RING.STROKE} />
                    {fraction > 0 && (
                        <circle
                            data-summary-ring-fill
                            cx={RING.SIZE / 2}
                            cy={RING.SIZE / 2}
                            r={r}
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={RING.STROKE}
                            strokeDasharray={round}
                            strokeDashoffset={round * (1 - fraction)}
                            transform={`rotate(-90 ${RING.SIZE / 2} ${RING.SIZE / 2})`}
                            className="text-gi-gold"
                        />
                    )}
                </svg>
                <div data-summary-away className="absolute inset-0 flex items-center justify-center ui-text-title font-bold text-white">
                    {view.awayText}
                </div>
            </div>
            {view.droppedText && <div data-summary-dropped className="px-1 text-center ui-text-body text-white/60">{view.droppedText}</div>}
        </div>
    );
}

/** One hero's rows under their name, inside a section. A group with no hero has no name. */
function HeroGroup({ heroId, heroName, enter, children }) {
    const e = heroId != null ? enter() : null;
    return (
        <div data-summary-hero-group={heroId ?? ''} className="flex flex-col gap-1">
            {e && (
                <div
                    data-summary-hero-head
                    style={e.style}
                    className={cn('px-1 pt-0.5 ui-text-body font-bold text-gi-gold', e.className)}
                >
                    {heroName}
                </div>
            )}
            {children}
        </div>
    );
}

/** A column: our arrow bars when it runs past the panel's height, never a scroll bar. */
function Column({ id, children }) {
    // The side and bottom padding leave room for a hovered sprite's zoom, which the scrolling
    // list would otherwise clip.
    return (
        <div data-summary-column={id} className="min-h-0 min-w-0 flex flex-col">
            <ArrowScrollList step={96} compact className="min-h-0 flex-1 px-3 pt-1 pb-3">
                {children}
            </ArrowScrollList>
        </div>
    );
}

/** A muted line where a column has nothing to list. */
const Empty = ({ children }) => <div data-summary-empty className="px-1 ui-text-body text-white/50">{children}</div>;

/** The summary's buttons: the kit's, one width, centred. */
const BUTTON = { className: 'w-80 max-w-full', buttonClassName: 'py-1 ui-text-title' };

/**
 * How far back "Load as I left it" goes when that is before this summary's own time away began (a
 * second absence came while the summary was open, and the undo covers both and the play between),
 * or null when it goes back to exactly this time away.
 */
function undoReachMs(result) {
    const since = CatchUp.undoSince();
    const began = Number(result?.savedAt);
    if (since == null || !Number.isFinite(began) || !(since < began)) return null;
    return Math.max(0, Date.now() - since);
}

function Summary({ result, asking, restoring, undoFailed, onClose, onAsk, onCancel, onUndo }) {
    const view = summaryView(result);
    const enter = useRowEntrance();
    const undoable = CatchUp.canUndo();
    const undoing = asking === 'undo';
    const reachMs = undoable ? undoReachMs(result) : null;
    const reach = reachMs == null ? null : elapsedText(reachMs);
    const confirmText = undoing
        ? (reach ? t('catchUp.confirmUndo.textSince', { time: reach }) : t('catchUp.confirmUndo.text'))
        : t('catchUp.confirmReturn.text');
    return (
        <PixelFrame
            kind={FRAME_KIND.CHAMFER}
            backdrop="away"
            data-catch-up-summary
            role="dialog"
            aria-label={t('catchUp.title')}
            className="w-[64rem] max-w-full"
            frameClassName="max-h-[85vh] flex flex-col ui-text-title leading-snug text-white"
        >
            <div data-summary-header className="relative px-3 pt-2.5 pb-1.5 shrink-0 text-center">
                {/* The X asks what Return to the Guild (and Escape) asks. */}
                <CloseX
                    data-summary-x
                    label={t('catchUp.buttons.return')}
                    onClick={() => { if (!restoring) onAsk('return'); }}
                    className="absolute top-1.5 right-1.5"
                />
                <div role="heading" aria-level={2} data-panel-title className={PANEL_TITLE_CLASS}>{t('catchUp.title')}</div>
                {result.again && <div data-summary-again className="text-white/60">{t('catchUp.offeredAgain')}</div>}
                {reach && <div data-summary-undo-since className="text-white/60">{t('catchUp.undoSince', { time: reach })}</div>}
                {result.again && !undoable && <div data-summary-undo-gone className="text-white/60">{t('catchUp.undoGone')}</div>}
            </div>

            <div data-summary-body className="min-h-0 grid grid-cols-3 grid-rows-[minmax(0,1fr)] border-t border-white/10 pt-1.5">
                <Column id="items">
                    <AwayRing view={view} />
                    <Section id="items" title={t('catchUp.items.title')} enter={enter}>
                        {view.items.length > 0
                            ? <ItemRows rows={view.items} enter={enter} />
                            : <Empty>{t('catchUp.items.empty')}</Empty>}
                    </Section>
                    {view.finds.length > 0 && (
                        <Section id="finds" title={t('catchUp.news.finds')} enter={enter}>
                            <CountBars rows={view.finds} idKey="itemId" idAttr="data-item-id" kind="item" sign="+" enter={enter} />
                        </Section>
                    )}
                    {['bankFull', 'stackFull'].map(id => view[id].length > 0 && (
                        <Section key={id} id={id} title={t(`catchUp.news.${id}`)} enter={enter}>
                            {view[id].map(r => {
                                const e = enter();
                                return (
                                    <EntityRibbon
                                        key={r.itemId}
                                        data-item-id={r.itemId}
                                        kind="item"
                                        id={r.itemId}
                                        name={r.name}
                                        size="sm"
                                        className={e.className}
                                        style={e.style}
                                    />
                                );
                            })}
                        </Section>
                    ))}
                </Column>

                <Column id="heroes">
                    {view.levelUps.length === 0 && view.fights.length === 0 && view.broken.length === 0
                        && view.recipes.length === 0 && view.mastery.length === 0 && (
                        <Section id="heroes" title={t('catchUp.news.levelUps')} enter={enter}>
                            <Empty>{t('catchUp.news.heroesEmpty')}</Empty>
                        </Section>
                    )}
                    {view.levelUps.length > 0 && (
                        <Section id="levels" title={t('catchUp.news.levelUps')} enter={enter}>
                            {view.levelUps.map(hero => (
                                <HeroGroup key={hero.heroId} heroId={hero.heroId} heroName={hero.heroName} enter={enter}>
                                    {hero.skills.map(s => {
                                        const e = enter();
                                        return (
                                            <EntityRibbon
                                                key={s.skillId}
                                                data-summary-hero={hero.heroId}
                                                data-skill-id={s.skillId}
                                                icon={<SkillIcon skill={s.skillId} size={32} alt="" />}
                                                name={s.skillName}
                                                countText={`${s.from} → ${s.to}`}
                                                size="sm"
                                                className={e.className}
                                                style={e.style}
                                            />
                                        );
                                    })}
                                </HeroGroup>
                            ))}
                        </Section>
                    )}
                    {view.fights.length > 0 && (
                        <Section id="fights" title={t('catchUp.news.kills')} enter={enter}>
                            {view.fights.map(group => (
                                <HeroGroup key={group.heroId ?? ''} heroId={group.heroId} heroName={group.heroName} enter={enter}>
                                    <CountBars
                                        rows={group.kills}
                                        idKey="enemyId"
                                        idAttr="data-type-id"
                                        kind="token"
                                        sign="×"
                                        enter={enter}
                                        tip={r => t('catchUp.news.killTip', { enemy: r.name, count: r.count })}
                                    />
                                    {group.knockout && (() => {
                                        const e = enter();
                                        const k = group.knockout;
                                        return (
                                            <EntityRibbon
                                                data-summary-knockout={group.heroId}
                                                icon={<CombatGlyph name="down" colour={GLYPH_COLOUR.red} />}
                                                name={t('catchUp.news.knockedOut')}
                                                subtitle={k.lost.length ? t('catchUp.news.lost', { items: k.lost.join(', ') }) : (k.fled ? t('catchUp.news.fled') : null)}
                                                countText={copiesText(k.times)}
                                                size="sm"
                                                className={e.className}
                                                style={e.style}
                                            />
                                        );
                                    })()}
                                </HeroGroup>
                            ))}
                        </Section>
                    )}
                    {view.broken.length > 0 && (
                        <Section id="broken" title={t('catchUp.news.broken')} enter={enter}>
                            {view.broken.map(b => {
                                const e = enter();
                                return (
                                    <EntityRibbon
                                        key={b.key}
                                        data-broken-item={b.itemId}
                                        data-hero-id={b.heroId}
                                        kind="item"
                                        id={b.itemId}
                                        name={b.name}
                                        subtitle={t('catchUp.news.brokeStopped', { hero: b.heroName })}
                                        countText={b.times > 1 ? copiesText(b.times) : null}
                                        size="sm"
                                        className={e.className}
                                        style={e.style}
                                    />
                                );
                            })}
                        </Section>
                    )}
                    {view.recipes.length > 0 && (
                        <Section id="recipes" title={t('catchUp.news.recipes')} enter={enter}>
                            {view.recipes.map(r => {
                                const e = enter();
                                return (
                                    <EntityRibbon
                                        key={r.key}
                                        data-recipe-id={r.recipeId}
                                        kind="item"
                                        id={r.itemId}
                                        name={r.name}
                                        countText={r.heroName}
                                        size="sm"
                                        className={e.className}
                                        style={e.style}
                                    />
                                );
                            })}
                        </Section>
                    )}
                    {view.mastery.length > 0 && (
                        <Section id="mastery" title={t('catchUp.news.mastery')} enter={enter}>
                            {view.mastery.map(m => {
                                const e = enter();
                                return (
                                    <EntityRibbon
                                        key={m.kind}
                                        data-mastery-kind={m.kind}
                                        id={m.spriteId}
                                        name={m.name}
                                        subtitle={m.buff}
                                        size="sm"
                                        className={e.className}
                                        style={e.style}
                                    />
                                );
                            })}
                        </Section>
                    )}
                </Column>

                <Column id="events">
                    {view.ongoingEvents.length === 0 && view.pastEvents.length === 0 && view.depleted.length === 0 && (
                        <Section id="events" title={t('catchUp.news.events')} enter={enter}>
                            <Empty>{t('catchUp.news.eventsEmpty')}</Empty>
                        </Section>
                    )}
                    {[['ongoing', view.ongoingEvents], ['past', view.pastEvents]].map(([id, rows]) => rows.length > 0 && (
                        <Section key={id} id={`${id}Events`} title={t(`catchUp.news.${id}Events`)} enter={enter}>
                            {rows.map(ev => {
                                const e = enter();
                                return (
                                    <EntityRibbon
                                        key={ev.key}
                                        data-event-kind={ev.key}
                                        kind="token"
                                        id={ev.typeId}
                                        name={ev.name}
                                        amount={ev.count}
                                        sign="×"
                                        size="sm"
                                        className={e.className}
                                        style={e.style}
                                    />
                                );
                            })}
                        </Section>
                    ))}
                    {view.depleted.length > 0 && (
                        <Section id="depleted" title={t('catchUp.news.depleted')} enter={enter}>
                            <CountBars rows={view.depleted} idKey="typeId" idAttr="data-type-id" kind="token" sign="×" enter={enter} />
                        </Section>
                    )}
                </Column>
            </div>

            <div className="px-3 pt-2 pb-2.5 shrink-0 border-t border-white/10">
                {asking ? (
                    <div
                        key={asking}
                        data-summary-confirm={asking}
                        role="alertdialog"
                        aria-label={t(undoing ? 'catchUp.confirmUndo.label' : 'catchUp.confirmReturn.label')}
                        className="flex flex-col items-center gap-1.5"
                    >
                        <div className="text-center text-white/80">{confirmText}</div>
                        {/* Going back throws the time away, so Cancel holds the focus there and a
                            stray Enter cancels; going on loses nothing, so Return holds it. */}
                        <KitButton
                            tone={undoing ? KIT_BUTTON_TONE.DANGER : KIT_BUTTON_TONE.MAIN}
                            data-summary-confirm-yes
                            onClick={undoing ? onUndo : onClose}
                            autoFocus={!undoing}
                            disabled={restoring}
                            {...BUTTON}
                        >
                            {t(undoing ? 'catchUp.buttons.confirm' : 'catchUp.buttons.return')}
                        </KitButton>
                        <KitButton
                            tone={KIT_BUTTON_TONE.PLAIN}
                            data-summary-confirm-no
                            onClick={onCancel}
                            autoFocus={undoing}
                            disabled={restoring}
                            {...BUTTON}
                        >
                            {t('catchUp.buttons.cancel')}
                        </KitButton>
                    </div>
                ) : (
                    <div key="buttons" className="flex flex-col items-center gap-1.5">
                        {undoFailed && (
                            <div data-summary-undo-failed role="alert" className="text-center text-gi-danger">
                                {t('catchUp.undoFailed')}
                            </div>
                        )}
                        <KitButton data-summary-close onClick={() => onAsk('return')} autoFocus {...BUTTON}>
                            {t('catchUp.buttons.return')}
                        </KitButton>
                        {undoable && (
                            <KitButton
                                tone={KIT_BUTTON_TONE.PLAIN}
                                data-summary-undo
                                onClick={() => onAsk('undo')}
                                data-tip={t('catchUp.buttons.undoTip')}
                                {...BUTTON}
                            >
                                {t('catchUp.buttons.undo')}
                            </KitButton>
                        )}
                    </div>
                )}
            </div>
        </PixelFrame>
    );
}

export default CatchUpOverlay;
