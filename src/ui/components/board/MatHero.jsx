import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cn } from '../../utils/cn.js';
import { HERO_HIT_PX, HERO_BOX_PX } from './boardConstants.js';
import { useEntityDrag } from '../../dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE } from '../../dnd/dragConstants.js';
import { tokenSizeFor, TOKEN_SURFACE, boardScaleAt, PixelArt } from '../base/TokenSprite.jsx';
import { AnimatedHeroSprite } from './AnimatedHeroSprite.jsx';
import { walkerGlideAxes } from './walkerGlide.js';
import { devicePixelRatioNow, snapToDevice, walkerPlace } from '../../utils/devicePixel.js';
import { GREY_REST } from '../../utils/greys.js';

/** A limping hero: the rest grey, and a slower walk cycle. */
const LIMP_FRAME_MS = 250;
const ART_STYLE = Object.freeze({ pointerEvents: 'none' });
const LIMP_ART_STYLE = Object.freeze({ ...ART_STYLE, filter: GREY_REST });
import { resolveSpritePath, resolveAnimationPath } from '../../../utils/AssetManager.js';
import { isElementOpaqueAtPoint, onFigurePart } from '../../utils/alphaHitTest.js';
import { strongestOutline } from './spriteOutline.js';
import { useHeroLook } from './lookHere.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { useMatFit } from './MatFitContext.jsx';
import { isRealAttack } from './hitAnimations.js';
import { COMBAT_ATTACK_EVENT } from './TokenHitArt.jsx';
import { UI_EVENTS } from '../../../systems/core/engineEvents.js';
import { useDrawn } from '../../dev/perf/drawSwitches.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import * as HeroMotion from '../../../systems/board/HeroMotion.js';
import { useGameState } from '../../hooks/useGameState.js';
import { HERO_HP_EVENTS, movesHeroHp } from '../../hooks/heroHpEvents.js';
import { HealthBar } from './HealthBar.jsx';
import { heroBarPlace, fightBarShift } from './healthBar.js';
import { TokenNameBadge } from './TokenBadges.jsx';
import { barNameDrop, plateUnit } from './matMarks.js';
import { speechTailDrop } from './SpeechFrame.jsx';
import { HeroDragMarks, markMatPx } from './DragMarks.jsx';
import { flagStatusLine } from './flagText.js';
import { onPoll } from './frameClock.js';
import { areCommitsHeld, whenCommitsReleased } from '../../hooks/commitHold.js';

/**
 * A hero's health bar, just over their figure's head, the number above it. Reads the hero's HP
 * as a flat projection of primitives (the engine mutates `hp` in place), so it redraws only when
 * the number moves. In a fight its number grows away from the enemy (`outward`). `at` (the hero
 * box's corner, in mat units) places it in the fight layer instead (`FightBarHost`), and `apart`
 * (how far the hero stands from the enemy, mat units) moves it clear of the fight button.
 */
function HeroHealthBar({ heroId, artPx, u, outward, at = null, apart = null }) {
    const hp = useGameState(
        (state) => {
            const h = (state.heroes || []).find(x => x.id === heroId);
            return h ? { cur: h.hp?.current ?? 0, max: h.hp?.max ?? 100 } : null;
        },
        HERO_HP_EVENTS,
        (payload, event) => movesHeroHp(heroId, payload, event),
        { deps: [heroId] }
    );
    if (!hp || !(hp.max > 0)) return null;
    const bar = heroBarPlace(artPx, u);
    // Beside an enemy, out of the fight button's way.
    const place = apart == null ? bar : { ...bar, left: bar.left + Math.sign(outward) * fightBarShift(apart, u) };
    return (
        <HealthBar
            who="hero"
            of={heroId}
            cur={hp.cur}
            max={hp.max}
            u={u}
            outward={outward}
            style={at ? { ...place, left: at.left + place.left, top: at.top + place.top, pointerEvents: PLATE_POINTER } : place}
        />
    );
}

/** The line under a hovered hero's name is read again each second: a heal's clock, a change of work. */
const DOING_REFRESH_MS = 1000;

/**
 * What a hero is doing, under their name while the pointer rests on them: the hero bar's own line
 * ("Working: Oak Tree", "Healing 3m 12s", "Idle", `flagText.flagStatusLine`).
 * ⚠️ Mounted only while the hero is rested on; it redraws only when the words change.
 */
function HeroDoingLine({ heroId }) {
    const [line, setLine] = useState(() => flagStatusLine(heroId));
    useEffect(() => {
        setLine(flagStatusLine(heroId));
        return onPoll(() => setLine(flagStatusLine(heroId)), DOING_REFRESH_MS);
    }, [heroId]);
    if (!line) return null;
    return (
        <span
            data-hero-doing={heroId}
            className="ui-text-name gi-name-backing w-max shrink-0 whitespace-nowrap text-white leading-tight tracking-tight"
        >
            {line}
        </span>
    );
}

/** A bar in the fight layer takes the pointer as the fight's plate does (`FightBarHost`). */
const PLATE_POINTER = 'var(--plate-pointer, auto)';

/** Whether a press landed on this hero's own bar, wherever it is drawn. */
const onOwnBar = (target, heroId) => target?.closest?.('[data-health-bar="hero"]')?.getAttribute('data-health-of') === heroId;

/** How long a hero's bar stays up after their fight ends, in ms. */
export const HERO_BAR_LINGER_MS = 3000;

/** True while `fighting`, and for `HERO_BAR_LINGER_MS` after it stops. */
function useBarLinger(fighting) {
    const [linger, setLinger] = useState(false);
    useEffect(() => {
        if (fighting) { setLinger(true); return undefined; }
        const t = setTimeout(() => setLinger(false), HERO_BAR_LINGER_MS);
        return () => clearTimeout(t);
    }, [fighting]);
    return fighting || linger;
}

/**
 * When this hero's last real attack began (`performance.now()`), while `listening`: a fighting
 * hero idles and plays the attack row once per `combat_hero_attack`. The enemy's knockback is
 * timed from the same event (`TokenHitArt`), so the blow and the reaction meet on the strike
 * frame. A stunned attempt is not an attack: the hero stays idle.
 */
function useLastAttackAt(heroId, listening) {
    const [at, setAt] = useState(null);
    useEffect(() => {
        if (!listening || !heroId) return undefined;
        return EventBus.subscribe(COMBAT_ATTACK_EVENT, (p) => {
            if (p?.heroId !== heroId || !isRealAttack(p)) return;
            setAt(typeof performance !== 'undefined' ? performance.now() : Date.now());
        }, UI_LISTENER);
    }, [heroId, listening]);
    return listening ? at : null;
}

/**
 * A hero standing on the mat: working a Token, waiting by it, idle at a spot, or at home by the
 * Guild Hall. **Dragging the hero gives them an order**: the payload is `DRAG_KIND.FLAG`, as if
 * their flag were picked up, and the drop decides the order (`Orders.orderAt`). The hero stays
 * drawn where they are while carried. A hero with no task says so in a gold "Idle" bubble
 * (`HeroBubbleLayer`).
 */

/**
 * Where a hero's 64 × 128 box goes for a point, in mat units: centred on it. Null for no
 * point. `MatBoard.heroPlacement` is this.
 */
export function heroBoxAt(point) {
    if (!point || point.x == null || point.y == null) return null;
    return { left: point.x - HERO_HIT_PX / 2, top: point.y - HERO_BOX_PX / 2 };
}

/**
 * Where a hero's box is drawn for box corner `at` (mat units): on whole device pixels at
 * `pxPerUnit` device px a mat unit (`walkerPlace`). Null for no corner.
 */
function drawnBox(at, pxPerUnit) {
    if (!at) return null;
    return { left: snapToDevice(at.left, pxPerUnit), top: snapToDevice(at.top, pxPerUnit) };
}

/**
 * A walking hero's box follows the engine without React, as a walking enemy's do
 * (`MatToken.useWalkerFollow`). While `on`, each `HEROES_WALKED` writes the hero's current box
 * corner straight into its `transform` and `translate` (what the render would write, on whole
 * device pixels), with the glide for that step (`walkerGlideAxes`: whole device pixels at
 * `pxPerUnit` on each axis, or none while `still`). Any render writes the same live point and the
 * same glide (returned here), so React and this never disagree.
 */
function useHeroFollow({ on, heroId, pxPerUnit, still, boxRef, left, top }) {
    const live = useRef(null);
    live.current = { pxPerUnit, still };
    // Where the box was last sent (as drawn), and the glide it carries for that step.
    const sentTo = useRef(null);
    const glide = useRef(null);
    // What the steps last wrote since the last render: an equal write is skipped (each is a CSS
    // parse and a restyle inside the tick). Forgotten on every render, which writes the box itself.
    const written = useRef({ transition: null, transform: null, translate: null });
    // A layout effect, so it is listening from the commit on, and it catches up at once on any
    // step taken between the render and now.
    useLayoutEffect(() => {
        if (!on) return undefined;
        let stopWaiting = null;
        const follow = () => {
            // ⚠️ Minimised (`commitHold.js`), a glide is a CSS transition the page draws in every frame
            // for nobody: nothing is written until the window is back, then the place, without a glide.
            if (areCommitsHeld()) {
                stopWaiting ??= whenCommitsReleased(() => {
                    stopWaiting = null;
                    sentTo.current = null;
                    follow();
                });
                return;
            }
            const unit = live.current.pxPerUnit;
            const at = drawnBox(heroBoxAt(HeroMotion.bodyView(heroId)), unit);
            const el = boxRef.current;
            if (!at || !el) return;
            const from = sentTo.current;
            const transition = live.current.still || !from ? 'none' : walkerGlideAxes(at.left - from.left, at.top - from.top, unit);
            sentTo.current = at;
            glide.current = transition;
            const place = walkerPlace(at.left, at.top, unit);
            const last = written.current;
            if (transition !== last.transition) { el.style.transition = transition; last.transition = transition; }
            if (place.transform !== last.transform) { el.style.transform = place.transform; last.transform = place.transform; }
            if (place.translate !== last.translate) { el.style.translate = place.translate; last.translate = place.translate; }
        };
        follow();
        const unsubscribe = EventBus.subscribe(BOARD_EVENTS.HEROES_WALKED, follow, UI_LISTENER);
        return () => {
            unsubscribe();
            stopWaiting?.();
            glide.current = null;
        };
    }, [on, heroId, boxRef]);
    // After the effect above, so a walk's first step glides from where the box stood.
    useLayoutEffect(() => {
        sentTo.current = drawnBox({ left, top }, live.current.pxPerUnit);
        written.current.transition = null;
        written.current.transform = null;
        written.current.translate = null;
    });
    if (!on) return null;
    if (glide.current != null) return glide.current;
    const from = sentTo.current;
    const to = drawnBox({ left, top }, pxPerUnit);
    return still || !from ? 'none' : walkerGlideAxes(to.left - from.left, to.top - from.top, pxPerUnit);
}

/**
 * ⚠️ Two components on purpose. dnd-kit re-renders every component holding a drag hook at each
 * drag start, end and change of target; the hook lives in this thin shell, and the figure
 * (`MatHeroBody`) is memoised on what it draws, so a drag elsewhere does not redraw it.
 */
export const MatHero = memo(function MatHero(props) {
    const { heroId, name } = props;
    const drag = useEntityDrag({
        id: `hero-${heroId}`,
        kind: DRAG_KIND.FLAG,
        payload: { heroId, name, from: { hero: true } },
        sourceSurface: DND_SURFACE.BOARD
    });
    return (
        <MatHeroBody
            {...props}
            dragRef={drag.setNodeRef}
            dragProps={drag.handleProps}
        />
    );
});

const MatHeroBody = memo(function MatHeroBody({
    heroId,
    name,
    sprite,
    left,
    top,
    z,
    outline: givenOutline = null,
    animationState = 'idle',
    moving = false,
    facing = 1,
    limp = false,
    fighting = false,
    hurt = false,
    rested = false,
    plated = false,
    fightBarHost = null,
    fightApart = null,
    found = null,
    dragRef,
    dragProps
}) {

    const animArt = sprite ? resolveAnimationPath(sprite) : null;
    const staticArt = sprite ? resolveSpritePath(sprite) : null;
    // A hovered banner about this hero (or its pulse) puts "look here" over the board's outline.
    const look = useHeroLook(heroId);
    const outline = strongestOutline(look && 'look', givenOutline);
    // A bar drawn in the fight layer is no part of the figure's box, but a press on it is the hero's.
    const opaque = (e) => !e.currentTarget || onFigurePart(e.currentTarget, e.target) || onOwnBar(e.target, heroId)
        || isElementOpaqueAtPoint(e.currentTarget, e.clientX, e.clientY);
    
    const fit = useMatFit();
    const artScale = boardScaleAt(fit);
    const artPx = tokenSizeFor(TOKEN_SURFACE.BOARD, 1, artScale);

    // Walking is the engine's: `HeroMotion` moves the hero ten times a second and says whether
    // they are moving and which way they face. The screen glides for exactly one tick between
    // those steps, a screen pixel a jump, so the walk looks continuous.
    const isWalking = moving;
    const walkDrawn = useDrawn('walkDraw');
    const barsDrawn = useDrawn('bubbles');
    // Only when it says something: below full health, fighting (and a moment after), or once the
    // pointer rests on the hero (`useHoverRest`).
    const barShown = useBarLinger(fighting) || hurt || rested;
    const facingLeft = facing < 0;

    // A moving hero is handed no point (so their steps do not redraw the mat). Read it live,
    // and let each step move the box directly.
    const followsItself = left == null || top == null;
    const live = followsItself ? heroBoxAt(HeroMotion.bodyView(heroId)) : null;
    const boxLeft = live ? live.left : (left ?? 0);
    const boxTop = live ? live.top : (top ?? 0);
    const boxRef = useRef(null);
    const setBoxRef = useCallback((el) => { boxRef.current = el; dragRef?.(el); }, [dragRef]);
    const pxPerUnit = fit * devicePixelRatioNow();
    const walkGlide = useHeroFollow({
        on: followsItself,
        heroId,
        pxPerUnit,
        still: !walkDrawn,
        boxRef,
        left: boxLeft,
        top: boxTop
    });
    const drawn = drawnBox({ left: boxLeft, top: boxTop }, pxPerUnit);
    const place = walkerPlace(drawn.left, drawn.top, pxPerUnit);

    // In a fight, standing still, the bar draws in the fight layer over the loot; walking, it stays
    // on the figure. Decided in the same render as the fight, so it never shows twice.
    const barAway = !!fightBarHost && !followsItself;

    const activeAnimation = isWalking ? 'walk' : animationState;
    const attackAt = useLastAttackAt(heroId, activeAnimation === 'combat');

    return (
        <button
            ref={setBoxRef}
            {...dragProps}
            type="button"
            data-alpha-test="true"
            data-alpha-flip={facingLeft ? 'x' : undefined}
            data-board-hero={heroId}
            data-hero-limp={limp ? 'true' : undefined}
            data-outline={outline || undefined}
            data-look-pulse={look === 'pulse' ? 'true' : undefined}
            data-find={found || undefined}
            aria-label={name || 'Hero'}
            // A right-click on a drawn pixel opens the hero's drawer; through a see-through one it
            // goes on to the mat, to whatever is under it.
            onContextMenu={(e) => {
                if (!opaque(e)) return;
                e.preventDefault();
                e.stopPropagation();
                EventBus.publish(UI_EVENTS.INSPECT_HERO, { heroId });
            }}
            // A walker moves by `transform` and `translate` (across and down, `walkerPlace`): a step
            // costs no layout and the ground under the hero is not redrawn. Always this style,
            // walking or not, so a box switching from left/top to a transform would not slide in
            // from the mat corner. On whole device pixels: see `utils/devicePixel.js`.
            // ⚠️ `will-change: contents`, as an enemy's boxes: the glide and everything in the box
            // (the limp filter's fade, a flash) run on the main thread. On the compositor the
            // walking hero is drawn resampled, and everything drawn over it on layers of their
            // own. So it glides in whole device pixels (`walkerGlideAxes`), or the main thread
            // repaints on every frame of every step. Never `will-change: transform`: that measured
            // 3× slower.
            style={{
                left: 0,
                top: 0,
                transform: place.transform,
                translate: place.translate,
                width: HERO_HIT_PX,
                height: HERO_BOX_PX,
                zIndex: z,
                willChange: 'contents',
                transition: isWalking && walkDrawn ? (walkGlide ?? 'none') : 'none'
            }}
            className={cn(
                'absolute p-0 m-0 bg-transparent border-0 outline-none',
                'pointer-events-auto cursor-grab active:cursor-grabbing'
            )}
        >
            {(animArt || staticArt) && (
                <div
                    className="w-full h-full flex items-center justify-center transition-[filter] duration-150"
                    // The art is wider than the hero's box and takes no pointer: a press beside
                    // the figure reaches the flag or Token behind it.
                    style={limp ? LIMP_ART_STYLE : ART_STYLE}
                >
                    {animArt ? (
                        <AnimatedHeroSprite
                            src={animArt}
                            heroId={heroId}
                            alt={name || 'Hero'}
                            size={artPx}
                            animationState={activeAnimation}
                            attackAt={attackAt}
                            facingLeft={facingLeft}
                            frameMs={limp ? LIMP_FRAME_MS : undefined}
                            outline={outline}
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                        />
                    ) : (
                        // ⚠️ The flip has no transition: one squeezed the art through every width
                        // in between, resampled soft.
                        <PixelArt
                            src={staticArt}
                            alt={name || 'Hero'}
                            size={artPx}
                            outline={outline}
                            className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                            style={{ transform: facingLeft ? 'scaleX(-1)' : 'none' }}
                        />
                    )}
                </div>
            )}
            {barShown && barsDrawn && !barAway && (
                // Facing their enemy, so their number grows the other way.
                <HeroHealthBar heroId={heroId} artPx={artPx} u={plateUnit(fit || 1)} outward={fighting ? (facingLeft ? 1 : -1) : 0} />
            )}
            {barShown && barsDrawn && barAway && createPortal(
                <HeroHealthBar
                    heroId={heroId}
                    artPx={artPx}
                    u={plateUnit(fit || 1)}
                    outward={facingLeft ? 1 : -1}
                    at={drawn}
                    apart={fightApart}
                />,
                fightBarHost
            )}
            {/* While this hero is carried over a Token, their one bubble of marks over the head. */}
            <HeroDragMarks
                heroId={heroId}
                size={markMatPx(fit)}
                u={plateUnit(fit || 1)}
                className="absolute"
                style={{ left: HERO_HIT_PX / 2, bottom: HERO_BOX_PX - (HERO_BOX_PX - artPx) / 2 + speechTailDrop(plateUnit(fit || 1)), transform: 'translateX(-50%)' }}
            />
            {/* Under the feet: the art reaches past the hero's box by half their difference. */}
            <TokenNameBadge name={name} shown={rested} below offset={(artPx - HERO_BOX_PX) / 2 + (plated ? barNameDrop(fit) : 0)}>
                {rested && <HeroDoingLine heroId={heroId} />}
            </TokenNameBadge>
        </button>
    );
});
