import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import './fixtures/testTokens.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { KEYWORD, statementsOf } from '../systems/effects/statements.js';
import {
    RETIRED_EFFECT_TYPES, migrateRetiredType, migrateStatement, migrateStatements, migrateStatementsIn
} from '../systems/effects/effectMigration.js';
import { EFFECTS, registerEffects } from '../config/registries/effectRegistry.js';
import { TOKENS, registerTokenTypes, getTokenType } from '../config/registries/tokenRegistry.js';
import { MODIFIER_PALETTE, getPaletteEntry } from '../config/registries/modifierPalette.js';
import { seedStoredWorkspace, workspaceFromImport } from '../../cms/src/engine/workspaceSeeds.js';

/**
 * ⭐ Refresh and Can't Run Out are one effect (brief 1140 L2.5, owner 2026-12-02): a chance a cycle
 * uses no charge. Content authored before the merge still carries the retired `NEVER_RUNS_OUT`;
 * a load-time migration reads it as `REFRESH` wherever the retired `Applies` flag is migrated: the
 * effect library and the Token registry as the game loads, and every load path of the CMS, so the
 * next Sync to Game writes `REFRESH` into `data/` and nothing writes the old type back.
 */

const RETIRED = 'NEVER_RUNS_OUT';
const DATA = path.resolve(__dirname, '../../data');
const shipped = (file) => JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));

const blessing = (type, extra = {}) => ({
    id: 'stm_rm_blessing', keyword: KEYWORD.PROVIDES, chargeDelta: 0, to: { mode: 'all', value: '' }, reach: 'nearby',
    target: null, when: null, upkeep: null, payload: { type, bucket: 'flat', value: 100, ...extra }
});

describe('the mapping', () => {
    it('the retired type is gone from the game\'s types and the palette; it is read as Refresh', () => {
        expect(EFFECT_TYPES).not.toHaveProperty(RETIRED);
        expect(MODIFIER_PALETTE.map(e => e.type)).not.toContain(RETIRED);
        expect(getPaletteEntry(RETIRED)).toBeFalsy();
        expect(RETIRED_EFFECT_TYPES).toEqual({ [RETIRED]: EFFECT_TYPES.REFRESH });
    });

    it('a Can\'t Run Out rule becomes Refresh, keeping its bucket, value, narrowing and the rest', () => {
        const old = blessing(RETIRED, { category: 'mining' });
        const out = migrateRetiredType(old);
        expect(out).toEqual({ ...old, payload: { type: EFFECT_TYPES.REFRESH, bucket: 'flat', value: 100, category: 'mining' } });
        // The statement it came from is not changed.
        expect(old.payload.type).toBe(RETIRED);
    });

    it('any other statement is the very same object, and the migration is idempotent', () => {
        const refresh = blessing(EFFECT_TYPES.REFRESH);
        expect(migrateRetiredType(refresh)).toBe(refresh);
        expect(migrateStatement(refresh)).toBe(refresh);
        const station = { id: 's', keyword: KEYWORD.STATION, payload: { skill: 'faith' } };
        expect(migrateStatement(station)).toBe(station);
        expect(migrateRetiredType(null)).toBeNull();
        const once = migrateStatement(blessing(RETIRED));
        expect(migrateStatement(once)).toBe(once);
    });

    it('a bearer\'s statements and a collection: the same object when nothing changes', () => {
        const plain = { id: 'e', statements: [blessing(EFFECT_TYPES.ECHO)] };
        expect(migrateStatements(plain)).toBe(plain);
        const all = { e: plain };
        expect(migrateStatementsIn(all)).toBe(all);
        const old = { id: 'o', statements: [blessing(RETIRED)] };
        const moved = migrateStatementsIn({ e: plain, o: old });
        expect(moved.e).toBe(plain);
        expect(statementsOf(moved.o)[0].payload.type).toBe(EFFECT_TYPES.REFRESH);
    });
});

describe('⭐ the game reads shipped content in the merged shape', () => {
    it('the shipped data still authors the retired type (its Sync is the owner\'s), and the loaded library has none', () => {
        const authored = Object.values(shipped('effects.json'))
            .flatMap(e => statementsOf(e)).filter(s => s?.payload?.type === RETIRED);
        // Nature's Blessing and Motherlode, until the next Sync writes them back as Refresh.
        expect(authored.length).toBeGreaterThan(0);
        const loaded = Object.values(EFFECTS).flatMap(e => statementsOf(e));
        expect(loaded.filter(s => s?.payload?.type === RETIRED)).toEqual([]);
    });

    it('each shipped Can\'t Run Out rule (Nature\'s Blessing, Motherlode) loads as Refresh with its own number and narrowing', () => {
        const library = shipped('effects.json');
        const retired = Object.entries(library).filter(([, e]) => statementsOf(e).some(s => s?.payload?.type === RETIRED));
        expect(retired.length).toBeGreaterThan(0);
        for (const [id, entry] of retired) {
            const before = statementsOf(entry).map(s => s.payload);
            const after = statementsOf(EFFECTS[id]).map(s => s.payload);
            expect(after, id).toEqual(before.map(p => (p.type === RETIRED ? { ...p, type: EFFECT_TYPES.REFRESH } : p)));
        }
    });

    it('no loaded Token runs a rule of the retired type', () => {
        const loaded = Object.values(TOKENS).flatMap(def => statementsOf(def));
        expect(loaded.filter(s => s?.payload?.type === RETIRED)).toEqual([]);
    });

    it('a fixture authored with the retired type, inline on a Token or in the library, is read as Refresh', () => {
        registerEffects({ rm_effect: { id: 'rm_effect', name: 'RM', statements: [blessing(RETIRED, { category: 'mining' })] } });
        expect(EFFECTS.rm_effect.statements[0].payload.type).toBe(EFFECT_TYPES.REFRESH);
        registerTokenTypes({
            rm_inline: { id: 'rm_inline', name: 'RM Inline', tokenType: 'buff', uses: null, statements: [blessing(RETIRED)] },
            rm_refs: { id: 'rm_refs', name: 'RM Refs', tokenType: 'buff', uses: null, effects: [{ effectId: 'rm_effect', scale: 1 }] }
        });
        expect(statementsOf(getTokenType('rm_inline'))[0].payload.type).toBe(EFFECT_TYPES.REFRESH);
        expect(statementsOf(getTokenType('rm_refs'))[0].payload).toMatchObject({ type: EFFECT_TYPES.REFRESH, category: 'mining' });
    });
});

describe('⭐ the CMS brings its workspace to the merged shape on every load path', () => {
    const workspace = () => ({
        items: {}, tokens: { rm_shrine: { id: 'rm_shrine', name: 'RM Shrine', statements: [blessing(RETIRED)] } },
        effects: { effect_rm: { id: 'effect_rm', name: 'RM', statements: [blessing(RETIRED, { category: 'mining' })] } },
        recipePools: {}
    });
    const typesIn = (state) => [
        ...Object.values(state.effects || {}), ...Object.values(state.tokens || {})
    ].flatMap(def => statementsOf(def)).map(s => s.payload?.type);

    it('a stored workspace (the disk file, the browser\'s cache)', () => {
        const types = typesIn(seedStoredWorkspace(workspace()));
        expect(types).not.toContain(RETIRED);
        expect(types).toContain(EFFECT_TYPES.REFRESH);
    });

    it('an imported one (a backup, Restore from Game)', () => {
        const types = typesIn(workspaceFromImport(workspace()));
        expect(types).not.toContain(RETIRED);
        expect(types).toContain(EFFECT_TYPES.REFRESH);
    });

    it('a workspace already merged comes through unchanged', () => {
        const merged = seedStoredWorkspace(workspace());
        expect(seedStoredWorkspace(merged).effects).toEqual(merged.effects);
    });
});
