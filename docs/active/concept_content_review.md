Status: built 2026-12-14 (T-945)

# The content review page

*Owner interview 2026-12-14 (planning), from the owner's feedback of 2026-12-09 (T-945: grow the Guild Art Board into one content review page).*

**Today.** The [Guild Art Board](https://claude.ai/artifact/FVnAmmtaiwuoNZCuHpt2za) shows 613 cards in shelves by metal rung, Copper to Darkmetal: items, Tokens, buildings and events.
- **Each card:** a sprite or a "draw" box, a name, its skill, level and kind, and what uses it.
- **Buttons:** Lock, and Drawn? on entries that still need art.
- **Data:** one collection, `marks`, holding `{locked, drawn, at}`. It is empty: nothing has been locked yet.
- **Built by:** the content agent's `.claude/skills/content/build_board.py`, from the planning catalogue (`content_catalogue.json`). The catalogue now holds 687 entries, so the page has drifted from it.

## Rulings (owner 2026-12-14)

1. **A verdict and a note per entry**, as on the Wording Review page.
   - **Looks right** locks the entry's theming. The content agent never changes a locked entry without asking.
   - **Change it** takes a note saying what to change.
   - **Cut** takes an optional note.
   - The verdict and note are kept in the page's database, with the time they were given.
2. **What is judged:**
   - the **name**: does it fit the world and its rung;
   - the **art**: does the sprite fit, or what to draw;
   - **its place in the chains**: what it is made from and used in, its skill and its level.

   Descriptions are not judged here: they are the writer's, on the Wording Review page.
3. **Built from the CMS data on `main`**, Planned entries included, so the page shows the game as it is. The content agent rebuilds and republishes it after each Sync. The planning catalogue stops being the page's source.
4. **Recipes sit inside each item.** An item's card and drawer show the recipe that makes it (inputs, station, level, time), and the verdict covers both. There are no separate recipe cards.
5. **A few ways to sort.**
   - A switch groups and orders the entries by:
     - skill, then level (the default, a tab per skill);
     - metal rung (today's shelves);
     - kind (item, Token, building, event);
     - verdict (not reviewed, Change it, Cut, Looks right).
   - Filters stay: search, skill, rung, kind, verdict, needs art.
6. **An art list view.**
   - It shows every entry that needs new or adapted art.
   - Entries already in the game come first, then by skill and level.
   - Each shows its stand-in sprite and a **Drawn** button.
   - It takes over the item and Token part of `owner_art_list.md`.
7. **Progress per skill.** Each skill shows how many entries are reviewed out of its total, and how many Change and Cut notes are waiting for the content agent.

8. **Proposals show on the page** (owner 2026-12-16, amends point 3). The content agent's new entries, changes and cuts appear beside the CMS's own, marked Proposed, before anything goes into a pack, with the group in review now as its own tile. They come from [content_drafts.json](content_drafts.json) and change nothing in the game.

## Who does what

- **The content agent** builds and keeps the page (T-945). It is an artifact, not game code, so it needs no director.
- **At the start of every session** the content agent reads the verdicts. Change and Cut notes become a change pack for the owner, or questions in its interview.
- **Notes about levels or amounts** are passed to the balancer.
- **The existing `marks` collection** (`locked`, `drawn`) carries over. It is empty, so nothing is lost.
