// the Atlas ground's eye-check scene: places settled outward along one line, each landing on the ground the map already showed
// ⚠️ QA BUILDS ONLY, and temporary: wired to a QA panel button for the owner's look, then deleted with its test.

import * as World from '../../systems/world/World.js';
import { DIRECTIONS, cellId } from '../../systems/world/hex.js';
import { STRICT_RINGS } from '../../config/worldTablesShape.js';
import { GuildUpgradeManager } from '../../systems/progression/GuildUpgradeManager.js';
import { InventoryManager } from '../../systems/inventory/InventoryManager.js';
import { getCoins, addCoins } from '../../systems/inventory/Coins.js';
import { SaveManager } from '../../systems/core/SaveManager.js';

/** The line the places are settled along: from the Hall straight out its first side. */
const SIDE = DIRECTIONS[0];
const onLine = (n) => cellId(SIDE.q * n, SIDE.r * n);

/** Lights the ring stars of rings 2 to `upTo` the guild lacks, each star's price put in the Bank and bought as in the Hall. */
function lightRingStars(upTo) {
    for (let ring = 2; ring <= upTo; ring++) {
        const lock = World.ringLockOf({ ring });
        if (!lock) continue;
        const star = lock.stars[0];
        for (const { itemId, quantity } of GuildUpgradeManager.getRanksCost(star.id, 1) || []) InventoryManager.addItem(itemId, quantity);
        const coins = GuildUpgradeManager.getRanksCoins(star.id, 1);
        if (coins > getCoins()) addCoins(coins - getCoins());
        const bought = GuildUpgradeManager.purchase(star.id);
        if (!bought.success) return `Could not light ${star.name}: ${bought.error}`;
    }
    return null;
}

/**
 * Settles for free, without asking a price, the next place out along one straight line from the
 * Hall: the first press settles the line out to the first ring past the strict rings, each press
 * after it one ring further, to the world's edge. The ring stars it needs are lit (rings out to one
 * past the place, so the places beside it come into sight), the guild stays where it is, and the
 * game is saved once. Each new place lands on the ground the Atlas showed there before the press.
 * ⚠️ Changes the game, like Spawn Party.
 *
 * @returns {{ok: boolean, error?: string, settled?: string[], ring?: number, cell?: string}}
 */
export function settleNextPlaceOut() {
    const world = World.currentWorld();
    if (!world) return { ok: false, error: 'This game has no world map' };
    let next = 1;
    while (next <= world.rings && World.regionIdOfCell(onLine(next))) next++;
    if (next > world.rings) return { ok: false, error: `Every place on the line is settled, out to ring ${world.rings}` };
    const last = Math.max(next, Math.min(STRICT_RINGS + 1, world.rings));
    const unlit = lightRingStars(Math.min(world.rings, last + 1));
    if (unlit) return { ok: false, error: unlit };
    const settled = [];
    for (let n = next; n <= last; n++) {
        const id = onLine(n);
        if (World.regionIdOfCell(id)) continue;
        // Each place written brings the next one out into sight, so the world holds it.
        World.growWorld(world);
        const cell = world.cells.find(c => c.id === id);
        const written = cell ? World.writePlace(cell, { cellId: id, save: false }) : null;
        if (!written?.success) return { ok: false, error: `Could not settle ${id}` };
        settled.push(written.region.flavourName);
    }
    if (SaveManager.getCurrentSlot() !== null) SaveManager.save(false);
    return { ok: true, settled, ring: last, cell: onLine(last) };
}
