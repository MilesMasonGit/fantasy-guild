import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameState } from '../state/GameState.js';
import { applyDefeatPenalties } from '../systems/combat/DefeatPenalties.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { DEFEAT_PENALTY } from '../config/loopConstants.js';

// Locks what losing a fight costs.

// `vi.hoisted` because vi.mock factories are hoisted above normal top-level
// consts — without it the item factory runs before TABLE exists and the card
// registry logs "Cannot access 'TABLE' before initialization" on load.
const { TABLE, STATEMENTS } = vi.hoisted(() => ({
    TABLE: {
        g_sword:  { id: 'g_sword',  name: 'Sword',  equipSlot: 'hand' },
        c_pie:    { id: 'c_pie',    name: 'Pie',    equipSlot: 'food' },
        c_ale:    { id: 'c_ale',    name: 'Ale',    equipSlot: 'drink' },
        c_potion: { id: 'c_potion', name: 'Potion', equipSlot: 'consumable' },
        c_elixir: { id: 'c_elixir', name: 'Elixir', equipSlot: 'consumable' },
        c_arrow:  { id: 'c_arrow',  name: 'Arrow',  equipSlot: 'consumable' }
    },
    // What an item does when carried: only the elixir waits on a fight starting.
    STATEMENTS: { c_elixir: [{ when: { event: 'COMBAT_ENGAGED' } }] }
}));

let hero;
let bank;

vi.mock('../config/registries/itemRegistry.js', () => ({
    getItem: vi.fn((id) => TABLE[id] || null),
    getAllItems: vi.fn(() => TABLE),
    DEFAULT_MAX_STACK: 1e12
}));

vi.mock('../config/registries/equipmentConstants.js', () => ({
    getEquippedEntries: vi.fn(() => hero._equipped),
    // Only the weapon is gear; food and drink are sustenance on the same grid.
    isGearCategory: vi.fn((cat) => cat === 'hand'),
    isSustenanceCategory: vi.fn((cat) => cat === 'food' || cat === 'drink'),
    // The Prep Phase class (potions/scrolls/runes) — mirrors the real registry,
    // where `consumable` is the only id of kind CONSUMABLE.
    isConsumableCategory: vi.fn((cat) => cat === 'consumable')
}));

vi.mock('../systems/hero/HeroEffects.js', () => ({
    itemStatements: vi.fn((id) => STATEMENTS[id] || [])
}));

vi.mock('../systems/hero/HeroManager.js', () => ({
    getHero: vi.fn(() => hero),
    setHeroStatus: vi.fn((_id, s) => { hero.status = s; }),
    modifyHeroHp: vi.fn(),
}));

vi.mock('../systems/inventory/InventoryManager.js', () => ({
    InventoryManager: {
        getItemCount: vi.fn((id) => bank[id] || 0),
        removeItem: vi.fn((id, n) => { bank[id] = Math.max(0, (bank[id] || 0) - n); }),
        hasItem: vi.fn((id, n) => (bank[id] || 0) >= n),
        addItem: vi.fn()
    }
}));

// What a broken piece costs (the hero's own copy, or an older link's Bank unit) is the
// EquipmentManager's to say: `OneItemOneHero.test.js` covers it.
vi.mock('../systems/equipment/EquipmentManager.js', () => ({
    destroyEquipped: vi.fn((_h, index) => { hero._equipped = hero._equipped.filter(e => e.index !== index); })
}));

vi.mock('../systems/core/NotificationSystem.js', () => ({
    success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn()
}));

function seed() {
    GameState.initNew();
    hero = {
        id: 'hero_1', name: 'Tester', status: 'working',
        hp: { current: 0, max: 100 },
        _equipped: [
            { index: 0, category: 'hand', itemId: 'g_sword' },
            { index: 1, category: 'food', itemId: 'c_pie' },
            { index: 2, category: 'drink', itemId: 'c_ale' },
            { index: 3, category: 'consumable', itemId: 'c_potion' }
        ]
    };
    bank = { g_sword: 1, c_pie: 100, c_ale: 40, c_potion: 80 };
    GameState.state.heroes = [hero];
}

beforeEach(seed);

describe('Consumable loss walks the HERO GRID (D-19 + C-7/C-8)', () => {
    it('destroys a share of every carried consumable stack', () => {
        applyDefeatPenalties('hero_1');

        // 25% of each banked stack — and it finds them on the grid.
        expect(bank.c_pie).toBe(75);
        expect(bank.c_ale).toBe(30);
    });

    it('scales with how much the hero carries', () => {
        hero._equipped = [{ index: 1, category: 'food', itemId: 'c_pie' }];
        applyDefeatPenalties('hero_1');

        expect(bank.c_pie).toBe(75);
        expect(bank.c_ale).toBe(40);        // not carried, so untouched
    });

    it('exempts a Consumable that is not a drink (a plain potion, arrows) from stack loss', () => {
        hero._equipped.push({ index: 4, category: 'consumable', itemId: 'c_arrow' });
        bank.c_arrow = 40;
        applyDefeatPenalties('hero_1');

        expect(bank.c_potion).toBe(80);
        expect(bank.c_arrow).toBe(40);
    });

    it('takes a quarter of an elixir held in the Drink slot, by the same rounding as any stack', () => {
        hero._equipped = [{ index: 2, category: 'consumable', itemId: 'c_elixir' }, { index: 3, category: 'food', itemId: 'c_pie' }];
        bank.c_elixir = 8;
        applyDefeatPenalties('hero_1');

        expect(bank.c_elixir).toBe(6);
        expect(bank.c_pie).toBe(75);

        hero._equipped = [{ index: 2, category: 'consumable', itemId: 'c_elixir' }];
        bank.c_elixir = 3;
        applyDefeatPenalties('hero_1');
        expect(bank.c_elixir).toBe(2);      // ceil(0.75) = 1, as a stack of food loses
    });

    it('still taxes food and drink, which are not exempt', () => {
        applyDefeatPenalties('hero_1');

        expect(bank.c_pie).toBe(75);        // eaten for real by tryEat
        expect(bank.c_ale).toBe(30);
    });

    it('uses the tunable ratio rather than a hardcoded quarter', () => {
        expect(DEFEAT_PENALTY.CONSUMABLE_LOSS_RATIO).toBeGreaterThan(0);
        expect(DEFEAT_PENALTY.CONSUMABLE_LOSS_RATIO).toBeLessThan(1);
    });
});

describe('⭐ reports what was lost instead of announcing it (Free Playmat FP-42)', () => {
    it('returns a destroyed piece and each stack loss by name', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);      // the sword breaks
        const lost = applyDefeatPenalties('hero_1');
        Math.random.mockRestore();

        expect(lost).toEqual(['25 Pie', '10 Ale', 'Sword']);
    });

    it('returns an empty list when nothing was lost, and sends no notification itself', async () => {
        const NotificationSystem = await import('../systems/core/NotificationSystem.js');
        hero._equipped = [{ index: 0, category: 'hand', itemId: 'g_sword' }];
        vi.spyOn(Math, 'random').mockReturnValue(0.99);   // nothing breaks
        const lost = applyDefeatPenalties('hero_1');
        Math.random.mockRestore();

        expect(lost).toEqual([]);
        expect(NotificationSystem.warning).not.toHaveBeenCalled();
    });
});

describe('Gear loss (D-19)', () => {
    it('can permanently destroy an equipped gear piece: the hero\'s own copy, not the Bank\'s spare', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);      // always breaks
        applyDefeatPenalties('hero_1');

        expect(EquipmentManager.destroyEquipped).toHaveBeenCalledWith('hero_1', 0);
        expect(bank.g_sword).toBe(1);
        expect(hero._equipped.find(e => e.itemId === 'g_sword')).toBeUndefined();
        Math.random.mockRestore();
    });

    it('spares gear on a lucky roll', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.99);   // never breaks
        applyDefeatPenalties('hero_1');

        expect(bank.g_sword).toBe(1);
        Math.random.mockRestore();
    });

    it('never rolls consumables for breakage — they are already taxed', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0);      // everything breakable breaks
        applyDefeatPenalties('hero_1');

        // Punishing the same loss twice is the thing to avoid: the pie and ale
        // lost stack above, and must not ALSO be destroyed as equipment.
        expect(hero._equipped.some(e => e.itemId === 'c_pie')).toBe(true);
        expect(hero._equipped.some(e => e.itemId === 'c_ale')).toBe(true);
        Math.random.mockRestore();
    });
});
