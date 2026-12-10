# Brief 1160 — Telling the player: problems speak, waits show as bars, loot answers the hover

*Written 2026-12-06 by the planning agent from the Systems Audit's group 9
([G9_look_and_information.md](../audit/G9_look_and_information.md), owner
interview 2026-12-06, topics 1, 2 and 6, and topic 9's string move).
Tickets T-927, T-910 to T-915, T-922. Runs first of the three group 9
briefs (1160, 1170, 1180).*

**What the player gets.** A stuck Token says why in a bubble ("Needs Ore",
"No room"), in gold if it will clear by itself and red if you must act. An
idle hero says "Idle". Every wait, such as a vein recharging or a crop
growing, shows as a draining bar when you hover, and every wait on a card is a
bar. Time reads the same everywhere. Loot on the mat answers the hover and
says "Bank full" when it can't fly.

## Rulings (owner 2026-12-06)

1. **The strings move first** (T-927): the mat's and card's typed strings
   (`hoverMoment.js`, `problemMark.js`, `tokenTimers.js`, `tokenCard.js`,
   `TokenCard.jsx`, `HideoutCard.jsx`, `LaboratoryCard.jsx`, `callouts.js`,
   `heroSpeech.js`, `BankTab.jsx`, `BankDrawer.jsx`) go into
   `src/i18n/en.json` **unchanged**, so the writer can reword them (T-928)
   and the later phases add new strings there.
2. **A problem speaks in a reason bubble on the Token** (T-910): at rest,
   like "Pick Recipe", until solved; one bubble per Token, the worst problem.
   It covers every reason that stops work (inputs, tool, level, skill, bait,
   arrows, seed, room, charges) and Tokens with no hero there (a spawner, a
   Stump, a Field, a Token a flag skipped). **The wordless "!", the red alert
   outline and the 8-second repeating callout go.** While a hero stands at
   the Token, its bubble speaks for both; the hero speaks alone only away
   from it. *Amends T-799 (it kept the red alert outline) and replaces T-505's
   hover reasons.*
3. **Two tones everywhere** (T-911): **gold for waiting** (clears by itself),
   **red for can't** (nothing happens until the player acts), the same on the
   Token's bubble, the hero's bubble, the hero bar's hover line and the
   card's line. **A hero with no task wears a gold "Idle" bubble at rest**;
   the hero's "!", "Needs a job" and "I need a job." go. The hero bar stays
   hover-only.
4. **Floor loot on hover** (T-912): a white outline on hover; its name after
   resting 0.4 s; the flight to the Bank **starts when the pointer leaves it**
   (a sweep still collects). Loot that can't fit pops a red **"Bank full"**
   bubble on hover and stays.
5. **Time** (T-913): anything ticking or on a bar reads compact (`4m 57s`,
   `34s`, `2.5s`); sentences and item lines follow TERMS.md ("54 s",
   "2 min"). **The clock spelling (`2:10`, `statusStrip.clockText`) goes**
   from the mat countdown and the card strips. *Settles T-488 against
   TERMS.md* (noted there).
6. **Waits** (T-914): on the mat a wait bar appears **only with the 0.4 s
   hover moment**, in its own colour (not the work green), draining; the
   green work bar stays at rest with the cycle time. Waits with a bar:
   recharging, regrowing, leaving, a shrine's lit time, and new: a Field's
   crop, a spawner's next spawn, the Guild Hall's next loot. On the card
   **every wait, running or held, is a bar** in the one block (Next loot, Lit,
   waiting to sow, demolition waiting included). A held wait says why in
   words, in its tone, never "paused" or "stopped". Events keeps only facts
   with no clock. *Amends 1140 L3 (the countdown at rest) and builds on 1150
   F4's status strip.*
7. **A new bar style, from a screenshot page first** (T-915; owner: "Showing
   the time overtop of the bar is preferable", "a chroma on white effect for
   work bars"): the work bar white with the names' rainbow shimmer; the time
   on the bar for every bar with a time; three or four colours for the
   draining wait bar, shown on a resting vein, an event and a card. The owner
   picks, then one is built.
8. **The hover bubble shows what a Token works toward** (T-922): besides a
   producer's most likely loot, a Hideout's chosen camp, a Laboratory's kind,
   a Foundation's building, a shrine's prayer. **Nothing covers a Token's
   bubble**: timed callouts and drag marks are placed clear of a "Pick…",
   reason or hover bubble.
9. Left to the eye-check `wave-1204`: where the card's bars sit against the
   numbers.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/reference/TERMS.md`, the G9 card (its Evidence section has the paths),
briefs 1060 (the Pick bubble), 1140 L3, 1150 F4 (the status strip).
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| P0 | T-927 | **Strings into `en.json`**, unchanged; the gate's string tests | builder-lite | — |
| P1 | T-915 | **The bar screenshot page** (work bar, time on the bar, wait colours) | builder | — |
| P2 | T-910, T-911 | **Reason bubbles and two tones; the Idle bubble**; the "!", red outline and repeating callout removed | builder | P0 |
| P3 | T-913, T-914 | **Time spelling; waits as hover bars and card bars**, in the picked style | builder | P0, P1 (the pick), 1150 F4 |
| P4 | T-912, T-922 | **Floor loot on hover; what a Token works toward; bubbles kept clear** | builder | P2 |

P1 can run beside P0. P2 and P4 touch the same bubble files, so run them one
after the other.

## Done when

- The gate passes; the work check: same work.
- In the running game: a Smithy out of ore says "Needs Copper Ore" in gold on
  the mat, and a vein needing a better pickaxe says it in red. Its hero says
  nothing extra while standing there. A hero with no task says "Idle" in gold.
  Hover a resting vein: a draining wait bar with "34s" on it; its card shows
  the same as a bar. No "2:10" anywhere. Hover loot and it outlines; move off
  and it flies; with the Bank full it says "Bank full" in red. A Hideout's
  hover bubble shows its camp.
- **Eye-check: yes**: the bar page first, then one look.

## Owner CMS to-do

None.
