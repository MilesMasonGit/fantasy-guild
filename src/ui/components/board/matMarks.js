import * as BoardState from '../../../systems/board/BoardState.js';
import { STAND_GAP } from '../../../systems/board/HeroMotion.js';
import { artRadiusOf } from '../../../config/matGeometry.js';
import { tokenSizeFor, TOKEN_SURFACE, boardScaleAt, boardDeviceSteps } from '../base/TokenSprite.jsx';
import { devicePixelRatioNow } from '../../utils/devicePixel.js';
import { lengthText } from '../../../utils/Formatters.js';

/**
 * The marks under a worked Token, with no React: its progress bar and the time one cycle takes
 * (`WorkBarLayer` draws them), where they stand, and the mat's UI pixel the marks off the art are
 * measured in. A worked Token shows nothing else under it: its problem is its centred '!', and
 * its charges, skill and timers are on its card (docs/active/concept_playmat_declutter.md §15).
 */

/**
 * Mat units for one plate pixel at a mat fit: the mat's UI pixel (health bars, the fight button,
 * speech, the bar's time), whole device pixels, half the art's steps, never below one (a 1× mat
 * keeps them at their 2× size).
 */
export function plateUnit(fit = 1) {
    const f = Number.isFinite(fit) && fit > 0 ? fit : 1;
    const ratio = devicePixelRatioNow();
    return Math.max(1, Math.floor(boardDeviceSteps(f, ratio) / 2)) / ratio / f;
}

/**
 * A bar on the mat (the work bar, a wait bar), in the Token's art pixels: inside at least `W`
 * wide and `H` tall, in a black `EDGE` all round with stepped corners, its time written on it. It
 * fills in whole art-pixel steps, one per art pixel of its inside; a time too wide for it widens it
 * in whole art pixels to the time plus `TEXT_PAD` each side.
 */
export const BAR = Object.freeze({
    W: 30,
    H: 5,
    EDGE: 1,
    TEXT_PAD: 3,
    /** How far below the name's foot line the bar's top stands. */
    DROP: 2
});

/** How tall a bar is outside, in art pixels. */
export const BAR_STRIP_ART = BAR.H + 2 * BAR.EDGE;

/** A bar's outside width in art pixels for a time `textArt` art pixels wide: never narrower than `W` inside. */
export function barCells(textArt) {
    const w = Number(textArt);
    const need = Number.isFinite(w) && w > 0 ? Math.ceil(w - 1e-6) + 2 * BAR.TEXT_PAD : 0;
    return Math.max(BAR.W + 2 * BAR.EDGE, need);
}

/** How far the marks under the art tuck up under its foot (the art's last rows are its shadow), in plate pixels. */
const TUCK = 2;

/** The art the marks stand under: the Token's. */
function artOf(typeId, fit) {
    return tokenSizeFor(TOKEN_SURFACE.BOARD, typeId, boardScaleAt(fit));
}

/**
 * How far below a Token's point its name's foot stands, in mat units: tucked under the art's
 * foot, so the name reads over the art's bottom edge and the bar hangs just under it.
 */
export function nameFootOf(typeId, fit = 1) {
    return artOf(typeId, fit) / 2 - TUCK * plateUnit(fit);
}

/** The strip's height in mat units. */
export const barStripH = (fit = 1) => BAR_STRIP_ART * boardScaleAt(fit);

/**
 * Where Token `typeId`'s bar stands, in mat units: a slot `width` wide centred on the seam between
 * the Token and its hero (`side` −1/1; 0 centres it on the Token), its top just under the name's
 * foot. Too near the mat's foot to fit, it goes over their heads instead. On whole screen pixels,
 * so the bar's art pixels and the pixel font stay sharp.
 * @returns {{left: number, top: number, width: number}}
 */
export function barPlace({ x, y, typeId, side = 1, fit = 1, matH = Infinity, width = 160 }) {
    const art = boardScaleAt(fit);
    const toward = side === 0 ? 0 : side === -1 ? -1 : 1;
    const seam = x + toward * (artRadiusOf(typeId) + STAND_GAP) / 2;
    const height = barStripH(fit);
    let top = y + nameFootOf(typeId, fit) + BAR.DROP * art;
    if (top + height > matH) top = y - artOf(typeId, fit) / 2 - height;
    const snap = (v) => Math.round(v * fit) / fit;
    return { left: snap(seam - width / 2), top: snap(top), width };
}

/**
 * How much further down a hero's name below them goes while their Token's bar shows, in mat
 * units: past the strip.
 */
export function barNameDrop(fit = 1) {
    return barStripH(fit) + BAR.DROP * boardScaleAt(fit);
}

/** The time one cycle takes, as the bar says it (compact): `3s`, `12.5s`; null with no cycle known. */
export function cycleText(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return null;
    return lengthText(ms);
}

/**
 * What Token `id`'s bar needs, as a flat projection (`useTokenState`'s contract), or null while no
 * hero has reached it. `blocked`: any engine alert on a worked Token stops its cycle, and the bar
 * holds there, grey. `typeId` is the Token's the bar stands under: where its hero works it from (a
 * Hideout's camp, `BoardState.workSiteOf`).
 * @returns {{typeId: string, heroId: string, side: number, blocked: boolean}|null}
 */
export function workBarOf(id) {
    const instance = BoardState.getTokenById(id);
    const heroId = instance ? BoardState.workerOf(id) : null;
    if (!heroId) return null;
    const site = BoardState.getTokenById(BoardState.workSiteOf(heroId)) || instance;
    return {
        typeId: site.typeId,
        heroId,
        side: BoardState.heroBodyOf(heroId)?.side === -1 ? -1 : 1,
        blocked: !!instance.alert
    };
}
