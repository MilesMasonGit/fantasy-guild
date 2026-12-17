// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { asLoaded } from './fixtures/shippedAsLoaded.js';
import React from 'react';
import { render, cleanup, fireEvent, within } from '@testing-library/react';

import { useEntityStore, makeLifecycleBlock, TOKEN_LIFECYCLE_BLOCKS } from '../../cms/src/stores/useEntityStore';
import { useSimulationStore } from '../../cms/src/stores/useSimulationStore';
import { syncFiles } from '../../cms/src/engine/recipeSync';
import { auditConnectivity } from '../../cms/src/engine/connectivityAuditor.js';
import { masteryFindings as cmsMasteryFindings, masteryLadderOf as cmsLadderOf } from '../../cms/src/utils/constants';
import { masteryFindings } from '../systems/core/masteryRule.js';
import { masteryLadderOf, normaliseMasteryLadder } from '../config/registries/mastery.js';
import { validatePack, currentValue, setValue, KINDS, MASTERY_LADDER_ID } from '../../cms/src/engine/changePacks.js';
import { compareSync } from '../../cms/src/engine/syncGuard.js';
import MasteryLadderPage from '../../cms/src/components/mastery/MasteryLadderPage.jsx';
import { auditContent } from '../systems/core/ContentAudit.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import RecipeEditor from '../../cms/src/components/editors/RecipeEditor.jsx';
import TokenEditor from '../../cms/src/components/editors/TokenEditor.jsx';
import { workspaceFromFiles } from './fixtures/cmsWorkspace.js';

/**
 * Science in the CMS: a Laboratory block (the highest node level it studies); the one Mastery Ladder
 * and its curve, on their own page, carried through Sync to `data/masteryLadder.json` and a reload
 * exactly as written, and by change pack; a rare-table entry's mastery level; the old per-kind
 * tracks shown only to be removed; and the audit lines, the game's own rule in both the boot audit
 * and the Economy Audit.
 *
 * ⚠️ No real workspace: the store's persistence is a no-op here (TESTING, "The CMS").
 */

const DATA = path.resolve(__dirname, '../../data');
const FILES = ['items.json', 'tokens.json', 'tokenRecipes.json', 'effects.json'];
const read = (file) => fs.readFileSync(path.join(DATA, file), 'utf8').replace(/\r\n/g, '\n');
const raw = Object.fromEntries(FILES.map((f) => [f, asLoaded(f, read(f))]));

const loadShipped = () => useEntityStore.getState().hydrate(workspaceFromFiles(
    Object.fromEntries(FILES.map((f) => [f, JSON.parse(raw[f])]))
));
const syncPayload = () => syncFiles(useEntityStore.getState().recalculateEconomy({}));
const serialise = (files) => Object.fromEntries(FILES.map((f) => [f, JSON.stringify(files[f], null, 2)]));
const reload = (text) => useEntityStore.getState().hydrate(workspaceFromFiles(
    Object.fromEntries(FILES.map((f) => [f, JSON.parse(text[f])]))
));
const LADDER_FILE = 'masteryLadder.json';

const noStorage = { getItem: () => null, setItem: () => {}, removeItem: () => {} };
let storedBefore;
beforeAll(() => {
    storedBefore = globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null;
    useEntityStore.persist.setOptions({ storage: noStorage });
});
beforeEach(() => loadShipped());
afterEach(() => {
    cleanup();
    useSimulationStore.getState().clearResults();
    expect(globalThis.localStorage?.getItem('fantasy-guild-cms-v2') ?? null).toBe(storedBefore);
});

const worksAsLab = [{ id: 'stm_cms_lab_works', keyword: 'station', payload: { skill: 'science', stationKind: 'laboratory' } }];
const YIELD = { id: 'fx_cms_sc_yield', name: 'Fixture Keen', statements: [{ id: 'stm_cms_sc_yield', keyword: 'provides', payload: { type: 'YIELD', bucket: 'percentage', value: 0.1 } }] };
const SPEED = { id: 'fx_cms_sc_speed', name: 'Fixture Quick', statements: [{ id: 'stm_cms_sc_speed', keyword: 'provides', payload: { type: 'WORK_TIME', bucket: 'percentage', value: -0.1 } }] };
const SPAWN = { id: 'fx_cms_sc_spawn', name: 'Fixture Sprout', statements: [{ id: 'stm_cms_sc_spawn', keyword: 'spawns', payload: { typeId: 'token_oak_tree' } }] };
const withEffects = () => useEntityStore.setState((s) => ({ effects: { ...s.effects, [YIELD.id]: YIELD, [SPEED.id]: SPEED } }));

function openToken(id, key) {
    useEntityStore.getState().setActiveEntity(id, 'token');
    const { container } = render(React.createElement(TokenEditor));
    return () => container.querySelector(`[data-block="${key}"]`);
}

describe('the vocabulary comes from the game', () => {
    it('Laboratory is a lifecycle block and a new one reaches level 20; no new mastery track is offered', () => {
        expect(TOKEN_LIFECYCLE_BLOCKS).toEqual(expect.arrayContaining(['laboratory', 'mastery']));
        expect(makeLifecycleBlock('laboratory')).toEqual({ maxLevel: 20 });
        expect(makeLifecycleBlock('mastery')).toBeUndefined();
        expect(cmsLadderOf).toBe(masteryLadderOf);
        expect(cmsMasteryFindings).toBe(masteryFindings);
        expect(KINDS).toContain('masteryLadder');
    });
});

describe('⭐ the Laboratory block on a Token', () => {
    it('a Laboratory\'s level is written as typed and round-trips through Sync', () => {
        const store = useEntityStore.getState();
        const lab = store.addToken({ name: 'Fixture Lab', statements: worksAsLab, config: { skill: 'science', skillRequired: 1, cycleTimeMs: 4000, xp: 2, inputs: [], outputs: [] } });
        const block = openToken(lab, 'laboratory');
        fireEvent.click(within(block()).getByText('Add'));
        expect(useEntityStore.getState().tokens[lab].laboratory).toEqual({ maxLevel: 20 });
        fireEvent.change(within(block()).getByLabelText('Studies nodes up to level'), { target: { value: '40' } });
        expect(useEntityStore.getState().tokens[lab].laboratory).toEqual({ maxLevel: 40 });
        const first = syncPayload();
        expect(first['tokens.json'][lab].laboratory).toEqual({ maxLevel: 40 });
        const text = serialise(first);
        reload(text);
        const second = syncPayload();
        for (const f of FILES) expect(JSON.stringify(second[f], null, 2)).toBe(text[f]);
    });

    it('a Laboratory\'s Recipes section says it runs no recipe, never that its pool is empty, as a Hideout\'s does', () => {
        const lab = useEntityStore.getState().addToken({ name: 'Fixture Lab', statements: worksAsLab, config: { skill: 'science', skillRequired: 1, cycleTimeMs: 4000, xp: 2, inputs: [], outputs: [] } });
        useEntityStore.getState().setActiveEntity(lab, 'token');
        const { container } = render(React.createElement(TokenEditor));
        const text = container.querySelector('[data-testid="station-kind"]').parentElement.textContent;
        expect(text).toMatch(/A Laboratory runs no recipe, of Science or any skill: it studies the node the player picks on its card/);
        expect(text).not.toMatch(/The pool is empty/);
        expect(text).not.toMatch(/The player picks which one/);
    });
});

describe('⭐ the old per-kind tracks: shown only to be removed', () => {
    it('a node with no track shows no Mastery block at all, so none can be added', () => {
        const block = openToken('token_copper_ore_vein', 'mastery');
        expect(block()).toBeNull();
    });

    it('a Token still holding one says it is retired, and Remove drops it from the synced file', () => {
        useEntityStore.setState((s) => ({ tokens: { ...s.tokens, token_copper_ore_vein: { ...s.tokens.token_copper_ore_vein, mastery: { ranks: [{ points: 5, effectId: YIELD.id }] } } } }));
        const block = openToken('token_copper_ore_vein', 'mastery');
        expect(block().querySelector('[data-mastery-retired]').textContent).toMatch(/no\s+longer reads.*one Mastery Ladder/s);
        fireEvent.click(within(block()).getByText('Remove'));
        expect(JSON.stringify(syncPayload()['tokens.json'].token_copper_ore_vein)).not.toContain('"mastery"');
    });

    it('a crop shows no Mastery row; a recipe still holding a track shows it retired, with Remove', () => {
        // A fixture crop, as a Field's crop is written, whether or not the content still has a Field.
        useEntityStore.getState().addRecipe('farming', {
            name: 'Fixture Crop', stationKinds: ['field'], inputs: [{ itemId: 'item_wheat_seed', quantity: 1 }],
            outputs: [{ itemId: 'item_wheat', chance: 100, minQty: 1, maxQty: 1 }], crop: { growMs: 3600000, harvests: 4 }
        });
        const pool = useEntityStore.getState().recipePools.farming;
        const id = pool[pool.length - 1].id;
        useEntityStore.getState().focusRecipe(id);
        let view = render(React.createElement(RecipeEditor));
        expect(view.container.querySelector('[data-testid="crop-row"]')).not.toBeNull();
        expect(view.container.querySelector('[data-testid="crop-mastery-row"]')).toBeNull();
        cleanup();
        useEntityStore.setState((s) => ({ recipePools: { ...s.recipePools, farming: s.recipePools.farming.map((r) => (r.id === id ? { ...r, mastery: { ranks: [] } } : r)) } }));
        useEntityStore.getState().focusRecipe(id);
        view = render(React.createElement(RecipeEditor));
        const row = view.container.querySelector('[data-testid="crop-mastery-row"]');
        expect(row.querySelector('[data-mastery-retired]')).toBeTruthy();
        fireEvent.click(within(row).getByText('Remove'));
        expect(useEntityStore.getState().recipePools.farming.find((r) => r.id === id).mastery).toBeUndefined();
    });
});

describe('⭐ the Mastery Ladder page', () => {
    const page = () => render(React.createElement(MasteryLadderPage, { setCurrentView: () => {} })).container;

    it('starts the ladder, sets its curve and steps, and Sync writes them in level order, blank rows left out', () => {
        withEffects();
        const el = page();
        expect(useEntityStore.getState().masteryLadder).toBeNull();
        expect(syncPayload()[LADDER_FILE]).toBeUndefined();
        fireEvent.click(within(el).getByText('Start the ladder'));
        expect(useEntityStore.getState().masteryLadder).toEqual({ curve: {}, ladder: [] });
        fireEvent.change(el.querySelector('[data-mastery-first]'), { target: { value: '12' } });
        fireEvent.change(el.querySelector('[data-mastery-pct]'), { target: { value: '4' } });
        expect(el.querySelector('[data-mastery-readout]').textContent).toMatch(/level 5 at 50 XP/);
        expect(el.querySelector('[data-mastery-readout]').textContent).toMatch(/\(1 XP a study/);
        fireEvent.change(el.querySelector('[data-mastery-per-study]'), { target: { value: '2' } });
        expect(el.querySelector('[data-mastery-readout]').textContent).toMatch(/\(2 XP a study/);
        fireEvent.click(within(el).getByText('Add a step'));
        fireEvent.click(within(el).getByText('Add a step'));
        fireEvent.click(within(el).getByText('Add a step'));
        const steps = () => el.querySelectorAll('[data-mastery-step]');
        expect([...steps()].map((r) => r.querySelector('[data-mastery-level]').value)).toEqual(['5', '10', '15']);
        fireEvent.change(steps()[0].querySelector('[data-mastery-effect]'), { target: { value: YIELD.id } });
        fireEvent.change(steps()[1].querySelector('[data-mastery-level]'), { target: { value: '25' } });
        fireEvent.change(steps()[1].querySelector('[data-mastery-effect]'), { target: { value: SPEED.id } });
        // Its rule is said under the step.
        expect(steps()[0].textContent).toMatch(/Increases .*loot by/);
        const written = syncPayload()[LADDER_FILE];
        expect(written).toEqual({
            curve: { firstLevelXp: 12, stepPct: 4, xpPerStudy: 2 },
            ladder: [{ level: 5, effectId: YIELD.id, scale: 1 }, { level: 25, effectId: SPEED.id, scale: 1 }]
        });
        // The file the game reads it from: the same steps, the curve as typed.
        expect(normaliseMasteryLadder(written)).toEqual({ curve: { firstLevelXp: 12, stepPct: 4, xpPerStudy: 2 }, ladder: written.ladder });
        fireEvent.click(steps()[0].querySelector('[data-mastery-remove]'));
        expect(syncPayload()[LADDER_FILE].ladder).toEqual([{ level: 25, effectId: SPEED.id, scale: 1 }]);
    });

    it('round-trips: a reload from the files written makes the same files again', () => {
        withEffects();
        useEntityStore.getState().setMasteryCurve({ firstLevelXp: 10, stepPct: 5 });
        useEntityStore.getState().setMasteryStep(-1, { level: 25, effectId: SPEED.id, scale: 2 });
        useEntityStore.getState().setMasteryStep(-1, { level: 5, effectId: YIELD.id, scale: 1 });
        const first = syncPayload();
        const text = JSON.stringify(first[LADDER_FILE], null, 2);
        useEntityStore.getState().hydrate({ ...workspaceFromFiles(Object.fromEntries(FILES.map((f) => [f, JSON.parse(serialise(first)[f])]))), effects: useEntityStore.getState().effects, masteryLadder: JSON.parse(text) });
        expect(JSON.stringify(syncPayload()[LADDER_FILE], null, 2)).toBe(text);
    });

    it('says what cannot work: a step at no level, a missing effect, a rule mastery cannot carry', () => {
        useEntityStore.setState((s) => ({ effects: { ...s.effects, [SPAWN.id]: SPAWN }, masteryLadder: { curve: {}, ladder: [
            { level: 0, effectId: SPAWN.id, scale: 1 }, { level: 10, effectId: 'fx_gone', scale: 1 }, { level: 20, effectId: SPAWN.id, scale: 1 }
        ] } }));
        const text = page().querySelector('[data-mastery-findings]').textContent;
        expect(text).toMatch(/at "0", no mastery level/);
        expect(text).toMatch(/"fx_gone", which does not exist/);
        expect(text).toMatch(/spawns rule, which mastery cannot carry/);
        useEntityStore.setState((s) => ({ masteryLadder: { ...s.masteryLadder, curve: { xpPerStudy: -2 } } }));
        expect(page().textContent).toMatch(/mastery XP a study is "-2", which is not a whole number from 1: 1 is read instead/);
    });

    it('the Sync guard counts its steps', () => {
        withEffects();
        useEntityStore.getState().setMasteryStep(-1, { level: 5, effectId: YIELD.id, scale: 1 });
        const incoming = syncPayload();
        const diff = compareSync({}, incoming);
        expect(diff.added.mastery.map((r) => r.id)).toEqual([`5:${YIELD.id}`]);
    });
});

describe('⭐ the Mastery Ladder by change pack', () => {
    const pack = (entry) => ({ format: 'fantasy-guild-change-pack', version: 1, id: 'ladder-pack', title: 'Ladder', asked: 'the ladder', createdAt: '2026-11-28T12:00:00Z', entries: [{ note: 'the ladder', ...entry }] });
    const good = { curve: { firstLevelXp: 10, stepPct: 5 }, ladder: [{ level: 5, effectId: YIELD.id, scale: 1 }, { level: 99, effectId: SPEED.id }] };

    it('one record, id masteryLadder: a create is taken; a level no kind reaches, another id or a delete is refused', () => {
        expect(validatePack(pack({ op: 'create', kind: 'masteryLadder', id: MASTERY_LADDER_ID, value: good }))).toEqual({ ok: true });
        const bad = validatePack(pack({ op: 'create', kind: 'masteryLadder', id: 'ladder', value: { ladder: [{ level: 120, effectId: YIELD.id }, { level: 5, effectId: '' }], curve: { firstLevelXp: 0, xpPerStudy: 0.5 } } }));
        expect(bad.ok).toBe(false);
        expect(bad.errors.join(' ')).toMatch(/"id" must be "masteryLadder"/);
        expect(bad.errors.join(' ')).toMatch(/whole mastery level from 1 to 99/);
        expect(bad.errors.join(' ')).toMatch(/"effectId" must name a library effect/);
        expect(bad.errors.join(' ')).toMatch(/firstLevelXp" must be a number above 0/);
        expect(bad.errors.join(' ')).toMatch(/xpPerStudy" must be a whole number from 1/);
        expect(validatePack(pack({ op: 'create', kind: 'masteryLadder', id: MASTERY_LADDER_ID, value: { ...good, curve: { ...good.curve, xpPerStudy: 3 } } }))).toEqual({ ok: true });
        expect(validatePack(pack({ op: 'delete', kind: 'masteryLadder', id: MASTERY_LADDER_ID, fingerprint: 'fp:0123456789abcdef' })).errors.join(' ')).toMatch(/cannot be deleted/);
    });

    it('applied, it is the workspace\'s ladder', () => {
        const ws = useEntityStore.getState();
        expect(currentValue(ws, 'masteryLadder', MASTERY_LADDER_ID)).toBeNull();
        const patch = setValue(ws, 'masteryLadder', MASTERY_LADDER_ID, good);
        expect(patch.masteryLadder.ladder.map((r) => r.level)).toEqual([5, 99]);
        expect(currentValue(patch, 'masteryLadder', MASTERY_LADDER_ID)).toEqual(patch.masteryLadder);
    });
});

describe('⭐ a rare-table entry\'s mastery level', () => {
    it('the Mastery field writes masteryLevel on the entry, and blank takes it off', () => {
        useEntityStore.setState((s) => ({ tokens: { ...s.tokens, token_copper_ore_vein: { ...s.tokens.token_copper_ore_vein, rareTable: { chance: 1, entries: [{ itemId: 'item_copper_ore', weight: 1, minQty: 1, maxQty: 1 }] } } } }));
        useEntityStore.getState().setActiveEntity('token_copper_ore_vein', 'token');
        const { container } = render(React.createElement(TokenEditor));
        const field = () => container.querySelector('[data-rare-mastery] input');
        fireEvent.change(field(), { target: { value: '99' } });
        expect(useEntityStore.getState().tokens.token_copper_ore_vein.rareTable.entries[0].masteryLevel).toBe(99);
        expect(syncPayload()['tokens.json'].token_copper_ore_vein.rareTable.entries[0].masteryLevel).toBe(99);
        fireEvent.change(field(), { target: { value: '' } });
        expect(useEntityStore.getState().tokens.token_copper_ore_vein.rareTable.entries[0].masteryLevel).toBeUndefined();
    });
});

describe('the audit lines', () => {
    const effects = { [YIELD.id]: YIELD, [SPAWN.id]: SPAWN };

    it('a well-formed ladder and a node with no track say nothing; an old track and a mastery find that never opens are named', () => {
        const vein = { id: 'v', name: 'Vein', tokenType: 'resource', config: { skill: 'mining', skillRequired: 1 } };
        expect(masteryFindings({ tokens: { v: vein }, effects, ladder: { ladder: [{ level: 5, effectId: YIELD.id }] } })).toEqual([]);
        const out = masteryFindings({
            tokens: {
                v: { ...vein, mastery: { ranks: [] } },
                st: { id: 'st', name: 'Kitchen', tokenType: 'station', statements: [{ keyword: 'station', payload: { skill: 'cooking' } }], config: { skill: 'cooking' }, rareTable: { chance: 1, entries: [{ itemId: 'x', weight: 1, masteryLevel: 99 }] } }
            },
            effects,
            recipes: [{ id: 'r', name: 'Wheat', crop: {}, mastery: { ranks: [] } }]
        });
        const by = (id) => out.filter(f => f.entityId === id).map(f => f.message).join(' ');
        expect(by('v')).toMatch(/no longer reads/);
        expect(by('r')).toMatch(/no longer reads/);
        expect(by('st')).toMatch(/has no mastery/);
    });

    it('a Laboratory block on what is no Laboratory, a level that is no whole number', () => {
        const out = masteryFindings({ tokens: {
            a: { id: 'a', name: 'Shed', laboratory: { maxLevel: 20 } },
            b: { id: 'b', name: 'Lab', statements: worksAsLab, laboratory: { maxLevel: 'high' } }
        }, effects });
        expect(out.find(f => f.entityId === 'a').message).toMatch(/does not work as a Laboratory/);
        expect(out.find(f => f.entityId === 'b').message).toMatch(/"high", which is not a whole level/);
    });

    it('a well-formed Laboratory draws no line: it runs no recipe, so Science needs no recipe pool', () => {
        registerTokenTypes({ fixture_cms_sc_lab: {
            id: 'fixture_cms_sc_lab', name: 'Fixture Audit Lab', tokenType: 'station', rarity: 'common', uses: null, sprite: 't_alembic_small', requiresHero: true,
            config: { skill: 'science', skillRequired: 1, cycleTimeMs: 10000, xp: 2, inputs: [], outputs: [] }, laboratory: { maxLevel: 20 }, statements: worksAsLab
        } });
        expect(auditContent().filter(f => JSON.stringify(f).includes('fixture_cms_sc_lab'))).toEqual([]);
    });

    it('the boot audit and the Economy Audit carry the same lines', () => {
        registerEffects({ [YIELD.id]: YIELD });
        registerTokenTypes({ fixture_cms_sc_vein: { id: 'fixture_cms_sc_vein', name: 'Fixture Old Vein', tokenType: 'resource', config: { skill: 'mining', skillRequired: 1 }, mastery: { ranks: [{ points: 5, effectId: YIELD.id }] } } });
        const boot = auditContent().filter(f => /Fixture Old Vein|fixture_cms_sc_vein/.test(JSON.stringify(f)));
        expect(boot.some(f => /no longer reads/.test(JSON.stringify(f)))).toBe(true);
        const store = useEntityStore.getState();
        const tokens = { ...store.tokens, fixture_cms_sc_vein: { id: 'fixture_cms_sc_vein', name: 'Fixture Old Vein', tokenType: 'resource', config: { skill: 'mining' }, mastery: { ranks: [{ points: 5, effectId: YIELD.id }] } } };
        const cms = auditConnectivity({ items: store.items, tokens, recipes: {}, effects: { ...store.effects, [YIELD.id]: YIELD } });
        expect(cms.some(i => i.entityId === 'fixture_cms_sc_vein' && /No longer reads/i.test(i.details))).toBe(true);
    });
});
