import { useState, useEffect } from 'react';
import { GIModal } from '../components/base/GIModal.jsx';
import { SettingsManager, isDevBuild, autoSaveChoices } from '../../systems/core/SettingsManager.js';
// Static: SaveManager is already in the main chunk (main.jsx and the slot screen import it),
// so a dynamic import here would split nothing.
import { SaveManager } from '../../systems/core/SaveManager.js';
import { Monitor, Volume2, Wrench, Save, Type, Sliders } from 'lucide-react';
import { TypographyScaleModal } from './TypographyScaleModal.jsx';
import { SaveFolderButton } from '../components/title/SaveFolderButton.jsx';
import { KitButton, KIT_BUTTON_TONE, PixelToggle } from '../components/base/KitButton.jsx';
import { KitTab } from '../components/base/KitTab.jsx';
import { ArrowScrollList } from '../components/base/ArrowScrollList.jsx';
import { t } from '../../i18n/index.js';
import { DEV_BUILD_NAME, versionLine } from '../../config/buildName.js';
import { GUILD_NAME_MAX, guildNameOf, renameGuild } from '../../systems/core/GuildName.js';
import { GameState } from '../../state/GameState.js';
import { lessonsOn, setLessons } from '../../systems/quests/LimesGuide.js';
import { hasLessons, startLessons } from '../../systems/quests/LimesLessons.js';

/** An arrow press scrolls about two settings. */
const SETTINGS_STEP_PX = 120;

const AUTO_SAVE_LABEL = { 1: 'settings.autoSave1', 10: 'settings.autoSave10', 60: 'settings.autoSave60', 0: 'settings.autoSaveOff' };

const FONT_OPTIONS = [
    { value: 'silkpixel', label: 'SilkPixel' },
    { value: 'pixel', label: 'Pixelify Sans' },
    { value: 'silkscreen', label: 'Silkscreen (Default)' },
    { value: 'dotgothic', label: 'DotGothic 16' },
    { value: 'inter', label: 'Modern Sans' }
];

const BACKGROUND_OPTIONS = [
    { value: 'u_table_wood_spruce', label: 'Spruce Planks (Default)' },
    { value: 'u_table_wood_planks_oak', label: 'Oak Planks' },
    { value: 'u_table_mountain', label: 'Mountain' },
    { value: 'u_table_forest', label: 'Forest' }
];

/**
 * The settings window: three tabs, Display, Game and Audio, and Dev Tools in dev builds only.
 * `besideNav: false` over the title, where no bubble menu shows: the window then covers the whole
 * screen, the title's panel included.
 */
export const SettingsModal = ({ isOpen, onClose, besideNav = true }) => {
    const [activeTab, setActiveTab] = useState('display');
    const [settings, setSettings] = useState({});
    const [isTypographyOpen, setIsTypographyOpen] = useState(false);
    const [saveResult, setSaveResult] = useState(null);
    const [leaving, setLeaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setSettings({ ...SettingsManager.settings });
            setSaveResult(null);
            setLeaving(false);
        }
    }, [isOpen]);

    const handleSettingChange = (path, value) => {
        SettingsManager.set(path, value);
        setSettings(SettingsManager.getAll());
    };

    /** Save, Main menu and Quit: each saves first; the two that leave stay put if the save fails. */
    const saveNow = async (then = 'stay') => {
        if (leaving) return;
        setLeaving(then !== 'stay');
        const ok = then === 'title' ? await SaveManager.saveAndReturnToTitle()
            : then === 'quit' ? await SaveManager.saveAndQuit()
            : await SaveManager.saveAndConfirm();
        if (then !== 'stay' && ok) return;
        setLeaving(false);
        setSaveResult(ok);
        setTimeout(() => setSaveResult(null), 2500);
    };
    const inGame = SaveManager.getCurrentSlot() !== null;
    // ⚠️ The title's playing scene has a state with a meta too, so a meta alone is no guild.
    const guildLoaded = inGame && !!GameState.state?.meta;

    if (!isOpen) return null;

    const tabs = [
        { id: 'display', label: t('settings.tabDisplay'), icon: <Monitor size={16} /> },
        { id: 'game', label: t('settings.tabGame'), icon: <Save size={16} /> },
        { id: 'audio', label: t('settings.tabAudio'), icon: <Volume2 size={16} /> },
        { id: 'dev', label: t('settings.tabDev'), icon: <Wrench size={16} /> }
    ].filter(tab => tab.id !== 'dev' || isDevBuild());

    const getVal = (path) => path.split('.').reduce((acc, k) => (acc && acc[k] !== undefined) ? acc[k] : undefined, settings);
    const bind = (path) => ({ settingKey: path, value: getVal(path), onChange: (v) => handleSettingChange(path, v) });

    return (
        <GIModal isOpen={isOpen} onClose={onClose} title={t('settings.title')} backdrop="settings" besideNav={besideNav} className="w-full max-w-3xl text-white">
            <div className="flex flex-col md:flex-row gap-4 h-full min-h-[400px]">
                <div className="w-full md:w-48 flex flex-col gap-2 border-r border-white/10 pr-4">
                    {tabs.map(tab => (
                        <KitTab
                            key={tab.id}
                            on={activeTab === tab.id}
                            data-settings-tab={tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            className="flex items-center gap-3 w-full px-4 py-3 text-left text-sm font-bold uppercase tracking-wider"
                        >
                            {tab.icon} {tab.label}
                        </KitTab>
                    ))}
                    {inGame && (
                        <div data-settings-leave className="mt-4 pt-4 border-t border-white/10 flex flex-col gap-2">
                            <KitButton
                                data-settings-save
                                onClick={() => saveNow()}
                                disabled={leaving}
                                className="w-full"
                                buttonClassName="gap-2 py-1.5 text-sm uppercase tracking-wider"
                            >
                                {saveResult === null ? t('settings.save') : t(saveResult ? 'settings.saveNowDone' : 'settings.saveNowFailed')}
                            </KitButton>
                            <KitButton
                                tone={KIT_BUTTON_TONE.PLAIN}
                                data-settings-main-menu
                                onClick={() => saveNow('title')}
                                disabled={leaving}
                                className="w-full"
                                buttonClassName="py-1.5 text-sm uppercase tracking-wider"
                            >
                                {t('settings.mainMenu')}
                            </KitButton>
                            <KitButton
                                tone={KIT_BUTTON_TONE.PLAIN}
                                data-settings-quit
                                onClick={() => saveNow('quit')}
                                disabled={leaving}
                                className="w-full"
                                buttonClassName="py-1.5 text-sm uppercase tracking-wider"
                            >
                                {t('settings.quit')}
                            </KitButton>
                        </div>
                    )}
                    {/**
                     * Injected by Vite's `define` (the version from package.json, so it cannot be
                     * forgotten at a bump; the name from `FG_BUILD_NAME` at build time).
                     */}
                    <div data-build-line className="mt-auto pt-4 text-xs text-gray-600">
                        {versionLine(__APP_VERSION__, typeof __BUILD_NAME__ === 'undefined' ? DEV_BUILD_NAME : __BUILD_NAME__)}
                    </div>
                </div>

                <div className="flex-1 flex flex-col h-[450px] min-h-0">
                <ArrowScrollList step={SETTINGS_STEP_PX} compact className="flex-1 min-h-0 flex flex-col pt-2 px-2 pb-2">
                    {activeTab === 'display' && (
                        <div className="flex flex-col gap-3 animate-in fade-in duration-300">
                            <div className="py-1.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex flex-col">
                                    <span className="text-sm font-bold text-white tracking-wide flex items-center gap-2">
                                        <Type className="w-4 h-4 text-gi-primary" /> {t('settings.textSize')}
                                    </span>
                                    <span className="ui-text-body text-gray-400 mt-0.5">{t('settings.textSizeHint')}</span>
                                </div>
                                <KitButton
                                    tone={KIT_BUTTON_TONE.PLAIN}
                                    onClick={() => setIsTypographyOpen(true)}
                                    className="shrink-0"
                                    buttonClassName="gap-2 px-3 py-1 text-xs uppercase tracking-wider"
                                >
                                    <Sliders className="w-3.5 h-3.5" /> {t('settings.textSizeAdjust')}
                                </KitButton>
                            </div>
                            <SettingSelect label={t('settings.font')} options={FONT_OPTIONS} {...bind('ui.fontFamily')} />
                            <SettingToggle label={t('settings.allCaps')} description={t('settings.allCapsHint')} {...bind('ui.allCaps')} />
                            <SettingToggle label={t('settings.menuRight')} description={t('settings.menuRightHint')} {...bind('ui.bubbleMenuRight')} />
                            <SettingSelect label={t('settings.background')} options={BACKGROUND_OPTIONS} {...bind('ui.backgroundTile')} />
                            <SettingToggle label={t('settings.flyingItems')} description={t('settings.flyingItemsHint')} {...bind('ui.itemParticles')} />
                            <SettingToggle
                                label={t('settings.itemStubs')}
                                description={t('settings.itemStubsHint')}
                                {...bind('notifications.itemStubs')}
                                value={getVal('notifications.itemStubs') !== false}
                            />
                            <SettingToggle
                                label={t('settings.limesBlurbs')}
                                description={t('settings.limesBlurbsHint')}
                                {...bind('ui.limesBlurbs')}
                                value={getVal('ui.limesBlurbs') !== false}
                            />
                        </div>
                    )}

                    {activeTab === 'game' && (
                        <div className="flex flex-col gap-3 animate-in fade-in duration-300">
                            {guildLoaded && <GuildNameSetting />}
                            {guildLoaded && <LessonsSetting />}
                            <SettingSelect
                                label={t('settings.autoSave')}
                                options={autoSaveChoices().map(min => ({ value: min, label: t(AUTO_SAVE_LABEL[min]) }))}
                                {...bind('gameplay.autoSaveIntervalMinutes')}
                            />
                            <SaveFolderButton className="w-full mt-3" buttonClassName="py-2 text-sm tracking-widest" />
                        </div>
                    )}

                    {activeTab === 'audio' && (
                        <div className="flex flex-col gap-4 animate-in fade-in duration-300">
                            <SettingSlider label={t('settings.masterVolume')} {...bind('audio.masterVolume')} />
                            <SettingSlider label={t('settings.musicVolume')} {...bind('audio.musicVolume')} />
                            <SettingSlider label={t('settings.sfxVolume')} {...bind('audio.sfxVolume')} />
                        </div>
                    )}

                    {activeTab === 'dev' && (
                        <div className="flex flex-col gap-3 animate-in fade-in duration-300">
                            <SettingToggle label={t('settings.debugMode')} {...bind('debugMode')} />
                        </div>
                    )}
                </ArrowScrollList>
                </div>
            </div>

            <div className="flex justify-between w-full border-t border-white/10 pt-4 mt-2">
                <button onClick={() => { SettingsManager.resetOptions(); setSettings(SettingsManager.getAll()); }} className="text-gray-500 hover:text-red-400 font-bold transition-colors text-sm px-4 cursor-pointer">
                    {t('settings.resetDefaults')}
                </button>
                <KitButton onClick={onClose} className="mr-1 mb-1" buttonClassName="uppercase tracking-widest px-8 py-1.5">
                    {t('settings.done')}
                </KitButton>
            </div>

            {isTypographyOpen && (
                <TypographyScaleModal
                    isOpen
                    onClose={() => {
                        setIsTypographyOpen(false);
                        setSettings(SettingsManager.getAll());
                    }}
                />
            )}
        </GIModal>
    );
};

/**
 * Limes's lessons on or off for this game; the progress keeps counting while they are off. A game
 * with none (a save from before them) reads off, and turning it on starts them there.
 */
const LessonsSetting = () => {
    const read = () => lessonsOn() && hasLessons();
    const [on, setOn] = useState(read);
    return (
        <SettingToggle
            settingKey="lessons"
            label={t('settings.lessons')}
            description={t('settings.lessonsHint')}
            value={on}
            onChange={(v) => {
                if (v && !hasLessons()) startLessons();
                setLessons(v);
                setOn(read());
            }}
        />
    );
};

/** The Guild's name, renamed when the box is left or Enter is pressed; an empty box puts the name back. */
const GuildNameSetting = () => {
    const [draft, setDraft] = useState(() => guildNameOf() || '');
    const commit = () => {
        if (!renameGuild(draft)) setDraft(guildNameOf() || '');
        else setDraft(guildNameOf());
    };
    return (
        <label data-setting="guildName" className="flex items-center justify-between gap-3 py-1.5">
            <span className="text-sm font-bold text-white tracking-wide">{t('settings.guildName')}</span>
            <input
                type="text"
                value={draft}
                maxLength={GUILD_NAME_MAX}
                placeholder={t('newGame.defaultGuildName')}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => { if (e.key === 'Enter') commit(); }}
                className="ui-pixel-edge bg-black/60 text-white px-3 py-1 outline-none font-bold w-64"
            />
        </label>
    );
};

const SettingToggle = ({ label, value, onChange, description, settingKey }) => (
    <div data-setting={settingKey} className="flex items-center justify-between gap-3 py-1.5">
        <div className="flex flex-col">
            <span className="text-sm font-bold text-white tracking-wide">{label}</span>
            {description && <span className="ui-text-body text-gray-500">{description}</span>}
        </div>
        <PixelToggle on={!!value} onClick={() => onChange(!value)} />
    </div>
);

const SettingSlider = ({ label, value = 100, onChange, settingKey }) => (
    <div data-setting={settingKey} className="flex flex-col gap-2 py-1.5">
        <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-white tracking-wide">{label}</span>
            <span className="text-gi-primary text-sm">{value}%</span>
        </div>
        <input type="range" min="0" max="100" value={value} onChange={(e) => onChange(parseInt(e.target.value))} className="ui-range w-full" />
    </div>
);

const SettingSelect = ({ label, value, options, onChange, settingKey }) => (
    <div data-setting={settingKey} className="flex items-center justify-between gap-3 py-1.5">
        <span className="text-sm font-bold text-white tracking-wide">{label}</span>
        <select
            value={String(value)}
            onChange={(e) => {
                let val = e.target.value;
                if (val === 'true') val = true; else if (val === 'false') val = false;
                else if (!isNaN(parseInt(val))) val = parseInt(val);
                onChange(val);
            }}
            className="ui-pixel-edge bg-black/60 text-white px-3 py-1 outline-none font-bold cursor-pointer"
        >
            {options.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
        </select>
    </div>
);

export default SettingsModal;
