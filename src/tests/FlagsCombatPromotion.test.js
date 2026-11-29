import { describe, it, expect, beforeEach, beforeAll, afterAll, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { loadSavedState } from '../systems/core/LoadedState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Movable from '../systems/board/Movable.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import * as NotificationSystem from '../systems/core/NotificationSystem.js';
import { applyDefeatPenalties } from '../systems/combat/DefeatPenalties.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import * as Banners from '../systems/notifications/banners.js';
import { wireNotifications, unwireNotifications } from '../systems/notifications/routing.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { resetMatTuning, setMatTuning } from '../config/matTuning.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));
/** What a defeat costs is `DefeatPenalties.test.js`'s business; here it just names a loss. */
vi.mock('../systems/combat/DefeatPenalties.js', () => ({
    applyDefeatPenalties: vi.fn(() => ['Sword'])
}));

/**
 * ⭐ Free Playmat slice 1.4c — combat flags (promotion offers retired with jobs), and an old save's
 * retired Disallow mark.
 *
 * ⚠️ Laid out on the old reaches — flag radius 400 u, Near 272 u (a Token on a
 * diagonal) — so `beforeEach` sets both. The flag radius ships at 240 u, Near at 164 u.
 */

/**
 * ⭐ **Test layout only** (Free Playmat slice 1.6d-2). The game has no tiles.
 * This is a lattice of mat points 160 u apart — the step the old board had — so
 * every distance this file turns on is unchanged: from spot 14, spot 15 is
 * 160 u, 16 is 320, 17 is 480, 21 is 226 (a diagonal) and spot 0 is 452.
 */
const C = (i) => ({ x: 400 + (i % 6) * 160, y: 200 + Math.floor(i / 6) * 160 });

/** The Token standing exactly on spot `i`, and its instance id. */
const tokenAt = (i) => BoardState.tokensAtPoint(C(i).x, C(i).y)[0] ?? null;
const idAt = (i) => tokenAt(i)?.id ?? null;

/** Which spot the Token a hero works stands on, or null. */
function workTileOf(heroId) {
    const instance = BoardState.getTokenById(BoardState.workTokenOf(heroId));
    if (!instance) return null;
    const col = Math.round((instance.x - 400) / 160);
    const row = Math.round((instance.y - 200) / 160);
    return row * 6 + col;
}

/** A hero who holds a combat skill, and so can fight. */
function fighter(id, { level = 50, hp = 100 } = {}) {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.name = id;
    hero.status = 'idle';
    hero.hp = { current: hp, max: 100 };
    hero.skills.melee = { level, xp: 0 };
    Object.values(hero.skills).forEach(s => { s.level = level; });
    return hero;
}

/** A new hero: every skill at level 1, nothing in their hands. */
function recruit(id) {
    const hero = generateHero({ name: id });
    hero.id = id;
    hero.status = 'idle';
    hero.hp = { current: 100, max: 100 };
    return hero;
}

/** A plain logger, as in `Flags.test.js`. */
function logger(id) {
    return { id, name: id, status: 'idle', level: 50, skills: { forestry: { level: 50, xp: 0 } }, hp: { current: 100, max: 100 } };
}

function put(tile, typeId, uses = undefined) {
    const instance = BoardState.createTokenInstance(typeId, uses === undefined ? tokenStartingUses(typeId) : uses);
    Placement.placeTokenAt(instance, C(tile));
    return instance;
}

const fightAt = (heroId, tile) => Orders.orderAt(heroId, C(tile));
const run = (ms) => { for (let t = 0; t < ms; t += 100) BoardRunner.tick(100); };
const reasons = (instance) => Flags.skipsOf(instance.id).map(s => s.reason);

/** Tick until the hero's enemy has taken damage; returns the fight. */
function untilDamaged(heroId) {
    for (let i = 0; i < 600; i++) {
        run(100);
        const fight = BoardCombat.fightOfHero(heroId);
        if (fight && fight.combat.enemyHp.current < fight.combat.enemyHp.max) return fight;
    }
    throw new Error('the enemy never took damage');
}

beforeAll(() => {
    Flags.init();
    BoardCombat.init();
});
afterAll(() => { Flags.teardown(); resetMatTuning(); });

beforeEach(() => {
    vi.clearAllMocks();
    resetMatTuning();
    setMatTuning('reach', 272);
    GameState.initNew();
    GameState.state.progress.rosterLimit = 20;
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    GameState.state.heroes = [fighter('h1'), fighter('h2')];
    GameState.state.inventory.maxSlots = 50;
});

// ---------------------------------------------------------------------------

describe('⭐ a hero sent to an enemy fights it (FP-32)', () => {
    it('a hero sent to bare ground beside an enemy never fights it', () => {
        put(1, 'fixture_enemy');                  // 160 u from tile 0
        fightAt('h1', 0);
        run(1000);
        expect(workTileOf('h1')).toBeNull();
        expect(BoardCombat.fightOfHero('h1')).toBeNull();
    });

    it('a second hero sent to an enemy another hero holds skips it as claimed (FP-25)', () => {
        const bear = put(15, 'fixture_enemy');
        fightAt('h1', 15);
        fightAt('h2', 15);

        expect(workTileOf('h1')).toBe(15);
        expect(workTileOf('h2')).toBeNull();
        expect(Flags.skipsOf(bear.id)).toEqual([{ heroId: 'h2', reason: Flags.SKIP.CLAIMED }]);
    });

    it('a new hero, barehanded, fights an enemy like anyone (everyone fights)', () => {
        GameState.state.heroes = [recruit('r1')];
        const a = put(15, 'fixture_enemy');

        fightAt('r1', 15);
        run(2000);

        expect(workTileOf('r1')).toBe(15);
        expect(reasons(a)).toEqual([]);
        expect(a.alert ?? null).toBeNull();
        expect(BoardCombat.getFight(idAt(15))).not.toBeNull();
    });

    it('keeps its enemy until the kill, and after it (the enemy used up) takes no nearer one by itself (FP-57)', () => {
        put(16, 'fixture_enemy');
        fightAt('h1', 16);
        expect(workTileOf('h1')).toBe(16);
        const nearer = put(15, 'fixture_enemy');

        const kills = [];
        const off = EventBus.subscribe(BOARD_EVENTS.COMBAT_RESOLVED, p => { if (p.outcome === 'victory') kills.push(p); });
        try {
            for (let i = 0; i < 600 && !kills.length; i++) {
                expect(workTileOf('h1')).toBe(16);
                run(100);
            }
            run(100);
        } finally {
            off?.();
        }

        expect(kills.length).toBe(1);
        expect(idAt(16)).toBeNull();
        expect(BoardState.heroOfInstance(nearer.id)).toBeNull();
    });

    it('a cleared-out camp lets its hero go: no fight, no wait for a restock (SP-55, 9.2)', () => {
        put(14, 'fixture_enemy', 1);
        fightAt('h1', 14);
        expect(workTileOf('h1')).toBe(14);

        for (let i = 0; i < 600 && tokenAt(14); i++) run(100);
        expect(tokenAt(14)).toBeNull();
        Flags.assign(0);

        expect(BoardCombat.fightOfHero('h1')).toBeNull();
        expect(workTileOf('h1')).toBeNull();
        expect(Flags.statusOf('h1').state).toBe('idle');
    });
});

describe('⭐ a moved enemy keeps its HP (FPP-4)', () => {
    beforeEach(() => {
        GameState.state.heroes = [fighter('h1', { level: 10 })];
    });

    // Since every Token moves (owner, polish pass), only an enemy in a fight refuses: the drag of
    // one mid-fight that this test once made is refused, and the fight is untouched.
    it('mid-fight it cannot be dragged: it stays, and its fight and HP stay with it; after the fight it moves, keeping its HP', () => {
        const bear = put(14, 'fixture_enemy');
        fightAt('h1', 14);
        const fight = untilDamaged('h1');
        const hp = fight.combat.enemyHp.current;

        expect(Placement.moveTokenTo(bear.id, C(17))).toEqual({ success: false, reason: Movable.IN_A_FIGHT });

        expect(idAt(14)).toBe(bear.id);
        expect(BoardCombat.getFight(bear.id)).toBe(fight);
        expect(fight.instanceId).toBe(bear.id);
        expect(fight.combat.enemyHp.current).toBe(hp);
        expect(BoardCombat.fightOfHero('h1')).toBe(fight);

        run(100);
        expect(BoardCombat.getFight(bear.id)).toBe(fight);
        expect(workTileOf('h1')).toBe(14);

        // Called home, the fight ends with the enemy keeping its wounds, and then it moves.
        const kept = fight.combat.enemyHp.current;
        Orders.sendHome('h1');
        expect(BoardCombat.getFight(bear.id)).toBeNull();
        expect(Placement.moveTokenTo(bear.id, C(17)).success).toBe(true);
        expect(idAt(17)).toBe(bear.id);
        expect(BoardCombat.enemyHealthOf(bear).current).toBe(kept);
    });

    /**
     * ⭐ Free placement (slice 1.6d-1) deleted the push: a Token dropped on an
     * enemy no longer shoves it aside, so the fight cannot be disturbed by
     * somebody else's drop at all. The newcomer is what moves.
     */
    it('a Token dropped on it cannot shove it — the newcomer moves instead', () => {
        const bear = put(14, 'fixture_enemy');
        fightAt('h1', 14);
        const fight = untilDamaged('h1');
        const hp = fight.combat.enemyHp.current;
        const where = { x: bear.x, y: bear.y };

        Placement.placeTokenAt(BoardState.createTokenInstance('fixture_producer', 5000), C(14));

        const landed = BoardState.getTokenById(bear.id);
        expect(landed).not.toBeNull();
        expect({ x: landed.x, y: landed.y }).toEqual(where);
        expect(BoardCombat.getFight(bear.id)).toBe(fight);
        expect(fight.combat.enemyHp.current).toBe(hp);
        expect(BoardCombat.fightOfHero('h1')).toBe(fight);
    });
});

describe('⭐ recall mid-fight (FP-43, G-4)', () => {
    beforeEach(() => {
        GameState.state.heroes = [fighter('h1', { level: 10 })];
    });

    it('ends the fight in the same call, and the next engagement is a new fight with the enemy still hurt', () => {
        put(14, 'fixture_enemy');
        fightAt('h1', 14);
        untilDamaged('h1');
        const old = BoardCombat.getFight(idAt(14));

        Flags.furl('h1');

        expect(BoardCombat.fightOfHero('h1')).toBeNull();
        expect(BoardCombat.getFight(idAt(14))).toBeNull();

        Orders.orderAt('h1', C(14));
        run(100);
        const fight = BoardCombat.getFight(idAt(14));
        expect(fight).not.toBe(old);
        expect(fight.combat.enemyHp.current).toBeLessThan(fight.combat.enemyHp.max);
    });

    it('moving the flag off its enemy ends the fight; planting back on it starts a new fight, the enemy still hurt (FP-49)', () => {
        put(14, 'fixture_enemy');
        fightAt('h1', 14);
        untilDamaged('h1');

        fightAt('h1', 0);                          // 452 u away

        expect(workTileOf('h1')).toBeNull();
        expect(BoardCombat.fightOfHero('h1')).toBeNull();
        expect(BoardCombat.getFight(idAt(14))).toBeNull();

        fightAt('h1', 14);
        run(100);
        const again = BoardCombat.getFight(idAt(14)).combat.enemyHp;
        expect(again.current).toBeLessThan(again.max);
    });
});

describe('⭐ defeat furls the flag, with one knock-out banner (FP-42)', () => {
    /** The defeats heard, and the banners they raised (the notifications' own routing). */
    function listen() {
        const defeats = [];
        const off = EventBus.subscribe(BOARD_EVENTS.HERO_DEFEATED, (p) => defeats.push(p));
        Banners.reset();
        wireNotifications();
        return { defeats, stop: () => { off(); unwireNotifications(); } };
    }

    it('takes the flag down and raises exactly one banner naming what was lost', () => {
        const weak = fighter('Weakling', { level: 1, hp: 1 });
        GameState.state.heroes = [weak];
        put(14, 'fixture_enemy');
        fightAt('Weakling', 14);

        const heard = listen();
        try {
            run(30000);
        } finally {
            heard.stop();
        }

        expect(weak.status).toBe('wounded');
        expect(BoardState.flagOf('Weakling')).toBeNull();
        expect(applyDefeatPenalties).toHaveBeenCalledTimes(1);
        expect(heard.defeats).toHaveLength(1);
        expect(heard.defeats[0].lost).toEqual(['Sword']);
        const banners = Banners.getAll();
        expect(banners.map(b => b.kind)).toEqual(['knockout']);
        expect(banners[0].line).toMatch(/carried home, injured\. Lost: Sword\.$/);
        expect(NotificationSystem.warning).not.toHaveBeenCalled();
    });

    it('says so when nothing was lost', () => {
        applyDefeatPenalties.mockReturnValueOnce([]);
        const weak = fighter('Weakling', { level: 1, hp: 1 });
        GameState.state.heroes = [weak];
        put(14, 'fixture_enemy');
        fightAt('Weakling', 14);

        const heard = listen();
        try {
            run(30000);
        } finally {
            heard.stop();
        }

        expect(Banners.getAll()).toHaveLength(1);
        expect(Banners.getAll()[0].line).toMatch(/Nothing was lost\.$/);
    });
});

describe('⭐ a Promotion Token is nothing a hero works', () => {
    beforeEach(() => {
        GameState.state.heroes = [logger('h1')];
    });

    // Rewritten with classless heroes: a Promotion Token (a retired Promotes rule) is nothing a hero
    // works, and an order onto it is refused as nothing to work.
    it('is never claimed', () => {
        const academy = put(14, 'fixture_promotion', 2);
        expect(Flags.isHeroWorkable(academy)).toBe(false);

        expect(Orders.orderAt('h1', C(14)).success).toBe(false);

        expect(workTileOf('h1')).toBeNull();
        expect(Flags.orderRefusal('h1', academy)).toEqual({ reason: Flags.ORDER_NOTHING });
    });
});

describe('⭐ an old save’s Disallow mark is dropped on load', () => {
    beforeEach(() => {
        GameState.state.heroes = [logger('h1')];
    });

    it('the Token loads without it, and a hero ordered there works it', async () => {
        put(14, 'fixture_producer');
        put(15, 'fixture_enemy');
        // What the retired Disallow mode wrote on a Token.
        tokenAt(14).disallowed = true;
        tokenAt(15).disallowed = true;

        const saved = JSON.parse(JSON.stringify(GameState.serialize()));
        expect(saved.state.board.tokens[idAt(14)].disallowed).toBe(true);
        loadSavedState(migrateState(saved.state, saved.version));

        const reloaded = tokenAt(14);
        expect('disallowed' in reloaded).toBe(false);
        expect('disallowed' in tokenAt(15)).toBe(false);
        expect(Flags.orderRefusal('h1', reloaded)).toBeNull();
        expect(Orders.orderAt('h1', C(14)).success).toBe(true);
        run(100);
        expect(workTileOf('h1')).toBe(14);
    });
});
