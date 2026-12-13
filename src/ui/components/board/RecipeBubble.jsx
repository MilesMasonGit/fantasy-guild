import { memo } from 'react';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { getTokenType } from '../../../config/registries/tokenRegistry.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';

/** The output sprite's size in plate pixels: an item sprite at 1×, as the speech bubbles' unit draws it. */
const SPRITE_PX = 32;

/** The gap between sprites in a bubble of several, in plate pixels. */
const SPRITE_GAP_PX = 2;

/**
 * BubbleSprites: item or Token sprites in a row, as a speech bubble holds them (`ids` drawn in
 * order, one with no sprite left out; nothing with none), `u` one plate pixel. A Token's drop
 * bubble holds them (`TokenSpeech`).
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
