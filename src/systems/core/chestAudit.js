// the boot audit's step for Treasure Chests

import { ITEMS } from '../../config/registries/itemRegistry.js';
import { isSkillId } from '../../config/registries/skillRegistry.js';
import { chestFindings } from '../../config/registries/chestTables.js';

/**
 * A chest with no table, naming no skill or an item that does not exist, or a second chest for one
 * skill (`chestTables.chestFindings`, shared with the CMS's ledger and pack check), in the boot
 * audit's `{ where, what }` lines.
 */
export function auditChests(out) {
    for (const f of chestFindings({ items: ITEMS, isSkill: isSkillId })) {
        out.push({ where: `${f.entityType} "${f.entityId}"`, what: f.message });
    }
}
