# Ticket candidates from the clean-up pass (13 Dec)

For: planning agent. The clean-up pass may not change behaviour, look or
text, so these were written down and left alone. Each names the survey
report in this folder that holds the evidence. None is verified beyond the
survey's own check unless it says so.

## Would change what the player sees or reads

- **Guidebook promises a "No Salmon here" bubble that never shows.** The
  event `LURE_FISH_ABSENT` is published but nothing listens. (I_leftovers)
- **`SHRINE_LIT` has no listener.** Either a cue was meant or the event can
  go. (I_leftovers)
- **Grey filters on resting Tokens, limping heroes and Atlas cells** use CSS
  filters, which drawing rule 7 forbids for cost. (K_draw_hotpaths)
- **TaskRings sets `mix-blend-mode` across the whole mat.** Same cost rule.
  (K_draw_hotpaths)
- **Guild Hall drag starts after 4 px, everywhere else after 5 px.**
  (E_duplication)
- **Micro 5 can still sit in a saved font setting.** (D_text_css)
- **`.ui-frame-chamfer-purple` is reserved by UI_STYLE.md but unused.** Keep
  the reserve or drop it. (D_text_css)
- **The Atlas uses `z-[105]` beside the `--z-atlas` variable.** (D_text_css)
- **UI_STYLE.md:439 still describes tag pills** whose code and text are
  gone. (H_comments_ui_docs)

## Engine rules that look inconsistent

- **"Is this an enemy" is decided three ways** (`enemy.level`, `def.enemy`,
  an object check). (E_duplication)
- **The CMS boost pack's growing-skill rule differs from
  `TileModifiers`.** (C_cms_tools_deps)
- **`EnemyMotion` runs `attachUntethered` and `rehomeOrphans` twice a
  tick.** Removing one changes the bench's work fingerprint, so it needs a
  ruling. (J_tick_hotpaths)
- **`board.orders` is stored in every save but never read.** Removing it is
  a save-shape change. (B_engine_dead)
- **`HeroRehydration` deletes retired fields and reads `isVillager`**; not
  proven dead. (I_leftovers)
- **`statements.js` `blankPayload` writes the retired `target: 'hero'`.**
  (C_cms_tools_deps)
- **`SettingsManager.get` compares against the string `'undefined'`.**
  (B_engine_dead)
- **`SaveManager.reset` leaves the backup save in place.** (I_leftovers)
- **The hideout card model's `last` field may be dead.** (A_ui_dead)
- **`DEFAULT_GLOBALS` still carries card-economy dials.** (I_leftovers)
- **`Atlas.js` (engine) imports `ui/dev/starterCampDev.js`.** (B_engine_dead)
- **AssetPreloader's critical list names an `icon` folder that does not
  exist**, so UI icons in `assets/ui` are not held for the first screen.
  (I_leftovers)

## Tests and tooling

- **Two content-rule tests have been skipped since 18 Aug**
  (`ContentRules.test.js:245`, `:276`). (L_tests)
- **Wall-clock assertions** that can fail on a busy PC:
  `EconSimRunner:89`, `EconSimAdversarial:200`, `ShareGround:412`. (L_tests)
- **`ItemDrawer.test` is flaky under load** (the Select-mode click case).
  (L_tests)
- **`SpriteFxPlugin` tests share one fixed temp folder.** (L_tests)
- **CMS tests alias `lucide-react` to the game's copy.** (C_cms_tools_deps)
- **`scripts/` is never linted** (a global ignore in the eslint config).
  (C_cms_tools_deps)
- **`npm run hooks:install` is not documented.** (C_cms_tools_deps)
- **Bench fixtures lack respawn types, Hall stars and a station whose
  output is a Token**, so those paths are not measured. (J_tick_hotpaths)
- **The draw bench's `atlas` scene cannot open the Atlas** (stress boards
  have no world) **and there is no `title` scene.** The clean-up pass will
  repair the bench side; listed here so it is tracked. (C_cms_tools_deps,
  K_draw_hotpaths)
- **Ticket ids inside strings**: `SpriteLayer.js` log "(D-138)",
  `lifecycleAudit.js` "SP-70", `matTuning.js` "HM-1". Changing a string is
  a text change. (G_comments_engine)

## Docs out of date

- `ARCHITECTURE.md` §3.2, §5.4, §5.5, §7, §8. (H_comments_ui_docs)
- `WINDOW_GAME.md` lists seven methods that do not exist.
  (H_comments_ui_docs)
- `PERFORMANCE.md` engine table and line 709. (J_tick_hotpaths)

## Owner questions

- **Old art tooling**: `scripts/process_art.cjs`, `watch_assets.js`,
  `pixel_forge.html`, `.agent/`, `cms/backups`. Still used? Left alone.
  (I_leftovers)
- **Animation Studio modal**: keep? (A_ui_dead)
- **The title screen's unreachable looks** can go once the landing
  eye-check is accepted. (A_ui_dead)
- **T-195's remaining leftovers.** (I_leftovers)
