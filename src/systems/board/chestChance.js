// the chance a finished cycle drops its skill's Treasure Chest (a leaf module)

/**
 * The chance (percent) hero `heroId` finishing a cycle in `skill` at Token `instanceId` drops that
 * skill's Treasure Chest. Draws nothing.
 *
 * ⚠️ The Token is passed because a scroll's effect is read against the hero's current target: a
 * null Token reads none. 0 for every hero until the Treasure find special exists (a scroll
 * effect); the bench's work check relies on a chance of 0 drawing nothing and adding nothing
 * (`TreasureChests.rollChestDrop`).
 */
export function chestChanceOf(heroId, skill, instanceId) {
    void heroId;
    void skill;
    void instanceId;
    return 0;
}
