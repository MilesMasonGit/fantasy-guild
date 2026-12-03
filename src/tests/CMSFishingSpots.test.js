// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { asLoaded } from './fixtures/shippedAsLoaded.js';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';

import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor';
import { spotFindings as CMS_SPOT_FINDINGS } from '../../cms/src/utils/constants';
import { spotFindings } from '../systems/core/spotRule.js';
import { spotOf, spotRateOf } from '../config/registries/fishingSpots.js';
import TokenEditor from '../../cms/src/components/editors/TokenEditor.jsx';

/**
 * Brief 850 F1 in the CMS: the Token editor's Fishing spot block (`spot`) makes a Token a spot kind
 * (the biomes, how often, how many at once, how long it stays, worked or not), each catch
 * pool can name the biomes it holds for, and the audit (the game's own `spotRule.js`) names a retired
 * fixed water still in the data and a spot kind that cannot work. All water is water: no chip names a
 * water kind, Recalculate drops a `water` list still written, and the audit warns of one.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op here (TESTING, "The CMS").
 */

const DATA = path.resolve(__dirname, '../../data');
const FILES = ['items.json', 'tokens.json', 'tokenRecipes.json', 'effects.json'];
const read = (file) => fs.readFileSync(path.join(DATA, file), 'utf8').replace(/\r\n/g, '\n');
const raw = Object.fromEntries(FILES.map((f) => [f, asLoaded(f, read(f))]));

function workspaceFromFiles(files) {
    const recipePools = {};
    for (const recipe of files['tokenRecipes.json']) (recipePools[recipe.skill || 'general'] ||= []).push(recipe);
    return { items: files['items.json'], tokens: files['tokens.json'], effects: files['effects.json'], recipePools };
}
const loadShipped = () => useEntityStore.getState().hydrate(workspaceFromFiles(
    Object.fromEntries(FILES.map((f) => [f, JSON.parse(raw[f])]))
));
const store = () => useEntityStore.getState();
const syncPayload = () => syncFiles(store().recalculateEconomy({}));

/** A fresh Token to make a spot of: nothing but a name and a Fishing work cycle. */
const SPOT_ID = 'token_test_spot';
function addBlankToken() {
    useEntityStore.setState((s) => ({ tokens: { ...s.tokens, [SPOT_ID]: {
        id: SPOT_ID, name: 'Test Spot', sprite: 't_fish_spot', rarity: 'common', tier: 1, tags: [], uses: null, requiresHero: true,
        config: { skill: 'fishing', skillRequired: 1, cycleTimeMs: 8000, xp: 1, inputs: [], outputs: [] }
    } } }));
}

function openEditor(id) {
    store().setActiveEntity(id, 'token');
    return render(React.createElement(TokenEditor)).container;
}
const q = (container, sel) => container.querySelector(sel);

const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
let storedBefore;
beforeAll(() => {
    storedBefore = globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null;
    useEntityStore.persist.setOptions({ storage: noStorage });
});
beforeEach(() => { loadShipped(); addBlankToken(); });
afterEach(() => {
    cleanup();
    useSimulationStore.getState().clearResults();
    expect(globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null).toBe(storedBefore);
});

describe('⭐ the Fishing spot block', () => {
    it('ticking it writes a spot with first numbers and stands it on water; unticking drops the key', () => {
        const container = openEditor(SPOT_ID);
        expect(store().tokens[SPOT_ID].spot).toBeUndefined();
        fireEvent.click(q(container, '[data-spot-on]'));
        const token = store().tokens[SPOT_ID];
        expect(token.spot).toEqual({ everyMinutes: 10, most: 3, stayMinutes: 20 });
        expect(token.standsOn).toEqual(['water']);
        expect(q(container, '[data-spot-summary]').textContent).toContain('up to 3 on a mat at once');
        expect(q(container, '[data-spot-summary]').textContent).toContain('It stays 20 minutes once it lands, worked or not, then leaves.');

        fireEvent.click(q(container, '[data-spot-on]'));
        expect(store().tokens[SPOT_ID].spot).toBeUndefined();
        expect(JSON.parse(JSON.stringify(syncPayload()['tokens.json'][SPOT_ID]))).not.toHaveProperty('spot');
    });

    it('its chips and numbers write the block the game reads; no chip names a water', () => {
        store().updateToken(SPOT_ID, { spot: { everyMinutes: 10, most: 1 }, standsOn: ['water'] });
        const container = openEditor(SPOT_ID);
        expect(container.querySelectorAll('[data-spot-water]')).toHaveLength(0);
        expect(q(container, '[data-spot-retired-water]')).toBeNull();
        fireEvent.click(q(container, '[data-spot-biome="coast"]'));
        fireEvent.change(q(container, '[data-spot-every]'), { target: { value: '2.5' } });
        fireEvent.change(q(container, '[data-spot-most]'), { target: { value: '4' } });
        expect(container.querySelector('[data-spot-leave]')).toBeNull();
        expect(container.querySelector('[data-spot-unworked]')).toBeNull();
        fireEvent.change(q(container, '[data-spot-stay]'), { target: { value: '20' } });
        const spot = store().tokens[SPOT_ID].spot;
        expect(spot).toEqual({ biomes: ['coast'], everyMinutes: 2.5, most: 4, stayMinutes: 20 });
        expect(spotOf(store().tokens[SPOT_ID])).toEqual({ biomes: ['coast'], everyMs: 150000, most: 4, stayMs: 1200000 });
    });

    it('a spot still carrying a retired chance to move on or unworked time says so; setting its stay drops them', () => {
        store().updateToken(SPOT_ID, { spot: { everyMinutes: 10, most: 1, leaveChance: 3, unworkedMinutes: 20 }, standsOn: ['water'] });
        const container = openEditor(SPOT_ID);
        expect(q(container, '[data-spot-retired]').textContent).toMatch(/no longer moves a spot on after a catch/);
        // Until its stay is set it stays its old unworked time, worked or not.
        expect(q(container, '[data-spot-stay]').value).toBe('20');
        fireEvent.change(q(container, '[data-spot-stay]'), { target: { value: '15' } });
        expect(store().tokens[SPOT_ID].spot).toEqual({ everyMinutes: 10, most: 1, stayMinutes: 15 });
        expect(container.querySelector('[data-spot-retired]')).toBeNull();
    });

    it('survives Recalculate and Sync as authored', () => {
        const spot = { biomes: ['coast'], everyMinutes: 60, most: 1, stayMinutes: 45 };
        store().updateToken(SPOT_ID, { spot, standsOn: ['water'], catchPools: [{ tool: 'fishing_rod', bait: 'item_bait', catches: [{ itemId: 'item_raw_shrimp', weight: 1 }] }] });
        const synced = syncPayload()['tokens.json'][SPOT_ID];
        expect(synced.spot).toEqual(spot);
        expect(synced.standsOn).toEqual(['water']);
    });

    it('⭐ a spot or pool still naming water kinds says so, and Recalculate drops them, keeping everything else', () => {
        const pools = [
            { tool: 'fishing_rod', bait: 'item_bait', water: ['sea'], biomes: ['coast'], catches: [{ itemId: 'item_raw_shrimp', weight: 1 }] },
            { tool: 'fishing_trap', bait: null, water: ['fresh'], catches: [{ itemId: 'item_raw_shrimp', weight: 1 }] }
        ];
        store().updateToken(SPOT_ID, { spot: { water: ['sea', 'fresh'], everyMinutes: 60, most: 1 }, standsOn: ['water'], catchPools: pools });
        const container = openEditor(SPOT_ID);
        expect(q(container, '[data-spot-retired-water]').textContent).toMatch(/no longer narrow anything/);
        const synced = syncPayload()['tokens.json'][SPOT_ID];
        expect(synced.spot).toEqual({ everyMinutes: 60, most: 1 });
        expect(synced.catchPools).toEqual([
            { tool: 'fishing_rod', bait: 'item_bait', biomes: ['coast'], catches: [{ itemId: 'item_raw_shrimp', weight: 1 }] },
            { tool: 'fishing_trap', bait: null, catches: [{ itemId: 'item_raw_shrimp', weight: 1 }] }
        ]);
        // The shipped spot kinds lose theirs the same way at the next Sync.
        for (const def of Object.values(syncPayload()['tokens.json'])) {
            if (def?.spot) expect(def.spot.water, def.id).toBeUndefined();
            for (const pool of Array.isArray(def?.catchPools) ? def.catchPools : []) expect(pool.water, def.id).toBeUndefined();
        }
    });
});

describe('⭐ the Draws fishing spots block (any Token: the spot building)', () => {
    it('ticking it writes a raise of 100%; the number writes what the game reads; unticking drops the key', () => {
        const container = openEditor(SPOT_ID);
        expect(store().tokens[SPOT_ID].spotRate).toBeUndefined();
        fireEvent.click(q(container, '[data-spot-rate-on]'));
        expect(store().tokens[SPOT_ID].spotRate).toEqual({ percent: 100 });
        fireEvent.change(q(container, '[data-spot-rate-percent]'), { target: { value: '60' } });
        expect(store().tokens[SPOT_ID].spotRate).toEqual({ percent: 60 });
        expect(spotRateOf(store().tokens[SPOT_ID])).toBe(60);
        expect(q(container, '[data-spot-rate-summary]').textContent).toContain('60% more often');

        fireEvent.click(q(container, '[data-spot-rate-on]'));
        expect(store().tokens[SPOT_ID].spotRate).toBeUndefined();
        expect(JSON.parse(JSON.stringify(syncPayload()['tokens.json'][SPOT_ID]))).not.toHaveProperty('spotRate');
    });

    it('survives Recalculate and Sync as authored', () => {
        store().updateToken(SPOT_ID, { spotRate: { percent: 150 } });
        expect(syncPayload()['tokens.json'][SPOT_ID].spotRate).toEqual({ percent: 150 });
    });
});

describe('⭐ a catch pool names where it holds: the biomes, never a water', () => {
    it('biome chips write `biomes`; none ticked drops the key; no chip names a water', () => {
        store().updateToken(SPOT_ID, { catchPools: [{ tool: 'fishing_rod', bait: 'item_bait', catches: [{ itemId: 'item_raw_shrimp', weight: 1 }] }] });
        const container = openEditor(SPOT_ID);
        expect(container.querySelectorAll('[data-pool-water]')).toHaveLength(0);
        fireEvent.click(q(container, '[data-pool-biome="coast"]'));
        fireEvent.click(q(container, '[data-pool-biome="bog"]'));
        // Kept in the biome table's order, as ticked or not.
        expect(store().tokens[SPOT_ID].catchPools[0]).toMatchObject({ biomes: ['coast', 'bog'] });
        fireEvent.click(q(container, '[data-pool-biome="coast"]'));
        fireEvent.click(q(container, '[data-pool-biome="bog"]'));
        const pool = store().tokens[SPOT_ID].catchPools[0];
        expect(pool).not.toHaveProperty('water');
        expect(pool).not.toHaveProperty('biomes');
    });
});

describe('⭐ the audit', () => {
    it('the CMS reads the game\'s own rule', () => {
        expect(CMS_SPOT_FINDINGS).toBe(spotFindings);
    });

    it('names every retired fixed water still in the data, for deletion', () => {
        // The shipped data holds none since the Fishing pack: an old workspace's are put back.
        const RETIRED = ['token_coast', 'token_river', 'token_lake', 'token_bog_pool'];
        expect(RETIRED.filter(id => store().tokens[id])).toEqual([]);
        const tokens = { ...store().tokens, ...Object.fromEntries(RETIRED.map(id => [id, { id, name: id, tokenType: 'resource' }])) };
        const named = new Set(spotFindings({ tokens }).filter(f => /fixed water, retired/.test(f.message)).map(f => f.entityId));
        expect(RETIRED.filter(id => !named.has(id))).toEqual([]);
        expect(spotFindings({ tokens: store().tokens }).filter(f => /fixed water, retired/.test(f.message))).toEqual([]);
        const issues = auditConnectivity({ items: store().items, tokens, recipes: [] });
        expect(issues.some(i => i.entityId === 'token_coast' && /retired/.test(i.details))).toBe(true);
    });

    it('names a spot kind that can never land or catches nothing, and a biome the game lacks', () => {
        const messages = (def) => spotFindings({ tokens: { t: { id: 't', name: 'T', ...def } } }).map(f => f.message);
        expect(messages({ spot: { everyMinutes: 5, most: 2, stayMinutes: 3 }, standsOn: ['water'], catchPools: [{ tool: 'fishing_rod', catches: [] }] })).toEqual([]);
        expect(messages({ spot: { everyMinutes: 5, most: 2, stayMinutes: 3 }, catchPools: [{}] }).join(' ')).toMatch(/does not stand on Water/);
        expect(messages({ spot: { everyMinutes: 5, most: 2, stayMinutes: 3 }, standsOn: ['water'] }).join(' ')).toMatch(/no catch pools/);
        expect(messages({ spot: { everyMinutes: 5, stayMinutes: 3 }, standsOn: ['water'], catchPools: [{}] }).join(' ')).toMatch(/most of 0/);
        expect(messages({ spot: { biomes: ['tundra'], stayMinutes: 3 }, standsOn: ['water'], catchPools: [{}] }).join(' ')).toMatch(/biome "tundra"/);
        // A spot with no stay never leaves: an error.
        expect(messages({ spot: { everyMinutes: 5, most: 2 }, standsOn: ['water'], catchPools: [{}] })).toEqual(['is a fishing spot with no stay, so it never leaves: give it a stay of 1 minute or more']);
        expect(messages({ catchPools: [{ tool: 'fishing_rod', biomes: ['moon'], catches: [] }] }).join(' ')).toMatch(/biome "moon"/);
    });

    it('⭐ a retired chance to move on and unworked time are warnings only: the first is not read, the second is the stay until one is set', () => {
        const found = (spot) => spotFindings({ tokens: { t: { id: 't', name: 'T', standsOn: ['water'], spot, catchPools: [{}] } } }).map(f => [f.severity, f.message]);
        expect(found({ leaveChance: 2, unworkedMinutes: 20 })).toEqual([
            ['warning', 'its spot has a chance to move on after a catch, which is retired: a spot stays its time, worked or not. Delete the chance'],
            ['warning', 'its spot has an unworked time, which is retired: until its stay is set it stays that long, worked or not. Delete it']
        ]);
        expect(found({ stayMinutes: 5, unworkedMinutes: 20 })).toEqual([
            ['warning', 'its spot has an unworked time, which is retired: its stay is set, so the time is ignored. Delete it']
        ]);
    });

    it('⭐ water kinds still written are a warning only: read and ignored, so the content works as it stands', () => {
        const found = spotFindings({ tokens: { t: { id: 't', name: 'T', standsOn: ['water'], spot: { water: ['sea', 'lava'], everyMinutes: 5, most: 2, stayMinutes: 3 }, catchPools: [{ tool: 'fishing_rod', water: ['ocean'], catches: [] }] } } });
        expect(found.map(f => [f.severity, f.message])).toEqual([
            ['warning', 'its spot names water kinds, which no longer narrow anything (all water is water): remove them'],
            ['warning', 'its catch pool 1 names water kinds, which no longer narrow anything (all water is water): remove them']
        ]);
        // The shipped data still carries theirs until the content pack (the store, loaded as a Sync leaves it, does not): warnings, nothing else.
        const shipped = spotFindings({ tokens: JSON.parse(read('tokens.json')) });
        expect(shipped.length).toBeGreaterThan(0);
        expect(shipped.every(f => f.severity === 'warning')).toBe(true);
        const issues = auditConnectivity({ items: store().items, tokens: { t: { id: 't', name: 'T', standsOn: ['water'], spot: { water: ['sea'], stayMinutes: 3 }, catchPools: [{}] } }, recipes: [] });
        expect(issues.filter(i => /water kinds/.test(i.details)).map(i => i.severity)).toEqual(['Warning']);
    });
});
