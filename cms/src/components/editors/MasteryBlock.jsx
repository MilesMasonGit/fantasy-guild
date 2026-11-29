import { Field } from '../shared/EditorLayout';
import { laboratoryOf } from '../../utils/constants';

/**
 * Science's blocks. The game's readers are `src/config/registries/mastery.js`; the audit's words are
 * `src/systems/core/masteryRule.js`.
 *
 * - `MasteryTrack`: an old per-kind mastery track (`mastery: { ranks }`) on a node's Token type or a
 *   crop's recipe, which the game no longer reads: every kind climbs the one Mastery Ladder (its own
 *   page). Shown only while a Token or recipe still holds one, so it can be removed.
 * - `LaboratoryBlock`: a Laboratory's reach in node levels (`laboratory: { maxLevel }`).
 */

/** An old track, retired: what it was, and where mastery is written now. */
export function MasteryTrack({ block, kind = 'Token' }) {
  const ranks = Array.isArray(block?.ranks) ? block.ranks.length : 0;
  return (
    <div data-field="mastery" data-mastery-retired className="space-y-1">
      <p className="text-[11px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
        A mastery track of this {kind === 'Recipe' ? 'crop' : 'node'} ({ranks} {ranks === 1 ? 'rank' : 'ranks'}), which the game no
        longer reads: every kind of node and enemy now climbs the one Mastery Ladder, on its own page. Remove this block.
      </p>
    </div>
  );
}

/** A Laboratory: the highest node level it studies. */
export function LaboratoryBlock({ block, onChange }) {
  const { maxLevel } = laboratoryOf({ laboratory: block });
  return (
    <div data-field="laboratory" className="space-y-2">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Studies nodes up to level">
          <input
            type="number" aria-label="Studies nodes up to level" min={1} max={99} step={1}
            value={maxLevel ?? ''} placeholder="any"
            onChange={(e) => {
              const n = Math.floor(Number(e.target.value));
              onChange({ ...(block || {}), maxLevel: n >= 1 ? n : undefined });
            }}
            className="w-full"
          />
        </Field>
      </div>
      <p className="text-[10px] text-gray-600 leading-relaxed" data-field="laboratory-note">
        A Laboratory runs no recipe. It works as a Science station (Works as Science, kind Laboratory); the player picks,
        on its card, one node in its reach to study. Each cycle its Science hero wears the node as gathering does and gives
        mastery XP to the node&apos;s kind; the hero needs the node&apos;s gathering level in Science. A variant with a
        higher level here studies higher nodes; Speed and XP effects on it work as on any building, and a University
        (a support with Speed for Science) speeds it.
      </p>
    </div>
  );
}
