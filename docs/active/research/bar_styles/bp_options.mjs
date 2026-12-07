// The options on the bar page, with the exact values the picked one is built from. Sizes are in
// art pixels (the mat's art pixel: 2 screen pixels at the usual zoom); the card's bars use 2 screen
// pixels a unit, the card's own pixel.

/** The waits are moved on to these times left before the shots (real engine clocks). */
export const DEMO = Object.freeze({
    veinLeftMs: 34000,        // of the vein's 60 s recharge: "34s", a little over half left
    cometLeftMs: 24 * 60000 - 3000,  // of the comet's hour on the mat: "23m 57s", 40 % left
    workFill: 0.6             // the new work bars drawn 60 % through their cycle
});

/** The names' shimmer (tailwind.css `.gi-name-shimmer`): seven hues, each 35 % into white, red first. */
export const NAME_BANDS = Object.freeze(['#ffc1c1', '#ffe0bb', '#fff7c1', '#c1ffd0', '#c1f1ff', '#d2cbff', '#ffc6f3']);
/** The same seven hues at twice the colour (each band's distance from white doubled). */
export const STRONG_BANDS = Object.freeze(['#ff8383', '#ffc177', '#ffef83', '#83ffa1', '#83e3ff', '#a597ff', '#ff8de7']);

/**
 * Every new bar: a black edge one art pixel wide with stepped corners (as the mat's health bars),
 * the dark inside `#0d0a08` (the speech fill the health bars use), the fill on it with a light top
 * row and a dark foot row one art pixel each, and the time written on the bar, centred, in the mat's
 * small bold type (`--font-size-xxs` at the plate unit, as the health bar's `19/24`).
 * `w`, `h`: the bar's outside size in art pixels. `text`: `outline` white with the game's black
 * outline; `ink` dark ink over the fill turning white with the outline over the empty part.
 */
export const WORK_OPTIONS = Object.freeze([
    {
        letter: 'A', caption: 'White shimmer, soft (the names\' own colours), time in dark ink',
        w: 32, h: 7, bands: NAME_BANDS, bandArt: 6, text: 'ink'
    },
    {
        letter: 'B', caption: 'White shimmer, soft, time in white with the black outline',
        w: 32, h: 7, bands: NAME_BANDS, bandArt: 6, text: 'outline'
    },
    {
        letter: 'C', caption: 'Stronger shimmer (twice the colour, bands half as wide), one art pixel taller, time in dark ink',
        w: 32, h: 8, bands: STRONG_BANDS, bandArt: 3, text: 'ink'
    }
]);

/** The draining wait bar: the same bar as A's size, one colour, time in white with the outline. */
export const WAIT_OPTIONS = Object.freeze([
    { letter: 'D', caption: 'Sky blue', fill: '#3f8fe0', light: '#86c3f5', dark: '#245e9e' },
    { letter: 'E', caption: 'Violet', fill: '#8a5fd6', light: '#b99bf0', dark: '#5a3a9c' },
    { letter: 'F', caption: 'Sea teal', fill: '#1f9fa6', light: '#5fd3d3', dark: '#126a70' },
    { letter: 'G', caption: 'Rose pink', fill: '#cf4f9c', light: '#f08cc4', dark: '#8c2f66' }
]);

export const WAIT_BAR = Object.freeze({ w: 32, h: 7, text: 'outline' });
