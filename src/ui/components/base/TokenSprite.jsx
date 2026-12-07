import { useLayoutEffect, useRef } from 'react';
import { cn } from '../../utils/cn.js';
import { ART_PX } from '../../../config/matGeometry.js';
import { tokenName, tokenSpritePath, getTokenType } from '../../../config/registries/tokenRegistry.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { preloadAlphaMask } from '../../utils/alphaHitTest.js';
import { useMatFit } from '../board/MatFitContext.jsx';
import { RingCopies } from './RingCopies.jsx';
import { startBob } from '../board/lootBob.js';
import { devicePixelRatioNow } from '../../utils/devicePixel.js';
import {
    useSpriteFxVersion, shadowLayer, outlineLayer, layerStyle
} from '../../utils/spriteFx.js';

/**
 * TokenSprite: the single component that draws a Token, anywhere.
 * Every surface routes through here so Token art never drifts to its own pixel size, and no
 * frame or shadow is added around it.
 * - **No frame, ever.** The art is the object; borders, rings and panel backgrounds belong to
 * the surface behind the Token.
 * - **No shadow at rest; a hard one in the hand**, see `PixelArt`.
 * - **Every size is `ART_PX × scale`**, and every scale is a whole number or an exact halving.
 * `ART_PX` lives in `matGeometry.js` and nothing may hardcode a pixel size, so small mode
 * stays a config change.
 */

/**
 * Where a Token is being drawn, and how big it is there. Two sizes: 128px when it is in play
 * or in the player's hand, 64px when it is stored or not yet picked up. Scales are relative to
 * `ART_PX` (64). `CATALOGUE` is the one exception: a Map pool wraps up to 29 entries, and 64px
 * chips would make that listing far taller. 0.5× is an exact halving (still crisp, but it
 * discards every other pixel), so it is only for dense listings.
 */
export const TOKEN_SURFACE = {
    BOARD: 'board',           // on a tile, in play
    CARRY: 'carry',           // held by the cursor mid-drag
    FLOOR: 'floor',           // loose on the board, not yet collected
    BANK: 'bank',             // the Bank's item chips
    INSPECT: 'inspect',       // the inspection panel's header
    CATALOGUE: 'catalogue'    // dense listings — Shop pool chips only
};

/**
 * Scale against `ART_PX`: whole numbers, or an exact halving. `BOARD`'s 2 is the surface's
 * natural scale, what it draws at when the mat is drawn 1:1. The mat is rarely drawn 1:1, so
 * the board actually uses `boardScaleAt(fit)` below; callers outside the mat's own transform
 * still get this number.
 */
export const TOKEN_SCALE = {
    [TOKEN_SURFACE.BOARD]: 2,
    [TOKEN_SURFACE.CARRY]: 2,
    [TOKEN_SURFACE.FLOOR]: 2,
    [TOKEN_SURFACE.BANK]: 1,
    [TOKEN_SURFACE.INSPECT]: 1,
    [TOKEN_SURFACE.CATALOGUE]: 0.5
};

/**
 * Stepped art, smooth spacing: the board surface only.
 * The mat is drawn at its natural size and fitted into the window with CSS zoom
 * (`useBoardScale`, `Board.matZoomStyle`), so positions, the surface, rings, flags and the drop target all scale
 * smoothly. A sprite must not: at a fit of 0.21 a 128 u Token lands on screen as 26.88 px, a
 * fractional sample of 64 px art, which blurs. So the board's scale is chosen from the live
 * fit so that what the player sees is always a whole multiple of `ART_PX`.
 * `boardDeviceSteps` rounds the natural 2× times the fit, in device pixels, to the nearest whole
 * number, never below 1; `boardArtSteps` is that in CSS px. `boardScaleAt` divides it back by the
 * fit, giving the size in MAT UNITS that the zoom lands on exactly `steps × ART_PX` device pixels.
 * ⚠️ The mat-unit scale is deliberately fractional. The whole-number contract is about the
 * rendered pixel size, not the mat-unit number: `boardScaleAt(0.21)` is ~4.76 mat units and
 * exactly 64 px on screen. At a fit of 1 it is 2, so every caller outside the mat's zoom
 * is unchanged.
 * ⚠️ Below 1× the art is bigger than the Token's circle, and that is intended: the art steps
 * while spacing glides, so sprites spill over their neighbours on a small mat. This is a
 * drawing rule only; collision, `hitRadiusOf` and `minGap` are untouched, so what is drawn can
 * disagree with what the engine allows.
 */
export const boardDeviceSteps = (fit = 1, ratio = devicePixelRatioNow()) => {
    const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
    if (!Number.isFinite(fit) || fit <= 0) return TOKEN_SCALE[TOKEN_SURFACE.BOARD] * r;
    return Math.max(1, Math.round(TOKEN_SCALE[TOKEN_SURFACE.BOARD] * fit * r));
};

/**
 * The art step in CSS px: a whole number of DEVICE pixels a texel (`boardDeviceSteps`), so at
 * Windows' 125 % a texel is 2 device px (1.6 CSS px), never 1.25 or 2.5. At 100 % it is the
 * whole number it always was.
 */
export const boardArtSteps = (fit = 1, ratio = devicePixelRatioNow()) => {
    const r = Number.isFinite(ratio) && ratio > 0 ? ratio : 1;
    return boardDeviceSteps(fit, r) / r;
};

/** The BOARD surface's scale in MAT UNITS at a given mat fit (see above). */
export const boardScaleAt = (fit = 1, ratio = devicePixelRatioNow()) => {
    if (!Number.isFinite(fit) || fit <= 0) return TOKEN_SCALE[TOKEN_SURFACE.BOARD];
    return boardArtSteps(fit, ratio) / fit;
};

/**
 * Displayed size for a surface, accounting for 1x1 vs 2x2 large tokens. `scale` defaults to
 * the surface's own entry in `TOKEN_SCALE`; the board passes `boardScaleAt(fit)` instead so
 * its sprites land on whole pixels through the mat's zoom.
 */
export const tokenSizeFor = (surface, typeIdOrSize = 1, scale = TOKEN_SCALE[surface] ?? 1) => {
    let sizeMultiplier = 1;
    if (typeof typeIdOrSize === 'number') {
        sizeMultiplier = typeIdOrSize;
    } else if (typeof typeIdOrSize === 'string') {
        sizeMultiplier = getTokenType(typeIdOrSize)?.size || 1;
    }
    return ART_PX * sizeMultiplier * scale;
};

/**
 * Hard pixel shadows and outlines, as pictures.
 * - **A sprite at rest has no shadow at all.**
 * - **A held Token (`lifted`) and floating loot (`hovering`) cast a hard shadow**: a solid
 * black silhouette of the art, 2 art pixels down and to the right, pixel-crisp.
 * - **`outline`** (an outline kind, `OUTLINE_KINDS`: what each colour means and how thick) draws a
 * sharp coloured line on the art's own grid, around the art's own black outline. Its pixels touch
 * the art edge to edge only (`src/config/spriteFx.js`).
 * Both are images made from the art by `scripts/spriteFx.mjs` and drawn as plain layers
 * (`src/ui/utils/spriteFx.js`), with no live filter. A sprite the generator has not seen draws
 * without them, never broken.
 * ⚠️ Never add `will-change` to a sprite (3x slower).
 */
const LIFT_OFFSET_PX = 4;

const spriteImgStyle = (size, extra) => ({
    width: size,
    height: size,
    // ⚠️ Tailwind's preflight sets `img { max-width: 100% }`, which silently SHRINKS the art
    // to fit whatever box it lands in, and a shrunk sprite is a fractionally-scaled sprite.
    // dnd-kit sizes its DragOverlay to the source node, so a 128px carried Token was being
    // clamped to a smaller slot. The size asked for is the size rendered, everywhere.
    maxWidth: 'none',
    maxHeight: 'none',
    // Non-negotiable for the same reason: the browser's default smoothing would blur any
    // surface that ever got a fractional box.
    imageRendering: 'pixelated',
    ...extra
});

/**
 * PixelArt: a raw pixel sprite at an exact size. Split out from `TokenSprite` because the
 * floor draws items as well as Tokens at the same displayed size, but an item resolves its art
 * from the item registry and is drawn from a 32px source rather than a 64px one.
 * A sprite with nothing extra (the usual case off the mat) is one `<img>`. A sprite that can
 * carry a shadow or an outline (`lifted`, `hovering`, or any `outline` prop at all, even null)
 * is a small box: the caller's class and style go on the box, the layers sit inside it under
 * the `<img>`. Callers on the mat always pass `outline`, so the box stays put as the outline
 * comes and goes.
 * @param {boolean} lifted    held in the hand: hard shadow, art raised 4 px
 * @param {boolean} hovering  floating loot (and an unbuilt Foundation): hard shadow on the ground, art bobbing
 * @param {number}  [bobUnit] the bob's art pixel in this sprite's own units; defaults to the mat's
 * (`boardScaleAt(fit)`). A sprite drawn outside the mat (the drag ghost) passes its own.
 * @param {'look'|'hover'|'select'|'work'|'alert'|'muted'|'danger'|null} [outline] an `OUTLINE_KINDS` kind
 */
export const PixelArt = (props) => {
    if (!props.src) return null;
    preloadAlphaMask(props.src);
    if (props.lifted || props.hovering || props.outline !== undefined) return <LayeredPixelArt {...props} />;
    const { src, alt, size, className, style } = props;
    return (
        <img
            src={src}
            alt={alt}
            draggable={false}
            className={cn('pointer-events-none select-none', className)}
            style={spriteImgStyle(size, style)}
        />
    );
};

function LayeredPixelArt({ src, alt, size, lifted = false, hovering = false, bobUnit: bobUnitProp, outline = null, className, style }) {
    useSpriteFxVersion();
    const fit = useMatFit();
    const shadow = (lifted || hovering) ? shadowLayer(src, size, fit) : null;
    const ring = outline ? outlineLayer(src, size, outline) : null;
    const artRef = useRef(null);
    const bobUnit = bobUnitProp ?? boardScaleAt(fit);
    useLayoutEffect(() => (hovering ? startBob(artRef.current, bobUnit) : undefined), [hovering, bobUnit]);

    // `lifted` is a held object: raised by a fixed transform, and its shadow rises with it, 2 art
    // pixels down-right of the art. `hovering` is a floating one: raised by its bob (`lootBob.js`)
    // while its shadow stays on the ground, 2 art pixels down-right of where the art rests.
    // ⚠️ The ground shadow is drawn as the art is, so the two round to the same screen pixels: an
    // `<img>` (a background image is snapped to whole pixels, the art is not) placed by `translate`
    // (left/top are snapped to whole mat units first). `translate`, not `transform`, so the loot's
    // hop (`lootArc.js`) can move it without undoing it. Code looking for the art skips it
    // (`[data-sprite-shadow]`).
    return (
        <span
            className={cn('relative inline-block pointer-events-none select-none', className)}
            style={{ width: size, height: size, ...style }}
            data-sprite-outline={outline || undefined}
        >
            {shadow && hovering && (
                <img
                    src={shadow.url}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    data-sprite-shadow="true"
                    className="absolute left-0 top-0 pointer-events-none"
                    style={spriteImgStyle(size, { translate: `${shadow.offset}px ${shadow.offset}px` })}
                />
            )}
            <span
                ref={artRef}
                className={cn('absolute left-0 top-0', hovering && 'gi-sprite-hover')}
                style={{
                    width: size,
                    height: size,
                    transform: lifted && !hovering ? `translateY(-${LIFT_OFFSET_PX}px)` : undefined
                }}
            >
                {shadow && !hovering && (
                    <span
                        aria-hidden="true"
                        data-sprite-shadow="true"
                        style={layerStyle(shadow.url, shadow.offset, shadow.offset, size, size)}
                    />
                )}
                {ring && (
                    <span
                        aria-hidden="true"
                        data-sprite-ring={outline}
                        style={layerStyle(ring.url, -ring.pad, -ring.pad, size + 2 * ring.pad, size + 2 * ring.pad)}
                    >
                        <RingCopies thick={ring.thick} unit={ring.pad} />
                    </span>
                )}
                <img
                    src={src}
                    alt={alt}
                    draggable={false}
                    className="absolute left-0 top-0"
                    style={spriteImgStyle(size)}
                />
            </span>
        </span>
    );
}

/** A sprite id as a path from the site root, or null when it resolves to nothing. */
function spritePathOf(sprite) {
    const resolved = resolveSpritePath(sprite);
    if (!resolved) return null;
    return resolved.startsWith('/') ? resolved : `/${resolved}`;
}

/** The picture `TokenSprite` draws for Token `typeId` (or for its state's `sprite`), or null. */
export function tokenArtSrc(typeId, sprite = null) {
    return sprite ? spritePathOf(sprite) : tokenSpritePath(typeId);
}

/**
 * A Token, drawn for a given surface.
 * @param {string}  typeId    Token type id; art resolves through the registry.
 * @param {string}  surface   One of `TOKEN_SURFACE`. Decides the size; callers never state a
 * pixel value.
 * @param {boolean} lifted    Held by the cursor: hard shadow, art offset up. The size does not
 * change.
 * @param {string}  outline   an outline kind (`OUTLINE_KINDS`) or null: the coloured outline.
 * Mat callers always pass it; elsewhere leave it out.
 * @param {string}  alt       Overrides the registry name, for callers that already have a
 * label.
 * @param {number}  scale     Overrides the surface's own scale. The board passes
 * `boardScaleAt(fit)`; nothing else sets it.
 * @param {string}  sprite    Draws this sprite id instead of the type's own art, at the type's
 * size: a resting vein's empty rock (`Respawn.restingSpriteOf`).
 * @param {boolean} hovering  Floats as floor loot does (an unbuilt Foundation, a Token at its hover moment): the art bobs in
 * whole art pixels, its hard shadow stays on the ground. Wins over `lifted`'s raise.
 * @param {number}  bobUnit   See `PixelArt`.
 */
export const TokenSprite = ({ typeId, sprite = null, surface = TOKEN_SURFACE.BOARD, size, scale, lifted = false, hovering = false, bobUnit, outline, alt, className, style }) => {
    const src = tokenArtSrc(typeId, sprite);
    if (!src) return null;

    return (
        <PixelArt
            src={src}
            alt={alt ?? tokenName(typeId)}
            size={size ?? tokenSizeFor(surface, typeId, scale)}
            lifted={lifted}
            hovering={hovering}
            bobUnit={bobUnit}
            outline={outline}
            className={className}
            style={style}
        />
    );
};
