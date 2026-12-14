// SR — A station waiting for room.
//
// A station whose recipe makes a Token checks for room before its cycle pays
// (`BoardRunner.completeCycle` → `Placement.hasRoomForProduct`). With nowhere for
// that Token to stand, the cycle holds full with the "no room" mark and, every
// tick after, the station asks again (`tickFirstLane`'s no-room hold) — and each
// ask runs `MatPlacement.findSpotAnywhere`: its near search and then the whole mat
// on an 8 u grid. No other scenario has a station waiting like that (S7's
// Foundation asks `Foundations.hasRoomToBuild`, a different search).
//
// On S2's mat (pinned, `referenceMat.mjs`): placed passives on the 160 u lattice
// fill it, so no gap anywhere holds the 2×2 the station makes; the Guild Hall in
// the middle (its own cell and four side cells free, as on S2) and a goblin camp
// in a 3 × 3 hole (its eight cells free for its spawns) are the only holes, and
// neither holds a 2×2 either. One hero is ordered onto the station; another is sent
// at the camp and hunts its goblins, so every so often a goblin leaves the mat
// and the camp lands another: ticks where the mat itself changes under the
// station's search. The Token cap is lifted above the count, so the ask never
// stops at the cap and always reaches the search.
//
// Its types and its one recipe are registered here, in this scenario's own
// process (each run is a fresh Node process), so no other scenario's content —
// or work — changes.

import * as BoardState from '../../src/systems/board/BoardState.js';
import * as MatPlacement from '../../src/systems/board/MatPlacement.js';
import * as StationRecipe from '../../src/systems/board/StationRecipe.js';
import { registerTokenTypes } from '../../src/config/registries/tokenRegistry.js';
import { registerRecipePools } from '../../src/config/registries/recipePoolRegistry.js';
import { KEYWORD } from '../../src/systems/effects/statements.js';
import { pinMat, S2_MAT } from './referenceMat.mjs';
import { hallCell } from './realistic.mjs';

const STEP = 160;
const MARGIN = 80;

/** The station's skill: a pool this scenario takes over, so the station makes only the crate. */
const SKILL = 'crafting';

/** What the station makes: a 2×2, inert, that no gap on this mat can hold. */
export const CRATE = 'bench_big_crate';
export const STATION = 'bench_crate_bench';
export const RECIPE = 'bench_make_big_crate';

registerTokenTypes({
    [STATION]: {
        id: STATION, name: 'Bench Crate Bench', tokenType: 'station', rarity: 'common', theme: 'fixture',
        uses: null, sprite: 's_industry',
        config: { skill: SKILL, skillRequired: 1, cycleTimeMs: 3000, xp: 1 },
        statements: [{ id: 'stm_bench_crate_bench', keyword: KEYWORD.STATION, payload: { skill: SKILL } }]
    },
    [CRATE]: {
        id: CRATE, name: 'Bench Big Crate', tokenType: 'support', rarity: 'common', theme: 'fixture',
        uses: null, size: 2, requiresHero: false, sprite: 's_industry'
    }
});

registerRecipePools({
    [SKILL]: [{
        id: RECIPE, name: 'Make Big Crate', levelRequirement: 1, requiresContext: [],
        // No inputs: nothing runs short, so the only thing the station ever waits on is room.
        inputs: [],
        outputs: [{ tokenId: CRATE, chance: 100, minQty: 1, maxQty: 1 }],
        durationMs: 3000, xp: 1
    }]
});

/** Where the station and the camp stand, in lattice steps from the Hall's cell. */
const STATION_STEPS = 3;
const CAMP_STEPS = -4;

/** Cells kept free round the Hall (its own and four side cells) and round the camp (its eight). */
const HALL_CLEAR = 170;
const CAMP_CLEAR = 230;

export default {
    id: 'SR',
    name: 'Station waiting for room',
    ticks: () => ({ warmup: 300, measure: 1000 }),
    build({ fixtures, setMatTuning }) {
        const { placeAt, lattice, makeHeroes, orderAt, prefillSpawners, HERO_SKILLS } = fixtures;
        const { w, h } = pinMat(setMatTuning, S2_MAT.steps, S2_MAT.aspect);
        // ⚠️ The packed mat is over the game's Token cap; lifted, or the station's ask would stop
        // at the cap (`MatCap.canPlaceMore`) and never run the search this scenario measures.
        setMatTuning('tokenCap', 2000);

        const hall = hallCell(w, h);
        const stationAt = { x: hall.x + STATION_STEPS * STEP, y: hall.y };
        const campAt = { x: hall.x + CAMP_STEPS * STEP, y: hall.y };
        placeAt('bench_hall', hall.x, hall.y);

        const near = (p, q, r) => Math.hypot(p.x - q.x, p.y - q.y) < r;
        for (const p of lattice(w, h, STEP, MARGIN)) {
            if (near(p, hall, HALL_CLEAR) || near(p, campAt, CAMP_CLEAR) || near(p, stationAt, 1)) continue;
            placeAt('fixture_passive', p.x, p.y);
        }
        const station = placeAt(STATION, stationAt.x, stationAt.y);
        const camp = placeAt('bench_camp', campAt.x, campAt.y);

        // The camp's goblins, before the heroes arrive.
        prefillSpawners();
        if (MatPlacement.findSpotAnywhere(CRATE, stationAt)) {
            throw new Error('SR: the mat has room for the crate, so the station would not wait');
        }

        StationRecipe.setSelectedRecipe(BoardState.getTokenById(station.id), RECIPE);
        const [crafter, hunter] = makeHeroes(2, { ...HERO_SKILLS, [SKILL]: 30 });
        const worked = orderAt(crafter.id, stationAt);
        const sent = orderAt(hunter.id, campAt);
        if (!worked.success || worked.instanceId !== station.id) throw new Error('SR: the crafter could not be ordered onto the station');
        if (!sent.success || sent.instanceId !== camp.id) throw new Error('SR: the hunter could not be sent at the goblin camp');
    }
};
