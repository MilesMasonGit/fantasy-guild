import { memo, useEffect, useLayoutEffect, useReducer, useRef, useState, useSyncExternalStore } from 'react';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { BOARD_EVENTS, ALERT } from '../../../systems/board/boardEvents.js';
import { UI_EVENTS, ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import * as BoardCombat from '../../../systems/board/BoardCombat.js';
import { startFightWatch, subscribeMoments } from '../combat/fightWatch.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { artRadiusOf } from '../../../config/matGeometry.js';
import { getTokenType, tokenName } from '../../../config/registries/tokenRegistry.js';
import { isEnemyDef } from '../../../config/registries/enemyProfile.js';
import { MAT_Z } from './matLayers.js';
import { CALLOUT_MS, INPUT_CALLOUT_GAP_MS, TOOL_CALLOUT_GAP_MS, addCallout, anchorKeyOf, calloutText, dueAgain, namesStatus } from './callouts.js';
import { getAllItems, getItem } from '../../../config/registries/itemRegistry.js';
import { toolNeedPhrase } from '../../../config/registries/toolKinds.js';
import { columnPlace, heroColumnAt, heroColumnsVersion, subscribeHeroColumns } from './speechColumns.js';
import { SPAWN_MS } from './spawnMotion.js';
import { useMatFit } from './MatFitContext.jsx';
import { SpeechFrame, speechTailDrop, tailInset } from './SpeechFrame.jsx';
import { keepInMat, guessCalloutSize } from './calloutPlace.js';
import { clearOfFight } from './healthBar.js';
import { tokenSizeFor, TOKEN_SURFACE, boardScaleAt } from '../base/TokenSprite.jsx';
import { SPEECH_TONE } from './speechTone.js';
import { plateUnit, barPlace } from './matMarks.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { isDrawingPaused } from './frameClock.js';
import { startTheftWatch } from './lastTheft.js';
import { stolenWords } from './hideoutCard.js';
import { coinsText } from '../base/coinsText.js';

/** Clear air between the top of a Token's art and the bottom of its callout's tail, in mat units. */
const GAP_PX = 6;

let nextId = 1;

/**
 * The foot of a callout's tail over a Token (or a spot), in mat units: clear of the Token's art,
 * and over its work bar or its fight when it wears one. `at` is `{ x, y, typeId, anchorId }`.
 */
export function calloutTopOf({ x, y, typeId, anchorId = null }, { fit, matH, u }) {
    let top = y - (typeId ? artRadiusOf(typeId) : 0) - GAP_PX;
    // A worked Token near the mat's foot wears its work bar over its head: say it above.
    if (anchorId && BoardState.workerOf(anchorId)) {
        const barTop = barPlace({ x, y, typeId, fit, matH }).top;
        if (barTop < y) top = Math.min(top, barTop - GAP_PX);
        // An enemy in a fight: above its health bar and the fight button, never on them.
        if (getTokenType(typeId)?.enemy) {
            const art = tokenSizeFor(TOKEN_SURFACE.BOARD, typeId, boardScaleAt(fit));
            const boxTop = y - Math.max(artRadiusOf(typeId) * 2, art) / 2;
            top = clearOfFight(top, boxTop, u, speechTailDrop(u) + 2 * u);
        }
    }
    return top;
}

/** Where a callout's top edge goes when it is said under the Token instead (`keepInMat`). */
export const calloutBelowOf = ({ y, typeId }) => y + (typeId ? artRadiusOf(typeId) : 0) + GAP_PX;

const NO_SUBSCRIPTION = () => () => {};


/**
 * Quick popups over the mat, in the speech family's frame (`SpeechFrame`), red for a refusal: "! Spawned Oak Tree" over the spawner, an effect's name
 * over the Token it fired on, "Needs Pickaxe" over a Token a hero passed over for want of the tool, "Needs Oak Seedling" over a Stump as it stops
 * for want of one, "Copper Vein exhausted" over a Token run dry and resting, a Token's new name
 * ("Oak Tree", "Sawmill built") over it as it becomes it, "+3 Oak mastery" over a Token a Laboratory has just studied,
 * "Demolished Oak Tree" where a demolished Token stood, "Summoned Small Slime is spent" where a
 * Summoned worker out of charges stood, and the reason
 * for a refused action (a drop, a shrink that left a Token crowded) over the spot or
 * Token involved. Refusals are never notifications.
 * They appear, hold for a moment and fade (`callout-pop` in `components.css`); nothing to click,
 * and the pointer passes straight through. One layer and one subscription per event for the
 * whole mat, however many Tokens are drawn.
 * A Token used up is said here, where it stood ("Oak Forest used up"); an enemy beaten and
 * level-ups are not: the hero says those (`HeroBubbleLayer`).
 * Over a Token whose hero is speaking, the callouts go on top of the hero's stack, one column
 * (`speechColumns.js`). Only while a callout is up does a change to that stack redraw this.
 */
export const CalloutLayer = memo(function CalloutLayer() {
    const [callouts, setCallouts] = useState([]);
    const timers = useRef(new Map());
    const layerRef = useRef(null);
    const sizesRef = useRef(new Map());     // group key → its measured {w, h}
    const [, remeasured] = useReducer(n => n + 1, 0);

    useEffect(() => {
        const pending = timers.current;
        const toolSaidAt = new Map();   // instanceId → when "Needs Pickaxe" was last said over it
        const growthSaidAt = new Map(); // instanceId → when "Needs Oak Seedling" was last said over it
        /** Whether a reminder over `instanceId` is due; if so, noted as said now. Never while drawing is paused. */
        const remind = (saidAt, instanceId, gapMs) => {
            if (isDrawingPaused()) return false;
            const now = Date.now();
            if (!dueAgain(saidAt.get(instanceId) ?? null, now, gapMs)) return false;
            if (saidAt.size > 256) {
                for (const [id, at] of saidAt) if (dueAgain(at, now, gapMs)) saidAt.delete(id);
            }
            saidAt.set(instanceId, now);
            return true;
        };
        // ⚠️ Nothing is said while drawing is paused (a hidden window): a bubble's `callout-pop`
        // animation, once a layout read in the hidden page has started it, keeps the bubble alive
        // after its timer takes it away, until the page draws again.
        const say = ({ anchorId = null, x = null, y = null, typeId = null, text, tone = SPEECH_TONE.PLAIN }) => {
            if (!text || isDrawingPaused()) return;
            const anchor = anchorId ? BoardState.getTokenById(anchorId) : null;
            const at = anchor ? { x: anchor.x, y: anchor.y, typeId: anchor.typeId } : { x, y, typeId };
            if (!Number.isFinite(at.x) || !Number.isFinite(at.y)) return;
            const id = nextId++;
            const entry = { id, key: anchorKeyOf({ anchorId: anchor ? anchorId : null, ...at }), anchorId: anchor ? anchorId : null, ...at, text, tone };
            setCallouts(list => addCallout(list, entry));
            pending.set(id, setTimeout(() => {
                pending.delete(id);
                setCallouts(list => list.filter(c => c.id !== id));
            }, CALLOUT_MS));
        };
        const unsubs = [
            // Said as the new Token lands: over the spawner, the callout would hide its hop out of it.
            EventBus.subscribe(BOARD_EVENTS.TOKEN_SPAWNED, (p) => {
                if (!p?.spawnerId || !p.name) return;
                const id = nextId++;
                pending.set(id, setTimeout(() => {
                    pending.delete(id);
                    say({ anchorId: p.spawnerId, text: calloutText.spawned(p.name) });
                }, SPAWN_MS));
            }, UI_LISTENER),
            EventBus.subscribe(BOARD_EVENTS.EFFECT_FIRED, (p) => {
                if (!p?.instanceId || !p.title) return;
                if (BoardCombat.getFight(p.instanceId) && namesStatus(p.title)) return;
                say({ anchorId: p.instanceId, text: calloutText.effect(p.title) });
            }, UI_LISTENER),
            // A fight: an enemy's special move by name over its bar (a plain hit, named or not, is the
            // fight window's and the log's to say), and a status landing on an enemy over its bar (one
            // landing on a hero is the hero's to say, `HeroBubbleLayer`).
            subscribeMoments((m) => {
                if (m?.move && m.special && m.by === 'enemy' && m.instanceId != null) say({ anchorId: m.instanceId, text: m.move });
            }),
            EventBus.subscribe(ENGINE_EVENTS.STATUS_APPLIED, (p) => {
                if (p?.targetType === 'enemy' && p.targetId != null && p.statusId) say({ anchorId: p.targetId, text: calloutText.statusLands(p.statusId) });
            }, UI_LISTENER),
            // A flag passed this Token over for want of a tool: the Token says which, now and then.
            EventBus.subscribe(BOARD_EVENTS.TOOL_NEEDED, (p) => {
                if (!p?.instanceId || !p.kind) return;
                if (!remind(toolSaidAt, p.instanceId, TOOL_CALLOUT_GAP_MS)) return;
                say({ anchorId: p.instanceId, text: calloutText.needsTool(toolNeedPhrase(p, getAllItems())), tone: SPEECH_TONE.CANT });
            }, UI_LISTENER),
            // A Token run dry that rests and comes back: said over it as it rests.
            EventBus.subscribe(BOARD_EVENTS.TOKEN_RESTING, (p) => {
                if (!p?.instanceId || !p.typeId) return;
                say({ anchorId: p.instanceId, x: p.x, y: p.y, typeId: p.typeId, text: calloutText.exhausted(tokenName(p.typeId)) });
            }, UI_LISTENER),
            // A theft, said where the thief works: what was taken, over the camp; the catch (in the
            // refusal's red) over the guard on top of it, above its fight. The Hideout with no camp.
            EventBus.subscribe(BOARD_EVENTS.THEFT, (p) => {
                if (!p?.instanceId) return;
                const camp = tokenName(p.campTypeId) || 'the camp';
                const at = (id) => (id && BoardState.getTokenById(id) ? id : null);
                const over = at(p.campId) || p.instanceId;
                if (p.caught) {
                    say({ anchorId: at(p.guardId) || over, text: calloutText.caught(camp), tone: SPEECH_TONE.CANT });
                    return;
                }
                const items = stolenWords(p.items, (id) => getItem(id)?.name || id);
                say({ anchorId: over, text: calloutText.stole(items, camp) });
            }, UI_LISTENER),
            // A Laboratory's study, said over the Token studied (not the Laboratory): the XP its kind gained.
            EventBus.subscribe(BOARD_EVENTS.STUDIED, (p) => {
                if (!p?.nodeId || !(p.gained > 0)) return;
                say({ anchorId: p.nodeId, text: calloutText.studied(p.gained, p.kindName || p.kind) });
            }, UI_LISTENER),
            // A Token that has just become another (built, grown, grown back, turned): its new name
            // over it, with the glow it appears in (`TokenGlows`).
            EventBus.subscribe(BOARD_EVENTS.TOKEN_TRANSFORMED, (p) => {
                if (!p?.instanceId || !p.typeId) return;
                say({ anchorId: p.instanceId, text: calloutText.became(tokenName(p.typeId), p.cause) });
            }, UI_LISTENER),
            // A Stump stops for want of its seedling: it says which as it stops, in the same look.
            EventBus.subscribe(BOARD_EVENTS.GROWTH_ALERT_CHANGED, (p) => {
                if (!p?.instanceId || p.alert !== ALERT.GROW_NEEDS_ITEM || !p.needs?.length) return;
                if (!remind(growthSaidAt, p.instanceId, INPUT_CALLOUT_GAP_MS)) return;
                say({ anchorId: p.instanceId, text: calloutText.needsInput(p.needs.map(id => getItem(id)?.name || id).join(', ')), tone: SPEECH_TONE.CANT });
            }, UI_LISTENER),
            // The Token is gone by now: said where it stood, over where its art was.
            EventBus.subscribe(BOARD_EVENTS.TOKEN_DEMOLISHED, (p) => {
                if (p?.typeId) say({ x: p.x, y: p.y, typeId: p.typeId, text: calloutText.demolished(tokenName(p.typeId)) });
            }, UI_LISTENER),
            // A Token used up is gone by now: said where it stood, whoever spent it. An enemy is
            // beaten, not used up: the hero who beat it says so (`HeroBubbleLayer`).
            EventBus.subscribe(BOARD_EVENTS.TOKEN_DEPLETED, (p) => {
                if (!p?.typeId || isEnemyDef(getTokenType(p.typeId))) return;
                say({ x: p.x, y: p.y, typeId: p.typeId, text: calloutText.usedUp(tokenName(p.typeId)) });
            }, UI_LISTENER),
            // A Summoned worker out of charges is gone by now: said where it stood.
            EventBus.subscribe(BOARD_EVENTS.SUMMON_CHANGED, (p) => {
                if (p?.change !== 'left' || p.reason !== 'spent' || !p.name) return;
                say({ x: p.x, y: p.y, typeId: p.typeId, text: calloutText.summonSpent(p.name) });
            }, UI_LISTENER),
            // A Foundation handed back to the Shop is gone too: what came back, said where it stood.
            EventBus.subscribe(ENGINE_EVENTS.TOKEN_REFUNDED, (p) => {
                if (!p?.typeId) return;
                const lines = (p.price || []).map(l => `${l.quantity} ${getItem(l.itemId)?.name || l.itemId}`);
                if (p.coins > 0) lines.push(coinsText(p.coins));
                say({ x: p.x, y: p.y, typeId: p.typeId, text: calloutText.refunded(lines) });
            }, UI_LISTENER),
            // A drop the mat refused names a point, not a Token: say why where it was aimed. A
            // Token a shrunk mat left crowded says so over itself.
            EventBus.subscribe(BOARD_EVENTS.TILE_EVENT_ALERT, (p) => {
                if (p?.type === 'drop_rejected') say({ x: p.x, y: p.y, text: p.rulesText || p.title || p.message, tone: SPEECH_TONE.CANT });
                else if (p?.type === 'resize_crowded' && p.instanceId) say({ anchorId: p.instanceId, text: p.title || p.message, tone: SPEECH_TONE.CANT });
            }, UI_LISTENER),
            // The screen's own refusals (the Guild Hall dragged off, a drop or claim refused): over
            // the Token involved, or at the mat point it names.
            EventBus.subscribe(UI_EVENTS.UI_TOKEN_ALERT, (p) => {
                if (p) say({ anchorId: p.instanceId || null, x: p.x, y: p.y, text: p.title || p.message, tone: SPEECH_TONE.CANT });
            }, UI_LISTENER)
        ];
        const stopWatch = startFightWatch();
        // The Hideout card's last theft is heard from here, the one layer always on the mat.
        startTheftWatch();
        return () => {
            unsubs.forEach(u => u());
            stopWatch();
            for (const t of pending.values()) clearTimeout(t);
            pending.clear();
        };
    }, []);

    useSyncExternalStore(callouts.length ? subscribeHeroColumns : NO_SUBSCRIPTION, heroColumnsVersion);
    const fit = useMatFit() || 1;
    const u = plateUnit(fit);
    const mat = useMatSize();

    // Each group measured once its lines change, so it can be kept inside the mat. Before paint, so
    // a first guess is never seen.
    const measureKey = callouts.map(c => `${c.key}:${c.id}`).join('|');
    useLayoutEffect(() => {
        const root = layerRef.current;
        const sizes = sizesRef.current;
        if (!root) { sizes.clear(); return; }
        let changed = false;
        const seen = new Set();
        for (const el of root.querySelectorAll('[data-callout-group]')) {
            const key = el.getAttribute('data-callout-group');
            seen.add(key);
            const size = { w: el.offsetWidth, h: el.offsetHeight };
            if (!size.w || !size.h) continue;
            const old = sizes.get(key);
            if (!old || Math.abs(old.w - size.w) > 1 || Math.abs(old.h - size.h) > 1) {
                sizes.set(key, size);
                changed = true;
            }
        }
        for (const key of [...sizes.keys()]) if (!seen.has(key)) sizes.delete(key);
        if (changed) remeasured();
    }, [measureKey]);

    if (!callouts.length) return null;
    const inset = tailInset(u);

    const groups = new Map();
    for (const c of callouts) {
        if (!groups.has(c.key)) groups.set(c.key, []);
        groups.get(c.key).push(c);
    }

    return (
        <div
            ref={layerRef}
            data-callouts
            className="absolute left-0 top-0 w-0 h-0 pointer-events-none"
            style={{ zIndex: MAT_Z.CALLOUT }}
        >
            {[...groups.entries()].map(([key, list]) => {
                const { x: ownX, anchorId } = list[0];
                const ownTop = calloutTopOf(list[0], { fit, matH: mat.h, u });
                const column = columnPlace(
                    { x: ownX, top: ownTop },
                    anchorId ? heroColumnAt(anchorId) : null
                );
                const size = sizesRef.current.get(key) || guessCalloutSize(list.map(c => c.text));
                const { x, top, dx, below } = keepInMat({ ...column, ...size, belowTop: calloutBelowOf(list[0]) }, mat);
                // Moved across, the tail still points at the Token; said below it, there is none.
                const tailLeft = `clamp(${inset}px, calc(50% - ${dx}px), calc(100% - ${inset}px))`;
                return (
                    <div
                        key={key}
                        data-callout-group={key}
                        className="absolute flex flex-col-reverse items-center gap-1"
                        style={{ left: 0, top: 0, transform: `translate(${x}px, ${top}px) translate(-50%, -100%)` }}
                    >
                        {list.map(c => (
                            <SpeechFrame key={c.id} data-callout={c.text} tone={c.tone} u={u} tail={!below} tailLeft={tailLeft} className="callout-bubble whitespace-nowrap ui-text-title font-bold">
                                {c.text}
                            </SpeechFrame>
                        ))}
                    </div>
                );
            })}
        </div>
    );
});
