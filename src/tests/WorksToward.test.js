// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import * as Flags from '../systems/board/Flags.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as Hideouts from '../systems/board/Hideouts.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as BoardState from '../systems/board/BoardState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { getTokenType, getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { isPlantingRecipe } from '../config/registries/tokenConstants.js';
import { resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { MatFitProvider } from '../ui/components/board/MatFitContext.jsx';
import { MatBoard } from '../ui/components/board/MatBoard.jsx';
import { HOVER_REST_MS, RING_REST_MS } from '../ui/components/board/hoverRest.js';
import { worksTowardOf, hoverBubbleOf, LIVE_DROP_READERS } from '../ui/components/board/dropBubble.js';
import { placeAt, clearMat } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystem.js'));
vi.mock('../systems/progression/RegistryManager.js', () => import('./fixtures/mocks/registryManager.js'));

/**
 * ⭐ **The hover bubble shows what a Token works toward** (owner 2026-12-06): besides a producer's
 * most likely loot, a Hideout's chosen camp, a Laboratory's kind, a Foundation's building and a
 * shrine's prayer. Nothing while the choice still waits (its "Pick ..." says so).
 */

const chosen = (extra) => ({ show: true, pulsing: false, recipe: null, isFoundation: false, isField: false, isHideout: false, isLaboratory: false, ...extra });
const readersWith = (extra) => ({ ...LIVE_DROP_READERS, ...extra });

describe('the rule, pure', () => {
    it('⭐ a Hideout: its chosen camp', () => {
        const readers = readersWith({ instanceOf: (id) => (id === 'h' ? { id: 'h', stealFrom: 'c' } : id === 'c' ? { id: 'c', typeId: 'camp_type' } : null) });
        expect(worksTowardOf('h', 'hideout', chosen({ isHideout: true }), readers)).toEqual(['camp_type']);
        // The camp gone: nothing to show.
        expect(worksTowardOf('h', 'hideout', chosen({ isHideout: true }), readersWith({ instanceOf: (id) => (id === 'h' ? { id: 'h', stealFrom: 'c' } : null) }))).toBeNull();
    });

    it('⭐ a Laboratory: its kind, by the kind\'s own art, else the Token the kind is seen in', () => {
        const someType = Object.values(getAllTokenTypes())[0].id;
        const lab = { id: 'l' };
        const asType = readersWith({ instanceOf: () => lab, labKind: () => someType, labCandidates: () => [] });
        expect(worksTowardOf('l', 'lab', chosen({ isLaboratory: true }), asType)).toEqual([someType]);
        const crop = readersWith({ instanceOf: () => lab, labKind: () => 'crop_kind', labCandidates: () => [{ kind: 'crop_kind', typeId: 'field_type' }] });
        expect(worksTowardOf('l', 'lab', chosen({ isLaboratory: true }), crop)).toEqual(['field_type']);
    });

    it('⭐ a Foundation: the building it is set to build', () => {
        const recipe = { skill: 'construction', outputs: [{ tokenId: 'token_workbench', chance: 100 }] };
        expect(worksTowardOf('f', 'foundation', chosen({ isFoundation: true, recipe }), readersWith({ instanceOf: () => ({ id: 'f' }) }))).toEqual(['token_workbench']);
    });

    it('⭐ Farmland: what grows in it, as the Token it grows into', () => {
        const recipe = { skill: 'farming', foundationKinds: ['farmland'], plant: { growMs: 60000 }, outputs: [{ tokenId: 'token_wheat_patch', chance: 100 }] };
        expect(worksTowardOf('f', 'farmland', chosen({ isFoundation: true, isPlanting: true, recipe }), readersWith({ instanceOf: () => ({ id: 'f' }) }))).toEqual(['token_wheat_patch']);
    });

    it('⭐ a shrine: its prayer, as what it offers (a prayer makes nothing)', () => {
        const recipe = { skill: 'faith', offering: { litMs: 60000 }, outputs: [], inputs: [{ itemId: 'oak', quantity: 2 }, { itemId: 'charcoal', quantity: 1 }] };
        const readers = readersWith({ instanceOf: () => ({ id: 's' }) });
        expect(worksTowardOf('s', 'shrine', chosen({ recipe }), readers)).toEqual(['oak', 'charcoal']);
        expect(hoverBubbleOf('s', 'shrine', chosen({ recipe }), readers)).toEqual(['oak', 'charcoal']);
    });

    it('⭐ a choice still waiting shows nothing: its "Pick ..." speaks', () => {
        const readers = readersWith({ instanceOf: () => ({ id: 'x', stealFrom: 'c' }), labKind: () => 'k' });
        for (const gear of [chosen({ isHideout: true }), chosen({ isLaboratory: true }), chosen({ isFoundation: true, recipe: { outputs: [{ tokenId: 'b' }] } })]) {
            expect(worksTowardOf('x', 't', { ...gear, pulsing: true }, readers)).toBeNull();
        }
        expect(worksTowardOf('x', 't', null, readers)).toBeNull();
    });

    it('a producer\'s station recipe is no prayer: its most likely loot, as before', () => {
        const recipe = { skill: 'smithing', outputs: [{ itemId: 'bar', chance: 100 }], inputs: [{ itemId: 'ore', quantity: 1 }] };
        expect(worksTowardOf('x', 't', chosen({ recipe }), readersWith({ instanceOf: () => ({ id: 'x' }) }))).toBeNull();
    });
});

beforeAll(() => Flags.init());
afterAll(() => { Flags.teardown(); resetMatTuning(); });
beforeEach(() => {
    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    SpawnerSystem.resetAlerts();
    GameState.state.heroes = [];
    clearMat();
});
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('⭐ on the mat, rested on: the bubble shows what each works toward', () => {
    const h = React.createElement;
    const later = (ms) => act(() => { vi.advanceTimersByTime(ms); });
    const bubbleOf = (c, id) => c.querySelector(`[data-token-speech="${id}"] [data-drop-bubble]`);

    function mount() {
        const view = render(h(DeckDndProvider, null, h(MatFitProvider, { value: 1 }, h(MatBoard))));
        const root = view.container.querySelector('[data-mat-board]');
        root.getBoundingClientRect = () => ({ left: 0, top: 0, width: matW(), height: matH(), right: matW(), bottom: matH(), x: 0, y: 0 });
        return { ...view, root };
    }
    const rest = (root, t) => {
        fireEvent.pointerMove(root, { clientX: t.x, clientY: t.y });
        later(HOVER_REST_MS + RING_REST_MS);
    };
    const away = (root) => {
        fireEvent.pointerMove(root, { clientX: 5, clientY: 5 });
        later(HOVER_REST_MS + RING_REST_MS);
    };

    it('⭐ a Hideout its camp, a Laboratory its kind, a Foundation its building, a shrine its prayer', () => {
        vi.useFakeTimers();
        const all = Object.values(getAllTokenTypes());
        const shown = {};

        // A Hideout beside a camp it may rob.
        const hideoutDef = all.find(d => Hideouts.isHideout(d));
        const campDef = all.find(d => d.spawner && !Hideouts.isBossCampType(d.id) && Hideouts.robbedEnemyOfType(d.id));
        expect(hideoutDef).toBeTruthy();
        expect(campDef).toBeTruthy();
        const hideout = placeAt(hideoutDef.id, 300, 400);
        const camp = placeAt(campDef.id, 380, 400);
        expect(Hideouts.setTarget(hideout, camp.id)).toBe(true);

        // A Laboratory beside a node of a kind it may study.
        const labDef = all.find(d => Laboratories.isLaboratory(d));
        expect(labDef).toBeTruthy();
        const lab = placeAt(labDef.id, 900, 400);
        let kind = null;
        for (const d of all.filter(x => /_vein$|_tree$/.test(x.id))) {
            const node = placeAt(d.id, 980, 400);
            kind = Laboratories.kindsInReach(lab)[0] ?? null;
            if (kind) break;
            BoardState.removeToken(node.id);
        }
        expect(kind).toBeTruthy();
        expect(Laboratories.setStudyKind(lab, kind)).toBe(true);

        // A Foundation with its building chosen (not Farmland: what it grows is planted, not picked).
        const foundationDef = all.find(d => d.foundation && StationRecipe.poolFor(d).some(r => !isPlantingRecipe(r)));
        expect(foundationDef).toBeTruthy();
        const foundation = placeAt(foundationDef.id, 300, 800);
        const build = StationRecipe.poolFor(foundationDef).find(r => !isPlantingRecipe(r));
        StationRecipe.setSelectedRecipe(foundation, build.id, foundationDef);

        // A shrine with its prayer chosen.
        const shrineDef = all.find(d => StationRecipe.poolFor(d).some(r => r.skill === 'faith'));
        expect(shrineDef).toBeTruthy();
        const shrine = placeAt(shrineDef.id, 900, 800);
        const prayer = StationRecipe.poolFor(shrineDef).find(r => r.skill === 'faith');
        StationRecipe.setSelectedRecipe(shrine, prayer.id, shrineDef);

        const { container, root } = mount();
        const expected = {
            hideout: [hideout, campDef.id],
            lab: [lab, getTokenType(kind) ? kind : Laboratories.candidatesOf(lab).find(c => c.kind === kind).typeId],
            foundation: [foundation, build.outputs.find(o => o.anchor)?.tokenId || build.outputs[0].tokenId],
            shrine: [shrine, prayer.inputs.map(i => i.itemId).join(' ')]
        };
        for (const [what, [t, want]] of Object.entries(expected)) {
            expect(bubbleOf(container, t.id), `${what} at rest`).toBeNull();
            rest(root, t);
            const bubble = bubbleOf(container, t.id);
            expect(bubble, what).not.toBeNull();
            expect(bubble.getAttribute('data-drop-bubble'), what).toBe(want);
            expect(bubble.querySelectorAll('[data-bubble-sprite]').length, what).toBeGreaterThan(0);
            shown[what] = true;
            away(root);
        }
        expect(Object.keys(shown)).toHaveLength(4);
    });
});
