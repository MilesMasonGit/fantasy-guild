import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, beforeAll } from 'vitest';
import { isEnemyDef } from '../config/registries/isEnemyDef.js';
import { isEnemyDef as viaProfile } from '../config/registries/enemyProfile.js';
import { isEnemyDef as viaCms } from '../../cms/src/utils/constants.js';
import { getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { GameState } from '../state/GameState.js';
import { FIXTURE_TOKENS } from './fixtures/testTokens.js';
import { BENCH_TOKENS } from '../../bench/fixtures.mjs';
import { BALANCE_TOKENS, BALANCE_CAMP } from './fixtures/balanceWorld.js';
import { PLAN_TOKENS, PLAN_STARTER_CAMP } from './fixtures/ledgerWorld.js';
import { PACE_TOKENS, PACE_CAMP } from './fixtures/paceWorld.js';
import { enemyCampType } from './fixtures/enemyCamp.js';
import { setUpCombatCrowd, QA_ENEMIES } from './fixtures/combatCrowd.js';
import { placeReachEdge } from './fixtures/campReachEdge.js';
import { listFiles, readSource, rel, setScanTimeout } from './fixtures/sourceScan.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));

/**
 * "Is this an enemy" has one answer, `isEnemyDef` (an enemy block with a level). The game and the
 * CMS used to ask it several ways: the level, the block being there at all, the block being an
 * object, and two readers the stored `tokenType`. The first half shows they always agreed on every
 * Token kind there is (the shipped content, every fixture's, the bench's and the ledger worlds'), so
 * asking one way changes no answer; the second half keeps the level and object checks from coming
 * back.
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(here, '../..');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

const SHIPPED = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/tokens.json'), 'utf8'));

/** Every Token kind a test can meet, by where it comes from. */
function everyKind() {
    const sources = {
        shipped: Object.values(SHIPPED),
        testTokens: Object.values(FIXTURE_TOKENS),
        bench: Object.values(BENCH_TOKENS),
        balanceWorld: [...Object.values(BALANCE_TOKENS), BALANCE_CAMP],
        ledgerWorld: [...Object.values(PLAN_TOKENS), PLAN_STARTER_CAMP],
        paceWorld: [...Object.values(PACE_TOKENS), PACE_CAMP],
        // The registry once every fixture has registered its own, expanded as the game reads them.
        registry: Object.values(getAllTokenTypes())
    };
    return Object.entries(sources).flatMap(([source, defs]) => defs.filter(Boolean).map(def => ({ source, def })));
}

beforeAll(() => {
    GameState.initNew();
    enemyCampType('token_goblin');
    // Each registers its fixture Tokens before it needs a full game; what it does after is not this test's.
    try { setUpCombatCrowd(); } catch { /* the fixture Tokens are registered by then */ }
    try { placeReachEdge(); } catch { /* likewise */ }
});

describe('every Token kind gets one answer to "is this an enemy"', () => {
    it('the fixtures that register their own did so', () => {
        const ids = new Set(Object.keys(getAllTokenTypes()));
        expect(ids.has(QA_ENEMIES.WARLORD)).toBe(true);
        expect(ids.has('token_goblin_camp')).toBe(true);
    });

    it('the level, the block and the object check agree on every one', () => {
        const kinds = everyKind();
        const split = kinds.filter(({ def }) => new Set([
            isEnemyDef(def),
            !!def.enemy,
            isObject(def.enemy),
            def.enemy?.level != null
        ]).size > 1);
        expect(split.map(({ source, def }) => `${source}: ${def.id}`)).toEqual([]);
        // Not a vacuous pass: every source that has enemies is counted, and there are many.
        const enemiesBySource = {};
        for (const { source, def } of kinds) if (isEnemyDef(def)) enemiesBySource[source] = (enemiesBySource[source] || 0) + 1;
        expect(Object.keys(enemiesBySource).sort()).toEqual(['bench', 'ledgerWorld', 'registry', 'shipped', 'testTokens']);
        expect(kinds.filter(({ def }) => isEnemyDef(def)).length).toBeGreaterThan(40);
        expect(kinds.filter(({ def }) => !isEnemyDef(def)).length).toBeGreaterThan(200);
    });

    it('a stored type, where a Token carries one, says enemy exactly when it is one', () => {
        const split = everyKind().filter(({ def }) => def.tokenType !== undefined && (def.tokenType === 'enemy') !== isEnemyDef(def));
        expect(split.map(({ source, def }) => `${source}: ${def.id}`)).toEqual([]);
    });

    it('the engine, the profile module and the CMS ask the same function', () => {
        expect(viaProfile).toBe(isEnemyDef);
        expect(viaCms).toBe(isEnemyDef);
    });

    it('a block without a level is not an enemy, whatever else it holds', () => {
        expect(isEnemyDef({ enemy: { level: 1 } })).toBe(true);
        expect(isEnemyDef({ enemy: { level: 0 } })).toBe(true);
        expect(isEnemyDef({ enemy: {} })).toBe(false);
        expect(isEnemyDef({ enemy: { style: 'melee', coinDrop: 3 } })).toBe(false);
        expect(isEnemyDef({ enemy: { level: null } })).toBe(false);
        expect(isEnemyDef({ enemy: true })).toBe(false);
        expect(isEnemyDef({})).toBe(false);
        expect(isEnemyDef(null)).toBe(false);
        expect(isEnemyDef(undefined)).toBe(false);
    });
});

describe('nothing asks another way', () => {
    setScanTimeout();

    const CMS_SRC = path.join(ROOT, 'cms/src').replace(/\\/g, '/');
    function cmsFiles(dir = CMS_SRC) {
        return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
            const full = `${dir}/${entry.name}`;
            if (entry.isDirectory()) return cmsFiles(full);
            return /\.(js|jsx|mjs)$/.test(entry.name) ? [full] : [];
        });
    }
    // Comments blanked with their line breaks kept, so a finding names its real line.
    const codeKeepingLines = (text) => text.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/[^\n]*/g,
        (m, pre) => (pre ?? '') + m.slice((pre ?? '').length).replace(/[^\n]/g, ' '));
    const sources = () => [
        ...listFiles().map(file => ({ file: rel(file), code: codeKeepingLines(readSource(file)) })),
        ...cmsFiles().map(file => ({ file: file.replace(`${ROOT.replace(/\\/g, '/')}/`, ''), code: codeKeepingLines(fs.readFileSync(file, 'utf8')) }))
    ];

    // The level asked directly, and the enemy block asked for being an object.
    const COPIES = [
        /\benemy\??\.level\s*(!=|==)=?\s*(null|undefined)/,
        /isObject\([^;]*?\??\.enemy\s*\)/
    ];

    it('the scan finds the old ways when they are there', () => {
        const old = ['if (def?.enemy?.level == null) continue;', 'return getTokenType(kind)?.enemy?.level != null;',
            'add(isObject(def.enemy) ? 1 : 2)', 'find(id => isObject(rates.token(id)?.enemy) && x)'];
        for (const line of old) expect(COPIES.some(re => re.test(line)), line).toBe(true);
        expect(codeKeepingLines('a\n/* b\nc */\nd // e\n').split('\n')).toHaveLength(5);
    });

    it('no file but the rule itself reads the level to decide', () => {
        const found = sources()
            .filter(({ file }) => file !== 'config/registries/isEnemyDef.js')
            .flatMap(({ file, code }) => code.split('\n').map((line, i) => ({ file, line: i + 1, text: line }))
                .filter(({ text }) => COPIES.some(re => re.test(text)))
                .map(({ file, line }) => `${file}:${line}`));
        expect(found).toEqual([]);
    });

    // The enemy block tested for being there at all: the Token vocabulary asks `isEnemyDef` instead.
    const TRUTHY = /\??\.enemy\b(?!\s*\??\.|\s*\[)/;

    it('the truthiness scan finds the block asked for being there', () => {
        for (const line of ['if (!def || def.enemy || def.spawner) return null;', 'return !!def && !def.enemy;', 'if (!def?.spawner || def?.enemy) continue;']) {
            expect(TRUTHY.test(line), line).toBe(true);
        }
        expect(TRUTHY.test('const level = def.enemy.level;')).toBe(false);
        expect(TRUTHY.test('isEnemyDef(def)')).toBe(false);
    });

    it('the Token vocabulary asks the rule, never the block\'s truthiness', () => {
        const file = 'config/registries/tokenConstants.js';
        const { code } = sources().find(s => s.file === file);
        const found = code.split('\n').map((text, i) => ({ text, line: i + 1 }))
            .filter(({ text }) => TRUTHY.test(text)).map(({ line }) => `${file}:${line}`);
        expect(found).toEqual([]);
        expect(code).toMatch(/isEnemyDef\(/);
    });
});
