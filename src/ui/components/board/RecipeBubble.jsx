import { memo } from 'react';
import { SpeechFrame, speechTailDrop } from './SpeechFrame.jsx';
import { SPEECH_TONE } from './speechTone.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';

/** The output sprite's size in plate pixels: an item sprite at 1×, as the speech bubbles' unit draws it. */
const SPRITE_PX = 32;

/**
 * What a recipe's bubble shows: its main output's id (its anchored output, else its first), an
 * item or, for a building recipe, a Token; null with no output.
 */
export function bubbleOutputOf(recipe) {
    const outputs = recipe?.outputs || [];
    const main = outputs.find(o => o?.anchor) || outputs[0] || null;
    return main ? (main.itemId || main.tokenId || null) : null;
}

/** The gap between sprites in a bubble of several, in plate pixels. */
const SPRITE_GAP_PX = 2;

/**
 * BubbleSprites: item or Token sprites in a row, as a speech bubble holds them (`ids` drawn in
 * order, one with no sprite left out; nothing with none), `u` one plate pixel. The Token's badge
 * frame holds them under its badges (`TokenStrip`'s drop).
 */
export const BubbleSprites = memo(function BubbleSprites({ ids, u = 1 }) {
    const srcs = (Array.isArray(ids) ? ids : [])
        .map(id => ({ id, src: resolveSpritePath(getItem(id) || getTokenType(id) || id) }))
        .filter(s => s.src);
    if (!srcs.length) return null;
    const size = SPRITE_PX * u;
    return (
        <span className="flex" style={{ gap: SPRITE_GAP_PX * u }}>
            {srcs.map(({ id, src }) => (
                <img
                    key={id}
                    data-bubble-sprite={id}
                    src={src}
                    alt=""
                    draggable={false}
                    className="block shrink-0"
                    style={{ width: size, height: size, imageRendering: 'pixelated' }}
                />
            ))}
        </span>
    );
});

/** Whether any of `ids` has a sprite to draw. */
export const hasBubbleSprite = (ids) => (Array.isArray(ids) ? ids : [])
    .some(id => !!resolveSpritePath(getItem(id) || getTokenType(id) || id));

/**
 * SpriteBubble: item or Token sprites in a speech bubble (the hero speech bubble's frame and tail,
 * `SpeechFrame`), its tail on the art's top edge. Hover only, never at rest
 * (docs/active/concept_playmat_declutter.md §12.3). `ids` are item or Token ids, drawn in order; one
 * with no sprite is left out, and with none the bubble is not drawn. `top` is the art's top in the
 * Token's box, `boxPx` the box's width, `u` one plate pixel. Takes no pointer. Other props (data
 * attributes) go on its box.
 */
export const SpriteBubble = memo(function SpriteBubble({ ids, boxPx, top, u = 1, ...rest }) {
    if (!hasBubbleSprite(ids)) return null;
    return (
        <div
            {...rest}
            className="absolute z-30 flex justify-center pointer-events-none"
            style={{ left: 0, width: boxPx, top: top - speechTailDrop(u), transform: 'translateY(-100%)' }}
        >
            <SpeechFrame tone={SPEECH_TONE.PLAIN} u={u} tail className="pointer-events-none">
                <BubbleSprites ids={ids} u={u} />
            </SpeechFrame>
        </div>
    );
});

/** RecipeBubble: over a Token with a recipe chosen, while the pointer rests on it, that recipe's output. */
export const RecipeBubble = memo(function RecipeBubble({ recipe, boxPx, top, u = 1 }) {
    const id = bubbleOutputOf(recipe);
    if (!id) return null;
    return <SpriteBubble ids={[id]} boxPx={boxPx} top={top} u={u} data-recipe-bubble={id} />;
});
