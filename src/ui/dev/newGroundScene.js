// the eye-check scene for the new ground: three places of each kind and one wild odd layout settled for free, to travel to
// ⚠️ QA BUILDS ONLY, and temporary: wired to a QA panel button for the owner's look, then deleted.

import * as World from '../../systems/world/World.js';
import { worldTables } from '../../config/registries/worldTablesRegistry.js';
import { SaveManager } from '../../systems/core/SaveManager.js';

/** Places of each kind the scene settles. */
const PER_KIND = 3;

/**
 * Settles, without asking a price, the first {@link PER_KIND} places of each kind of place in the strict rings that
 * are not settled yet (nearest the Hall first), and the first wild place with an odd layout, then saves once. The
 * guild stays where it is: each place is travelled to from the Atlas or the World Map, where its dials can be
 * compared with its ground. ⚠️ Changes the game, like Spawn Party.
 *
 * @returns {{ok: boolean, error?: string, settled?: {kind: string, name: string, regionId: string}[]}}
 */
export function setUpNewGroundScene() {
    const world = World.currentWorld();
    if (!world) return { ok: false, error: 'This game has no world map' };
    const tables = worldTables();
    const open = (cell) => !World.regionIdOfCell(cell.id);
    const strict = world.cells.filter(c => c.ring >= 1 && !c.wild && open(c)).sort((a, b) => a.ring - b.ring);
    const picks = [];
    for (const kit of tables.kits) picks.push(...strict.filter(c => c.kit === kit.id).slice(0, PER_KIND));
    // Past the strict rings the world holds only the places in sight: the odd one is found in the
    // whole world and made in this one.
    const far = World.previewWorld(world.seed).cells.find(c => c.extreme?.kind === 'layout' && open(c));
    if (far) World.ensureCells([far.id], world);
    const odd = far ? world.cells.find(c => c.id === far.id && c.extreme?.kind === 'layout') : null;
    if (odd) picks.push(odd);
    const settled = [];
    for (const cell of picks) {
        const written = World.writePlace(cell, { cellId: cell.id, save: false });
        if (written.success) settled.push({ kind: World.cellName(cell, tables), name: written.region.flavourName, regionId: written.region.id });
    }
    if (settled.length && SaveManager.getCurrentSlot() !== null) SaveManager.save(false);
    return settled.length ? { ok: true, settled } : { ok: false, error: 'No place left to settle' };
}
