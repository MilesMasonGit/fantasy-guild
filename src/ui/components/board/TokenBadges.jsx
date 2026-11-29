import { memo } from 'react';
import { cn } from '../../utils/cn.js';
import { SkillIcon } from '../base/SkillIcon.jsx';
import { getSkill, DEMOLITION_SKILL_ID } from '../../../config/registries/skillRegistry.js';
import { SpeechFrame, speechTailDrop } from './SpeechFrame.jsx';
import { SPEECH_TONE } from './speechTone.js';
import { BADGE_ART_PX, STRIP_GAP_ART_PX, STRIP_LIFT_PLATE_PX, STRIP_FLOW } from './hoverMoment.js';

/**
 * The small things drawn on a Token: its name under its art, the badge frame over it (the recipe
 * gear and the skill icon, `TokenStrip`), and the demolition mark in its centre (`TokenBubbles`
 * places them).
 * A Token is a circle at a point, so what these badges are about is its **instance id**, and
 * everything they need to draw arrives as a prop from `MatToken`, which already reads the
 * Token's details by id.
 */

/**
 * TokenNameBadge: a Token's or hero's name once the pointer rests on it (`shown`), centred, on a
 * see-through dark strip so it reads on any ground (`.gi-name-backing`). `top` (mat units down from
 * the box's top) stands the name's top on that line: a Token's name sits under its art's drawn
 * foot, or under its work bar (`hoverMoment.nameTopOf`). `foot` stands the name's bottom on its
 * line instead. Otherwise just below the box (`below`) or just above it, `offset` further out past
 * whatever hangs off that edge: a health bar, a hero's art reaching past its box. Memoised: its
 * Token redraws far more often than any of these change.
 */
/**
 * ⚠️ The one switch for the soft rainbow sweeping across every name's letters (look F, made subtle,
 * docs/active/research/mat_marks): on, each name gets `.gi-name-shimmer` (tailwind.css) and its
 * text again in `data-text` for the sweep's copy. Off, names are plain white on their backing.
 */
export const NAME_SHIMMER = true;

export const TokenNameBadge = memo(function TokenNameBadge({ name, isDragging, shown = false, below = false, offset = 0, foot = null, top = null }) {
    if (!name || isDragging || !shown) return null;
    const at = top != null;

    // A full-width flex row centres the label without a `transform`: a transform on every
    // Token of a busy mat costs more in compositing than it saves.
    return (
        <div
            data-token-name="true"
            data-name-place={at || below ? 'below' : undefined}
            className={cn(
                "absolute left-0 right-0 z-30 pointer-events-none",
                "flex justify-center text-center select-none",
                at || (below && foot == null) ? "items-start" : "items-end"
            )}
            style={at
                ? { top }
                : foot != null
                    ? { top: 0, height: foot }
                    : below ? { top: `calc(100% + ${4 + offset}px)` } : { bottom: `calc(100% + ${4 + offset}px)` }}
        >
            <span
                data-text={NAME_SHIMMER ? name : undefined}
                className={cn(
                    "ui-text-name gi-name-backing w-max max-w-[240px] shrink-0 font-bold text-white leading-tight tracking-tight",
                    NAME_SHIMMER && "gi-name-shimmer"
                )}>
                {name}
            </span>
        </div>
    );
});

/**
 * StationGearBadge: the recipe choice's handle, in the centre of a Token that has something to
 * choose, while the pointer is on it: a Foundation, or a station whose pool is not empty
 * (`centreAlert.gearStateOf` decides; `TokenBubbles` decides when it shows). A click does what a
 * right-click does: it opens the Token's card, where the choice is made.
 * While nothing is chosen it wears a gold one-art-pixel outline stepping between two golds, and that is all, with no red alert: the Token is
 * waiting, not broken, and heroes pass it over until the player picks. Once a recipe is chosen
 * it is still, so the player can change it.
 * `px` draws it that many mat units across, filling its button: on a Token, every gear is the
 * problem mark's size (`problemMark.tokenGearPx`). Without it, the small 24px gear (the style sheet).
 */
// One art pixel of the 32px gear sprite, drawn at 24px in its 28px button (2px inset).
const GEAR_INSET = 2;
export const GEAR_SPRITE_PX = 32;
const GEAR_ART_PX = 24 / GEAR_SPRITE_PX;

const GEAR_OUTLINE_OFFSETS = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const GEAR_SRC = '/assets/ui/u_gear.png';

/** The gear's shape filled with the alert colour, one art pixel off in one direction. */
const gearOutlineStyle = (dx, dy, inset = GEAR_INSET, artPx = GEAR_ART_PX, size = null) => ({
    left: `${inset + dx * artPx}px`,
    top: `${inset + dy * artPx}px`,
    ...(size ? { width: size, height: size } : null),
    maskImage: `url("${GEAR_SRC}")`,
    WebkitMaskImage: `url("${GEAR_SRC}")`,
    maskSize: '100% 100%',
    WebkitMaskSize: '100% 100%',
    maskRepeat: 'no-repeat',
    WebkitMaskRepeat: 'no-repeat',
    imageRendering: 'pixelated'
});

export const StationGearBadge = ({ isDragging, pulsing = false, isFoundation = false, isField = false, onClick, px = null }) => {
    if (isDragging) return null;
    const big = px || null;
    const outline = (dx, dy) => (big ? gearOutlineStyle(dx, dy, 0, big / GEAR_SPRITE_PX, big) : gearOutlineStyle(dx, dy));

    const label = isFoundation ? 'Choose what to build' : isField ? 'Choose crop' : 'Choose recipe';

    // No tooltip: nothing on the mat has one. The recipe chosen shows as its output in the bubble
    // over the Token (`RecipeBubble`), and the card says the rest.
    return (
        <div
            data-station-gear={pulsing ? 'unset' : 'set'}
            className="relative shrink-0 pointer-events-auto"
        >
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onClick?.(e); }}
                aria-label={label}
                data-gear-px={big || undefined}
                style={big ? { width: big, height: big } : undefined}
                className={cn(
                    !big && 'w-7 h-7',
                    'flex items-center justify-center p-0 cursor-pointer select-none',
                    'drop-shadow-[2px_2px_0_#000]',
                    'group/gear',
                    pulsing && 'relative'
                )}
            >
                {pulsing && GEAR_OUTLINE_OFFSETS.map(([dx, dy]) => (
                    <span
                        key={`${dx}${dy}`}
                        data-gear-outline=""
                        aria-hidden="true"
                        className={cn('gi-gear-alert absolute pointer-events-none', !big && 'w-6 h-6')}
                        style={outline(dx, dy)}
                    />
                ))}
                {!pulsing && GEAR_OUTLINE_OFFSETS.map(([dx, dy]) => (
                    <span
                        key={`h${dx}${dy}`}
                        data-gear-hover-outline=""
                        aria-hidden="true"
                        className={cn('hidden group-hover/gear:block absolute bg-white pointer-events-none', !big && 'w-6 h-6')}
                        style={outline(dx, dy)}
                    />
                ))}
                <img
                    src={GEAR_SRC}
                    alt={label}
                    className={cn('relative object-contain pointer-events-none', !big && 'w-6 h-6')}
                    style={big ? { width: big, height: big, imageRendering: 'pixelated' } : { imageRendering: 'pixelated' }}
                />
            </button>
        </div>
    );
};

/**
 * TokenStrip: one dark speech frame over a Token, standing on its art's drawn top edge (`anchor`,
 * mat units down from the box's top), its badges stacked top to bottom: the recipe gear (`gear`,
 * as `MatToken` builds it; pressing it still grabs the Token through `dragProps`) and the skill
 * icon (`skill`). Under them, with a faint line between, an optional `drop` (the sprites a recipe
 * makes or a water gives, and the most likely drop later): only then does the frame carry its tail
 * down onto the art. Badges are `BADGE_ART_PX` of the Token's art pixels (`artUnit` mat units
 * each); the frame is drawn in plate pixels (`u`, `plateUnit`). Placed by `bottom`, never a
 * transform. Draws nothing with nothing to show. `dropProps` (data attributes) go on the drop's box.
 */
export function TokenStrip({ instanceId, gear = null, skill = null, drop = null, dropProps = null, anchor, boxPx, artUnit = 2, u = 1, dragProps = null }) {
    if (!gear && !skill && !drop) return null;
    const badge = BADGE_ART_PX * artUnit;
    const gap = STRIP_GAP_ART_PX * artUnit;
    const tail = !!drop;
    const foot = anchor - (tail ? speechTailDrop(u) : STRIP_LIFT_PLATE_PX * u);
    return (
        <div
            data-token-strip={instanceId}
            data-anchor={anchor}
            className="absolute z-30 flex justify-center items-end pointer-events-none"
            style={{ left: 0, width: boxPx, bottom: boxPx - foot }}
        >
            <SpeechFrame tone={SPEECH_TONE.PLAIN} u={u} tail={tail} className="pointer-events-none">
                <span className="flex flex-col items-center" style={{ gap }}>
                    {(gear || skill) && (
                        <span data-strip-badges className={cn('flex items-center', STRIP_FLOW)} style={{ gap }}>
                            {gear && (
                                <div {...dragProps} data-strip-gear className="relative shrink-0 pointer-events-auto">
                                    <StationGearBadge
                                        pulsing={gear.pulsing}
                                        isFoundation={gear.isFoundation}
                                        isField={!!gear.isField}
                                        onClick={gear.onClick}
                                        px={badge}
                                    />
                                </div>
                            )}
                            {skill && (
                                <span data-strip-skill={skill} className="block shrink-0">
                                    <SkillIcon skill={skill} size={badge} />
                                </span>
                            )}
                        </span>
                    )}
                    {drop && (gear || skill) && (
                        <span aria-hidden="true" className="block self-stretch" style={{ height: artUnit, background: STRIP_LINE }} />
                    )}
                    {drop && <span {...dropProps} data-strip-drop className="block">{drop}</span>}
                </span>
            </SpeechFrame>
        </div>
    );
}

/** The faint line between the frame's badges and its drop. */
const STRIP_LINE = 'rgba(255,255,255,0.18)';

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
