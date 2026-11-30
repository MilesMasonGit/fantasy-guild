# Rivers that look natural on the new ground

Research only (branch `research/rivers`, on top of `feat/new-ground`, brief 990 T2). No game source changed. The owner,
2026-12-01, after seeing the new ground: "the rivers don't look good. They're too geometric, and they don't mesh
properly with the other bodies of water. They look drawn on. ... Perhaps we can just use our coast water mechanics, and
just give it a river-like shape."

**Pictures** (in this folder):

- `page.png`: everything on one page, labelled: what is wrong, the four options on four places, two close-ups, the
  measures, the recommendation.
- `diagnosis.png`: today's rivers in the running game, cropped, with numbered notes, and the coast in play with its Tokens.
- `option_A.png`, `option_B.png`, `option_C.png`, `option_D.png`: one option on all six places.
- `closeups.png`: the hard cases across the options: a river meeting a lake; the mouth at the sea (the river as the sea's
  water, and kept fresh); a tight bend; a stream joining a river; a river through rock on a Mountain.

## 1. What is wrong today (diagnosis)

Captured from the running game (a new guild in headless Chrome, the QA panel's "Eye-check: New ground" scene, each
place travelled to, its ground canvas saved). Measured on six places with the harness, whose option A is the game's own
picture: identical to the game's canvas on every water and shore pixel (the only differences are grass strokes on land,
from the game's own sliders).

1. **Two pencils.** Lakes, the sea and the land are drawn from the 8-unit fine map, with style B's ragged edge (steps two
   ground pixels high). The river alone is drawn from its stored record at 2 units, on top: a smooth curve. Measured: the
   river's shore is about half as crinkled as the lakes' and the sea's (0.50 to 0.71 units off a 34-unit smoothing,
   against 1.26 to 1.51), on all six places.
2. **A tube, not a river.** Both banks get the lake look's dark bank line and its light rim, so a narrow river reads light,
   dark, light, all the way. Its width does change (the narrowest tenth to the widest tenth is 1.4 to 2.4 times), but
   evenly, bend by bend (the record's pools at each bend), so nothing a player would call a pool, a narrows or a mouth.
3. **Bars as stamps.** The same flat tan crescent on the inside of every bend, on grass and on rock alike.
4. **Seams with other water.**
   - At the sea the river's lake look stops at a hard line against the sea's shallows.
   - The stored course runs on across the sea to the mat's edge, and its field draws a streak of lake water in the sea
     (Hazel Glen, left of the headland).
   - Into a lake it comes like a pipe: its two rims run straight into the lake.
   - Where its course crosses a lake or the mere and an island, the river's own samples are land in the fine map, so the
     water draws shallows round slivers that are not there (Misty Hill's pale streaks).
5. **It ignores what it crosses.** No widening where it meets a lake or the sea, no delta, the same brown bank on rock as
   on grass.

The cause under all of these is round 3's gap 2, as built: water comes from the fine map, and the rivers come from their
records drawn beside it. That is the "drawn on" look.

## 2. The options

All four are drawn by the game's own maker (`GroundMaker.makeGround`) and painters (`regionGround`, `buildGroundPlan`, the
screen pass) on the same six places: two Meadows, a Mountain, a Bog, a Coast with a river mouth, a Flower meadow with two
streams joining a river. Each option changes only what is stored (the fine map, the rivers' record) and, for B, C and D,
one rule of the water's field (below). Map-making keeps to + - x / and square root, the game's hash noise and seeded
generator, so a pick can be ported as it stands; nothing needed anything else.

### A. Today

As built in T2. For reference.

### B. The owner's idea: the river as ordinary water

The river's course (today's, from `planWater`, so it winds as the owner picked in brief 370) is laid into the fine map as
water like any lake. Its banks take the same kind of noise as the lakes' style B edge (octaves of 64 and 32 units),
scaled to the river's width rather than a lake's, and never narrower than 32 units. It is then drawn by the lakes' own
path: the same edge steps, depth bands, shallows, bank and margins. One drawing path, so it meets a lake with no seam.

- **On the Coast it becomes the sea's own water.** The game's rule already says the sea is the largest water touching the
  mat's edge, so a river joined to it is the sea: the sea's shallows, foam and beach along its banks, all the way up. This
  is the owner's "coast water mechanics" exactly, and it meshes perfectly. (The close-ups also show it kept fresh: the lake
  look then meets the sea at a line, though no rim runs across it.)
- **One rule of the field changes** (`FineGround.fineWaterField`): water is measured to the nearest land, not to water of
  another kind, so no shallows run across a mouth.
- **Lost:** the stored record, and with it the bars and the record's wider bank. Today's split river's little island on
  Thistlemere merges at this width.
- **What it needs to read as a river, not a long lake:** it already reads as a river (long, winding, narrow), but plainly:
  no mouths, no pools, and its narrowest stretches can pinch where it meets a lake. That is what C adds.
- Measured: river shore crinkle 1.02 to 1.22 against 1.26 to 1.51 for the other water (today 0.50 to 0.71).

### C. B with a river's character (recommended)

B, plus:

- **Mouths:** where the river meets a lake it widens over its last 170 units (to 2.25 times), at the sea over 260 units
  (3.3 times), and where a stream joins a river a small fan.
- **A small delta at the sea:** one or two sand banks in the widened mouth, long the way the river runs (on the Coast they
  are the Coast's own sand).
- **Pools and narrows:** a stronger width wander along its length, and a pool about every 1,100 units, kept clear of mouths
  and joins.
- **Now and then an island** in a big pool, which the river parts round.
- **Gravel or sand on the inside of bends, laid as ground** in the fine map (sand on grass, gravel on a Mountain's rock, the
  Coast's own sand there), out from the bank by more the tighter the bend, broken by noise. The bar is then real ground:
  it takes the wet-sand band and the blends like any sand, instead of a stamped colour.
- Measured: crinkle 1.06 to 1.36; widest tenth over narrowest 2.1 times on average.
- Stand-ins: the gravel is the pale Stone look; a real gravel or scree look belongs to T4's transition ground.

### D. Records kept, softened (the smallest change)

The record stays and keeps drawing the river with its bars, but:

- its course is re-stored every 12 units with each bank's wander baked in (the centre moves by half the difference of the
  two banks' wander, the half-width is their mean), so the width varies and the banks are rough;
- the river is also laid into the fine map as water, so its field is one with the lakes' (no rim across a mouth, no
  slivers), and the land beside it is handed back to the record for its banks and bars;
- its course stops where it runs into the sea (no streak in the sea).

How far it gets, honestly: about half way. The shore crinkle rises to 0.75 to 1.02 (today 0.50 to 0.71, lakes 1.3 to 1.5),
the joins with lakes are clean, but its edge is still the record's smooth line beside the lakes' steps, both banks stay
outlined, the bars are still stamps, and at the sea the lake look still meets the sea at a line.

### Added: the sea-mouth fix belongs to every option

Today's stored course runs on across the sea (diagnosis 4). Every option here stops the course where it enters the sea
(`trimAtSea` in `rivers_lab.js`); even A could take that alone.

## 3. What each costs

### To draw (measured, the same six places, medians of five, back to back)

| | Plan, Chrome | Plan, Node | Screen pass, Chrome | Screen pass, Node |
|---|---|---|---|---|
| A. Today | 97-130 ms (mean 113) | 89-118 (104) | 13-25 | 25-36 |
| B | 63-83 (71) | 65-91 (74) | 11-16 | 24-35 |
| C | 74-86 (83) | 82-90 (86) | 12-16 | 25-37 |
| D | 91-138 (109) | 88-123 (108) | 11-14 | 24-38 |

B draws **29 to 37 % faster** than today and C **17 to 27 % faster** (Node, Chrome): the plan no longer rasterises the
river's record at 2 units on top of the fine map. D costs about what today does. The water's field from the fine map costs the same either way (7 ms in Node,
today's rule or the joined one). Chrome is headless Chrome on this machine (shared with other agents, so the absolute numbers move; the runs here were
back to back); Node is Vitest's node environment
(`time_node.test.js`, flat stand-in sheets as `bench/micro`'s ground bench uses). Per place in `chrome_report.json` and
`node_times.json`.

### To make (once, when a place is settled)

Making a place costs about 57 to 111 ms in Node today. Laying the river into the fine map adds about 25 to 30 ms in Node for any of B, C or D (medians
over the six places). Built into the maker, B and C
would replace the river's rasterising there, so the net is smaller; not measured.

### To build (reasoned, not built)

- **B** (an engineer, about a day; 150-250 lines):
  - `GroundMaker.js`: the river step lays the river's field into the samples as water (in place of rasterising the record),
    counted as now; rivers stay exempt from the two-cell rule; stop storing `rivers`.
  - `FineGround.js`: `fineCodesOf` keeps river samples as water (its "land beside the river" pass goes); `fineWaterField`'s
    one rule (water measured to land).
  - `Layout.js` `shareGround`: drop the rivers' merge into the layout's field.
  - `TerrainLattice.js` `fineWater`: untouched; it still draws a stored `rivers` record when a map has one.
  - Tests: `ShareGround.test.js`'s river and bar expectations; new ones for the joins and determinism.
- **C** (B plus about 200-300 lines, another day or two):
  - mouths, pools, islands, the delta, the bars as ground, their dials in `groundRecipe.js`;
  - the mouths depend on where the lakes stand, which is decided after the rivers, so the maker lays them after the
    lakes are placed and before the last fit (see section 4);
  - the bars as two drawing-only words in the fine map (or as part of T4's margin step, section 5).
- **D** (about a day; 100-150 lines):
  - `GroundMaker.js` re-stores each river densely with its banks' wander (the record grows from about 80 points a river
    to about 200);
  - `fineCodesOf` keeps river samples as water;
  - `fineWater` takes the bars from the record wherever it lies (today it takes them only where the record's field is
    the larger).
- **Stored places.**
  - Places settled since T2 exist only in dev saves, because T2 is not on main. If B or C lands with 990, no save
    version is needed: new places simply stop writing `rivers`, and a dev map that has a record is still drawn by today's
    path.
  - Places settled before T2 keep their old ground, untouched.
  - Expect a changed work check only in bench scenarios that settle world places (the Tokens stand round the new
    water).

## 4. What each does to the rules

- **Where a Dock or a fishing spot may go.** The rules read the 32-unit cells (`GroundRules`): water, and the shore (a dry
  cell touching water, where a Dock stands). B and C keep the river's cells by today's rule (water at half a cell, or a
  quarter on its middle line), so a river still has water cells down its length and shore cells along both banks; the
  banks' wander moves the shore by a cell here and there. C's pools and mouths add water cells and so more shore.
- **Water kinds (sea, fresh, sulphur)** come from the fine map (`fineWaterKinds`): today a river's cells are fresh
  because its samples hold no water word. With B or C a river's cells read their own word.
  - Inland that is fresh, as today.
  - **On the Coast, a river joined to the sea becomes the sea's water:** a fishing spot on it catches sea fish, and the
    layout's sea-only rules treat it as the sea. Berry bushes keep to a lake, a river or a pond, not the sea. A sea
    biome's groves line the sea.
  - This is a choice for the owner (question 2). Keeping the river fresh while it is drawn as the sea needs one more
    fine word (drawn in the sea's look, counted as fresh water), a small change.
- **The 50 % water cap and the 10 % floors.** A river as cells already counts toward the water share today: the maker
  counts the river's cells first and sizes the other water to what is left. B keeps that.
  - **C must count its character:** mouths, pools and islands are laid before the count. Since a mouth depends on where
    the lake is, the maker lays the mouths after placing the lakes and runs the fit's last step (the fix-up loop that
    exists) with them counted.
  - A guard is needed where a river alone could fill a narrow range: hold a river under a share of the water target, as
    the streams' 88 % limit does, and shrink its character first (pools, then the flare). This guards the Forest's
    10-15 % with a river feature, and Lake country's 50 % cap.
  - The harness lays the river after the fit, so its shares drift by -2.6 to +2.2 points. Mistywood's C goes to 20.7 %,
    past the Mountain's 20 %; built in, the fit absorbs that. Not measured.
  - Wider rivers cut the land into more pieces. The six-Token check already retries such a mat, but the Flower meadow
    (Stone 10-12 %, a river and up to three streams), already the main source of retries, will retry more. Measure it
    with the 3,000-mat run at build.

## 5. How it meets the transition ground (T4) and the bars ruling

- **Transition ground** (T4, being built: broken margins of mud and reeds round fresh water, scree at the foot of rock).
  - With B and C the river is fresh water in the fine map like any lake, so T4's margins reach rivers with no extra
    work, and the margins and the water agree.
  - With A and D, a river's samples are land in the fine map, so margins measured from the fine map miss rivers.
    Margins measured from the drawn pixels would reach them, but the record's bars and wider bank would then sit on
    the same bank as the margin: two systems drawing one bank.
  - C's sand and gravel on the inside of bends is itself a transition ground. It would sit best as part of T4's margin
    step: "on the inside of a bend, sand or gravel instead of mud and reeds". Worth telling the T4 builder now.
- **"Rivers keep their sand bars"** (the owner's round 3 ruling, drawn from the records). The owner's new feedback
  outranks it where they conflict, and they do: the stamped bars are part of the drawn-on look (diagnosis 3), and keeping
  them means keeping the record's second drawing path.
  - B drops bars.
  - C keeps them in a natural form: sand or gravel laid as ground on the inside of bends.
  - D keeps them as they are.
  - This is question 3 for the owner.

## 6. Recommendation, and what was built

**Recommendation: C, built as B first.** The river laid into the fine map as ordinary water gives it the lakes' and the
sea's edge, depth, shallows and margins, one drawing path, and no seam anywhere it meets other water. It also draws
faster than today. On the Coast it becomes the sea's own water, which is what the owner asked for. Then C's character
keeps it a river and never a long lake: mouths that widen, a small delta at the sea, a pool or two, now and then an
island, and bars laid as ground on the inside of bends. D is cheaper, but gets only half way and keeps the two drawing
paths that cause the problem.

**What was built here (research only):**

- the harness, which draws all four options through the game's own maker and painters;
- the pictures listed at the top;
- the measures: crinkle, width, water share, and timings in Chrome and Node.

Nothing in `src/`, `data/` or `public/assets/` changed. This is a docs-only commit, so no test suite run was needed.

**Measured against reasoned:**

- *Measured:* option A against the game's canvas; the crinkle, width and water-share numbers; every timing.
- *Reasoned:*
  - the build sizes;
  - the fit absorbing the share drift;
  - the rules effects (read from `GroundRules.js`, `Layout.js`, `TerrainMap.js`);
  - how T4 will meet each option;
  - the retry rate with C.

## 7. Questions for the owner

1. **Which rivers?**
   - **(a) C: rivers as ordinary water, with mouths, a delta at the sea, pools, islands and bars as ground** (recommended:
     the most natural, no seams, and draws faster than today).
   - (b) B: rivers as ordinary water, plain (the same meshing and speed; the river has no mouths or pools, and no bars).
   - (c) D: today's rivers softened (the smallest change; about half way: smoother joins and rougher banks, but still
     outlined and still stamped bars, and the line at the sea stays).
2. **On the Coast, a river that reaches the sea:**
   - **(a) drawn as the sea's water and counted as fresh water** for fishing and the berry bushes (recommended: it meshes
     with the sea and keeps a river's fishing; one small extra rule).
   - (b) the sea's water in every way (no extra rule; fishing on it catches sea fish, and the layout treats it as the sea).
     The pictures of B and C on the Coast show (a) and (b) alike: only the rule differs.
   - (c) fresh water in the lake look, meeting the sea at a line (no rules change; the seam the owner noticed stays,
     softer).
3. **Sand bars:**
   - **(a) as ground on the inside of bends, sand on grass and gravel on rock** (recommended; it replaces the round 3
     ruling's stamped bars, and fits T4's margins).
   - (b) none.
   - (c) as today, from the records (only with D).

## To remake

    npx vite --config docs/active/research/rivers/vite.config.mjs                      (leave running; port 5497)
    node docs/active/research/rivers/capture_game.mjs <scratch>/game                    (the running game's rivers)
    node docs/active/research/rivers/capture.mjs docs/active/research/rivers/entries.json <scratch>/final --time 4
    npx vitest run --config docs/active/research/rivers/vitest.config.mjs              (Node timings, node_times.json)
    python docs/active/research/rivers/page.py <scratch> <out dir>                      (needs <scratch>/mats.json and node_times.json)

Files:

- `rivers_lab.js`: the options' map steps.
- `harness.html` and `harness.js`: the page that calls the game's maker and painters.
- `capture.mjs`: draws and times each entry.
- `capture_game.mjs`: the running game's capture.
- `time_node.test.js` and `vitest.config.mjs`: the Node timings.
- `page.py`: the pictures.
- `mats.json` and `entries.json`: the six places.
- `chrome_report.json` and `node_times.json`: the numbers.
