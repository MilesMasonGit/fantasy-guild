# Bar styles: the pick page (brief 1160 P1, T-915)

**The page: [`bar_styles_options.png`](bar_styles_options.png).** Pick one work bar (A, B or C)
and one wait colour (D, E, F or G). Nothing is built in the game yet.

Real game screenshots at 1920 x 1080 (mat fit 0.85, so one art pixel is 2 screen pixels): a new
guild, a Copper Vein worked by a hero, a second Copper Vein spent and recharging (34s left of 60s),
and a Copper Comet event (23m 57s left of its hour). The game's own bar strip was emptied and each
option drawn in its place by the capture script, in the page only; `src/` was not changed. Each
cell's crops are in `sources/` (`<cell>_ctx.png` the cell picture, `<cell>_bar.png` the bar the page
shows at 3x, `<cell>_source.png` a wider crop or the whole card).

## The options

| | What it is |
|---|---|
| Today | Work: green bar 24 x 4 art px, the cycle time beside it on the dark strip. Wait: the same green bar filling, a clock (`0:34`) beside it; on the card a thin gold bar and the clock. |
| **A** | Work bar white with the names' shimmer colours, time on the bar in dark ink (turning white past the fill). |
| **B** | As A, time in white with the game's black outline. |
| **C** | Stronger shimmer (twice the colour), bands half as wide, one art pixel taller, time in dark ink. |
| **D** | Wait bar sky blue, draining, time on the bar. |
| **E** | Wait bar violet. |
| **F** | Wait bar sea teal. |
| **G** | Wait bar rose pink. |

## Exact values (for building the pick)

All in `bp_options.mjs`; the drawing is `makeBar` in `bp_capture_bars.mjs`.

**Every new bar** (mat): outside 32 art px wide (grows in whole art pixels to fit its time plus 3 art
px each side: the comet's `23m 57s` made it 40) by 7 art px tall (C: 8). A black edge 1 art px all
round with stepped corners (the mat health bar's `stepped()` clip, `HealthBar.jsx`); inside
`#0d0a08` (`SPEECH_FILL`, as the health bar). The fill steps in whole art pixels from the left. A
light top row and a dark foot row, 1 art px each, over the fill. No dark backing strip (the time is on
the bar, as the health bar's `19/24`). The time centred on the whole bar, bold, tabular figures, at
the mat's small size `calc(var(--font-size-xxs) * plateUnit)` (the size of today's time beside the
bar). The bar stands where today's strip stands (`barPlace`).

**Work bars** (fill shown at 60 %):
- Shimmer bands, left to right, each 6 art px wide (C: 3), repeating:
  - A, B (the names' own, `.gi-name-shimmer`): `#ffc1c1 #ffe0bb #fff7c1 #c1ffd0 #c1f1ff #d2cbff #ffc6f3`
  - C (twice the colour): `#ff8383 #ffc177 #ffef83 #83ffa1 #83e3ff #a597ff #ff8de7`
- Top row `rgba(255,255,255,0.7)` over the bands, foot row `rgba(0,0,0,0.22)`.
- The names' bands are 12 mat units in the game, which is not a whole number of art pixels at most
  fits; the page uses 6 art px (12 screen px here). The names sweep right 2px a step over 5.6 s
  (`gi-name-sweep`); on the bar the same sweep would run in whole art pixels. The picture is a still.
- Dark ink (A, C): `#1a120b` with no outline, clipped to the fill; the same time in white with the
  game's outline over the empty part.

**Wait bars** (draining: full when the wait starts, the fill is the time left; white time with the
game's outline):

| | Fill | Top row | Foot row |
|---|---|---|---|
| D sky blue | `#3f8fe0` | `#86c3f5` | `#245e9e` |
| E violet | `#8a5fd6` | `#b99bf0` | `#5a3a9c` |
| F sea teal | `#1f9fa6` | `#5fd3d3` | `#126a70` |
| G rose pink | `#cf4f9c` | `#f08cc4` | `#8c2f66` |

They keep clear of the work bar (white, today green `#09b554`), the health bar's tones (green
`#3fa34d`, amber `#d9962b`, red `#c8322b`) and the gold of the waiting tone and the shrine bar.

**On the card** the wait bar takes the place of today's bar and clock row in the status strip (brief
1150 F4), the strip's words above it unchanged: 2 screen px a unit, the card's full width, 10 units
tall (the body type is 16 px, so the bar is the type plus an edge each side), the time on it in the
card's body type.

## Run it again

`npx vite --port 5392 --strictPort`, then `node bp_capture_bars.mjs http://localhost:5392/` from
this folder (about two minutes). It writes `bar_styles_options.png`, `sources/` and `bp_report.json`.
