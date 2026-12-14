// Settings Manager: player configuration, persisted to localStorage.

import { EventBus } from './EventBus.js';
import { logger } from '../../utils/Logger.js';
import { ENGINE_EVENTS } from './engineEvents.js';

const SETTINGS_STORAGE_KEY = 'tabletop_guild_settings';

/** Dev and perf builds: the only ones with the 1-minute auto-save and the Dev Tools tab. */
export const isDevBuild = () => !!(import.meta.env?.DEV || import.meta.env?.MODE === 'perf');

/** The auto-save choices, in minutes (0 is off); 1 minute is for dev builds only. */
export const AUTO_SAVE_DEV_MINUTES = 1;
export const AUTO_SAVE_DEFAULT_MINUTES = 10;
export function autoSaveChoices(devBuild = isDevBuild()) {
    return devBuild ? [AUTO_SAVE_DEV_MINUTES, 10, 60, 0] : [10, 60, 0];
}

const defaultSettings = {
    notifications: {
        // The item stubs at the top right of the mat. Banners have no switch: they are what
        // must not be missed.
        itemStubs: true
    },
    ui: {
        fontFamily: 'silkscreen',
        fontSizes: {
            '--font-size-xxs': 14,
            '--font-size-xs': 16,
            '--font-size-sm': 18,
            '--font-size-base': 20,
            '--font-size-lg': 24,
            '--font-size-xl': 32,
            '--font-size-2xl': 48
        },
        itemParticles: true,
        allCaps: true,
        backgroundTile: 'u_table_wood_spruce',
        bubbleMenuRight: false,
        // The small Limes on the screens and their hover blurbs; one carrying a lesson step still shows.
        limesBlurbs: true
    },
    audio: {
        // Silent by default while the game is in development. Music and SFX keep
        // their own levels, so raising the master alone brings everything back at
        // the intended mix.
        masterVolume: 0,
        musicVolume: 50,
        sfxVolume: 50
    },
    gameplay: {
        autoSaveIntervalMinutes: 10,
        // Loot sprites. Manual and automatic pickup are identical in outcome, so
        // this is purely about feel. ⚠️ OFF by default: hovering is the verb that
        // collects loot, and a 2.5s sweep beat the player to it. The stack cap
        // (`maxItemStacks`, `SpriteLayer.tick`) trims either way.
        autoCollectLoot: false,
        autoCollectDelayMs: 2500,
        // Above this many visible stacks the oldest are collected first; 0 sends
        // everything straight to the Bank.
        maxItemStacks: 40
    },
    dev: {
        enabled: false
    }
};

class SettingsManagerClass {
    constructor() {
        this.settings = JSON.parse(JSON.stringify(defaultSettings));
        this.initialized = false;
    }

    init() {
        if (this.initialized) return;

        this.load();
        this.applyFontSizes();
        this.initialized = true;
        logger.info('SettingsManager', 'Initialized');
    }

    load() {
        try {
            const stored = localStorage.getItem(SETTINGS_STORAGE_KEY);
            if (stored) {
                const parsed = JSON.parse(stored);

                // Merged over the defaults, so a setting added since the file was written has its default.
                this.settings = this._deepMerge(this.settings, parsed);
                this._tidyLoaded();
                logger.debug('SettingsManager', 'Settings loaded from storage');
            }
        } catch (e) {
            logger.error('SettingsManager', 'Failed to load settings', e);
        }
        this.applyFontSizes();
    }

    /**
     * A stored file from a dev build: a shipped build turns a dev-only 1-minute auto-save (or any
     * choice it doesn't offer) into the default. A retired font becomes the default font.
     */
    _tidyLoaded(devBuild = isDevBuild()) {
        const gameplay = this.settings.gameplay;
        if (gameplay && !autoSaveChoices(devBuild).includes(gameplay.autoSaveIntervalMinutes)) {
            gameplay.autoSaveIntervalMinutes = AUTO_SAVE_DEFAULT_MINUTES;
        }
        // Micro 5 left the font choices; a file that still names it would draw a font Settings cannot show.
        if (this.settings.ui?.fontFamily === 'micro5') this.settings.ui.fontFamily = defaultSettings.ui.fontFamily;
    }

    /** Font sizes are CSS variables on the document root. */
    applyFontSizes(fontSizes = this.settings.ui?.fontSizes) {
        if (!fontSizes || typeof document === 'undefined') return;
        Object.entries(fontSizes).forEach(([key, val]) => {
            if (val != null) {
                document.documentElement.style.setProperty(key, `${val}px`);
            }
        });
    }

    save() {
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(this.settings));
            this.applyFontSizes();
            EventBus.publish(ENGINE_EVENTS.SETTINGS_UPDATED, this.settings);
            logger.debug('SettingsManager', 'Settings saved');
        } catch (e) {
            logger.error('SettingsManager', 'Failed to save settings', e);
        }
    }

    /** A setting by dot path (`'audio.masterVolume'`), or undefined. */
    get(path) {
        return path.split('.').reduce((obj, key) => (obj && obj[key] !== 'undefined') ? obj[key] : undefined, this.settings);
    }

    /** Set a setting by dot path; saves (and announces `SETTINGS_UPDATED`) only when it changed. */
    set(path, value) {
        const keys = path.split('.');
        let current = this.settings;

        for (let i = 0; i < keys.length - 1; i++) {
            if (!current[keys[i]]) current[keys[i]] = {};
            current = current[keys[i]];
        }

        if (current[keys[keys.length - 1]] !== value) {
            current[keys[keys.length - 1]] = value;
            this.save();
        }
    }

    /** A deep copy of every setting. */
    getAll() {
        return JSON.parse(JSON.stringify(this.settings));
    }

    resetOptions() {
        this.settings = JSON.parse(JSON.stringify(defaultSettings));
        this.save();
        logger.info('SettingsManager', 'Settings reset to default');
    }

    _deepMerge(target, source) {
        let output = Object.assign({}, target);
        if (this._isObject(target) && this._isObject(source)) {
            Object.keys(source).forEach(key => {
                if (this._isObject(source[key])) {
                    if (!(key in target)) {
                        Object.assign(output, { [key]: source[key] });
                    } else {
                        output[key] = this._deepMerge(target[key], source[key]);
                    }
                } else {
                    Object.assign(output, { [key]: source[key] });
                }
            });
        }
        return output;
    }

    _isObject(item) {
        return (item && typeof item === 'object' && !Array.isArray(item));
    }
}

export const SettingsManager = new SettingsManagerClass();
