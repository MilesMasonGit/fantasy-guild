import { describe, it, expect } from 'vitest';
import { getTokenType, getAllTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { fieldOf } from '../config/registries/tokenConstants.js';
import { fieldsToFarmland } from '../systems/core/fieldsToFarmland.js';
import { bankedSaves } from './fixtures/saveBank.js';

/**
 * The old-Field carry-over (`fieldsToFarmland.js`) on the shipped content and the banked saves, read
 * from the content so it holds before and after the content makes Fields Farmland's work: while the
 * content has Fields it changes no save at all, and once it has none no Token of a banked save is
 * left holding no charge count on a type that has charges (an old Field station's copy, which would
 * never run out).
 */

const saves = bankedSaves().map(s => ({ ...s, state: JSON.parse(s.text).state }));
const contentHasFields = Object.values(getAllTokenTypes()).some(def => fieldOf(def));

/** Every Token on every mat of a saved state. */
function tokensOf(state) {
    const boards = [state?.board, ...Object.values(state?.atlas?.regions || {}).map(r => r?.board)];
    return boards.flatMap(b => Object.values(b?.tokens || {}));
}

describe('old Fields in the banked saves, by the content in force', () => {
    it('has saves to read', () => {
        expect(saves.length).toBeGreaterThan(0);
    });

    it.each(saves.map(s => [`${s.version} ${s.name}`, s]))('%s: nothing to carry while Fields are Fields; otherwise no Token is left endless', (_, { state }) => {
        const out = fieldsToFarmland(state);
        if (contentHasFields) {
            expect(out).toBe(state);
            return;
        }
        for (const t of tokensOf(out)) {
            const def = getTokenType(t.typeId);
            if (!def || tokenStartingUses(t.typeId) == null) continue;
            expect(t.usesRemaining, `${t.id} (${t.typeId})`).not.toBeNull();
            expect(t.usesRemaining, `${t.id} (${t.typeId})`).not.toBeUndefined();
        }
        for (const t of tokensOf(out)) expect(t.field, `${t.id} (${t.typeId})`).toBeUndefined();
    });
});
