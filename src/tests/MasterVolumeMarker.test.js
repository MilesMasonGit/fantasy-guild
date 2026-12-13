// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';

vi.mock('../systems/core/NotificationSystem.js', () => import('./fixtures/mocks/notificationSystemQuiet.js'));

describe('A new player\'s master volume survives the next load', () => {
    beforeEach(() => {
        localStorage.clear();
        SettingsManager.resetOptions();
        localStorage.clear();
    });

    it('a volume chosen after a load with nothing stored is kept by the next load', () => {
        SettingsManager.load();
        SettingsManager.set('audio.masterVolume', 60);
        const kept = Object.entries(localStorage).map(([key]) => [key, localStorage.getItem(key)]);
        SettingsManager.resetOptions();
        localStorage.clear();
        kept.forEach(([key, value]) => localStorage.setItem(key, value));
        SettingsManager.load();
        expect(SettingsManager.get('audio.masterVolume')).toBe(60);
    });
});
