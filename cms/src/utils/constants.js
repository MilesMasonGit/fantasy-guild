// Shared vocabulary, derived from the game's registries and never copied: the CMS asks the game what words exist, so definitions flow game → CMS in one direction and drift cannot recur.
// ⚠️ The cost: removing an export from a game registry breaks the CMS silently and immediately; a game-side deletion is a CMS-side break.

import { SKILLS as GAME_SKILLS, SKILL_CATEGORIES as GAME_SKILL_CATEGORIES } from '../../../src/config/registries/skillRegistry.js';
import { EQUIPMENT_CATEGORY_DEFS } from '../../../src/config/registries/equipmentCategories.js';
import { ITEM_TYPES as GAME_ITEM_TYPES } from '../../../src/config/registries/itemRegistry.js';
import {
  TOKEN_TYPES as GAME_TOKEN_TYPES,
  TOKEN_RARITIES as GAME_TOKEN_RARITIES,
} from '../../../src/config/registries/tokenConstants.js';

// The authorable modifier palette and target modes, read from the game so the CMS only offers axes something actually reads; `EFFECT_TYPES` itself holds several with no consumer.
export {
  MODIFIER_PALETTE,
  MODIFIER_BUCKETS,
  bucketsFor,
  MODIFIER_SHAPES,
  TARGET_MODES,
  getPaletteEntry,
  isAuthorableModifier,
  modifierValueRange,
  clampModifierValue,
  describeModifierDirection,
} from '../../../src/config/registries/modifierPalette.js';

// The statement grammar: the keywords, what each accepts, and the one renderer that turns a statement into a sentence, used by the editor row, the rules panel and the in-game tooltip alike.
export {
  KEYWORD,
  KEYWORDS,
  WHEN,
  DEFAULT_STATEMENT_CHARGE_DELTA,
  getKeyword,
  paletteForKeyword,
  makeStatement,
  newStatementId,
  blankPayload,
  statementsOf,
  statementsWith,
  stationSkillOf,
  stationKindOf,
  hasRetiredEffectData,
  effectEntryOf,
} from '../../../src/systems/effects/statements.js';

export {
  renderStatement,
  renderSegments,
  upkeepLine,
  rulesLinesOf,
  rulesTextOf,
} from '../../../src/systems/effects/statementText.js';

// The player's words for a tool requirement ("an Iron Pickaxe or better"), for the descriptions Sync to Game writes.
export { toolNamer } from '../../../src/systems/effects/toolNames.js';

// A statement as the ordered slots an author fills in: the model behind the sentence editor. It reads the same declarations the game reads, so a new keyword, moment, reach or role reaches the editor with no editor change.
export {
  SLOT_KIND,
  slotsOf,
  costSlots,
  FINE_PRINT_SLOTS,
  nearestOptions,
  slotsWithoutWords,
  slotDisplay,
  slotIsOrphaned,
  filterOptions,
} from '../engine/ledger/statementSlots.js';

// The named effect library. A statement lives in a named entry and bearers reference that entry by id; the shape is declared in the game.
export {
  EFFECT_ID_PREFIX,
  MAX_SCALE,
  normaliseScale,
  effectTitle,
  scaleStatement,
  effectRefsOf,
  hasWorkingStatements,
  statementsFromEntry,
  expandBearer,
  expandAll,
  duplicateRefsOf,
  usedBy,
  statusBlockOf,
  MAX_STATUS_STACKS,
} from '../../../src/systems/effects/effectLibrary.js';

// ⚠️ The migration is imported, never reimplemented: it runs over `data/` and over the workspace in the browser (`useEntityStore`), and a second implementation would let the two produce different libraries.
export {
  migrateBearers,
  migrateStatementsIn,
  provisionalName,
} from '../../../src/systems/effects/effectMigration.js';
// A renamed library effect (the Poison status is Venom): the same pure functions the game's loaders call.

// When a rule spends its Token's charges. Same extensibility rule as TRIGGER_EVENTS: adding a moment in the game puts it in the editor's picker with no CMS change.
export {
  CHARGE_MOMENT,
  CHARGE_MOMENTS,
  DEFAULT_CHARGE_DELTA_BY_MOMENT,
  getChargeMoment,
  chargeMomentsFor,
  chargeMomentOf,
} from '../../../src/config/registries/chargeMomentRegistry.js';

// Token Lifecycle: the kinds of Foundation. Game-defined, so the dropdown, the engine and the content audit cannot disagree about what a kind is.
export { FOUNDATION_KINDS, foundationTierOf, foundationMinTierOf } from '../../../src/config/registries/tokenConstants.js';

// The kinds of station that split one skill's recipes (Smithing's Smelter and Blacksmith, Cooking's Kitchen and Brewery; Farming's: a Field's crops, the Windmill's flour; Faith's: the Altar's offerings, what a shrine burns), and the retired craft kinds, which narrow nothing. Game-defined, like the Foundation kinds.
export {
  STATION_KINDS, stationKindLabel, recipeStationKinds, stationKindOffers,
  RETIRED_STATION_KINDS, isRetiredStationKind, retiredStationKindsOf, stationKindsOfSkill,
} from '../../../src/config/registries/tokenConstants.js';

// A turning Token rolls a chance once per cycle, both ways. The defaults a new Turns block starts with are the game's.

// A Token that comes back after it runs out: refill in place or regrow from another Token. The modes, the default rest and its floor, and its charges, are the game's.
export { RESPAWN_MODES, RESPAWN_DEFAULTS, RESPAWN_MIN_MS, chargesOf } from '../../../src/config/registries/tokenConstants.js';

// Who owns which tree (a Forest its trees and their Stumps), worked out from the spawners, as the game reads it.
export { groveTieOf } from '../../../src/config/registries/tokenConstants.js';

// A Field grows its own crop: its block's terms, and each crop recipe's grow time, load and ripe sprite with the game's defaults.
export { fieldOf, cropTermsOf, CROP_DEFAULTS, CROP_MIN_GROW_MS } from '../../../src/config/registries/tokenConstants.js';

// A camp's terms (`camp: { skill }`), read from the game. Every camp works the one standard reach, the game's too.
// A camp of a combat style is a War Camp: its heroes fight every enemy in its reach.
export { campOf, isWarCampBlock } from '../../../src/config/registries/tokenConstants.js';

// A shrine (`shrine: { maxLitMs }`) holds its rules only while lit; each offering recipe (`offering: { litMs }`) keeps it lit longer. The terms and defaults are the game's.
export { shrineOf, offeringTermsOf, SHRINE_DEFAULTS, OFFERING_DEFAULTS, SHRINE_MIN_MS } from '../../../src/config/registries/tokenConstants.js';
export { STANDARD_REACH_U } from '../../../src/config/registries/reachRegistry.js';

// An enemy is a Token: it carries `enemy: { level, style }`. `ENEMY_STYLES` fills the Style dropdown and `enemyProfileOf` powers the editor's read-only stat preview, imported from the game so the numbers shown are the numbers the fight uses.
export { ENEMY_STYLES, isEnemyDef, enemyProfileOf, enemyFilledStats, ENEMY_OVERRIDE_FIELDS, RETIRED_ENEMY_FIELDS, LEFTOVER_ENEMY_FIELDS } from '../../../src/config/registries/enemyProfile.js';

// Damage types: the nine types (the three groups only name sets of them, for the Set all buttons), a weapon's and an arrow's type, an enemy's resistance steps, the type a weapon with none hits with, and the Venom status whose ticks hurt as Poison. The game's own list.
export {
  DAMAGE_TYPES,
  DAMAGE_GROUPS,
  RESISTANCE_STEPS,
  DEFAULT_DAMAGE_TYPE_BY_STYLE,
  DEFAULT_ARROW_DAMAGE_TYPE,
  damageTypeLabel,
  weaponDamageTypeOf,
  arrowOf,
  normaliseResistances,
  isDamageTypeId,
  isDamageGroupId,
  typesOfGroup,
  withGroupFilled,
  VENOM_EFFECT_ID,
} from '../../../src/config/registries/damageTypes.js';

// Enemy moves: the few attacks an enemy picks from each swing (a type to hit with, an effect to land), their shapes and the audit's sentences. The game's own.
export { MOVE_TARGETS, MOVE_LASTS, moveLastsFor, moveProblems, enemyMovesOf } from '../../../src/config/registries/enemyMoves.js';

// A chance as the player reads it (`75%`), for the move editor's share beside a weight. The game's own.
export { chanceText } from '../../../src/utils/Formatters.js';

// Enemy kinds: none to two library effects an enemy always carries, what the Token editor offers in its kind boxes, and the numbers a fight starts from with them added. The game's own.
export { MAX_ENEMY_KINDS, enemyKindsOf } from '../../../src/config/registries/enemyKinds.js';
export { enemyFightNumbers, isKindCandidate, kindResistances } from '../../../src/systems/effects/enemyKindEffects.js';

// Weapons: the one style a weapon fights in, and the level gear asks of its wearer, for the item editor's Weapon and Requirement blocks.
export { isWeapon, isOffHand, weaponStyleOf, authoredWeaponStyles, gearLevelRequirement, weaponMoteOf, isThrownWeapon } from '../../../src/config/registries/weaponStyles.js';
// The four combat skills, the styles a weapon may fight in (the item editor's Weapon style list).
export { COMBAT_SKILL_IDS } from '../../../src/config/registries/skillRegistry.js';
// Gear's defence: a worn piece's resistances (free percents by type) and its damage cut to named styles, for the item editor's Defence block.
export { gearResistancesOf, gearDamageCutOf, isWornGear, isGearResistLine, isDamageCut, GEAR_RESIST_LINE_MAX } from '../../../src/config/registries/gearDefence.js';
// The three swing speeds, so the Weapon block offers what the fight reads.
export { ATTACK_SPEED_MS, DEFAULT_ATTACK_SPEED } from '../../../src/config/FormulaRegistry.js';

// A hero-worked Token must name a skill. The game's own rule and wording, so the CMS and the boot audit name the same Tokens.
export { isWorkedWithoutSkill, WORK_SKILL_WHY } from '../../../src/systems/core/workSkillRule.js';

// Stations and supports never wear out: the game's own rule and wording, so the Token editor hides Charges on exactly the Tokens the game treats as unlimited.
export { neverWearsReason, NEVER_WEARS_WHY, ENEMY_USES } from '../../../src/systems/core/wearRule.js';

// The content checks for the six lifecycle blocks: the game's own rules and wording, so the Economy Audit and the boot audit report the same problems.
export { auditLifecycleBlocks } from '../../../src/systems/core/lifecycleAudit.js';

// Content naming a skill the game does not have (a renamed or dropped one), a retired Promotes rule or a weapon with two styles. The game's own rule and wording.
export { findUnknownRefs } from '../../../src/systems/core/unknownRefRule.js';
// Gear's defence: field problems on a piece, and the best stack the content allows reaching 100 % in a type. The game's own rule and wording.
export { gearDefenceFindings } from '../../../src/systems/core/gearDefenceRule.js';
export { effectStackFindings } from '../../../src/systems/core/effectStackRule.js';
// A building's fight rules: the side of a fight in its reach each changes, and where one is written so it cannot work. The game's own rule and wording.
export { fightReachFindings, lentSide } from '../../../src/systems/core/fightReachRule.js';
// Thorns off a status, or on a Thorns status that does not stack. The game's own rule and wording.
export { thornsFindings } from '../../../src/systems/core/thornsRule.js';
// Drinks and scrolls never give the same effect, and XP is a scroll's alone: the boot audit's rule.
export { drinkScrollFindings, SCROLL_RULE } from '../../../src/systems/core/scrollRule.js';
// The scroll and drink specials: a rule giving one the game does not read yet, and an item's loot links (next tier, Refined by). The game's own rule and wording.
export { specialsFindings, pendingRowsIn, pendingMessage, SPECIALS_RULE } from '../../../src/systems/core/specialsRule.js';
export { nextTierOf, refinedByOf, refineYieldOf, refineProblemOf, REFINE_PROBLEM, LOOT_LINK_FIELDS } from '../../../src/config/registries/lootLinks.js';
// Guild Hall stars that cannot open, name what is gone, or carry a rule the guild cannot hold (a retired Camp Reach star). The game's own rule and wording.
export { hallStarFindings, hallRequiredFindings } from '../../../src/systems/core/hallStarRule.js';

// Gathering tools: the kinds an item's Tool and a Token's Needs tool may name, and the content checks for them. The game's own vocabulary, rule and wording.
export {
  TOOL_KINDS,
  HAND_CATEGORY,
  toolOf,
  neededToolOf,
  toolKindLabel,
  toolNeedPhrase,
  tierValue,
  isCatchKind,
  takesLure,
} from '../../../src/config/registries/toolKinds.js';
// A fish's level, catch time and Bait, a lure's fish and break chance, a fishing tool's Bait saving: the game's own reading.
export { fishOf, lureOf, baitSavingOf } from '../../../src/config/registries/fishRules.js';
export { toolFindings } from '../../../src/systems/core/toolRule.js';
export { spotFindings } from '../../../src/systems/core/spotRule.js';
// Summoned workers: a summon's skills, trait and copied enemy, a Circle's charges, and the audit. The game's own reading and wording.
export { summonFindings } from '../../../src/systems/core/summonRule.js';
export { summonOf, isSummonType, circleChargeSetting, circleChargesAt, DEFAULT_CIRCLE_CHARGES, SUMMONING_SKILL } from '../../../src/config/registries/summonRules.js';
export { isGatheringSkill } from '../../../src/config/registries/skillRegistry.js';
export { fishFindings } from '../../../src/systems/core/fishRule.js';
export { crimeFindings } from '../../../src/systems/core/crimeRule.js';
// Tools and weapons that break: an item's chance per cycle, for the item editor's Break chance field. The game's own reading.
export { breakChanceOf, canBreak, BREAK_CHANCE_MAX } from '../../../src/config/registries/itemBreak.js';
// An item's coin worth, for the item editor's Coin worth field and the audit. The game's own reading and wording.
export { coinWorthOf, coinWorthFindings } from '../../../src/config/registries/itemCoins.js';
// An item's Use (what using it from the Bank gives), for the item editor's Use block and the audit. The game's own reading and wording.
export { itemUseDropsOf, hasUse, itemUseProblem } from '../../../src/config/registries/itemUse.js';
// A Treasure Chest's table (what opening one from the Bank gives), for the item editor's Chest block and the audits. The game's own reading and wording.
export { chestOf, chestFindings } from '../../../src/config/registries/chestTables.js';
// A Shop Token's coins, an enemy's Coin drop and its steal table's coins, for their fields and the audit. The game's own reading and wording.
export { shopCoinsOf, enemyCoinDropOf, stealCoinsOf, coinCostFindings } from '../../../src/config/registries/coinCosts.js';
export { bandsOfShop, shopBandFindings, FIRST_LATER_BAND_FROM } from '../../../src/config/shopBands.js';
// Milestone perks: the shape of a skill's perk table and the content checks for one. The game's own rules and wording.
export { DEFAULT_PERK_LEVELS, MIN_PERK_LEVEL, isPerkLevel, perkRowsOf, normaliseSkillPerks } from '../../../src/systems/hero/perkTable.js';
export { perkFindings } from '../../../src/systems/core/perkRule.js';
// Science: a Laboratory (`laboratory: { maxLevel }`) studies a kind of node or enemy for its mastery; every kind climbs the one Mastery Ladder (`data/masteryLadder.json`). The shapes and the audit's words are the game's.
export {
  LABORATORY_KIND, MAX_MASTERY_LEVEL, DEFAULT_MASTERY_CURVE, MASTERY_XP_PER_STUDY, laboratoryOf, masteryCurveOf, masteryLadderOf,
  xpForMasteryLevel, isMasteryLevel, isMasteryKindDef, isXpPerStudy,
} from '../../../src/config/registries/mastery.js';
export { masteryFindings, ladderMessages, LADDER_ENTITY } from '../../../src/systems/core/masteryRule.js';
// A water Token's catch pools (tool kind × bait → a weighted catch): the game's own reader, so the Catch pools block and the game read the same pools.
export { catchPoolsOf, hasCatchPools, catchItemIds, baitItemIds } from '../../../src/config/registries/catchPools.js';
export { rareTableOf, rareTableChance, rareEntryChances, masteryFindsOf } from '../../../src/config/registries/rareTables.js';
// Crime: an enemy's steal table and a Hideout's caught curve (`crime.js`).
export {
  HIDEOUT_KIND, CAUGHT_DEFAULTS, caughtCurveOf, caughtChance, stealOf, hasStealTable, crimeLevelOf
} from '../../../src/config/registries/crime.js';
// Bait is carried in a Consumable cell: the Catch pools block offers only items of a consumable category.
export { isConsumableCategory } from '../../../src/config/registries/equipmentCategories.js';
// How a carried food, drink or potion is used (an elixir's fights, a drink's work cycles, a work potion's one cycle), and that its always-on rules do nothing: the game's own rule and wording.
export {
  doseKindsOf,
  isDrinkLike,
  isScroll,
  ONE_DRINK_WHY,
  ONE_SCROLL_WHY,
  DOSE_WHY,
  noDoseWhy,
  isSpentCategory,
  isAlwaysOn,
  ALWAYS_ON_IDLE_WHY,
} from '../../../src/systems/core/consumableRule.js';

// `tokenType` is derived from what a Token has rather than picked. The CMS computes it and writes it into the file.
export {
  deriveTokenType,
  derivedTokenType,
} from '../../../src/config/registries/tokenTypeDerivation.js';

// Triggered Token vocabulary: adding a row to TRIGGER_EVENTS makes it available in the trigger picker with no CMS change.
export {
  TRIGGER_EVENTS,
  TRIGGER_SCOPES,
  getTriggerEvent,
} from '../../../src/config/registries/triggerRegistry.js';

// How far a rule carries: the same game-defines / CMS-renders split as the trigger vocabulary.
export {
  REACH,
  REACHES,
  DEFAULT_REACH,
  reachOf,
} from '../../../src/config/registries/reachRegistry.js';

// Who a moment puts in the room. The CMS offers a role only where the chosen moment supplies it, which is why `rolesOf` crosses the boundary too.
export {
  ROLE,
  ROLES,
  getRole,
} from '../../../src/config/registries/roleRegistry.js';
export { rolesOf } from '../../../src/config/registries/triggerRegistry.js';

// The filters a selector may stack: AND-composed, negatable, and each declares what it needs to look at, so a filter the caller cannot evaluate refuses rather than guessing.
export {
  FILTER_KINDS,
  FILTER_NEEDS,
  getFilterKind,
  filtersOf,
  filterPhrase,
} from '../../../src/config/registries/filterRegistry.js';

// Where a number comes from: typed, a percentage of a named stat, or a count of a second selector's matches. A closed list, never arithmetic.
export {
  MAGNITUDE_KIND,
  MAGNITUDE_STATS,
  getMagnitudeStat,
  statsForRoles,
  magnitudePhrase,
} from '../../../src/config/registries/magnitudeRegistry.js';

// Where a spawned Token lands: an authored choice from a short list, never a hidden fallback.
export {
  PLACEMENT,
  PLACEMENTS,
  getPlacement,
  placementOf,
} from '../../../src/config/registries/placementRegistry.js';

// The grounds a Token may stand on ("Stands on"): the game's own words, so the CMS can never offer one placement does not know; a list read as the game reads it (an old Rock or Sand as Stone).
export { STANDS_ON_CHOICES, OLD_STANDS_ON, standsOnWords } from '../../../src/systems/atlas/TerrainMap.js';
// The ground an enemy camp fits, where a new place lays it ("Fitting ground"): the dry grounds, read as the layout reads them.
export { CAMP_GROUND_CHOICES, campGroundWords } from '../../../src/systems/atlas/TerrainMap.js';

// What a `Cannot` may forbid. One row today, shaped like the modifier palette so a second restriction is a row in the game, not a rewrite of the editor.
export {
  RESTRICTION_KINDS,
  getRestrictionKind,
  blankRestriction,
} from '../../../src/config/registries/restrictionPalette.js';

// The simulator's dial defaults. They live beside the passes that read them, so
// there is one definition of "the §14 dials" rather than a copy here.
import { DEFAULT_DIALS } from '../engine/sim/dials.js';

// The game defines SKILLS as an object keyed by id; every CMS consumer expects an array of `{ id, name }`, so it is transformed here. `combat` is deliberately absent: it is a game category, not a skill, so it can never be picked in a skill dropdown.
export const SKILLS = Object.values(GAME_SKILLS).map(({ id, name, layer }) => ({ id, name, layer }));

/**
 * The skill layers, in the order the game declares them, with the words a designer sees. `SKILLS` is already in this order, so nothing is re-sorted; these are the group headings that make the order visible.
 * ⚠️ Derived from the game's layer list: `skillsByLayer` drops any layer without a heading, so a hand-typed list emptied every picker the moment the game renamed its layers.
 */
export const SKILL_LAYER_LABELS = Object.freeze(
  Object.values(GAME_SKILL_CATEGORIES).map(({ id, name, hint }) => [id, hint ? `${name} — ${hint}` : name]),
);

/** `SKILLS` grouped into `[label, skills[]]`, empty layers dropped. */
export function skillsByLayer() {
  return SKILL_LAYER_LABELS
    .map(([layer, label]) => [label, SKILLS.filter((s) => s.layer === layer)])
    .filter(([, group]) => group.length > 0);
}

/**
 * What an item's `equipSlot` may be.
 * ⚠️ Not `SLOT_ORDER`, which is the hero dock's grid indices `[0..8]`: an item names a category, which `EquipmentValidator` checks with `isEquipCategory`. Categories carry a display label and a cap, so surface both.
 */
export const EQUIP_CATEGORIES = EQUIPMENT_CATEGORY_DEFS.map(({ id, label, icon, cap }) => ({
  id,
  label,
  icon,
  cap,
}));

export const EQUIP_SLOTS = EQUIP_CATEGORIES.map((c) => c.id);

// Token classification vocabulary. Adding a value in the game makes it available here with no CMS change; `ContentRules.test.js` asserts that shipped content only uses values these lists declare.
export const TOKEN_TYPES = [...GAME_TOKEN_TYPES];
export const TOKEN_RARITIES = [...GAME_TOKEN_RARITIES];
// The five tempos and their cycle-time bands: the game declares the vocabulary, the CMS offers it.
// ⚠️ Keep this re-export after an `export const`: its position is the regression guard for `CMSBoundary.test.js`'s scanner, which once mis-read a `from` clause appearing after one.
export {
  TEMPO_NAMES,
  TEMPO_BANDS,
  isTempo,
  bandFor,
  isInBand,
} from '../engine/ledger/tempoBands.js';

/** The types an item can take. */
export const ITEM_TYPES = Object.values(GAME_ITEM_TYPES);

export const ENEMY_TIERS = [1, 2, 3, 4, 5, 6];

// Balance defaults, consumed by `useGlobalStore`. These are the old card-economy's dials, kept only so the dial UI has something to render against.

export const EV_CURVE = {
  1: 1.05,
  11: 1.15,
  41: 1.40,
  71: 1.70,
  99: 2.00,
};

export const EV_VARIANCE = {
  1: 0.02,
  11: 0.05,
  41: 0.10,
  71: 0.20,
};

export const DEFAULT_GLOBALS = {
  /** The economic simulator's dials, in one key: nested rather than spread across the globals above so they are one thing to reset, migrate and hand to `runSim`. The flat dials around it belong to the retired balance engine. See `sim/dials.js` for which dials a pass reads. */
  simDials: DEFAULT_DIALS,

  gpt: 3.0,
  energyGpValue: 0.25,
  healthGpValue: 0.50,
  xpToGoldRatio: 0.1,
  skillMultiplierRate: 0.035,
  levelReqBaseValue: 100,
  defaultItemDurability: 100,
  laborScalingType: 'exponential',
  defaultTargetEV: 1.05,
  profitMarkupPerUniqueInput: 0.02,
  rawCommodityBaseValue: 1.0,
  rawCommodityScalingRate: 0.05,

  gphTargets: {
    1: 1200,
    11: 1400,
    41: 10000,
    71: 176000,
  },
  xphTargets: {
    1: 3000,
    11: 3500,
    41: 25000,
    71: 440000,
  },

  profitSplitRatio: 0.5,
  restorationMarkup: 0.2,
  laborRatePerLevel: 0.002,

  mapTargetROI: 20.0,
  passiveVelocityRatio: 0.25,
  craftMarkupBase: 0.05,
  craftMarkupTierRate: 0.01,
  velocityTolerance: 0.05,
  unlimitedLifetimeHours: 16.0,
  mapBurstSellRatio: 0.50,
  combatRewardMultiplier: 1.05,

  // ⚠️ Combat- and progression-era dials, kept only so the existing Settings screen renders controlled inputs rather than throwing React warnings.
  combatXpMultiplier: 1.0,
  energyPerSwing: 1,
  xpThresholdBase: 100,
  xpThresholdMultiplier: 1.15,
  xpTaxBracketSize: 10,
  xpTaxDecayRate: 0.1,
  guildProgressionSpeedFactor: 1.0,
  ttlTargets: { 1: 2, 11: 15, 31: 60, 61: 240, 91: 720 },
  heroProfiles: {
    1: { combatStat: 5, derivedHp: 5 },
    2: { combatStat: 15, derivedHp: 15 },
    3: { combatStat: 30, derivedHp: 30 },
    4: { combatStat: 50, derivedHp: 50 },
    5: { combatStat: 80, derivedHp: 80 },
    6: { combatStat: 120, derivedHp: 120 },
  },
  sellModifiers: {
    Material: -0.30,
    Ingredient: -0.30,
    Tool: -0.50,
    Weapon: -0.40,
    Armor: -0.40,
    Food: 0,
    Drink: 0,
    Consumable: 0.10,
    Treasure: 0.20,
    'Quest Item': 0,
  },
};
