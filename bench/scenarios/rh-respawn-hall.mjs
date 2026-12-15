// RH — Respawns and the Hall's stars.
//
// Two things the shipped game does every tick that no other board does:
//
// - **Tokens that come back** (`respawn`, `Respawn.js`): veins that run out of charges, rest where
//   they stand and refill (`refill`), and trees that fall to a Stump and grow back from their own
//   Forest (`regrow`, then the Stump's `grows`). Each runs out several times in the run: the rest is
//   put in place of the removal (`Charges` → `Respawn.restInstead`), its heroes let go and work the
//   next thing (`Flags`, `WorkCheck`'s `resting`), and the way back is `TimedChanges`' `refill`,
//   `regrow` and `grows` rows. A Mining Camp hands its two miners four veins; a Logging Camp hands its
//   two foresters the three trees of a grove beside it.
// - **The Guild Hall holding ranked stars** (`HallRules`, `hallModifiers.js`): a star paying lines
//   each Passive Production lap (`PassiveProduction.advance` → `linesOf` → loot by the Hall), a
//   star shortening that lap to its floor (2 minutes, so it pays three times in the measured
//   window), a star aimed at the veins halving their rest (`TileModifiers.growTimeOf`), and a
//   guild-wide Mining XP star. Held at rank 2 of 3, 2 of 2, 1 of 1 and 1 of 2.
//
// Its Token types, and a sky of its own in place of `data/hallStars.json` (the dev hook the
// calibration setups use), are registered here, in this scenario's own process, so no other
// scenario's work changes and a CMS edit of the stars or of a shipped vein never moves RH's work.

import { GameState } from '../../src/state/GameState.js';
import * as BoardState from '../../src/systems/board/BoardState.js';
import * as PassiveProduction from '../../src/systems/board/PassiveProduction.js';
import * as HallRules from '../../src/systems/progression/HallRules.js';
import { registerTokenTypes } from '../../src/config/registries/tokenRegistry.js';
import { registerHallSky } from '../../src/config/registries/hallStarRegistry.js';
import { KEYWORD } from '../../src/systems/effects/statements.js';
import { EFFECT_TYPES } from '../../src/systems/effects/constants.js';
import { pinMat } from './referenceMat.mjs';

export const VEIN = 'bench_rh_vein';
export const OAK = 'bench_rh_oak';
export const STUMP = 'bench_rh_stump';
export const GROVE = 'bench_rh_grove';
export const MINING_CAMP = 'bench_rh_mining_camp';
export const LOGGING_CAMP = 'bench_rh_logging_camp';

registerTokenTypes({
    /** Four charges, then a rest of 20 s (10 s under the Hall's star) and back to four. */
    [VEIN]: {
        id: VEIN, name: 'Bench Vein', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        uses: 4, requiresHero: true, staysPut: true, sprite: 's_industry',
        config: {
            skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 2,
            inputs: [],
            outputs: [{ itemId: 'fixture_copper_ore', quantity: 1, chance: 100 }]
        },
        respawn: { mode: 'refill', afterMs: 20000 }
    },
    /** Three charges, then it falls to its Stump. */
    [OAK]: {
        id: OAK, name: 'Bench Oak', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        uses: 3, requiresHero: true, staysPut: true, sprite: 's_nature',
        config: {
            skill: 'forestry', skillRequired: 1, cycleTimeMs: 4000, xp: 3,
            inputs: [],
            outputs: [{ itemId: 'fixture_oak_wood', quantity: 1, chance: 100 }]
        },
        respawn: { mode: 'regrow', into: STUMP }
    },
    /** Grows back into its Oak after 20 s while its own grove stands, for free. */
    [STUMP]: {
        id: STUMP, name: 'Bench Stump', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        uses: null, requiresHero: false, staysPut: true, sprite: 's_nature', config: null,
        grows: { into: OAK, afterMs: 20000 }
    },
    /** A grove: it plants the Oaks, owns them and their Stumps, and counts them against its three. */
    [GROVE]: {
        id: GROVE, name: 'Bench Grove', tokenType: 'spawner', rarity: 'common', theme: 'fixture',
        uses: null, requiresHero: false, sprite: 's_nature', config: null,
        spawner: { spawns: [{ typeId: OAK, weight: 1 }], allowance: 3, intervalMs: 5000, upkeep: [] }
    },
    [MINING_CAMP]: {
        id: MINING_CAMP, name: 'Bench Mining Camp', tokenType: 'camp', rarity: 'common', theme: 'fixture',
        uses: null, requiresHero: false, sprite: 's_industry', camp: { skill: 'mining' }
    },
    [LOGGING_CAMP]: {
        id: LOGGING_CAMP, name: 'Bench Logging Camp', tokenType: 'camp', rarity: 'common', theme: 'fixture',
        uses: null, requiresHero: false, sprite: 's_nature', camp: { skill: 'forestry' }
    }
});

const CONSTELLATION = 'bench_rh';

function rule(id, type, value, { category, to } = {}) {
    return {
        id, keyword: KEYWORD.PROVIDES, reach: 'board', target: null, when: null, upkeep: null, chargeDelta: 0,
        to: to || { mode: 'all', value: '' },
        payload: { type, bucket: 'percentage', value, ...(category ? { category } : {}) }
    };
}

function star(id, name, x, ranks) {
    return {
        id, constellation: CONSTELLATION, name, node: { x, y: 0 }, links: ['hall'],
        ranks: ranks.map(({ rules = [], lines = [] }) => ({ tier: 0, price: [], rules, lines }))
    };
}

export const WELL_STAR = 'bench_rh_well';
export const LAP_STAR = 'bench_rh_lap';
export const REST_STAR = 'bench_rh_vein_rest';
export const XP_STAR = 'bench_rh_mining_xp';

/** The Hall's sky in this scenario: `data/hallStars.json`'s shape, never the file. */
export const SKY = {
    constellations: { [CONSTELLATION]: { id: CONSTELLATION, name: 'Bench', label: { x: 1, y: -0.5 } } },
    stars: Object.fromEntries([
        star(WELL_STAR, 'Bench Well', 0.6, [
            { lines: [{ itemId: 'fixture_glowcap', quantity: 1 }] },
            { lines: [{ itemId: 'fixture_glowcap', quantity: 2 }, { itemId: 'fixture_spider_silk', quantity: 1 }] },
            { lines: [{ itemId: 'fixture_glowcap', quantity: 3 }, { itemId: 'fixture_spider_silk', quantity: 2 }] }
        ]),
        star(LAP_STAR, 'Bench Quick Lap', 1.2, [
            { rules: [rule('stm_bench_rh_lap_1', EFFECT_TYPES.PASSIVE_LAP, -0.4)] },
            { rules: [rule('stm_bench_rh_lap_2', EFFECT_TYPES.PASSIVE_LAP, -0.8)] }
        ]),
        star(REST_STAR, 'Bench Deep Veins', 1.8, [
            { rules: [rule('stm_bench_rh_rest', EFFECT_TYPES.GROW_TIME, -0.5, { to: { mode: 'id', value: VEIN } })] }
        ]),
        star(XP_STAR, 'Bench Miner\'s Lore', 2.4, [
            { rules: [rule('stm_bench_rh_xp_1', EFFECT_TYPES.XP_BONUS, 0.25, { category: 'mining' })] },
            { rules: [rule('stm_bench_rh_xp_2', EFFECT_TYPES.XP_BONUS, 0.5, { category: 'mining' })] }
        ])
    ].map(s => [s.id, s]))
};

/** The ranks the guild holds: some stars short of their top, so the held rank's record is read. */
export const RANKS = { [WELL_STAR]: 2, [LAP_STAR]: 2, [REST_STAR]: 1, [XP_STAR]: 1 };

/** The lap the stars bring Passive Production to: the 80 % floor of its 10 minutes. */
export const LAP_MS = 120000;

/** On the reference mat (1760 × 1126): the Hall in the middle, the mine left, the grove right. */
const HALL = { x: 880, y: 563 };
const MINE = { x: 400, y: 403 };
const VEINS = [{ x: 240, y: 403 }, { x: 560, y: 403 }, { x: 400, y: 243 }, { x: 400, y: 563 }];
const GROVE_AT = { x: 1360, y: 403 };
const LOGGING_AT = { x: 1360, y: 563 };
/** A spawn lands at a random point of the grove's reach, where the camp might not reach it: these all lie 160 u from the camp. */
const OAKS = [{ x: 1200, y: 563 }, { x: 1520, y: 563 }, { x: 1360, y: 723 }];

export default {
    id: 'RH',
    name: 'Respawns and Hall stars',
    // The first lap pays on the warm-up's last tick; the measured 6 game-minutes hold three more.
    ticks: () => ({ warmup: 1200, measure: 3600 }),
    build({ fixtures, setMatTuning }) {
        const { placeAt, makeHeroes, orderAt, prefillSpawners } = fixtures;
        pinMat(setMatTuning);

        registerHallSky(SKY);
        GameState.state.progress.guildUpgrades = { ...RANKS };
        HallRules.apply(GameState.state.progress.guildUpgrades);

        const hall = placeAt('bench_hall', HALL.x, HALL.y);
        const mine = placeAt(MINING_CAMP, MINE.x, MINE.y);
        for (const p of VEINS) placeAt(VEIN, p.x, p.y);
        const grove = placeAt(GROVE, GROVE_AT.x, GROVE_AT.y);
        const logging = placeAt(LOGGING_CAMP, LOGGING_AT.x, LOGGING_AT.y);
        // Planted where the camp reaches them and tied to the grove as its own planting ties them
        // (`SpawnerSystem`): the grove is at its allowance, and each Stump grows back.
        for (const p of OAKS) BoardState.setTether(placeAt(OAK, p.x, p.y, BoardState.ORIGIN.SPAWNED), grove.id);
        prefillSpawners();
        if (BoardState.tokens().filter(t => t.typeId === OAK).length !== OAKS.length) {
            throw new Error('RH: the grove planted Oaks of its own: its allowance is not full');
        }
        if (PassiveProduction.lapMs() !== LAP_MS) throw new Error(`RH: the Hall's lap is ${PassiveProduction.lapMs()} ms, not ${LAP_MS}`);
        if (!PassiveProduction.hasPassiveProduction(BoardState.getTokenById(hall.id))) {
            throw new Error('RH: the Guild Hall pays no lines');
        }

        const heroes = makeHeroes(4, { mining: 30, forestry: 30 });
        heroes.forEach((hero, i) => {
            const camp = i < 2 ? mine : logging;
            const sent = orderAt(hero.id, { x: camp.x, y: camp.y });
            if (!sent.success || sent.instanceId !== camp.id) throw new Error(`RH: ${hero.id} could not be sent to ${camp.typeId}`);
        });
    }
};
