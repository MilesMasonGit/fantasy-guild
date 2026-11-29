import { MASTERY_LADDER_FILE, normaliseMasteryLadder, masteryLadderOf } from '../../../src/config/registries/mastery.js';
import { normaliseScale } from '../../../src/systems/effects/effectLibrary.js';

/**
 * The Mastery Ladder in the workspace: one record (`masteryLadder`), `{ curve: { firstLevelXp,
 * stepPct, xpPerStudy }, ladder: [{ level, effectId, scale }] }`, the shape `src/config/registries/mastery.js`
 * reads, kept as authored (blank rows are the author's work in progress). Sync writes it to
 * `data/masteryLadder.json`, its blank rows left out; every kind of node and enemy climbs it.
 *
 * ⚠️ Null means this workspace never held a ladder: Sync then leaves `data/masteryLadder.json` alone
 * (or absent), as it does the world tables. A ladder arrives by change pack (`kind: "masteryLadder"`,
 * id `masteryLadder`) or from the Mastery Ladder page.
 */

export const MASTERY_FILE = MASTERY_LADDER_FILE;

/** The one id a ladder entry has in a change pack. */
export const MASTERY_LADDER_ID = 'masteryLadder';

const isPlainObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

function cleanRow(row) {
  const level = Math.round(Number(row?.level));
  return {
    level: Number.isFinite(level) ? level : 1,
    effectId: typeof row?.effectId === 'string' ? row.effectId : '',
    scale: normaliseScale(row?.scale ?? 1),
  };
}

/** The workspace's record from a backup, a pack or the file's contents, or null when there is none. */
export function workspaceMasteryFrom(raw) {
  if (!isPlainObject(raw)) return null;
  return {
    curve: isPlainObject(raw.curve) ? { ...raw.curve } : {},
    ladder: (Array.isArray(raw.ladder) ? raw.ladder : []).map(cleanRow),
  };
}

/** Whether the workspace holds a ladder to write. */
export function holdsMastery(workspace) {
  return isPlainObject(workspace?.masteryLadder);
}

/** What Sync writes into `data/`: the curve as authored and the working steps only, in level order. */
export function masteryFile(workspace) {
  const record = workspace.masteryLadder;
  const curve = isPlainObject(record?.curve) ? record.curve : {};
  const out = {};
  if (curve.firstLevelXp != null && curve.firstLevelXp !== '') out.firstLevelXp = Number(curve.firstLevelXp);
  if (curve.stepPct != null && curve.stepPct !== '') out.stepPct = Number(curve.stepPct);
  if (curve.xpPerStudy != null && curve.xpPerStudy !== '') out.xpPerStudy = Number(curve.xpPerStudy);
  return { curve: out, ladder: masteryLadderOf(record).map((step) => ({ ...step })) };
}

/** The steps a file holds, keyed `level:effect`, for the Sync guard. */
export function keyedMastery(file) {
  const out = new Map();
  if (!isPlainObject(file)) return out;
  for (const step of normaliseMasteryLadder(file).ladder) out.set(`${step.level}:${step.effectId}`, `level ${step.level}`);
  return out;
}

/** The record with step `index` set to `row` (-1 adds it). Starts a ladder when there is none. */
export function withMasteryStep(record, index, row) {
  const base = workspaceMasteryFrom(record) || { curve: {}, ladder: [] };
  const rows = [...base.ladder];
  const clean = cleanRow(row);
  if (index >= 0 && index < rows.length) rows[index] = clean;
  else rows.push(clean);
  return { ...base, ladder: rows };
}

/** The record without step `index`. */
export function withoutMasteryStep(record, index) {
  const base = workspaceMasteryFrom(record) || { curve: {}, ladder: [] };
  return { ...base, ladder: base.ladder.filter((_, i) => i !== index) };
}

/** The record with its curve's numbers patched (`{ firstLevelXp?, stepPct?, xpPerStudy? }`). Starts a ladder when there is none. */
export function withMasteryCurve(record, patch) {
  const base = workspaceMasteryFrom(record) || { curve: {}, ladder: [] };
  return { ...base, curve: { ...base.curve, ...patch } };
}

/** Which ladder steps name an effect, as `{ id, name }` rows for the effect editor's used-by list. */
export function masteryUsersOf(effectId, record) {
  return (Array.isArray(record?.ladder) ? record.ladder : [])
    .filter((row) => row?.effectId === effectId)
    .map((row) => ({ id: `masteryLadder:${row.level}`, name: `Mastery Ladder, level ${row.level}` }));
}
