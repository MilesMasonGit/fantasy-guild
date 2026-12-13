// @vitest-environment jsdom
import { describe, it, expect, afterEach, afterAll, vi } from 'vitest';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../systems/board/boardEvents.js';
import { QuestManager } from '../systems/quests/QuestManager.js';
import { LESSON_STEPS, GOAL_STEP, LIMES_MOMENTS } from '../systems/quests/lessonPlan.js';
import * as BoardState from '../systems/board/BoardState.js';
import { getTokenType } from '../config/registries/tokenRegistry.js';
import { placeAt } from './fixtures/mat.js';

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));

/**
 * ⭐ Bounties are cut. None arrives beside the Hall however long the guild plays, and the bounty
 * Token type is gone. Limes's lessons keep every report they count, and no report is made that
 * nothing counts.
 */

describe('⭐ the bounty Token', () => {
    it('the bounty Token type is gone from the game', () => {
        expect(getTokenType('token_quest')).toBeNull();
    });
});

describe('⭐ no bounty arrives beside the Hall', () => {
    afterAll(() => {
        for (const h of [...GameLoop.tickHandlers]) GameLoop.offTick(h.name);
        QuestManager.cleanup();
    });

    it('after ten minutes of play the mat holds only what was put there', () => {
        GameState.initNew();
        EngineBootstrap.init();
        GameLoop.stop();
        placeAt('token_guild_hall', 880, 560);
        const before = BoardState.tokens().map(t => t.id);
        for (let i = 0; i < 600; i++) GameLoop.runHandlers(1000);
        expect(BoardState.tokens().map(t => t.id)).toEqual(before);
        expect(GameLoop.tickHandlers.map(h => h.name)).not.toContain('quest_manager');
    });
});

describe('⭐ every lesson report is made, and no report is made that nothing counts', () => {
    afterEach(() => QuestManager.cleanup());

    it('the events QuestManager hears report only what a lesson step or moment counts', () => {
        GameState.initNew();
        QuestManager.cleanup();
        QuestManager.init();
        const reported = new Set();
        const spy = vi.spyOn(QuestManager, 'reportProgress').mockImplementation((type) => { reported.add(type); });
        try {
            // Every event the bounties once counted, as its publisher sends it.
            EventBus.publish(BOARD_EVENTS.TOKEN_PLACED, { instanceId: 'tok_1', typeId: 'token_oak_tree' });
            EventBus.publish(ENGINE_EVENTS.TOKEN_PURCHASED, { typeId: 'token_wood_foundation' });
            EventBus.publish(BOARD_EVENTS.TOKEN_BUILT, { typeId: 'token_workbench', fromTypeId: 'token_wood_foundation' });
            EventBus.publish(ENGINE_EVENTS.HERO_DEPLOYED, { heroId: 'h1', typeId: 'token_redberry_bush' });
            EventBus.publish(BOARD_EVENTS.CYCLE_COMPLETE, { instanceId: 'tok_1', typeId: 'token_oak_tree', failed: false, produced: ['item_oak_wood'] });
            EventBus.publish(BOARD_EVENTS.SPRITE_COLLECTED, { kind: 'item', refId: 'item_oak_wood', quantity: 2 });
            EventBus.publish(ENGINE_EVENTS.INVENTORY_UPDATED, {});
            EventBus.publish(ENGINE_EVENTS.HERO_RECRUITED, { heroId: 'h2' });
            EventBus.publish(ENGINE_EVENTS.GUILD_UPGRADES_UPDATED, { upgradeId: 'wishing_well', count: 1 });
            EventBus.publish('ui_modal:opened', { modalId: 'bank' });
            EventBus.publish('ui:token_inspected', { instanceId: 'tok_1', typeId: 'token_oak_tree' });
            EventBus.publish(ENGINE_EVENTS.ATLAS_CHANGED, { reason: 'created', cellId: '1,0' });
            EventBus.publish(ENGINE_EVENTS.ATLAS_CHANGED, { reason: 'travelled' });
            EventBus.publish(ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, { action: 'equip', heroId: 'h1', itemId: 'item_redberry' });
            EventBus.publish(BOARD_EVENTS.TOKEN_DEPLETED, { instanceId: 'tok_1' });
            EventBus.publish(ENGINE_EVENTS.COMBAT_VICTORY, { enemyId: 'token_goblin' });
        } finally {
            spy.mockRestore();
        }
        const counted = new Set([...LESSON_STEPS, GOAL_STEP, ...Object.values(LIMES_MOMENTS)].map(s => s.targetType));
        for (const type of reported) expect(counted.has(type), `${type} is counted by no lesson`).toBe(true);
        for (const type of counted) expect(reported.has(type), `${type} is never reported`).toBe(true);
    });
});
