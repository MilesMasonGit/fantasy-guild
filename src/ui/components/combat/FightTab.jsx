import { memo, useCallback, useRef, useSyncExternalStore } from 'react';
import { PixelFrame, FRAME_KIND } from '../base/PixelFrame.jsx';
import { CloseX, CLOSE_X_PX } from '../base/CloseX.jsx';
import { VitalBar } from '../base/VitalBar.jsx';
import { TokenSprite, TOKEN_SURFACE, tokenSizeFor } from '../base/TokenSprite.jsx';
import * as HeroManager from '../../../systems/hero/HeroManager.js';
import { fightsOf, subscribeFights } from './fightWatch.js';
import { heroArt } from './fightView.js';
import { resultWord } from './FightPanel.jsx';
import { GLYPH_COLOUR } from './combatGlyphs.js';
import { Splash, useLanded } from './Splash.jsx';
import {
    restoreFightPanel, closeFightPanel, moveFightTab, useFightWindows, fightTabs, tabPlaced
} from './fightPanelStore.js';
import { t } from '../../../i18n/index.js';

/**
 * A minimized fight window, the minimized pane (owner's pick D, "faces and bars", 2026-11-05;
 * movable with maximize and close, 2026-11-30): a title bar with both names, maximize and close;
 * the hero's face, both health bars with their numbers, the enemy's face, each face with what
 * lands on it splashed over it; how the last fight ended over the whole pane between fights.
 * Dragged anywhere over the mat, where it stays; clicked, or maximized, it opens the window again
 * where it was. Closing it only puts the pane away: the fight goes on.
 * ⚠️ A tab costs as little as it can: it reads only the fight's record, never the engine, and draws
 * again only when a name, a health or the result changes, or a hit lands while it is fought.
 */

/** The face boxes and the bars, in screen px. */
const FACE_PX = 44;
const TAB_BAR_W = 70;
const TAB_BAR_H = 14;
/** How far the pointer goes before a press on the pane is a drag, not a click. */
const DRAG_START_PX = 4;

/** What a tab shows of a hero's fights, as one string: equal strings, nothing to draw. */
export function tabKey(fights) {
    const r = fights?.current || fights?.last;
    if (!r) return '';
    return [
        r.heroName, r.enemyName, r.typeId ?? '', r.hp.hero.cur, r.hp.hero.max, r.hp.enemy.cur, r.hp.enemy.max,
        fights.current ? '' : (r.outcome ?? ''), fights.current ? 'live' : ''
    ].join('\u0001');
}

function readKey(key) {
    if (!key) return null;
    const [heroName, enemyName, typeId, hc, hm, ec, em, outcome, live] = key.split('\u0001');
    return { heroName, enemyName, typeId: typeId || null, hero: { cur: +hc, max: +hm }, enemy: { cur: +ec, max: +em }, outcome: outcome || null, live: live === 'live' };
}

/** A face: the art at 1×, cropped to its head and shoulders. */
const Face = ({ children }) => (
    <span className="relative block shrink-0 overflow-hidden" style={{ width: FACE_PX, height: FACE_PX, background: '#241a12' }}>
        {children}
    </span>
);

/**
 * A face with what lands on its fighter splashed over its middle, its steps and drops at the kit's
 * 2× (at the faces' 1× a drop is a speck against the number).
 */
const FaceWithSplash = ({ m, children }) => (
    <span className="relative block shrink-0" style={{ width: FACE_PX, height: FACE_PX }}>
        <Face>{children}</Face>
        <Splash m={m} cx={FACE_PX / 2} cy={FACE_PX / 2} unit={2} small />
    </span>
);

/** The maximize button, the close X's size: a gold window outline with a thick top, drawn in code. */
export const MaximizeButton = ({ onClick, label = t('fight.window.maximize'), ...rest }) => (
    <button
        type="button"
        aria-label={label}
        data-tip={label}
        onClick={onClick}
        className="ui-icon-button shrink-0 relative p-0 bg-transparent border-0 cursor-pointer"
        style={{ width: CLOSE_X_PX, height: CLOSE_X_PX }}
        {...rest}
    >
        <span
            aria-hidden="true"
            className="absolute"
            style={{
                left: 8, right: 8, top: 8, bottom: 8,
                border: `2px solid ${GLYPH_COLOUR.gold}`, borderTopWidth: 4,
                boxShadow: '0 0 0 2px #000, inset 0 0 0 2px #000'
            }}
        />
    </button>
);

/** How the last fight ended, over the whole pane: Won, Lost or Fled in its colour on a dark band. */
const TabResult = ({ outcome }) => {
    const result = resultWord(outcome);
    if (!result) return null;
    return (
        <span className="absolute inset-0 flex items-center justify-center pointer-events-none" data-fight-tab-result={outcome}>
            <span className="gi-fight-result w-full flex justify-center py-1" style={{ background: 'rgba(10, 8, 6, 0.72)' }}>
                <span className="ui-text-title ui-text-outline-2 font-bold tracking-wide" style={{ color: result.colour }}>{result.text}</span>
            </span>
        </span>
    );
};

/**
 * The drag of a minimized pane: from a press anywhere on it but its buttons, past a few pixels,
 * it follows the pointer in whole pixels inside the mat's room (`[data-fight-tab-layer]`) and is
 * put there on release (`moveFightTab`). A press that never moves stays a click.
 */
function useTabDrag(heroId) {
    const ref = useRef(null);
    const dragged = useRef(false);
    const onPointerDown = useCallback((e) => {
        const el = ref.current;
        if (!el || e.button > 0 || e.target.closest?.('[data-fight-tab-maximize], [data-fight-tab-close]')) return;
        const layer = el.closest('[data-fight-tab-layer]');
        if (!layer) return;
        dragged.current = false;
        const box = el.getBoundingClientRect();
        const room = layer.getBoundingClientRect();
        const start = { px: e.clientX, py: e.clientY, x: box.left - room.left, y: box.top - room.top };
        const maxX = Math.max(0, room.width - box.width);
        const maxY = Math.max(0, room.height - box.height);
        let at = { x: start.x, y: start.y };
        const move = (ev) => {
            const dx = ev.clientX - start.px;
            const dy = ev.clientY - start.py;
            if (!dragged.current && Math.hypot(dx, dy) < DRAG_START_PX) return;
            dragged.current = true;
            at = {
                x: Math.round(Math.max(0, Math.min(maxX, start.x + dx))),
                y: Math.round(Math.max(0, Math.min(maxY, start.y + dy)))
            };
            el.style.transform = `translate(${Math.round(at.x - start.x)}px, ${Math.round(at.y - start.y)}px)`;
        };
        const up = () => {
            document.removeEventListener('pointermove', move);
            document.removeEventListener('pointerup', up);
            document.removeEventListener('pointercancel', up);
            el.style.transform = '';
            if (dragged.current) moveFightTab(heroId, at.x, at.y);
        };
        document.addEventListener('pointermove', move);
        document.addEventListener('pointerup', up);
        document.addEventListener('pointercancel', up);
    }, [heroId]);
    return { ref, dragged, onPointerDown };
}

export const FightTab = memo(function FightTab({ heroId }) {
    const key = useSyncExternalStore(
        (fn) => subscribeFights(heroId, fn),
        () => tabKey(fightsOf(heroId)),
        () => tabKey(fightsOf(heroId))
    );
    const tab = readKey(key);
    const landed = useLanded(heroId, !!tab?.live);
    const drag = useTabDrag(heroId);
    if (!tab) return null;
    const sprite = HeroManager.getHero(heroId)?.spriteId || null;
    return (
        <FightTabView
            heroId={heroId}
            tab={tab}
            still={heroArt(sprite).still}
            landed={landed}
            rootRef={drag.ref}
            onPointerDown={drag.onPointerDown}
            onOpen={() => { if (!drag.dragged.current) restoreFightPanel(heroId); }}
            onMaximize={() => restoreFightPanel(heroId)}
            onClose={() => closeFightPanel(heroId)}
        />
    );
});

/**
 * The tab as drawn from what it shows: `tab` is `{ heroName, enemyName, typeId, hero: {cur, max},
 * enemy: {cur, max}, outcome }`, `still` the hero's picture, `landed` what is splashed on each
 * face (`useLanded`).
 */
export const FightTabView = ({ heroId, tab, still, landed = null, rootRef = null, onPointerDown = null, onOpen, onMaximize = onOpen, onClose = null }) => {
    const enemyPx = tab.typeId ? tokenSizeFor(TOKEN_SURFACE.INSPECT, tab.typeId) : 64;
    const label = `${t('fight.panel.title', { hero: tab.heroName, enemy: tab.enemyName })}: ${t('fight.window.restore')}`;
    return (
        <div
            ref={rootRef}
            data-fight-tab={heroId}
            className="relative block pointer-events-auto select-none"
            style={{ touchAction: 'none', cursor: onPointerDown ? 'move' : undefined }}
            onPointerDown={onPointerDown || undefined}
        >
            <PixelFrame kind={FRAME_KIND.CHAMFER}>
                <div className="flex flex-col gap-1">
                    <div className="flex items-center gap-1 pl-0.5" data-fight-tab-titlebar>
                        <span className="min-w-0 ui-text-small font-bold leading-none whitespace-nowrap overflow-hidden text-white">
                            <span data-fight-tab-hero>{tab.heroName}</span>
                            {' '}<span className="text-gi-muted">{t('fight.panel.versus')}</span>{' '}
                            <span data-fight-tab-enemy>{tab.enemyName}</span>
                        </span>
                        <span className="flex-1" />
                        <MaximizeButton onClick={onMaximize} data-fight-tab-maximize={heroId} />
                        {onClose && <CloseX onClick={onClose} data-fight-tab-close={heroId} />}
                    </div>
                    <button
                        type="button"
                        data-fight-tab-open={heroId}
                        aria-label={label}
                        data-tip={label}
                        onClick={onOpen}
                        className="flex items-center gap-1.5 p-0 m-0 border-0 bg-transparent text-left"
                        style={{ cursor: 'inherit' }}
                    >
                        <FaceWithSplash m={landed?.hero ?? null}>
                            {still && <img src={still} alt="" draggable={false} className="absolute" style={{ left: -10, top: -6, width: 64, height: 64, maxWidth: 'none', imageRendering: 'pixelated' }} />}
                        </FaceWithSplash>
                        <span className="flex items-center gap-1.5 px-0.5">
                            <VitalBar data-fight-tab-hp="hero" value={tab.hero.cur} max={tab.hero.max} height={TAB_BAR_H} style={{ width: TAB_BAR_W }} />
                            <VitalBar data-fight-tab-hp="enemy" value={tab.enemy.cur} max={tab.enemy.max} height={TAB_BAR_H} style={{ width: TAB_BAR_W }} />
                        </span>
                        <FaceWithSplash m={landed?.enemy ?? null}>
                            {tab.typeId && (
                                <TokenSprite
                                    typeId={tab.typeId}
                                    surface={TOKEN_SURFACE.INSPECT}
                                    className="absolute"
                                    style={{ left: Math.round((FACE_PX - enemyPx) / 2), top: -6 }}
                                />
                            )}
                        </FaceWithSplash>
                    </button>
                </div>
            </PixelFrame>
            <TabResult outcome={tab.outcome} />
        </div>
    );
};

/**
 * The minimized panes, over the mat's room: those never dragged in a strip above the hero bar from
 * the mat's left edge, the latest at the end (more than fit wrap upward); each one dragged where it
 * was put. Only a window the player minimized has a pane here.
 */
export const FightTabStrip = () => {
    const tabs = fightTabs(useFightWindows());
    if (tabs.length === 0) return null;
    const inStrip = tabs.filter(w => !tabPlaced(w));
    const placed = tabs.filter(tabPlaced);
    return (
        <div data-fight-tab-layer className="absolute inset-0 pointer-events-none">
            {inStrip.length > 0 && (
                <div
                    data-fight-tabs
                    className="absolute left-2 right-2 bottom-2 flex flex-wrap-reverse items-end gap-2 pointer-events-none"
                >
                    {inStrip.map(w => <FightTab key={w.heroId} heroId={w.heroId} />)}
                </div>
            )}
            {placed.map(w => (
                <div key={w.heroId} data-fight-tab-placed={w.heroId} className="absolute" style={{ left: w.tabX, top: w.tabY }}>
                    <FightTab heroId={w.heroId} />
                </div>
            ))}
        </div>
    );
};
