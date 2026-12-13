# Lane D: unused text keys and unused CSS (survey, read-only)

Worktree: `C:\Users\16048\Projects\fantasy_guild_v2\.claude\worktrees\cl2` (branch cleanup/1213).
Scripts I used (scratchpad, `laneD\`): `keys.mjs` (flattens en.json and greps every full key plus each key's
prefixes and its last segment), `keys2.mjs` (the same check with comments stripped, and with a word boundary
so `heroPanel.combat.cut` is not counted as used because `heroPanel.combat.cuts` exists), `fam.mjs` (checks each
dynamic family's endings against the file that builds the key), `css.mjs`, `vars.mjs`, `sel.mjs` (CSS classes,
attribute selectors, @keyframes and custom properties against src/, bench/, cms/src, index.html, landing.html).
The corpus is src/ (tests excluded), cms/, bench/, tools/, scripts/, index.html, landing.html. data/ was grepped
too (read-only): no en.json key is stored in content.

---------------------------------------------------------------------------------------------------
## Part 1: src/i18n/en.json

How `t()` resolves keys (`src/i18n/index.js`): a dotted path walked through nested objects. An object that has
`other` is a plural entry (`one`/`other`), so a plural is one key. Fallback is English, then the key itself
plus one warning. No code imports en.json directly outside tests (index.js loads it by `import.meta.glob`).
The CMS does not read en.json (no `i18n` import under cms/, bench/, tools/, scripts/).

Is there a test that polices unused keys? **No.** `I18n.test.js` only checks the shape (camelCase names, string
leaves or plural objects). `TextFileStrings.test.js` checks the other direction (every key 12 named files use
exists). Some tests pin single keys (listed against each finding below).

Totals: 1078 keys. 785 appear verbatim in code. Of the other 293, 270 are built dynamically and I checked that
their endings are produced (see "Dynamic families checked"). That leaves 23 proven unused.

### Dynamic families checked (these are USED, do not delete)
Every template-built key in code (grep of every backtick string starting `word.word.${`):
`fight.log.${line.key}` (keys from fightWatch.js `say(...)`, `keyed()` adds `Arrow`, `TRICK_LINE` table),
`fight.moves.${on}${lasts}` (self/hero + Attack/ThisAttack/Fight/Status, fightView.js:232-245),
`fight.tip.${ammo.kind}Left` (mote, kunai; arrows excluded at fightView.js:98), `fight.tip.trick.${trick.tip}`
and `fight.window.trick.${trick.state}` (fightView.js:169-186), `fight.types.*`, `itemTip.type/stat.*`,
`itemTags.${tagKey(tag)}`, `skillPurpose.${skillId}` (every skill has one, none extra),
`effectBadges.effect/limit.*` (LIMIT table EffectBreakdown.js:116), `encyclopedia.via/line/lineTip/kind/kindOne/
filter/progressWhat.*` (`lineWord()` calls in encyclopediaChart.js:537-581; `world|someWorlds` + `Line|Ring` at
:246), `catchUp.news.${id}` (bankFull, stackFull, ongoing/pastEvents), `levelUp.count.${kind}`,
`bank.amount.${preset}`, `limesDefeat.${hit[1]}` (+ loss/gear in lessonScreens.js:43-44),
`worldMap.ground.${id}` / `${id}Tip`. Other `${...}.` templates (`shop.${path}`, `enemy.${field}`,
`recipePools.${skill}`) are content-audit paths, not t() keys. No code concatenates a group prefix with `+`.

### Proven unused (23 keys)

| id | key(s) | en.json line | evidence | lines |
|---|---|---|---|---|
| D1 | `workPlate.skill, skillXp, makes, makesFrom, needs, next, nextCycle` (whole group) | 278-286 | No `workPlate.` string anywhere; the word `workPlate` survives only as a draw-switch name (drawSwitches.js:21, MatBoard.jsx:99, bench/browser/drawLib.mjs:13), never passed to t(). The plate files were removed in brief 830 D3 (MatMarks.test.js:194 asserts workPlate.js is gone). | 9 |
| D2 | `orders.hurt`, `orders.busy` | 818-819 | No `orders.${` template, no `'orders.' +`. `'hurt'`/`'busy'` in flagText.js:211 and Flags.js:1027 are dock-state ids, not t() keys. | 2 |
| D3 | `summon.leftSpent` | 829 | Not in any file (code, tests, cms, data). (Remove the trailing comma on line 828.) | 1 |
| D4 | `heroPanel.perks`, `heroPanel.nextPerk`, `heroPanel.perkAt` | 853-855 | No `heroPanel.${`; strings `nextPerk`/`perkAt` occur nowhere else (`nextPerksAfter` is an unrelated function). | 3 |
| D5 | `heroPanel.combat.cut`, `heroPanel.combat.none` | 891, 904 | Every `heroPanel.combat.*` used is literal (23 distinct, listed by grep); `cut` only matched as a prefix of `cuts`; the cuts row draws `−{n}%` itself (HeroCombatView.jsx:88-95). | 2 |
| D6 | `fight.panel.noStyle` | 625 | No `fight.panel.${`. Only `fight.tip.noStyle` is named, in CombatStylesLeftovers.test.js:147, which asserts it is MISSING. | 1 |
| D7 | `fight.window.justUsed` | 640 | No `fight.window.${` other than `fight.window.trick.${state}`. Only user: EnemyMovesUi.test.js:204 `expect(root.textContent).not.toContain(t('fight.window.justUsed'))` - still passes after deletion (t returns the key), but becomes vacuous: rewrite or drop that line. | 1 |
| D8 | `fight.tip.enemyStyle` | 661 | Only template under fight.tip is `${ammo.kind}Left` (mote/kunai) and `trick.*`; `enemyStyle` string appears nowhere (encyclopediaModel's `enemyStyleOf` is a function). | 1 |
| D9 | `events.banner.nodeLine` | 1026 | bannerKinds.js:172 deliberately uses `buffLine` for node events since f69647e66 ("timed nodes stay": nodes no longer leave if unworked). | 1 |
| D10 | `encyclopedia.line.turns`, `encyclopedia.lineTip.turns` | 466, 487 | Line words come only from `lineWord('…')` literals (encyclopediaChart.js:525-581) and `heldWord`; no `lineWord('turns')`; no `'turns'` string in src/cms. | 2 |
| D11 | `fight.moves.share`, `fight.moves.lastMove` | 605-606 | No code reads them (FightPanel shows `share`/`chanceText` itself). **Pinned by a test**: EnemyMovesUi.test.js:286-292 asserts both exist - remove them from that list in the same change. | 2 |

Size: ~25 lines of en.json, 2 test lines touched (D7, D11). Risk: low (no player-visible text changes;
`t()` of a deleted key would show the key, and nothing calls these). Confidence: high for D1-D10, high for D11
given the test edit.

### Probably unused, could not prove (keep; content decides)
- `itemTags.scroll`, `itemTags.poison`, `itemTags.farming`, `itemTags.greatsword`: no item in data/items.json
  (387 items, 64 distinct tags) carries these tags today; keys are built from content tags, so a CMS edit can
  bring them back. Not removable on code evidence.
- `itemTip.type.ingredient/scroll/currency/drop`: no item has those `type` values today; same reasoning.
  (`itemTip.type.item` likewise.)
- `encyclopedia.kindOne.stations`: reached only if a STATIONS entry (encyclopediaChart.js:102) is opened in
  EncyclopediaPanel; plausible, not proven either way.

---------------------------------------------------------------------------------------------------
## Part 2: src/systems/quests/limesText.js

Every entry is read: `name` (Guidebook.jsx:76, LimesBubble.jsx:24, NavLimes.jsx:64), every `blurbs` key is a
`TIP_SCREENS` spot or `mat` (limesTips.js:15-27, 52-54), every `skillTips` key is a real skill id or `enemy`
(limesTips.js:52), every `lessons` id is a lessonPlan.js step (53-68, settle = GOAL_STEP), every per-screen
sub-key is a `SCREENS` key (lessonScreens.js:55-60) or `mat`, `moments.first_settle` (lessonPlan.js:75),
`buttons.next/close/more` (LimesBubble.jsx:28-47).

- D12 (code, not text): `export const LIMES_SPOTS` (limesText.js:140-141) is read only by
  LimesFramework.test.js:83-84. Test-only export: removable together with those two test lines, or leave.
  2 lines + 2 test lines. Low risk. The writer owns the file: this is a code line, not a text entry, so it is
  the director's call whether it counts.

No text entry is unused.

---------------------------------------------------------------------------------------------------
## Part 3: CSS (src/tailwind.css 1277 lines, src/styles/main.css 472, src/styles/components.css 143)

Setup: Tailwind v4, CSS-first (no tailwind.config.*, `@import "tailwindcss"` + `@theme` in tailwind.css;
postcss `@tailwindcss/postcss`). main.jsx and landing.jsx import tailwind.css, then main.css, then
components.css. The CMS loads only its own cms/src/index.css (it defines its own `--color-*`), never these.
Tailwind v4 puts `@theme` variables in `@layer theme` and base rules in `@layer base`; main.css's `:root` and
`body` rules are unlayered, so where both define the same thing, **main.css wins** (that is the basis of C5/C7b).
All @keyframes are used (script found none unreferenced). All attribute selectors match attributes set in code.
Tests that read these files: GreysAndPops, TextSizes, UiLayers, MinimisedQuiet, DragClassRestyle,
HardPixelShadows, StubShineLayer and ~20 more; none pins anything listed below except where noted.

| id | what | where | how verified | lines | risk / confidence |
|---|---|---|---|---|---|
| C1 | `.action-btn`, `.action-btn:hover` | components.css:1-28 | `action-btn` in no src/bench/html file (comments stripped), not in cms (does not load this file) | 28 | low / high |
| C2 | `gi-slot-label { … }` - a TYPE selector (missing dot) for an element that does not exist; no `gi-slot-label`/`slot-label` anywhere either; its comment names framer-motion drawers that are gone | components.css:30-41 | grep | 12 | low / high |
| C3 | `.ui-frame-chamfer-purple` | tailwind.css:1160 | only `ui-frame-studs-purple` is used (HallUpgradeDrawer.jsx:24); PixelFrame builds only `ui-frame-${kind}` / `ui-frame-shadow-${kind}` with kind studs/chamfer; no `-purple` template | 1 | low / high |
| C4 | Dead selectors in the font-size remap lists: `.text-xxs`, `.text-base`, `.text-xl` and every `.text-[Npx]` except `.text-[12px]` (only WorldScreen.jsx:117 uses a bracketed size). Three whole rules are dead: 838-840 (`[6-8px]`, `text-xxs`), 850-852 (`[14-16px]`, `text-base`), 858-860 (`[20-25px]`, `text-xl`); the others shrink to `.text-xs`, `.text-[12px], .text-sm`, `.text-lg`, `.text-2xl` | tailwind.css:837-864 | per-class grep (code counts: text-xs 18, text-sm 7, text-lg 1, text-2xl 1, text-[12px] 1, all others 0); no `text-${` template. A test (TextInCodeMatchesScreen) forbids new `text-[6-13px]` in ui/ outside atlas/notifications, so the guard rows are not needed to catch new uses | ~9 removed, 4 shortened | low / high (no selector that matches anything is touched) |
| C5 | The whole `@layer base { body …; body[data-font=…] … }` block: every property is also set by main.css's unlayered `body` (bg, colour, font-family, smoothing, text-rendering) and the unlayered `body[data-font=X] *, body[data-font=X] { … !important }` rules, which beat any layered rule. `data-font="mono"` and `"sans"` are values no setting ever had (SettingsModal.jsx:25-31 offers silkpixel, pixel, silkscreen, dotgothic, inter; `git log -S` finds no `value: 'mono'`/`'sans'`) | tailwind.css:244-275 | cascade reasoning + grep | 32 | medium / reasoned, not verified in a browser. Then `--font-base`, `--font-inter` lose their only CSS users (both are also used as cms-only utilities: harmless either way) |
| C6 | The duplicate SilkPixel `@font-face` set (4 faces) at the top of tailwind.css. Its own comment says main.css's copy (loaded later, same family/weight/range) wins. For duplicate faces the later declaration wins | tailwind.css:3-38 | import order main.jsx:3-5, landing.jsx:7-9; comment agrees | 36 | low-medium / reasoned, not verified (a quick look at digits in SilkPixel would confirm nothing changes) |
| C7a | Unused custom properties in main.css `:root` (defined, no `var()` in any game CSS, no mention in src/bench/html): `--color-bg-tertiary, --color-bg-card, --color-bg-modal-overlay, --color-text-secondary, --color-text-heading, --color-accent-primary-hover, --color-accent-secondary, --color-accent-tertiary, --color-success, --color-success-bg, --color-warning, --color-warning-bg, --color-error, --color-error-bg, --color-info, --color-info-bg, --color-hp, --color-hp-bg, --color-xp, --color-xp-bg, --color-rarity-* (5), --color-card-* (6), --color-border-subtle, --theme-dark-bg, --theme-dark-border, --theme-light-bg, --theme-light-border, --text-outline-light, --space-0, -1, -5, -6, -8, -10, -12, -16, --text-shadow-sm, -base, -lg, --font-size-3xl, --font-weight-medium, -semibold, --line-height-tight, -relaxed, --transition-normal, -slow, --topbar-height, --panel-min-width, --panel-gap, --card-min-height`. (cms/src uses names like --color-text-secondary but defines them itself in cms/src/index.css.) Note: `--font-size-*` (xxs..2xl) ARE used (SettingsManager/textSizes/TextSizes.test) - keep | main.css:100-266 | vars.mjs (css var() count, JS/html mention, Tailwind utility use) + per-name grep in src/bench/html | ~95 (with their one-line comments) | low / high |
| C7b | `@theme` entries with no use at all: `--color-gi-info` (57; its comment claims it is the dock's fourth status pip - nothing uses it), `--color-gi-intent-*` (67-74, 8), `--color-gi-primary-text` (79), `--color-ui-ink-red` (109), `--color-task/recipe/explore/combat/recruit/area` (139-144), skill colours `--color-industry … --color-science` (147-154), `--color-glass-dark/light` (156-157), `--shadow-outline-1/-3/-4` (172, 175-180) | tailwind.css:40-187 | vars.mjs with exact Tailwind utility prefixes (bg-, text-, border-, ring-, fill-, shadow-, from-/to-, rounded-, font-, z- …) across src, bench, cms/src, html; `var()` count; dynamic `--color-${…}` templates exist only for `--color-item-tint-*` (itemTint.js:27, matFx.js:417), which are kept | ~40 | low / high |
| C7c | The "Legacy Colors" `@theme` block (`--color-bg-primary … --color-xp`, 111-126) and the `@theme` radii (`--radius-sm/md/lg/xl`, 182-186): every name is also defined in main.css's unlayered `:root`, which wins, so the @theme values never apply; none is used by a Tailwind utility except the radii, whose values equal both main.css's and Tailwind's defaults (4/6/8/12 px). After this, `--color-gi-surface-hover` and `--color-gi-hp` lose their only users (they fed only this block) | tailwind.css:111-126, 182-186 | cascade reasoning + vars.mjs (util=0 for every legacy name; radius util uses resolve to identical px) | ~20 (+2 second-order) | medium / reasoned, not verified in a browser |
| C8 | Rules for elements the game never renders: `a`, `a:hover` (main.css:348-357) and `table` (412-416): no `<a`/`<table` in any src JSX, index.html, landing.html, no `createElement('a')`, no innerHTML/markdown. Then `--color-text-link`, `--color-text-link-hover` (118-119) go too | main.css:348-357, 412-416, 118-119 | grep | ~17 | low / high |
| C9 | Second-order after C1: `--color-bg-panel`, `--color-bg-card-hover`, `--font-weight-bold` (main.css:107, 109, 243) are used only by `.action-btn` | main.css | vars.mjs css counts =1 each, the one being components.css | 3 | low / high |
| C10 | Small tidies (no dead code, just duplication): two separate `@media (prefers-reduced-motion)` blocks for `.ui-shine` / `.ui-shine-once` (tailwind.css:568-574) merge into one; `[data-limes-mark]` (components.css:84-86) and `[data-banner-outline="gold"]` (tailwind.css:1053-1055) carry the identical four-drop-shadow gold filter; main.css sets the same font-smoothing/text-rendering on `html` (286-292) and again on `body` (305-308), both inherited | as listed | reading | ~6 | low / medium (optional) |

Doubtful, keep for now:
- `body[data-font="micro5"]` (main.css:337-340), `--font-family-micro5` (205) and the `Micro 5` @font-face (51-57):
  Micro 5 is no longer a Settings option (removed some time ago; `git log -S"value: 'micro5'"` shows it existed),
  but an old saved setting `ui.fontFamily: 'micro5'` would still render with it (main.jsx:80 applies the saved value
  unchecked). Removing it changes the look for such a player. Ticket candidate instead.
- `--z-atlas` (tailwind.css:233): unused, but UiLayers.test.js:6 says the Atlas "adopts `--z-atlas` after it merges";
  the Atlas still writes `z-[105]` literals (ArrivalCard.jsx:91, SettleTitle.jsx:82) and is exempt from the test.
  Ticket candidate, not a deletion.
- `.gi-icon-16` / `.gi-icon-32` (tailwind.css:804-812): ItemIcon builds `gi-icon-${size}` from 16/32/64/128; no literal
  `size={16}` caller, but several pass a constant or prop. Not provable; keep.
- `.gi-grey-rest` (tailwind.css:212): no code applies the class (MatHero uses the `GREY_REST` var inline), only
  GreysAndPops.test.js:38 pins it. Removable with that test line; it is the documented pair of `.gi-grey-off`
  (used), so I'd leave it unless the director wants the 1 line.

Tailwind config: there is no JS config; the only "extensions" are the `@theme` entries above. knip.json
ignores `@fontsource/*` and `tailwindcss` as dependencies.

Totals Part 3 (C1-C9): roughly 290 lines removable from the three stylesheets, about 190 of them "high
confidence" (C1-C4, C7a, C7b, C8, C9) and about 90 "reasoned, check by eye once" (C5, C6, C7c).

---------------------------------------------------------------------------------------------------
## Part 4: static files under src/

- The only non-code file under src/ outside tests is `src/i18n/en.json` (used). Every fixture under
  `src/tests/fixtures/` (groundV1, holdPendingPreload, legacyRecipeEV, packs/2026-11-06-foundations-s1,
  renderGolden, riversBefore370, saveOn12Steps) is read by at least one test. No stray images or fonts in src/.
- `@fontsource/*` (package.json:47-51, five devDependencies): **imported nowhere** (src, cms, bench, tools,
  scripts, vite config). They were the source of the woff2 copies in `public/fonts/` (main.css:2-6 says so).
  Fonts actually reached by a used rule: Silkscreen (default), Pixelify Sans (Pixel and the SilkPixel letters),
  DotGothic16, Inter (Modern Sans), SilkPixel (composite of Pixelify + Silkscreen digits). Micro 5 only through a
  legacy saved setting (see above). JetBrains Mono (`--font-mono`) is never loaded and is used only by cms
  utilities. Removing the five devDependencies is a package.json change, not src; it changes nothing at run time.
  Optional, low risk; the director/deps lane decides.

---------------------------------------------------------------------------------------------------
## Ticket candidates (behaviour/look/text - NOT clean-up)
1. Old saved setting `micro5` still applies a font Settings can no longer show or select (main.jsx:80 applies any
   saved value; SettingsModal.jsx:25-31 has no Micro 5). Decide: migrate it to the default, or keep the rule.
2. The Atlas never adopted the `--z-atlas` layer token (literal `z-[105]` in ArrivalCard.jsx:91 and SettleTitle.jsx:82;
   the atlas folder is exempt from UiLayers.test.js). Doc/code disagreement noted in the test's own comment.
3. `--color-gi-info`'s comment says it is the Hero Dock's fourth status pip colour; nothing uses it, so the comment
   is false (fixing the comment or the dock is a decision).
4. tailwind.css:3-10 comment admits the duplicated SilkPixel faces disagree on size-adjust (88% vs 110%); C6 removes
   the dead copy and the disagreement with it.
5. EnemyMovesUi.test.js:204 asserts the fight window lacks `t('fight.window.justUsed')`; once the key goes this is
   always true. Replace it with whatever the "used move" mark really is, if it still matters.
