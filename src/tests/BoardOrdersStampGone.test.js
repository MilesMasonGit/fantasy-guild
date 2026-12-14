// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach, vi } from 'vitest';
import './fixtures/testTokens.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { createEmptyBoard } from '../state/StateSchema.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystemAll.js'));

/**
 * A board no longer carries the `orders: 1` stamp, which nothing read: a new board and a new game's
 * save hold none. A save that has it on every board (every save of this version until now) loads
 * from its slot and plays on: the key rides along unread.
 */

const SLOT = 0;
const SAVE = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'fixtures/saveOn12Steps.json'), 'utf8'));
const boardsOf = (state) => [state.board, ...Object.values(state.atlas?.regions || {}).map(r => r?.board)].filter(Boolean);

afterEach(() => {
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    SaveManager.currentSlot = null;
    localStorage.clear();
});

describe('the orders stamp is gone from the board', () => {
    it('a new board carries none', () => {
        expect(createEmptyBoard()).not.toHaveProperty('orders');
    });

    it('a new game\'s save carries none on any board', () => {
        localStorage.clear();
        SaveManager.newGame(SLOT);
        expect(SaveManager.save(false)).toBe(true);
        const saved = JSON.parse(localStorage.getItem(SaveManager.getSlotKey(SLOT)));
        expect(boardsOf(saved.state).length).toBeGreaterThan(0);
        for (const board of boardsOf(saved.state)) expect(board).not.toHaveProperty('orders');
    });

    it('a real save stamped on its boards loads from its slot and plays on', async () => {
        expect(boardsOf(SAVE.state).filter(b => b.orders === 1).length).toBeGreaterThan(1);
        localStorage.clear();
        localStorage.setItem(SaveManager.getSlotKey(SLOT), JSON.stringify(SAVE));
        expect(await SaveManager.loadSlot(SLOT, { catchUp: false })).toBe(true);
        expect(() => { for (let i = 0; i < 10; i++) BoardRunner.tick(100); }).not.toThrow();
        expect(GameState.state.heroes.length).toBe(SAVE.state.heroes.length);
    });
});
