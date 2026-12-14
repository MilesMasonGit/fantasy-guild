import { useCallback, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { BOARD_EVENTS, ALERT } from '../../../systems/board/boardEvents.js';
import * as SpawnerSystem from '../../../systems/board/SpawnerSystem.js';
import * as Growth from '../../../systems/board/Growth.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { enemyProfileOf } from '../../../config/registries/enemyProfile.js';
import { subscribeToken, subscribeEvery } from './tokenEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { Bubble } from './Bubble.jsx';
import { HealthBar } from './HealthBar.jsx';
import { enemyBarPlace, fightBarShift } from './healthBar.js';
import { BubbleSprites, hasBubbleSprite } from './RecipeBubble.jsx';
import { hoverBubbleOf } from './dropBubble.js';
import { isCapSeen, seeCap, capAlertNow } from './capSeen.js';
import { TokenSpeech, PickSkill, MarkedBadge } from './TokenBadges.jsx';
import { pickWordsOf } from './hoverMoment.js';
import { problemOf, problemShort, centreMarkPx, severityOfTone, toneOfSeverity } from './problemMark.js';
import { needsAbout, subscribeBubbles } from './speechBubbles.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { isGearOnlyAlert } from './centreAlert.js';
import { createWorkBar, shareWorkBar } from './workBar.js';
import { plateUnit } from './matMarks.js';
import { useMatFit } from './MatFitContext.jsx';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as BoardCombat from '../../../systems/board/BoardCombat.js';
import { isEnemyDef } from '../../../config/registries/isEnemyDef.js';

/** The gap in a row, in mat units. */
const ROW_GAP_U = 4;
/** A hurt enemy's health off its Token, as the bar reads it, or null for a whole one. */
function keptHealth(instanceId) {
    const hp = instanceId ? BoardCombat.enemyHealthOf(BoardState.getTokenById(instanceId)) : null;
    return hp && hp.current < hp.max ? { cur: hp.current, max: hp.max } : null;
}

/** What heroes need of Token `instanceId`, as one comparable string ('' for nothing). */
function needsKeyOf(instanceId) {
    if (!instanceId) return '';
    return needsAbout(instanceId).map(n => `${n.reason}:${n.tone}:${n.text}`).join('|');
}

/**
 * One alert channel of Token `instanceId`: read now (`readNow`), then kept from `event`, which says
 * each change. Returns the alert and its setter.
 */
function useAlertChannel(instanceId, event, readNow) {
    const [value, setValue] = useState(() => (instanceId ? readNow(instanceId) : null));
    useEffect(() => {
        if (!instanceId) return undefined;
        setValue(readNow(instanceId));
        return subscribeToken(event, instanceId, (p) => {
            setValue(p?.alert ? { alert: p.alert, needs: p.needs || [] } : null);
        });
        // ⚠️ `instanceId` only: each caller passes a fixed event and reader.
    }, [instanceId]); // eslint-disable-line react-hooks/exhaustive-deps
    return [value, setValue];
}

/** A bar in the fight layer takes the pointer as the fight's plate does (`FightBarHost`). */
const PLATE_POINTER = 'var(--plate-pointer, auto)';

/**
 * TokenBubbles: what is drawn on a Token's box besides its art. The mat shows that something is
 * happening and what is wrong, and no numbers, and nothing on it has a tooltip: the reasons are
 * on the Token's card (docs/active/concept_playmat_declutter.md §3, §11, §12, §15):
 * - **The work bar's model** (`workBar.js`): fed here from the Token's engine events and drawn
 * under the Token and its hero (`WorkBarLayer`) with the time one cycle takes. Fills each cycle on
 * the shared step clock; empty again on `CYCLE_COMPLETE`. Any engine alert on the worked Token
 * stops the cycle, so the bar holds there, grey.
 * - **The speech** over the art (`TokenSpeech`): a Token still waiting for its choice (a recipe,
 *   a build, a crop, a camp, a node) shows its skill's icon in a gold bubble at all times, a click on
 *   it opening the card on its list (`gear.onClick`); a Token
 *   stopped says why at all times, in its one reason bubble ("Needs Copper Ore", "No room"), gold
 *   while it will clear by itself and red while only the player can clear it (`problemMark.js`);
 *   while the pointer rests on a Token, what it works toward (a Hideout's camp, a Laboratory's
 *   kind, a Foundation's building, a shrine's prayer), else its most likely drop (`dropBubble.js`).
 *   The reason is the worst of the engine's alert, a spawner's stuck alert (`SPAWNER_ALERT_CHANGED`,
 *   read once on mount), a growing Token's (a Stump that needs its Forest or a seedling:
 *   `GROWTH_ALERT_CHANGED`, likewise) and what heroes stopped at it need (bait, arrows, a level:
 *   `speechBubbles.needsAbout`). A spawner's full-cap reason goes once the pointer has rested on it
 *   (`capSeen.js`).
 * - **The centre** holds one thing at a time: a Token marked for demolition, its demolition badge;
 *   otherwise, rested on a Token still waiting for its choice, its skill icon.
 * - **Enemy health bar** (above the box): in a fight, while an enemy is below full health (its
 * resting heal says each step, `BoardCombat.rest`), and while an enemy is hovered. In a fight
 * the mat hands it `fightBar` (`{ host, left, top }`: the fight layer's node and this box's
 * corner in mat units) and the bar draws there, over the loot (`FightBarHost`).
 * `isHovered` is the mat's rest (the hover moment, `useHoverRest`), not the bare hover: the
 * pointer has stayed on the Token for a moment, so a sweep across the mat mounts none of the rested
 * things. `speechAnchor` is where the speech stands: the art's drawn top edge, clear of its float.
 * - While the Token is dragged: nothing.
 * Pressing anything here that takes the pointer grabs the Token (`dragProps`).
 * The subscriptions are keyed on the Token and nothing else: hovering, the alert, the hero and
 * the fresh `token` object the mat builds on every state change must not tear them down or stop
 * the bar; what the handlers read lives in `liveRef`. They go through `tokenEvents.js`, so every
 * Token shares one bus subscription per event type.
 */
export const TokenBubbles = ({
    instanceId = null,
    token = null,
    isHovered = false,
    isDragging = false,
    boxPx = 128,
    artPx = null,
    artUnit = 2,
    x = null,
    y = null,
    gear = null,
    skill = null,
    speechAnchor = null,
    marked = false,
    fightBar = null,
    dragProps = null
}) => {
    const typeId = token?.typeId ?? null;
    const hasHero = !!token?.heroId;
    const alert = token?.alert ?? null;
    // Every engine alert on a worked Token means its cycle is not running.
    const blocked = hasHero && !!alert;

    // A fight shows HP, not a work bar. Guessed from the Token (an enemy) until the engine's
    // first progress says otherwise.
    const [combat, setCombat] = useState(() => isEnemyDef(getTokenType(typeId)));
    const [hp, setHp] = useState(() => keptHealth(instanceId));
    const combatRef = useRef(combat);
    const hpRef = useRef(hp);
    const enemyHp = useMemo(() => enemyProfileOf(getTokenType(typeId))?.hp ?? null, [typeId]);

    const liveRef = useRef({ hasHero, blocked });
    liveRef.current = { hasHero, blocked };

    const [bar] = useState(() => createWorkBar());
    // The work bar layer draws it: shared from the commit on, before the layer attaches its fill.
    useLayoutEffect(() => (instanceId ? shareWorkBar(instanceId, bar) : undefined), [instanceId, bar]);

    useEffect(() => {
        if (!instanceId) return undefined;

        const setFight = (on) => {
            if (combatRef.current === on) return;
            combatRef.current = on;
            setCombat(on);
        };

        const apply = (p) => {
            if (p?.combat) {
                bar.freeze();
                setFight(true);
                const next = { cur: p.enemyHp, max: p.enemyMaxHp };
                const prev = hpRef.current;
                if (!prev || prev.cur !== next.cur || prev.max !== next.max) {
                    hpRef.current = next;
                    setHp(next);
                }
                return;
            }
            // A plain cycle. A payload with no cycle time (a reset) keeps the one the bar knew.
            if (p?.cycleTimeMs) setFight(false);
            if (liveRef.current.blocked) return;   // held while blocked
            bar.progress(p, liveRef.current.hasHero);
        };

        // A Many Hands station's second recipe finishing is the card's to show, never this bar's.
        const onCycleComplete = (p) => {
            if (p?.lane === 2 || liveRef.current.blocked || combatRef.current) return;
            bar.complete(liveRef.current.hasHero);
        };

        const unsubs = [
            subscribeToken(BOARD_EVENTS.PROGRESS, instanceId, apply),
            subscribeToken(BOARD_EVENTS.CYCLE_COMPLETE, instanceId, onCycleComplete),
            subscribeToken(BOARD_EVENTS.TILE_CHANGED, instanceId, () => bar.freeze())
        ];

        return () => {
            bar.reset();
            unsubs.forEach(u => u());
        };
        // ⚠️ `instanceId` ONLY (the bar is this component's own): everything else is read from refs.
    }, [instanceId, bar]);

    // Staffing and the block: the hero gone, the bar starts over next time; blocked, it holds.
    useEffect(() => {
        if (!hasHero) {
            bar.reset();
            // An enemy keeps its damage when its fight ends, and heals back while resting.
            const kept = keptHealth(instanceId);
            if (hpRef.current?.cur !== kept?.cur || hpRef.current?.max !== kept?.max) { hpRef.current = kept; setHp(kept); }
            return;
        }
        if (blocked) bar.freeze();
    }, [instanceId, hasHero, blocked, bar]);

    // The engine decides when a spawner is stuck and says so on the change; nothing polls.
    const [stuck, setStuck] = useAlertChannel(instanceId, BOARD_EVENTS.SPAWNER_ALERT_CHANGED, SpawnerSystem.spawnerAlertOf);

    // A growing Token waits on its own channel: a Stump with no Forest in reach, or no seedling.
    const [growth, setGrowth] = useAlertChannel(instanceId, BOARD_EVENTS.GROWTH_ALERT_CHANGED, Growth.growthAlertOf);

    // ⚠️ A catch-up plays on a quiet bus, and the engine says an alert only when it changes: a
    // change made then is never said again. Its end says `GAME_RESET`, so both are read back.
    useEffect(() => {
        if (!instanceId) return undefined;
        return subscribeEvery(ENGINE_EVENTS.GAME_RESET, () => {
            setStuck(SpawnerSystem.spawnerAlertOf(instanceId));
            setGrowth(Growth.growthAlertOf(instanceId));
            if (!liveRef.current.hasHero) {
                const kept = keptHealth(instanceId);
                hpRef.current = kept;
                setHp(kept);
            }
        });
        // The setters are `useState`'s, stable for the component's life: only `instanceId` re-runs it.
    }, [instanceId, setStuck, setGrowth]);

    // A full Token cap, once the pointer has rested on this spawner, is seen and not drawn until
    // the cap frees and fills again (`capSeen.js`).
    const [capSeen, setCapSeen] = useState(() => (instanceId ? isCapSeen(instanceId) : false));
    useEffect(() => {
        if (instanceId) setCapSeen(capAlertNow(instanceId, stuck?.alert ?? null));
    }, [instanceId, stuck]);
    const capFull = stuck?.alert === ALERT.SPAWN_MAT_FULL;
    useEffect(() => {
        if (!isHovered || !capFull || !instanceId) return;
        seeCap(instanceId);
        setCapSeen(true);
    }, [isHovered, capFull, instanceId]);
    const spawner = capFull && capSeen ? null : stuck;

    // What heroes stopped at this Token need, from their bubbles: read as one string, so only a
    // change to this Token's needs redraws it.
    const needsKey = useSyncExternalStore(subscribeBubbles, useCallback(() => needsKeyOf(instanceId), [instanceId]));
    const heroNeeds = useMemo(() => (needsKey ? needsAbout(instanceId).map(n => ({ kind: n.reason, severity: severityOfTone(n.tone), text: n.text })) : null), [needsKey, instanceId]);

    // A choice waiting is said by its "Pick ..." speech, not as a reason.
    const shown = alert && gear?.show && isGearOnlyAlert(alert) ? null : alert;
    const problem = useMemo(() => problemOf({ alert: shown, spawner, growth, heroNeeds, typeId }), [shown, spawner, growth, heroNeeds, typeId]);

    // What an item shortage names changes with the Bank, under the same alert: read again then.
    const [, reread] = useReducer(n => n + 1, 0);
    const readsBank = problem?.kind === ALERT.INPUTS || problem?.kind === ALERT.NO_RECIPE;
    useEffect(() => (readsBank ? EventBus.subscribe(ENGINE_EVENTS.INVENTORY_UPDATED, reread, UI_LISTENER) : undefined), [readsBank]);

    const barUnit = plateUnit(useMatFit() || 1);

    // Read once as the rest begins (and again if its hero or recipe changes under it), never per frame.
    const heroId = token?.heroId ?? null;
    const gearRecipe = gear?.recipe ?? null;
    const gearPulsing = !!gear?.pulsing;
    const dropIds = useMemo(() => {
        if (!isHovered || marked || !instanceId) return null;
        return hoverBubbleOf(instanceId, typeId, gear);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isHovered, marked, instanceId, typeId, heroId, gearRecipe, gear?.show, gear?.isField, gearPulsing]);

    if (isDragging) return null;

    const fight = hasHero && combat;
    // The bar's numbers: the fight's, else a full enemy (an enemy nobody fights is whole).
    const barHp = hp ?? (enemyHp ? { cur: enemyHp, max: enemyHp } : null);
    // A hurt enemy shows its bar at rest until it has healed, as a hurt hero does.
    const hurt = !!hp && hp.cur < hp.max;
    const showHp = (fight || hurt || (isHovered && !!enemyHp)) && !!barHp && barHp.max > 0;
    const reasonText = problem && !fight && !marked ? problemShort(problem, instanceId) : '';
    const reason = reasonText
        ? { text: reasonText, kind: problem.kind, severity: problem.severity, tone: toneOfSeverity(problem.severity) }
        : null;
    const centreStyle = { left: 0, width: boxPx, top: boxPx / 2, transform: 'translateY(-50%)', gap: ROW_GAP_U };
    // The art's top edge in the box (the art is centred in it), while its drawn edge is not known.
    const anchor = speechAnchor ?? (boxPx - (artPx ?? boxPx)) / 2;
    // A marked Token runs no recipe, so it waits for no choice.
    const waiting = !!gear?.show && !!gear.pulsing && !marked;
    const pick = waiting ? { skill, words: pickWordsOf(gear, skill) } : null;
    const pickSkill = waiting && isHovered && skill ? skill : null;
    // Resting on a Token: what it works toward, else its most likely drop (`dropBubble.js`).
    const dropShown = !!dropIds && hasBubbleSprite(dropIds);
    const dropProps = dropShown ? { 'data-drop-bubble': dropIds.join(' ') } : null;

    return (
        <>
            {showHp && (() => {
                const bar = enemyBarPlace(boxPx, barUnit);
                const body = fight ? BoardState.heroBodyOf(token.heroId) : null;
                const away = body?.side === -1 ? 1 : -1;
                // Beside its hero, out of the fight button's way.
                const place = body && Number.isFinite(body.x) && Number.isFinite(x)
                    ? { ...bar, left: bar.left + away * fightBarShift(body.x - x, barUnit) }
                    : bar;
                const el = (
                    <HealthBar
                        who="enemy"
                        of={instanceId}
                        cur={barHp.cur}
                        max={barHp.max}
                        u={barUnit}
                        outward={body ? away : 0}
                        style={fightBar
                            ? { ...place, left: fightBar.left + place.left, top: fightBar.top + place.top, pointerEvents: PLATE_POINTER }
                            : place}
                        dragProps={dragProps}
                    />
                );
                return fightBar ? createPortal(el, fightBar.host) : el;
            })()}

            <TokenSpeech
                instanceId={instanceId}
                pick={pick}
                onPick={gear?.onClick}
                onPickMenu={gear?.onMenu}
                reason={reason}
                drop={dropShown ? <BubbleSprites ids={dropIds} u={barUnit} /> : null}
                dropProps={dropProps}
                anchor={anchor}
                boxPx={boxPx}
                u={barUnit}
                x={x}
                y={y}
            />

            {(marked || pickSkill) && (
                <div
                    data-bubble-row="centre"
                    className="absolute z-20 flex items-center justify-center pointer-events-none"
                    style={centreStyle}
                >
                    {marked ? (
                        <Bubble of={instanceId} kind="marked" inline dragProps={dragProps}>
                            <MarkedBadge />
                        </Bubble>
                    ) : (
                        <PickSkill skill={pickSkill} px={centreMarkPx(artUnit)} artUnit={artUnit} />
                    )}
                </div>
            )}
        </>
    );
};
