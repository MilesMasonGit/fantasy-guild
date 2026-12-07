# Side screens: one kit (brief 1180 K1, T-925)

The pick page is **`side_kit_options.png`** (rendered from `index.html`). Today's six screens
piece by piece, then kits A, B and C on the Bank, the Shop and the Encyclopedia, each at real size
(1366 x 768 window) with its title, tabs, search box and scroll control at 2x, nearest-neighbour.
Nothing here is in the game: the kits were rendered by a throwaway `?kit=` switch that was reverted.

## The kits, piece by piece (so the pick can be built)

Today's sources: Bank `drawer/BankDrawer.jsx` + `drawer/BankTab.jsx`; Shop `drawer/ShopPanel.jsx`;
Encyclopedia `encyclopedia/EncyclopediaScreen.jsx` + `encyclopediaParts.jsx`; Guidebook
`limes/Guidebook.jsx`; shared header `base/CloseX.jsx` (`PanelHeader`); arrows
`base/ArrowScrollList.jsx` (paths under `src/ui/components/`).

| Piece | A: the Bank's look | B: the Encyclopedia's look | C: a blend (recommended) |
|---|---|---|---|
| Title | `PanelHeader` as today: `ui-text-title font-bold tracking-wide text-gi-text`, on a strip with `border-b border-gi-border/40`, X right | The Encyclopedia's `h2`: `ui-text-title font-bold text-white`, no strip line (`border-b` dropped) | The Guidebook's `h2` classes `ui-text-title font-bold uppercase tracking-[0.12em] text-gi-gold`, on A's `PanelHeader` strip |
| Tabs | Bank tab slot: `ui-slot-empty`, 40 px tall (`w-10 h-10`; word tabs `px-2 h-10`), open one `border-[var(--color-ui-gold)]` (+ gold words) | The Encyclopedia's `pickClass`: `ui-pixel-edge`, `bg-black/40`; open one `bg-white/15 border-[var(--color-ui-gold)] text-[var(--color-ui-gold)]`; Bank tabs become chips holding the item picture | B's chip shape, open one filled like the Guidebook's open topic: `bg-gi-gold text-[#1a1206]` with the gold edge |
| Search | The Bank's `BankSearch`: `ui-pixel-edge px-2 py-1 w-44`, in the toolbar row with the tabs | The Encyclopedia's `SearchBox`: `ui-pixel-edge bg-gi-surface/95`, full width, its own row under the title | The Bank's `w-44` box moved into the title strip, just left of the X |
| Scrolling | `ArrowScrollList` with the full bars (`compact={false}`, 28 px bars) | `ArrowScrollList compact` (20 px bars) | `ArrowScrollList compact` |

All three replace the Bank grid's browser scrollbar (`overflow-y-auto custom-scrollbar` on the
`DropTarget` in `BankTab.jsx`) with an `ArrowScrollList` around the grid; the Guidebook's topic
list and page (`overflow-y-auto`) need the same. The Shop has no tabs or search, and its row
already scrolls by the arrows (they show only when the row is longer than the window: at 1366 its
six cards fit, so its arrow piece comes from a 1024-wide window). The Atlas, the Hall and the
Guidebook take the same kit when it is built (K4).

**Recommendation: C.** The gold spaced title reads as a screen's name at once; a gold-filled open
tab is the clearest "you are here"; the search always sits in the same corner beside the X.

## Files

- `kp_capture_kit.mjs` (with `kp_open_screens.mjs`): opens each screen through the game's own nav
  bubbles in headless Chrome (its own launch, without the bench launcher's hidden scrollbars),
  saves `sources/<kit>_<screen>.png` and the pieces' boxes to `boxes.json`. Needs a dev server
  with the throwaway switch; to redo it, re-create `src/ui/components/base/kitSwitch.js` and its
  hooks as described in the table above.
- `kp_build_page.mjs`: crops `sources/` into `cells/` and renders `index.html` to the PNG.
