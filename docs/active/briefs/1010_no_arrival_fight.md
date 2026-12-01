# Brief 1010 — No arrival fight; the build name in Settings; two hover faults

*Written 2026-11-30 by the planning agent from the owner's batch of that day.
Tickets T-816 to T-819.*

**What the player gets.** A newly settled place is the guild's to work at
once, with no enemies waiting and no dark mat. Settings names the build you
are running. Two small faults on the mat are fixed.

## Rulings (owner 2026-11-30)

1. **No arrival enemies at all** (T-816). Settling a new place brings no
   enemies, no dark "held" mat, no "Beat the enemies here first", and no
   closing banner. The place's camps start on their normal clock from the
   moment it is settled, so enemies still come from camps. Everything else
   about settling stays: the gold banner, the place's title, the heroes
   walking in.
2. **Settings shows the version and the build name** (T-817), e.g.
   "v0.8.x · 2026-11-29-features". The director stamps the name in when it
   makes a test build (the `_builds/` folder name); a build made any other
   way reads "dev build".
3. **The Redberry Bushes on the Starter Camp show an extra gold outline**
   (T-818). It came back after seeming fixed (owner 2026-11-28: "ignore it for
   now"). Gold is the selected outline in `spriteOutline.js`, and also **Limes's
   lesson pointer** (`LimesTargetMark`, `limesMark.js`), the likely cause: check
   which lesson points at the bushes and whether its step ever ends. The polish pass rule applies: no outline at rest unless it means
   something.
4. **The Nature Shrine's name sits much lower than other Tokens' names on
   hover** (T-819). Likely the sprite's own padding or a per-Token offset. Fix
   it so it matches. ⚠️ 970 P2 moves every name below the Token: check it
   there too, so the shrine lines up after 970 as well.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`.
GDD §10, "The arrival" (around line 2205) and §3 Spawners (camps sleep while
the arrival holds the mat, around line 289). Code: `world/Arrival.js`,
`board/Occupation.js`, `board/Flags.js`, `board/SpawnerSystem.js` (camps
asleep), `MatBoard.jsx` (the dark mat), `HeroMotion.walkIn`. The CMS ledger
counts the arrival fight: `cms/src/engine/ledger/world.js`, `pace.js`,
`rates.js`, `ledgerReadout.js`, `ledgerTimeline.js`, `worldTables.js`,
`LedgerWorld.jsx`. Limes's lines about a held mat (`quests/limesText.js`).
For T-817: `SettingsModal.jsx` around 90 (`__APP_VERSION__`) and the build
script the director uses. For T-818/T-819: `spriteOutline.js`,
`MatToken.jsx`, `TokenBadges.jsx`, the Redberry Bush and Nature Shrine
sprites. **Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| A1 | T-816 | **No arrival.** Settling places no enemies and never holds the mat; camps start awake; retire the held-mat look, its words and Limes's lines about it. The ledger stops pricing an arrival fight (tell the balancer the read-out moved). The world tables' `arrival` block in `data/world.json` becomes unused: **the content agent stages a change pack** removing it from the CMS, and the CMS world page drops its editor. Saves are not protected (a saved held mat may simply be dropped) | builder | — |
| A2 | T-817 | **Build name in Settings**, stamped at build time | builder-lite | — |
| A3 | T-818, T-819 | **The two hover faults**, each found in the running game first | builder-lite | — |

All three phases can run in parallel (different files).

## Done when

- The gate passes; **expect WORK CHANGED** for any bench scenario that
  settles a place (say which).
- In the running game: settle a new place (QA). No enemies arrive, the mat is
  bright and workable at once, and its camp spawns after its interval. A test
  build's Settings reads its folder name. The Starter Camp's Redberry Bushes
  have no outline at rest. The Nature Shrine's hover name lines up with a
  Wheat Field's.
- The balancer's ledger read-out runs with no arrival fight.
- **Eye-check: yes**, one short look: settle a place, open Settings.

## Owner CMS to-do

Accept the content agent's pack that removes the arrival tables, then Sync.
