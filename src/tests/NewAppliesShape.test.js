import { describe, it, expect } from 'vitest';
import { KEYWORD, makeStatement, blankPayload } from '../systems/effects/statements.js';
import { migrateStatement } from '../systems/effects/effectMigration.js';

/**
 * A new Applies rule (the CMS's Add rule calls `makeStatement`) is born in today's shape: no retired
 * `payload.target` flag, so the load-time migration has nothing to strip and the content audit's
 * leftover-flag finding never names a rule the CMS just made.
 */

describe('a new Applies rule needs no migrating', () => {
    it('its blank payload carries no target flag', () => {
        expect(blankPayload(KEYWORD.APPLIES)).not.toHaveProperty('target');
        expect(blankPayload(KEYWORD.APPLIES)).toEqual({ effectId: '', scale: 1, chance: 100 });
    });

    it('the migration returns a new Applies rule as it is, the same object', () => {
        const statement = makeStatement(KEYWORD.APPLIES);
        expect(migrateStatement(statement)).toBe(statement);
    });

    it('every keyword\'s new rule is already in today\'s shape', () => {
        for (const keyword of Object.values(KEYWORD)) {
            const statement = makeStatement(keyword);
            expect(migrateStatement(statement), keyword).toBe(statement);
        }
    });
});
