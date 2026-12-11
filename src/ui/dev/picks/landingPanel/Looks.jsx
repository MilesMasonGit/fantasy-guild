import { Users, Clock, Save, Trash2 } from 'lucide-react';
import { KitButton, KIT_BUTTON_TONE } from '../../../components/base/KitButton.jsx';
import { PixelFrame, FRAME_KIND } from '../../../components/base/PixelFrame.jsx';
import { PANEL_TITLE_CLASS } from '../../../components/base/CloseX.jsx';
import { TITLE_BANNER_SIZE, titleBannerSrc } from '../../../components/title/titleArt.js';
import { formatTimeAgo, elapsedText } from '../../../../utils/Formatters.js';
import { t } from '../../../../i18n/index.js';

// Throwaway looks for the landing screen's menu panel (pick page only; nothing here is wired into
// the game). Words come from the game's own strings; "Continue" and "Credits" have no string yet.
const STILL = '/docs/active/research/landing_panel/src/mat_still.png';
const PLANKS = '/assets/ui/u_table_wood_planks_oak.png';

/** The panel's words in order: Continue only with a save, Credits only once that screen exists. */
export const menuItems = ({ hasSave, credits }) => [
    hasSave && { id: 'continue', label: 'Continue' },
    { id: 'load', label: t('titleScreen.load') },
    { id: 'new', label: t('titleScreen.newGame') },
    { id: 'settings', label: t('settings.title') },
    credits && { id: 'credits', label: 'Credits' },
    { id: 'quit', label: t('settings.quit') }
].filter(Boolean);

/** Three sample slots in the shapes `SaveManager.getAllSlotInfos` gives; the guild names are samples. */
const HOUR = 3600 * 1000;
export const SAMPLE_SLOTS = [
    { guildName: 'Stonebridge', heroCount: 6, playtime: 14 * HOUR, lastSavedAt: Date.now() - 40 * 60 * 1000, isLastActive: true },
    { guildName: t('newGame.defaultGuildName'), heroCount: 3, playtime: 2 * HOUR, lastSavedAt: Date.now() - 26 * HOUR, isLastActive: false },
    null
];

/** The game's name as the title screen writes it today: the owner's logo art is not drawn yet. */
const Logo = ({ className = '' }) => (
    <h1 data-lp-logo className={`m-0 ui-text-display ui-text-outline-2 font-bold text-white tracking-widest ${className}`}>
        {t('titleScreen.gameName')}
    </h1>
);

const Stat = ({ icon: Icon, children }) => (
    <span className="flex items-center gap-1 whitespace-nowrap"><Icon size={14} className="text-gi-muted shrink-0" /> {children}</span>
);

const slotStats = (s) => (
    <div className="flex items-center gap-2.5 ui-text-body text-gray-400 whitespace-nowrap">
        <Stat icon={Users}>{s.heroCount}</Stat>
        <Stat icon={Clock}>{elapsedText(s.playtime)}</Stat>
        <Stat icon={Save}>{formatTimeAgo(s.lastSavedAt)}</Stat>
    </div>
);

const LastPlayed = () => (
    <span className="bg-gi-primary text-black px-1.5 py-0.5 ui-text-small font-bold uppercase tracking-widest">{t('titleScreen.lastPlayed')}</span>
);

const DeleteBtn = ({ bright = false }) => (
    <button type="button" data-slot-delete aria-label={t('titleScreen.delete')} className={`${bright ? 'text-gray-300' : 'text-gray-500'} hover:text-red-500 p-2 transition-colors cursor-pointer`}>
        <Trash2 size={16} />
    </button>
);

const GOLD = 'text-[var(--color-ui-gold)]';

/** One slot in the Load view. `words` swaps the kit button for gold words (look B). */
const SlotRow = ({ s, i, words = false, showSlot = true }) => {
    const act = (label) => words
        ? <button type="button" className={`bg-transparent border-0 cursor-pointer font-bold uppercase tracking-widest ui-text-title ui-text-outline-2 ${GOLD} hover:text-white`}>{label}</button>
        : <KitButton buttonClassName="py-1 px-3 tracking-widest uppercase text-xs">{label}</KitButton>;
    return (
        <div data-lp-slot={i + 1} className="py-2.5 flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center gap-x-2 gap-y-1 flex-wrap">
                    {s ? (
                        <>
                            <span className="text-white font-bold tracking-widest text-sm">{s.guildName}</span>
                            {showSlot && <span className="ui-text-body text-gray-500 uppercase">{t('titleScreen.slot', { n: i + 1 })}</span>}
                            {s.isLastActive && <LastPlayed />}
                        </>
                    ) : (
                        <span className="text-gray-500 font-bold uppercase tracking-widest text-sm whitespace-nowrap">{t('titleScreen.slot', { n: i + 1 })}</span>
                    )}
                </div>
                {act(s ? t('titleScreen.load') : t('titleScreen.newGame'))}
                {s && <DeleteBtn bright={words} />}
            </div>
            {s ? slotStats(s) : <span className="ui-text-body text-gray-600 uppercase tracking-widest">{t('titleScreen.noSave')}</span>}
        </div>
    );
};

/* ---------- Look A: the kit's own framed panel ---------- */

const PanelA = ({ view, hasSave, credits }) => {
    const items = menuItems({ hasSave, credits });
    return (
        <div className="absolute inset-y-0 flex items-center" style={{ left: 56 }}>
        <PixelFrame kind={FRAME_KIND.CHAMFER} backdrop="bank" data-lp-panel style={{ width: 380 }} frameClassName="flex flex-col">
            <div className="px-6 pt-8 pb-5 text-center border-b border-gi-border/40"><Logo /></div>
            {view === 'menu' ? (
                <div className="flex flex-col gap-4 px-8 py-8">
                    {items.map((it, i) => (
                        <KitButton
                            key={it.id}
                            data-lp-item={it.id}
                            tone={i === 0 && it.id === 'continue' ? KIT_BUTTON_TONE.MAIN : KIT_BUTTON_TONE.PLAIN}
                            className="w-full"
                            buttonClassName="py-3 ui-text-title tracking-widest uppercase"
                        >
                            {it.label}
                        </KitButton>
                    ))}
                </div>
            ) : (
                <div className="flex flex-col px-5 py-4">
                    <h2 className={`m-0 mb-2 ${PANEL_TITLE_CLASS}`}>{t('titleScreen.chooseSave')}</h2>
                    <div className="flex flex-col divide-y divide-white/10">
                        {SAMPLE_SLOTS.map((s, i) => <SlotRow key={i} s={s} i={i} />)}
                    </div>
                    <KitButton tone={KIT_BUTTON_TONE.PLAIN} className="w-full mt-3" buttonClassName="py-2 tracking-widest uppercase text-xs">{t('common.back')}</KitButton>
                </div>
            )}
        </PixelFrame>
        </div>
    );
};

/* ---------- Look B: a see-through strip, large gold words, no frame ---------- */

const WordB = ({ id, children }) => (
    <button
        type="button"
        data-lp-item={id}
        className={`group relative text-left bg-transparent border-0 cursor-pointer p-0 py-1.5 pl-7 ui-text-display ui-text-outline-2 font-bold tracking-widest uppercase ${GOLD} hover:text-white transition-colors`}
    >
        <span aria-hidden="true" className="absolute left-0 top-1/2 -translate-y-1/2 w-3 h-3 bg-white opacity-0 group-hover:opacity-100" />
        {children}
    </button>
);

const PanelB = ({ view, hasSave, credits }) => {
    const items = menuItems({ hasSave, credits });
    return (
        <div
            data-lp-panel
            className="absolute inset-y-0 left-0 flex flex-col justify-center gap-10 pl-24 pr-16"
            style={{ width: 660, background: 'linear-gradient(to right, rgba(8,6,4,0.86) 0%, rgba(8,6,4,0.74) 72%, rgba(8,6,4,0) 100%)' }}
        >
            <Logo className="text-left" />
            {view === 'menu' ? (
                <div className="flex flex-col gap-1">
                    {items.map(it => <WordB key={it.id} id={it.id}>{it.label}</WordB>)}
                </div>
            ) : (
                <div className="flex flex-col gap-1">
                    <h2 className={`m-0 mb-2 ${PANEL_TITLE_CLASS}`}>{t('titleScreen.chooseSave')}</h2>
                    <div className="flex flex-col divide-y divide-white/15 border-t border-white/15">
                        {SAMPLE_SLOTS.map((s, i) => <SlotRow key={i} s={s} i={i} words />)}
                    </div>
                    <div className="border-t border-white/15 pt-3">
                        <WordB id="back">{t('common.back')}</WordB>
                    </div>
                </div>
            )}
        </div>
    );
};

/* ---------- Look C: a wooden board with the guild-hall banner, in a studs frame ---------- */

const BANNER_SCALE = 2;
const PanelC = ({ view, hasSave, credits }) => {
    const items = menuItems({ hasSave, credits });
    const bannerPx = TITLE_BANNER_SIZE * BANNER_SCALE;
    return (
        <PixelFrame kind={FRAME_KIND.STUDS} data-lp-panel className="absolute" style={{ left: 56, top: 56, bottom: 56, width: 440 }} frameClassName="flex flex-col h-full p-[6px]">
            <div className="relative shrink-0 overflow-hidden" style={{ height: 230 }}>
                <img
                    src={titleBannerSrc()}
                    alt=""
                    draggable={false}
                    className="absolute"
                    style={{ maxWidth: 'none', maxHeight: 'none', width: bannerPx, height: bannerPx, left: Math.round((428 - bannerPx) / 2), top: -90, imageRendering: 'pixelated' }}
                />
                <div className="absolute inset-x-0 bottom-3 flex justify-center">
                    <PixelFrame kind={FRAME_KIND.STUDS} frameClassName="px-5 py-1 bg-gi-surface/90"><Logo className="text-center" /></PixelFrame>
                </div>
            </div>
            <div className="flex-1 min-h-0 flex flex-col justify-center" style={{ backgroundImage: `url(${PLANKS})`, backgroundSize: '256px 256px', imageRendering: 'pixelated' }}>
                {view === 'menu' ? (
                    <div className="flex flex-col gap-4 px-10 py-6">
                        {items.map((it, i) => (
                            <KitButton
                                key={it.id}
                                data-lp-item={it.id}
                                tone={i === 0 && it.id === 'continue' ? KIT_BUTTON_TONE.MAIN : KIT_BUTTON_TONE.PLAIN}
                                className="w-full"
                                buttonClassName="py-2.5 ui-text-title tracking-widest uppercase"
                            >
                                {it.label}
                            </KitButton>
                        ))}
                    </div>
                ) : (
                    <div className="flex flex-col gap-3 px-3 py-4">
                        <PixelFrame kind={FRAME_KIND.CHAMFER} frameClassName="px-3 py-2">
                            <h2 className={`m-0 mb-1 ${PANEL_TITLE_CLASS}`}>{t('titleScreen.chooseSave')}</h2>
                            <div className="flex flex-col divide-y divide-white/10">
                                {SAMPLE_SLOTS.map((s, i) => <SlotRow key={i} s={s} i={i} showSlot={false} />)}
                            </div>
                        </PixelFrame>
                        <KitButton tone={KIT_BUTTON_TONE.PLAIN} className="w-full" buttonClassName="py-2 tracking-widest uppercase text-xs">{t('common.back')}</KitButton>
                    </div>
                )}
            </div>
        </PixelFrame>
    );
};

const PANELS = { A: PanelA, B: PanelB, C: PanelC };

/** The panel of one look over the still, filling the window. */
export const LandingShot = ({ look, view, hasSave, credits }) => {
    const Panel = PANELS[look] || PanelA;
    return (
        <div data-lp-shot className="fixed inset-0 overflow-hidden" style={{ background: '#0b0c10' }}>
            <img src={STILL} alt="" draggable={false} className="absolute inset-0 select-none" style={{ width: '100%', height: '100%', maxWidth: 'none', imageRendering: 'pixelated' }} />
            <Panel view={view} hasSave={hasSave} credits={credits} />
        </div>
    );
};
