import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { cn } from '../../utils/cn.js';
import { useGameState } from '../../hooks/useGameState.js';
import { HERO_HP_EVENTS, movesHeroHp } from '../../hooks/heroHpEvents.js';
import * as EquipmentManager from '../../../systems/equipment/EquipmentManager.js';
import { useEntityDrag, useEntityDrop, useActiveDrag, mergeRefs } from '../../dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE, rosterFlagPayload, isRosterFlag } from '../../dnd/dragConstants.js';
import { resolveSpritePath, resolveAnimationPath } from '../../../utils/AssetManager.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { AnimatedHeroSprite } from '../board/AnimatedHeroSprite.jsx';
import { PixelArt } from '../base/TokenSprite.jsx';
import { rosterStateOf, rosterAlertOf, rosterBubbleOf } from '../board/flagText.js';
import { setRosterHover } from '../board/orderLit.js';
import { VitalBar } from '../base/VitalBar.jsx';
import { useDragSettleHover } from './useDragSettleHover.js';
import { equipOrAnnounce } from './dockEquip.js';
import { useHeroBarBubbles, useHeroBubbleOpen, openHeroBubble, clearHeroBubbles, barBubbleText, BAR_BUBBLE_FADE_MS } from './heroBarBubbles.js';
import * as Banners from '../../../systems/notifications/banners.js';
import { useEquipBubble, EQUIP_BUBBLE_FADE_MS } from './equipBubbles.js';
import { BubbleText } from '../board/BubbleText.jsx';
import { SpeechFrame } from '../board/SpeechFrame.jsx';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { SPEECH_TONE } from '../board/speechTone.js';
import { hpToneName, healthFraction } from '../board/healthBar.js';
import {
    DOCK_STRIP_PX, DOCK_LABEL_GAP_PX, DOCK_LABEL_PX, DOCK_NAME_TEXT_CLASS, DOCK_HP_BAR_PX, DOCK_HP_BAR_HEIGHT_PX,
    dockArtOffset, hpPercent
} from './dockHeroView.js';
import { ENGINE_EVENTS, UI_EVENTS } from '../../../systems/core/engineEvents.js';
import { HeroBarMark } from '../board/DragMarks.jsx';
import { onPoll } from '../board/frameClock.js';
import { isSummoned } from '../../../systems/hero/summoned.js';
import { t } from '../../../i18n/index.js';

/**
 * One hero standing on the roster.
 * The idle sprite the mat uses (`AnimatedHeroSprite`), at the mat's art size, cut off at the
 * waist by the strip's bottom edge. The name and HP bar sit above the head at the same height for
 * every hero; the art lifts on hover. No flag and no alert mark: what they are doing is a speech
 * bubble while hovered, in the tone of what it says (`rosterBubbleOf`: gold for waiting or idle, red
 * for what only the player can clear);
 * what an equip drop did is one for about three seconds (`equipBubbles.js`).
 * The sprite writes its frames straight to the element (the shared sprite clock), so an idle
 * frame re-renders nothing: not this figure, and not the slot, whose reorder animation would
 * measure its layout again.
 * A click or a right-click opens their Hero drawer. Hovering outlines them and lights their job;
 * dragging the figure carries their flag, as dragging a hero on the mat does: dropped on the mat it
 * gives an order, dropped on another roster hero it reorders. Drop an item to equip.
 * ⚠️ Two components on purpose. dnd-kit re-renders every component holding a drag hook at each
 * drag start, end and change of target. The hooks live in this thin shell, which works out the
 * few things the figure draws from a drag (lifted, a drop cue, held); the figure itself
 * (`DockHeroFigureBody`) is memoised on those, so a drag elsewhere does not redraw it.
 */
export const DockHeroFigure = memo(function DockHeroFigure(props) {
    const { heroId, index = null, heroIds = [], onReorder } = props;
    const { isDragging: globalDragging } = useActiveDrag();
    // No hover lift while a drop is settling (the reorder animation).
    const { isHovered, settling: isDragSettling, onHoverChange } = useDragSettleHover(globalDragging);

    const hero = useDockHero(heroId);
    const justDroppedRef = useRef(false);

    const drag = useEntityDrag({
        id: `dock-hero-${heroId}`,
        sourceSurface: DND_SURFACE.DRAWER,
        kind: DRAG_KIND.FLAG,
        payload: rosterFlagPayload(heroId, hero?.name)
    });

    const drop = useEntityDrop({
        id: `dock-hero-drop-${heroId}`,
        surface: DND_SURFACE.DRAWER,
        // An item equips (never on a Summoned worker, who wears nothing), another roster hero reorders.
        accepts: p => (p.kind === DRAG_KIND.ITEM && p.fromHeroId !== heroId && hero?.charges == null)
            || (isRosterFlag(p) && p.heroId !== heroId),
        onDrop: p => {
            if (p.kind === DRAG_KIND.ITEM && p.itemId) {
                if (!equipOrAnnounce(EquipmentManager, heroId, p.itemId, null, p)) return false;
                justDroppedRef.current = true;
                setTimeout(() => { justDroppedRef.current = false; }, 250);
                // An item handed over from another hero's grid keeps the panel on that hero (owner, 2026-11-10).
                if (p.fromHeroId == null) EventBus.publish(UI_EVENTS.INSPECT_HERO, { heroId, afterDrop: true });
            } else if (isRosterFlag(p) && p.heroId && p.heroId !== heroId) {
                onReorder?.(p.heroId, heroId);
            }
        }
    });
    const nodeRef = useMemo(() => mergeRefs(drag.setNodeRef, drop.setNodeRef), [drag.setNodeRef, drop.setNodeRef]);

    const carried = drop.activePayload;
    const itemCue = drop.valid && globalDragging && carried?.kind === DRAG_KIND.ITEM;
    const heroCue = drop.valid && globalDragging && isRosterFlag(carried);
    const sourceIndex = heroCue ? heroIds.indexOf(carried.heroId) : -1;
    const targetIndex = index ?? heroIds.indexOf(heroId);
    const insertAfter = sourceIndex !== -1 && targetIndex !== -1 && sourceIndex < targetIndex;
    const lifted = isHovered && !globalDragging && !isDragSettling && !drag.isDragging;

    if (!hero) return null;
    return (
        <DockHeroFigureBody
            heroId={heroId}
            artPx={props.artPx}
            isSelected={props.isSelected}
            onOpen={props.onOpen}
            hero={hero}
            lifted={lifted}
            held={drag.isDragging}
            itemCue={itemCue}
            heroCue={heroCue}
            insertAfter={insertAfter}
            nodeRef={nodeRef}
            handleProps={drag.handleProps}
            droppableProps={drop.droppableProps}
            onHoverChange={onHoverChange}
            justDroppedRef={justDroppedRef}
        />
    );
});

/**
 * Flat projection per the useGameState selector contract: `hp` is rebuilt fresh from primitives
 * each evaluation, never the store's own nested object, so an in-place HP mutation is actually
 * seen as a change. `charges` is a Summoned worker's charges left, null for a hero.
 */
function useDockHero(heroId) {
    return useGameState(
        state => {
            const h = (state.heroes || []).find(x => x.id === heroId);
            return h ? {
                name: h.name,
                spriteId: h.spriteId,
                icon: h.icon,
                heroSprite: h.heroSprite,
                status: h.status,
                hp: { current: h.hp?.current ?? 0, max: h.hp?.max ?? 100 },
                charges: isSummoned(h) ? Math.max(0, Number(h.summon.charges) || 0) : null
            } : null;
        },
        [...HERO_HP_EVENTS, ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED],
        (payload, event) => movesHeroHp(heroId, payload, event),
        { deps: [heroId] }
    );
}

const DockHeroFigureBody = memo(function DockHeroFigureBody({
    heroId,
    hero,
    artPx = 128,
    isSelected = false,
    onOpen,
    lifted = false,
    held = false,
    itemCue = false,
    heroCue = false,
    insertAfter = false,
    nodeRef,
    handleProps,
    droppableProps,
    onHoverChange,
    justDroppedRef
}) {
    // `HERO_MOVED` announces every order, claim and defeat, `HEROES_WALKED` a hero arriving,
    // `HEROES_UPDATED` a wound healing, `ALERT_CHANGED` a Token sticking under its hero,
    // `TOOL_NEEDED` a flag finding on its next look (no other event says so) that the tool is gone.
    const roster = useGameState(
        () => ({ state: rosterStateOf(heroId), alert: rosterAlertOf(heroId) }),
        [
            BOARD_EVENTS.HERO_MOVED, BOARD_EVENTS.HEROES_WALKED, BOARD_EVENTS.TILE_CHANGED, BOARD_EVENTS.ALERT_CHANGED,
            BOARD_EVENTS.GROWTH_ALERT_CHANGED, BOARD_EVENTS.TOOL_NEEDED, ENGINE_EVENTS.HEROES_UPDATED, ENGINE_EVENTS.GAME_RESET
        ],
        null,
        { deps: [heroId] }
    ) || { state: 'idle', alert: null };

    const bubbles = useHeroBarBubbles(heroId);
    const equipSaid = useEquipBubble(heroId);

    const isWounded = hero.status === 'wounded';
    const hp = Math.max(0, Math.round(hero.hp?.current ?? 0));
    const hpMax = Math.max(1, hero.hp?.max ?? 100);
    const pct = hpPercent(hero.hp);
    const tone = hpToneName(healthFraction(hp, hpMax));

    const offset = dockArtOffset(artPx, { hovered: lifted });

    const sprite = hero.spriteId || null;
    const animArt = sprite ? resolveAnimationPath(sprite) : null;
    const staticArt = animArt ? null : resolveSpritePath(sprite || hero.icon || 'hn_recruit_por');

    // The sprite frame's top edge sits half the art above the strip's bottom; the labels sit
    // just above that, whatever the art is doing.
    const labelBottom = artPx / 2 + DOCK_LABEL_GAP_PX;

    return (
        <div
            ref={nodeRef}
            {...handleProps}
            {...droppableProps}
            data-dock-hero={heroId}
            data-dock-state={roster.state}
            data-dock-alert={roster.alert || undefined}
            data-dock-hover={lifted ? 'true' : 'false'}
            data-dock-selected={isSelected ? 'true' : undefined}
            data-dock-wounded={isWounded ? 'true' : undefined}
            data-dock-art-offset={offset}
            onClick={() => {
                if (justDroppedRef.current) return;
                onOpen?.(heroId);
            }}
            onContextMenu={(e) => {
                e.preventDefault();
                onOpen?.(heroId);
            }}
            onMouseEnter={() => { onHoverChange(true); setRosterHover(heroId); }}
            onMouseLeave={() => { onHoverChange(false); setRosterHover(null); }}
            style={{
                height: DOCK_STRIP_PX,
                width: '100%'
            }}
            className={cn(
                'relative select-none cursor-pointer active:cursor-grabbing',
                lifted ? 'z-50' : 'z-40',
                held && 'opacity-30'
            )}
        >
            {/* Reorder cue: a gold line on the side the dragged hero lands. */}
            {heroCue && (
                <div
                    data-dock-reorder-cue={insertAfter ? 'after' : 'before'}
                    className={cn(
                        'absolute top-0 bottom-0 w-1 z-50 pointer-events-none bg-gi-gold',
                        insertAfter ? '-right-0.5' : '-left-0.5'
                    )}
                />
            )}

            {/* Item drop cue: a flat tint with a hard white outline in the strip under the hero. */}
            {itemCue && (
                <div data-dock-drop-cue className="absolute inset-x-1 inset-y-0 bg-gi-primary/20 outline-2 outline-solid -outline-offset-2 outline-[var(--color-ui-white)] pointer-events-none" />
            )}

            {/**
             * The art window: bottom-anchored on the strip's edge and one art tall, clipping
             * everything below the edge (the lower body). Its empty top half is room to lift
             * into; it never takes the pointer, so the mat above stays clickable.
             */}
            <div
                className="absolute bottom-0 left-1/2 -translate-x-1/2 overflow-hidden pointer-events-none"
                style={{ width: artPx, height: artPx }}
            >
                <div
                    data-dock-art
                    className="absolute left-0 transition-[transform,filter] duration-200 ease-out"
                    style={{
                        top: artPx / 2,
                        width: artPx,
                        height: artPx,
                        transform: `translateY(${offset}px)`
                    }}
                >
                    {animArt ? (
                        <AnimatedHeroSprite
                            src={animArt}
                            heroId={heroId}
                            alt={hero.name || 'Hero'}
                            size={artPx}
                            animationState="idle"
                        />
                    ) : staticArt ? (
                        <PixelArt
                            src={staticArt.startsWith('/') ? staticArt : `/${staticArt}`}
                            alt={hero.name || 'Hero'}
                            size={artPx}
                        />
                    ) : null}
                </div>
            </div>

            {/* Name and HP bar: one height for every hero. */}
            <div
                data-dock-label
                className="absolute inset-x-0 flex flex-col items-center gap-0.5 pointer-events-none"
                style={{ bottom: labelBottom }}
            >
                <span
                    data-dock-name={heroId}
                    className={cn(
                        'max-w-full truncate px-1 font-bold leading-none tracking-wide',
                        DOCK_NAME_TEXT_CLASS,
                        isSelected ? 'text-gi-gold' : isWounded ? 'text-red-300' : 'text-white'
                    )}
                >
                    {hero.name}
                </span>
                {/* A Summoned worker never fights: its charges left stand where a hero's health does. */}
                {hero.charges != null ? (
                    <span
                        data-dock-charges={hero.charges}
                        className={cn('max-w-full truncate px-1 font-bold leading-none text-gi-gold', DOCK_NAME_TEXT_CLASS)}
                    >
                        {t('summon.charges', { count: hero.charges })}
                    </span>
                ) : (
                    <VitalBar
                        data-dock-hp={pct}
                        data-dock-hp-tone={tone}
                        value={hp}
                        max={hpMax}
                        height={DOCK_HP_BAR_HEIGHT_PX}
                        style={{ width: DOCK_HP_BAR_PX, maxWidth: '100%' }}
                    />
                )}
            </div>

            {/**
             * The level-ups keep their place over the name; the hover's bubble takes the top of
             * the same column, so it stands above them and never moves or covers one.
             */}
            {/* Once a carried hero has rested on a Token, whether this hero qualifies stands where the bubbles do; the bubbles step aside until it leaves. */}
            <HeroBarMark
                heroId={heroId}
                className="absolute left-1/2 -translate-x-1/2"
                style={{ bottom: labelBottom + DOCK_LABEL_PX }}
                fallback={(lifted || bubbles.length > 0 || equipSaid) ? (
                    <div
                        data-dock-speech={heroId}
                        className="absolute inset-x-0 flex flex-col items-center gap-1.5 pointer-events-none"
                        style={{ bottom: labelBottom + DOCK_LABEL_PX }}
                    >
                        {lifted && <StatusBubble heroId={heroId} tail={bubbles.length === 0 && !equipSaid} />}
                        {bubbles.length > 0 && <LevelUpBubble heroId={heroId} bubbles={bubbles} tail={!equipSaid} />}
                        {equipSaid && <EquipBubble heroId={heroId} said={equipSaid} />}
                    </div>
                ) : null}
            />
        </div>
    );
});

/** The hover bubble's words come from the engine: a look each second keeps them true (a heal's clock, a change of work). */
const STATUS_BUBBLE_REFRESH_MS = 1000;

/**
 * What the hero is doing, exactly, as speech.
 * ⚠️ Mounted only while the hero is hovered: bubbles are the largest drawing cost per hero. It may
 * be wider than a slot, since only one hero is hovered at a time and that hero stands on top.
 */
const StatusBubble = ({ heroId, tail }) => {
    const [said, setSaid] = useState(() => rosterBubbleOf(heroId));
    useEffect(() => {
        return onPoll(() => setSaid(prev => {
            const next = rosterBubbleOf(heroId);
            return next.line === prev.line && next.tone === prev.tone ? prev : next;
        }), STATUS_BUBBLE_REFRESH_MS);
    }, [heroId]);
    const { line, tone } = said;
    return (
        <SpeechFrame
            data-dock-status-bubble={heroId}
            tone={tone || SPEECH_TONE.PLAIN}
            tail={tail}
            className="w-max max-w-[220px] ui-text-body font-bold leading-tight text-center"
        >
            {line}
        </SpeechFrame>
    );
};

/**
 * What an equip drop did, nearest the head: plain for an item equipped, red (CANT) with the reason
 * for a refusal. It may be wider than a slot, as the hover bubble is. Nothing to click; it fades by
 * itself.
 */
const EquipBubble = ({ heroId, said }) => (
    <SpeechFrame
        data-dock-equip-bubble={heroId}
        data-dock-equip-tone={said.tone}
        tone={said.tone}
        tail
        className={cn(
            'w-max max-w-[240px] ui-text-body font-bold leading-tight text-center transition-opacity ease-out',
            said.fading ? 'opacity-0' : 'opacity-100'
        )}
        style={{ transitionDuration: `${EQUIP_BUBBLE_FADE_MS}ms` }}
    >
        <SkillIconText text={said.text} icons={said.icon ? [said.icon] : null} />
    </SpeechFrame>
);

/** A magnifying glass drawn as whole art pixels (placeholder until the owner's sprite). */
const GLASS_ROWS = Object.freeze([
    '.XXXX...',
    'X....X..',
    'X....X..',
    'X....X..',
    'X....X..',
    '.XXXX...',
    '.....XX.',
    '......XX'
]);
const GLASS_PX = 2;

const PixelGlass = () => (
    <svg
        data-pixel-glass
        width={8 * GLASS_PX}
        height={8 * GLASS_PX}
        viewBox="0 0 8 8"
        shapeRendering="crispEdges"
        aria-hidden="true"
        className="block shrink-0"
    >
        {GLASS_ROWS.flatMap((row, y) => [...row].map((c, x) => (c === 'X' ? <rect key={`${x}:${y}`} x={x} y={y} width={1} height={1} fill="currentColor" /> : null)))}
    </svg>
);

/**
 * A hero's level-ups, standing over the name: one bubble for every skill that levelled ("52
 * Mining, 30 Smithing"), with a magnifying glass. It stays until opened. A click brings up the
 * banners of what those levels unlocked (and the hero's other banners), standing until the next
 * click, which clears them and the bubble; with nothing to bring up the first click clears it.
 * Never wider than the hero's slot; the words may wrap. It never opens the hero, and lets the
 * pointer through while something is being dragged.
 */
const LevelUpBubble = ({ heroId, bubbles, tail = true }) => {
    const { isDragging: passive } = useActiveDrag();
    const open = useHeroBubbleOpen(heroId);
    const [fading, setFading] = useState(false);
    const timer = useRef(null);
    useEffect(() => () => clearTimeout(timer.current), []);
    const stop = e => e.stopPropagation();
    const clear = () => {
        setFading(true);
        timer.current = setTimeout(() => {
            setFading(false);
            clearHeroBubbles(heroId);
        }, BAR_BUBBLE_FADE_MS);
    };
    const text = barBubbleText(bubbles);
    return (
        <div
            data-bar-bubbles={heroId}
            className={cn('relative w-full flex flex-col items-center px-0.5', passive ? 'pointer-events-none' : 'pointer-events-auto')}
            style={{ maxWidth: '100%' }}
            // ⚠️ Stops the press reaching the hero's drag handle: a bubble is clicked, not dragged.
            onPointerDown={stop}
            onClick={stop}
        >
            <SpeechFrame
                data-bar-bubble={heroId}
                data-bar-bubble-open={open ? 'true' : undefined}
                data-bar-bubble-fading={fading ? 'true' : undefined}
                aria-pressed={open}
                aria-label={t('heroBar.levelUpOpen', { levels: text })}
                onClick={(e) => {
                    e.stopPropagation();
                    if (fading) return;
                    if (!open && Banners.recallHero(heroId) > 0) {
                        openHeroBubble(heroId);
                        return;
                    }
                    Banners.clearHero(heroId);
                    clear();
                }}
                tone={SPEECH_TONE.ATTENTION}
                tail={tail}
                className={cn(
                    'max-w-full ui-text-body font-bold leading-tight text-center cursor-pointer transition-opacity ease-out',
                    fading ? 'opacity-0' : 'opacity-100',
                    open && 'brightness-125'
                )}
                style={{ transitionDuration: `${BAR_BUBBLE_FADE_MS}ms` }}
            >
                <span className="inline-flex items-center gap-1">
                    <span data-bar-bubble-text><BubbleText text={text} /></span>
                    <span data-bar-bubble-glass className={open ? 'text-gi-gold' : 'text-yellow-100'}><PixelGlass /></span>
                </span>
            </SpeechFrame>
        </div>
    );
};
