// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import './fixtures/testTokens.js';
import { pickRecipe } from './fixtures/stations.js';
import * as fixtures from '../../bench/fixtures.mjs';
import { GameState } from '../state/GameState.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as SpawnerSystem from '../systems/board/SpawnerSystem.js';
import * as StationRecipe from '../systems/board/StationRecipe.js';
import * as Hideouts from '../systems/board/Hideouts.js';
import * as Laboratories from '../systems/board/Laboratories.js';
import * as Mastery from '../systems/progression/Mastery.js';
import * as Flags from '../systems/board/Flags.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, getTokenType, tokenSpritePath } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerRecipePools } from '../config/registries/recipePoolRegistry.js';
import { registerMasteryLadder, resetMasteryLadder } from '../config/registries/masteryLadderRegistry.js';
import { HIDEOUT_KIND } from '../config/registries/crime.js';
import { LABORATORY_KIND } from '../config/registries/mastery.js';
import { KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { TokenCard, CARD_WIDTH_PX, CARD_MAX_WIDTH_PX } from '../ui/components/board/TokenCard.jsx';
import { CHOICE_PICTURE_PX } from '../ui/components/board/TargetSelector.jsx';
import { CARD_LAYOUTS, CARD_SECTION, inLayoutOrder } from '../ui/components/board/cardLayouts.js';
import { tokenCardModel, CARD_BLOCK } from '../ui/components/board/tokenCard.js';
import { DemolishButton } from '../ui/components/drawer/LeaveMatControl.jsx';
import { bookIconSrc } from '../ui/components/base/PixelBook.jsx';
import { bombIconSrc, BOMB_ICON_PX } from '../ui/components/drawer/bombIcon.js';
import { mapModeIconSrc } from '../ui/components/board/mapModeCursor.js';
import { MAP_MODE } from '../ui/hooks/useMapMode.js';
import { EventBus } from '../systems/core/EventBus.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { startTheftWatch, resetTheftWatch } from '../ui/components/board/lastTheft.js';
import * as Thefts from '../systems/board/Thefts.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * The Token card per skill (owner 2026-11-29): the scene behind the whole card and its name band,
 * the stat line first and the choice next on every kind of card, the mastery dial last, Demolish
 * an icon in the band, no Charges cell, the choice's own large picture apart from the Loot, and no
 * combat stat block on an enemy's card.
 */

const FX = 'fixture_clp_yield';
const WHEAT = 'fixture_clp_wheat';
const SEED = 'fixture_clp_seed';
const MOTE = 'fixture_clp_mote';
registerItems({
    [WHEAT]: { id: WHEAT, name: 'Layout Wheat', type: 'material', stackable: true, equipSlot: '', sprite: 'i_wheat' },
    [SEED]: { id: SEED, name: 'Layout Seed', type: 'material', stackable: true, equipSlot: '', sprite: 'i_wheat_seed' },
    [MOTE]: { id: MOTE, name: 'Layout Mote', type: 'material', stackable: true, equipSlot: '', sprite: 'i_emerald_uncut' }
});
registerEffects({
    [FX]: { id: FX, name: 'Layout Eye', statements: [{ id: 'stm_clp_yield', keyword: KEYWORD.PROVIDES, to: null, reach: 'self', payload: { type: EFFECT_TYPES.YIELD, bucket: 'percentage', value: 0.25 } }] }
});
const vein = {
    id: 'clp_vein', name: 'Layout Vein', tokenType: 'resource', rarity: 'common', uses: 5, sprite: 't_ore_vein_copper', requiresHero: true,
    config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 3000, xp: 1, inputs: [], outputs: [{ itemId: WHEAT, chance: 100, minQty: 1, maxQty: 1 }] }
};
registerTokenTypes({
    clp_vein: vein,
    clp_enemy: {
        id: 'clp_enemy', name: 'Layout Goblin', tokenType: 'enemy', rarity: 'common', uses: 1, sprite: 'e_goblin', requiresHero: true,
        enemy: { level: 3, style: 'ranged', resistances: { slash: 25 }, moves: [{ name: 'Jab', damageType: 'stab' }] },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 12000, xp: 0, inputs: [], outputs: [{ itemId: WHEAT, chance: 100, minQty: 1, maxQty: 1 }] },
        steal: { outputs: [{ itemId: WHEAT, chance: 60, minQty: 1, maxQty: 2 }], rareTable: { chance: 4, entries: [{ itemId: MOTE, weight: 1 }] } }
    },
    clp_camp: {
        id: 'clp_camp', name: 'Layout Camp', tokenType: 'spawner', rarity: 'common', uses: null, sprite: 't_pasture_cow', requiresHero: false,
        config: null, spawner: { spawns: [{ typeId: 'clp_enemy', weight: 1 }], allowance: 2, intervalMs: 1000, upkeep: [] }
    },
    clp_hideout: {
        id: 'clp_hideout', name: 'Layout Hideout', tokenType: 'station', rarity: 'common', uses: null, sprite: 't_campfire', requiresHero: true,
        config: { skill: 'crime', skillRequired: 1, cycleTimeMs: 3000, xp: 2, inputs: [], outputs: [] },
        statements: [{ id: 'stm_clp_hide', keyword: KEYWORD.STATION, payload: { skill: 'crime', stationKind: HIDEOUT_KIND } }]
    },
    clp_lab: {
        id: 'clp_lab', name: 'Layout Lab', tokenType: 'station', rarity: 'common', uses: null, sprite: 't_campfire', requiresHero: true,
        config: { skill: 'science', skillRequired: 1, cycleTimeMs: 2000, xp: 3, inputs: [], outputs: [] },
        laboratory: { maxLevel: 20 },
        statements: [{ id: 'stm_clp_lab', keyword: KEYWORD.STATION, payload: { skill: 'science', stationKind: LABORATORY_KIND } }]
    },
    clp_field: {
        id: 'clp_field', name: 'Layout Field', tokenType: 'station', rarity: 'common', uses: null, sprite: 't_farmland', requiresHero: true,
        config: { skill: 'farming', skillRequired: 1, cycleTimeMs: 2000, xp: 1, inputs: [], outputs: [] },
        statements: [{ id: 'stm_clp_field', keyword: KEYWORD.STATION, payload: { skill: 'farming', stationKind: 'field' } }],
        field: { emptySprite: 't_farmland', growingSprite: 't_garden' }
    },
    clp_summon: {
        id: 'clp_summon', name: 'Summoned Layout Slime', rarity: 'common', summon: { of: 'token_small_slime', skills: { farming: 10 } }
    },
    clp_circle: {
        id: 'clp_circle', name: 'Layout Circle', tokenType: 'station', rarity: 'rare', uses: null, sprite: 't_campfire', requiresHero: true,
        summonCircle: { charges: 3, perLevel: 0 },
        config: { skill: 'summoning', skillRequired: 1, cycleTimeMs: 2000, xp: 0, inputs: [], outputs: [] },
        statements: [{ id: 'stm_clp_circle', keyword: KEYWORD.STATION, payload: { skill: 'summoning' } }]
    }
});
registerRecipePools({
    farming: [{
        id: 'recipe_clp_wheat', name: 'Layout Wheat', levelRequirement: 1, durationMs: 2000, xp: 1, stationKinds: ['field'],
        inputs: [{ itemId: SEED, quantity: 1 }], outputs: [{ itemId: WHEAT, chance: 100, minQty: 1, maxQty: 1 }],
        crop: { growMs: 60000, load: 3 }
    }],
    summoning: [{
        id: 'recipe_clp_summon', name: 'Summoned Layout Slime', skill: 'summoning', levelRequirement: 1, requiresContext: [],
        inputs: [{ itemId: MOTE, quantity: 1 }], outputs: [{ tokenId: 'clp_summon', chance: 100, minQty: 1, maxQty: 1 }], durationMs: 2000, xp: 7
    }]
});

const h = React.createElement;
const mount = (typeId, instanceId) => render(h(DndContext, null, h(TokenCard, { typeId, instanceId, onClose: () => {} }))).container;
/** The panel's sections under the name band, top to bottom. */
const middle = (root) => [...root.querySelector('[data-card-panel]').children].map(e => e.getAttribute('data-card-block')).filter(Boolean);

beforeAll(() => {
    Flags.init();
    registerMasteryLadder({ curve: { firstLevelXp: 1, stepPct: 0 }, ladder: [{ level: 3, effectId: FX, scale: 1 }] });
});
afterAll(() => { Flags.teardown(); resetMasteryLadder(); });
afterEach(() => cleanup());
beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    GameState.state.heroes = [];
    Mastery.apply();
});

describe('⭐ the scene behind the whole card, name band included', () => {
    it('the scene fills the card under the band, and the band is a see-through strip over it', () => {
        const v = fixtures.placeAt('clp_vein', 400, 300);
        const root = mount('clp_vein', v.id);
        const card = root.querySelector('[data-token-card]');
        const win = card.querySelector('[data-card-art-window]');
        expect(win.parentElement).toBe(card);
        expect(win.className).toContain('inset-0');
        const band = card.querySelector('[data-card-block="name"]');
        expect(band.getAttribute('data-card-band')).toBe('scene');
        expect(band.className).toContain('bg-black/45');
        expect(band.className).not.toContain('bg-black/80');
        // The band lies over the window: it comes after it, inside the scrolling list.
        expect(win.compareDocumentPosition(band) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
});

describe('⭐ the stat line first, then the choice, on every kind of card; the dial last', () => {
    it('a node: the stat line first, the dial last', () => {
        const v = fixtures.placeAt('clp_vein', 400, 300);
        const order = middle(mount('clp_vein', v.id));
        expect(order[0]).toBe('stats');
        expect(order.at(-1)).toBe('mastery');
    });

    it('a station: the stat line, then the recipe', () => {
        const station = pickRecipe(fixtures.placeAt('fixture_kitchen', 400, 300), 'pooled_stew');
        expect(middle(mount('fixture_kitchen', station.id)).slice(0, 2)).toEqual(['stats', 'recipe']);
    });

    it('a Field: the stat line, then the crop', () => {
        const field = fixtures.placeAt('clp_field', 400, 300);
        expect(StationRecipe.setSelectedRecipe(field, 'recipe_clp_wheat')).toBeTruthy();
        const root = mount('clp_field', field.id);
        expect(middle(root).slice(0, 2)).toEqual(['stats', 'recipe']);
        expect(root.querySelector('[data-choice-face="recipe"]').textContent).toContain('Crop');
        expect(root.querySelector('[data-choice-picture] .gi-icon-64')).not.toBeNull();
    });

    it('a Hideout: the stat line, then the camp, then its Loot and its own Rare Loot', () => {
        const hide = fixtures.placeAt('clp_hideout', 800, 500);
        const camp = fixtures.placeAt('clp_camp', 960, 500);
        SpawnerSystem.attemptSpawn(camp, getTokenType('clp_camp'), Math.random);
        Hideouts.setTarget(hide, camp.id);
        const root = mount('clp_hideout', hide.id);
        expect(middle(root).slice(0, 4)).toEqual(['stats', 'theft', 'steals', 'rare']);
        expect(root.querySelector('[data-card-block="steals"]').textContent).toContain('Loot');
        expect(root.querySelector('[data-card-block="steals"] [data-card-rare]')).toBeNull();
    });

    it('a Laboratory: the stat line, then the kind; its dial last', () => {
        const lab = fixtures.placeAt('clp_lab', 800, 500);
        fixtures.placeAt('clp_vein', 960, 500);
        TileModifiers.rebuildAll();
        expect(Laboratories.setStudyKind(lab, 'clp_vein')).toBe(true);
        const order = middle(mount('clp_lab', lab.id));
        expect(order.slice(0, 2)).toEqual(['stats', 'study']);
        expect(order.at(-1)).toBe('mastery');
    });

    it('a Summoning Circle: the stat line, then what it calls', () => {
        const circle = fixtures.placeAt('clp_circle', 400, 300);
        StationRecipe.setSelectedRecipe(circle, 'recipe_clp_summon');
        const root = mount('clp_circle', circle.id);
        expect(middle(root).slice(0, 3)).toEqual(['stats', 'recipe', 'requires']);
        expect(root.querySelector('[data-choice-face="recipe"] span.gi-caps').textContent).toBe('Summon');
    });

    it('an enemy and its camp: the stat line first, the dial last', () => {
        const e = fixtures.placeAt('clp_enemy', 400, 300);
        const order = middle(mount('clp_enemy', e.id));
        expect(order[0]).toBe('stats');
        expect(order.at(-1)).toBe('mastery');
        cleanup();
        const camp = fixtures.placeAt('clp_camp', 900, 300);
        expect(middle(mount('clp_camp', camp.id)).at(-1)).toBe('mastery');
    });

    it('every layout puts the status strips first, then the stats, the choice and the dial last', () => {
        for (const order of Object.values(CARD_LAYOUTS)) {
            expect(order[0]).toBe(CARD_SECTION.STATUS);
            expect(order[1]).toBe(CARD_SECTION.STATS);
            expect(order[2]).toBe(CARD_SECTION.CHOICE);
            expect(order.at(-1)).toBe(CARD_SECTION.MASTERY);
        }
        const keyed = [CARD_SECTION.MASTERY, CARD_SECTION.LOOT, CARD_SECTION.CHOICE, CARD_SECTION.STATS, CARD_SECTION.STATUS].map(key => ({ key }));
        expect(inLayoutOrder(keyed).map(s => s.key)).toEqual([CARD_SECTION.STATUS, CARD_SECTION.STATS, CARD_SECTION.CHOICE, CARD_SECTION.LOOT, CARD_SECTION.MASTERY]);
    });
});

describe('⭐ the choice shows its output large, apart from the Loot', () => {
    it('a station: its main output at the choice\'s size, larger than a Loot row\'s icon; the Loot rows unchanged', () => {
        const station = pickRecipe(fixtures.placeAt('fixture_kitchen', 400, 300), 'pooled_stew');
        const model = tokenCardModel('fixture_kitchen', station.id);
        const recipe = model.blocks.find(b => b.id === CARD_BLOCK.RECIPE);
        const root = mount('fixture_kitchen', station.id);
        const picture = root.querySelector('[data-choice-picture]');
        expect(picture).not.toBeNull();
        expect(CHOICE_PICTURE_PX).toBe(64);
        expect(picture.querySelector('.gi-icon-64')).not.toBeNull();
        // A Loot row's icon is smaller, and the Loot keeps every row.
        const loot = root.querySelector('[data-card-block="makes"]');
        expect(loot.querySelector('.gi-icon-64')).toBeNull();
        expect(loot.querySelector('[data-item-bar-sprite]')).not.toBeNull();
        expect(root.querySelectorAll('[data-card-block="makes"] [data-item-bar]')).toHaveLength(recipe.makes.length);
        expect(recipe.out).toEqual({ itemId: recipe.makes[0].itemId });
    });

    it('a Summoning Circle: its summon in the summon\'s own (spectral) look, with the skill it works', () => {
        const circle = fixtures.placeAt('clp_circle', 400, 300);
        StationRecipe.setSelectedRecipe(circle, 'recipe_clp_summon');
        const model = tokenCardModel('clp_circle', circle.id);
        const recipe = model.blocks.find(b => b.id === CARD_BLOCK.RECIPE);
        expect(recipe).toMatchObject({ heading: 'Summon', out: { typeId: 'clp_summon' }, sub: 'Farming 10' });
        const root = mount('clp_circle', circle.id);
        const img = root.querySelector('[data-choice-picture] img');
        expect(img.getAttribute('src')).toContain(tokenSpritePath('clp_summon'));
        expect(tokenSpritePath('clp_summon')).toContain('summon-spectral');
    });

    it('a Hideout\'s camp and a Laboratory\'s kind are drawn large as their choice\'s picture', () => {
        const hide = fixtures.placeAt('clp_hideout', 800, 500);
        const camp = fixtures.placeAt('clp_camp', 960, 500);
        Hideouts.setTarget(hide, camp.id);
        const root = mount('clp_hideout', hide.id);
        expect(root.querySelector('[data-choice-picture] img').getAttribute('src')).toContain(tokenSpritePath('clp_camp'));
    });
});

describe('⭐ the owner’s look of 2026-11-30', () => {
    it('Demolish is a pixel bomb, not the X; marked and refused look as before', () => {
        const v = fixtures.placeAt('fixture_kitchen', 400, 300);
        const root = render(h(DemolishButton, { instanceId: v.id })).container;
        const img = root.querySelector('[data-demolish] img');
        expect(img.getAttribute('data-demolish-icon')).toBe('bomb');
        expect(img.getAttribute('src')).toBe(bombIconSrc());
        expect(img.getAttribute('src')).not.toBe(mapModeIconSrc(MAP_MODE.DEMOLISH));
        expect(Number(img.getAttribute('width'))).toBe(BOMB_ICON_PX);
        expect(decodeURIComponent(bombIconSrc())).toContain("shape-rendering='crispEdges'");
    });

    it('the Change button sits beside the picture, under the name, on every choice; Choose sits there too', () => {
        const station = pickRecipe(fixtures.placeAt('fixture_kitchen', 400, 300), 'pooled_stew');
        const check = (root, mark) => {
            const face = root.querySelector(`[data-choice-face="${mark}"]`);
            const words = face.querySelector('[data-choice-words]');
            const btn = face.querySelector(`[data-card-change-${mark}]`);
            expect(btn.parentElement).toBe(words);
            expect(words.previousElementSibling?.hasAttribute('data-choice-picture') ?? true).toBe(true);
            expect(words.firstElementChild).not.toBe(btn);
        };
        check(mount('fixture_kitchen', station.id), 'recipe');
        cleanup();
        const hide = fixtures.placeAt('clp_hideout', 800, 500);
        const camp = fixtures.placeAt('clp_camp', 960, 500);
        Hideouts.setTarget(hide, camp.id);
        check(mount('clp_hideout', hide.id), 'camp');
        cleanup();
        const lab = fixtures.placeAt('clp_lab', 400, 900);
        fixtures.placeAt('clp_vein', 560, 900);
        TileModifiers.rebuildAll();
        Laboratories.setStudyKind(lab, 'clp_vein');
        check(mount('clp_lab', lab.id), 'node');
        cleanup();
        // Nothing picked: the gold words, then Choose, in the same column.
        const fresh = fixtures.placeAt('clp_hideout', 1700, 900);
        const root = mount('clp_hideout', fresh.id);
        fireEvent.click(root.querySelector('[data-camp-back]'));
        const words = root.querySelector('[data-choice-face="camp"] [data-choice-words]');
        expect(words.querySelector('[data-target-none]')).not.toBeNull();
        expect(words.querySelector('[data-card-change-camp]')).not.toBeNull();
        expect(root.querySelector('[data-choice-face="camp"] [data-choice-picture]')).toBeNull();
    });

    it('the Hideout’s choice keeps one line, the chance to be caught, even guarded and after a theft', () => {
        const hide = fixtures.placeAt('clp_hideout', 800, 500);
        const camp = fixtures.placeAt('clp_camp', 960, 500);
        SpawnerSystem.attemptSpawn(camp, getTokenType('clp_camp'), Math.random);
        Hideouts.setTarget(hide, camp.id);
        Thefts.setGuard(camp, 'clp_enemy');
        startTheftWatch();
        EventBus.publish(BOARD_EVENTS.THEFT, { instanceId: hide.id, campId: camp.id, campTypeId: 'clp_camp', caught: true, items: [], guardId: null });
        try {
            const face = mount('clp_hideout', hide.id).querySelector('[data-choice-face="camp"] [data-choice-words]');
            const lines = [...face.children].filter(e => !e.hasAttribute('data-target-chosen') && !e.hasAttribute('data-card-change-camp'));
            expect(lines).toHaveLength(1);
            expect(lines[0].textContent).toMatch(/^Caught \d+(\.\d+)?%$/);
            expect(face.querySelector('[data-card-theft-guard], [data-card-theft-last]')).toBeNull();
        } finally {
            resetTheftWatch();
        }
    });
});

describe('⭐ the owner\u2019s look of 2026-11-30, second round', () => {
    it('the band holds Demolish, the open book and the close X: no Limes', () => {
        const station = pickRecipe(fixtures.placeAt('fixture_kitchen', 400, 300), 'pooled_stew');
        const band = mount('fixture_kitchen', station.id).querySelector('[data-card-block="name"]');
        expect(band.querySelector('[data-limes-blurb]')).toBeNull();
        expect([...band.querySelectorAll('button')].map(b => (b.hasAttribute('data-demolish') ? 'demolish' : b.hasAttribute('data-card-look-up') ? 'book' : b.hasAttribute('data-card-close') ? 'close' : '?')))
            .toEqual(['demolish', 'book', 'close']);
        const book = band.querySelector('[data-card-look-up] img[data-pixel-book]');
        expect(book.getAttribute('src')).toBe(bookIconSrc());
        expect(decodeURIComponent(bookIconSrc())).toContain("shape-rendering='crispEdges'");
        expect(Number(book.getAttribute('height'))).toBe(BOMB_ICON_PX - 2);
    });

    it('the book wears the band’s icon-button outline, as Demolish and the X do: the sprite itself is the button', () => {
        const station = pickRecipe(fixtures.placeAt('fixture_kitchen', 400, 300), 'pooled_stew');
        const band = mount('fixture_kitchen', station.id).querySelector('[data-card-block="name"]');
        const buttons = ['[data-demolish]', '[data-card-look-up]', '[data-card-close]'].map(sel => band.querySelector(sel));
        for (const b of buttons) {
            const cls = b.className.split(/\s+/);
            expect(cls, b.outerHTML).toContain('ui-icon-button');
            expect(cls).toContain('bg-transparent');
            // The outline is drawn on the button's own picture, its direct child.
            expect(b.querySelector(':scope > img')).not.toBeNull();
        }
    });

    it('the Hideout and the Laboratory read Change Target (Choose Target with nothing picked); headings Steals from and Studies', () => {
        const hide = fixtures.placeAt('clp_hideout', 800, 500);
        const camp = fixtures.placeAt('clp_camp', 960, 500);
        Hideouts.setTarget(hide, camp.id);
        const h1 = mount('clp_hideout', hide.id);
        expect(h1.querySelector('[data-card-change-camp]').textContent).toBe('Change Target');
        expect(h1.querySelector('[data-choice-face="camp"] span.gi-caps').textContent).toBe('Steals from');
        cleanup();
        const lab = fixtures.placeAt('clp_lab', 400, 900);
        fixtures.placeAt('clp_vein', 560, 900);
        TileModifiers.rebuildAll();
        Laboratories.setStudyKind(lab, 'clp_vein');
        const l1 = mount('clp_lab', lab.id);
        expect(l1.querySelector('[data-card-change-node]').textContent).toBe('Change Target');
        expect(l1.querySelector('[data-choice-face="node"] span.gi-caps').textContent).toBe('Studies');
        cleanup();
        const fresh = fixtures.placeAt('clp_hideout', 1700, 900);
        const f = mount('clp_hideout', fresh.id);
        fireEvent.click(f.querySelector('[data-camp-back]'));
        expect(f.querySelector('[data-card-change-camp]').textContent).toBe('Choose Target');
    });

    it('no requirement under the kind: the stat line above has its level; the camp keeps its Crime level (shown nowhere else)', () => {
        const lab = fixtures.placeAt('clp_lab', 400, 900);
        fixtures.placeAt('clp_vein', 560, 900);
        TileModifiers.rebuildAll();
        Laboratories.setStudyKind(lab, 'clp_vein');
        const l1 = mount('clp_lab', lab.id);
        expect(l1.querySelector('[data-choice-face="node"]').textContent).not.toMatch(/Science \d/);
        expect(l1.querySelector('[data-card-block="stats"] [data-card-skill="science"]').textContent).toBe('1');
        cleanup();
        const hide = fixtures.placeAt('clp_hideout', 800, 500);
        const camp = fixtures.placeAt('clp_camp', 960, 500);
        Hideouts.setTarget(hide, camp.id);
        expect(mount('clp_hideout', hide.id).querySelector('[data-choice-face="camp"]').textContent).toContain('Crime');
    });

    it('the two titles keep one line: no wrap, an ellipsis past the cap, sliding to their end on hover (no tooltip)', () => {
        const station = pickRecipe(fixtures.placeAt('fixture_kitchen', 400, 300), 'pooled_stew');
        const root = mount('fixture_kitchen', station.id);
        const titles = root.querySelectorAll('[data-card-title]');
        expect(titles.length).toBeGreaterThanOrEqual(1);
        for (const title of titles) {
            expect(title.className).toContain('whitespace-nowrap');
            expect(title.className).toContain('text-ellipsis');
            expect(title.hasAttribute('data-scroll-name-box')).toBe(true);
            expect(title.getAttribute('data-tip')).toBeNull();
            expect(title.hasAttribute('title')).toBe(false);
            expect(title.querySelector('[data-card-title-text]')).not.toBeNull();
        }
        expect(CARD_MAX_WIDTH_PX).toBeGreaterThan(CARD_WIDTH_PX);
    });

    it('⭐ the card grows to its widest title, up to the cap', () => {
        // jsdom lays nothing out: give the title room and text widths as a browser would.
        const spy = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function () {
            if (this.hasAttribute?.('data-card-title-text')) return this.textContent.length * 14;
            if (this.hasAttribute?.('data-token-card')) return parseInt(this.style.width, 10) || CARD_WIDTH_PX;
            return 0;
        });
        const cw = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function () {
            if (this.hasAttribute?.('data-card-title')) {
                const card = this.closest('[data-token-card]');
                return (parseInt(card.style.width, 10) || CARD_WIDTH_PX) - 120;
            }
            return 0;
        });
        try {
            registerTokenTypes({ clp_long: { ...vein, id: 'clp_long', name: 'A Long Token Name' } });
            registerTokenTypes({ clp_huge: { ...vein, id: 'clp_huge', name: 'An Extremely Long Token Name That Cannot Possibly Fit In Any Card' } });
            const a = fixtures.placeAt('clp_long', 400, 300);
            const card = mount('clp_long', a.id).querySelector('[data-token-card]');
            expect(parseInt(card.style.width, 10)).toBe(120 + 'A Long Token Name'.length * 14);
            cleanup();
            const b = fixtures.placeAt('clp_huge', 900, 300);
            expect(parseInt(mount('clp_huge', b.id).querySelector('[data-token-card]').style.width, 10)).toBe(CARD_MAX_WIDTH_PX);
            cleanup();
            const c = fixtures.placeAt('clp_vein', 1300, 300);
            expect(parseInt(mount('clp_vein', c.id).querySelector('[data-token-card]').style.width, 10)).toBe(CARD_WIDTH_PX);
        } finally {
            spy.mockRestore();
            cw.mockRestore();
        }
    });
});
