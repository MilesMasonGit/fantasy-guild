import { describe, it, expect } from 'vitest';

import { buildLedger, tokenKey, itemKey, wedgeKey, HOW, worldRungs, keyed } from '../systems/progression/ledger/engine.js';
import { runChecks } from '../../cms/src/engine/ledger/checks.js';
import { worldPlan } from '../../cms/src/engine/ledger/world.js';
import { normaliseWorldTables } from '../config/worldTablesShape.js';
import { WORLD_FIXTURE_RAW, worldWorkspace, contentOf } from './fixtures/ledgerWorldMap.js';

/**
 * ⭐ A world camp takes its stage from its enemies, as a world place does from its materials: a camp
 * the world tables name (a ring's guaranteed camps, a kit's everyday and boss camps) is of the rung of
 * the highest plan tier among the Live enemies it spawns, never before its ring, and what it spawns
 * and drops is had from that rung. It is a stage, not a price: a camp stands in any cell of its kit
 * (`generate.js`), so its cell is settled as before and no place of its own is made. A camp none of
 * whose enemies has a tier keeps its ring; an origin's rung, the rings' first and last rungs and
 * content with no plan (the game's data) are as they were.
 */

const CAMP = 'token_sulphur_rocks';
const LIZARD = 'token_sulphur_lizard';
const CRAB = 'token_rock_crab';
const SCALE = 'item_lizard_scale';

const enemy = (id, name, level, outputs, tier) => ({
    id, name, enemy: { level, style: 'melee' },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 12000, xp: 1, inputs: [], outputs: outputs.map(itemId => ({ itemId, chance: 100, minQty: 1, maxQty: 1 })) },
    ...(tier == null ? {} : { plan: { tier } })
});
const camp = (id, name, spawns, tier) => ({
    id, name, spawner: { spawns, allowance: 3, intervalMs: 30000, upkeep: [] }, ...(tier == null ? {} : { plan: { tier } })
});

/**
 * The world fixture with an iron-age camp guaranteed in ring 1: the Sulphur Rocks, spawning the
 * Sulphur Lizard (tier `lizardTier`, dropping Lizard Scale of tier 2) and the Rock Crab (tier 1),
 * beside a Planned Lava Wyrm of tier 5 and a weight-0 Ghost of tier 6 that never spawn.
 */
function campWorkspace({ lizardTier = 2, crabTier = 1 } = {}) {
    const ws = worldWorkspace();
    ws.items[SCALE] = { id: SCALE, name: 'Lizard Scale', type: 'material', plan: { tier: 2 } };
    ws.tokens[LIZARD] = enemy(LIZARD, 'Sulphur Lizard', 16, [SCALE], lizardTier);
    ws.tokens[CRAB] = enemy(CRAB, 'Rock Crab', 5, ['item_bones'], crabTier);
    ws.tokens.token_lava_wyrm = { ...enemy('token_lava_wyrm', 'Lava Wyrm', 50, ['item_bones']), plan: { status: 'planned', tier: 5 } };
    ws.tokens.token_ghost = enemy('token_ghost', 'Ghost', 60, ['item_bones'], 6);
    ws.tokens[CAMP] = camp(CAMP, 'Sulphur Rocks', [
        { typeId: LIZARD, weight: 3 }, { typeId: CRAB, weight: 1 }, { typeId: 'token_lava_wyrm', weight: 1 }, { typeId: 'token_ghost', weight: 0 }
    ], 2);
    return ws;
}

/** The fixture's tables with the Sulphur Rocks guaranteed in ring 1, and other changes. */
function campRaw(patch = (raw) => raw) {
    const raw = structuredClone(WORLD_FIXTURE_RAW);
    raw.camps = { 1: [{ id: CAMP, kits: ['highland'] }] };
    return patch(raw);
}
const campTables = (patch) => normaliseWorldTables(campRaw(patch));
const ledgerOf = (ws, tables = campTables()) => buildLedger({ ...contentOf(ws), worldTables: tables });
const campRules = (l, id = CAMP) => l.world.rules.filter(r => r.how === HOW.WORLD && r.gives.some(g => g.key === tokenKey(id)));
const settles = (l) => l.world.rules.filter(r => r.how === HOW.SETTLE).map(r => ({ id: r.id, floor: r.floor, gates: r.gates, needs: r.needs }));

/** A copy of the records with every plan block taken off, as the game's data holds them. */
const strip = (records) => Object.fromEntries(Object.entries(records).map(([id, def]) => {
    const { plan, ...rest } = def;
    return [id, rest];
}));

describe('a camp\'s rung', () => {
    it('⭐ is the highest plan tier of the enemies it spawns, and what it spawns and drops is had from it', () => {
        const l = ledgerOf(campWorkspace());
        expect(l.world.rungs.get(CAMP)).toBe(2);
        expect(l.reachOf(tokenKey(CAMP))).toMatchObject({ tier: 2, how: HOW.WORLD });
        expect(l.reachOf(tokenKey(CAMP)).via).toMatch(/^wedge:[a-z]+:1$/);
        expect(l.reachOf(tokenKey(LIZARD)).tier).toBe(2);
        expect(l.reachOf(itemKey(SCALE)).tier).toBe(2);
        // The camp's every enemy comes from it, so the tier-1 crab is had from the camp's rung too.
        expect(l.reachOf(tokenKey(CRAB)).tier).toBe(2);
        // Every rule placing it stands on its ring's own wedge, floored at its rung.
        const rules = campRules(l);
        expect(rules.length).toBeGreaterThan(0);
        for (const r of rules) {
            expect(r.id).toMatch(new RegExp(`^camp:${CAMP}:1:[a-z]+$`));
            expect(r.floor, r.id).toBe(2);
            expect(r.needs, r.id).toEqual([r.via]);
            expect(r.via, r.id).toBe(wedgeKey(r.id.split(':')[3], 1));
        }
    });

    it('⭐ moves the camp, its enemies and their drops out of the leak check', () => {
        const ws = campWorkspace();
        const l = ledgerOf(ws);
        const leaks = runChecks(l, { ...contentOf(ws), worldTables: campTables() }).filter(f => f.check === 'leak').map(f => f.key);
        for (const key of [tokenKey(CAMP), tokenKey(LIZARD), itemKey(SCALE)]) expect(leaks, key).not.toContain(key);
    });

    it('a Planned enemy and one of weight 0 never spawn, so their tiers do not count', () => {
        expect(ledgerOf(campWorkspace()).world.rungs.get(CAMP)).toBe(2);
        const ws = campWorkspace();
        ws.tokens.token_lava_wyrm.plan = { status: 'live', tier: 5 };
        expect(ledgerOf(ws).world.rungs.get(CAMP)).toBe(5);
    });

    it('⭐ a camp none of whose enemies has a tier keeps its ring, as today', () => {
        const ws = campWorkspace({ lizardTier: null, crabTier: null });
        delete ws.tokens.token_ghost.plan;
        const l = ledgerOf(ws);
        expect(l.world.rungs.has(CAMP)).toBe(false);
        expect(l.reachOf(tokenKey(CAMP)).tier).toBe(1);
        expect(l.reachOf(itemKey(SCALE)).tier).toBe(1);
        for (const r of campRules(l)) expect(r.floor, r.id).toBe(1);
    });

    it('a camp whose enemies are planned before its ring stands at its ring', () => {
        const tables = campTables((raw) => {
            raw.camps = { 2: [{ id: CAMP, kits: ['highland'] }] };
            return raw;
        });
        const l = ledgerOf(campWorkspace({ lizardTier: 1 }), tables);
        expect(l.world.rungs.get(CAMP)).toBe(1);
        expect(l.reachOf(tokenKey(CAMP)).tier).toBe(2);
        for (const r of campRules(l)) expect([r.id, r.floor]).toEqual([r.id, 2]);
    });

    it('⭐ a kit\'s boss camp takes its boss\'s tier, in the worlds that hold it; its everyday camp keeps its own', () => {
        const ws = campWorkspace();
        ws.tokens.token_goblin_chief.plan = { tier: 2 };
        const l = ledgerOf(ws);
        expect(l.world.rungs.get('token_chief_tent')).toBe(2);
        const kitRules = l.world.rules.filter(r => r.how === HOW.WORLD && r.id.startsWith('kit:highland:ores:'));
        const at = Object.fromEntries(kitRules.map(r => [r.id, { floor: r.floor, gives: r.gives.map(g => `${g.key}${g.maybe ? '?' : ''}`) }]));
        expect(at).toEqual({
            'kit:highland:ores:1': { floor: 1, gives: ['token:token_goblin_camp?'] },
            'kit:highland:ores:1:2': { floor: 2, gives: ['token:token_chief_tent?'] },
            'kit:highland:ores:2': { floor: 2, gives: ['token:token_goblin_camp?', 'token:token_chief_tent?'] },
            'kit:highland:ores:3': { floor: 3, gives: ['token:token_goblin_camp?', 'token:token_chief_tent?'] }
        });
        expect(l.reachOf(tokenKey('token_chief_tent')).tier).toBe(2);
    });
});

describe('what a camp\'s rung leaves as it was', () => {
    it('⭐ an origin\'s rung, every place and the rings\' first and last rungs', () => {
        const tiered = ledgerOf(campWorkspace());
        const untiered = ledgerOf(campWorkspace({ lizardTier: null, crabTier: null }));
        const origins = (l) => [...l.world.rungs].filter(([id]) => id !== CAMP && id !== 'token_chief_tent');
        expect(origins(tiered)).toEqual(origins(untiered));
        expect(origins(tiered).length).toBeGreaterThan(0);
        expect(settles(tiered)).toEqual(settles(untiered));
        expect([...tiered.world.ringRungs]).toEqual([...untiered.world.ringRungs]);
        // A camp of a later rung never moves its ring's first rung, nor its last.
        const tables = campTables((raw) => {
            raw.camps = { 1: [{ id: CAMP, kits: ['highland'] }], 3: [{ id: CAMP, kits: ['highland'] }] };
            return raw;
        });
        const ws = campWorkspace({ lizardTier: 6 });
        expect([...worldRungs(tables, keyed(ws.tokens), keyed(ws.items)).ringRungs]).toEqual([...untiered.world.ringRungs]);
    });

    it('⭐ content with no plan (the game\'s data) places every camp at its ring, exactly as before', () => {
        const ws = campWorkspace();
        ws.tokens.token_goblin_chief.plan = { tier: 2 };
        const bare = { ...ws, items: strip(ws.items), tokens: strip(ws.tokens) };
        const l = ledgerOf(bare);
        expect(l.world.rungs.size).toBe(0);
        const camps = l.world.rules.filter(r => r.how === HOW.WORLD && /^(camp|kit):/.test(r.id));
        expect(camps.length).toBeGreaterThan(0);
        // `camp:<camp>:<ring>:<line>` and `kit:<kit>:<line>:<ring>`, each at its ring, none split by rung.
        for (const r of camps) {
            const parts = r.id.split(':');
            expect(parts.length, r.id).toBe(4);
            expect([r.id, r.floor]).toEqual([r.id, Number(parts[0] === 'camp' ? parts[2] : parts[3])]);
        }
        expect(l.reachOf(tokenKey(CAMP)).tier).toBe(1);
    });
});

describe('the World plan reads a camp by its rung', () => {
    it('⭐ a cell holding a later rung\'s camp keeps its own rung; the camp and its drops are had from the camp\'s', () => {
        for (const seed of [1, 2, 3]) {
            const p = worldPlan(contentOf(campWorkspace()), { seed, baseTables: campTables() });
            const cell = p.world.cells.find(c => c.ring === 1 && c.camps.includes(CAMP));
            expect(cell, `seed ${seed}`).toBeTruthy();
            expect(p.reach.get(`cell:${cell.id}`).tier, `seed ${seed}`).toBe(1);
            expect(p.reach.get(tokenKey(CAMP)).tier, `seed ${seed}`).toBe(2);
            expect(p.reach.get(itemKey(SCALE)).tier, `seed ${seed}`).toBe(2);
        }
    });

    it('with no tier on its enemies, the camp is had with its cell', () => {
        const p = worldPlan(contentOf(campWorkspace({ lizardTier: null, crabTier: null })), { seed: 1, baseTables: campTables() });
        expect(p.reach.get(tokenKey(CAMP)).tier).toBe(1);
    });
});
