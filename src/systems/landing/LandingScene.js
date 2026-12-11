// The live mat behind the title: a throwaway game in memory, played by the real engine.

import { GameState } from '../../state/GameState.js';
import { GameLoop } from '../core/GameLoop.js';
import * as GameClock from '../core/GameClock.js';
import { EngineBootstrap } from '../core/EngineBootstrap.js';
import { DiscoveryManager } from '../core/DiscoveryManager.js';
import { InventoryManager } from '../inventory/InventoryManager.js';
import { GuildUpgradeManager } from '../progression/GuildUpgradeManager.js';
import * as HeroManager from '../hero/HeroManager.js';
import * as EquipmentManager from '../equipment/EquipmentManager.js';
import { WoundedSystem } from '../combat/WoundedSystem.js';
import * as World from '../world/World.js';
import * as Atlas from '../atlas/Atlas.js';
import * as BoardState from '../board/BoardState.js';
import * as BoardCombat from '../board/BoardCombat.js';
import * as Placement from '../board/Placement.js';
import * as MatPlacement from '../board/MatPlacement.js';
import * as Camps from '../board/Camps.js';
import * as Flags from '../board/Flags.js';
import * as Respawn from '../board/Respawn.js';
import * as WorkCheck from '../board/WorkCheck.js';
import * as HeroMotion from '../board/HeroMotion.js';
import * as TileModifiers from '../board/TileModifiers.js';
import { toolNeedOf } from '../board/toolNeed.js';
import { stationSkillOf } from '../effects/statements.js';
import { getTokenType, tokenStartingUses } from '../../config/registries/tokenRegistry.js';
import { getAllItems } from '../../config/registries/itemRegistry.js';
import { listRecipes } from '../../config/registries/recipePoolRegistry.js';
import { toolItemFor, toolOf } from '../../config/registries/toolKinds.js';
import { getGrid } from '../../config/registries/equipmentConstants.js';
import { HERO_PORTRAITS } from '../../config/registries/heroPortraits.js';
import { resolveAnimationPath } from '../../utils/AssetManager.js';
import { xpForLevel } from '../../utils/XPCurve.js';
import { TICK_INTERVAL_MS } from '../../config/loopConstants.js';
import { ALERT } from '../board/boardEvents.js';

/**
 * The scene the title draws behind its menu: a place made as every place is (a new game's world,
 * one of its cells written by the normal generator and travelled to), a few buildings where a
 * player would put them, and a few heroes the autopilot below sends from job to job.
 *
 * ⚠️ Run only in the title's own page (`landing.html`): it takes over `GameState` and the loop.
 * That page has its own copy of every module, so the player's game never shares one with it, and
 * it is thrown away whole when the title goes. Nothing here saves: no slot is ever claimed, and
 * the page refuses every storage write besides (`landingGuard.js`).
 */
export const SCENE = Object.freeze({
    /** Heroes on the mat. */
    HEROES: 4,
    /**
     * Every skill of every hero: past the highest level any node on the mat asks, by this margin,
     * and never below the floor, so they can take on what the place holds.
     */
    SKILL_FLOOR: 50,
    SKILL_MARGIN: 10,
    /** Game time played before the scene is shown, so heroes are at work and the mat looks lived on. */
    WARM_UP_MS: 60_000,
    /** How often, in game time, one hero is sent to a different job. */
    SWITCH_MS: Object.freeze({ min: 15_000, max: 35_000 }),
    /** A hero left with no job is given one after this long. */
    IDLE_MS: Object.freeze({ min: 1_500, max: 4_000 }),
    /** A job a hero was sent to but could not take up (resting, used up) is left alone this long. */
    PASS_OVER_MS: 30_000,
    /** A beaten hero limps home and is healed after this long there, not the game's hours. */
    HEAL_MS: 20_000,
    /** Buildings set down besides the Guild Hall: at most this many camps, and of other buildings. */
    CAMPS: 2,
    HALL_BUILDINGS: 3,
    /** Only buildings a guild builds early: their Construction recipe asks at most this level. */
    BUILD_LEVEL_MAX: 20,
    /** A cell is tried this many times before the scene settles for the Starter Camp. */
    CELL_TRIES: 6
});

/** What a building is, by `tokenType`: the things a player builds and keeps, not nodes or enemies. */
const BUILDING_TYPES = new Set(['station', 'camp', 'buff', 'market']);

let random = Math.random;
let timer = null;
let paused = false;
/** Ticks played live (after the warm-up), for the checks run on the page. */
let liveTicks = 0;
/** The autopilot's clocks, in game ms. */
let clock = 0;
let untilSwitch = 0;
const idleSince = new Map();
const woundedSince = new Map();
/** Token id → the game time it may be tried again. */
const passedOver = new Map();
/** Enemy types a hero lost to: no hero is sent to one again. */
const tooStrong = new Set();
/** Each hero's last foe's type, to know what beat them. */
const lastFoe = new Map();
let sceneInfo = null;

const pick = (list) => list[Math.floor(random() * list.length)];
const between = ({ min, max }) => min + random() * (max - min);
const defOf = (t) => getTokenType(t?.typeId);

/** Hero portraits that have an animation sheet, one per sheet, so the heroes look apart. */
export function animatedPortraits() {
    const bySheet = new Map();
    for (const id of HERO_PORTRAITS) {
        const sheet = resolveAnimationPath(id);
        if (sheet && !bySheet.has(sheet)) bySheet.set(sheet, id);
    }
    return [...bySheet.values()];
}

/** The world cells a scene may be made on: every cell past the Hall's. */
function sceneCells() {
    return (World.currentWorld()?.cells || []).filter(c => c.ring >= 1);
}

/** Write a random cell's place and take the guild there; null when none could be (the Starter Camp stays). */
function travelToRandomCell() {
    const cells = sceneCells();
    for (let i = 0; i < SCENE.CELL_TRIES && cells.length; i++) {
        const cell = cells.splice(Math.floor(random() * cells.length), 1)[0];
        const written = World.writePlace(cell, { cellId: cell.id, save: false });
        if (!written.success) continue;
        const moved = Atlas.travel(written.region.id, { save: false });
        if (moved.success) return { cellId: cell.id, ring: cell.ring, kit: cell.kit, regionId: written.region.id };
    }
    return null;
}

/** The level the heroes hold every skill at, for the mat they are on (see {@link SCENE.SKILL_FLOOR}). */
export function sceneSkillLevel() {
    let asked = 0;
    for (const t of BoardState.tokens()) asked = Math.max(asked, defOf(t)?.config?.skillRequired || 0);
    return Math.min(MAX_LEVEL, Math.max(SCENE.SKILL_FLOOR, asked + SCENE.SKILL_MARGIN));
}

const MAX_LEVEL = 99;

/** Every skill at `level`, full health. */
function trainHero(hero, level) {
    for (const skill of Object.values(hero.skills || {})) {
        if (!skill) continue;
        skill.level = Math.max(skill.level || 1, level);
        skill.xp = Math.max(skill.xp || 0, xpForLevel(skill.level));
    }
    HeroManager.updateHeroFromSkills(hero);
    if (hero.hp) hero.hp.current = hero.hp.max;
}

/** The roster: the new game's first hero and more, each in a different animated look. */
function hireHeroes(looks) {
    const ranks = GuildUpgradeManager.getRanks();
    ranks.roster_size = Math.max(ranks.roster_size || 0, SCENE.HEROES);
    GuildUpgradeManager.recompute();
    const pool = [...looks];
    const nextLook = () => (pool.length ? pool.splice(Math.floor(random() * pool.length), 1)[0] : pick(looks));
    const first = HeroManager.getAllHeroes()[0];
    if (first && looks.length) HeroManager.updateHeroProfile(first.id, { spriteId: nextLook() });
    while (HeroManager.getAllHeroes().length < SCENE.HEROES) {
        if (!HeroManager.createHero(looks.length ? { spriteId: nextLook() } : {}, true)) break;
    }
    const level = sceneSkillLevel();
    for (const hero of HeroManager.getAllHeroes()) trainHero(hero, level);
}

/** The building Tokens a guild builds early: a Construction recipe's product (on a Foundation) that is a building. */
export function earlyBuildings() {
    const ids = new Set();
    for (const recipe of listRecipes()) {
        if (recipe.skill !== 'construction') continue;
        if ((recipe.levelRequirement || 1) > SCENE.BUILD_LEVEL_MAX) continue;
        for (const out of recipe.outputs || []) {
            const def = out?.tokenId ? getTokenType(out.tokenId) : null;
            if (def && BUILDING_TYPES.has(def.tokenType) && !def.isGuildHall && !def.foundation) ids.add(out.tokenId);
        }
    }
    return [...ids];
}

/** The middle of the Tokens a camp of `block` would hand out, or null when none stands here. */
function campAim(block) {
    const work = BoardState.tokens().filter(t => Camps.worksType(block, defOf(t)));
    if (!work.length) return null;
    // Beside one of them, toward the middle of the rest: where a player sets a camp to reach the most.
    const cx = work.reduce((s, t) => s + t.x, 0) / work.length;
    const cy = work.reduce((s, t) => s + t.y, 0) / work.length;
    const d2 = (t) => (t.x - cx) ** 2 + (t.y - cy) ** 2;
    const near = work.reduce((best, t) => (d2(t) < d2(best) ? t : best));
    return { x: (near.x + cx) / 2, y: (near.y + cy) / 2 };
}

/**
 * Put one new `typeId` down at a legal spot near one of `aims` (within the nudge reach of a drop
 * there, never anywhere on the mat), the first that has one. @returns {object|null} the instance
 */
function setDown(typeId, aims) {
    for (const aim of aims) {
        const spot = MatPlacement.findSpot(typeId, aim);
        if (!spot) continue;
        const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
        if (Placement.placeTokenAt(instance, { x: spot.x, y: spot.y }).success) return instance;
    }
    return null;
}

/** Points round the Guild Hall a step or two out, in a random order: where its buildings stand. */
function aimsRoundHall() {
    const hall = Placement.centreOfBoard();
    const aims = [];
    for (const r of [HALL_RING_U, HALL_RING_U * 1.6]) {
        const turn = random() * Math.PI * 2;
        for (let i = 0; i < 8; i++) {
            const a = turn + (i / 8) * Math.PI * 2;
            aims.push({ x: hall.x + Math.cos(a) * r, y: hall.y + Math.sin(a) * r });
        }
    }
    return aims;
}

/** How far out the Hall's nearest ring of buildings stands, mat units. */
const HALL_RING_U = 220;

/**
 * A few buildings where a player would have put them: camps by the nodes they hand out, the other
 * buildings round the Guild Hall. Only buildings with nothing to choose stand round the Hall: a
 * station, Field, Hideout or Laboratory would wear its gold "pick" bubble for ever, as no player
 * leaves one.
 * @returns {string[]} the type ids set down
 */
function setDownBuildings() {
    const choices = earlyBuildings();
    const shuffled = (list) => list.map(id => [random(), id]).sort((a, b) => a[0] - b[0]).map(([, id]) => id);
    const placed = [];

    let campsLeft = SCENE.CAMPS;
    for (const id of shuffled(choices.filter(c => Camps.campOf(getTokenType(c))))) {
        if (campsLeft <= 0) break;
        const aim = campAim(Camps.campOf(getTokenType(id)));
        const camp = aim && setDown(id, [aim]);
        if (!camp) continue;
        // A camp out of reach of its work is no use to a player: taken back up.
        if (!Camps.campWork(camp).length) {
            Placement.removePlacedToken(camp.id);
            continue;
        }
        placed.push(id);
        campsLeft--;
    }
    let othersLeft = SCENE.HALL_BUILDINGS;
    const nothingToChoose = (id) => !Camps.campOf(getTokenType(id)) && !stationSkillOf(getTokenType(id));
    for (const id of shuffled(choices.filter(nothingToChoose))) {
        if (othersLeft <= 0) break;
        if (setDown(id, aimsRoundHall())) {
            placed.push(id);
            othersLeft--;
        }
    }
    return placed;
}

// ---------------------------------------------------------------------------
// The autopilot
// ---------------------------------------------------------------------------

/**
 * Whether a Token is work a hero does with nothing from the Bank and can start now: a node standing
 * ready (not resting, not a Stump growing back), or a camp of nodes. Stations wait for a recipe and
 * its inputs, so they are left to stand.
 */
function isPlainWork(instance, def = defOf(instance)) {
    if (!def || BoardCombat.isEnemyToken(instance) || !Flags.isHeroWorkable(instance)) return false;
    if (Camps.campOf(def)) return !Camps.isWarCamp(instance);
    if (def.tokenType !== 'resource' || !def.config?.skill || def.config.inputs?.length) return false;
    return !Respawn.isResting(instance, def);
}

/** Whether `heroId` holds a tool for `instance`, given one from the Bank if they need it. */
function toolFor(heroId, instance) {
    const need = toolNeedOf(instance);
    if (!need) return true;
    const toolId = toolItemFor(need, getAllItems());
    if (!toolId) return false;
    if (InventoryManager.getItemCount(toolId) < 1) InventoryManager.addItem(toolId, 1);
    if (EquipmentManager.equipItem(heroId, toolId).success) return true;
    // Both hands full: the oldest tool goes back to the Bank for this one.
    const hero = HeroManager.getHero(heroId);
    const slot = getGrid(hero).findIndex(id => id && toolOf(getAllItems()[id]));
    if (slot < 0 || !EquipmentManager.unequipItem(heroId, slot).success) return false;
    return EquipmentManager.equipItem(heroId, toolId).success;
}

/** Whether `heroId` may be sent to `instance` now, a tool handed over if that is all they lack. */
function canSend(heroId, instance) {
    const refusal = Flags.orderRefusal(heroId, instance);
    if (refusal && !(refusal.reason === ALERT.NO_TOOL && toolFor(heroId, instance) && !Flags.orderRefusal(heroId, instance))) {
        return false;
    }
    // Water whose fish want bait or a level the hero lacks: they would only stand by it.
    return !WorkCheck.baitReason(heroId, instance);
}

/** The jobs on the mat now, by kind, leaving out what another hero is on. */
function jobs(heroId) {
    const taken = new Set();
    for (const [id, flag] of Object.entries(BoardState.getFlags())) {
        if (id !== heroId && flag?.pinnedTo) taken.add(flag.pinnedTo);
    }
    const fights = [];
    const work = [];
    for (const t of BoardState.tokens()) {
        if (taken.has(t.id) || (passedOver.get(t.id) ?? -Infinity) > clock) continue;
        if (BoardCombat.isEnemyToken(t)) {
            if (!tooStrong.has(t.typeId)) fights.push(t);
        } else if (isPlainWork(t)) {
            work.push(t);
        }
    }
    return { fights, work };
}

/**
 * Send `heroId` to a job of `kind` (`'fight'` or `'work'`), the other kind when none of that is
 * free; never to the job they hold. @returns {string|null} the Token's type id, or null
 */
export function sendHero(heroId, kind = random() < 0.5 ? 'fight' : 'work') {
    const current = BoardState.flagOf(heroId)?.pinnedTo || null;
    const { fights, work } = jobs(heroId);
    const order = kind === 'fight' ? [fights, work] : [work, fights];
    for (const list of order) {
        const candidates = list.filter(t => t.id !== current);
        while (candidates.length) {
            const t = candidates.splice(Math.floor(random() * candidates.length), 1)[0];
            if (!canSend(heroId, t)) continue;
            if (Flags.orderToken(heroId, t).success) return t.typeId;
        }
    }
    return null;
}

/** First orders: one hero to a fight when the mat has an enemy, the rest to work. */
function firstOrders() {
    const heroes = HeroManager.getAllHeroes();
    heroes.forEach((hero, i) => sendHero(hero.id, i === 0 ? 'fight' : 'work'));
}

/** A beaten hero is noted (what beat them) and, once home a while, healed. */
function tendWounded(hero, delta) {
    if (hero.status !== 'wounded') {
        woundedSince.delete(hero.id);
        return false;
    }
    if (!woundedSince.has(hero.id)) {
        woundedSince.set(hero.id, 0);
        if (lastFoe.has(hero.id)) tooStrong.add(lastFoe.get(hero.id));
    }
    const waited = woundedSince.get(hero.id) + delta;
    woundedSince.set(hero.id, waited);
    if (waited >= SCENE.HEAL_MS && !HeroMotion.isLimping(hero.id)) {
        WoundedSystem.recoverHero(hero.id);
        if (hero.hp) hero.hp.current = hero.hp.max;
        woundedSince.delete(hero.id);
    }
    return true;
}

/**
 * Whether a hero has no job to show: no order, an order that lapsed, or one onto a Token they
 * could not take up (it rests, or is used up), which is then passed over a while.
 */
function jobless(heroId) {
    const status = Flags.statusOf(heroId);
    if (!status.flag || status.needsJob || status.state === 'docked') return true;
    if (status.state !== 'idle') return false;
    if (status.flag.pinnedTo) passedOver.set(status.flag.pinnedTo, clock + SCENE.PASS_OVER_MS);
    return true;
}

/** One autopilot step of `delta` game ms: a hero with no job gets one; now and then one switches. */
export function autopilot(delta) {
    clock += delta;
    const heroes = [];
    for (const hero of HeroManager.getAllHeroes()) {
        if (tendWounded(hero, delta) || HeroMotion.isLimping(hero.id)) continue;
        heroes.push(hero);
        const foe = BoardCombat.fightOfHero(hero.id) ? BoardState.getTokenById(BoardState.workTokenOf(hero.id)) : null;
        if (foe) lastFoe.set(hero.id, foe.typeId);
        if (!jobless(hero.id)) {
            idleSince.delete(hero.id);
            continue;
        }
        const waited = (idleSince.get(hero.id) ?? 0) + delta;
        idleSince.set(hero.id, waited);
        if (waited >= between(SCENE.IDLE_MS)) {
            sendHero(hero.id);
            idleSince.delete(hero.id);
        }
    }
    untilSwitch -= delta;
    if (untilSwitch <= 0) {
        untilSwitch = between(SCENE.SWITCH_MS);
        const working = heroes.filter(h => BoardState.flagOf(h.id));
        if (working.length) {
            const hero = pick(working);
            sendHero(hero.id, BoardCombat.fightOfHero(hero.id) ? 'work' : 'fight');
        }
    }
}

/** One tick of the scene: the engine's handlers, then the autopilot. */
export function sceneTick(delta = TICK_INTERVAL_MS) {
    GameLoop.runHandlers(delta);
    autopilot(delta);
}

/** Warm-up ticks played between two of {@link sceneSteps}' pauses (a few milliseconds' work). */
const WARM_UP_SLICE = 25;

/**
 * Make the scene: a new game in memory, a random place of its world travelled to, the buildings,
 * the heroes and their first jobs, then {@link SCENE.WARM_UP_MS} of play on a stepped game clock.
 * The engine's subscriptions and tick handlers must be in already (`EngineBootstrap.init`).
 *
 * A generator: it pauses after each heavy part and every few warm-up ticks, so a page can let
 * its other work through between them ({@link buildSceneInSteps}); {@link buildScene} runs it at once.
 *
 * @param {{random?: () => number, warmUpMs?: number}} [options] `random` for the scene's own
 *        choices (a test seeds it); the engine's rules draw `Math.random` as ever
 * @returns {Generator<void, object>} what was made, for the page's report, once done
 */
export function* sceneSteps({ random: rnd = Math.random, warmUpMs = SCENE.WARM_UP_MS } = {}) {
    random = rnd;
    clock = 0;
    idleSince.clear();
    woundedSince.clear();
    passedOver.clear();
    tooStrong.clear();
    lastFoe.clear();
    untilSwitch = between(SCENE.SWITCH_MS);

    GameState.initNew();
    DiscoveryManager.init();
    InventoryManager.init();
    const looks = animatedPortraits();
    EngineBootstrap.createDefaultGameData({
        worldSeed: Math.floor(random() * 0x100000000),
        lessons: false,
        hero: looks.length ? { spriteId: pick(looks) } : {}
    });
    yield;
    const place = travelToRandomCell();
    yield;
    hireHeroes(looks);
    const buildings = setDownBuildings();
    TileModifiers.rebuildAll();
    firstOrders();
    yield;

    // Played as a catch-up plays: the rules that compare moments see the time pass.
    const steps = Math.max(0, Math.round(warmUpMs / TICK_INTERVAL_MS));
    GameClock.begin(GameClock.now() - steps * TICK_INTERVAL_MS);
    try {
        for (let i = 0; i < steps; i++) {
            GameClock.advance(TICK_INTERVAL_MS);
            sceneTick(TICK_INTERVAL_MS);
            if ((i + 1) % WARM_UP_SLICE === 0) yield;
        }
    } finally {
        GameClock.end();
    }

    sceneInfo = {
        place,
        buildings,
        heroes: HeroManager.getAllHeroes().map(h => ({ id: h.id, spriteId: h.spriteId })),
        tokens: BoardState.tokens().length
    };
    return sceneInfo;
}

/** {@link sceneSteps} run to the end at once. @returns {object} what was made */
export function buildScene(options) {
    const steps = sceneSteps(options);
    let step = steps.next();
    while (!step.done) step = steps.next();
    return step.value;
}

/**
 * {@link sceneSteps} with `nextTurn()` awaited at each pause, so the page draws and answers
 * between them. @returns {Promise<object>} what was made
 */
export async function buildSceneInSteps(options, nextTurn) {
    const steps = sceneSteps(options);
    let step = steps.next();
    while (!step.done) {
        await nextTurn();
        step = steps.next();
    }
    return step.value;
}

/** Each hero now: their look, what they do and at what (for the checks run on the page). */
export function sceneHeroes() {
    return HeroManager.getAllHeroes().map((hero) => {
        const status = Flags.statusOf(hero.id);
        const fighting = !!BoardCombat.fightOfHero(hero.id);
        return {
            spriteId: hero.spriteId,
            doing: hero.status === 'wounded' ? 'wounded' : fighting ? 'fighting' : status.state,
            at: status.typeId || null
        };
    });
}

/** What {@link buildScene} made, or null. */
export function sceneSummary() {
    return sceneInfo;
}

/**
 * Play the scene at the game's own speed, one tick per {@link TICK_INTERVAL_MS}, never faster:
 * a late timer is not caught up, and nothing ticks while paused.
 */
export function startScene() {
    if (timer) return;
    timer = setInterval(() => {
        if (paused) return;
        liveTicks++;
        sceneTick(TICK_INTERVAL_MS);
    }, TICK_INTERVAL_MS);
}

/** Stop the scene's clock. */
export function stopScene() {
    if (timer) clearInterval(timer);
    timer = null;
}

/** Pause or resume (the window hidden or minimised). */
export function setScenePaused(on) {
    paused = !!on;
}

export function isScenePaused() {
    return paused;
}

export function isSceneRunning() {
    return timer !== null;
}

export function sceneTicks() {
    return liveTicks;
}
