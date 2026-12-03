import { SKILLS, expandBearer, isWorkedWithoutSkill, WORK_SKILL_WHY, auditLifecycleBlocks, findUnknownRefs, toolFindings, crimeFindings, stealOf, spotFindings, summonFindings, fishFindings, catchItemIds, baitItemIds, rareTableOf, perkFindings, masteryFindings, MAX_MASTERY_LEVEL, gearDefenceFindings, effectStackFindings, hallStarFindings, hallRequiredFindings, coinWorthFindings, coinCostFindings, itemUseDropsOf, itemUseProblem, fightReachFindings, thornsFindings, chestOf, chestFindings, specialsFindings } from '../utils/constants';
import { eventProblems, EVENT_BIOMES } from '../../../src/config/eventTable.js';
import { STANDS_ON_CHOICES, OLD_STANDS_ON } from '../../../src/systems/atlas/TerrainMap.js';

/** Connectivity & Graph Auditor: audits the Token, Recipe and Item graph in three pillars: Data Integrity (missing references, invalid IDs, solver refusals), Economic Blockers (orphaned inputs, unreachable items, dead ends) and Pacing Gaps (level gaps in skills). */

/** A Token's inputs/outputs live on `token.config`; recipes carry them at the top level. The top-level form is tolerated as a fallback for Tokens so a fixture in either shape still audits. */
const tokenIO = (token, field) => token?.config?.[field] || token?.[field] || [];

/** ⚠️ A Token keeps its skill and level at `config.skill` and `config.skillRequired`, and no Token carries a top-level `skill` (`OneRuleOnePlace` asserts it), so Pillar 3 must read the config. */
const tokenSkill = (token) => token?.config?.skill ?? token?.skill ?? token?.skillId ?? null;
const tokenLevel = (token) => token?.config?.skillRequired ?? token?.skillRequirement ?? 1;

export function auditConnectivity(entities, solverRefusals = []) {
  const { items = {}, tokens = {}, recipes = {}, enemies = {}, effects = {}, skillPerks = null, hallSky = null, events = null, world = null, masteryLadder = null } = entities;
  const issues = [];

  const allItems = Object.values(items || {});
  const allTokens = Object.values(tokens || {});
  const allRecipes = Object.values(recipes || {});
  const allEnemies = Object.values(enemies || {});

  const producedBy = {};
  const consumedBy = {};

  for (const token of allTokens) {
    for (const output of tokenIO(token, 'outputs')) {
      const oid = output.id || output.itemId;
      if (oid) {
        if (!producedBy[oid]) producedBy[oid] = [];
        producedBy[oid].push({ id: token.id, type: 'token' });
      }
    }
    for (const input of tokenIO(token, 'inputs')) {
      const iid = input.id || input.itemId;
      if (iid) {
        if (!consumedBy[iid]) consumedBy[iid] = [];
        consumedBy[iid].push({ id: token.id, type: 'token' });
      }
    }
    // Water: every fish its catch pools land is produced here, and every bait they take is used up here.
    for (const oid of catchItemIds(token)) {
      if (!producedBy[oid]) producedBy[oid] = [];
      producedBy[oid].push({ id: token.id, type: 'token' });
    }
    for (const iid of baitItemIds(token)) {
      if (!consumedBy[iid]) consumedBy[iid] = [];
      consumedBy[iid].push({ id: token.id, type: 'token' });
    }
    // Its rare drop table: every find it can drop is produced here, a mastery find too (open at its level).
    for (const entry of rareTableOf(token, MAX_MASTERY_LEVEL)?.entries || []) {
      if (!producedBy[entry.itemId]) producedBy[entry.itemId] = [];
      producedBy[entry.itemId].push({ id: token.id, type: 'token' });
    }
    // An enemy's steal table: a Hideout's thief takes each of its lines and rare finds from the enemy's camp.
    const steal = stealOf(token);
    for (const oid of [...(steal?.outputs || []).map((o) => o.itemId), ...(steal ? rareTableOf(steal.block)?.entries || [] : []).map((e) => e.itemId)]) {
      if (!producedBy[oid]) producedBy[oid] = [];
      producedBy[oid].push({ id: token.id, type: 'token' });
    }
  }

  for (const recipe of allRecipes) {
    for (const output of (recipe.outputs || [])) {
      const oid = output.id || output.itemId;
      if (oid) {
        if (!producedBy[oid]) producedBy[oid] = [];
        producedBy[oid].push({ id: recipe.id, type: 'recipe' });
      }
    }
    for (const input of (recipe.inputs || [])) {
      const iid = input.id || input.itemId;
      if (iid) {
        if (!consumedBy[iid]) consumedBy[iid] = [];
        consumedBy[iid].push({ id: recipe.id, type: 'recipe' });
      }
    }
  }

  // An item's Use: what it gives is produced by using it, and the item is spent by its Use.
  // A Treasure Chest is used the same way: what its table holds is produced by opening one.
  for (const item of allItems) {
    const chest = chestOf(item);
    const drops = chest ? chest.entries : itemUseDropsOf(item);
    if (!drops.length) continue;
    for (const drop of drops) {
      if (!producedBy[drop.itemId]) producedBy[drop.itemId] = [];
      producedBy[drop.itemId].push({ id: item.id, type: 'item' });
    }
    if (!consumedBy[item.id]) consumedBy[item.id] = [];
    consumedBy[item.id].push({ id: item.id, type: 'item' });
  }

  for (const enemy of allEnemies) {
    for (const drop of (enemy.drops || [])) {
      const did = drop.id || drop.itemId;
      if (did) {
        if (!producedBy[did]) producedBy[did] = [];
        producedBy[did].push({ id: enemy.id, type: 'enemy' });
      }
    }
  }

  for (const token of allTokens) {
    for (const input of tokenIO(token, 'inputs')) {
      const iid = input.id || input.itemId;
      if (iid && !items[iid]) {
        issues.push({
          entityId: token.id,
          entityName: token.name || token.id,
          entityType: 'Token',
          issueType: 'Data Integrity',
          severity: 'Critical',
          details: `Input references item ID "${iid}" which does not exist in the database.`,
        });
      }
    }
    for (const output of tokenIO(token, 'outputs')) {
      const oid = output.id || output.itemId;
      if (oid && !items[oid]) {
        issues.push({
          entityId: token.id,
          entityName: token.name || token.id,
          entityType: 'Token',
          issueType: 'Data Integrity',
          severity: 'Critical',
          details: `Output references item ID "${oid}" which does not exist in the database.`,
        });
      }
    }
  }

  // A hero-worked Token must name a skill. The rule is the game's own (`workSkillRule.js`), so this tab and the boot audit name the same Tokens. Expanded first: a Promotion Token is only recognisable by its Promotes rule, which lives in the effect library.
  for (const token of allTokens) {
    if (!isWorkedWithoutSkill(expandBearer(token, effects))) continue;
    issues.push({
      entityId: token.id,
      entityName: token.name || token.id,
      entityType: 'Token',
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: `Worked by a hero but names no skill. ${WORK_SKILL_WHY}`,
    });
  }

  // The game's own lifecycle checker (spawner / grows / turns / foundation / shop / trickle, and recipes that build on a Foundation), so this tab and the boot audit report the same problems. Expanded first: the shop warning recognises a station by its Station rule.
  const expandedTokens = {};
  for (const [id, token] of Object.entries(tokens || {})) {
    expandedTokens[id] = expandBearer(token, effects);
  }
  for (const f of auditLifecycleBlocks({ tokens: expandedTokens, items, recipes, skills: SKILLS })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: f.severity === 'warning' ? 'Warning' : 'Critical',
      details: f.message,
    });
  }

  // A skill or job the game does not have (a renamed or dropped one). The game's own rule (`unknownRefRule.js`), so this tab and the boot audit name the same things.
  for (const f of findUnknownRefs({ tokens: expandedTokens, items, recipes, effects })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Critical',
      details: f.message,
    });
  }

  // Gear's defence: a piece's lines the game cannot read, an off-hand item with weapon numbers, and a type the best stack of gear and perks resists 100 % or more (owner: no hero may). The game's own rule (`gearDefenceRule.js`), so this tab and the boot audit say the same thing.
  for (const f of gearDefenceFindings({ items, effects, skillPerks })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Critical',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
    });
  }

  // An effect a hero's best stack of gear and perks pushes to its own limit (a chance at 100 %, the speed-up floor, a cost cut at 100 %): every source adds in full (owner), so the audit names where more stops helping. The game's own rule (`effectStackRule.js`), so this tab and the boot audit say the same thing.
  for (const f of effectStackFindings({ items, effects, skillPerks })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
    });
  }

  // A building's fight rules: a combat rule with no side (or a side no fight reads there) reaches no fight, and a side on an item, perk, mastery step or star is ignored. The game's own rule (`fightReachRule.js`), so this tab, the pack check and the boot audit say the same thing.
  for (const f of fightReachFindings({ tokens, items, effects, skillPerks, ladder: masteryLadder, sky: hallSky })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: f.severity === 'warning' ? 'Warning' : 'Critical',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
    });
  }

  // Thorns on an effect that is no status (it does nothing), or a Thorns status that does not stack (its sources never add up). The game's own rule (`thornsRule.js`), so this tab and the boot audit say the same thing.
  for (const f of thornsFindings({ effects })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: f.severity === 'warning' ? 'Warning' : 'Critical',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
    });
  }

  // Milestone perks: a table on a skill the game does not have, a perk at a level no hero reaches or naming a missing effect, a rule that does nothing on a hero. The game's own rule (`perkRule.js`), so this tab and the boot audit say the same thing.
  for (const f of perkFindings({ skillPerks, effects })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
    });
  }

  // Science: a Mastery Ladder step no kind reaches or naming a missing effect, an old per-kind track to delete, a mastery find that never opens, a Laboratory block that cannot work. The game's own rule (`masteryRule.js`), so this tab and the boot audit say the same thing.
  const eventTypeIds = Object.values(events || {}).map((e) => e?.typeId).filter(Boolean);
  for (const f of masteryFindings({ tokens, recipes: allRecipes, effects, ladder: masteryLadder, eventTypeIds })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
    });
  }

  // Guild Hall stars: one that cannot open, names what is gone, or carries a rule the guild cannot hold (a retired Camp Reach star, to delete). The game's own rule (`hallStarRule.js`), so this tab and the boot audit say the same thing. Only when the workspace holds a sky.
  if (hallSky) {
    for (const f of hallStarFindings({ sky: hallSky, items, tokens })) {
      issues.push({
        entityId: f.entityId,
        entityName: f.entityName,
        entityType: f.entityType,
        issueType: 'Data Integrity',
        severity: 'Warning',
        details: f.message.charAt(0).toUpperCase() + f.message.slice(1),
      });
    }
    // The game reads Bunk Beds, Bank Tabs and the Wishing Well by id and has no stand-in, so a sky without one is Critical, as the boot audit's error.
    for (const f of hallRequiredFindings({ sky: hallSky })) {
      issues.push({
        entityId: f.entityId,
        entityName: f.entityName,
        entityType: f.entityType,
        issueType: 'Data Integrity',
        severity: 'Critical',
        details: `${f.entityId} ${f.message}`,
      });
    }
  }

  // Events: a row that can never land or names what the game does not have. The game's own checks (`eventTable.js`), so this tab, the Events page and the boot audit say the same thing. Only when the workspace holds a table.
  for (const p of eventProblems(events, { hasTokenType: (id) => !!tokens?.[id], groundWords: STANDS_ON_CHOICES.map((c) => c.id), oldGround: OLD_STANDS_ON, biomes: EVENT_BIOMES })) {
    issues.push({
      entityId: p.id,
      entityName: events?.[p.id]?.name || p.id,
      entityType: 'Event',
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: p.message,
    });
  }

  // Gathering tools: a tool no hero can hold, a need no tool answers, content still written as tool Tokens. The game's own rule (`toolRule.js`), so this tab and the boot audit say the same thing. Expanded Tokens, so a tool Token's Acts as is seen.
  for (const f of toolFindings({ items, tokens: expandedTokens, recipes })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // Fishing's catch rules: a second Bait, two Trap catches on a water, a lure that never picks its fish, two of a lure's fish on one map, a catch XP no catch can teach (`fishRule.js`, as the boot audit says it).
  for (const f of fishFindings({ tokens, items })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // Summoned workers: a summon that can work nothing, names what the game lacks, works a skill that is not gathering or is never called, a recipe calling one wrongly (`summonRule.js`, as the boot audit says it). Expanded Tokens, so a Circle's Works as is seen.
  for (const f of summonFindings({ tokens: expandedTokens, recipes, effects })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // Fishing spots: a retired fixed water still here, a spot kind that can never land or catches nothing, a biome the game lacks, the retired water kinds still written (`spotRule.js`, as the boot audit says it). All warnings: none stops the game.
  for (const f of spotFindings({ tokens })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // An item's Coin worth, a Shop Token's coins or an enemy's Coin drop the game cannot read
  // (`itemCoins.js`, `coinCosts.js`), in the boot audit's words.
  for (const f of [...coinWorthFindings({ items }), ...coinCostFindings({ tokens })]) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // A Treasure Chest with no table, naming no skill, an item that does not exist, or a second chest for a skill (`chestTables.js`), in the boot audit's words.
  for (const f of chestFindings({ items, isSkill: (id) => SKILLS.some((s) => s.id === id) })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: 'Item',
      issueType: 'Data Integrity',
      severity: 'Critical',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // The scroll and drink specials (`specialsRule.js`, as the boot audit says it): a rule giving one the game does not read yet, a loot link that cannot work; a doubtful link is Info.
  for (const f of specialsFindings({ tokens, items, effects, recipes: allRecipes, sky: hallSky })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: f.severity === 'warning' ? 'Info' : 'Critical',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  // An item's Use: a drop naming an item that does not exist, or a Use that gives nothing (`itemUse.js`), in the boot audit's words.
  for (const item of allItems) {
    for (const drop of itemUseDropsOf(item)) {
      if (items[drop.itemId]) continue;
      issues.push({
        entityId: item.id,
        entityName: item.name || item.id,
        entityType: 'Item',
        issueType: 'Data Integrity',
        severity: 'Critical',
        details: `Its Use gives item ID "${drop.itemId}", which does not exist in the database.`,
      });
    }
    const problem = itemUseProblem(item);
    if (problem) {
      issues.push({
        entityId: item.id,
        entityName: item.name || item.id,
        entityType: 'Item',
        issueType: 'Data Integrity',
        severity: 'Warning',
        details: problem.charAt(0).toUpperCase() + problem.slice(1) + '.',
      });
    }
  }

  // Crime: a steal table no thief can roll, a caught curve out of range, a Hideout's own drops. The game's own rule (`crimeRule.js`); the boss camps are the world tables' own.
  const bossCampIds = (Array.isArray(world?.kits) ? world.kits : []).flatMap((k) => (Array.isArray(k?.bossCamps) ? k.bossCamps : []));
  for (const f of crimeFindings({ items, tokens: expandedTokens, recipes, bossCampIds })) {
    issues.push({
      entityId: f.entityId,
      entityName: f.entityName,
      entityType: f.entityType,
      issueType: 'Data Integrity',
      severity: 'Warning',
      details: f.message.charAt(0).toUpperCase() + f.message.slice(1) + '.',
    });
  }

  for (const recipe of allRecipes) {
    for (const input of (recipe.inputs || [])) {
      const iid = input.id || input.itemId;
      if (iid && !items[iid]) {
        issues.push({
          entityId: recipe.id,
          entityName: recipe.name || recipe.id,
          entityType: 'Recipe',
          issueType: 'Data Integrity',
          severity: 'Critical',
          details: `Recipe input references item ID "${iid}" which does not exist in the database.`,
        });
      }
    }
    for (const output of (recipe.outputs || [])) {
      const oid = output.id || output.itemId;
      if (oid && !items[oid]) {
        issues.push({
          entityId: recipe.id,
          entityName: recipe.name || recipe.id,
          entityType: 'Recipe',
          issueType: 'Data Integrity',
          severity: 'Critical',
          details: `Recipe output references item ID "${oid}" which does not exist in the database.`,
        });
      }
    }
  }

  /*
   * Record simulator refusals as audit rows.
   * ⚠️ A refusal may be a string (meaning Warning) or an object carrying its own severity, entity and text; forcing every row to Warning hid real Criticals among Info notes (see `describeRow` in `useEntityStore`).
   */
  /*
   * Items the simulator has already reported as having no source at all.
   * ⚠️ The Unreachable Item and Orphaned Input checks below say the same thing in vaguer words, so they are suppressed only for items the simulator has already named; where it says nothing, both behave as before.
   */
  const simReportedOrphans = new Set(
    solverRefusals
      .filter((r) => r && typeof r === 'object' && r.code === 'orphan-item' && r.itemId)
      .map((r) => r.itemId)
  );

  for (const refusal of solverRefusals) {
    const structured = refusal && typeof refusal === 'object' ? refusal : null;
    issues.push({
      entityId: 'solver_refusal',
      entityName: structured?.entityName || 'Balance Solver',
      entityType: 'Solver',
      issueType: 'Data Integrity',
      severity: structured?.severity || 'Warning',
      details: structured ? structured.details : refusal,
    });
  }

  for (const item of allItems) {
    const producers = producedBy[item.id] || [];
    if (producers.length === 0 && !item.isRoot && !simReportedOrphans.has(item.id)) {
      issues.push({
        entityId: item.id,
        entityName: item.name || item.id,
        entityType: 'Item',
        issueType: 'Economic Blocker',
        severity: 'Critical',
        details: `Unreachable Item (CMS-86): Has no producing Token, Recipe, or Enemy drop and is not marked as a Root Item.`,
      });
    }
  }

  for (const recipe of allRecipes) {
    for (const input of (recipe.inputs || [])) {
      const iid = input.id || input.itemId;
      if (iid && (!producedBy[iid] || producedBy[iid].length === 0)) {
        const item = items[iid];
        if (!item?.isRoot && !simReportedOrphans.has(iid)) {
          issues.push({
            entityId: iid,
            entityName: item?.name || iid,
            entityType: 'Item',
            issueType: 'Economic Blocker',
            severity: 'Critical',
            details: `Orphaned Input: Required by recipe "${recipe.name || recipe.id}" but has no producing source.`,
          });
        }
      }
    }
  }

  for (const item of allItems) {
    const isProduced = producedBy[item.id];
    const isConsumed = consumedBy[item.id];
    if (isProduced && !isConsumed) {
      const finalTypesAndTags = ['consumable', 'treasure', 'food', 'drink', 'scroll', 'weapon', 'armor', 'tool', 'fuel', 'drop'];
      const itemTypeLower = (item.type || '').toLowerCase();
      const itemTagsLower = (item.tags || []).map((t) => t.toLowerCase());

      const hasFinalTypeOrTag =
        finalTypesAndTags.includes(itemTypeLower) ||
        itemTagsLower.some((t) => finalTypesAndTags.includes(t));

      if (!hasFinalTypeOrTag) {
        issues.push({
          entityId: item.id,
          entityName: item.name || item.id,
          entityType: 'Item',
          issueType: 'Economic Blocker',
          severity: 'Info',
          details: `Dead-End Material: Produced by tokens/recipes but not consumed downstream.`,
        });
      }
    }
  }

  for (const skill of SKILLS) {
    const skillTokens = allTokens.filter((t) => tokenSkill(t) === skill.id);
    if (skillTokens.length === 0) continue;

    const levels = skillTokens.map((t) => tokenLevel(t)).sort((a, b) => a - b);

    let prev = 1;
    for (const level of levels) {
      if (level - prev > 15) {
        issues.push({
          entityId: skill.id,
          entityName: skill.name,
          entityType: 'Skill',
          issueType: 'Pacing Gap',
          severity: 'Warning',
          details: `Progression Gap: No tokens available in "${skill.name}" between level ${prev} and ${level} (a ${level - prev} level gap).`,
        });
      }
      prev = level;
    }
  }

  const seen = new Set();
  return issues.filter((issue) => {
    const key = `${issue.entityId}:${issue.issueType}:${issue.details}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
