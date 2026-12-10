import React, { useCallback } from 'react';
import { cn } from '../../utils/cn.js';
import { useGameState } from '../../hooks/useGameState.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { MAT_Z } from './matLayers.js';
import { PixelArt } from '../base/TokenSprite.jsx';
import { lootSpriteMatPx } from '../../utils/lootFlight.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { useActiveDrag } from '../../dnd/DndKit.jsx';
import * as SpriteLayer from '../../../systems/board/SpriteLayer.js';
import { playLootArc, playAbsorptionSlide, HOP_POSES, HOP_POSE_MS } from '../../utils/lootArc.js';
import { watchRareDrops, takeRareDrop, playRareTwinkle } from './fx/rareTwinkle.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { useMatFit } from './MatFitContext.jsx';
import { boardScaleAt } from '../base/TokenSprite.jsx';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { isDrawn } from '../../dev/perf/drawSwitches.js';
import { LOOT_RARE_TWINKLE, LOOT_PILE_PULSE } from '../../utils/lootEffects.js';
import { useMatFind } from '../../hooks/useMatFind.js';
import { foundOnMat, findMarkOf } from './matFind.js';
import { LOOT_NAME_REST_MS } from './hoverRest.js';
import { FLOAT_PEAK_ART_PX } from './hoverMoment.js';
import { SpeechFrame, speechTailDrop } from './SpeechFrame.jsx';
import { SPEECH_TONE } from './speechTone.js';
import { plateUnit } from './matMarks.js';
import { t } from '../../../i18n/index.js';

/** An item's art is drawn from this many pixels across. */
const ITEM_ART_PX = 32;
/** How far past the pile's sides its name and bubble may reach while staying centred on it, in mat units. */
const LOOT_TEXT_REACH = 200;
/** Loot's title on hover: plain white in the global black outline, a step smaller than a Token's name, no backing, no shimmer. */
export const LOOT_TITLE_CLS = 'ui-text-body block whitespace-nowrap font-bold text-white leading-tight';

/**
 * SpriteLayerView: item loot floating **above** the mat. An absolutely-positioned overlay over
 * the mat and below the HUD.
 * Loot has mass: items pop out on an arc and **settle with a bounce**.
 * The gestures:
 * | Gesture | Result |
 * | :-- | :-- |
 * | Hover an item | White outline; its plain title above it once the pointer rests; "Bank full" in red when the Bank would refuse it |
 * | Move off it | Collected on the way out: banked, and flies to the **Guild Hall** (a pile the Bank refuses stays) |
 * | Click it | Collected at once |
 * Items only: a Token a recipe makes stands on the mat beside its station.
 */
export const SpriteLayerView = () => {
    const mat = useMatSize();
    const sprites = useGameState(
        selectFloorLoot,
        [BOARD_EVENTS.SPRITES_CHANGED, ENGINE_EVENTS.GAME_RESET],
        null
    );

    const collect = useCallback((id) => { SpriteLayer.collectSprite(id); }, []);
    const find = useMatFind();
    const found = React.useMemo(() => foundOnMat(find, { loot: sprites || [] }), [find, sprites]);
    React.useEffect(() => (LOOT_RARE_TWINKLE ? watchRareDrops() : undefined), []);

    if (!sprites?.length) return null;

    return (
        <div
            className="absolute top-0 left-0 pointer-events-none"
            style={{ width: mat.w, height: mat.h, zIndex: MAT_Z.LOOT }}
        >
            {sprites.map(sprite => (
                <LootSprite key={sprite.id} {...sprite} found={findMarkOf(found, 'loot', sprite.id)} onCollect={collect} />
            ))}
        </div>
    );
};

/**
 * The floor's loot as flat records of primitives, handed to each sprite as its own props.
 * ⚠️ Every field a sprite reads must be a primitive here, the stack it is sliding into
 * included (`parentX`/`parentY`): an object or the list itself would be new on every change
 * and redraw every sprite on the floor for one sprite's drop, pickup or count.
 */
function selectFloorLoot(state) {
    const list = (state.board?.sprites || []).filter(s => s.kind !== 'token');
    const byId = list.some(s => s.targetStackId) ? new Map(list.map(s => [s.id, s])) : null;
    return list.map(s => {
        const parent = s.targetStackId ? byId.get(s.targetStackId) : null;
        return {
            id: s.id, refId: s.refId, quantity: s.quantity,
            x: s.x, y: s.y, fromX: s.fromX, fromY: s.fromY, bornAt: s.bornAt,
            targetStackId: s.targetStackId ?? null,
            parentX: parent ? parent.x : null,
            parentY: parent ? parent.y : null
        };
    });
}

/**
 * How long after a sprite is created its arc is still worth playing.
 * ⚠️ This is the guard that stops a loaded board re-throwing its entire floor. Sprites
 * persist, `fromX`/`fromY` with them, and every one of them mounts fresh on load, so without a
 * check on age, opening a save would fling every piece of loot across the mat at once.
 * `bornAt` already existed for the auto-collect clock; this reuses it rather than inventing
 * new state.
 * The same reasoning as the tile landing, which keys off the placement event.
 */
const THROW_WINDOW_MS = 1000;
const justThrown = (bornAt) => Date.now() - (bornAt ?? 0) < THROW_WINDOW_MS;

/**
 * One piece of item loot on the floor. Its props are its own record's primitives
 * (`selectFloorLoot`), so a change elsewhere on the floor leaves it alone.
 */
const LootSprite = React.memo(function LootSprite({
    id, refId, quantity, x, y, fromX, fromY, bornAt, targetStackId, parentX, parentY, found = null, onCollect
}) {
    const { isDragging: isAnyDragging } = useActiveDrag();
    const [isHovered, setIsHovered] = React.useState(false);
    const [isAbsorbingPulse, setIsAbsorbingPulse] = React.useState(false);
    const elementRef = React.useRef(null);
    const fit = useMatFit();

    // One art pixel of the board, in mat units: the hop and the slide move in whole ones.
    const unitRef = React.useRef(1);
    unitRef.current = boardScaleAt(fit);

    // Before the first paint, so the item is never seen at its landing spot before it hops there.
    React.useLayoutEffect(() => {
        const rare = LOOT_RARE_TWINKLE && takeRareDrop(id);
        if (!justThrown(bornAt)) return;
        const fx = Math.round((fromX ?? x) - x);
        const fy = Math.round((fromY ?? y) - y);
        const hops = isDrawn('itemFlight') && elementRef.current && (fx !== 0 || fy !== 0);
        if (hops) playLootArc(elementRef.current, fx, fy, { unit: unitRef.current });
        // A rare find twinkles once it has landed.
        if (rare && isDrawn('matFx')) {
            playRareTwinkle(elementRef.current, { unit: unitRef.current, delay: hops ? (HOP_POSES + 2) * HOP_POSE_MS : 0 });
        }
    }, [fromX, fromY, x, y]);

    React.useEffect(() => {
        if (!targetStackId || parentX == null || parentY == null) return;

        const elapsed = Date.now() - (bornAt ?? 0);
        const delay = Math.max(0, 800 - elapsed);

        const timer = setTimeout(() => {
            if (elementRef.current && isDrawn('itemFlight')) {
                const dx = Math.round(parentX - x);
                const dy = Math.round(parentY - y);
                playAbsorptionSlide(elementRef.current, dx, dy, { unit: unitRef.current });
            }
        }, delay);

        return () => clearTimeout(timer);
    }, [targetStackId, bornAt, x, y, parentX, parentY]);

    React.useEffect(() => {
        if (!LOOT_PILE_PULSE) return undefined;
        const unsub = EventBus.subscribe(BOARD_EVENTS.SPRITE_ABSORBED, (payload) => {
            if (payload?.parentId === id) {
                setIsAbsorbingPulse(true);
                setTimeout(() => setIsAbsorbingPulse(false), 400);
            }
        }, UI_LISTENER);
        return unsub;
    }, [id]);

    const art = resolveSpritePath(getItem(refId) || refId);
    const label = getItem(refId)?.name || refId;
    // Items come from 32px art and render at half a Token's board scale; the flight to the
    // Hall draws at this same on-screen size.
    const spriteSize = lootSpriteMatPx(fit);

    // Hover: the white outline at once, the title once the pointer rests (the hover moment), and a
    // pile the Bank would refuse says so. The flight starts as the pointer leaves, so a sweep across
    // the floor still collects everything it crosses.
    const hoveredRef = React.useRef(false);
    const restTimer = React.useRef(null);
    const [named, setNamed] = React.useState(false);
    const [refused, setRefused] = React.useState(false);
    React.useEffect(() => () => clearTimeout(restTimer.current), []);

    const enter = () => {
        if (hoveredRef.current || isAnyDragging) return;
        hoveredRef.current = true;
        setIsHovered(true);
        setRefused(!!SpriteLayer.refusalOfSprite(id));
        clearTimeout(restTimer.current);
        restTimer.current = setTimeout(() => setNamed(true), LOOT_NAME_REST_MS);
    };
    const leave = () => {
        if (!hoveredRef.current) return;
        hoveredRef.current = false;
        clearTimeout(restTimer.current);
        setIsHovered(false);
        setNamed(false);
        setRefused(false);
        if (!isAnyDragging) onCollect(id);
    };

    const handleClick = (e) => {
        e.stopPropagation();
        onCollect(id);
    };

    // One art pixel of the item, in mat units: the bubble stands clear of the bob's top.
    const artUnit = spriteSize / ITEM_ART_PX;
    const u = plateUnit(fit || 1);
    const outline = isHovered ? 'hover' : null;

    return (
        <button
            ref={elementRef}
            data-item-sprite="true"
            data-loot-id={id}
            data-find={found || undefined}
            data-loot-hovered={isHovered ? 'true' : undefined}
            type="button"
            onClick={handleClick}
            onMouseEnter={enter}
            onMouseMove={enter}
            onMouseLeave={leave}
            className={cn(
                'absolute -translate-x-1/2 -translate-y-1/2',
                'flex items-center justify-center',
                'cursor-pointer pointer-events-auto'
            )}
            style={{
                left: x,
                top: y,
                width: spriteSize,
                height: spriteSize,
                borderRadius: '50%',
                zIndex: isHovered ? 51 : 50
            }}
        >
            <div
                className={cn(
                    'w-full h-full flex items-center justify-center transition-[filter] duration-150',
                    isAbsorbingPulse && 'brightness-125 saturate-125'
                )}
            >
                <PixelArt src={art} alt={label} size={spriteSize} hovering outline={outline} />
            </div>
            {quantity > 1 && (
                <span className="absolute -bottom-1 -right-1 px-1 rounded-full bg-black/85 ui-text-body font-bold text-white tabular-nums">
                    {quantity}
                </span>
            )}
            {(refused || named) && (
                <span
                    className="absolute flex flex-col items-center pointer-events-none select-none"
                    style={{ left: -LOOT_TEXT_REACH, right: -LOOT_TEXT_REACH, bottom: spriteSize + FLOAT_PEAK_ART_PX * artUnit }}
                >
                    {refused && (
                        <SpeechFrame data-loot-bank-full={id} tone={SPEECH_TONE.CANT} u={u} tail className="pointer-events-none" style={{ marginBottom: speechTailDrop(u) }}>
                            <span className="ui-text-name block whitespace-nowrap font-bold leading-tight">{t('hoverMoment.lootBankFull')}</span>
                        </SpeechFrame>
                    )}
                    {named && (
                        <span data-loot-name={label} className={LOOT_TITLE_CLS}>{label}</span>
                    )}
                </span>
            )}
        </button>
    );
});
