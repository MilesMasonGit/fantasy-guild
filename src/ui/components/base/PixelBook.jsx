import { pixelIconSrc, pixelIconSize } from './pixelIcon.js';

/**
 * The Encyclopedia button's open book, drawn in code as pixel art in the bomb's style until the
 * owner draws one (owner 2026-11-30).
 */

/** `p` page, `l` a line of text, `g` the gutter, `c` the cover; `.` clear. */
const ROWS = [
    '.pppp...pppp.',
    'pppppp.pppppp',
    'pllllpgpllllp',
    'ppppppgpppppp',
    'pllllpgpllllp',
    'ppppppgpppppp',
    'pllllpgpllllp',
    'ppppppgpppppp',
    'cccccpgpccccc',
    '.ccccc.ccccc.'
];

const COLOURS = Object.freeze({ p: '#efe3c4', l: '#8f7b5a', g: '#b39e78', c: '#8a3a2a' });

export const BOOK_ICON_SIZE = Object.freeze(pixelIconSize(ROWS));

let src = null;

/** The open book as an image URL, built once. */
export function bookIconSrc() {
    if (!src) src = pixelIconSrc(ROWS, COLOURS);
    return src;
}

/** The open book, for a plain Encyclopedia button. */
export const PixelBook = () => (
    <img
        data-pixel-book
        src={bookIconSrc()}
        alt=""
        draggable={false}
        width={BOOK_ICON_SIZE.width}
        height={BOOK_ICON_SIZE.height}
        className="select-none pointer-events-none"
        style={{ imageRendering: 'pixelated' }}
    />
);
