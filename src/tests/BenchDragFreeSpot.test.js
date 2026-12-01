// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Flags from '../systems/board/Flags.js';
import * as Orders from '../systems/board/Orders.js';
import { setMatTuning, resetMatTuning } from '../config/matTuning.js';
import { matW, matH } from '../config/matGeometry.js';
import { pointerToMat } from '../ui/components/board/matPoint.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { buildRealistic } from '../../bench/scenarios/realistic.mjs';
import { installDragKit } from '../../bench/browser/dragKit.mjs';
import { failureCause } from '../../bench/browser/dragLib.mjs';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import * as Placement from '../systems/board/Placement.js';
import * as MatPlacement from '../systems/board/MatPlacement.js';
import { reachRadius } from '../systems/board/nearby.js';

/**
 * The drag bench's free spot (`dragKit.freeSpot`) is where its hero, flag, Token and Shop drags are
 * let go, so it must be bare ground as the drop reads it. S2's Guild Hall is a 2×2 whose art circle
 * (144 u) lies inside the empty ring around it, the clearest ground on the board when clearance is
 * counted from Token centres; a hero let go on the Hall is sent home and their flag comes down, which
 * the bench reported as "the hero has no flag".
 */

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

/** A seeded `Math.random`, so the picks are the same on every run. */
function seeded(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

// The drag bench's window (1600 × 1000): the S2 mat drawn at 0.76 of its size, 207 px from the left
// and 78 px from the top, as measured in Chrome.
const SCALE = 0.76;
const MAT_LEFT = 207;
const MAT_TOP = 78;

let kit;
let rect;
let mat;
let surface;
/** jsdom hit-tests nothing: the bare mat everywhere, as on open ground. */
const bareEverywhere = () => surface;

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    SettingsManager.init();
    EngineBootstrap.init();
    AudioSystem.init();
    GameLoop.stop();

    resetMatTuning();
    GameState.initNew();
    InventoryManager.init();
    BoardCombat.clearAll();
    buildRealistic({ fixtures, setMatTuning });
    TileModifiers.rebuildAll();

    const w = matW() * SCALE;
    const h = matH() * SCALE;
    rect = { left: MAT_LEFT, top: MAT_TOP, width: w, height: h, right: MAT_LEFT + w, bottom: MAT_TOP + h, x: MAT_LEFT, y: MAT_TOP };
    mat = document.createElement('div');
    mat.setAttribute('data-board-origin', 'true');
    mat.setAttribute('data-natural-width', String(matW()));
    mat.setAttribute('data-board-scale', String(SCALE));
    mat.getBoundingClientRect = () => rect;
    surface = document.createElement('div');
    surface.setAttribute('data-mat-surface', '');
    mat.appendChild(surface);
    document.body.appendChild(mat);
    document.elementFromPoint = bareEverywhere;

    // As the perf harness hands it out (`perfHarness.js`, `game`): the engine and MatPlacement.
    window.__perf = { game: { ...EngineBootstrap.getEngine(), MatPlacement } };
    installDragKit();
    kit = window.__dragKit;
});

afterAll(() => {
    delete document.elementFromPoint;
    delete window.__perf;
    delete window.__dragKit;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

describe("the drag bench's free spot on S2", () => {
    it('is never on a Token as the drop reads it, the Guild Hall included', () => {
        const hall = BoardState.tokens().find(t => t.typeId === 'bench_hall');
        expect(hall).toBeTruthy();
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(610));
        const onTokens = [];
        try {
            for (let i = 0; i < 200; i++) {
                const spot = kit.freeSpot();
                expect(spot).toBeTruthy();
                // Where the release lands: the whole-pixel screen point, read back as `Board.jsx` does.
                const dropAt = pointerToMat(spot.screen, rect);
                const under = Flags.tokenAtPoint(dropAt);
                if (under) onTokens.push(under.typeId);
            }
        } finally {
            random.mockRestore();
        }
        expect(onTokens).toEqual([]);
    });

    it('takes a dropped hero there as a spot order: their flag planted at the aim, never sent home', () => {
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(611));
        const heroId = 'hero_bench_5';
        try {
            for (let i = 0; i < 40; i++) {
                const spot = kit.freeSpot();
                const result = Orders.orderAt(heroId, pointerToMat(spot.screen, rect));
                expect(result.order).toBe('spot');
                const flag = BoardState.flagOf(heroId);
                expect(flag?.spot).toBe(true);
                expect(Math.hypot(flag.x - spot.mat.x, flag.y - spot.mat.y)).toBeLessThan(2);
            }
        } finally {
            random.mockRestore();
        }
    });

    /**
     * The flag kind drags the one flag it can press: every other has faded once its hero arrived.
     * Let go under the hero bar's level-up bubbles (the overlays pass keeps them up, over the mat's
     * bottom edge), that flag could not be pressed either, and every later flag drag of the pass
     * was skipped (48 of 50 on 2026-11-18, on main's build and on U1's alike).
     */
    it('leaves a planted flag where it can be pressed: never under the hero bar bubbles', () => {
        const bubbles = document.createElement('div');
        bubbles.setAttribute('data-bar-bubbles', 'hero_bench_0');
        document.body.appendChild(bubbles);
        // The bubbles stand over the mat's bottom fifth.
        const bandTop = rect.top + rect.height * 0.8;
        document.elementFromPoint = (x, y) => (y >= bandTop ? bubbles : surface);
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(612));
        const covered = [];
        try {
            for (let i = 0; i < 200; i++) {
                const spot = kit.freeSpot();
                expect(spot).toBeTruthy();
                // Where its flag is drawn: a 24 px box up and right of the spot.
                if (spot.screen.y + 6 >= bandTop) covered.push(spot.screen);
            }
        } finally {
            random.mockRestore();
            document.elementFromPoint = bareEverywhere;
            bubbles.remove();
        }
        expect(covered).toEqual([]);
    });

    /**
     * A flag shows only while its hero is hovered, and takes no press while hidden. Picking among
     * the flags as drawn found every one hidden, and the flag kind skipped 49 of 50 drags (plain
     * pass, 2026-11-23): the pick first hands back a hero's figure in the hero bar to hover.
     */
    it('hands back a spot order\'s hero bar figure to hover before it picks the flag', () => {
        const heroId = 'hero_bench_5';
        const flagEl = document.createElement('button');
        flagEl.setAttribute('data-flag', heroId);
        flagEl.setAttribute('data-flag-order', 'spot');
        flagEl.setAttribute('data-flag-gone', 'true');
        mat.appendChild(flagEl);
        const figure = document.createElement('div');
        figure.setAttribute('data-dock-hero', heroId);
        figure.getBoundingClientRect = () => ({ left: 300, top: 700, width: 40, height: 40, right: 340, bottom: 740, x: 300, y: 700 });
        document.body.appendChild(figure);
        document.elementFromPoint = (x, y) => (x >= 300 && x <= 340 && y >= 700 && y <= 740 ? figure : surface);
        try {
            expect(kit.pick.flag()).toEqual({ reveal: { x: 320, y: 720, heroId } });
            // Hovered and still hidden: the flag did not show, which the pick says rather than pressing.
            expect(kit.pick.flag(heroId).skip).toMatch(/did not show/);
        } finally {
            document.elementFromPoint = bareEverywhere;
            flagEl.remove();
            figure.remove();
        }
    });

    /**
     * With no spot order on the mat (S2 starts with every hero on a Token, whose flag never takes the
     * pointer) the flag kind had nothing to drag, so no drag of it planted another, and the rest of
     * its pass was skipped.
     */
    it('sends a hero to an open spot when no hero has a spot order, so the next flag pick has one', () => {
        const before = Object.fromEntries(Object.entries(BoardState.getFlags()).map(([id, f]) => [id, { x: f.x, y: f.y }]));
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(615));
        try {
            expect(kit.pick.flag().skip).toMatch(/no hero has a spot order/);
        } finally {
            random.mockRestore();
        }
        const sent = Object.entries(BoardState.getFlags())
            .filter(([id, f]) => f?.spot && Math.hypot(f.x - before[id].x, f.y - before[id].y) > 1);
        expect(sent).toHaveLength(1);
    });

    /**
     * A shown flag with no point a press could reach lies under things drawn in front of it: the
     * hero is sent somewhere else as set-up, so a later pick finds the flag where it can be pressed.
     */
    it('sends the hero to an open spot when their shown flag is hidden under other things', () => {
        const heroId = 'hero_bench_6';
        const flagEl = document.createElement('button');
        flagEl.setAttribute('data-flag', heroId);
        flagEl.setAttribute('data-flag-order', 'spot');
        flagEl.getBoundingClientRect = () => ({ left: 300, top: 300, width: 24, height: 24, right: 324, bottom: 324, x: 300, y: 300 });
        mat.appendChild(flagEl);
        // Every point of the flag lies under something else drawn in front of it.
        document.elementsFromPoint = () => [surface];
        const before = { ...BoardState.flagOf(heroId) };
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(614));
        try {
            expect(kit.pick.flag(heroId).skip).toMatch(/hidden under things drawn in front of it/);
        } finally {
            random.mockRestore();
            delete document.elementsFromPoint;
            flagEl.remove();
        }
        const after = BoardState.flagOf(heroId);
        expect(after?.spot).toBe(true);
        expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeGreaterThan(1);
    });

    /**
     * A drop the placement finds no room for is refused with the board's refused-drop mark, not a
     * notification, and sounds like a drop nothing took: read as "no target took it" until the kit
     * heard the mark (2026-11-23, every Shop and Token drop that failed late in the run).
     */
    it('hears a refusal the board says on the mat, so the drop reads as refused, not as taken by nothing', () => {
        kit.resetProbe();
        kit.probe.downAt = 1;
        try {
            EventBus.publish(BOARD_EVENTS.TILE_EVENT_ALERT, { x: 10, y: 10, severity: 'disallow', type: 'drop_rejected', title: 'Drop rejected: Battlefield', rulesText: 'No room there.' });
            const notes = kit.readProbe().notes;
            expect(notes).toEqual(['warning: No room there. (said on the mat)']);
            expect(failureCause({ pickedUp: true, inHand: 'x', notes, dropSound: 'unassign' })).toBe('dropped, refused by the game: No room there. (said on the mat)');
        } finally {
            kit.resetProbe();
        }
    });

    /**
     * A spawner counts its family within its reach, so a tree moved out of its Forest's reach is
     * replaced: the Token kind's 100 moves took the mat from 103 Tokens to 159 (2026-11-23), and late
     * in the run the Shop's drops found no room. The check puts a moved Token back.
     */
    it('puts a moved Token back, so the spawners do not fill the mat with replacements', () => {
        const forest = BoardState.tokens().find(t => t.typeId === 'bench_forest');
        const near = (t) => Math.hypot(t.x - forest.x, t.y - forest.y) <= reachRadius();
        const trees = BoardState.tokens().filter(t => t.typeId === 'bench_tree' && near(t) && !BoardState.workerOf(t.id));
        expect(trees.length).toBeGreaterThanOrEqual(2);
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(616));
        const awayFromForest = () => {
            for (let i = 0; i < 50; i++) {
                const spot = kit.freeSpot();
                if (spot && Math.hypot(spot.mat.x - forest.x, spot.mat.y - forest.y) > reachRadius() + 200) return spot;
            }
            return null;
        };
        const tick = (n) => { for (let i = 0; i < n; i++) GameLoop.runHandlers(100); };
        // Trees only: the hunters' kills and their camps' returns move the whole mat's count.
        const treeCount = () => BoardState.tokens().filter(t => t.typeId === 'bench_tree').length;
        try {
            // As the drag does, then the check: the Token landed, and is put back.
            const count = treeCount();
            const kept = trees[0];
            const before = { x: kept.x, y: kept.y };
            const spot = awayFromForest();
            expect(Placement.moveTokenTo(kept.id, spot.mat).success).toBe(true);
            expect(kit.check({ kind: 'token', id: kept.id, before, mat: spot.mat }).ok).toBe(true);
            expect(Math.hypot(BoardState.getTokenById(kept.id).x - before.x, BoardState.getTokenById(kept.id).y - before.y)).toBeLessThan(1);
            tick(120);
            expect(treeCount()).toBe(count);

            // The control: a tree left away is replaced.
            const away = trees[1];
            expect(Placement.moveTokenTo(away.id, awayFromForest().mat).success).toBe(true);
            tick(120);
            expect(treeCount()).toBe(count + 1);
        } finally {
            random.mockRestore();
        }
    });

    it('keeps a spot a hero stands on: what is on the mat is the press rules\' to judge', () => {
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(613));
        const open = kit.freeSpot();
        random.mockRestore();
        const hero = document.createElement('button');
        hero.setAttribute('data-board-hero', 'hero_bench_1');
        mat.appendChild(hero);
        const underHero = (x, y) => Math.abs(x - open.screen.x) <= 60 && Math.abs(y - open.screen.y) <= 60;
        document.elementFromPoint = (x, y) => (underHero(x, y) ? hero : surface);
        const again = vi.spyOn(Math, 'random').mockImplementation(seeded(613));
        try {
            expect(kit.freeSpot().screen).toEqual(open.screen);
        } finally {
            again.mockRestore();
            document.elementFromPoint = bareEverywhere;
            hero.remove();
        }
    });

    /**
     * ⚠️ Last: it fills the mat. The Shop kind failed 3 of 50 in the overlays pass (2026-12-01,
     * 143 Tokens on the mat): two drops refused with No room there and one landed at the drag's last
     * legal spot, 295 u off. The best-cleared of 40 points is not a spot with room: clearance counts
     * from Token centres, and every Token takes 128 u. The Token kind's moves fill the mat as the
     * run goes on (a full Forest or Quarry replaces a tree or rock moved out of its reach on the next
     * tick, before the bench puts it back), so late in a run the best-cleared point can have none.
     */
    it('aims a Shop drop only where the game has room for the Token, on a mat the Token kind has filled', () => {
        const typeId = 'token_wood_foundation';
        const row = document.createElement('div');
        row.setAttribute('data-shop-row', typeId);
        row.setAttribute('data-shop-affordable', 'true');
        row.getBoundingClientRect = () => ({ left: 20, top: 700, width: 160, height: 60, right: 180, bottom: 760, x: 20, y: 700 });
        row.scrollIntoView = () => {};
        document.body.appendChild(row);
        const tick = (n) => { for (let i = 0; i < n; i++) GameLoop.runHandlers(100); };
        const roomAt = (screen) => MatPlacement.findSpot(typeId, pointerToMat(screen, rect));
        const random = vi.spyOn(Math, 'random').mockImplementation(seeded(903));
        try {
            // The Token kind as a run plays it: a Token moved to a free spot, put back half a second later.
            for (let i = 0; i < 400 && BoardState.tokens().length <= 150; i++) {
                const t = pickRandomToken();
                const to = kit.freeSpot();
                if (!t || !to) { tick(5); continue; }
                const before = { x: t.x, y: t.y };
                Placement.moveTokenTo(t.id, to.mat);
                tick(5);
                kit.check({ kind: 'token', id: t.id, before, mat: to.mat });
            }
            expect(BoardState.tokens().length).toBeGreaterThan(150);

            // The plain best-cleared point (the aim before): on this mat, some have no room.
            let noRoom = 0;
            for (let i = 0; i < 100; i++) if (!roomAt(kit.freeSpot().screen)) noRoom++;
            expect(noRoom).toBeGreaterThan(0);

            // The Shop kind's aim: room every time, the landing within the check's reach.
            for (let i = 0; i < 100; i++) {
                const pick = kit.pick.shop();
                expect(pick.skip).toBeUndefined();
                const spot = roomAt(pick.target);
                expect(spot).toBeTruthy();
                expect(Math.hypot(spot.x - pick.expect.mat.x, spot.y - pick.expect.mat.y)).toBeLessThanOrEqual(150);
                expect(pick.target.room).toEqual({ fits: true, nudge: Math.round(spot.nudge) });
            }
        } finally {
            random.mockRestore();
            row.remove();
        }
    // About 3 s alone; inside the full suite it ran past the default 5 s.
    }, 30000);
});

/** As the Token kind picks (`dragKit.draggableTokens`, a worked one half the time), without the DOM. */
function pickRandomToken() {
    const list = BoardState.tokens().filter(t => t.typeId !== 'bench_hall' && !t.quest?.tutorial
        && !Placement.isPermanentToken(t.typeId, t) && !BoardCombat.getFight?.(t.id)
        && (!BoardState.workerOf?.(t.id) || Math.random() < 0.5));
    return list.length ? list[Math.floor(Math.random() * list.length)] : null;
}
