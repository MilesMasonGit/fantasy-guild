# Brief 1050 — Banners slide right, a quieter hero bar, one big Limes with a help window

*Written 2026-11-30 by the planning agent from the owner's batch 4 of that
day. Tickets T-832 to T-835.*

**What the player gets.** Banners slide off to the right and are never cut in
half. The hero bar shows heroes, not flags and marks, and an idle hero just
says "Idle". Limes stands in the navigation bar: hover him for a tip about
the screen you're on, click him for a help window that explains how the game
works.

## Today (code read 2026-11-30)

- **Banners** (`notifications/BannerStack.jsx`): they arrive dropping in and
  leave by **lifting up** (`gi-banner-lift`, `tailwind.css` around 968-983).
  The list is an `ArrowScrollList` (`overflow-y-auto`), so it is **clipped at
  top and bottom** on purpose (around 354-362).
- **Hero bar** (`dock/DockHeroFigure.jsx`): a **job flag** at one shoulder
  (around 252-264), also a drag handle for orders; an **alert mark** at the
  other (around 304-315, `rosterAlertOf`, `flagText.js` around 141). The
  hover bubble (`rosterBubbleLine`, `dockStatusLine`, `flagText.js` around
  101-169) can read "Needs a job", "At the Guild Hall" (a docked hero), "Idle
  here", "Idle", "Waiting for X", "Nothing to work near {camp}", "Heading
  home", "Healing {time}".
- **Limes**: a **mat Limes** (`MatLimes`, `MatBoard.jsx` around 705; click to
  talk, `LIMES_TEXT.talk`), **small Limes on nine screens** (`LimesBlurb`:
  Bank, Shop and Foundation, World map, Guild Hall, Hall star, Hero drawer,
  Token card, Fight, Encyclopedia; Settings `ui.limesBlurbs`), lessons spoken
  from either (`LimesLessonSpeaker`, `LimesBubble.jsx`, `limesStore.js`), and
  a **gold target outline** on a lesson's target (`LimesTargetMark`,
  `limesMark.js`). The **navigation bar** is `nav/BubbleMenu.jsx`: Guild
  Hall, Bank, Shop, Atlas, Encyclopedia, then Settings.

## Rulings (owner 2026-11-30)

1. ⚠️ *Amended 2026-12-09 (owner, brief 1200): hero banners rise from under their hero over the mat; guild and event banners at the top centre.* Was: **Banners leave to the right** (T-832). **Only whole banners show**. The
   rest wait behind a small "+N more" and move up as others leave. Where the
   list meets its top and bottom edges, banners **fade out** as they scroll
   off, never a hard cut.
2. **The hero bar shows no flags and no alert marks** (T-833). **Orders are
   given by dragging the hero's figure** from the bar onto a job (check what
   the flag drag did and keep every order it could give). HP, level-up and
   equip bubbles stay.
3. **One idle word** (T-834): "Needs a job", "At the Guild Hall", "Idle here"
   and "Idle" all read **"Idle"**. "Waiting for X", "Nothing to work near
   {camp}", "Heading home" and "Healing {time}" stay. The mat's spoken "I need
   a job." follows: "Idle" (or leave it if it is a speech moment, not a
   status; say which).
4. **One Limes, in the navigation bar** (T-835):
   - ⚠️ *Amended 2026-12-02 (owner, T-894): Limes is an orb, the same size as the others, popping out the same way.* Was: **A big Limes figure** in `BubbleMenu`, larger than the round buttons.
   - **Hover**: a speech bubble with **the tip for the screen that's open**
     (Bank open: the Bank tip; a Token card: that Token's skill tip; the mat
     alone: the current lesson's step, else a general tip). Reuse today's
     nine blurbs, adding skill tips for Token cards.
   - **Click**: a **help window, the Guidebook** (owner's name, 2026-11-30): topics down the left (Heroes and orders,
     Gathering, Making, Combat, Drinks and effects, Coins and selling, the
     Guild Hall, the World Map, and so on), a short page each, opening on
     the topic of the current screen.
   - **The mat Limes and the nine small Limes go.** Lessons speak from the
     nav Limes; **the gold target outline stays** (it is the lesson pointer,
     and is very likely T-818's Redberry outline: check it there). Settings'
     blurbs switch becomes "Limes tips on hover" or goes (say which).
   - **The words**: the planning agent drafts the help pages and the new
     skill tips (T-836) and the owner approves them before L3.

## Read first

`CLAUDE.md`, `docs/reference/TESTING.md`, `docs/reference/ARCHITECTURE.md`,
`docs/active/concept_tutorial_npc.md`, `docs/active/concept_tone_and_world.md`,
`docs/active/concept_hero_orders.md` (orders by drag). Code as above.
**Stop and report rather than guess.**

## The phases

| Phase | Ticket | What | Tier | Needs |
|---|---|---|---|---|
| B1 | T-832 | **Banners**: leave right, whole banners, fading edges, "+N more" | builder-lite | — |
| B2 | T-833, T-834 | **Hero bar**: no flags or alert marks, orders by dragging the figure, one idle word. The drag bench runs (drag code) | builder | — |
| L1 | T-835 | **The nav Limes**: the figure in the bar (art: the existing Limes sprite at a larger whole-pixel scale; the owner may draw a bigger one), hover tips by screen, lessons speaking from it; the mat Limes and the nine small Limes removed | builder | — |
| L2 | T-835 | **The help window**: topics list, pages, opens on the current screen's topic; **a screenshot page first** | builder | L1 |
| L3 | T-835, T-836 | **The approved words** into the help pages and tips (`limesText.js`) | builder-lite | L2, owner approval |

B1, B2 and L1 touch different files and can run in parallel.

## Done when

- The gate passes; the work check: same work.
- In the running game: three banners at once, click one, it slides right, the
  others move up, none is cut. The hero bar has no flags or marks; dragging a
  hero's figure onto an Oak gives the order. An idle hero docked at the Hall
  says "Idle". No Limes on the mat or on any screen; the nav Limes's hover
  tip changes with the Bank, Shop and a Token card. Clicking it opens the help
  window on that screen's topic. A new game's lessons still point (gold
  outline) and speak from the nav Limes.
- **Eye-check: yes**: the help window's screenshot page, then one look.

## Owner CMS to-do

None. Owner to-do: approve the help pages and tips
(`docs/active/limes_help_pages.md`) when the planning agent posts them; draw
a bigger nav Limes if wanted.
