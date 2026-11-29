import * as TileModifiers from './TileModifiers.js';
import { rollChance } from './CycleSavings.js';
import { getGlobalAggregator } from '../effects/GuildModifiers.js';
import { EFFECT_TYPES } from '../effects/constants.js';
import { rareTableOf, hasMasteryFinds, pickRareEntry, rareEntryShare, rarestEntry } from '../../config/registries/rareTables.js';
import * as BoardState from './BoardState.js';
import { masteryLevelOfToken } from '../progression/masteryLevels.js';

/**
 * A Token's rare drop table rolled at the end of a cycle (`BoardRunner.completeCycle`) or a kill
 * (`LootSystem`), after its own lines: one roll at the table's chance widened by Lucky, and on a hit
 * one entry picked by weight. The caller lands the entry as it lands any line (Yield, Double Loot,
 * Double Item), and never asks on a failed cycle.
 *
 * A mastery find (an entry with a `masteryLevel`) is in the table only once the guild's mastery of
 * the Token's kind has reached its level (`rareTables.rareTableOf`); the level is read only for a
 * table that has one.
 *
 * ⚠️ The bench's work check pins the `Math.random` stream. A Token with no table makes no draw at
 * all (nor does Lucky); with one, the roll draws once and a hit draws once more for the pick, unless
 * the table holds one entry. A table whose every entry is a mastery find not yet open is no table.
 */

/**
 * The mastery level `block`'s table opens at Token `instanceId`: its kind's, read only when the
 * table has a mastery find (1 otherwise, which opens none).
 */
export function openLevelAt(instanceId, block) {
    if (!hasMasteryFinds(block)) return 1;
    const instance = instanceId ? BoardState.getTokenById(instanceId) : null;
    return instance ? masteryLevelOfToken(instance) : 1;
}

/** `block`'s rare table as open at Token `instanceId` ({@link openLevelAt}). */
export function tableAt(instanceId, block) {
    return rareTableOf(block, openLevelAt(instanceId, block));
}

const clampChance = (n) => Math.max(0, Math.min(100, Number(n) || 0));

/**
 * The chance (percent) `table` rolls at Token `instanceId` once Lucky has widened it: the table's
 * own chance as the base, through the Token's neighbours, the guild's stars and its hero, narrowed
 * to `skill`. With no Token (a kill banked off the mat), the guild's stars alone. 0 with no table.
 * Draws nothing.
 */
export function luckyChance(instanceId, table, skill) {
    if (!table) return 0;
    const resolved = instanceId
        ? TileModifiers.resolveAxis(instanceId, EFFECT_TYPES.LUCKY, table.chance, skill)
        : getGlobalAggregator().resolveAxis(EFFECT_TYPES.LUCKY, table.chance, skill);
    return clampChance(resolved);
}

/**
 * Token type `def`'s rare table at Token `instanceId`: the chance it rolls now, with Lucky, or null
 * for a Token with no table. Draws nothing.
 */
export function rareChanceAt(instanceId, def, skill) {
    const table = tableAt(instanceId, def);
    return table ? luckyChance(instanceId, table, skill) : null;
}

/**
 * Roll Token type `def`'s rare table at Token `instanceId`: `{ entry, chance }` on a hit (`chance`:
 * the percent this entry drops a cycle, Lucky counted), else null. No table, no draw.
 */
export function rollRareTable(instanceId, def, skill, random = Math.random) {
    const table = tableAt(instanceId, def);
    if (!table) return null;
    const chance = luckyChance(instanceId, table, skill);
    if (!rollChance(chance, random)) return null;
    const entry = pickRareEntry(table, random);
    return entry ? { entry, chance: chance * rareEntryShare(table, entry) } : null;
}

/**
 * Token type `def`'s rarest find at Token `instanceId`, for certain (Fortune): `{ entry, chance }` as
 * {@link rollRareTable} answers a hit, `chance` the entry's usual chance a cycle. Null with no table.
 * Draws nothing: the table is not rolled.
 */
export function sureFind(instanceId, def, skill) {
    const table = tableAt(instanceId, def);
    const entry = rarestEntry(table);
    return entry ? { entry, chance: luckyChance(instanceId, table, skill) * rareEntryShare(table, entry) } : null;
}
