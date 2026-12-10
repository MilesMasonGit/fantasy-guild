import { memo } from 'react';
import { useHeroHints, useBarHint, missingWords } from './dragHints.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { skillArt } from '../base/SkillIcon.jsx';
import { boardDeviceSteps } from '../base/TokenSprite.jsx';
import { devicePixelRatioNow } from '../../utils/devicePixel.js';
import { useSpriteFxVersion, outlineLayer, layerStyle } from '../../utils/spriteFx.js';
import { SpeechFrame } from './SpeechFrame.jsx';
import { SPEECH_TONE } from './speechTone.js';
import { SkillIcon } from '../base/SkillIcon.jsx';

/** Item and skill art are 32 px pictures. */
export const MARK_ART_PX = 32;

/** Off the mat (the hero bar's cards): the art at 1x, one picture pixel to one screen pixel. */
export const MARK_SCREEN_PX = MARK_ART_PX;

/**
 * CSS pixels per picture pixel for a mark on the mat at fit `fit`: half the Tokens' own step in
 * whole device pixels, never below one device pixel. At the board's natural 2x (fit 1) the marks
 * are 1x.
 */
export const markArtSteps = (fit = 1, ratio = devicePixelRatioNow()) => Math.max(1, Math.floor(boardDeviceSteps(fit, ratio) / 2)) / ratio;

/** A mark's size in MAT UNITS at fit `fit`: through the mat's zoom, exactly `markArtSteps` x 32 screen px. */
export const markMatPx = (fit = 1) => {
    const f = Number.isFinite(fit) && fit > 0 ? fit : 1;
    return (MARK_ART_PX * markArtSteps(f)) / f;
};

/** A failed mark is drawn darker under its red outline. */
export const FAIL_FILTER = 'brightness(0.3)';

/** The outline's fallback for art the outline generator has not drawn (`spriteFx.js`). */
const FALLBACK_RING = { work: 'var(--color-gi-success)', alert: 'rgb(239, 68, 68)' };

const itemSrc = (itemId) => {
    const item = getItem(itemId);
    return item ? resolveSpritePath(item) : null;
};

/** One mark: a sprite at `size`, in the green (`'work'`) or red (`'alert'`) outline or none, darker when it fails. */
function Mark({ src, size, outline = null, kind, pass }) {
    useSpriteFxVersion();
    if (!src) return null;
    const ring = outline ? outlineLayer(src, size, outline) : null;
    const fallback = outline && !ring ? FALLBACK_RING[outline] : null;
    const line = Math.max(1, Math.round(size / MARK_ART_PX));
    return (
        <span
            data-drag-mark={kind}
            data-drag-mark-pass={pass === undefined ? undefined : String(pass)}
            className="relative inline-block shrink-0"
            style={{ width: size, height: size, outline: fallback ? `${line}px solid ${fallback}` : undefined }}
        >
            {ring && <span aria-hidden="true" style={layerStyle(ring.url, -ring.pad, -ring.pad, size + 2 * ring.pad, size + 2 * ring.pad)} />}
            <img
                src={src}
                alt=""
                draggable={false}
                className="absolute left-0 top-0 select-none"
                style={{
                    width: size,
                    height: size,
                    maxWidth: 'none',
                    imageRendering: 'pixelated',
                    filter: pass === false ? FAIL_FILTER : undefined
                }}
            />
        </span>
    );
}

const ringOf = (pass) => (pass ? 'work' : 'alert');

/**
 * Hero `heroId`'s drag hints (`dragHints.js`): the carried hero's marks, `size` px each, in **one**
 * speech bubble (`u`: one screen pixel in the units the row is drawn in, `plateUnit` on the mat),
 * or `fallback` (what usually stands there) while there are none. The skill mark is its icon with
 * the level the work asks under it. The caller places the bubble with `className` and `style`: its
 * foot is the bubble's foot, its tail hangs below it (`speechTailDrop`) unless `tail` is false.
 * Draws nothing of its own for any hero but the carried one.
 */
export const HeroDragMarks = memo(function HeroDragMarks({ heroId, size, u = 1, tail = true, className, style, fallback = null }) {
    const marks = useHeroHints(heroId);
    if (!marks) return fallback;
    const gap = Math.max(2, Math.round(size / 4));
    return (
        <div
            data-drag-marks={heroId}
            aria-hidden="true"
            className={className}
            style={{ pointerEvents: 'none', ...style }}
        >
            <SpeechFrame u={u} tail={tail} data-drag-bubble className="shrink-0 leading-none">
                <span className="flex items-end" style={{ gap }}>
                    {marks.kind === 'hands'
                        ? marks.items.map((itemId, i) => <Mark key={`${itemId}:${i}`} kind="hand" src={itemSrc(itemId)} size={size} />)
                        : (
                            <>
                                {marks.tool && (
                                    <Mark kind="tool" src={itemSrc(marks.tool.itemId)} size={size} outline={ringOf(marks.tool.pass)} pass={marks.tool.pass} />
                                )}
                                <span data-drag-mark-skill className="flex flex-col items-center shrink-0">
                                    <Mark
                                        kind="skill"
                                        src={skillArt(marks.skill.skillId).spritePath}
                                        size={size}
                                        outline={ringOf(marks.skill.pass)}
                                        pass={marks.skill.pass}
                                    />
                                    <span
                                        data-drag-mark-level
                                        className="font-bold leading-none text-white tabular-nums"
                                        style={{ fontSize: Math.round(size / 2), marginTop: Math.max(1, Math.round(size / 16)) }}
                                    >
                                        {marks.skill.level}
                                    </span>
                                </span>
                            </>
                        )}
                </span>
            </SpeechFrame>
        </div>
    );
});

/** Inline in words: the reset makes every img a block, so each picture sits in an inline-block box. */
const INLINE = { display: 'inline-block', verticalAlign: 'middle', lineHeight: 0 };

/**
 * Words from `dragHints.requirementWords` or `missingWords` drawn in order, each skill icon and
 * item picture `iconPx` across just before the words it stands for.
 */
export const NeedWords = ({ words, iconPx = 16 }) => (
    <>
        {words.parts.map((part, i) => {
            if (part.icon) {
                return (
                    <span key={i} data-need-icon={part.icon} style={INLINE}>
                        <SkillIcon skill={part.icon} size={iconPx} className="mr-0.5" />
                    </span>
                );
            }
            if (part.item) {
                const src = itemSrc(part.item);
                return src ? (
                    <span key={i} data-need-item={part.item} style={INLINE}>
                        <img src={src} alt="" draggable={false} className="mr-0.5 select-none" style={{ width: iconPx, height: iconPx, maxWidth: 'none', imageRendering: 'pixelated' }} />
                    </span>
                ) : null;
            }
            return <span key={i}>{part.text}</span>;
        })}
    </>
);

/**
 * Hero `heroId`'s mark on the hero bar once the carried hero has rested on a Token
 * (`dragHints.barHintOf`): a bubble with the skill's icon in its green outline when they meet the
 * Token's needs, a red one saying what they miss ("Mining 50") when not; `fallback` (the hero's
 * own bubbles) until then. Placed by the caller's `className` and `style`.
 */
export const HeroBarMark = memo(function HeroBarMark({ heroId, className, style, fallback = null }) {
    const mark = useBarHint(heroId);
    if (!mark) return fallback;
    const missing = missingWords(mark);
    return (
        <div
            data-bar-mark={heroId}
            data-bar-mark-pass={String(mark.pass)}
            aria-hidden="true"
            className={className}
            style={{ pointerEvents: 'none', ...style }}
        >
            {mark.pass ? (
                <SpeechFrame tone={SPEECH_TONE.PLAIN} tail className="leading-none">
                    <Mark kind="skill" src={skillArt(mark.skillId).spritePath} size={MARK_SCREEN_PX} outline="work" pass />
                </SpeechFrame>
            ) : (
                <SpeechFrame tone={SPEECH_TONE.CANT} tail className="w-max max-w-[220px] ui-text-body font-bold leading-tight text-center">
                    <NeedWords words={missing} />
                </SpeechFrame>
            )}
        </div>
    );
});
