import { memo, useLayoutEffect, useRef } from 'react';
import { cn } from '../../utils/cn.js';
import { SkillIcon } from '../base/SkillIcon.jsx';
import { getSkill, DEMOLITION_SKILL_ID } from '../../../config/registries/skillRegistry.js';
import { skillLevel } from '../../../systems/core/levelNeed.js';
import { SpeechFrame, speechTailDrop } from './SpeechFrame.jsx';
import { SPEECH_TONE } from './speechTone.js';
import { publishTokenSpeech } from './speechColumns.js';
import { startNameSweep } from './nameSweep.js';

/**
 * The small things drawn on a Token: its name under its art with its skill and level, the speech
 * over it (`TokenSpeech`: a choice waiting, its most likely drop), and the demolition mark in its
 * centre (`TokenBubbles` places them).
 * A Token is a circle at a point, so what these badges are about is its **instance id**, and
 * everything they need to draw arrives as a prop from `MatToken`, which already reads the
 * Token's details by id.
 */

/**
 * ⚠️ The one switch for the soft rainbow sweeping across every name's letters (made subtle,
 * docs/active/research/mat_marks): on, each name gets `.gi-name-shimmer` (tailwind.css) and its
 * text again in `data-text` for the sweep's copy. Off, names are plain white on their backing.
 */
export const NAME_SHIMMER = true;

/** The skill icon on the line under a Token's name, in mat units: the card's stat icon size. */
const SKILL_LINE_ICON_PX = 16;

/** A name tag's look, without the shimmer (which adds no width). */
export const NAME_TAG_CLS = 'ui-text-name gi-name-backing w-max max-w-[240px] shrink-0 font-bold text-white leading-tight tracking-tight';

/**
 * A name as the mat writes it: bold white on the see-through dark strip, with the shimmer, swept on
 * the frame clock from the moment it is drawn (`nameSweep.js`). A layout effect, so the sweep's
 * twin starts in the same task the name is added in, as the CSS animation it replaced did.
 */
export const NameTag = ({ name, className }) => {
    const ref = useRef(null);
    useLayoutEffect(() => (NAME_SHIMMER ? startNameSweep(ref.current) : undefined), []);
    return (
        <span
            ref={ref}
            data-text={NAME_SHIMMER ? name : undefined}
            className={cn(
                NAME_TAG_CLS,
                NAME_SHIMMER && "gi-name-shimmer",
                className
            )}>
            {name}
        </span>
    );
};

/**
 * TokenNameBadge: a Token's or hero's name once the pointer rests on it (`shown`), centred, on a
 * see-through dark strip so it reads on any ground (`.gi-name-backing`). Under it, on the same
 * strip, `skill` (`{ skillId, level }`): the skill's icon, its name and the level ("Mining 15"),
 * the level left out while it has none. `top` (mat units down from the box's top) stands the
 * name's top on that line: a Token's name sits under its art's drawn foot, or under its work bar
 * (`hoverMoment.nameTopOf`). `foot` stands the name's bottom on its line instead. Otherwise just
 * below the box (`below`) or just above it, `offset` further out past whatever hangs off that
 * edge: a health bar, a hero's art reaching past its box. `children` go under the name in place
 * of a skill line (a hero's: what they are doing). Memoised: its Token redraws far more often than
 * any of these change, so pass `children` only while `shown`.
 */
export const TokenNameBadge = memo(function TokenNameBadge({ name, isDragging, shown = false, below = false, offset = 0, foot = null, top = null, skill = null, children = null }) {
    if (!name || isDragging || !shown) return null;
    const at = top != null;

    // A full-width flex column centres the label without a `transform`: a transform on every
    // Token of a busy mat costs more in compositing than it saves.
    return (
        <div
            data-token-name="true"
            data-name-place={at || below ? 'below' : undefined}
            className={cn(
                "absolute left-0 right-0 z-30 pointer-events-none",
                "flex flex-col items-center text-center select-none",
                at || (below && foot == null) ? "justify-start" : "justify-end"
            )}
            style={at
                ? { top }
                : foot != null
                    ? { top: 0, height: foot }
                    : below ? { top: `calc(100% + ${4 + offset}px)` } : { bottom: `calc(100% + ${4 + offset}px)` }}
        >
            <NameTag name={name} />
            {skill?.skillId && <SkillLine skillId={skill.skillId} level={skill.level} />}
            {children}
        </div>
    );
});

/** The line under a Token's name: "[icon] Mining 15", or "[icon] Smithing" with no level yet. */
function SkillLine({ skillId, level }) {
    const words = level != null
        ? skillLevel(skillId, level).text.trim()
        : (getSkill(skillId)?.name || skillId);
    return (
        <span
            data-token-skill={skillId}
            data-token-level={level ?? undefined}
            className="ui-text-name gi-name-backing w-max shrink-0 flex items-center gap-1 text-white leading-tight tracking-tight"
        >
            <SkillIcon skillId={skillId} size={SKILL_LINE_ICON_PX} />
            <span>{words}</span>
        </span>
    );
}

/** The gap between two bubbles stacked over a Token, in plate pixels. */
const SPEECH_GAP_PLATE_PX = 2;
/** The skill icon in a Pick bubble, in plate pixels: its 16 art pixels at 2×, a drop bubble's sprite size. */
export const PICK_ICON_PLATE_PX = 32;

/**
 * TokenSpeech: what a Token says over its art, standing on its drawn top edge (`anchor`, mat units
 * down from the box's top): `pick` (`{ skill, words }`), a choice still waiting: the skill's icon
 * and no words in a gold bubble, at rest and hovered, the one bubble here that takes the pointer
 * (`onPick`, which opens the card on its list, and `onPickMenu` for a right-click, as on its Token;
 * `words` are only its accessible name); `reason` (`{ text, kind, severity, tone }`), why it is stopped ("Needs Copper
 * Ore"), in its tone, at rest and hovered; and under them `drop` (the Token's most likely drop,
 * `dropBubble.js`), hovered.
 * The lowest bubble carries the tail down onto the art. Drawn in plate pixels (`u`, `plateUnit`).
 * Placed by `bottom`, never a transform. Takes no pointer, and draws nothing with nothing to say.
 * `dropProps` (data attributes) go on the drop's box.
 * `x`, `y`: the Token's point, mat units (null while it walks). Where its speech stands is published
 * from them (`speechColumns.publishTokenSpeech`, nothing measured), so callouts and drag marks stand clear of it.
 */
export function TokenSpeech({ instanceId, pick = null, onPick = null, onPickMenu = null, reason = null, drop = null, dropProps = null, anchor, boxPx, u = 1, x = null, y = null }) {
    const boxRef = useRef(null);
    const says = !!(pick || reason || drop);
    const foot = anchor - speechTailDrop(u);
    const dropKey = dropProps ? Object.values(dropProps).join(' ') : (drop ? 'drop' : '');
    const key = `${pick?.skill || ''}${pick ? '*' : ''}|${reason?.text || ''}|${dropKey}`;
    useLayoutEffect(() => {
        if (!instanceId) return;
        const placed = says && boxRef.current && Number.isFinite(x) && Number.isFinite(y);
        publishTokenSpeech(instanceId, placed ? { el: boxRef.current, x, foot: y - boxPx / 2 + foot, key } : null);
    }, [instanceId, says, key, x, y, boxPx, foot]);
    useLayoutEffect(() => (instanceId ? () => publishTokenSpeech(instanceId, null) : undefined), [instanceId]);
    if (!says) return null;
    return (
        <div
            ref={boxRef}
            data-token-speech={instanceId}
            data-anchor={anchor}
            className="absolute z-30 flex flex-col items-center justify-end pointer-events-none"
            style={{ left: 0, width: boxPx, bottom: boxPx - foot, gap: SPEECH_GAP_PLATE_PX * u }}
        >
            {pick && (
                <SpeechFrame
                    data-pick={pick.skill || ''}
                    role="button"
                    aria-label={pick.words}
                    tone={SPEECH_TONE.ATTENTION}
                    u={u}
                    tail={!reason && !drop}
                    className="pointer-events-auto cursor-pointer leading-none"
                    onClick={(e) => { e.stopPropagation(); onPick?.(); }}
                    // A right-click on it is a right-click on its Token: the card, here on its list.
                    onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); onPickMenu?.(); }}
                >
                    <SkillIcon skillId={pick.skill} size={PICK_ICON_PLATE_PX * u} />
                </SpeechFrame>
            )}
            {reason && (
                <SpeechFrame
                    data-problem-mark={reason.kind}
                    data-problem-severity={reason.severity}
                    data-reason={reason.text}
                    tone={reason.tone}
                    u={u}
                    tail={!drop}
                    className="pointer-events-none"
                >
                    <span className="ui-text-name block whitespace-nowrap font-bold leading-tight">{reason.text}</span>
                </SpeechFrame>
            )}
            {drop && (
                <SpeechFrame tone={SPEECH_TONE.PLAIN} u={u} tail className="pointer-events-none">
                    <span {...dropProps} data-speech-drop className="block">{drop}</span>
                </SpeechFrame>
            )}
        </div>
    );
}

/**
 * PickSkill: the skill icon in the centre of a Token still waiting for a choice, while the pointer
 * rests on it, at the problem mark's size (`artUnit` mat units an art pixel), with its hard shadow.
 */
export const PickSkill = ({ skill, px, artUnit = 2 }) => (
    <span
        data-pick-skill={skill}
        className="block shrink-0 pointer-events-none"
        style={{ filter: `drop-shadow(${artUnit}px ${artUnit}px 0 #000)` }}
    >
        <SkillIcon skillId={skill} size={px} />
    </span>
);

/**
 * MarkedBadge: the Construction icon in the middle row of a Token marked for demolition, the whole
 * time it is marked: it is Construction work now, whatever it was.
 */
export const MarkedBadge = () => (
    <div
        data-demolish-badge="true"
        aria-label="Marked for demolition"
        className="shrink-0 select-none w-7 h-7 flex items-center justify-center rounded-full bg-black/70 border border-gi-warning/80 drop-shadow-[2px_2px_0_#000]"
    >
        <SkillIcon skill={getSkill(DEMOLITION_SKILL_ID)} skillId={DEMOLITION_SKILL_ID} size={16} />
    </div>
);
