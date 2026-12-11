// The ready-made shadow and outline images.

/**
 * ⭐ **Shadows and outlines are pictures, not filters.**
 *
 * - **Hard shadow:** a solid black silhouette of the sprite, 2 art-pixels down
 *   and to the right, shown ONLY on a Token being dragged and on floating loot.
 *   A Token resting on the board has no shadow.
 * - **Outlines replace the glow:** what each colour means is `OUTLINE_KINDS`.
 *   They sit around the art's own 1-px black outline.
 *
 * Both are generated from the sprite PNGs by `scripts/spriteFx.mjs` (a Vite
 * plugin: on `npm run dev` and `npm run build`, and again whenever a sprite is
 * added or changed while the dev server runs) into the git-ignored
 * `public/_gen/sprite-fx/`. Nothing is written into `public/assets/`.
 *
 * ⚠️ **This file imports nothing**, because the generator (plain Node) reads it
 * as well as the game. It is the one place the two agree on names and sizes.
 */

/** Where the generated images live, under `public/` (and so under `dist/`). */
export const SPRITE_FX_DIR = '_gen/sprite-fx';

/** Bump to make every machine regenerate everything on its next start. */
export const SPRITE_FX_VERSION = 6;

/**
 * The outline colours, as RGB. `work` is `--color-gi-success` (#09b554);
 * `alert` is Tailwind red-500, the alert badges' red. `muted` (`--color-gi-muted`, #737373) and
 * `danger` (`--color-gi-danger`, #ff2d55) are Demolish mode's hover outlines, a Token it cannot
 * mark and one it can. `select` (`--color-gi-gold`, #fbbf24) marks the Token whose card is open.
 */
export const OUTLINE_COLOURS = Object.freeze({
    work: [9, 181, 84],
    hover: [255, 255, 255],
    alert: [239, 68, 68],
    muted: [115, 115, 115],
    danger: [255, 45, 85],
    select: [251, 191, 36]
});

/**
 * ⭐ **The outline kinds, defined once.** Each names the generated picture it draws
 * (`OUTLINE_COLOURS`), how many art pixels thick it is, and its `rank`: where several apply to one
 * sprite, the highest rank is the one drawn.
 * - `hover`: white, what is under the pointer and what it points to (a hovered hero's Token, a
 *   booster link while a support is carried).
 * - `select`: gold, what is open or picked.
 * - `look`: the thicker gold, "look here": the tutorial's target, a hovered Token Summary row's
 *   Tokens, a hovered banner's subjects. Above hover and selection.
 * - `work`, `danger`, `muted`: a carried hero's workable Tokens (green), and a map mode's hover
 *   (Demolish red, or muted grey where the mode cannot act).
 * A thicker kind is the one-pixel ring drawn again one art pixel up, down, left and right, so it
 * needs no picture of its own and every pixel of it stays on the art's grid.
 */
export const OUTLINE_KINDS = Object.freeze({
    look: Object.freeze({ colour: 'select', thick: 2, rank: 4 }),
    hover: Object.freeze({ colour: 'hover', thick: 1, rank: 3 }),
    danger: Object.freeze({ colour: 'danger', thick: 1, rank: 3 }),
    muted: Object.freeze({ colour: 'muted', thick: 1, rank: 3 }),
    work: Object.freeze({ colour: 'work', thick: 1, rank: 2 }),
    select: Object.freeze({ colour: 'select', thick: 1, rank: 1 }),
    alert: Object.freeze({ colour: 'alert', thick: 1, rank: 0 })
});

/** The generated picture an outline kind draws, and its thickness in art pixels. */
export function outlineKindOf(kind) {
    return OUTLINE_KINDS[kind] || (OUTLINE_COLOURS[kind] ? { colour: kind, thick: 1, rank: 0 } : null);
}

/**
 * ⭐ **The outline is one art pixel, on the art's own grid, cardinal only**. An outline pixel sits
 * where a clear pixel touches the art EDGE TO EDGE — up, down, left or right —
 * never where it only touches it corner to corner. That is a plus-shaped
 * (4-connected) dilation of the full alpha mask (the art's own black border
 * counts as art), minus the art. It is drawn scaled with the sprite, exactly
 * like the art, so every outline pixel is a whole art pixel.
 *
 * Why not 8-connected: the corner-only pixels it adds make "doubles" — L-shaped
 * clumps where a 1-px line turns — and a line that looks chunky and uneven.
 * Why not thinner than an art pixel: on a 2× sprite that draws half-pixels,
 * off the art's grid.
 */
/**
 * Animated sprite sheets: their frame grid, so an outline is grown **inside
 * each frame's cell, padded by one pixel a side** and never bleeds into the
 * next frame. The same numbers
 * `AnimatedHeroSprite` (8 × 3) and `AnimatedEnemySprite` (4 × 4) draw with —
 * they import them from here.
 */
export const HERO_SHEET_GRID = Object.freeze({ cols: 8, rows: 3 });
export const ENEMY_SHEET_GRID = Object.freeze({ cols: 4, rows: 4 });

/** A sheet is its still sprite's name plus `_sheet` (and a word after it: `_sheet_walk`, `_sheet_raw`). */
export const SHEET_GRIDS = Object.freeze([
    { test: /^assets\/heroes\/[^/]+_sheet(_[^/]*)?\.png$/i, ...HERO_SHEET_GRID },
    { test: /^assets\/enemies\/.+_sheet(_[^/]*)?\.png$/i, ...ENEMY_SHEET_GRID }
]);

/** The sheet grid for an asset path (`assets/...`), or null for a single sprite. */
export function sheetGridOf(rel) {
    const hit = SHEET_GRIDS.find(g => g.test.test(rel));
    return hit ? { cols: hit.cols, rows: hit.rows } : null;
}

/**
 * Which sprites get outlines as well as a silhouette: anything that can stand
 * on the mat. A Token's art may be any sprite the CMS points it at — the
 * stress boards' fixture Tokens wear skill icons, two real Tokens borrow
 * playmat art — so that is everything except the UI's own chrome. Flags are
 * the one UI sprite on the mat; the coins are an item, outlined where a price is.
 */
export function isOutlined(rel) {
    if (/^assets\/ui\/u_(flag|coin)_/i.test(rel)) return true;
    return !/^assets\/ui\//i.test(rel);
}

/** Folders never processed: not sprites, or not shipped. */
export const SKIPPED_DIRS = Object.freeze(['archive', 'audio', 'backgrounds', 'maybe', 'waste']);

/** Larger images are backgrounds or icons, never mat sprites. */
export const MAX_SILHOUETTE_PX = 512;
export const MAX_OUTLINE_PX = 512;

/**
 * Solid-colour copies of a mat sprite, for the mat's flashes (a hit's white, a rare find's gold, a
 * heal's green): the art's own shape, every pixel one colour, at the art's own size (a sheet keeps
 * its grid). RGB.
 */
export const TINT_COLOURS = Object.freeze({
    white: [255, 255, 255],
    gold: [255, 214, 90],
    green: [74, 222, 128]
});

/**
 * Pixel dissolve: the art in its own colours with only this share (%) of its pixels kept, on a
 * checkerboard of art pixels. Each smaller share keeps a subset of the larger one's pixels, so a
 * dissolve only ever takes pixels away (100 → 50 → 25 → gone).
 */
export const DITHER_STEPS = Object.freeze([50, 25]);

/**
 * The afterimage trail's colour: the dithered steps are also made in this one solid colour, so a
 * copy trailing a moving sprite is a light speckle, not a second solid silhouette.
 */
export const TRAIL_TINT = 'white';

/**
 * Which sprites get dithered copies: only what a dissolve plays on (a beaten enemy, loot sliding
 * into its pile). Full-colour copies weigh far more than the one-colour ones.
 */
export function isDissolved(rel) {
    return /^assets\/(enemies|items)\//i.test(rel);
}

/** Whether art pixel (x, y) survives at `share` % ({@link DITHER_STEPS}). */
export function ditherKeeps(x, y, share) {
    if (share >= 100) return true;
    if (share >= 50) return (x + y) % 2 === 0;
    return x % 2 === 0 && y % 2 === 0;
}

/**
 * The look a summon wears while it borrows its enemy's art, so it reads as the guild's and not a
 * hostile copy: **spectral blue**. Every art pixel is turned toward `hue` at its own lightness (its
 * saturation kept, never below `minSat`) and mixed in at `strength`; the art's near-black outline
 * (lightness under `keepDarkBelow`) stays as it is. At rest it wears no outline, like any sprite.
 * The numbers are the ones the owner picked from `docs/active/research/summon_look/` (look A).
 */
export const SUMMON_LOOK = Object.freeze({
    name: 'spectral',
    hue: 200,
    minSat: 0.45,
    strength: 0.6,
    keepDarkBelow: 0.1
});

/**
 * Which sprites get a summon-look copy: the enemies' single sprites, the only art a summon
 * borrows (its figure is a still; a sheet animates an enemy Token, never a summon).
 */
export function isSummonBorrowable(rel) {
    return /^assets\/enemies\//i.test(rel) && !sheetGridOf(rel);
}

/** Folder names, relative to `SPRITE_FX_DIR`. */
export const silhouetteFolder = () => 'sil';
export const outlineFolder = (colour) => `ol-${colour}`;
export const tintFolder = (colour) => `tint-${colour}`;
export const ditherFolder = (share, tint = null) => (tint ? `dither-${tint}-${share}` : `dither-${share}`);
export const summonLookFolder = () => `summon-${SUMMON_LOOK.name}`;

/** The summon-look copy of asset `rel` (`assets/...`), as a public path, or null where none is made. */
export function summonLookPath(rel) {
    return typeof rel === 'string' && isSummonBorrowable(rel) ? `${SPRITE_FX_DIR}/${summonLookFolder()}/${rel}` : null;
}

/** The asset a summon-look path (leading `/` or not) was made from, or null for any other path. */
export function summonLookSource(p) {
    if (typeof p !== 'string') return null;
    const prefix = `${SPRITE_FX_DIR}/${summonLookFolder()}/`;
    const s = p.replace(/^\/+/, '');
    return s.startsWith(prefix) && s.slice(prefix.length).startsWith('assets/') ? s.slice(prefix.length) : null;
}

/**
 * The hard shadow's offset, in whole screen pixels: 2 art pixels, where one
 * art pixel is `k` screen pixels — never less than one.
 */
export const SHADOW_ART_PX = 2;
export function shadowScreenPx(k) {
    return Math.max(1, Math.round(SHADOW_ART_PX * k));
}
