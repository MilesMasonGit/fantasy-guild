import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';

import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import { RETIRED_ITEM_FIELDS, RETIRED_TOKEN_FIELDS } from '../../cms/src/engine/sim/writeBack';
import { SCHEMA_DIR } from '../../cms/schemaCheck.js';
import { asLoaded } from './fixtures/shippedAsLoaded.js';

/**
 * Item and Token fields the game never reads leave the CMS: an item's `stackable`, `maxStack`,
 * `restoreType` and `regen` (every stack shares the Bank's one ceiling, a food heals its
 * `restoreAmount`), a Token's `acceptedTokens` (a hero carries the tool a Token needs). Every
 * Recalculate deletes them, so the next Sync drops them from `data/`; no editor, schema or new
 * record carries them.
 */

const ITEM_FIELDS = ['stackable', 'maxStack', 'restoreType', 'regen'];
const TOKEN_FIELDS = ['acceptedTokens'];
const root = path.resolve(__dirname, '../..');

function oldWorkspace() {
    return {
        items: {
            item_ore: { id: 'item_ore', name: 'Ore', type: 'material', stackable: true, maxStack: 99, value: null },
            item_stew: {
                id: 'item_stew', name: 'Stew', type: 'food', equipSlot: 'food', stackable: false,
                restoreAmount: 12, restoreType: 'HP', regen: 0, value: null
            },
        },
        tokens: {
            token_seam: {
                id: 'token_seam', name: 'Seam', tokenType: 'resource', rarity: 'common',
                uses: 100, requiresHero: true, statements: [],
                acceptedTokens: [{ tag: 'pickaxe', minTier: 1 }],
                needsTool: { kind: 'pickaxe', minTier: 1 },
                sim: { tempo: 'medium', purpose: 'iph' },
                config: {
                    skill: 'mining', skillRequired: 1, cycleTimeMs: 12000, xp: 4, inputs: [],
                    outputs: [{ itemId: 'item_ore', chance: 100, minQty: 1, maxQty: 2, baseQty: { min: 1, max: 2 }, variable: false }],
                },
            },
        },
        maps: {},
        recipePools: {},
    };
}

const load = (w) => useEntityStore.setState({ ...w, activeEntityId: null, activeEntityType: null });

describe('the retired lists name them', () => {
    it('items and Tokens', () => {
        expect(RETIRED_ITEM_FIELDS).toEqual(expect.arrayContaining(ITEM_FIELDS));
        expect(RETIRED_TOKEN_FIELDS).toEqual(expect.arrayContaining(TOKEN_FIELDS));
    });
});

describe('Recalculate and Sync drop them', () => {
    beforeEach(() => load(oldWorkspace()));
    afterEach(() => useSimulationStore.getState().clearResults());

    it('from every item and Token, keeping what the game reads', () => {
        const result = useEntityStore.getState().recalculateEconomy();
        for (const item of Object.values(result.items)) {
            for (const f of ITEM_FIELDS) expect(f in item, `${item.id} kept ${f}`).toBe(false);
        }
        expect(result.items.item_stew.restoreAmount).toBe(12);
        expect(result.items.item_stew.equipSlot).toBe('food');
        expect('acceptedTokens' in result.tokens.token_seam).toBe(false);
        expect(result.tokens.token_seam.needsTool).toEqual({ kind: 'pickaxe', minTier: 1 });
    });

    it('from the files a Sync writes', () => {
        const files = syncFiles(useEntityStore.getState().recalculateEconomy());
        const items = Object.values(files['items.json']);
        const tokens = Object.values(files['tokens.json']);
        expect(items.length).toBeGreaterThan(0);
        expect(tokens.length).toBeGreaterThan(0);
        for (const item of items) for (const f of ITEM_FIELDS) expect(f in item, `${item.id} synced ${f}`).toBe(false);
        for (const token of tokens) for (const f of TOKEN_FIELDS) expect(f in token, `${token.id} synced ${f}`).toBe(false);
    });
});

describe('nothing in the CMS writes them again', () => {
    it('a new item or Token carries none', () => {
        load({ items: {}, tokens: {} });
        const itemId = useEntityStore.getState().addItem({ name: 'Fresh Item' });
        const tokenId = useEntityStore.getState().addToken({ name: 'Fresh Token' });
        const { items, tokens } = useEntityStore.getState();
        for (const f of ITEM_FIELDS) expect(f in items[itemId], `new item has ${f}`).toBe(false);
        for (const f of TOKEN_FIELDS) expect(f in tokens[tokenId], `new Token has ${f}`).toBe(false);
    });

    it('no schema lists them', () => {
        const props = (name) => JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, `${name}.schema.json`), 'utf8')).$defs[name === 'items' ? 'item' : 'token'].properties;
        for (const f of ITEM_FIELDS) expect(f in props('items'), `items schema lists ${f}`).toBe(false);
        for (const f of TOKEN_FIELDS) expect(f in props('tokens'), `tokens schema lists ${f}`).toBe(false);
    });

    it('no CMS source names them', () => {
        const hits = [];
        const walk = (dir) => {
            for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
                const full = path.join(dir, entry.name);
                if (entry.isDirectory()) { walk(full); continue; }
                if (!/\.(jsx?|mjs)$/.test(entry.name)) continue;
                // The write-back names them to delete them.
                if (full.endsWith(path.join('sim', 'writeBack.js'))) continue;
                const text = fs.readFileSync(full, 'utf8');
                for (const f of [...ITEM_FIELDS, ...TOKEN_FIELDS]) {
                    if (new RegExp(`\\b${f}\\b`).test(text)) hits.push(`${path.relative(root, full)}: ${f}`);
                }
            }
        };
        walk(path.join(root, 'cms', 'src'));
        expect(hits).toEqual([]);
    });
});

describe('the round-trip fixture allows for them', () => {
    it('strips them from a file that carries them', () => {
        const items = JSON.stringify({ item_a: { id: 'item_a', name: 'A', stackable: true, restoreType: '', regen: 0, value: 1 } }, null, 2);
        expect(JSON.parse(asLoaded('items.json', items))).toEqual({ item_a: { id: 'item_a', name: 'A', value: 1 } });
        const tokens = JSON.stringify({ token_a: { id: 'token_a', name: 'A', acceptedTokens: [], size: 1 } }, null, 2);
        expect(JSON.parse(asLoaded('tokens.json', tokens))).toEqual({ token_a: { id: 'token_a', name: 'A', size: 1 } });
    });

    it('is byte-identical once a file carries none', () => {
        const items = JSON.stringify({ item_a: { id: 'item_a', name: 'A', value: 1 } }, null, 2);
        expect(asLoaded('items.json', items)).toBe(items);
        const tokens = JSON.stringify({ token_a: { id: 'token_a', name: 'A', size: 1 } }, null, 2);
        expect(asLoaded('tokens.json', tokens)).toBe(tokens);
    });
});
