
import { useTokenState } from './tokenEvents.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as StationRecipe from '../../../systems/board/StationRecipe.js';
import * as SpawnerSystem from '../../../systems/board/SpawnerSystem.js';
import * as TimedChanges from '../../../systems/board/TimedChanges.js';
import * as Respawn from '../../../systems/board/Respawn.js';
import * as Fields from '../../../systems/board/Fields.js';
import * as Demolition from '../../../systems/board/Demolition.js';
import * as Planting from '../../../systems/board/Planting.js';
import { stationSkillOf } from '../../../systems/effects/statements.js';
import * as Hideouts from '../../../systems/board/Hideouts.js';
import * as Laboratories from '../../../systems/board/Laboratories.js';

/** The one Growing picture every planting wears until it has grown: today's planted box, a stand-in. */
export const PLANT_GROWING_SPRITE = 't_garden';

/** The side the hero working `id` stands on (−1 / 1), or null. */
function sideOfWorker(id) {
    const heroId = BoardState.workerOf(id);
    const side = heroId ? BoardState.heroBodyOf(heroId)?.side : null;
    return side === -1 || side === 1 ? side : null;
}

/**
 * This Token's own details as a flat projection (see `useGameState`'s selector contract), or
 * null when it is not on the mat. ⚠️ Never anything `board:progress` changes: that fires every
 * tick for every working Token, and the work bar draws it imperatively instead (`workBar.js`).
 */
export function tokenDetailOf(id, def) {
    const instance = BoardState.getTokenById(id);
    if (!instance) return null;
    // A Foundation picks its recipe like a station.
    const stationSkill = def ? (def.foundation?.skill || stationSkillOf(def)) : null;
    const isSpawner = SpawnerSystem.isSpawner(def);
    // Marked for demolition: its own clocks stand still (`TimedChanges` skips it), so no countdown.
    const marked = Demolition.isMarked(instance);
    // Farmland that grows what is picked on it: its pick is what grows in it, never a build.
    const planting = !!def?.foundation && Planting.plantsOn(def);
    const growing = planting ? Planting.growingRecipe(instance, def) : null;
    return {
        usesRemaining: instance.usesRemaining ?? null,
        alert: instance.alert || null,
        heroId: BoardState.workerOf(id),
        // The side the working hero stands on (-1 left, 1 right). `workerOf` is null until they
        // arrive.
        heroSide: sideOfWorker(id),
        stationSkill,
        // A Field's pick is its next sowing (a wild one's starting crop until the player picks).
        recipe: planting ? growing : stationSkill ? (Fields.isField(def) ? Fields.pickOf(instance, def) : StationRecipe.selectedRecipe(instance, def)) : null,
        // Something to choose from: a station with an empty pool is not waiting on the player,
        // so it gets no gear.
        hasPool: stationSkill ? StationRecipe.poolFor(def).length > 0 : false,
        isFoundation: !!def?.foundation,
        // Farmland picks what to plant with the same gear; growing, it shows the shared Growing picture.
        isPlanting: planting,
        // A Hideout picks the camp it robs with the same gear.
        isHideout: Hideouts.isHideout(def),
        campChosen: Hideouts.isHideout(def) && !!Hideouts.targetOf(instance),
        // A Field picks a crop with the same gear, sown for its seed.
        isField: Fields.isField(def),
        // A Laboratory picks the kind it studies with the same gear.
        isLaboratory: Laboratories.isLaboratory(def),
        nodeChosen: Laboratories.isLaboratory(def) && !!Laboratories.pickedKindOf(instance),
        isSpawner,
        // The family's live count against its cap, `{ count, cap }`.
        spawnerCounts: isSpawner ? SpawnerSystem.spawnerCounts(id) : null,
        // A Token that grows (a Sapling) counts down to the change.
        grows: !marked && !!TimedChanges.nextGrowth(instance),
        // A Field's growing crop counts down to its ripening.
        ripens: !marked && !!Fields.nextRipening(instance),
        // Out of charges and waiting to respawn: drawn resting, a refill counting down.
        resting: !marked && Respawn.isResting(instance, def),
        // The picture it is drawn as instead of its own art, by its state: a Field's empty, growing
        // or ripe picture, a resting vein's empty rock, Farmland growing what was planted.
        stateSprite: marked ? null : growing ? PLANT_GROWING_SPRITE : (Fields.stateSpriteOf(instance, def) ?? Respawn.restingSpriteOf(instance, def)),
        // Marked for demolition: the marked badge.
        marked
    };
}

/** Events that name this Token by `instanceId` and can change its details. */
const BY_ID = Object.freeze([
    BOARD_EVENTS.TILE_CHANGED,              // marked, a recipe picked, moved, transformed
    BOARD_EVENTS.ALERT_CHANGED,             // alert
    BOARD_EVENTS.HERO_MOVED,                // a hero arrived here: heroId, heroSide
    BOARD_EVENTS.TOKEN_CHARGES_CHANGED,     // usesRemaining, and with it resting
    BOARD_EVENTS.TOKEN_PLACED
]);

/** A spawner counts its family, so any Token arriving or leaving can change it. */
const SPAWNER_BROADCAST = Object.freeze([
    BOARD_EVENTS.TILE_CHANGED, BOARD_EVENTS.TOKEN_PLACED, BOARD_EVENTS.TOKEN_DEPLETED
]);

/**
 * The hook: `tokenDetailOf`, woken only by events about this Token, never by
 * `board:progress`.
 * * by instance id: {@link BY_ID};
 * * by the hero working it: `HERO_MOVED` names the Token a hero went TO, so the one they LEFT
 * hears it through their `heroId`;
 * * broadcast: `GAME_RESET` for every Token, and the family's comings and goings for a
 * spawner.
 * Each route is pinned by `TokenDetailRoutes.test.js`.
 */
export function useTokenDetail(id, def) {
    return useTokenState(id, () => tokenDetailOf(id, def), (detail) => ({
        byId: BY_ID,
        byKey: [{ event: BOARD_EVENTS.HERO_MOVED, field: 'heroId', key: detail?.heroId || null }],
        broadcast: [
            ENGINE_EVENTS.GAME_RESET,
            ...(detail?.isSpawner ? SPAWNER_BROADCAST : [])
        ]
    }));
}
