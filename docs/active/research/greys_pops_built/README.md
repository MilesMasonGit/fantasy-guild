# Greys and pops as built (brief 1170 O5, T-917 and T-923)

The same cases as the pick pages (`../greys_pops/`), shot in the game as built, beside the picked option B.

- `greys_built.png`: rows full colour (the two greys switched off), picked B (from the pick page's shots), built. Each cell real size, its middle 3x below.
- `pops_built.png`: bands picked B (from the pick page's shot) and built; real size on grass and on the lake, then Crit!, Rare!, a heal and +1 at 3x. No coin pop is built, so that cell is empty in the built band.
- `src/`: every built cell's source shot, and `pops_rects.json` (each built pop's box on screen: all on whole pixels).
- `gb_capture_greys.mjs`, `gb_capture_pops.mjs`, `gb_lib.mjs`: run against a dev server of this branch, e.g. `node gb_capture_pops.mjs http://localhost:5397/ <this folder>`.

The new games differ (a different hero, a different Atlas), so the limping hero and the far place are other sprites than on the pick page; the greys on them are the point.
