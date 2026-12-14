// Micro-benchmarks of the tick's hot paths (`npm run bench:micro -- bench/micro/hotpaths.bench.js`).
//
// Each case times one engine question the tick asks over and over, on a board built for it. The
// file is committed before the change it measures, so the same cases run on the commit before a
// candidate and on the candidate itself: the A/B is the two runs of this file, back to back.
//
//   Whole-mat search (`MatPlacement.findSpotAnywhere`, asked every tick by a station whose finished
//   cycle makes a Token with no room on the mat, through `Placement.hasRoomForProduct`):
//     - a 2×2 on a mat full for it, the board unchanged between asks (what a waiting station does
//       on a quiet mat);
//     - the same, with one Token re-set where it stands before each ask, so nothing a search reads
//       is as it was (a waiting station on a busy mat: a step, a spawn or a move every tick).
//
//   A Foundation's room to build (`Foundations.hasRoomToBuild`, asked every tick by a finished build
//   with no room to stand, through the push solver `MatPlacement.forceSpot`): S7's board (the engine
//   bench's waiting Foundation), and a Foundation in a full lattice on the cap mat; each with the
//   board unchanged between asks, and with a Token re-set before each ask.
//
//   Spawner alerts (`SpawnerSystem.syncAlerts`, run once at the end of every tick's timed changes):
//   S2's board (every spawner at its cap), S3's (one Quarry with no room) and C240's (the mat at its
//   Token cap), each after its spawners are filled, with nothing changing between syncs.
//
//   Timed changes (`TimedChanges.tick`, every Token every tick): S3's board; a board of 200 veins
//   that refill (a `respawn` type, as shipped veins and trees are; no scenario has one); and the Guild
//   Hall's Passive Production alone (`PassiveProduction.advance`), with no star held and with every
//   star that pays held at its top rank.
//
//   Work Time (`TileModifiers.workTimeOf`, asked every tick for every worked Token): every worked
//   Token of S2's and S3's boards, after 300 ticks of play so the heroes are at work.
//
//   The runner's per-Token checks on S3's board after 300 ticks: every Token's statement upkeep
//   (`BlockUpkeep.tickUpkeep`) and every Token's skip badges (`Flags.hasFixableSkip`, `hasToolSkip`).

import '../lib/prelude.mjs';
import { bench, describe } from 'vitest';
import { boot, announceReady } from '../lib/harness.mjs';
import * as fixtures from '../fixtures.mjs';
import * as BoardState from '../../src/systems/board/BoardState.js';
import * as MatPlacement from '../../src/systems/board/MatPlacement.js';
import * as Foundations from '../../src/systems/board/Foundations.js';
import s7 from '../scenarios/s7-waiting-room.mjs';
import s2 from '../scenarios/s2-realistic.mjs';
import s3 from '../scenarios/s3-torture.mjs';
import { cap240 } from '../scenarios/cap.mjs';
import * as SpawnerSystem from '../../src/systems/board/SpawnerSystem.js';
import * as TimedChanges from '../../src/systems/board/TimedChanges.js';
import * as PassiveProduction from '../../src/systems/board/PassiveProduction.js';
import { GameState } from '../../src/state/GameState.js';
import { authoredStars } from '../../src/config/guildUpgrades.js';
import '../../src/config/registries/hallStarRegistry.js';
import { GameLoop } from '../../src/systems/core/GameLoop.js';
import * as TileModifiers from '../../src/systems/board/TileModifiers.js';
import { getTokenType } from '../../src/config/registries/tokenRegistry.js';
import * as BlockUpkeep from '../../src/systems/board/BlockUpkeep.js';
import * as Flags from '../../src/systems/board/Flags.js';
import { registerTokenTypes } from '../../src/config/registries/tokenRegistry.js';
import { setMatTuning } from '../../src/config/matTuning.js';
import { pinMat, S2_MAT, CAP_MAT } from '../scenarios/referenceMat.mjs';
import { MAT_STEPS, MAT_ASPECT } from '../../src/config/matSize.js';

registerTokenTypes({
    /** A 2×2 a station makes: no gap on a 160 u lattice of 1×1s holds one. */
    micro_big_product: {
        id: 'micro_big_product', name: 'Micro Big Product', tokenType: 'passive', rarity: 'common',
        theme: 'fixture', uses: null, size: 2, sprite: 's_industry', requiresHero: false, config: null
    },
    /** A vein that rests and refills when it runs out: its timed rows are asked live, every tick. */
    micro_vein: {
        id: 'micro_vein', name: 'Micro Vein', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        uses: 5, size: 1, sprite: 's_industry', requiresHero: true, respawn: { mode: 'refill', afterMs: 60000 },
        config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [] }
    }
});

const MATS = [
    { name: 'shipped mat', steps: MAT_STEPS, aspect: MAT_ASPECT },
    { name: "S2's mat", ...S2_MAT },
    { name: 'cap mat', ...CAP_MAT }
];

/**
 * A mat filled with 1×1 passives on a 160 u lattice: no point on it is 208 u from every one of them,
 * so a 2×2 has no room anywhere. The station stands at the first lattice point.
 */
function fullMat(mat) {
    boot(1);
    const { w, h } = pinMat(setMatTuning, mat.steps, mat.aspect);
    setMatTuning('tokenCap', 2000);
    const points = fixtures.lattice(w, h, 160, 80);
    const placed = points.map(p => fixtures.placeAt('fixture_passive', p.x, p.y));
    const station = placed[0];
    if (MatPlacement.findSpotAnywhere('micro_big_product', { x: station.x, y: station.y }, { plan: {} })) {
        throw new Error(`hotpaths: the ${mat.name} still has room for a 2×2`);
    }
    return { station: { x: station.x, y: station.y }, mover: placed[placed.length - 1], count: placed.length };
}

for (const mat of MATS) {
    describe(`findSpotAnywhere, ${mat.name}`, () => {
        let board;
        const options = { time: 1000, warmupTime: 200, setup: () => { board = fullMat(mat); } };

        bench('2×2 with no room, board unchanged between asks', () => {
            MatPlacement.findSpotAnywhere('micro_big_product', board.station);
        }, options);

        bench('2×2 with no room, a Token re-set before each ask', () => {
            BoardState.setTokenPoint(board.mover.id, board.mover.x, board.mover.y);
            MatPlacement.findSpotAnywhere('micro_big_product', board.station);
        }, options);
    });
}

/** S7's board, as the engine bench builds it: the Foundation set to build a 2×2 with no room. */
function s7Board() {
    boot(1);
    s7.build({ fixtures, setMatTuning });
    const foundation = BoardState.tokens().find(t => t.typeId === 'bench_foundation');
    const mover = BoardState.tokens().find(t => t.typeId === 'fixture_passive');
    if (Foundations.hasRoomToBuild(foundation, 'bench_big_station')) throw new Error('hotpaths: S7 has room to build');
    return { foundation, mover };
}

/** A full 160 u lattice of 1×1 passives on the cap mat, one of them a Foundation. */
function capBoard() {
    boot(1);
    const { w, h } = pinMat(setMatTuning, CAP_MAT.steps, CAP_MAT.aspect);
    setMatTuning('tokenCap', 2000);
    const points = fixtures.lattice(w, h, 160, 80);
    const middle = Math.floor(points.length / 2);
    const placed = points.map((p, i) => fixtures.placeAt(i === middle ? 'bench_foundation' : 'fixture_passive', p.x, p.y));
    const foundation = placed[middle];
    if (Foundations.hasRoomToBuild(foundation, 'bench_big_station')) throw new Error('hotpaths: the cap mat has room to build');
    return { foundation, mover: placed[placed.length - 1] };
}

for (const [name, build] of [["S7's board", s7Board], ['a full cap mat', capBoard]]) {
    describe(`Foundations.hasRoomToBuild, ${name}`, () => {
        let board;
        const options = { time: 1000, warmupTime: 200, setup: () => { board = build(); } };

        bench('a 2×2 build with no room, board unchanged between asks', () => {
            Foundations.hasRoomToBuild(board.foundation, 'bench_big_station');
        }, options);

        bench('a 2×2 build with no room, a Token re-set before each ask', () => {
            BoardState.setTokenPoint(board.mover.id, board.mover.x, board.mover.y);
            Foundations.hasRoomToBuild(board.foundation, 'bench_big_station');
        }, options);
    });
}

/** A scenario's board as the engine bench builds it, its alerts brought up to date once. */
function scenarioBoard(scenario) {
    boot(1);
    scenario.build({ fixtures, setMatTuning });
    SpawnerSystem.syncAlerts();
}

for (const [name, scenario] of [["S2's board", s2], ["S3's board", s3], ["C240's board", cap240]]) {
    describe(`SpawnerSystem.syncAlerts, ${name}`, () => {
        const options = { time: 1000, warmupTime: 200, setup: () => scenarioBoard(scenario) };

        bench('every spawner\'s alert, nothing changed since the last sync', () => {
            SpawnerSystem.syncAlerts();
        }, options);
    });
}

/** 200 veins on a 160 u lattice of S2's mat. */
function veinBoard() {
    boot(1);
    const { w, h } = pinMat(setMatTuning, S2_MAT.steps, S2_MAT.aspect);
    setMatTuning('tokenCap', 2000);
    fixtures.lattice(w, h, 160, 80).slice(0, 200).forEach(p => fixtures.placeAt('micro_vein', p.x, p.y));
}

for (const [name, build] of [["S3's board", () => s3.build({ fixtures, setMatTuning })], ['200 veins that refill', veinBoard]]) {
    describe(`TimedChanges.tick, ${name}`, () => {
        const options = { time: 1000, warmupTime: 200, setup: () => { boot(1); build(); } };

        bench('one 100 ms tick of every Token\'s clocks', () => {
            TimedChanges.tick(100, Math.random);
        }, options);
    });
}

/** The Guild Hall alone on S2's mat; `held`: every star whose ranks pay a line, held at its top rank. */
function hallBoard(held) {
    boot(1);
    pinMat(setMatTuning, S2_MAT.steps, S2_MAT.aspect);
    const hall = fixtures.placeAt('bench_hall', 400, 400);
    const ranks = {};
    if (held) for (const star of authoredStars()) if (star.ranks?.some(r => r.lines?.length)) ranks[star.id] = star.ranks.length;
    GameState.state.progress.guildUpgrades = ranks;
    return hall;
}

for (const held of [false, true]) {
    describe(`PassiveProduction.advance, the Guild Hall, ${held ? 'every paying star held' : 'no star held'} (${authoredStars().length} stars in the sky)`, () => {
        let hall;
        const options = { time: 1000, warmupTime: 200, setup: () => { hall = hallBoard(held); } };

        bench('one 100 ms step', () => {
            PassiveProduction.advance(hall, 100);
        }, options);
    });
}

/** A scenario's board after 300 ticks of play: every Token a hero works, with its authored time and skill. */
function workedTokens(scenario) {
    boot(1);
    scenario.build({ fixtures, setMatTuning });
    announceReady();
    for (let i = 0; i < 300; i++) {
        globalThis.__bench.clock.advance(100);
        GameLoop.runHandlers(100);
    }
    const worked = [];
    for (const t of BoardState.tokens()) {
        const config = getTokenType(t.typeId)?.config;
        if (BoardState.workerOf(t.id) && config) worked.push({ id: t.id, baseMs: config.cycleTimeMs, skill: config.skill });
    }
    if (!worked.length) throw new Error('hotpaths: nobody is at work');
    return worked;
}

for (const [name, scenario] of [["S2's board", s2], ["S3's board", s3]]) {
    describe(`TileModifiers.workTimeOf, every worked Token of ${name}`, () => {
        let worked;
        const options = { time: 1000, warmupTime: 200, setup: () => { worked = workedTokens(scenario); } };

        bench('each worked Token\'s Work Time once', () => {
            for (const w of worked) TileModifiers.workTimeOf(w.id, w.baseMs, w.skill);
        }, options);
    });
}

describe("The runner's per-Token checks, every Token of S3's board", () => {
    let board;
    const options = {
        time: 1000, warmupTime: 200,
        setup: () => {
            workedTokens(s3);
            board = BoardState.tokens().map(t => ({ instance: t, def: getTokenType(t.typeId) }));
        }
    };

    bench('statement upkeep, a 100 ms step each', () => {
        for (const { instance, def } of board) BlockUpkeep.tickUpkeep(instance, def, 100);
    }, options);

    bench('the two skip badges each', () => {
        for (const { instance } of board) {
            Flags.hasFixableSkip(instance);
            Flags.hasToolSkip(instance);
        }
    }, options);
});
