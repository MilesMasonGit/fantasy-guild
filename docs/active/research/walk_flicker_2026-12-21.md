# Do walking heroes get darker? (brief 1270 R1, T-1072), 2026-12-21

*Engineer-tier measurement. No game code was changed. Wound down early on the director's word, so two parts are
unfinished and marked so. Each finding below says whether it was measured or reasoned.*

## Verdict

1. **The stepping is not the cause (proven, at 100 % and 125 %).** A walking hero is drawn with exactly its sheet's
   colours, every art pixel 2 x 2 screen pixels, in every frame. No row or column changes width as it moves.
   The brief's starting point, art at about 1.6 screen pixels per art pixel, is wrong: the fit times two is 1.7 at the
   owner's size, and `boardDeviceSteps` (`TokenSprite.jsx`) rounds that to 2.
2. **The art is a small real cause (proven).** Four of the five animated heroes have walk frames slightly darker than
   their standing frames: 0.9 % to 3.0 % on average, 3 % to 7.5 % in the darkest frame of the cycle. The recruit's walk
   is brighter, and a hero with only a portrait does not change at all.
3. **Nothing else darkens a walker (proven)**: no filter, opacity, shadow, blend, other image setting or extra layer.
   The one exception is deliberate: a knocked-out hero limping home wears the rest grey.
4. **Whether the art explains what the owner sees is not proven.** Another candidate is the ground (**provisional**, one
   spot measured): a hero at work stands on ground the job area has darkened and greyed, and is brighter than it; the same
   hero walking on open grass is darker than it. The hero's own pixels hardly change.

## Method

- The perf build of this branch (production code plus the measuring harness), in headless Chrome 159 on this PC's
  graphics card. A new guild by real clicks. Window 1920 x 1017 at 100 % (fit 0.85), and 1536 x 814 CSS px at 125 %, the
  same screen area (fit 0.65).
- **Stepped capture, 60 frames a second.** The page's clock was frozen and moved 1/60 s a frame, with the engine's real
  tick each 100 ms and the game's own glide held to that clock. So the frames are consecutive and none is missed.
- **Masking.** Each frame was shot twice: as drawn, and with the hero's sheet swapped for one whose colours say which art
  pixel each is. That gives the hero's own pixels without the mat, and the width of every art row and column.
- **Brightness** is luma, 0 to 255 (0.2126 R + 0.7152 G + 0.0722 B). **Contrast** is its standard deviation.
  **Dark share** is the share of pixels under 40.
- **Live capture.** The game on its own clock, no stepping: 60 screenshots of a walk, each matched to the sheet, and the
  hero's place logged in every animation frame.

## 1. Walking against standing

At 100 %: 379 standing and 777 walking frames (130 a hero, 127 for the portrait: just over two walk cycles).

| Hero | Brightness standing | walking (lowest to highest) | Change | Contrast standing / walking | Dark share standing / walking |
|---|---|---|---|---|---|
| Fighter | 94.65 | 93.78 (91.69 to 95.14) | -0.9 % | 65.8 / 66.0 | 35.1 % / 34.5 % |
| Recruit | 79.96 | 81.07 (80.25 to 81.88) | +1.4 % | 43.9 / 44.6 | 0 % / 0 % |
| Rogue | 48.28 | 47.54 (46.57 to 48.87) | -1.5 % | 21.4 / 21.3 | 53.5 % / 55.9 % |
| Wizard | 83.03 | 80.53 (76.61 to 83.76) | -3.0 % | 49.1 / 51.5 | 25.7 % / 27.9 % |
| Ranger | 63.98 | 62.54 (61.59 to 63.91) | -2.3 % | 46.0 / 45.3 | 41.8 % / 42.6 % |
| Cleric (portrait) | 115.22 | 115.25 (114.81 to 115.57) | 0 % | 78.2 / 78.2 | 34.2 % / 34.2 % |

- In 46 wizard and 35 cleric frames a bird or petal from the sky layer hid a few of the hero's pixels; that is all of the
  cleric's variation. At 125 %, with nothing in the way, the cleric reads 115.22 in every frame.
- At 125 % (366 standing, 777 walking) the changes are -1.0, +1.5, -1.2, -3.1, -2.4 and 0 %.

**From one step to the next** (both scales, 686 pairs of consecutive frames each where the hero moved or held and the walk
frame stayed the same):

| | 100 % | 125 % |
|---|---|---|
| Hero pixels in exactly the sheet's colour | 100 % in every frame | 100 % in every frame |
| Pairs in which any art pixel changed colour | 0 | 0 |
| Pairs in which a row or column changed width | 0 | 0 |
| Rows or columns not 2 px wide, walking | 0 | only the picture's outermost column, 1 px, in one walk frame of each sheet |

Brightness changes only when the walk frame itself changes, eight times a second, by at most 2.6. The hero moves 0 to 2
device pixels a frame at 60 Hz.

**Would the measure have seen it? Two guards, fighter, 100 %:**

| Forced | Row widths | Pairs whose widths changed | Walking brightness |
|---|---|---|---|
| Art at 1.6 px, whole-pixel steps | a mix of 1 and 2 | 0 of 60 | 93.79 |
| Art at 1.6 px and fractional steps | a mix of 1, 2 and 3 | **60 of 60** | 93.83, flickering up to 2.3 between frames |

So the measure sees the described flicker when it exists. It needs an uneven size and fractional steps together; a
whole-pixel step cannot change which rows are doubled at any size. Even then the average does not get darker.

## 2. The sheets themselves

Read straight from the pictures; walk frames are counted from 0 to 7. No sheet has half-transparent pixels.

| Sheet | Idle average | Walk average | Darkest walk frame | Against idle average |
|---|---|---|---|---|
| Fighter | 94.64 | 93.69 (-1.0 %) | frame 3: 91.7 | -3.1 % |
| Recruit | 79.96 | 81.00 (+1.3 %) | frames 4 and 7: 80.3 | +0.4 % |
| Rogue | 48.25 | 47.60 (-1.3 %) | frames 3 and 4: 46.6 | -3.4 % |
| Wizard | 83.08 | 80.58 (-3.0 %) | frame 4: 76.9 | -7.4 % |
| Ranger | 63.98 | 62.47 (-2.4 %) | frame 2: 61.6 | -3.7 % |

- At 100 % the screen matches the sheet's brightness exactly wherever nothing covers the hero, so section 1's
  differences are the art's own.
- The palettes are nearly the same. The shares move: the wizard's walk shows less mid blue (24.1 % to 17.0 %) and more
  dark blue and near-black; the ranger's less light green (9.9 % to 8.2 %) and more dark green.
- The fighter, rogue and wizard dip in the middle of the cycle, once a second.

## 3. Anything else that could darken a walker

- **Styles** on the hero, everything inside it and everything above it: no filter, opacity 1, no blend, shadow or mask,
  `image-rendering: pixelated` standing and walking. Only the stacking order differs (walkers draw over standing heroes).
- **Layers**: 2 drawn layers standing, 2 walking.
- **The limp grey** (`GREY_REST`): brightness 90.9 against 94.3, -3.7 %, and most of the colour drained. By design, on a
  knocked-out hero only.
- **Cloud shadows** are drawn over heroes, standing or walking alike (read in the code). None crossed a hero in these runs.

**The ground round the hero** (live, fighter, 100 %; the 16 screen pixels round the figure):

| | Hero | Ground | Ground's colour strength | Hero against ground |
|---|---|---|---|---|
| Standing idle (16 shots) | 94.6 | 126.0 | 79 | 0.75 |
| Walking on open ground (60) | 93.7 | 122.8 | 80 | 0.77 |
| At work, job area shown (24) | 94.9 | 78.6 | 47 | **1.21** |
| At work, job area hidden (24) | 94.9 | 85.2 | 79 | 1.11 |

Most of the gap between working and walking is what the hero stands in front of (here a berry bush and a dark field); the
job area adds the rest. An idle hero and a walking one have the same surroundings, so this could only explain a hero
looking darker than **a working one**. That a figure looks darker on brighter ground is a known effect of the eye; that
it is what the owner sees is reasoned, not measured.

## 4. Two small faults found on the way (neither darkens a walker)

- **A cut-off glide.** Live, a tick that comes early (91 ms after the last was seen) ends the glide one jump short; the
  next then covers 9 px in 8 jumps, so the box stands between pixels for about 100 ms. Share of walking frames: 5.2 %
  (45 of 861) in one run, 0.2 % (12 of 5,844) in a longer one, 0 of 5,776 at 125 %. It shows only at an exact half
  pixel: at 100 % 27 of the picture's 128 rows and columns come out the wrong width, and brightness rises by 0.3. That
  happened in 4 of the 861 frames and in none of the longer runs. All 60 live walking screenshots were exact.
- **At 125 % a standing animated hero's second-lowest art row is 3 px and the lowest 1 px**, in every idle frame. It is
  the standing hero that is affected, by under 0.3 % of brightness. The owner plays at 100 %.

## 5. The possible fixes

| Fix | What it would do | Changes the look? |
|---|---|---|
| Move walkers in whole art pixels, like the loot bob | Nothing for brightness (every step already shows the same pixels). Jumps of 2 px half as often | Yes: a choppier walk |
| Stand the art on a whole-size grid while walking | Nothing: it already is | No |
| **Even out the walk frames in the art** (wizard and ranger first, then the dips in fighter and rogue) | Removes the only measured darkening | Slightly. The owner's art, not code |
| Soften the job area's tone | Narrows the gap between a working and a walking hero, by the smaller part | Yes, every job area. Only if the owner means working heroes |
| Glide from where the box really stands | Removes the cut-off glide of section 4. Not the darkness | No |

**Recommendation: do not build W1 as written.** No drawing change can fix a darkening the drawing does not cause. Ask the
owner first:

> When a hero looks darker while walking, what are you comparing with?
> - **A. The same hero standing idle** (recommended to check first, with the wizard or ranger): then it is the art, and
>   the fix is a touch-up of the walk frames.
> - **B. A hero at work**: then it is most likely the ground, and the choice is the job area's tone or leaving it.
> - **C. A hero limping home after a knock-out**: that grey is deliberate.
> - **D. Every hero, a portrait one too**: then it is the eye or the screen, since a portrait's pixels do not change.

The cut-off glide is worth a small ticket of its own.

## Not measured

- The desktop app (WebView2) and the owner's own save; everything here is headless Chrome.
- The screen itself. Some panels lag when dark pixels turn light, which can darken anything that moves; a screenshot
  cannot show it. Nor was the blur of an eye following the hero modelled.
- The ground comparison at more than one work spot, on other ground, or with another hero.
- Live walks with a hero other than the fighter. This PC drew them at about 164 frames a second, not 60.
- Which heroes the owner had on the mat when they saw it.

## Evidence

Scripts, captures and pictures are in the session's scratchpad, which may be cleared:
`C:\Users\16048\AppData\Local\Temp\claude\s\656877925220\scratchpad\r1\`. `capture.mjs` (stepped capture; `--neuter`
and `--fraction` are the guards), `analyse.mjs`, `sheets.mjs`, `live.mjs`, `extras.mjs`, `pictures.mjs`; frames in
`d100`, `d125`, `neuter`, `fraction`, `live100`, `x100`, `x125`. They need the perf build in this worktree
(`npm run build:perf`).
