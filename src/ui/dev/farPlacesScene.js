// the eye-check scene for the world past ring 3: the ring stars lit and a path of places settled for free out to ring 4
// ⚠️ QA BUILDS ONLY, and temporary: wired to a QA panel button for the owner's look, then deleted.

import * as World from '../../systems/world/World.js';
import { DIRECTIONS, cellId } from '../../systems/world/hex.js';
import { STRICT_RINGS } from '../../config/worldTablesShape.js';
import { GuildUpgradeManager } from '../../systems/progression/GuildUpgradeManager.js';
import { InventoryManager } from '../../systems/inventory/InventoryManager.js';
import { getCoins, addCoins } from '../../systems/inventory/Coins.js';
import { SaveManager } from '../../systems/core/SaveManager.js';

/** The ring the path reaches: the first past the strict rings. */
const FAR_RING = STRICT_RINGS + 1;

/**
 * Lights the ring stars of rings 2 to {@link FAR_RING} + 1 the guild lacks (each star's price put
 * in the Bank and bought as in the Hall), then settles for free, without asking a price, a straight
 * path of places from the Hall out to one ring-{@link FAR_RING} place, along the first side whose
 * ring-{@link FAR_RING} place is not settled yet, and saves once. The guild stays where it is. On
 * the World Map, rings 1 to 3 show whole and past them only that place and the places beside it,
 * in rings 4 and 5. ⚠️ Changes the game, like Spawn Party.
 *
 * @returns {{ok: boolean, error?: string, stars?: number, settled?: string[], far?: string}}
 */
export function setUpFarPlacesScene() {
    const world = World.currentWorld();
    if (!world) return { ok: false, error: 'This game has no world map' };
    if (world.rings < FAR_RING) return { ok: false, error: `This world has no ring ${FAR_RING}` };
    let stars = 0;
    for (let ring = 2; ring <= Math.min(world.rings, FAR_RING + 1); ring++) {
        const lock = World.ringLockOf({ ring });
        if (!lock) continue;
        const id = lock.stars[0].id;
        for (const { itemId, quantity } of GuildUpgradeManager.getRanksCost(id, 1) || []) InventoryManager.addItem(itemId, quantity);
        const coins = GuildUpgradeManager.getRanksCoins(id, 1);
        if (coins > getCoins()) addCoins(coins - getCoins());
        const bought = GuildUpgradeManager.purchase(id);
        if (!bought.success) return { ok: false, error: `Could not light ${lock.stars[0].name}: ${bought.error}` };
        stars++;
    }
    const side = DIRECTIONS.find(d => !World.regionIdOfCell(cellId(d.q * FAR_RING, d.r * FAR_RING)));
    if (!side) return { ok: false, error: `Every ring-${FAR_RING} corner is settled already` };
    const settled = [];
    for (let n = 1; n <= FAR_RING; n++) {
        const id = cellId(side.q * n, side.r * n);
        if (World.regionIdOfCell(id)) continue;
        // Each place written brings the next one out into sight, so the world holds it.
        World.growWorld(world);
        const cell = world.cells.find(c => c.id === id);
        const written = cell ? World.writePlace(cell, { cellId: id, save: false }) : null;
        if (!written?.success) return { ok: false, error: `Could not settle ${id}` };
        settled.push(written.region.flavourName);
    }
    if (SaveManager.getCurrentSlot() !== null) SaveManager.save(false);
    return { ok: true, stars, settled, far: cellId(side.q * FAR_RING, side.r * FAR_RING) };
}
