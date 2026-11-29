import { saveAs } from 'file-saver';
import { useEntityStore } from '../stores/useEntityStore';
import { useGlobalStore } from '../stores/useGlobalStore';
import { syncFiles } from './recipeSync';
import { PLAN_SYNC_KEY } from './planFile';
import { RENAMES_SYNC_KEY } from './renames';
import { diskRevision, saveWorkspaceNow } from './diskWorkspace';

/** Workspace save, load, and one-way game data sync. */

/** The collections a workspace file carries. One place, so save and load agree. */
export function snapshot(state) {
  return {
    items: state.items,
    tokens: state.tokens,
    effects: state.effects,
    recipePools: state.recipePools,
    starterCamp: state.starterCamp,
    skillPerks: state.skillPerks,
    hallConstellations: state.hallConstellations,
    hallStars: state.hallStars,
    world: state.world ?? null,
    events: state.events ?? null,
    masteryLadder: state.masteryLadder ?? null,
    renames: state.renames ?? null,
    planSettings: state.planSettings,
  };
}

/** Download the whole workspace as a dated JSON file. */
export function exportWorkspace() {
  const blob = new Blob([JSON.stringify(snapshot(useEntityStore.getState()), null, 2)], {
    type: 'application/json',
  });
  saveAs(blob, `cms-workspace-${new Date().toISOString().slice(0, 10)}.json`);
}

/**
 * Read a workspace JSON file and replace the current workspace with it.
 * ⚠️ Replaces rather than merges: `hydrate` overwrites every collection, so loading a backup discards unsaved work.
 */
export async function importWorkspace(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        useEntityStore.getState().hydrate(JSON.parse(e.target.result));
        resolve();
      } catch {
        reject(new Error('Failed to parse backup file. Invalid JSON.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read file.'));
    reader.readAsText(file);
  });
}

/** Replace the workspace with what the game's `data/` files hold (Backups → Restore from Game). */
export async function restoreFromGame() {
  const res = await fetch('/api/load-game-data');
  if (!res.ok) throw new Error('Failed to load game data');
  useEntityStore.getState().hydrate(await res.json());
}

/**
 * Send files built by `syncFiles` to `data/`, and the plan beside them to `cms/plan/`. A 409 with `needsConfirm` is an answer, not an error: the Sync would remove content and wrote nothing.
 * Any other refusal (a stale tab, the project off `main`) throws an error marked `refused`, its message the server's own words.
 * ⚠️ The plan rides apart (`plan`), never among `data/`'s files: Planned stubs never reach `data/`.
 */
export async function sendSync(files, { confirmRemovals = false } = {}) {
  const { [PLAN_SYNC_KEY]: plan, [RENAMES_SYNC_KEY]: renames, ...gameFiles } = files || {};
  // The revision this tab's workspace came from: the server refuses a Sync from a copy the disk has moved past.
  const baseRevision = diskRevision();
  const response = await fetch('/api/sync-game-data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files: gameFiles, ...(plan ? { plan } : {}), ...(renames ? { renames } : {}), confirmRemovals, ...(baseRevision !== null ? { baseRevision } : {}) }),
  });

  if (response.status === 409) {
    const body = await response.json().catch(() => null);
    if (body?.needsConfirm) return { needsConfirm: true, diff: body.diff, files };
    const refusal = new Error(body?.error || 'The Sync was refused');
    refusal.refused = true;
    throw refusal;
  }
  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: 'Unknown sync error' }));
    throw new Error(err.error || 'Failed to sync game data');
  }

  const result = await response.json();
  // The renames are the data's now: the record starts again from the ids this Sync wrote.
  if (renames) useEntityStore.getState().settleSyncedRenames(renames);
  return result;
}

/**
 * One-way full-file sync to the project `data/` directory: runs the economy recalculation, then writes `data/items.json`, `tokens.json`, `tokenRecipes.json` and `effects.json` from its output, `starterCamp.json` when the workspace holds a Starter Camp, `skillPerks.json` when it holds perk tables, `hallStars.json` when it holds a Guild Hall sky, and `world.json` when it holds world tables.
 * ⚠️ Sync writes from the STORE, never from `data/`: a browser that has never loaded a workspace backup syncs whatever it holds, so it can overwrite `data/` with older content. The server therefore refuses a Sync that would remove anything until it is resent with `confirmRemovals`.
 * @returns {Promise<{ success: boolean, filesWritten: Array<string> } | { needsConfirm: true, diff: object, files: object }>}
 */
export async function syncToGame() {
  const state = useEntityStore.getState();
  const globals = useGlobalStore.getState();

  // Run full economy recalculation before sync so output is 100% consistent
  const balanced = state.recalculateEconomy(globals);
  // Edits still waiting for their second go to the disk first, so the revision sent is this tab's latest.
  await saveWorkspaceNow();

  return sendSync(syncFiles(balanced));
}
