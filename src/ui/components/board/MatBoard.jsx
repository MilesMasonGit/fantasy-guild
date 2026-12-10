import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useMatSize } from '../../hooks/useMatSize.js';
import { MAT_Z, createMatStack, heroZ, walkerSortY, taskRingZ } from './matLayers.js';
import { createStackWriter } from './stackWriter.js';
import { pointerToMat } from './matPoint.js';
import { installPressRouting, drawnTarget } from './pressRouting.js';
import { flagClothOver } from './flagCloth.js';
import { useHoverRest, RING_REST_MS } from './hoverRest.js';
import { topHover, HOVER_KIND, hoveredLootId, setHoveredLoot } from './hoverPick.js';
import { MatToken, MatTokenGrab } from './MatToken.jsx';
import { MatHero, heroBoxAt } from './MatHero.jsx';
import { MatRings } from './MatRings.jsx';
import { CampReachRing } from './CampReachRing.jsx';
import { TaskRings } from './TaskRings.jsx';
import { taskJobsOf, taskJobsKey } from './taskRing.js';
import { boardScaleAt } from '../base/TokenSprite.jsx';
import { SupportLinkLayer } from './SupportLinkLayer.jsx';
import { CalloutLayer } from './CalloutLayer.jsx';
import { HeroBubbleLayer } from './HeroBubbleLayer.jsx';
import { LevelUpFlashLayer } from './LevelUpFlashLayer.jsx';
import { strikesLive, heroAnimationState, hitSkillOf, hitsOnAttack } from './hitAnimations.js';
import { FlagLayer } from './FlagLayer.jsx';
import { OrderDragLine } from './OrderDragLine.jsx';
import { LandingGhost } from './LandingGhost.jsx';
import { HitboxRings } from './HitboxRings.jsx';
import { heroOutline } from './spriteOutline.js';
import { SpriteLayerView } from './SpriteLayerView.jsx';
import { WorkBarLayer } from './WorkBarLayer.jsx';
import { nodeWaitOf } from './nodeCountdown.js';
import { FightLayer, FightBarHost } from './FightLayer.jsx';
import { TerrainCanvas } from './TerrainCanvas.jsx';
import { AmbientLife, createGroundPictures } from './AmbientLife.jsx';
import { TerrainGridOverlay } from './TerrainGridOverlay.jsx';
import { MAT_EDGE, MAT_EDGE_CSS } from './groundScreen.js';
import { useGameState } from '../../hooks/useGameState.js';
import { useActiveDrag } from '../../dnd/DndKit.jsx';
import { DRAG_KIND } from '../../dnd/dragConstants.js';
import {
    MAP_MODE, useMapMode, getMapMode, flipDemolishMark
} from '../../hooks/useMapMode.js';
import { mapModeCursor } from './mapModeCursor.js';
import { useMatFind } from '../../hooks/useMatFind.js';
import { foundOnMat, findMarkOf } from './matFind.js';
import { useMatFit } from './MatFitContext.jsx';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as Flags from '../../../systems/board/Flags.js';
import * as Movable from '../../../systems/board/Movable.js';
import * as HeroMotion from '../../../systems/board/HeroMotion.js';
import * as EnemyMotion from '../../../systems/board/EnemyMotion.js';
import * as Camps from '../../../systems/board/Camps.js';
import * as SpriteLayer from '../../../systems/board/SpriteLayer.js';
import { OrderLighting, lightHeroJob } from './OrderLighting.jsx';
import { useRosterHover } from './orderLit.js';
import { showsNearRing } from '../../../systems/board/reachDisplay.js';
import { activeRegion } from '../../../systems/atlas/Atlas.js';
import { regionGround } from '../../../systems/atlas/regionGround.js';
import { getTokenType, tokenName } from '../../../config/registries/tokenRegistry.js';
import { usePerfRenderCount } from '../../dev/perf/PerfProfiler.jsx';
import { useDrawn } from '../../dev/perf/drawSwitches.js';
import { watchSpawns } from './spawnMotion.js';
import { watchRegionSettle } from './fx/regionSettle.js';
import { watchEventArrivals } from './fx/eventArrival.js';
import { MatFxLayer } from './fx/MatFxLayer.jsx';
import { ENGINE_EVENTS, UI_EVENTS } from '../../../systems/core/engineEvents.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';

/**
 * The playmat as it is actually drawn. Every Token, hero and flag is drawn at its own mat
 * point, keyed by Token instance id, in the layers `matLayers.js` sets out.
 * Which Token the pointer is on is decided once, here. Token art is a circle and Tokens may
 * overlap, so a box-shaped hover would let the corner of one steal the pointer from another. A
 * single `pointermove` on the mat asks the engine (`Flags.tokenAtPoint`: nearest centre,
 * earliest placed on a tie). A press goes to that same Token however they overlap
 * (`pressRouting.js`), and its badges come up over everything else (`stackWriter.js`). Badges
 * reaching outside the art circle keep the hover while the pointer is on them, so a gear badge
 * can still be clicked.
 * The hover pass steps aside entirely while a drag is live: dnd-kit owns the pointer then, and
 * re-ordering Tokens under a drag made the ghost flicker.
 * ⚠️ Memoised: its parent holds the mat's drop target, which dnd-kit re-renders at every drag
 * start, end and change of target.
 */
export const MatBoard = React.memo(function MatBoard({
    onInspectToken,
    onClearInspect,
    onOpenRecipes,
    inspectedHeroId = null,
    inspectedTokenId = null
}) {
    // Dev only (an empty function in production): MatBoard's OWN renders for the Perf HUD,
    // beside Board.jsx's subtree Profiler.
    usePerfRenderCount('MatBoard');
    // Perf draw switches: each only stops DRAWING (see drawSwitches.js).
    const ringsDrawn = useDrawn('rings');
    const alertsDrawn = useDrawn('alerts');
    const speechDrawn = useDrawn('speech');
    const matFxDrawn = useDrawn('matFx');
    const terrainDrawn = useDrawn('terrain');
    const barsDrawn = useDrawn('workPlate');
    const rootRef = useRef(null);

    // Read through the hook so the whole board redraws when the Mat Tuner resizes it.
    const mat = useMatSize();

    const [hoveredId, setHoveredId] = useState(null);
    const [hoverHeroId, setHoverHeroId] = useState(null);
    // The outline follows the hover at once. A Token's or hero's moment waits for the pointer to
    // rest `RING_REST_MS` (`ringRest`): a Token's float, its name and skill line below, its reach
    // ring, the recipe bubble and the HP bar all come together; a hero's name with what they are
    // doing under it, and their bar. A sweep across the mat mounts nothing but outlines, and the
    // moment redraws that Token or hero alone.
    const ringRest = useHoverRest(hoveredId, hoverHeroId, RING_REST_MS);
    const restedId = ringRest.tokenId;
    // Only a Token the player may move lifts (an enemy in a fight does not), read as the rest lands.
    const liftedId = useMemo(
        () => (restedId && Movable.canPlayerMove(BoardState.getTokenById(restedId)) ? restedId : null),
        [restedId]
    );
    /** The pointer is on a Token's art circle, so every flag lets it through. */
    const [flagsYield, setFlagsYield] = useState(false);
    /** The fight layer's node the fighters' health bars draw into (`FightBarHost`). */
    const [fightBarHost, setFightBarHost] = useState(null);
    const { isDragging, activePayload } = useActiveDrag();
    // The mat Token in the hand, if one is: it stays where it is, hidden, while it is carried.
    const carriedId = isDragging && activePayload?.kind === DRAG_KIND.TOKEN ? (activePayload.from?.instanceId ?? null) : null;
    // A Token the player tried to move and may not (an enemy in a fight): it stays drawn and keeps
    // its fight, and says why as the carry starts.
    const refusedId = isDragging && activePayload?.kind === DRAG_KIND.UNMOVABLE ? (activePayload.from?.instanceId ?? null) : null;
    const refusedWords = refusedId ? activePayload.refusal : null;
    useEffect(() => {
        if (!refusedId || !refusedWords) return;
        EventBus.publish(UI_EVENTS.UI_TOKEN_ALERT, {
            instanceId: refusedId,
            severity: 'disallow',
            type: 'move_refused',
            title: refusedWords,
            rulesText: null,
            message: refusedWords
        });
    }, [refusedId, refusedWords]);

    // Every Token is picked up through one shared drag source (`MatTokenGrab`): a press says
    // which Token, points the source at its art, and hands the press on. Whether the player may
    // move it is read as it is pressed, so the drag that follows is one thing or the other.
    const pressedRef = useRef(null);
    const grabRef = useRef(null);
    const handleTokenPress = useCallback((e, token, artEl) => {
        pressedRef.current = { ...token, refusal: Movable.moveRefusal(BoardState.getTokenById(token.id)) };
        const grab = grabRef.current;
        if (!grab) return;
        grab.setNodeRef(artEl);
        grab.listeners?.onPointerDown?.(e);
    }, []);

    // The map mode (Demolish). Read once here and handed to each Token as a prop, so
    // a Token holds no subscription of its own for it, and a hover redraws only the two Tokens
    // whose hover changed.
    const mapMode = useMapMode();
    const fit = useMatFit() || 1;

    // dnd-kit owns the pointer during a drag, and a Token re-ordering itself under the ghost
    // made it flicker. Nothing is hovered while dragging.
    // The drag ghost has pointer-events: none, so a hero or flag underneath it still gets
    // onMouseEnter/onMouseLeave as the cursor crosses it, which would show that hero's reach
    // ring and force a full MatBoard commit even though the carried Token would not land
    // there. `FlagLayer` already rings exactly the flags the Token WOULD land in
    // (`useTokenDragLanding`); that is the only ring that should show mid-drag, so hero hover
    // is cleared here and ignored below for the drag's duration.
    // Cleared in the render that sees the drag start, not in an effect after it: an effect cost
    // every pickup a second commit of the whole mat.
    const [dragSeen, setDragSeen] = useState(false);
    if (dragSeen !== isDragging) {
        setDragSeen(isDragging);
        if (isDragging) { setHoveredId(null); setFlagsYield(false); setHoverHeroId(null); }
    }

    /**
     * Every Token on the mat: where it is, and nothing about how it is doing.
     * ⚠️ A walking enemy's steps do not redraw the mat. For a Token that is walking this tick,
     * `x` is null and `y` is only its place in the stack (`walkerSortY`), which holds still
     * until it crosses another Token or flag; its box follows the engine by itself
     * (`MatToken`). So a step re-renders MatBoard only when it changes who is in front of
     * whom, or the walk starts, stops or turns.
     */
    const tokensRaw = useGameState(
        () => {
            const all = BoardState.tokens();
            const facing = all.map(t => EnemyMotion.walkFacingOf(t.id));
            if (!facing.some(f => f != null)) {
                return all.map(t => ({ id: t.id, typeId: t.typeId, x: t.x, y: t.y, placedAt: t.placedAt ?? 0, walkFacing: null }));
            }
            const flagYs = [];
            for (const [heroId] of BoardState.heroesOnBoard()) {
                const flag = BoardState.flagOf(heroId);
                if (flag) flagYs.push(flag.y);
            }
            return all.map((t, i) => {
                // An enemy walking by its spawner glides from step to step, facing the way it
                // goes. Null for everything standing still.
                const walkFacing = facing[i];
                if (walkFacing == null) {
                    return { id: t.id, typeId: t.typeId, x: t.x, y: t.y, placedAt: t.placedAt ?? 0, walkFacing };
                }
                const others = flagYs.slice();
                for (const o of all) if (o !== t) others.push(o.y);
                return { id: t.id, typeId: t.typeId, x: null, y: walkerSortY(t.y, others), placedAt: t.placedAt ?? 0, walkFacing };
            });
        },
        // `ADJACENCY_DIRTY`: the mat's edge pulling Tokens back in moves them with no other news.
        [BOARD_EVENTS.TILE_CHANGED, BOARD_EVENTS.TOKEN_DEPLETED, BOARD_EVENTS.ENEMIES_WALKED, BOARD_EVENTS.ADJACENCY_DIRTY, ENGINE_EVENTS.GAME_RESET],
        null
    );
    const tokens = useMemo(() => tokensRaw || [], [tokensRaw]);

    /**
     * Back to front: lower on the mat draws in front, then the earlier-placed
     * (`placedAt`), so the order never flickers between two Tokens level with
     * each other. This is only the order the Tokens are written into the page;
     * who is in front is `matStackOrder`'s, below.
     */
    const ordered = useMemo(
        () => [...tokens].sort((a, b) => (a.y - b.y) || (a.placedAt - b.placedAt)),
        [tokens]
    );

    /**
     * Every hero on the mat is drawn here, where they really are: their body's position from
     * `HeroMotion` (walking, working beside a Token, or idle beside their flag). One component
     * per hero in every state, so a hero is never swapped between layers mid-walk.
     * `HEROES_WALKED` redraws as they step.
     */
    const heroesRaw = useGameState(
        (state) => {
            const roster = state.heroes || [];
            const out = [];
            // Heroes with an order in planting order, then heroes with none, walking home or
            // waiting at the Hall: they have a body but no order.
            const ids = BoardState.heroesOnBoard().map(([heroId]) => heroId);
            for (const [heroId] of BoardState.heroBodies()) if (!ids.includes(heroId)) ids.push(heroId);
            for (const heroId of ids) {
                const status = Flags.statusOf(heroId);
                const body = HeroMotion.bodyView(heroId);
                if (!body) continue;
                const worked = status.state === 'working' ? BoardState.getTokenById(status.instanceId) : null;
                const hero = roster.find(h => h?.id === heroId);
                out.push({
                    heroId,
                    state: status.state,
                    tokenId: worked?.id || null,
                    // The Token they stand beside to work it: a Hideout's thief, the camp robbed.
                    siteId: worked ? BoardState.workSiteOf(heroId) : null,
                    // No point while moving: the figure follows its steps by itself
                    // (`MatHero`), so a step redraws nothing here. It comes back when they
                    // stop.
                    x: body.moving ? null : body.x,
                    y: body.moving ? null : body.y,
                    moving: body.moving,
                    facing: body.facing,
                    limp: body.limp,
                    name: hero?.name || 'Hero',
                    sprite: hero?.spriteId || null,
                    // Not working productively: the Token it holds is stuck. Such a hero gets
                    // no glow (the Token's problem mark says it alone) and stands idle instead
                    // of swinging. The same test as the Token's own hit reaction (`strikesLive`).
                    stuck: !!worked && !strikesLive(heroId, worked.alert),
                    // Fighting: idle, one attack per real attack.
                    combat: !!worked && hitsOnAttack(hitSkillOf(getTokenType(worked.typeId))),
                    // Below full health: the health bar shows.
                    hurt: !!hero?.hp && hero.hp.current < hero.hp.max,
                    // The Token their order names (waiting beside it stands in front of it), and
                    // whether that Token is gone for good.
                    jobId: status.order === 'token' ? (status.flag?.pinnedTo ?? null) : null,
                    needsJob: !!status.needsJob,
                    // Healing: not idle, though at home with nothing to do.
                    wounded: hero?.status === 'wounded'
                });
            }
            return out;
        },
        [
            BOARD_EVENTS.HERO_MOVED,
            BOARD_EVENTS.HEROES_WALKED,
            BOARD_EVENTS.TILE_CHANGED,
            BOARD_EVENTS.ALERT_CHANGED,
            ENGINE_EVENTS.HEROES_UPDATED,
            ENGINE_EVENTS.GAME_RESET
        ],
        null
    );
    const heroes = useMemo(() => heroesRaw || [], [heroesRaw]);

    // A Token or hero gone from the mat takes its hover with it, and nothing else takes it before
    // the pointer moves. A hero lit through their flag keeps it while the flag stands.
    if (hoveredId != null && !tokens.some(t => t.id === hoveredId)) {
        setHoveredId(null);
        setFlagsYield(false);
    }
    if (hoverHeroId != null && !heroes.some(h => h.heroId === hoverHeroId) && !BoardState.flagOf(hoverHeroId)) {
        setHoverHeroId(null);
    }

    // The Controls strip's Find: worked out once per change of the find or of who is on the mat,
    // and handed to each Token and hero as a word, so no find costs anything per frame.
    const find = useMatFind();
    const found = useMemo(() => foundOnMat(find, { tokens, heroes }), [find, tokens, heroes]);

    /**
     * How many resets (a load, a catch-up, travel) the mat has heard, for the task rings. Read like the
     * heroes and the Tokens, in the update after the event, so a reset reaches `TaskRings` in the same
     * render as its jobs. ⚠️ A reset listener of the rings' own would hear it first, and another one
     * that draws in between (the speech bubbles' store) would spend it on the old jobs.
     */
    const resetCount = useRef(0);
    useEffect(() => EventBus.subscribe(ENGINE_EVENTS.GAME_RESET, () => { resetCount.current += 1; }, UI_LISTENER), []);
    const resets = useGameState(() => resetCount.current, [ENGINE_EVENTS.GAME_RESET]);

    /**
     * Every spot order's flag point, in planting order; they sort with the Tokens. A Token order's
     * flag is drawn one above its own Token instead (`FlagLayer`).
     */
    const flagsRaw = useGameState(
        () => {
            const out = [];
            for (const [heroId] of BoardState.heroesOnBoard()) {
                const flag = BoardState.flagOf(heroId);
                if (!flag || Flags.pinnedTokenOf(heroId)) continue;
                out.push({ heroId, y: flag.y });
            }
            return out;
        },
        [BOARD_EVENTS.HERO_MOVED, BOARD_EVENTS.TILE_CHANGED, ENGINE_EVENTS.HEROES_UPDATED, ENGINE_EVENTS.GAME_RESET],
        null
    );
    const flagPoints = useMemo(() => flagsRaw || [], [flagsRaw]);

    /**
     * The ground: the active Region's (`regionGround`), meadow where it stored no map. The same
     * object until the Region's ground or the mat's size changes, so a tick, a drag or a Token
     * changing redraws none of it; a travel or a load to another ground rebuilds it once.
     */
    const groundSource = useGameState(
        activeGroundSource,
        [ENGINE_EVENTS.ATLAS_CHANGED, ENGINE_EVENTS.GAME_RESET],
        null
    );
    const ground = useMemo(
        () => (terrainDrawn ? regionGround(groundSource, mat) : null),
        [terrainDrawn, groundSource, mat]
    );
    /** The ground's pictures, for the ambient life drawn on it and over the Tokens. */
    const [groundPictures] = useState(createGroundPictures);


    /**
     * The one pointer-move handler of the mat, and the only place a hover is picked: the top thing
     * under the pointer (`topHover`), loot, hero, Token or flag alike, and nothing else. Picked
     * only when the pointer really moves: a hero walking under a still pointer, or a pile landing
     * there, takes no hover from what it is on, and leaving loot for anything else collects it.
     * ⚠️ The same point twice is no move: a browser may repeat one as things move under it.
     */
    const lastPointRef = useRef(null);
    const handlePointerMove = useCallback((e) => {
        if (typeof document !== 'undefined' && document.body.classList.contains('gi-dnd-active')) return;
        const el = rootRef.current;
        if (!el) return;
        const last = lastPointRef.current;
        if (last && last.x === e.clientX && last.y === e.clientY) return;
        lastPointRef.current = { x: e.clientX, y: e.clientY };
        // ⚠️ Not `e.target`: a hero's see-through pixel would keep the hover under a still pointer.
        const target = drawnTarget(e.target, e.clientX, e.clientY, el);
        const lootId = target?.closest?.('[data-loot-id]')?.getAttribute('data-loot-id') ?? null;
        const heroId = target?.closest?.('[data-board-hero]')?.getAttribute('data-board-hero') ?? null;
        /**
         * Flags have no hitbox over Tokens, except their cloth. A point on a Token's art circle
         * is that Token's, even when a flag is drawn in front of it: the Token is hovered, and
         * every flag lets the pointer through until it leaves the circle. Only the cloth of a flag
         * drawn in front of that Token keeps the pointer, so a flag standing among Tokens can
         * always be picked up by its banner.
         */
        let tokenId = null;
        let flagHeroId = null;
        if (lootId == null && heroId == null) {
            const point = pointerToMat({ x: e.clientX, y: e.clientY }, el.getBoundingClientRect());
            tokenId = point ? (Flags.tokenAtPoint(point)?.id ?? null) : null;
            const cloth = tokenId ? flagClothOver(el, e.clientX, e.clientY, tokenId) : null;
            if (cloth) {
                tokenId = null;
                flagHeroId = cloth.getAttribute('data-flag');
            } else if (!tokenId) {
                flagHeroId = target?.closest?.('[data-flag]')?.getAttribute('data-flag') ?? null;
                // Outside every art circle, but perhaps on a mark that reaches past one.
                if (flagHeroId == null) tokenId = target?.closest?.('[data-token-id]')?.getAttribute('data-token-id') || null;
            }
        }
        const top = topHover({ loot: lootId, hero: heroId, token: tokenId, flag: flagHeroId });
        const onToken = top.kind === HOVER_KIND.TOKEN;
        setFlagsYield(prev => (prev === onToken ? prev : onToken));
        const nextToken = onToken ? top.id : null;
        setHoveredId(prev => (prev === nextToken ? prev : nextToken));
        // A flag lights its hero, as the hero would.
        const nextHero = top.kind === HOVER_KIND.HERO || top.kind === HOVER_KIND.FLAG ? top.id : null;
        setHoverHeroId(prev => (prev === nextHero ? prev : nextHero));
        hoverLoot(top.kind === HOVER_KIND.LOOT ? top.id : null, true);
    }, []);

    // Loot's hover lives outside the mat's render; a pile hovered as a drag starts is not collected.
    useEffect(() => {
        if (!isDragging) return;
        lastPointRef.current = null;
        hoverLoot(null, false);
    }, [isDragging]);

    const clearHover = useCallback(() => {
        lastPointRef.current = null;
        setHoveredId(null);
        setHoverHeroId(null);
        setFlagsYield(false);
        hoverLoot(null, !document.body.classList.contains('gi-dnd-active'));
    }, []);

    // A press where two Tokens' circles overlap goes to the one hovering would pick, even when no
    // pointer move has lit it yet.
    useEffect(() => {
        const el = rootRef.current;
        return el ? installPressRouting(el, Flags.tokenAtPoint) : undefined;
    }, []);


    // Remembers where each new Token came from, for its pop-out (`MatToken`).
    useEffect(() => watchSpawns(), []);
    useEffect(() => watchRegionSettle(), []);
    useEffect(() => watchEventArrivals(), []);

    // A hero hovered on the mat or on their roster tab: outlined, and their job lights. An open
    // sheet outlines its hero in gold but lights nothing: white is only what the pointer is on.
    const rosterHover = useRosterHover();
    const litHeroId = hoverHeroId || rosterHover || null;
    useEffect(() => {
        lightHeroJob(litHeroId);
        if (!litHeroId) return undefined;
        return EventBus.subscribe(BOARD_EVENTS.HERO_MOVED, () => lightHeroJob(litHeroId), UI_LISTENER);
    }, [litHeroId]);

    // A click on a Token in Demolish mode marks or unmarks it; an engine refusal is said over the
    // Token.
    const handleModeClick = useCallback((instanceId) => {
        if (getMapMode() !== MAP_MODE.DEMOLISH) return;
        const result = flipDemolishMark(instanceId);
        if (result.success || !result.reason) return;
        const instance = BoardState.getTokenById(instanceId);
        EventBus.publish(UI_EVENTS.UI_TOKEN_ALERT, {
            instanceId,
            severity: 'disallow',
            type: 'demolish_refused',
            name: instance ? tokenName(instance.typeId) : null,
            title: result.reason,
            rulesText: null,
            message: result.reason
        });
    }, []);



    // Only a Token that uses reach shows a ring (`showsNearRing`): a camp, a Token that acts on or
    // depends on its neighbours.
    const hoveredCentre = useMemo(() => {
        const t = ringRest.tokenId ? tokens.find(k => k.id === ringRest.tokenId) : null;
        if (!t || !showsNearRing(t.typeId)) return null;
        // A walker's own point is not in `tokens`: read it live.
        const at = t.x == null ? BoardState.getTokenById(t.id) : t;
        return at ? { x: at.x, y: at.y, id: t.id } : null;
    }, [ringRest.tokenId, tokens]);

    /**
     * A work bar for each hero at work, not in a fight, its Token not in the hand, under the Token
     * they stand beside (a Hideout's thief: the camp); and, for the Token the pointer rests on
     * (the hover moment) while a wait runs on it, its wait bar (`wait`) in place of any work bar
     * under it. Waits show nowhere else on the mat.
     */
    const bars = useMemo(() => {
        const byId = new Map(tokens.map(t => [t.id, t]));
        const hovered = restedId && restedId !== carriedId ? byId.get(restedId) : null;
        const waiting = hovered && hovered.x != null && nodeWaitOf(BoardState.getTokenById(restedId)) ? hovered : null;
        const out = [];
        for (const h of heroes) {
            const at = h.siteId ?? h.tokenId;
            if (!h.tokenId || h.combat || h.tokenId === carriedId || at === carriedId || (waiting && at === waiting.id)) continue;
            const t = byId.get(at);
            if (!t || t.x == null) continue;
            out.push({ tokenId: h.tokenId, atId: at, heroId: h.heroId, typeId: t.typeId, x: t.x, y: t.y });
        }
        if (waiting) out.push({ tokenId: waiting.id, atId: waiting.id, heroId: null, typeId: waiting.typeId, x: waiting.x, y: waiting.y, wait: true });
        return out;
    }, [heroes, tokens, carriedId, restedId]);
    /** Each fight: the hero and the enemy Token they are fighting, its Token not in the hand. */
    const fights = useMemo(() => {
        const byId = new Map(tokens.map(t => [t.id, t]));
        const out = [];
        for (const h of heroes) {
            if (!h.tokenId || !h.combat || h.tokenId === carriedId) continue;
            const t = byId.get(h.tokenId);
            if (!t || t.x == null) continue;
            out.push({ tokenId: h.tokenId, heroId: h.heroId, typeId: t.typeId, x: t.x, y: t.y, hx: h.x ?? null, hy: h.y ?? null });
        }
        return out;
    }, [heroes, tokens, carriedId]);
    /** Who is fighting: their health bars draw in the fight layer (`FightBarHost`). */
    const fighters = useMemo(() => ({
        tokens: new Set(fights.map(f => f.tokenId)),
        heroes: new Set(fights.map(f => f.heroId)),
        /** heroId → how far they stand from their enemy, for the bars around the fight button. */
        apart: new Map(fights.filter(f => f.hx != null).map(f => [f.heroId, f.hx - f.x]))
    }), [fights]);
    // Keyed by value, so a walking step redraws no Token or hero for it.
    const platedKey = barsDrawn ? bars.map(p => p.tokenId).sort().join('|') : '';
    const plated = useMemo(() => new Set(platedKey ? platedKey.split('|') : []), [platedKey]);
    // The Tokens a work bar stands under (a Hideout's thief's: the camp robbed): a rested one's name
    // goes under the bar.
    const barredKey = barsDrawn ? [...new Set(bars.map(b => b.atId))].sort().join('|') : '';
    const barred = useMemo(() => new Set(barredKey ? barredKey.split('|') : []), [barredKey]);

    // A camp a thief robs counts as worked too: it stands over the job's area, as a worked Token does.
    const workedBy = useMemo(() => {
        const out = new Map();
        for (const h of heroes) {
            if (!h.tokenId) continue;
            out.set(h.tokenId, h.heroId);
            if (h.siteId && !out.has(h.siteId)) out.set(h.siteId, h.heroId);
        }
        return out;
    }, [heroes]);

    /** Each job in progress, for its task ring. Keyed by value, so a walking step redraws no ring. */
    const artScale = boardScaleAt(fit);
    const taskJobsNow = useMemo(
        () => (ringsDrawn ? taskJobsOf(heroes, tokens, { carriedId, artScale }) : NO_JOBS),
        [ringsDrawn, heroes, tokens, carriedId, artScale]
    );
    const taskKey = taskJobsKey(taskJobsNow);
    const taskJobs = useMemo(() => taskJobsNow, [taskKey]); // eslint-disable-line react-hooks/exhaustive-deps

    /**
     * A camp's reach ring, lit through a hero: the camp of the hero the pointer rests on (or the
     * hero working the Token it rests on, who is outlined as hovered too), after the rings' rest,
     * or at once of a hero hovered on their roster tab or with their sheet open. None while a
     * hovered Token shows its own ring (a camp hovered itself is one), nor for a camp in the hand:
     * `MatRings` draws those.
     */
    const campRing = useMemo(() => {
        if (hoveredCentre) return null;
        const heroId = ringRest.heroId || (ringRest.tokenId ? workedBy.get(ringRest.tokenId) : null) || rosterHover || inspectedHeroId;
        const jobId = heroId ? heroes.find(h => h.heroId === heroId)?.jobId : null;
        const job = jobId && jobId !== carriedId ? BoardState.getTokenById(jobId) : null;
        const camp = job && Camps.isCampLike(job) ? job : null;
        const ring = camp ? Camps.reachRingOf(camp) : null;
        return ring ? { campId: camp.id, ...ring } : null;
    // `tokens`: a camp moved by the player moves its ring (the ring reads the camp's live point).
    }, [hoveredCentre, ringRest.tokenId, ringRest.heroId, carriedId, rosterHover, inspectedHeroId, heroes, tokens, workedBy]); // eslint-disable-line react-hooks/exhaustive-deps
    // Keyed by value, so a hero's walking step does not redraw the ring.
    const campRingKey = campRing ? `${campRing.campId}|${campRing.x}|${campRing.y}|${campRing.r}` : '';
    const campRingShown = useMemo(() => campRing, [campRingKey]); // eslint-disable-line react-hooks/exhaustive-deps

    /**
     * Who is in front of whom: Tokens and flags sorted together; a worked Token in front of every
     * Token and flag at rest; the lifted Token (the hover moment's) frontmost. Every hero is above
     * all of them. The stack
     * keeps each one's place between renders, so a Token that moves changes its own z only
     * (`matLayers.js`), and the answer is the same object while no z changes.
     */
    // Keyed by the worked ids, not the heroes: heroes redraw every walking step.
    const workedKey = [...workedBy.keys()].sort().join('|');
    const [matStack] = useState(createMatStack);
    const order = useMemo(
        () => matStack.order({ tokens, flags: flagPoints, workedIds: workedKey ? workedKey.split('|') : [], hoveredId: liftedId }),
        [matStack, tokens, flagPoints, workedKey, liftedId]
    );
    // Each Token's z goes straight onto its boxes, so a change of place redraws no Token. A
    // layout effect: written in the same commit, before anything is painted.
    const stack = useMemo(() => createStackWriter(), []);
    useLayoutEffect(() => { stack.apply(order.tokenZ, hoveredId, inspectedTokenId); }, [stack, order, hoveredId, inspectedTokenId]);
    // The job areas: over the Tokens at rest, under the worked ones.
    const ringZ = useMemo(() => taskRingZ(order.tokenZ, workedBy.keys()), [order, workedBy]);

    return (
        <div
            ref={rootRef}
            data-mat-board
            data-map-mode={mapMode || undefined}
            className="absolute left-0 top-0"
            style={{ width: mat.w, height: mat.h, '--map-mode-cursor': mapModeCursor(mapMode) || undefined }}
            onPointerMove={handlePointerMove}
            onPointerLeave={clearHover}
        >
            {/**
             * 0: the mat itself, a plain darker surface with a rounded light edge and no soft
             * shadow. With free placement it is the only edge there is, since a Token may stand
             * anywhere on it.
             * ⚠️ While the ground is drawn it covers the surface, so its light edge and inset
             * shading are drawn in the ground's picture instead (`groundScreen.js`, `MAT_EDGE`).
             */}
            <div
                data-mat-surface
                className="absolute left-0 top-0 pointer-events-auto"
                style={{
                    width: mat.w,
                    height: mat.h,
                    zIndex: MAT_Z.SURFACE,
                    borderRadius: MAT_EDGE.radius,
                    backgroundColor: 'rgba(0, 0, 0, 0.22)',
                    border: ground ? `${MAT_EDGE.border}px solid transparent` : MAT_EDGE_CSS.border,
                    boxShadow: '0 0 0 1px rgba(0, 0, 0, 0.35)'
                }}
            />

            {/* `MAT_Z.GROUND`: the ground, under every Token. */}
            {ground && <TerrainCanvas ground={ground} onPicture={groundPictures.set} />}

            {/**
             * `MAT_Z.GROUND_FX` and `MAT_Z.AMBIENT_SKY`: the water's shimmer, gusts and the lava's
             * pulse on the ground; cloud shadows, drifting particles and small birds over the Tokens.
             */}
            <AmbientLife pictures={ground ? groundPictures : null} tokens={tokens} workedBy={workedBy} carriedId={carriedId} />

            {/**
              * At `taskRingZ`: an area round every job in progress, over the Tokens at rest, the
              * ground and those Tokens toned inside it. ⚠️ Before the Tokens and heroes: they win a
              * tie of z.
              */}
            {ringsDrawn && <TaskRings jobs={taskJobs} z={ringZ} resets={resets} />}

            {/**
             * The stack (`MAT_Z.TOKEN_BASE` up): Tokens and what is written on them; flags sort in
             * among them (FlagLayer, below).
             */}
            {ordered.map(t => (
                <MatToken
                    key={t.id}
                    id={t.id}
                    typeId={t.typeId}
                    x={t.x}
                    y={t.y}
                    walkFacing={t.walkFacing}
                    stack={stack}
                    isHovered={hoveredId === t.id}
                    isRested={restedId === t.id}
                    lifted={liftedId === t.id}
                    barred={restedId === t.id && barred.has(t.id)}
                    selected={inspectedTokenId != null && inspectedTokenId === t.id}
                    hasHero={workedBy.has(t.id)}
                    onInspectToken={onInspectToken}
                    onClearInspect={onClearInspect}
                    onOpenRecipes={onOpenRecipes}
                    mapMode={mapMode}
                    onModeClick={handleModeClick}
                    dragging={carriedId === t.id}
                    fightBarHost={fighters.tokens.has(t.id) ? fightBarHost : null}
                    found={findMarkOf(found, 'tokens', t.id)}
                    onPress={handleTokenPress}
                />
            ))}
            <MatTokenGrab pressedRef={pressedRef} grabRef={grabRef} />

            {/* `MAT_Z.STANDING_HERO` and `MAT_Z.WALKING_HERO`: every hero, over every Token and flag. */}
            {heroes.map(h => {
                // A moving hero's point is MatHero's own.
                const place = h.x == null ? { left: null, top: null } : heroPlacement(h);
                const heroFound = findMarkOf(found, 'heroes', h.heroId);
                const animState = heroAnimationState({
                    moving: h.moving, working: h.state === 'working', stuck: h.stuck, combat: h.combat
                });

                return (
                    <MatHero
                        key={h.heroId}
                        heroId={h.heroId}
                        name={h.name}
                        sprite={h.sprite}
                        left={place.left}
                        top={place.top}
                        z={heroZ(h)}
                        outline={heroOutline({
                            hovered: litHeroId === h.heroId || (h.tokenId != null && hoveredId === h.tokenId),
                            selected: inspectedHeroId === h.heroId
                        })}
                        found={heroFound}
                        animationState={animState}
                        moving={h.moving}
                        facing={h.facing}
                        limp={h.limp}
                        fighting={h.combat}
                        hurt={h.hurt}
                        rested={ringRest.heroId === h.heroId}
                        plated={h.tokenId != null && plated.has(h.tokenId)}
                        fightBarHost={fighters.heroes.has(h.heroId) ? fightBarHost : null}
                        fightApart={fighters.apart.get(h.heroId) ?? null}
                    />
                );
            })}

            {/* While a hero is carried, every Token they could be ordered onto lights. */}
            <OrderLighting />
            {/* `MAT_Z.RINGS`: and a marching dashed line from them to where they would be sent. */}
            <OrderDragLine matRef={rootRef} />
            {/* A Token in the hand is drawn where it would land. */}
            <LandingGhost matRef={rootRef} />
            {/* `MAT_Z.RINGS`: with a Token in the hand, its hitbox and its neighbours', brightening where they meet. */}
            {ringsDrawn && <HitboxRings matRef={rootRef} boardTokens={tokens} />}

            {/* `MAT_Z.RINGS`: the reach ring of the Token hovered or in the hand, and its dots. */}
            {ringsDrawn && <MatRings hoveredCentre={hoveredCentre} boardTokens={tokens} matRef={rootRef} />}
            {ringsDrawn && <SupportLinkLayer matRef={rootRef} />}
            {/* `MAT_Z.RINGS`: a camp's reach, while a hero working from it is lit. */}
            {ringsDrawn && <CampReachRing ring={campRingShown} />}
            {/* `MAT_Z.RINGS`: a hero levelling up bursts with rings and sparkles. */}
            {matFxDrawn && <LevelUpFlashLayer heroes={heroes} />}

            {/* `MAT_Z.GROUND_GRID`: with a Token in the hand, the cells it may stand on, under every Token. */}
            <TerrainGridOverlay mat={mat} />

            {/* `MAT_Z.LOOT`: loot on the floor. */}
            <SpriteLayerView />

            {/* `MAT_Z.WORK_BAR`: the bar under each hero at work and their Token, over the loot. */}
            {barsDrawn && <WorkBarLayer bars={bars} />}

            {/* `MAT_Z.FIGHT`: each fight's button between the fighters' bars, which opens the fight panel. */}
            {fights.length > 0 && <FightLayer fights={fights} yieldToTokens={flagsYield} />}
            {/* `MAT_Z.FIGHT`: the fighters' health bars while they fight, over the loot. */}
            <FightBarHost hostRef={setFightBarHost} yieldToTokens={flagsYield} />

            {/* `MAT_Z.FX`: effects standing on the mat (rising numbers, sparks, a knockout). */}
            <MatFxLayer />

            {/* Flags: a spot order's sorted in among the Tokens, a Token order's one above its Token. */}
            <FlagLayer
                flagZ={order.flagZ}
                tokenZ={order.tokenZ}
                inspectedTokenId={inspectedTokenId}
                inspectedHeroId={inspectedHeroId}
                hoverHeroId={litHeroId}
                hoveredTokenId={hoveredId}
                matRef={rootRef}
                yieldToTokens={flagsYield}
            />

            {/* `MAT_Z.CALLOUT`: quick popups over a Token or a refused drop's spot. */}
            {alertsDrawn && <CalloutLayer />}

            {/* `MAT_Z.HERO_BUBBLE`: hero speech bubbles, above every hero. */}
            {speechDrawn && <HeroBubbleLayer heroes={heroes} />}

            {/**
             * A map mode's dashed edge in the mode's colour, above everything and never in the
             * pointer's way. Sized against the mat's fit so it reads the same at any zoom. What a
             * click does is said by the banner on the top bar (`MatModeControls`).
             */}
            {mapMode && (
                <div
                    data-map-mode-edge={mapMode}
                    aria-hidden="true"
                    className="absolute left-0 top-0 pointer-events-none"
                    style={{
                        width: mat.w,
                        height: mat.h,
                        zIndex: MODE_EDGE_Z,
                        borderRadius: MAT_EDGE.radius,
                        border: `${3 / fit}px dashed ${MODE_EDGE_COLOUR[mapMode]}`
                    }}
                />
            )}
        </div>
    );
});

const NO_JOBS = Object.freeze([]);

/** Hovers pile `id` (null: none); the pile the pointer left is collected when `collect`. */
function hoverLoot(id, collect) {
    const left = hoveredLootId();
    if (!setHoveredLoot(id)) return;
    if (left != null && collect) SpriteLayer.collectSprite(left);
}

/** A map mode's edge: above the speech bubbles. */
const MODE_EDGE_Z = MAT_Z.HERO_BUBBLE + 40;

/** The edge's colour per mode: red for Demolish. */
const MODE_EDGE_COLOUR = Object.freeze({
    [MAP_MODE.DEMOLISH]: 'var(--color-ui-red)'
});

/**
 * What the drawing needs of the active Region (`regionGround`): its seed, its stored cell map and
 * its maps' ground. A flat projection, so a load that brings the same Region back compares equal
 * and draws nothing again.
 */
function activeGroundSource() {
    const region = activeRegion();
    return { seed: region?.seed ?? 0, terrain: region?.terrain ?? null, ground: region?.ground ?? null };
}

/**
 * Where a hero's 64 × 128 box goes, in mat units: centred on the hero's own point. A working
 * hero's point is already beside their Token (`HeroMotion.standingSpot`), so there is no
 * per-state offset.
 */
export function heroPlacement({ x, y }) {
    return heroBoxAt({ x, y });
}
