import { useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { SettingsManager } from '../../../systems/core/SettingsManager.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { LIMES_TEXT } from '../../../systems/quests/limesText.js';
import { SpeechFrame } from '../board/SpeechFrame.jsx';
import { SPEECH_TONE } from '../board/speechTone.js';
import { useFightWindows } from '../combat/fightPanelStore.js';
import { DeckDndContext } from '../../dnd/DndKit.jsx';
import { useLimes, clickLimes, limesConversation } from './limesStore.js';
import { LimesBubble, LIMES_BUBBLE_PX } from './LimesBubble.jsx';
import { toggleGuidebook } from './guidebookStore.js';
import {
    LIMES_SRC, LIMES_ART_PX, LIMES_ART_TOP, LIMES_ART_FOOT, limesTipSpot, limesTipWords, navTipPlace, guidebookTopicFor
} from './limesTips.js';

/** The setting for the tips on hover (Settings, Display). The key predates the nav Limes. */
export const LIMES_TIPS_SETTING = 'ui.limesBlurbs';

export function useLimesTipsOn() {
    const [on, setOn] = useState(() => SettingsManager.get(LIMES_TIPS_SETTING) !== false);
    useEffect(() => EventBus.subscribe(
        ENGINE_EVENTS.SETTINGS_UPDATED,
        () => setOn(SettingsManager.get(LIMES_TIPS_SETTING) !== false),
        UI_LISTENER
    ), []);
    return on;
}

/**
 * The art's scale, a whole number of screen pixels per art pixel by the nav's size, larger than the
 * round buttons' (2, 4, 3), and a step smaller on a short screen so the column still fits.
 * Its see-through rows above and below the drawn slime are margined away.
 */
const SCALE_CLS = '[--limes-px:3px] md:[--limes-px:5px] md:[@media(min-height:801px)_and_(max-height:900px)]:[--limes-px:4px] md:[@media(max-height:800px)]:[--limes-px:3px]';
const box = `calc(${LIMES_ART_PX} * var(--limes-px))`;

const anyFightOpen = (windows) => windows.some(w => !w.minimized);

/**
 * Limes in the navigation bar, the game's one Limes: hover him for the open screen's tip
 * (`limesTips.js`), and the lessons speak from him (`limesStore`), their bubble over his head with
 * Next and Close. A click opens or shrinks a lesson's bubble, or with none, opens the Guidebook on the
 * open screen's topic. He never tucks in like the bubbles.
 * @param {{ screens: object, side?: 'left'|'right' }} props `screens`: what is open (`limesTipSpot`)
 */
export function NavLimes({ screens, side = 'left' }) {
    const tipsOn = useLimesTipsOn();
    const limes = useLimes();
    const fight = anyFightOpen(useFightWindows());
    const shopCarry = !!useContext(DeckDndContext)?.activePayload?.from?.shop;
    const [hover, setHover] = useState(false);
    // A state ref: the bubble measures it in its own layout effect.
    const [art, setArt] = useState(null);

    const talk = limesConversation(limes);
    const tip = limesTipSpot({ ...screens, fight, shopCarry });
    let shown = null;
    if (talk && !talk.collapsed) shown = { kind: 'step', talk };
    else if (hover && tipsOn) shown = { kind: 'tip', words: limesTipWords(tip, limes.step) };
    else if (talk) shown = { kind: 'step', talk };

    return (
        <div
            data-nav-limes={tip.spot}
            className={`relative self-stretch shrink-0 flex justify-center [contain:inline-size] ${SCALE_CLS}`}
            style={{
                height: box,
                marginTop: `calc(-${LIMES_ART_TOP} * var(--limes-px))`,
                marginBottom: `calc(-${LIMES_ART_FOOT} * var(--limes-px))`
            }}
        >
            <button
                type="button"
                ref={setArt}
                aria-label={LIMES_TEXT.name}
                data-limes-sprite
                className="relative shrink-0 cursor-pointer select-none outline-none"
                style={{ width: box, height: box }}
                onPointerEnter={() => setHover(true)}
                onPointerLeave={() => setHover(false)}
                onFocus={() => setHover(true)}
                onBlur={() => setHover(false)}
                onClick={(e) => { e.stopPropagation(); if (!clickLimes()) toggleGuidebook(guidebookTopicFor(tip)); }}
            >
                <img
                    src={LIMES_SRC}
                    alt=""
                    draggable={false}
                    className="block pointer-events-none"
                    style={{ width: box, height: box, maxWidth: 'none', imageRendering: 'pixelated' }}
                />
            </button>
            {art && shown && <NavLimesBubble art={art} side={side} shown={shown} />}
        </div>
    );
}

/** Limes's bubble on the page's top layer, over his head (`navTipPlace`). */
function NavLimesBubble({ art, side, shown }) {
    const boxRef = useRef(null);
    const [place, setPlace] = useState(null);
    const sayKey = shown.kind === 'tip' ? shown.words : `${shown.talk.index}:${shown.talk.collapsed}:${shown.talk.lines[0]}`;
    useLayoutEffect(() => {
        const el = boxRef.current;
        if (!el) return undefined;
        const measure = () => {
            const r = art.getBoundingClientRect();
            const unit = r.height / LIMES_ART_PX;
            const head = { x: r.left + r.width / 2, half: r.width / 2, top: r.top + LIMES_ART_TOP * unit, bottom: r.bottom - LIMES_ART_FOOT * unit };
            const next = navTipPlace(head, el.offsetWidth, el.offsetHeight, window.innerWidth, window.innerHeight, side);
            setPlace(p => (p && p.left === next.left && p.top === next.top && p.above === next.above && p.tail === next.tail ? p : next));
        };
        measure();
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [art, side, sayKey]);
    if (typeof document === 'undefined') return null;
    const tail = !!place?.above;
    const tailLeft = `${place?.tail ?? 0}px`;
    const collapsed = shown.kind === 'step' && shown.talk.collapsed;
    return createPortal(
        <div
            ref={boxRef}
            role={shown.kind === 'tip' ? 'tooltip' : 'dialog'}
            data-nav-limes-bubble={shown.kind}
            className={`fixed left-0 top-0 z-(--z-tooltip) ${shown.kind === 'tip' ? 'pointer-events-none' : 'pointer-events-auto'}`}
            style={{
                width: collapsed ? 'max-content' : LIMES_BUBBLE_PX,
                transform: place ? `translate3d(${place.left}px, ${place.top}px, 0)` : 'translate3d(-9999px, -9999px, 0)'
            }}
        >
            {shown.kind === 'tip'
                ? (
                    <SpeechFrame tone={SPEECH_TONE.LIMES} tail={tail} tailLeft={tailLeft} data-limes-bubble="tip">
                        <span data-limes-words className="block ui-text-body font-bold leading-snug whitespace-normal">{shown.words}</span>
                    </SpeechFrame>
                )
                : <LimesBubble talk={shown.talk} tail={tail} tailLeft={tailLeft} />}
        </div>,
        document.body
    );
}
