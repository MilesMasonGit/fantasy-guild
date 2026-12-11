// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { GameState } from '../state/GameState.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as Flags from '../systems/board/Flags.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { DiscoveryManager } from '../systems/core/DiscoveryManager.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { getEnemyProfile } from '../config/registries/enemyProfile.js';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { tokenCardModel, CARD_BLOCK, enemyKindsOnCard } from '../ui/components/board/tokenCard.js';
import { fightWindows, resetFightPanels, enemyInspectKey } from '../ui/components/combat/fightPanelStore.js';
import { FightPanelPopup } from '../ui/components/combat/FightPanelPopup.jsx';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => [])
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

/**
 * An enemy's Token card (owner 2026-11-29): level, style, health, XP, Loot and Rare Loot, its kinds'
 * names from the start, the dial last. Its hit, moves, resistances and attack speed are the fight
 * window's, never the card's: a button on the card opens that window on the enemy at rest.
 */

registerEffects({ etc_flutter: { id: 'etc_flutter', name: 'Flutter', statements: [] } });
registerTokenTypes({
    etc_hen: {
        id: 'etc_hen', name: 'Card Hen', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 5, sprite: 'e_chicken',
        requiresHero: true,
        enemy: {
            level: 4, style: 'ranged', kinds: ['effect_brute', 'effect_nimble'],
            resistances: { slash: 25, crush: 25, stab: 25, fire: -50 },
            moves: [
                { name: 'Peck', damageType: 'stab' },
                { name: 'Flutter', hits: false, effectId: 'etc_flutter', target: 'self', lasts: 'attack' }
            ]
        },
        config: {
            skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [],
            outputs: [
                { itemId: 'item_bones', chance: 100, minQty: 1, maxQty: 2 },
                { itemId: 'item_copper_ore', chance: 30, minQty: 1, maxQty: 1 }
            ]
        }
    }
});

const h = React.createElement;
const q = (root, sel) => root.querySelector(sel);
const text = (el) => el?.textContent.replace(/\s+/g, ' ').trim();
const combatBlock = (id = null) => tokenCardModel('etc_hen', id).blocks.find(b => b.id === CARD_BLOCK.COMBAT);

function put(typeId) {
    const instance = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(instance, { x: 400, y: 300 });
    return instance;
}

const mountCard = (instanceId) => render(h(DndContext, null, h(TokenCard, { typeId: 'etc_hen', instanceId })));

/** What the engine does on a fight's first swing: the attack event, which the discovery record hears. */
function fightOne() {
    EventBus.publish(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, { enemyId: 'etc_hen', heroId: 'h1', damage: 1, hit: true });
}

beforeAll(() => {
    Flags.init();
    DiscoveryManager.init();
});
afterAll(() => Flags.teardown());
afterEach(() => cleanup());
beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    GameState.state.heroes = [];
});

describe('the model: every field, read from the enemy', () => {
    it('blocks in order: name, health, combat, drops; no fight block', () => {
        const hen = put('etc_hen');
        expect(tokenCardModel('etc_hen', hen.id).blocks.map(b => b.id))
            .toEqual([CARD_BLOCK.NAME, CARD_BLOCK.HP, CARD_BLOCK.COMBAT, CARD_BLOCK.DROPS]);
        expect(CARD_BLOCK.FIGHT).toBeUndefined();
    });

    it('level, style and health are the profile’s', () => {
        const profile = getEnemyProfile('etc_hen');
        const model = tokenCardModel('etc_hen');
        expect(model.blocks.find(b => b.id === CARD_BLOCK.COMBAT)).toMatchObject({ skillId: 'ranged', level: 4, xp: profile.xpAwarded });
        expect(model.blocks.find(b => b.id === CARD_BLOCK.HP)).toMatchObject({ cur: profile.hp, max: profile.hp });
    });

    it('drops with their chances', () => {
        const drops = tokenCardModel('etc_hen').blocks.find(b => b.id === CARD_BLOCK.DROPS).drops;
        expect(drops.map(d => [d.itemId, d.min, d.max, d.chance])).toEqual([['item_bones', 1, 2, 100], ['item_copper_ore', 1, 1, 30]]);
    });

    it('⭐ kinds are named from the start, before one has ever been fought', () => {
        expect(GameState.state.collection.discoveredEnemies.etc_hen).toBeUndefined();
        expect(combatBlock().kinds).toEqual(['Brute', 'Nimble']);
        fightOne();
        expect(combatBlock().kinds).toEqual(['Brute', 'Nimble']);
    });

    it('an enemy with no kinds says it has none (an empty list, not hidden)', () => {
        expect(enemyKindsOnCard({ kinds: [] })).toEqual([]);
        expect(enemyKindsOnCard({ kinds: ['effect_brute'] }).map(k => k.name)).toEqual(['Brute']);
    });
});

describe('the card as drawn', () => {
    it('⭐ shows style, level, health and Loot, and no combat stat block (hit, moves, resistances, attack speed)', () => {
        const hen = put('etc_hen');
        const profile = getEnemyProfile('etc_hen');
        const root = mountCard(hen.id).container;
        expect([...root.querySelectorAll('[data-card-block]')].map(e => e.getAttribute('data-card-block')))
            .toEqual(['name', 'stats', 'drops']);
        expect(text(q(root, '[data-card-style]'))).toBe('Ranged');
        expect(text(q(root, '[data-card-skill="ranged"]'))).toBe('4');
        expect(text(q(root, '[data-card-hp] [data-hp-numbers]'))).toBe(`${profile.hp}/${profile.hp}`);
        expect(q(root, '[data-card-block="fight"]')).toBeNull();
        expect(q(root, '[data-enemy-card]')).toBeNull();
        for (const sel of ['[data-enemy-card-hit]', '[data-enemy-card-move]', '[data-enemy-card-resists]', '[data-enemy-card-weak]', '[data-enemy-card-attack-every]']) {
            expect(q(root, sel)).toBeNull();
        }
        expect(root.textContent).not.toContain('Peck');
        expect(root.querySelectorAll('[data-card-block="drops"] [data-item-bar]')).toHaveLength(2);
        // A Loot row is an item bar: no tooltip, not even its item's.
        expect([...root.querySelectorAll('[data-card-block="drops"] [data-item-bar]')].map(r => [r.hasAttribute('data-item-tip'), r.getAttribute('data-tip')]))
            .toEqual([[false, ''], [false, '']]);
    });

    it('⭐ its kinds are one short line of names, before one has ever been fought', () => {
        const hen = put('etc_hen');
        const first = mountCard(hen.id);
        expect(text(q(first.container, '[data-card-kinds]'))).toBe('Kinds: Brute, Nimble');
    });

    it('⭐ its Fight stats button opens the fight window on the enemy at rest: its side, no hero, no log', () => {
        resetFightPanels();
        const hen = put('etc_hen');
        const root = render(h(React.Fragment, null,
            h(DndContext, null, h(TokenCard, { typeId: 'etc_hen', instanceId: hen.id, onClose: () => {} })),
            h(FightPanelPopup))).container;
        const button = q(root, '[data-card-fight-stats]');
        expect(button.getAttribute('data-card-fight-stats')).toBe('etc_hen');
        expect(q(root, '[data-fight-panel]')).toBeNull();
        fireEvent.click(button);
        expect(fightWindows().map(w => [w.heroId, w.enemyTypeId])).toEqual([[enemyInspectKey('etc_hen'), 'etc_hen']]);
        const panel = document.querySelector('[data-fight-inspect="etc_hen"]');
        expect(panel).not.toBeNull();
        expect(panel.querySelector('[data-fight-fighter="hero"]')).toBeNull();
        expect(panel.querySelector('[data-fight-log]')).toBeNull();
        expect(panel.querySelector('[data-fight-log-toggle]')).toBeNull();
        expect([...panel.querySelectorAll('[data-fight-move]')].map(e => e.getAttribute('data-fight-move'))).toEqual(['Peck', 'Flutter']);
        expect([...panel.querySelectorAll('[data-fight-kind]')].map(e => e.getAttribute('data-fight-kind'))).toEqual(['effect_brute', 'effect_nimble']);
        // The card stays light: the numbers are the window's alone.
        expect(q(root, '[data-card-block="stats"]').textContent).not.toContain('Peck');
        resetFightPanels();
    });

    it('⭐ its health bar is every other health bar: green, amber or red by health, the number on the bar', () => {
        const hen = put('etc_hen');
        const max = getEnemyProfile('etc_hen').hp;
        const bar = () => q(mountCard(hen.id).container, '[data-card-hp]');
        expect(bar().getAttribute('data-hp-tone')).toBe('green');
        // The number sits inside the bar, not beside it.
        expect(bar().querySelector('[data-hp-numbers]')).not.toBeNull();
        cleanup();
        hen.fightHp = { current: Math.max(1, Math.floor(max * 0.2)) };
        expect(bar().getAttribute('data-hp-tone')).toBe('red');
        expect(text(bar().querySelector('[data-hp-numbers]'))).toBe(`${Math.max(1, Math.floor(max * 0.2))}/${max}`);
    });

    it('⭐ an enemy card from the mat has no Demolish bomb, not even a greyed one', () => {
        const hen = put('etc_hen');
        const root = render(h(DndContext, null, h(TokenCard, { typeId: 'etc_hen', instanceId: hen.id, onClose: () => {} }))).container;
        expect(q(root, '[data-card-close]')).not.toBeNull();
        expect(q(root, '[data-demolish], [data-demolish-refusal], [data-demolish-icon]')).toBeNull();
    });

    it('the button is only on a card opened from the mat', () => {
        const hen = put('etc_hen');
        expect(q(mountCard(hen.id).container, '[data-card-fight-stats]')).toBeNull();
    });

    it('off the mat (no instance) the card shows no fight rows either', () => {
        const root = render(h(DndContext, null, h(TokenCard, { typeId: 'etc_hen' }))).container;
        expect(q(root, '[data-card-block="fight"]')).toBeNull();
        expect(q(root, '[data-card-block="drops"]')).not.toBeNull();
    });
});
