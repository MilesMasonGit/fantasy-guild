import { useState, useEffect } from 'react';
import { SaveManager } from '../../systems/core/SaveManager.js';
import { EventBus, UI_LISTENER } from '../../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../../systems/core/engineEvents.js';
import * as NotificationSystem from '../../systems/core/NotificationSystem.js';
import { formatTimeAgo, elapsedText, awayWords } from '../../utils/Formatters.js';
import { CATCH_UP } from '../../config/loopConstants.js';
import { cn } from '../utils/cn.js';
import { useEscapeLayer } from '../utils/escapeLayers.js';
import { useClosing } from '../utils/closing.js';
import { Play, Plus, Trash2, AlertTriangle, Users, Clock, Save } from 'lucide-react';
import { KitButton, KIT_BUTTON_TONE } from '../components/base/KitButton.jsx';
import { PANEL_TITLE_CLASS } from '../components/base/CloseX.jsx';
import { ScrollingName } from '../components/base/ScrollingName.jsx';
import { LandingPanel, LandingButton } from '../components/title/LandingPanel.jsx';
import { continueSlot, firstEmptySlot } from '../components/title/continueSlot.js';
import { NewGameScreen } from '../components/title/NewGameScreen.jsx';
import { LandingSceneLayer } from '../components/title/LandingSceneLayer.jsx';
import { slotAway } from '../components/title/slotAway.js';
import { AwayRing } from '../components/title/AwayRing.jsx';
import { SaveFolderButton, useSaveFilesWatch } from '../components/title/SaveFolderButton.jsx';
import { t } from '../../i18n/index.js';
import { onPoll } from '../components/board/frameClock.js';

/**
 * A slot's name line, a whole pixel tall: `text-sm`'s own line height at the game's 18 px is
 * 25.7 px, which left the Load panel's foot between pixels. The slot buttons' `text-xs` gets
 * `leading-[22px]` for the same reason (21.3 px), so their frames sit on whole pixels.
 */
const SLOT_NAME_LINE = 'leading-[26px]';

/** A save slot's row: no box (UI_STYLE "rows are never boxed"); the list draws faint lines between. */
const ROW = 'relative flex items-center px-2 py-3 w-full';
const HOVER_ROW = 'hover:outline-2 hover:outline-solid hover:-outline-offset-2 hover:outline-[var(--color-ui-white)]';

/**
 * The newest plain message ("Slot 2 deleted", a save that could not be loaded), or null. Listens
 * only while the screen is up (`active`): the modal stays mounted all game.
 */
function useSlotMessage(active) {
    const latest = () => NotificationSystem.getQueue().at(-1) || null;
    const [message, setMessage] = useState(latest);
    useEffect(() => {
        if (!active) return undefined;
        const sync = () => setMessage(latest());
        const offs = [ENGINE_EVENTS.NOTIFICATION_ADDED, ENGINE_EVENTS.NOTIFICATION_DISMISSED]
            .map(e => EventBus.subscribe(e, sync, UI_LISTENER));
        sync();
        return () => offs.forEach(off => off());
    }, [active]);
    return message;
}

/**
 * Whether a slot's time away replaces its last-saved stat (true) or stands beside it (false). The
 * two say the same span in different words; replaced, the away ring's tip keeps the last save.
 */
export const AWAY_REPLACES_LAST_SAVED = true;

/** A slot's away ring, whole CSS pixels: as tall as the slot's two lines of words and its stats. */
export const SLOT_RING = Object.freeze({ SIZE: 52, STROKE: 5 });

/** The panel's two views: the menu, and the three slots (Load). */
const VIEW = Object.freeze({ MENU: 'menu', LOAD: 'load' });

/** Re-reads the clock while the screen is up, so a slot's time away keeps counting. */
function useMinuteClock(active) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!active) return undefined;
        setNow(Date.now());
        return onPoll(() => setNow(Date.now()), 30000);
    }, [active]);
    return now;
}

/** One stat on a slot: a Lucide mark (UI_STYLE "the icon rule": the start screen is Lucide) and its value. */
const SlotStat = ({ icon: Icon, label, children, stat }) => (
    <span data-slot-stat={stat} className="flex items-center gap-1" data-tip={label}>
        <Icon size={14} className="text-gi-muted shrink-0" aria-label={label} /> {children}
    </span>
);

/**
 * The title over the live mat: the game's name and a panel at the left with Continue (the last
 * played save, `continueSlot`), Load (the three slots: load, a new game, delete with its confirm,
 * and the last message, a slot deleted or a save refused), New game, Settings and Quit. It blocks
 * the game until a slot opens. A new game opens the new-game screen first; its Begin starts the
 * slot with the choices. A save of another version says it cannot be opened and offers only
 * Delete: loading it would be refused, and nothing here writes over it.
 * ⚠️ Every choice that opens a slot goes through `onSelect` (ReactRoot's `handleSlotSelect`),
 * which takes the live mat away first.
 */
export const SlotSelectionModal = ({ isOpen, onSelect, onOpenSettings }) => {
    const [slots, setSlots] = useState([]);
    const [deleteAttemptIndex, setDeleteAttemptIndex] = useState(null);
    const [newGameSlot, setNewGameSlot] = useState(null);
    const [view, setView] = useState(VIEW.MENU);
    const [slotsFull, setSlotsFull] = useState(false);
    // The live mat is taken away as a slot starts (`ReactRoot`); a start refused leaves the title
    // up, and a new mat is made under it.
    const [sceneEpoch, setSceneEpoch] = useState(0);
    const message = useSlotMessage(!!isOpen);
    const now = useMinuteClock(!!isOpen);
    // Nothing lies under the title screen for Escape to close.
    useEscapeLayer(!!isOpen, null);
    const showView = (next) => {
        setView(next);
        setDeleteAttemptIndex(null);
        setSlotsFull(false);
    };
    // The slots close on Escape like any screen, back to the menu (the new-game screen holds its own).
    useClosing(!!isOpen && view === VIEW.LOAD && newGameSlot === null, () => showView(VIEW.MENU));

    const refreshSlots = () => {
        setSlots(SaveManager.getAllSlotInfos());
        setDeleteAttemptIndex(null);
    };

    useEffect(() => {
        if (isOpen) {
            refreshSlots();
            setNewGameSlot(null);
            showView(VIEW.MENU);
        }
    }, [isOpen]);
    // The desktop build's save files, read again as they change.
    useSaveFilesWatch(!!isOpen, refreshSlots);

    const select = (index, options) => {
        if (!onSelect) return;
        Promise.resolve(onSelect(index, options)).then((opened) => {
            if (opened === false) setSceneEpoch(n => n + 1);
        });
    };
    const handleSelect = (index) => select(index);

    const handleDelete = (index) => {
        SaveManager.deleteSlot(index);
        refreshSlots();
    };

    const startNewGame = () => {
        const empty = firstEmptySlot(slots);
        if (empty === null) {
            showView(VIEW.LOAD);
            setSlotsFull(true);
        } else {
            setNewGameSlot(empty);
        }
    };

    if (!isOpen) return null;

    const scene = <LandingSceneLayer key={sceneEpoch} />;

    if (newGameSlot !== null) {
        return (
            <>
                {scene}
                <NewGameScreen
                    slotIndex={newGameSlot}
                    onBack={() => setNewGameSlot(null)}
                    onBegin={(setup) => select(newGameSlot, { setup })}
                    overScene
                />
            </>
        );
    }

    const slotButtons = (index, isPendingDelete, { load = true } = {}) => (
        <div className="flex items-center gap-1 ml-auto shrink-0">
            {isPendingDelete ? (
                <>
                    <div className="text-red-400 ui-text-body font-bold uppercase tracking-widest flex items-center gap-1 mr-1">
                        <AlertTriangle size={14} /> {t('titleScreen.deleteConfirm')}
                    </div>
                    <KitButton tone={KIT_BUTTON_TONE.DANGER} onClick={() => handleDelete(index)} buttonClassName="py-1 px-3 text-xs leading-[22px]">
                        {t('common.confirm')}
                    </KitButton>
                    <KitButton tone={KIT_BUTTON_TONE.PLAIN} onClick={() => setDeleteAttemptIndex(null)} className="ml-1 mr-1" buttonClassName="py-1 px-3 text-xs leading-[22px]">
                        {t('common.cancel')}
                    </KitButton>
                </>
            ) : (
                <>
                    {load && (
                        <KitButton onClick={() => handleSelect(index)} buttonClassName="gap-2 py-1.5 px-5 tracking-widest uppercase text-xs leading-[22px]">
                            <Play size={14} /> {t('titleScreen.load')}
                        </KitButton>
                    )}
                    <button
                        data-slot-delete
                        onClick={() => setDeleteAttemptIndex(index)}
                        className="text-gray-400 hover:text-red-500 p-2 transition-colors cursor-pointer"
                        data-tip={t('titleScreen.delete')}
                        aria-label={t('titleScreen.delete')}
                    >
                        <Trash2 size={18} />
                    </button>
                </>
            )}
        </div>
    );

    const renderSlotRow = (index) => {
        const slotInfo = slots[index] || null;
        const slotNumber = index + 1;
        const isPendingDelete = deleteAttemptIndex === index;
        const rowLook = isPendingDelete ? 'outline-2 outline-solid -outline-offset-2 outline-[var(--color-ui-red)]' : HOVER_ROW;

        if (!slotInfo) {
            return (
                <div key={index} data-save-slot={slotNumber} data-slot-state="empty" className={cn(ROW, 'gap-3', HOVER_ROW)}>
                    <div className="flex flex-col min-w-0">
                        <span className={`text-gray-400 font-bold uppercase tracking-widest text-sm ${SLOT_NAME_LINE}`}>{t('titleScreen.slotEmpty', { n: slotNumber })}</span>
                        <span className="ui-text-body text-gray-500 uppercase tracking-widest">{t('titleScreen.noSave')}</span>
                    </div>
                    <KitButton onClick={() => setNewGameSlot(index)} className="ml-auto mr-1 shrink-0" buttonClassName="gap-2 py-1.5 px-4 tracking-widest uppercase text-xs leading-[22px]" data-slot-new-game>
                        <Plus size={16} /> {t('titleScreen.newGame')}
                    </KitButton>
                </div>
            );
        }

        if (slotInfo.damaged) {
            return (
                <div key={index} data-save-slot={slotNumber} data-slot-state="damaged" className={cn(ROW, 'gap-3', rowLook)}>
                    <div className="flex flex-col min-w-0">
                        <span className={`text-red-400 font-bold uppercase tracking-widest text-sm ${SLOT_NAME_LINE}`}>{t('titleScreen.slotDamaged', { n: slotNumber })}</span>
                        <span className="ui-text-body text-gray-400">{t('titleScreen.damagedHint')}</span>
                    </div>
                    {slotButtons(index, isPendingDelete)}
                </div>
            );
        }

        if (slotInfo.outdated) {
            return (
                <div key={index} data-save-slot={slotNumber} data-slot-state="outdated" className={cn(ROW, 'flex-col items-stretch gap-1', rowLook)}>
                    <div className="flex items-center gap-3">
                        <div className="flex flex-col min-w-0">
                            <span className={`text-red-400 font-bold uppercase tracking-widest text-sm ${SLOT_NAME_LINE}`}>{t('titleScreen.slotOutdated', { n: slotNumber })}</span>
                            <span className="ui-text-body text-gray-400">
                                {slotInfo.guildName && <span data-slot-guild-name className="mr-2">{slotInfo.guildName}</span>}
                                <span className="uppercase tracking-tighter text-gray-500">{t('titleScreen.version', { version: slotInfo.version })}</span>
                            </span>
                        </div>
                        {slotButtons(index, isPendingDelete, { load: false })}
                    </div>
                    <span data-slot-refusal className="ui-text-body text-gray-400">{t('titleScreen.outdatedHint')}</span>
                </div>
            );
        }

        const { guildName, heroCount, playtime, lastSavedAt, version, isLastActive } = slotInfo;
        const timeAgo = lastSavedAt ? formatTimeAgo(lastSavedAt) : t('titleScreen.unknown');
        const away = slotAway(slotInfo, now);
        const awayTip = t('titleScreen.awayTip', { ago: timeAgo, limit: awayWords(CATCH_UP.CAP_MS) });

        return (
            <div key={index} data-save-slot={slotNumber} data-slot-state="filled" className={cn(ROW, 'gap-2 group', rowLook)}>
                {away && (
                    <AwayRing
                        away={away}
                        size={SLOT_RING.SIZE}
                        stroke={SLOT_RING.STROKE}
                        label={awayTip}
                        tip={awayTip}
                        textClassName="ui-text-small"
                    />
                )}
                <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                    <div className="flex items-center gap-3">
                        <div className="flex-1 flex flex-col min-w-0">
                            <ScrollingName hoverOn="[data-save-slot]" className={`text-white font-bold tracking-widest text-sm ${SLOT_NAME_LINE} group-hover:text-gi-primary transition-colors`}>
                                {guildName ? <span data-slot-guild-name>{guildName}</span> : t('titleScreen.slot', { n: slotNumber })}
                            </ScrollingName>
                            <span className="flex flex-wrap items-center gap-x-2 gap-y-1 ui-text-body text-gray-400 uppercase tracking-tighter">
                                {guildName && <span className="whitespace-nowrap">{t('titleScreen.slot', { n: slotNumber })}</span>}
                                <span className="whitespace-nowrap">{t('titleScreen.version', { version })}</span>
                                {isLastActive && !isPendingDelete && (
                                    <span className="bg-gi-primary text-black px-1.5 ui-text-small font-bold uppercase tracking-widest whitespace-nowrap">
                                        {t('titleScreen.lastPlayed')}
                                    </span>
                                )}
                            </span>
                        </div>
                        {slotButtons(index, isPendingDelete)}
                    </div>
                    <div className="flex items-center gap-4 ui-text-body text-gray-300">
                        <SlotStat stat="heroes" icon={Users} label={t('titleScreen.heroes')}>{heroCount || 0}</SlotStat>
                        <SlotStat stat="playtime" icon={Clock} label={t('titleScreen.playtime')}>{elapsedText(playtime)}</SlotStat>
                        {(!AWAY_REPLACES_LAST_SAVED || !away) && (
                            <SlotStat stat="saved" icon={Save} label={t('titleScreen.lastSaved')}>{timeAgo}</SlotStat>
                        )}
                    </div>
                </div>
            </div>
        );
    };

    const resume = continueSlot(slots);
    // The title's messages (a slot deleted, a save refused): a plain line, red for a problem.
    const messageLine = message && (
        <p
            data-slot-message={message.type}
            className={cn('m-0 ui-text-body', message.type === 'error' || message.type === 'warning' ? 'text-red-400' : 'text-gray-300')}
        >
            {message.message}
        </p>
    );

    return (
        <>
        {scene}
        <LandingPanel view={view}>
            {view === VIEW.MENU ? (
                <div className="flex flex-col gap-4 px-10 py-8">
                    {resume !== null && (
                        <LandingButton id="continue" main onClick={() => handleSelect(resume)}>{t('titleScreen.continue')}</LandingButton>
                    )}
                    <LandingButton id="load" onClick={() => showView(VIEW.LOAD)}>{t('titleScreen.load')}</LandingButton>
                    <LandingButton id="new" onClick={startNewGame}>{t('titleScreen.newGame')}</LandingButton>
                    <LandingButton id="settings" onClick={() => onOpenSettings?.()}>{t('settings.title')}</LandingButton>
                    <LandingButton id="quit" onClick={() => SaveManager.closeGame()}>{t('settings.quit')}</LandingButton>
                    {messageLine}
                </div>
            ) : (
                <div className="flex flex-col gap-3 px-6 pt-4 pb-6">
                    <h2 className={cn('m-0', PANEL_TITLE_CLASS)}>{t('titleScreen.chooseSave')}</h2>
                    <div className="flex flex-col divide-y divide-white/10">
                        {[0, 1, 2].map(renderSlotRow)}
                    </div>
                    {slotsFull && (
                        <p data-slots-full className="m-0 ui-text-body text-gray-300">{t('titleScreen.slotsFull')}</p>
                    )}
                    {messageLine}
                    <SaveFolderButton className="self-end" />
                    <KitButton
                        tone={KIT_BUTTON_TONE.PLAIN}
                        data-landing-item="back"
                        onClick={() => showView(VIEW.MENU)}
                        className="w-full mt-2"
                        buttonClassName="py-2 ui-text-title tracking-widest uppercase"
                    >
                        {t('common.back')}
                    </KitButton>
                </div>
            )}
        </LandingPanel>
        </>
    );
};

export default SlotSelectionModal;
