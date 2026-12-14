// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsManager } from '../systems/core/SettingsManager.js';

/**
 * `SettingsManager.get` reads a dot path and gives back exactly what is stored there, or undefined
 * when the path runs out. A stored string is a string, even the word "undefined".
 */

describe('SettingsManager.get reads a path as stored', () => {
    beforeEach(() => {
        localStorage.clear();
        SettingsManager.resetOptions();
    });

    it('a stored value comes back as it is, falsy ones included', () => {
        SettingsManager.set('ui.bubbleMenuRight', false);
        expect(SettingsManager.get('ui.bubbleMenuRight')).toBe(false);
        SettingsManager.set('audio.masterVolume', 0);
        expect(SettingsManager.get('audio.masterVolume')).toBe(0);
        SettingsManager.set('ui.fontFamily', '');
        expect(SettingsManager.get('ui.fontFamily')).toBe('');
    });

    it('the string "undefined" is a stored string, not a missing setting', () => {
        SettingsManager.set('ui.fontFamily', 'undefined');
        expect(SettingsManager.get('ui.fontFamily')).toBe('undefined');
    });

    it('a path that runs out, or runs through a missing section, reads undefined', () => {
        expect(SettingsManager.get('ui.noSuchSetting')).toBeUndefined();
        expect(SettingsManager.get('noSuchSection.anything')).toBeUndefined();
        expect(SettingsManager.get('noSuchSection.deeper.still')).toBeUndefined();
    });
});
