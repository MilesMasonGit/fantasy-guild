# The other work animations: would the sway's fix help them?

Research only, nothing in the game changed. The sway now slides one screen pixel at a time instead of
jumping a whole art pixel (option C). Here every other reaction in `HIT_ANIMATIONS` is drawn both ways
on a shipped Token that plays it, side by side: **today** on the left, **device px** (the same path and
times, one screen pixel at a time) on the right. Each GIF is one 1-second loop at 1x (as on screen) and
3x (zoomed). Where a third way is worth seeing, a `_mixed_3x.gif` adds it (see below).

How it was measured (`wg_others.mjs`, numbers in `others.json`): the Token's art at the usual 2 screen
pixels an art pixel over ground captured in the game, as `../wg_options.mjs` did for the sway; that
method gives the sway's own numbers back exactly (row 1). Per step: **changed** is the share of the
picture's pixels that change colour (what flickers); **one-texel** counts the steps that move by an odd
number of art pixels (fine one-pixel detail turns inside out, the sway's shimmer); **at 60 Hz** says
what a 60 Hz screen can show: device-pixel steps shorter than one frame (16.7 ms) are partly never
drawn, so the picture still jumps.

| Animation | Who plays it | Today | Device px | Recommendation | GIFs |
|---|---|---|---|---|---|
| sway | farming: 23 Tokens (bushes, fruit trees, fields, Windmill, Beehive) | 7 steps up to 4 px, 6 one-texel, 79 % changed a step | 16 steps of 1 px, none one-texel, 40 %; steps of 25 ms or more, all shown | **Built** (the owner's pick) | `sway_1x.gif`, `sway_3x.gif` |
| shake | forestry: 9 trees (Oak Tree shown) | 6 steps up to 8 px, 2 one-texel, 64 % | steps of 7.5 ms: a 60 Hz screen never draws 12 of 32 and still jumps 9 times a loop | **Leave alone**: a sharp shake of big even jumps; the slide is far too fast to be seen | `shake_1x.gif`, `shake_3x.gif` |
| jitter | mining: 19 veins and deposits (Copper Ore Vein shown) | 7 steps up to 4 px, 3 one-texel, 73 % | steps of 12.5 ms: 5 never drawn, still jumps 4 times a loop | **Leave alone**: a pickaxe rattle meant to snap; too fast to slide | `jitter_1x.gif`, `jitter_3x.gif`, `jitter_mixed_3x.gif` |
| bob | fishing: 6 (Fishing Spot shown) | 6 steps of 2 px, **all 6 one-texel**, 58 % | 12 steps of 1 px, 29 %; steps of 62.5 ms, all shown | **Opt in**: the same kind of motion as the sway, slow one-pixel moves of fine water detail | `bob_1x.gif`, `bob_3x.gif` |
| squash | smithing: 5 (Blacksmith shown) | 4 steps up to 6 px, 4 one-texel, 65 % | the rebound's steps are 13 ms: 1.4 never drawn a loop | **Leave alone**: a hammer blow; the snap is the point. The mixed way is worth one look | `squash_1x.gif`, `squash_3x.gif`, `squash_mixed_3x.gif` |
| hop | crafting: 5 (Workshop shown) | 7 steps up to 4 px, 4 one-texel, 71 % | steps down to 10 ms: 2.5 never drawn a loop | **Leave alone**: a quick hop. The mixed way is worth one look | `hop_1x.gif`, `hop_3x.gif`, `hop_mixed_3x.gif` |
| pulse | cooking: 6 (Kitchen shown) | 4 steps of 2 px, **all 4 one-texel**, 63 % | 8 steps of 1 px, 33 %; steps of 45 ms, all shown | **Opt in**: slow one-pixel moves, like the sway | `pulse_1x.gif`, `pulse_3x.gif` |
| thump | construction: 7 (Wood Foundation shown) | 5 steps up to 4 px, 4 one-texel, 53 % | 12 steps of 1 px, 26 %; steps of 20 ms or more, all shown | **Opt in, if it still lands**: every step can be shown; leave alone if the builder's blow should snap | `thump_1x.gif`, `thump_3x.gif` |
| rustle | **nobody** (no skill names it; drawn on the Redberry Bush) | 4 steps up to 4 px, 2 one-texel, 80 % | 12 steps of 1 px, 40 %; steps of 37.5 ms, all shown | **Leave alone** while unused; opt it in if a skill ever gets it | `rustle_1x.gif`, `rustle_3x.gif` |
| knockback | combat: all 25 enemies, once per landed hit, with the white flash and two afterimages (Goblin shown) | 6 steps up to 6 px, 4 one-texel, 97 % (the whole enemy shoved 3 art px at once) | steps of 10 ms: 3 never drawn a hit | **Leave alone**: the shove is the hit's punch, too fast to slide, and the afterimages would have to follow | `knockback_1x.gif`, `knockback_3x.gif`, `knockback_mixed_3x.gif` |

**Something else worth showing: the mixed way** (not built). Slide one screen pixel at a time only where
each step would last at least one 60 Hz frame, and keep today's jump where it would not. For the sway,
bob, pulse, thump and rustle it is the same as device px (every step is long enough); for the shake it
is the same as today (no step is). Only four differ, and each has a three-way GIF:

- squash: the 80 ms press slides, the rebound snaps (6 steps, 2 one-texel, 44 % changed a step).
- hop: the slower rises slide, the quick jump snaps (10 steps, 1 one-texel, 50 %).
- jitter: only the first nudge slides (8 steps, 2 one-texel, 67 %): hardly different from today.
- knockback: the shove snaps, part of the drift back slides (9 steps, 1 one-texel, 66 %).

**In short**: opt in **bob** and **pulse** (they move like the sway and every step can be seen), and
**thump** if the owner likes how it lands in its GIF. Leave **shake**, **jitter**, **squash**, **hop** and
**knockback** as they are (quick impacts whose steps are too short to slide on a 60 Hz screen), and
**rustle** (unused). Opting one in is one word in `HIT_ANIMATIONS` (`devicePixelSteps: true`).

Notes. Measured at 2 screen pixels an art pixel; where the mat draws an art pixel as 1 screen pixel
nothing changes except crossings of 2 art pixels, and at 3 the steps are shorter still. A slide changes
about half as much of the picture a step but takes more steps, so a loop changes a little more in total
(bob 3.45 pictures a loop today, 3.5 sliding); the gain is that nothing turns inside out. The GIFs step
every 20 ms (the shortest a GIF plays), so like a 60 Hz screen they drop the shortest steps. The ground
for Tokens other than the Oak Tree and the Copper Ore Vein is the grass captured under the Redberry Bush.
