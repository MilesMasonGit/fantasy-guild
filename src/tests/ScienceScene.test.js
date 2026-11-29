import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as Mastery from '../systems/progression/Mastery.js';
import { resetMatTuning } from '../config/matTuning.js';
import { setUpScienceScene, masteryKindsOnMat, setMasteryLevel, QA_OAK } from '../ui/dev/scienceScene.js';
import * as RareTables from '../systems/board/RareTables.js';
import * as Placement from '../systems/board/Placement.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import { getTokenType, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * The QA panel's Laboratory scene, played through the real loop: one click lays out a Laboratory with
 * its scientist, a University and the QA Oaks; once an Oak is picked the Oak kind's level rises on
 * the QA ladder (a study a level) and every QA Oak, the far one too, takes its steps. The panel's
 * mastery level, set by hand, shows its boost on every Token of that kind and only that kind.
 * ⚠️ Deleted with the scene once the eye-check is accepted.
 */

const step = (ms) => { for (let t = 0; t < ms; t += 100) GameLoop.runHandlers(100); };

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    SettingsManager.init();
    EngineBootstrap.init();
    GameLoop.stop();
});
afterEach(() => { GameLoop.stop(); resetMatTuning(); });
afterAll(() => resetMasteryLadder());

describe('the Laboratory scene', () => {
    it('lays out the Laboratory, its scientist, the University, the QA Oaks and a Wolf, nothing chosen; a pick studies and every Oak climbs', () => {
        GameState.initNew();
        InventoryManager.init();
        TileModifiers.clearAll();
        const r = setUpScienceScene();
        expect(r.ok).toBe(true);
        const lab = BoardState.getTokenById(r.labId);
        expect(Laboratories.pickedKindOf(lab)).toBeNull();
        // The QA Oaks are one kind; the Wolf beside them another.
        expect(r.wolfId).toBeTruthy();
        expect(Laboratories.kindsInReach(lab).sort()).toEqual([QA_OAK, 'token_wolf'].sort());
        const scientist = GameState.state.heroes.find(h => h.name === 'QA Scientist');
        expect(BoardState.flagOf(scientist.id)?.pinnedTo).toBe(lab.id);

        expect(Laboratories.setStudyKind(lab, QA_OAK)).toBe(true);
        // Four seconds a study, a quarter off with the University: two studies in about seven seconds.
        step(8000);
        expect(Mastery.masteryLevelOf(QA_OAK)).toBeGreaterThanOrEqual(3);

        // Run again: the QA Oak mastery starts from 1.
        expect(setUpScienceScene().ok).toBe(true);
        expect(Mastery.xpOf(QA_OAK)).toBe(0);
    });

    it('a mastery level set on the panel holds on every Token of the kind, the far one too, and on no other kind', () => {
        GameState.initNew();
        InventoryManager.init();
        TileModifiers.clearAll();
        const r = setUpScienceScene();
        expect(r.ok).toBe(true);
        const vein = fixturesPlace('token_copper_ore_vein');
        expect(vein).toBeTruthy();
        expect(masteryKindsOnMat().map(k => k.kind)).toEqual(expect.arrayContaining([QA_OAK]));
        expect(TileModifiers.workTimeOf(r.farOakId, 3000, 'forestry')).toBe(3000);
        expect(setMasteryLevel(QA_OAK, 25)).toEqual({ ok: true, level: 25 });
        // QA Speed at 25: every QA Oak works 10 % faster; a copper vein does not.
        for (const id of [...r.oakIds, r.farOakId]) expect(TileModifiers.workTimeOf(id, 3000, 'forestry')).toBe(2700);
        expect(TileModifiers.workTimeOf(vein.id, 3000, 'mining')).toBe(3000);
        // At 99 the QA Oak's rare table opens its mastery find.
        expect(RareTables.tableAt(r.farOakId, getTokenType(QA_OAK))).toBeNull();
        setMasteryLevel(QA_OAK, 99);
        expect(RareTables.tableAt(r.farOakId, getTokenType(QA_OAK))?.entries).toHaveLength(1);
        expect(setMasteryLevel('qa_science_lab', 10)).toMatchObject({ ok: false });
    });
});

/** A shipped Token placed anywhere free, or null when the content has none. */
function fixturesPlace(typeId) {
    if (!getTokenType(typeId)) return null;
    const at = MatPlacement.findSpot(typeId, { x: 200, y: 200 }, { reach: 600 });
    const instance = at ? BoardState.createTokenInstance(typeId, tokenStartingUses(typeId)) : null;
    return instance && Placement.placeTokenAt(instance, at)?.success ? instance : null;
}
