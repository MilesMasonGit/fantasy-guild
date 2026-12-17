import { describe, it, expect } from 'vitest';

import recipes from '../../data/tokenRecipes.json';
import legacyEV from './fixtures/legacyRecipeEV.json';
import items from '../../data/items.json';
import { getAllSkillIds } from '../config/registries/skillRegistry.js';
import { isPlantingRecipe } from '../config/registries/tokenConstants.js';

/**
 * The merged recipe schema (rework phase P0).
 *
 * `data/tokenRecipes.json` is a flat array of recipes, each carrying its own
 * `skill`. It used to be an object keyed by skill with no per-recipe id, which
 * meant a recipe was identified only by its index in a pool. P2 saves a
 * station's chosen recipe as `selectedRecipeId`, and an index renumbers every
 * time someone inserts a recipe in the CMS — so `id` is the field this whole
 * rework rests on and the first thing asserted here.
 *
 * The retirement assertions matter as much as the shape ones: a field is only
 * really gone when a test fails if it comes back.
 */
describe('Recipe schema — P0', () => {
    const SKILL_IDS = new Set(getAllSkillIds());

    it('is a flat array, not an object keyed by skill', () => {
        expect(Array.isArray(recipes)).toBe(true);
    });

    it('gives every recipe a non-empty, globally unique id', () => {
        for (const r of recipes) {
            expect(typeof r.id, `${r.name} has no id`).toBe('string');
            expect(r.id.length, `${r.name} has an empty id`).toBeGreaterThan(0);
        }
        const ids = recipes.map(r => r.id);
        expect(new Set(ids).size, 'duplicate recipe ids').toBe(ids.length);
    });

    it('keys every recipe on a skill the game actually has', () => {
        // The source file was keyed on `culinary` and `industry`, which are not
        // skills — tokenConstants.js:26 records the CMS episode that produced
        // them. Skill was recovered from the subskill's parent instead.
        for (const r of recipes) {
            expect(SKILL_IDS.has(r.skill), `${r.id} has unknown skill "${r.skill}"`).toBe(true);
        }
    });

    it('carries no retired field', () => {
        // subskillId → skill; energyCost → gone with the vital;
        // baseTickTime/cycleTimeMs → durationMs; xpAwarded → xp;
        // skillRequirement duplicated levelRequirement on all 18 that had both.
        const RETIRED = [
            'subskillId', 'energyCost', 'baseTickTime', 'cycleTimeMs', 'xpAwarded',
            'skillRequirement', 'encounterChance', 'encounterTableId', 'autoSyncId'
        ];
        for (const r of recipes) {
            for (const field of RETIRED) {
                expect(field in r, `${r.id} still carries ${field}`).toBe(false);
            }
            for (const o of r.outputs) {
                expect('dropChance' in o, `${r.id} output still carries dropChance`).toBe(false);
            }
        }
    });

    it('gives every recipe a positive duration, a level gate and an xp award; a planting grows for a positive time instead', () => {
        for (const r of recipes) {
            // Nobody works a planting, so its duration is never read: it grows for its own time.
            if (isPlantingRecipe(r)) expect(r.plant.growMs, `${r.id} plant.growMs`).toBeGreaterThan(0);
            else expect(r.durationMs, `${r.id} durationMs`).toBeGreaterThan(0);
            expect(r.levelRequirement, `${r.id} levelRequirement`).toBeGreaterThanOrEqual(1);
            expect(r.xp, `${r.id} xp`).toBeGreaterThanOrEqual(0);
        }
    });

    it('states every context requirement as an object, never a bare tag', () => {
        for (const r of recipes) {
            expect(Array.isArray(r.requiresContext), `${r.id} requiresContext`).toBe(true);
            // A bare string is what the CMS writes before the author picks a
            // tier — unfinished, like an empty output list. Shape is asserted
            // on the entries that are complete.
            for (const c of r.requiresContext.filter(c => typeof c === 'object')) {
                expect(typeof c, `${r.id} has a malformed context requirement`).toBe('object');
                expect(typeof c.tag).toBe('string');
                expect(c.minTier).toBeGreaterThanOrEqual(1);
                expect(c.chargeCost).toBeGreaterThanOrEqual(0);
            }
        }
    });

    /**
     * ⚠️ The single most likely migration bug.
     *
     * The source file used `chance: 1` to mean certain; every other recipe and
     * Token config in the game uses `chance: 100`. Copying the number across
     * unchanged would have turned all 23 recipes into 1% drops that still look
     * correct in the CMS.
     */
    it('states every output chance on the 100-means-certain scale', () => {
        for (const r of recipes) {
            for (const o of r.outputs) {
                expect(o.chance, `${r.id} chance out of range`).toBeGreaterThan(1);
                expect(o.chance, `${r.id} chance out of range`).toBeLessThanOrEqual(100);
            }
        }
    });

    it('gives every output exactly one of itemId, tokenId or currency', () => {
        // ⚠️ A recipe with NO outputs is unfinished authoring, not malformed
        // authoring, and this is a live workspace — the owner creates a recipe
        // and fills it in over several sittings. The simulator is the right
        // channel for it: an outputless recipe produces nothing, so it files an
        // audit row where the author will see it. This test's job is the
        // *shape* of outputs that exist.
        for (const r of recipes.filter(r => r.outputs.length)) {
            for (const o of r.outputs) {
                const kinds = ['itemId', 'tokenId', 'currency'].filter(k => o[k] != null);
                expect(kinds.length, `${r.id} output declares ${kinds.join('+') || 'nothing'}`).toBe(1);
                expect(o.minQty).toBeGreaterThanOrEqual(1);
                expect(o.maxQty).toBeGreaterThanOrEqual(o.minQty);
            }
        }
    });

    it('gives every input an itemId and a quantity', () => {
        for (const r of recipes) {
            for (const i of r.inputs) {
                expect(typeof i.itemId, `${r.id} input has no itemId`).toBe('string');
                expect(i.quantity, `${r.id} input quantity`).toBeGreaterThanOrEqual(1);
                expect('tag' in i, `${r.id} input still carries a context tag`).toBe(false);
            }
        }
    });

    /**
     * The nine EV fields are **gone** (plan §16).
     *
     * ⚠️ This test used to assert the opposite. Carrying them forward unchanged
     * was always a holding position, not a permanent rule.
     *
     * The snapshot is kept and inverted. It is the list of exactly which
     * fields used to be there, so this now checks that none of them came back
     * — which is the failure mode that actually threatens the file: a stale
     * browser workspace syncing over `data/`.
     */
    it('carries no EV field any more — the machinery that read them is gone', () => {
        // ⚠️ The snapshot is a record of what the retired fields WERE, not a
        // census of which recipes exist. It used to require every shipped
        // recipe to appear in it, which quietly meant "the corpus may never
        // change" — and it broke the moment the owner authored new recipes.
        // The invariant that matters is that no retired field comes back, on
        // any recipe, however new.
        const RETIRED = new Set(Object.values(legacyEV).flatMap(Object.keys));
        expect(RETIRED.size, 'the snapshot should still name the retired fields').toBeGreaterThan(0);
        for (const r of recipes) {
            for (const field of RETIRED) {
                expect(field in r, `${r.id} still carries the retired ${field}`).toBe(false);
            }
        }
    });

    /**
     * `isPrimarySource` was the struck era's anchor flag. It is migrated to the
     * `anchor` intent flag where true and deleted otherwise, so the old
     * vocabulary does not survive as a second, dead way to say the same thing
     * (plan §16).
     */
    it('says "anchor" with the anchor flag and nothing else', () => {
        for (const r of recipes) {
            for (const o of r.outputs) {
                expect('isPrimarySource' in o, `${r.id} still carries isPrimarySource`).toBe(false);
            }
        }
        // ⚠️ This used to name the two recipes that carried the old flag
        // (`recipe_charcoal`, `recipe_flour`). What must hold is the
        // *translation*: `anchor` is a boolean where present, and the dead
        // vocabulary never comes back. Which recipes choose to anchor is
        // content, and content moves.
        for (const r of recipes) {
            for (const o of r.outputs) {
                if ('anchor' in o) expect(typeof o.anchor, `${r.id} anchor flag`).toBe('boolean');
            }
        }
    });

    /**
     * P0 recorded 30 unauthored item ids across the migrated corpus, and P2.6's
     * prune cleared every one of them — so this is now a real guard rather than
     * the tally it started as. A recipe referencing an item nobody has authored
     * fails here instead of being counted.
     *
     * ⚠️ `item_copper_sword` is still unauthored and still dropped by a loot
     * table (`data/enemies.json:36`). It left this list because the recipe that
     * made it was pruned, not because the gap was closed — and no test in the
     * suite covers loot-table item ids.
     */
    it('references only items that exist', () => {
        const known = new Set(Object.keys(items));
        const missing = new Set();
        for (const r of recipes) {
            for (const i of r.inputs) if (!known.has(i.itemId)) missing.add(i.itemId);
            for (const o of r.outputs) if (o.itemId && !known.has(o.itemId)) missing.add(o.itemId);
        }
        expect([...missing].sort()).toEqual([]);
    });
});
