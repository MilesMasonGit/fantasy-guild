import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { MAT_Z } from './matLayers.js';
import { addMoment, liveMoments, heroLinesOf, momentText, speaksMoment } from './heroSpeech.js';
import { dismissBubble, bubblesOf, registerRebuild, startSpeechBubbles, subscribeBubbles, bubblesVersion } from './speechBubbles.js';
import { raiseNeedsItem, rebuildNeedsItem, raiseNeedsLevel } from './heroNeeds.js';
import { floatsOf, anyFloats, subscribeFloats } from './levelUpFloats.js';
import { LevelUpFloats } from './LevelUpFloat.jsx';
import { useMatFit } from './MatFitContext.jsx';
import { tokenSizeFor, TOKEN_SURFACE, boardScaleAt } from '../base/TokenSprite.jsx';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { CALLOUT_MS } from './callouts.js';
import * as HeroMotion from '../../../systems/board/HeroMotion.js';
import { layoutStacks, bubbleAnchorY } from './bubbleLayout.js';
import { useMatSize } from '../../hooks/useMatSize.js';
import { walkerGlide } from './walkerGlide.js';
import { publishHeroColumns } from './speechColumns.js';
import { SpeechFrame, tailInset, speechTailDrop } from './SpeechFrame.jsx';
import { clearOfFight } from './healthBar.js';
import { SPEECH_TONE } from './speechTone.js';
import { plateUnit } from './matMarks.js';
import { subscribeHints, hintsShowing } from './dragHints.js';
import { onPoll } from './frameClock.js';
import { areCommitsHeld, isCatchingUp, whenCommitsReleased } from '../../hooks/commitHold.js';
import { t as tr } from '../../../i18n/index.js';

/** How often lines are re-read and expired ones cleared. */
const REFRESH_MS = 500;

/** Before a stack has been measured: a guess from its text, in mat units. */
const GUESS_CHAR_PX = 6.3;
const GUESS_PAD_PX = 16;
const GUESS_ROW_PX = 22;
const ROW_GAP_PX = 4;
/** A level-up float: the icon (16 art pixels) beside a number of about four characters. */
const GUESS_FLOAT_ART_PX = 40;
const GUESS_FLOAT_ROW_ART_PX = 22;
const guessSize = (stack, floats, unit) => {
    const floatW = floats.length * GUESS_FLOAT_ART_PX * unit;
    const textW = stack.length ? Math.max(...stack.map(b => b.text.length)) * GUESS_CHAR_PX + GUESS_PAD_PX : 0;
    const rows = stack.length + (floats.length ? 1 : 0);
    return {
        w: Math.max(floatW, textW),
        h: (floats.length ? GUESS_FLOAT_ROW_ART_PX * unit : 0) + stack.length * GUESS_ROW_PX + (rows - 1) * ROW_GAP_PX
    };
};

/**
 * Speech bubbles, above every hero's head.
 * One layer over the whole mat, so a bubble is never hidden by a Token, a flag or another
 * hero. Each stack is placed from the same point `MatHero` uses and glides with it for one
 * tick while the hero walks, a screen pixel a jump as the hero does, so it stays over the head. A
 * moment is not clickable: the pointer passes straight through to whatever is beneath, so dragging
 * a hero or their flag is never blocked. A waiting bubble (`speechBubbles.js`) takes the pointer
 * only to go: hovering or clicking it dismisses it at once.
 * A hero who has just levelled a skill has its icon and number floating at the top of their
 * stack (`levelUpFloats.js`, `LevelUpFloat.jsx`), drawn with the speech so it follows the hero
 * and is kept off the other stacks the same way.
 * Heroes speak of **moments** (a status landing on them in a fight), timed and gone by themselves
 * (`heroSpeech.js`), and of what waits for the player (a station out of Coal, fish above their
 * level: `heroNeeds.js`), until hovered, clicked or no longer needed. A need about
 * the Token a hero stands at is that Token's reason bubble's to say, so the hero says it only away
 * from it. A hero with no task wears a gold "Idle" bubble at rest. Routine moments are filtered out by `speaksMoment`,
 * and every line with its status is listed in `docs/reference/speech_bubble_lines.md`.
 * Stacks are kept off each other and inside the mat (`bubbleLayout.js`); a nudged stack's
 * little tail still points at its hero.
 */
export const HeroBubbleLayer = ({ heroes }) => {
    const [now, setNow] = useState(() => Date.now());
    const momentsRef = useRef(new Map());   // heroId → moments, oldest first
    const layerRef = useRef(null);
    const sizesRef = useRef(new Map());     // heroId → measured {w, h} of its stack
    const [, setSizeTick] = useState(0);
    const mat = useMatSize();
    // The hero's art size in mat units, as `MatHero` draws it.
    const fit = useMatFit();
    const artUnit = boardScaleAt(fit);
    const artPx = tokenSizeFor(TOKEN_SURFACE.BOARD, 1, artUnit);
    // The frames' unit: one screen pixel in mat units (`plateUnit`).
    const u = plateUnit(fit || 1);
    const inset = tailInset(u);

    // `kind` is the moment's entry in `MOMENT_SPOKEN`: routine ones stay
    // silent.
    const say = (heroId, kind, moment, ttlMs) => {
        if (!speaksMoment(kind)) return;
        const at = Date.now();
        momentsRef.current.set(heroId, addMoment(momentsRef.current.get(heroId) || [], moment, at, ttlMs));
        setNow(at);
    };
    const sayRef = useRef(say);
    sayRef.current = say;

    // A level-up float added or let go (`levelUpFloats.js` hears the level-ups). A count, not
    // the clock: several level-ups land in the same millisecond.
    const [, setFloatTick] = useState(0);
    useEffect(() => subscribeFloats(() => setFloatTick(n => n + 1)), []);

    // The waiting bubbles: kept in step with the game while the mat is drawn, rebuilt on a load.
    useSyncExternalStore(subscribeBubbles, bubblesVersion);
    useEffect(() => {
        const unregister = [registerRebuild(rebuildNeedsItem)];
        const stop = startSpeechBubbles();
        return () => { stop(); unregister.forEach(u => u()); };
    }, []);

    // Status landings, missing inputs and fish above a hero arrive as events.
    useEffect(() => {
        const unsubs = [
            // A status landing on a fighting hero ("Venom!"), over their bar, as briefly as a callout.
            EventBus.subscribe(ENGINE_EVENTS.STATUS_APPLIED, (p) => {
                if (p?.targetType !== 'hero' || !p.targetId || !p.statusId) return;
                sayRef.current(p.targetId, 'statusLands', { key: `status:${p.statusId}`, text: momentText.statusLands(p.statusId) }, CALLOUT_MS);
            }, UI_LISTENER),
            // Their station is out of an input: they say which until it is back in the Bank.
            EventBus.subscribe(BOARD_EVENTS.INPUT_NEEDED, (p) => {
                if (p?.heroId && p.itemId) raiseNeedsItem(p.heroId, p.itemId, { quantity: p.needed, carried: p.carried === true, leftFrom: p.left ? p.instanceId : null, about: p.instanceId ?? null });
            }, UI_LISTENER),
            // The fish at their water are above them: they say the level they need.
            EventBus.subscribe(BOARD_EVENTS.CATCH_NEEDS_LEVEL, (p) => { raiseNeedsLevel(p); }, UI_LISTENER)
        ];
        return () => unsubs.forEach(u => u());
    }, []);

    // Forget heroes who have left the mat, and lapsed moments.
    const t = Math.max(now, Date.now());
    const onMat = new Set(heroes.map(h => h.heroId));
    for (const [heroId, list] of momentsRef.current) {
        const live = liveMoments(list, t);
        if (!onMat.has(heroId) || !live.length) momentsRef.current.delete(heroId);
        else if (live.length !== list.length) momentsRef.current.set(heroId, live);
    }

    // What each hero says at time `t`, and where its stack hangs. Reads, never writes: the
    // poll below asks it too.
    const speechAt = (list, t) => {
        const out = [];
        for (const h of list) {
            const stack = heroLinesOf(h, momentsRef.current.get(h.heroId) || [], t, bubblesOf(h.heroId), tr('orders.idle'));
            const floats = floatsOf(h.heroId, t);
            if (!stack.length && !floats.length) continue;
            // The tail sits just above the head, read from the art's real size at this mat scale
            // (`bubbleAnchorY`). A moving hero comes with no point: read it live.
            const at = h.x == null ? HeroMotion.bodyView(h.heroId) : h;
            if (!at) continue;
            // Over a hero whose health bar shows (fighting, or hurt), above its number, never on it.
            const head = bubbleAnchorY(at.y, artPx, speechTailDrop(u));
            const y = h.combat || h.hurt ? clearOfFight(head, at.y - artPx / 2, u, speechTailDrop(u) + 2 * u) : head;
            out.push({ h, stack, floats, x: at.x, y, live: h.x == null });
        }
        return out;
    };
    const speechKeyOf = (list) => list
        .map(({ h, stack, floats }) => `${h.heroId}:${floats.map(f => `${f.key}=${f.from}>${f.to}`).join('|')}:${stack.map(b => `${b.id}=${b.text}`).join('|')}`)
        .join('||');
    const speechAtRef = useRef(speechAt);
    speechAtRef.current = speechAt;
    const heroesRef = useRef(heroes);
    heroesRef.current = heroes;
    /** What the layer last drew, as `speechKeyOf` writes it. */
    const drawnKeyRef = useRef(null);

    // Twice a second, while anyone has a moment or a float up: one may have lapsed. Drawn only
    // when what is said has changed.
    const busy = momentsRef.current.size > 0 || anyFloats(t);
    useEffect(() => {
        if (!busy) return undefined;
        return onPoll(() => {
            const at = Date.now();
            if (speechKeyOf(speechAtRef.current(heroesRef.current, at)) !== drawnKeyRef.current) setNow(at);
        }, REFRESH_MS);
    }, [busy]);

    // What each hero says now, then where every stack goes so none crowd.
    const anchored = speechAt(heroes, t);

    // While a moving hero is speaking, follow their steps here: the one place that still
    // redraws per step, and only while a bubble is up.
    const following = anchored.some(a => a.live);
    useLayoutEffect(() => {
        if (!following) return undefined;
        let stopWaiting = null;
        const off = EventBus.subscribe(BOARD_EVENTS.HEROES_WALKED, () => {
            // ⚠️ Minimised, no step is drawn (each step's glide is a transition, drawn every
            // frame); on restore the stack stands over its hero at once (`commitHold.js`).
            if (areCommitsHeld()) {
                stopWaiting ??= whenCommitsReleased(() => { stopWaiting = null; setNow(Date.now()); });
                return;
            }
            setNow(Date.now());
        }, UI_LISTENER);
        return () => { off(); stopWaiting?.(); };
    }, [following]);
    const offsets = layoutStacks(
        anchored.map(a => ({ id: a.h.heroId, x: a.x, y: a.y, ...(sizesRef.current.get(a.h.heroId) || guessSize(a.stack, a.floats, artUnit)) })),
        mat
    );

    // Each walking stack's glide for this step: from where it was last drawn to where it goes now
    // (`walkerGlide`, as its hero's box). A render that does not move it keeps the glide it has,
    // so a re-render mid-step never cuts the step short.
    const drawnAtRef = useRef(new Map());   // heroId → { x, y, glide } as last drawn
    const pxPerUnit = (fit || 1) * (globalThis.devicePixelRatio || 1);
    const glideOf = (h, x, y) => {
        // Minimised, or drawn by the restore: placed, not glided (a glide is drawn every frame).
        if (!h.moving || areCommitsHeld() || isCatchingUp()) return 'none';
        const was = drawnAtRef.current.get(h.heroId);
        if (!was) return 'none';
        if (was.x === x && was.y === y) return was.glide;
        return walkerGlide(x - was.x, y - was.y, pxPerUnit);
    };
    const placed = anchored.map(({ h, x, y }) => {
        const { dx, dy } = offsets.get(h.heroId);
        return { h, px: x + dx, py: y + dy, glide: glideOf(h, x + dx, y + dy) };
    });
    useLayoutEffect(() => {
        const next = new Map();
        for (const p of placed) next.set(p.h.heroId, { x: p.px, y: p.py, glide: p.glide });
        drawnAtRef.current = next;
    });

    // Where each stack standing at a Token is, so that Token's callouts go on top of it
    // (`speechColumns.js`). A walker's stack is not one: it moves on without this layer.
    useLayoutEffect(() => {
        publishHeroColumns(anchored
            .filter(a => a.h.tokenId && !a.live && !a.h.moving)
            .map(a => {
                const { dx, dy } = offsets.get(a.h.heroId);
                const { h: stackH } = sizesRef.current.get(a.h.heroId) || guessSize(a.stack, a.floats, artUnit);
                return { tokenId: a.h.tokenId, x: a.x + dx, top: a.y + dy - stackH };
            }));
    });
    useLayoutEffect(() => () => publishHeroColumns([]), []);

    // Measure what was drawn, so the next pass spaces real sizes, not guesses. Only when what
    // the stacks SAY changes: a stack's size is its lines, and this layer re-renders on every
    // walking step, where measuring would force a layout inside each commit.
    // While the drag hints show over the heroes (`dragHints.js`) the speech steps aside, hidden
    // straight on the element (no redraw), and comes back as they go. Hidden still measures.
    useEffect(() => subscribeHints(() => {
        if (layerRef.current) layerRef.current.style.visibility = hintsShowing() ? 'hidden' : '';
    }), []);

    const measureKey = speechKeyOf(anchored);
    useLayoutEffect(() => {
        drawnKeyRef.current = measureKey;
        const root = layerRef.current;
        if (!root) return;
        let changed = false;
        const seen = new Set();
        for (const el of root.querySelectorAll('[data-hero-bubble-stack]')) {
            const id = el.getAttribute('data-hero-bubble-stack');
            seen.add(id);
            const size = { w: el.offsetWidth, h: el.offsetHeight };
            const old = sizesRef.current.get(id);
            if (!old || Math.abs(old.w - size.w) > 1 || Math.abs(old.h - size.h) > 1) {
                sizesRef.current.set(id, size);
                changed = true;
            }
        }
        for (const id of [...sizesRef.current.keys()]) if (!seen.has(id)) sizesRef.current.delete(id);
        if (changed) setSizeTick(n => n + 1);
    }, [measureKey]);

    return (
        <div
            ref={layerRef}
            data-hero-bubbles
            className="absolute left-0 top-0 w-0 h-0 pointer-events-none"
            style={{ zIndex: MAT_Z.HERO_BUBBLE }}
        >
            {anchored.map(({ h, stack, floats }, i) => {
                const { dx } = offsets.get(h.heroId);
                const { px, py, glide } = placed[i];
                return (
                    <div
                        key={h.heroId}
                        data-hero-bubble-stack={h.heroId}
                        className="absolute flex flex-col items-center justify-end gap-1 pointer-events-none"
                        // Moved by `transform`, as its hero is; the second translate keeps the
                        // stack centred over the point, tail down.
                        // ⚠️ `will-change: contents`, as its hero's box: on the compositor the
                        // walking stack would be drawn resampled.
                        style={{
                            left: 0,
                            top: 0,
                            transform: `translate(${px}px, ${py}px) translate(-50%, -100%)`,
                            willChange: 'contents',
                            transition: glide
                        }}
                    >
                        {floats.length > 0 && <LevelUpFloats floats={floats} unit={artUnit} fit={fit} />}
                        {stack.map((b, i) => (
                            // The tail is on the bubble nearest the head, and points at the hero
                            // even when the stack has been nudged aside.
                            <SpeechFrame
                                key={b.id}
                                data-hero-bubble={b.id}
                                data-hero-bubble-kind={b.kind}
                                tone={b.tone || SPEECH_TONE.PLAIN}
                                u={u}
                                tail={i === stack.length - 1}
                                tailLeft={`clamp(${inset}px, calc(50% - ${dx}px), calc(100% - ${inset}px))`}
                                className={`whitespace-nowrap ui-text-title font-bold${b.kind === 'waiting' ? ' pointer-events-auto cursor-pointer' : ''}`}
                                {...(b.kind === 'waiting' ? {
                                    onPointerEnter: () => dismissBubble(h.heroId, b.id),
                                    onClick: () => dismissBubble(h.heroId, b.id)
                                } : {})}
                            >
                                {b.text}
                            </SpeechFrame>
                        ))}
                    </div>
                );
            })}
        </div>
    );
};
