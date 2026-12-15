Status: briefed 2026-12-10 (approved 2026-12-10; brief [1240](briefs/1240_landing_screen.md))

# The landing screen

*Owner interview 2026-10-13 (the title diorama, parked in `concept_release.md`), taken up and approved 2026-12-10 (planning).*

**Today.** The title shows the game's name over a still picture, with three save slots, Load, Delete and New game. Nothing moves behind it (`TitleScreen.jsx`, `SlotSelectionModal.jsx`).

## Rulings (owner)

1. **A live mat behind the title.**
   - It is **randomly generated each launch** by the normal generator (a biome, then Tokens), and **a few heroes work it on autopilot** in the real engine.
   - **Heroes and some buildings stand in reasonable places**, so it looks like **a player's mat after a while of play** (owner, 2026-12-10).
   - **Now and then a hero switches task**: fighting an enemy on the mat, or working another node.
   - It is a tease of what the game holds. Any enemy or node can show up: the October dragon was only an example, not a set piece.
2. **Look only.** No clicking, no dragging and **no hover tips** on the scene. It is a moving picture.
3. **Nothing is saved.** The scene never touches a save slot.
4. **It stays cheap:** a small mat, a capped speed, and paused when the window is hidden (T-117).
5. **The menu sits on a side panel.** The mat fills the screen. The logo and a slim panel on the **left** hold, in order:
   1. **Continue**: the last played save.
   2. **Load**: the three slots, with today's details and Delete.
   3. **New game**: today's new-game screen, which keeps the guild name, the world reroll and the first hero.
   4. **Settings.**
   5. **Credits**, once its screen exists (T-124).
   6. **Quit.**

   Settings' **Main menu** (brief 1190, T-933) returns here.
6. **Look first.** The panel's look is picked from a screenshot page with two or three looks, then built. This is the owner's way.

## Replaces

The parked "title screen's live diorama" section in `concept_release.md`.
