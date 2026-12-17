// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import React from 'react';
import { render, cleanup, fireEvent, within, screen } from '@testing-library/react';

import {
    farmlandContent, FARMLAND, FIELD, BUSH, PATCH, ORCHARD, PLANT_FIELD, PLANT_BUSH, PLANT_ORCHARD, PLANT_GROVE, BUILD_SHED, WHEAT_SEED
} from './fixtures/farmland.js';
import { useEntityStore } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import { validatePack, fingerprint } from '../../cms/src/engine/changePacks.js';
import { checkTargets } from '../../cms/schemaCheck.js';
import { runCli } from '../../cms/cliCommands.mjs';
import { readWorkspaceFile } from '../../cms/workspaceFile.js';
import { seedStoredWorkspace } from '../../cms/src/engine/workspaceSeeds.js';
import { auditLifecycleBlocks } from '../systems/core/lifecycleAudit.js';
import RecipeEditor from '../../cms/src/components/editors/RecipeEditor.jsx';
import TokenEditor from '../../cms/src/components/editors/TokenEditor.jsx';

/**
 * Farmland in the CMS: a planting's growing time (`plant: { growMs }`) and a Field's "turns back into
 * Farmland" (`returnsToFoundation`) are known to the schemas, edited in the Recipe and Token editors,
 * checked by the change packs in the game's own words, and carried through load, save, a pack and
 * Sync to Game unchanged. The store is this file's own (no storage); the command line runs on a
 * throwaway copy of `data/` (TESTING, "The CMS").
 */

const root = path.resolve(__dirname, '../..');
const cmsDir = path.join(root, 'cms');
const load = (p) => import(/* @vite-ignore */ path.join(cmsDir, p));
const tmpRoots = [];
const STORAGE_KEY = 'fantasy-guild-cms-v2';
const NO_STORAGE = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
let storedBefore;

beforeAll(() => {
    storedBefore = window.localStorage.getItem(STORAGE_KEY);
    useEntityStore.persist.setOptions({ storage: NO_STORAGE });
});
afterAll(() => {
    for (const dir of tmpRoots) fs.rmSync(dir, { recursive: true, force: true });
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe(storedBefore);
});

const recipeOf = (content, id) => content.recipes.find((r) => r.id === id);
const pack = (id, entries) => ({ format: 'fantasy-guild-change-pack', version: 1, id, createdAt: '2026-12-17T12:00:00Z', asked: 'a test', entries });
const create = (kind, value) => ({ op: 'create', kind, id: value.id, value, note: 'test' });

describe('the schemas know a planting and a Field that turns back into Farmland', () => {
    it('neither is an unknown key, and a wrong value is an error', () => {
        const { tokens, recipes } = farmlandContent();
        const clean = checkTargets([
            { where: 'tokens.json', schema: 'tokens', value: tokens },
            { where: 'tokenRecipes.json', schema: 'tokenRecipes', value: recipes }
        ]);
        expect(clean.errors).toEqual([]);
        expect(clean.unknown.map((u) => u.key).filter((k) => k === 'plant' || k === 'returnsToFoundation' || k === 'growMs')).toEqual([]);

        const bad = checkTargets([
            { where: 'tokens.json', schema: 'tokens', value: { [FIELD]: { ...tokens[FIELD], returnsToFoundation: 'yes' } } },
            { where: 'tokenRecipes.json', schema: 'tokenRecipes', value: [{ ...recipeOf(farmlandContent(), PLANT_FIELD), plant: { growMs: -5 } }] }
        ]);
        expect(bad.errors.map((e) => e.path)).toEqual(expect.arrayContaining([`/${FIELD}/returnsToFoundation`, '/0/plant/growMs']));
    });
});

describe('the change pack rules', () => {
    it('take well-formed plantings of every kind and a Field that turns back into Farmland', () => {
        const c = farmlandContent();
        const result = validatePack(pack('farmland-ok', [
            create('recipe', recipeOf(c, PLANT_FIELD)), create('recipe', recipeOf(c, PLANT_BUSH)),
            create('recipe', recipeOf(c, PLANT_ORCHARD)), create('recipe', recipeOf(c, PLANT_GROVE)),
            create('recipe', recipeOf(c, BUILD_SHED)),
            create('token', c.tokens[FIELD]), create('token', c.tokens[PATCH]), create('token', c.tokens[BUSH])
        ]));
        expect(result).toEqual({ ok: true });
    });

    it('refuse, in the game\'s words, a planting with no growing time, no single Token or no seeds', () => {
        const field = recipeOf(farmlandContent(), PLANT_FIELD);
        const errors = (value) => validatePack(pack('farmland-bad', [create('recipe', value)])).errors || [];
        expect(errors({ ...field, plant: {} })).toEqual([`Entry 1 (${PLANT_FIELD}) grows for blank ms; a planting needs a growing time of more than 0.`]);
        expect(errors({ ...field, plant: { growMs: 0 } })).toEqual([`Entry 1 (${PLANT_FIELD}) grows for 0 ms; a planting needs a growing time of more than 0.`]);
        const notOne = `Entry 1 (${PLANT_FIELD}) is a planting, so it must become exactly one Token (one tokenId output) and nothing else.`;
        expect(errors({ ...field, outputs: [] })).toEqual([notOne]);
        expect(errors({ ...field, outputs: [{ itemId: WHEAT_SEED, chance: 100, minQty: 1, maxQty: 1 }] })).toEqual([notOne]);
        expect(errors({ ...field, outputs: [...field.outputs, { tokenId: BUSH, chance: 100, minQty: 1, maxQty: 1 }] })).toEqual([notOne]);
        const noSeeds = `Entry 1 (${PLANT_FIELD}) is a planting that names no seeds; its inputs are the seeds the player puts in, so it needs at least one.`;
        expect(errors({ ...field, inputs: [] })).toEqual([noSeeds]);
        expect(errors({ ...field, inputs: [{ itemId: WHEAT_SEED, quantity: 0 }] })).toEqual([noSeeds]);
        // A growing time nothing reads, and a block that is not one.
        const { foundationKinds: _kinds, ...station } = field;
        expect(errors(station)[0]).toMatch(/has a growing time but names no Foundation kind, so nothing plants it/);
        expect(errors({ ...field, plant: 30000 })[0]).toMatch(/has a planting block of 30000; it must be a block/);
    });

    it('refuse a Token that turns back into Farmland but holds no Charges, so never has a last harvest', () => {
        const c = farmlandContent();
        const errors = (value) => validatePack(pack('farmland-bad', [create('token', value)])).errors || [];
        const none = `Entry 1 (${FIELD}) turns back into Farmland after its last harvest, but holds no Charges, so it never has a last harvest. Give it Charges of 1 or more under Lifecycle → Charges, or untick Turns back into Farmland.`;
        expect(errors({ ...c.tokens[FIELD], uses: null })).toEqual([none]);
        expect(errors({ ...c.tokens[PATCH], id: FIELD, uses: null })).toEqual([none]);
        expect(errors({ ...c.tokens[FIELD], returnsToFoundation: 'yes' })[0]).toMatch(/write true, or leave it out/);
        expect(errors({ ...c.tokens[FIELD], returnsToFoundation: false })[0]).toMatch(/write true, or leave it out/);
    });

    it('are the content check\'s own: the same faults, the same words, on the game\'s boot audit', () => {
        const c = farmlandContent();
        const tokens = { ...c.tokens, [PATCH]: { ...c.tokens[PATCH], uses: null } };
        const recipes = [{ ...recipeOf(c, PLANT_FIELD), inputs: [] }, recipeOf(c, PLANT_BUSH)];
        const found = auditLifecycleBlocks({ tokens, items: c.items, recipes, skills: ['farming', 'forestry', 'construction'] })
            .filter((f) => f.severity === 'error' && (f.entityId === PATCH || f.entityId === PLANT_FIELD))
            .map((f) => `${f.entityId}: ${f.field}: ${f.message}`);
        expect(found).toEqual([
            `${PATCH}: uses: FL Herb Patch (${PATCH}): turns back into Farmland after its last harvest, but holds no Charges, so it never has a last harvest. Give it Charges of 1 or more under Lifecycle → Charges, or untick Turns back into Farmland.`,
            `${PLANT_FIELD}: inputs: ${PLANT_FIELD}: is a planting that names no seeds; its inputs are the seeds the player puts in, so it needs at least one.`
        ]);
    });
});

/** The store holding the fixture's Farmland, Fields and plantings, nothing else. */
function hydrate() {
    const c = farmlandContent();
    useEntityStore.getState().hydrate({ items: c.items, tokens: c.tokens, effects: {}, recipePools: c.recipePools });
}
const syncPayload = () => syncFiles(useEntityStore.getState().recalculateEconomy({}));
const pool = (skill) => useEntityStore.getState().recipePools[skill];

describe('the Recipe editor: a planting\'s growing time', () => {
    beforeEach(hydrate);
    afterEach(() => {
        cleanup();
        useSimulationStore.getState().clearResults();
    });

    it('asks for a growing time, not a work time or XP, and writes plant.growMs', () => {
        useEntityStore.getState().focusRecipe(PLANT_FIELD);
        const { container } = render(React.createElement(RecipeEditor));
        const row = container.querySelector('[data-testid="planting-row"]');
        expect(row).toBeTruthy();
        expect(screen.queryByText('Build Time (ms)')).toBeNull();
        expect(screen.queryByText('XP')).toBeNull();
        expect(screen.getByText('Seeds')).toBeTruthy();
        expect(within(row).getByTestId('planting-unused').textContent).toMatch(/no Build Time or XP to set, and it needs nothing beside it, so no context/);
        // A planting reads no context, so the card does not ask for one; nor does it say a hero builds it.
        expect(container.querySelector('[data-testid="requires-context"]')).toBeNull();
        expect(container.querySelector('[data-testid="foundation-kinds-note"]').textContent).toMatch(/^A planting is offered on every Foundation of a ticked kind, whoever builds it/);
        expect(container.querySelector('[data-testid="builds-column"]').textContent).toMatch(/Grows into/);
        // The Field is a Farming planting on Construction's Farmland: no skill mismatch is shown.
        expect(container.querySelector('[data-testid="foundation-kinds"]').textContent).not.toMatch(/so this recipe will not appear/);
        expect(within(row).getByTestId('planting-note').textContent).toMatch(/FL Wheat Field turns back into Farmland after its last harvest \(3 harvests/);

        const input = within(row).getByLabelText('Grows for (min)');
        expect(input.value).toBe('0.5');
        fireEvent.change(input, { target: { value: '12.5' } });
        expect(pool('farming').find((r) => r.id === PLANT_FIELD).plant).toEqual({ growMs: 750_000 });
        fireEvent.change(input, { target: { value: '' } });
        expect(pool('farming').find((r) => r.id === PLANT_FIELD).plant).toEqual({});
        expect(within(container.querySelector('[data-testid="planting-row"]')).getByTestId('planting-fault').textContent)
            .toMatch(/a planting needs a growing time of more than 0/);
    });

    it('a Forestry planting has one too, and a Farmland build is made a planting, or back, from the row', () => {
        useEntityStore.getState().focusRecipe(PLANT_GROVE);
        const grove = render(React.createElement(RecipeEditor));
        expect(within(grove.container.querySelector('[data-testid="planting-row"]')).getByLabelText('Grows for (min)').value).toBe('0.83');
        cleanup();

        useEntityStore.getState().focusRecipe(BUILD_SHED);
        const { container } = render(React.createElement(RecipeEditor));
        expect(screen.getByText('Build Time (ms)')).toBeTruthy();
        expect(screen.getByText('Building cost')).toBeTruthy();
        expect(container.querySelector('[data-testid="requires-context"]')).toBeTruthy();
        expect(container.querySelector('[data-testid="foundation-kinds-note"]').textContent).toMatch(/^Tick a kind to make this a building recipe: a Construction hero builds/);
        fireEvent.click(container.querySelector('[data-planting-add]'));
        expect(pool('construction')[0].plant).toEqual({});
        expect(screen.queryByText('Build Time (ms)')).toBeNull();
        expect(container.querySelector('[data-testid="requires-context"]')).toBeNull();
        fireEvent.click(container.querySelector('[data-planting-remove]'));
        expect(pool('construction')[0].plant).toBeUndefined();
        expect(screen.getByText('Build Time (ms)')).toBeTruthy();
    });

    it('a planting with a context written shows it only to be removed', () => {
        const at = pool('farming').findIndex((r) => r.id === PLANT_FIELD);
        useEntityStore.getState().updateRecipe('farming', at, { requiresContext: [{ tag: 'anvil', minTier: 1, chargeCost: 0 }] });
        useEntityStore.getState().focusRecipe(PLANT_FIELD);
        const { container } = render(React.createElement(RecipeEditor));
        const block = container.querySelector('[data-testid="requires-context"]');
        expect(within(block).getByTestId('planting-context-unread').textContent).toMatch(/A planting needs nothing beside it, so the game never reads these/);
        fireEvent.click(within(block).getByTitle('Remove'));
        expect(pool('farming')[at].requiresContext).toEqual([]);
        expect(container.querySelector('[data-testid="requires-context"]')).toBeNull();
    });

    it('unticking every Foundation kind drops the growing time with it', () => {
        useEntityStore.getState().focusRecipe(PLANT_BUSH);
        const { container } = render(React.createElement(RecipeEditor));
        fireEvent.click(within(container.querySelector('[data-testid="foundation-kinds"]')).getByLabelText('Farmland'));
        const bush = pool('farming').find((r) => r.id === PLANT_BUSH);
        expect(bush.foundationKinds).toBeUndefined();
        expect(bush.plant).toBeUndefined();
    });
});

describe('the Token editor: turns back into Farmland', () => {
    beforeEach(hydrate);
    afterEach(cleanup);

    const open = (id) => {
        useEntityStore.getState().setActiveEntity(id, 'token');
        return render(React.createElement(TokenEditor)).container;
    };

    it('is ticked for the Field, names its planting, and unticking removes the field', () => {
        const container = open(FIELD);
        const box = container.querySelector('[data-field="returns-to-foundation"]');
        expect(box.checked).toBe(true);
        expect(container.querySelector('[data-field="returns-to-foundation-note"]').textContent).toMatch(/Grown from: fl_plant_wheat_field\./);
        fireEvent.click(box);
        expect('returnsToFoundation' in useEntityStore.getState().tokens[FIELD] && useEntityStore.getState().tokens[FIELD].returnsToFoundation !== undefined).toBe(false);
        fireEvent.click(container.querySelector('[data-field="returns-to-foundation"]'));
        expect(useEntityStore.getState().tokens[FIELD].returnsToFoundation).toBe(true);
    });

    it('says a Bush stays once grown, and warns when a ticked Token has no Charges', () => {
        const bush = open(BUSH);
        expect(bush.querySelector('[data-field="returns-to-foundation"]').checked).toBe(false);
        expect(bush.querySelector('[data-field="returns-to-foundation-note"]').textContent).toMatch(/stays once grown/);
        cleanup();
        useEntityStore.getState().updateToken(PATCH, { uses: null });
        const patch = open(PATCH);
        expect(patch.querySelector('[data-field="returns-to-foundation-fault"]').textContent).toMatch(/holds no Charges, so it never has a last harvest/);
        // Not offered on what never grows on Farmland as a harvest: a Farmland itself, a spawner.
        cleanup();
        expect(open(FARMLAND).querySelector('[data-field="returns-to-foundation"]')).toBeNull();
        cleanup();
        expect(open(ORCHARD).querySelector('[data-field="returns-to-foundation"]')).toBeNull();
    });
});

describe('Sync to Game carries both, edited in the editors, unchanged', () => {
    beforeEach(hydrate);
    afterEach(() => {
        cleanup();
        useSimulationStore.getState().clearResults();
    });

    it('writes plant and returnsToFoundation as authored, and a planting\'s unused time and XP stay as written', () => {
        const before = farmlandContent();
        const first = syncPayload();
        for (const id of [PLANT_FIELD, PLANT_BUSH, PLANT_ORCHARD, PLANT_GROVE]) {
            const written = first['tokenRecipes.json'].find((r) => r.id === id);
            expect(written.plant, id).toEqual(recipeOf(before, id).plant);
            expect(written.durationMs, id).toBe(0);
            expect(written.xp, id).toBe(0);
            expect(written.foundationKinds, id).toEqual(['farmland']);
        }
        expect(first['tokens.json'][FIELD].returnsToFoundation).toBe(true);
        expect(first['tokens.json'][PATCH].returnsToFoundation).toBe(true);
        expect('returnsToFoundation' in first['tokens.json'][BUSH]).toBe(false);

        // Edited in the editors, then synced, re-read and synced again: the same.
        useEntityStore.getState().focusRecipe(PLANT_FIELD);
        const { container } = render(React.createElement(RecipeEditor));
        fireEvent.change(within(container.querySelector('[data-testid="planting-row"]')).getByLabelText('Grows for (min)'), { target: { value: '45' } });
        cleanup();
        useEntityStore.getState().setActiveEntity(BUSH, 'token');
        fireEvent.click(render(React.createElement(TokenEditor)).container.querySelector('[data-field="returns-to-foundation"]'));
        const second = syncPayload();
        expect(second['tokenRecipes.json'].find((r) => r.id === PLANT_FIELD).plant).toEqual({ growMs: 2_700_000 });
        expect(second['tokens.json'][BUSH].returnsToFoundation).toBe(true);

        const reread = JSON.parse(JSON.stringify(second));
        const recipePools = {};
        for (const r of reread['tokenRecipes.json']) (recipePools[r.skill] ||= []).push(r);
        useEntityStore.getState().hydrate({ items: reread['items.json'], tokens: reread['tokens.json'], effects: reread['effects.json'], recipePools });
        const third = syncPayload();
        expect(JSON.stringify(third['tokenRecipes.json'])).toBe(JSON.stringify(second['tokenRecipes.json']));
        expect(JSON.stringify(third['tokens.json'])).toBe(JSON.stringify(second['tokens.json']));
    });
});

describe('the round trip on the command line: load, a pack, save and Sync to Game', () => {
    /** A throwaway copy of `data/` and the plan, with the fixture's Farmland content added to its data files. */
    function sandbox() {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fg-cms-farmland-'));
        tmpRoots.push(dir);
        fs.cpSync(path.join(root, 'data'), path.join(dir, 'data'), { recursive: true });
        fs.mkdirSync(path.join(dir, 'plan'));
        fs.copyFileSync(path.join(root, 'cms', 'plan', 'plan.json'), path.join(dir, 'plan', 'plan.json'));
        const c = farmlandContent();
        const file = (name) => path.join(dir, 'data', name);
        const read = (name) => JSON.parse(fs.readFileSync(file(name), 'utf8'));
        const write = (name, value) => fs.writeFileSync(file(name), JSON.stringify(value, null, 2));
        write('items.json', { ...read('items.json'), ...c.items });
        const { [BUSH]: _bush, ...tokens } = c.tokens;
        write('tokens.json', { ...read('tokens.json'), ...tokens });
        write('tokenRecipes.json', [...read('tokenRecipes.json'), ...c.recipes.filter((r) => r.id !== PLANT_BUSH)]);
        return dir;
    }
    const cms = async (dir, ...argv) => {
        const out = [];
        const err = [];
        const code = await runCli([...argv, `--sandbox=${dir}`], { root, load, out: (s) => out.push(s), err: (s) => err.push(s) });
        return { code, out: out.join('\n'), err: err.join('\n') };
    };
    const wsOf = (dir) => readWorkspaceFile(path.join(dir, 'workspace', 'workspace.json'));
    const recipeIn = (ws, id) => Object.values(ws.recipePools).flat().find((r) => r.id === id);

    it('a planting and a Field come through every step with their fields', async () => {
        const dir = sandbox();
        expect((await cms(dir, 'restore')).code).toBe(0);
        const loaded = wsOf(dir).workspace;
        expect(recipeIn(loaded, PLANT_FIELD).plant).toEqual({ growMs: 30_000 });
        expect(loaded.tokens[FIELD].returnsToFoundation).toBe(true);

        // A pack edits the Field's planting and brings the Bush's, its Bush marked to turn back.
        const c = farmlandContent();
        const current = recipeIn(seedStoredWorkspace(loaded), PLANT_FIELD);
        const inbox = path.join(dir, 'incoming');
        fs.mkdirSync(inbox);
        const file = path.join(inbox, 'farmland-trip.json');
        fs.writeFileSync(file, JSON.stringify(pack('farmland-trip', [
            { op: 'edit', kind: 'recipe', id: PLANT_FIELD, value: { ...current, plant: { growMs: 90_000 } }, fingerprint: fingerprint(current), note: 'test' },
            create('recipe', recipeOf(c, PLANT_BUSH)),
            create('token', { ...c.tokens[BUSH], returnsToFoundation: true })
        ]), null, 2));
        const checked = await cms(dir, 'pack', 'check', file);
        expect(checked.code, checked.err).toBe(0);
        const applied = await cms(dir, 'pack', 'apply', file);
        expect(applied.code, applied.err).toBe(0);

        // Saved: the workspace file on disk holds them.
        const saved = wsOf(dir).workspace;
        expect(recipeIn(saved, PLANT_FIELD).plant).toEqual({ growMs: 90_000 });
        expect(recipeIn(saved, PLANT_BUSH).plant).toEqual({ growMs: 20_000 });
        expect(saved.tokens[BUSH].returnsToFoundation).toBe(true);

        const synced = await cms(dir, 'sync');
        expect(synced.code, synced.err).toBe(0);
        const recipes = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'tokenRecipes.json'), 'utf8'));
        const tokens = JSON.parse(fs.readFileSync(path.join(dir, 'data', 'tokens.json'), 'utf8'));
        expect(recipes.find((r) => r.id === PLANT_FIELD)).toMatchObject({ plant: { growMs: 90_000 }, foundationKinds: ['farmland'], durationMs: 0, xp: 0 });
        expect(recipes.find((r) => r.id === PLANT_BUSH)).toMatchObject({ plant: { growMs: 20_000 }, durationMs: 0, xp: 0 });
        expect(recipes.find((r) => r.id === PLANT_GROVE).plant).toEqual({ growMs: 50_000 });
        expect(tokens[FIELD].returnsToFoundation).toBe(true);
        expect(tokens[BUSH].returnsToFoundation).toBe(true);
        expect('returnsToFoundation' in tokens[ORCHARD]).toBe(false);
    }, 120_000);
});
