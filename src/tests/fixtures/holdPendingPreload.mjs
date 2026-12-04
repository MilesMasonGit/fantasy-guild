// For a test that runs a tool in its own Node process (`node --import <this> tool.mjs`): holds the
// palette rows named in FG_HOLD_PENDING (comma-separated types) pending in that process, as the
// test's own `heldPending` does in its process, so a pending row can still be shown refused once
// every row is live.
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';

for (const type of String(process.env.FG_HOLD_PENDING || '').split(',').map(s => s.trim()).filter(Boolean)) {
    const entry = getPaletteEntry(type);
    if (!entry) throw new Error(`holdPendingPreload: no palette row ${type}`);
    entry.pending = true;
}
