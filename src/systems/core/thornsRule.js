// Thorns written where it cannot work: off a status, or on a status where sources cannot add up

import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { KEYWORD, statementsOf } from '../effects/statements.js';
import { statusBlockOf, statusHasStrength } from '../effects/effectLibrary.js';

/**
 * Thorns lives only on a status (`LiveEffects.thornsOf` reads nothing else), so Status Immunity and
 * Status Stack Limit reach every source. Two things the content can get wrong:
 *
 * * a Provides Thorns on an effect that is no status: nobody carries it as Thorns, so it does
 *   nothing (refused);
 * * a Thorns status that does not stack: its stacks count its landings, so only the first source of
 *   a fight counts and armour and an elixir never add up (warned: a Thorns from one source alone is
 *   a choice).
 *
 * Pure: the caller hands in the effect library keyed by id. Output as the other rule modules':
 * `[{ entityType, entityId, entityName, field, message, severity? }]`.
 */
export function thornsFindings({ effects = {} } = {}) {
    const out = [];
    for (const [key, entry] of Object.entries(effects || {})) {
        const id = entry?.id || key;
        const name = entry?.name || id;
        const carries = statementsOf(entry).some(s => s?.keyword === KEYWORD.PROVIDES && !!getPaletteEntry(s.payload?.type)?.statusStrength);
        if (!carries) continue;
        if (!statusBlockOf(entry)) {
            out.push({
                entityType: 'Effect', entityId: id, entityName: name, field: 'statements',
                message: 'has a Thorns rule but is not a status, so nobody carries it as Thorns and it does nothing. Tick "This effect is a status" in the CMS, or give the Thorns status with an Applies rule instead.'
            });
        } else if (statusHasStrength(entry) && statusBlockOf(entry).stacks < 2) {
            out.push({
                entityType: 'Effect', entityId: id, entityName: name, field: 'status', severity: 'warning',
                message: 'is a Thorns status that does not stack, so only its first landing in a fight counts: armour and an elixir never add up. Raise "Stacks up to" in the CMS to the number of sources that should add (3).'
            });
        }
    }
    return out;
}
