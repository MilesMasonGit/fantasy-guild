# Walking heroes look darker: a touch-up list for the pixel art

## The short version

- **Start with the wizard.** Frame 4 is the worst (7.5 % darker than standing), then frames 3, 5 and 2.
- **Then the ranger:** frames 2 and 4.
- **Then, if you still want to:** the rogue (frames 3 and 4) and the fighter (frames 3 and 4).
- **Leave the recruit alone.** Its walk is a little brighter than its standing pose, never darker.
- The cause in each case is the same: in those frames more of the picture is painted in a dark shade and less in a
  light one, mostly on cloaks and robes. No new colours are needed.

**Counting frames.** Frames here count from 0, so **frame 4 is the fifth picture from the left**. If your drawing
program counts from 1, add one.

## Which files to open

One file per hero, 512 x 192 pixels, cut into squares of 64 x 64: 8 across and 3 down.

| Hero | File |
|---|---|
| Wizard | `public/assets/heroes/hn_wizard_sheet.png` |
| Ranger | `public/assets/heroes/hn_ranger_sheet.png` |
| Rogue | `public/assets/heroes/hn_rogue_sheet.png` |
| Fighter | `public/assets/heroes/hn_fighter_sheet.png` |
| Recruit | `public/assets/heroes/hn_recruit_sheet.png` |

- Top row: attack. **Middle row: walk** (pixels 64 to 127 down). **Bottom row: standing idle** (128 to 191 down).
- Walk frame 4 is the square from 256 to 319 across, middle row.
- `public/assets/heroes/animations/ani_hero.pxo` is a drawing-program file, not what the game reads. It holds what
  looks like a recruit sheet that differs from the one the game uses. Changing it changes nothing in the game.

## How to read the numbers

- Brightness is 0 (black) to 255 (white), averaged over the painted pixels only. "Against idle" compares a walk frame
  with the average of the 8 standing frames.
- Only frames more than 1.5 % darker are listed. The standing frames differ among themselves too (the wizard's by
  about 2.5 % either way), so **there is no need to hit the number exactly**.
- The pixel counts are a **suggestion from arithmetic**, not a rule. They say roughly how many pixels of one of the
  hero's own dark colours would become one of its lighter colours to match standing. Where they go, and whether you
  use those two colours at all, is your call. Judge by eye.

## Wizard (walk 3.0 % darker on average)

![Wizard: idle and walk frames](wizard.png)

The robe turns from mid blue into dark blue and near-black.

| Walk frame | Against idle | Takes up more | Takes up less |
|---|---|---|---|
| **4** | -7.5 % | darkest blue `#26366b` +3.4, near-black `#13181e` +3.3, dark blue `#1e498a` +2.2 | mid blue `#2a7cc6` -13.4 |
| 3 | -5.8 % | near-black `#151723` +2.8, darkest blue `#26366b` +2.3 | mid blue `#2a7cc6` -11.2 |
| 5 | -4.9 % | dark blue `#1e498a` +4.8, near-black `#13181e` +2.2 | mid blue `#2a7cc6` -9.4 |
| 2 | -3.7 % | near-black `#13181e` +3.0, darkest blue `#26366b` +1.6 | mid blue `#2a7cc6` -7.7 |
| 6 | -1.8 % | darkest blue `#26366b` +3.9, near-black `#13181e` +3.7 | mid blue `#2a7cc6` -8.1 |

Changes are in points of the picture: -13.4 means a colour went from, say, 24 % of the painted pixels to 11 %.

**Suggestion.** Turn some dark blue `#1e498a` into mid blue `#2a7cc6`:

| Frame | Pixels, roughly | How many `#1e498a` pixels the frame has |
|---|---|---|
| 4 | 200 | 252 |
| 3 | 150 | 227 |
| 5 | 130 | 285 |
| 2 | 95 | 179 |
| 6 | 50 | 208 |

200 of 252 is most of the dark folds in frame 4. A gentler way there: all 70 or so darkest-blue `#26366b` pixels and
about 110 dark-blue ones become mid blue.

## Ranger (walk 2.4 % darker)

![Ranger: idle and walk frames](ranger.png)

The cloak shows more of its dark lining and less of its light green.

| Walk frame | Against idle | Takes up more | Takes up less |
|---|---|---|---|
| **2** | -3.7 % | lining `#283f3d` +4.0, `#23181c` +1.5, `#101922` +1.4 | light green `#6b9340` -1.9, grey-brown `#826d61` -1.8, `#45242a` -1.8 |
| 4 | -3.6 % | lining `#283f3d` +3.8, `#d0804a` +1.3 | light green `#6b9340` -2.0, grey-brown `#826d61` -1.5 |
| 1 | -2.8 % | lining `#283f3d` +1.6, `#23181c` +1.1 | light green `#6b9340` -1.7, grey-brown `#826d61` -1.0 |
| 3 | -2.5 % | lining `#283f3d` +4.6, `#d0804a` +1.1 | light green `#6b9340` -1.5, grey-brown `#826d61` -1.3 |
| 6 | -2.4 % | lining `#283f3d` +3.0, `#23181c` +2.0 | light green `#6b9340` -1.7, `#733311` -1.3 |
| 0 | -1.9 % | `#23181c` +1.7, lining `#283f3d` +1.4 | light green `#6b9340` -1.5 |
| 5 | -1.8 % | lining `#283f3d` +2.8, `#d0804a` +1.6 | light green `#6b9340` -1.9, grey-brown `#826d61` -1.3 |

**Suggestion.** Turn some lining `#283f3d` into light green `#6b9340`. It is a big step, so few pixels are needed:

| Frame | 2 | 4 | 1 | 3 | 6 | 0 | 5 |
|---|---|---|---|---|---|---|---|
| Pixels, roughly | 50 | 48 | 37 | 33 | 32 | 26 | 24 |

Each of these frames has 160 to 210 lining pixels.

## Rogue (walk 1.3 % darker)

![Rogue: idle and walk frames](rogue.png)

More of the dark inside of the cloak shows.

| Walk frame | Against idle | Takes up more | Takes up less |
|---|---|---|---|
| **3** | -3.5 % | dark wine `#59152c` +6.5 | grey `#5a4753` -1.5, `#182128` -1.2, `#343241` -1.2 |
| 4 | -3.3 % | dark wine `#59152c` +2.0, `#182128` +1.6, `#7f1c2f` +1.1 | grey `#554f56` -1.6, red `#a61f30` -1.6 |
| 5 | -2.5 % | dark wine `#59152c` +4.0, `#432b38` +1.1 | red `#a61f30` -1.2, grey `#5a4753` -1.0 |
| 2 | -1.9 % | dark wine `#59152c` +3.3, `#432b38` +1.6 | `#503135` -1.6, `#343241` -1.1 |

**Suggestion.** Turn some dark wine `#59152c` into red `#a61f30`:

| Frame | 3 | 4 | 5 | 2 |
|---|---|---|---|---|
| Pixels, roughly | 120 | 110 | 85 | 65 |

Each of these frames has 340 to 430 dark wine pixels.

## Fighter (walk 1.0 % darker)

![Fighter: idle and walk frames](fighter.png)

The cloak shows more navy and less light blue.

| Walk frame | Against idle | Takes up more | Takes up less |
|---|---|---|---|
| **3** | -3.1 % | navy `#27396b` +5.4 | outline `#1c202e` -1.6, light blue `#2e7aba` -0.8, `#99b4c5` -0.8 |
| 4 | -2.4 % | navy `#27396b` +3.4, `#2b5791` +1.3 | light blue `#2e7aba` -2.0, `#1c202e` -1.1 |
| 5 | -1.5 % (only just) | navy `#27396b` +2.9, `#2b5791` +0.9 | `#1c202e` -1.2, light blue `#2e7aba` -0.8 |

**Suggestion.** Turn some navy `#27396b` into light blue `#2e7aba`: about 90 pixels in frame 3, 70 in frame 4 and,
if you bother, 45 in frame 5. Each of these frames has 190 to 230 navy pixels.

## Recruit (walk 1.3 % brighter, nothing to do)

![Recruit: idle and walk frames](recruit.png)

## Every frame's brightness

| Hero | Row | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | Average |
|---|---|---|---|---|---|---|---|---|---|---|
| Wizard | idle | 84.3 | 85.2 | 83.8 | 83.6 | 82.3 | 82.5 | 81.7 | 81.2 | 83.08 |
| | walk | 82.9 | 82.5 | 80.0 | 78.3 | 76.9 | 79.0 | 81.5 | 83.6 | 80.58 |
| Ranger | idle | 63.8 | 63.9 | 64.3 | 64.6 | 63.7 | 64.0 | 64.0 | 63.4 | 63.98 |
| | walk | 62.8 | 62.2 | 61.6 | 62.4 | 61.7 | 62.8 | 62.4 | 63.9 | 62.47 |
| Rogue | idle | 48.0 | 47.8 | 48.4 | 48.8 | 48.5 | 48.4 | 48.2 | 47.9 | 48.25 |
| | walk | 48.0 | 48.2 | 47.3 | 46.6 | 46.6 | 47.0 | 48.2 | 48.9 | 47.60 |
| Fighter | idle | 94.6 | 94.6 | 94.1 | 95.0 | 94.9 | 95.1 | 94.5 | 94.3 | 94.64 |
| | walk | 94.4 | 94.7 | 94.3 | 91.7 | 92.4 | 93.2 | 93.8 | 95.1 | 93.69 |
| Recruit | idle | 80.3 | 79.8 | 80.1 | 80.1 | 79.5 | 79.8 | 80.0 | 80.1 | 79.96 |
| | walk | 80.8 | 81.1 | 81.9 | 81.9 | 80.3 | 81.3 | 80.5 | 80.3 | 81.00 |

These agree with section 2 of [the measurement](../walk_flicker_2026-12-21.md), apart from rounding in two percentages:
wizard frame 4 is -7.5 % here (-7.4 there) and rogue frame 3 is -3.5 % (-3.4 there).
