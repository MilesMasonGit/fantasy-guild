import { describe, it, expect } from 'vitest';
import { buildLedger } from '../systems/progression/ledger/engine.js';
import { buildPace, PROFILE } from '../../cms/src/engine/ledger/pace.js';
import { paceContent } from './fixtures/paceWorld.js';

/**
 * The ledger counts gloves, boots and a cape as gear: a worn piece with a work rule is a boost the
 * Maxed hero wears, one of each kind, as with a hat.
 */

const VEIN = { token: 'token_vein' };
const SPARSE = { layout: 'sparse' };
const paceOf = (content) => buildPace(content, buildLedger(content), SPARSE);
const provides = (id, type, bucket, value) => ({ id: `stm_${id}`, keyword: 'provides', to: { mode: 'all', value: '' }, reach: 'nearby', payload: { type, bucket, value } });

/** The pace world with worn mining gear brewed at the Still from Oak Wood: two pairs of gloves, boots and a cape. */
function gearContent() {
    const c = paceContent();
    for (const [key, name, slot, pct] of [
        ['gloves_small', 'Small Gloves', 'gloves', 0.05],
        ['gloves_big', 'Big Gloves', 'gloves', 0.2],
        ['boots', 'Boots', 'boots', 0.1],
        ['cape', 'Cape', 'cape', 0.1]
    ]) {
        c.effects[`fx_${key}`] = { id: `fx_${key}`, name, statements: [provides(key, 'YIELD', 'percentage', pct)] };
        c.items[`item_${key}`] = { id: `item_${key}`, name, type: 'armor', equipSlot: slot, stackable: true, effects: [{ effectId: `fx_${key}`, scale: 1 }], plan: { tier: 0 } };
        c.recipes.push({ id: `recipe_${key}`, name, skill: 'cooking', levelRequirement: 1, stationKinds: ['still'], durationMs: 3000, xp: 1, inputs: [{ itemId: 'item_oak_wood', quantity: 1 }], outputs: [{ itemId: `item_${key}`, chance: 100, minQty: 1, maxQty: 1 }] });
    }
    return c;
}

const GEAR = new Set(['item_gloves_small', 'item_gloves_big', 'item_boots', 'item_cape']);

describe('the ledger\'s gear: gloves, boots and a cape', () => {
    it('Maxed wears the better pair of gloves, never two, beside the boots and the cape', () => {
        const maxed = paceOf(gearContent()).rateAt(VEIN, PROFILE.MAXED);
        const worn = (maxed.setup.gear || []).filter(id => GEAR.has(id)).sort();
        expect(worn).toEqual(['item_boots', 'item_cape', 'item_gloves_big']);
        const slots = maxed.chosen.filter(c => GEAR.has(c.id)).map(c => c.slot).sort();
        expect(slots).toEqual(['boots', 'cape', 'gloves']);
    });
});
