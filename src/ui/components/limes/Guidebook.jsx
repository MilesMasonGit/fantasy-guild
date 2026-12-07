import { Fragment } from 'react';
import { cn } from '../../utils/cn.js';
import { useClosing, CLOSES } from '../../utils/closing.js';
import { useBesideNav } from '../../hooks/useBesideNav.js';
import { PanelHeader } from '../base/CloseX.jsx';
import { KitTab } from '../base/KitTab.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { GUIDEBOOK_TEXT } from '../../../systems/quests/guidebookText.js';
import { LIMES_TEXT } from '../../../systems/quests/limesText.js';
import { useGuidebook, closeGuidebook, showGuidebookTopic } from './guidebookStore.js';
import { LIMES_SRC } from './limesTips.js';

/** The book's wood and gold (the owner's pick, look A of the screenshot page). */
const EDGE = 'border-[#c8952a]';
/** An arrow press scrolls about two lines of topics or of the page. */
const GUIDE_STEP_PX = 120;

/** A line with its **double-starred** words bold. */
function Words({ text }) {
    const parts = String(text).split(/\*\*(.+?)\*\*/g);
    return parts.map((part, i) => (i % 2 ? <b key={i} className="text-gi-gold-pale">{part}</b> : <Fragment key={i}>{part}</Fragment>));
}

function ListItem({ item, mark }) {
    const text = typeof item === 'string' ? item : item.text;
    const sub = typeof item === 'string' ? null : item.sub;
    return (
        <li className="flex gap-2.5">
            <span className="shrink-0 text-gi-gold">{mark}</span>
            <span className="min-w-0">
                <Words text={text} />
                {sub?.length > 0 && (
                    <ul className="mt-2 flex flex-col gap-2">
                        {sub.map((s, i) => <ListItem key={i} item={s} mark="-" />)}
                    </ul>
                )}
            </span>
        </li>
    );
}

/** One page's blocks (`guidebookText.js`). */
export function GuidebookPage({ page }) {
    return page.map((block, i) => {
        if (block.p) return <p key={i} className="m-0 mb-3.5"><Words text={block.p} /></p>;
        if (block.list) return <ul key={i} className="m-0 mb-3.5 flex flex-col gap-2">{block.list.map((item, j) => <ListItem key={j} item={item} mark="-" />)}</ul>;
        if (block.steps) return <ol key={i} className="m-0 mb-3.5 flex flex-col gap-2">{block.steps.map((item, j) => <ListItem key={j} item={item} mark={`${j + 1}.`} />)}</ol>;
        return null;
    });
}

/**
 * The Guidebook: the help window a click on the nav Limes opens, on the open screen's topic
 * (`limesTips.guidebookTopicFor`). Topics down the left, the page on the right, over the dimmed
 * game. Like every window it closes on its X and Escape, never on a click outside it. It lies over
 * the open screen beside the bubble menu, which stays clickable: choosing a bubble closes it.
 */
export function Guidebook() {
    const { open, topic } = useGuidebook();
    useClosing(open, closeGuidebook, { kind: CLOSES.BIG });
    const inset = useBesideNav(open);
    if (!open) return null;
    const shown = GUIDEBOOK_TEXT.topics.find(t => t.id === topic) || GUIDEBOOK_TEXT.topics[0];
    return (
        <div data-guidebook data-beside-nav="" className="fixed inset-y-0 z-(--z-modal) flex items-center justify-center bg-black/55 pointer-events-auto" style={{ left: 0, right: 0, ...inset }}>
            <section
                role="dialog"
                aria-modal="true"
                aria-label={GUIDEBOOK_TEXT.title}
                className={cn('flex flex-col w-[min(1120px,calc(100%-48px))] h-[min(740px,calc(100vh-48px))] bg-[#2a1d0a] border-4 shadow-[8px_8px_0_#000]', EDGE)}
            >
                {/* The kit's title strip, in the book's wood with Limes beside the title. */}
                <PanelHeader
                    title={GUIDEBOOK_TEXT.title}
                    titleProps={{ role: 'heading', 'aria-level': 2 }}
                    sprite={<img src={LIMES_SRC} alt={LIMES_TEXT.name} draggable={false} className="w-16 h-16 -my-3.5 shrink-0" style={{ imageRendering: 'pixelated' }} />}
                    onClose={closeGuidebook}
                    closeProps={{ 'data-guidebook-close': true }}
                    className={cn('gap-3 px-3.5 bg-[#3a2810] border-b-4', EDGE)}
                />
                <div className="flex-1 min-h-0 flex">
                    <nav aria-label={GUIDEBOOK_TEXT.title} className={cn('w-[330px] shrink-0 flex flex-col min-h-0 bg-[#22180a] border-r-4', EDGE)}>
                        <ArrowScrollList step={GUIDE_STEP_PX} compact className="flex-1 min-h-0 flex flex-col gap-1 p-2">
                            {GUIDEBOOK_TEXT.topics.map(t => (
                                <KitTab
                                    key={t.id}
                                    on={t.id === shown.id}
                                    current
                                    data-guidebook-topic={t.id}
                                    onClick={() => showGuidebookTopic(t.id)}
                                    className="block w-full shrink-0 text-left px-3 py-1.5 ui-text-body font-bold"
                                >
                                    {t.title}
                                </KitTab>
                            ))}
                        </ArrowScrollList>
                    </nav>
                    <article className="flex-1 min-w-0 flex flex-col min-h-0">
                        <ArrowScrollList key={shown.id} step={GUIDE_STEP_PX} compact className="flex-1 min-h-0 px-7 py-5 ui-text-body text-gi-text leading-relaxed" listProps={{ 'data-guidebook-page': shown.id }}>
                            <h3 className="m-0 mb-4 ui-text-title font-bold text-gi-gold">{shown.title}</h3>
                            <GuidebookPage page={shown.page} />
                        </ArrowScrollList>
                    </article>
                </div>
            </section>
        </div>
    );
}
