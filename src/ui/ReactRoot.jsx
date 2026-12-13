import React, { useCallback } from 'react';
import { cn } from './utils/cn.js';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { EventBus, UI_LISTENER } from '../systems/core/EventBus.js';

import { DeckDndProvider } from './dnd/DndKit.jsx';
import { setMatBankLocked } from './hooks/useMatBankLock.js';
import { setFullscreenViewOpen } from './hooks/useFullscreenViewLock.js';

import { useUIModals } from './hooks/useUIModals.js';
import { useGuidebookReplacesSettings } from './hooks/useGuidebookReplacesSettings.js';
import { useViewClosing } from './hooks/useViewClosing.js';
import { useInspectTokenHandlers } from './hooks/useInspectTokenHandlers.js';
import { useInspectFollowsToken } from './hooks/useInspectFollowsToken.js';
import { useEncyclopediaBack } from './hooks/useEncyclopediaBack.js';
import { useHeroSheetRequests, useHeroSheetOpener } from './hooks/useHeroSheetRequests.js';
import { useOneBottomDrawer } from './hooks/useOneBottomDrawer.js';
import { WorldMapRequests } from './hooks/useWorldMapRequests.js';
import { useShowOnMat } from './hooks/useShowOnMat.js';

import { Board } from './components/board/Board.jsx';
import { BankDrawer } from './components/drawer/BankDrawer.jsx';
import { ShopPanel } from './components/drawer/ShopPanel.jsx';
import { WorldScreen } from './components/atlas/WorldScreen.jsx';
import { WorldDrawer } from './components/atlas/WorldDrawer.jsx';
import { WorldCamera } from './components/atlas/WorldCamera.jsx';
import { ArrivalCard } from './components/atlas/ArrivalCard.jsx';
import { EncyclopediaScreen } from './components/encyclopedia/EncyclopediaScreen.jsx';

import { BubbleMenu } from './components/nav/BubbleMenu.jsx';
import { MAT_COLUMN_REACH_CLS } from './components/nav/Bubble.jsx';
import { BottomHeroDock } from './components/dock/BottomHeroDock.jsx';
import { HeroDrawer } from './components/dock/HeroDrawer.jsx';
import { GuildHallBoard } from './components/board/GuildHallBoard.jsx';
import { HallSky } from './components/board/HallSky.jsx';
import { HallCloseX } from './components/board/HallCloseX.jsx';
import { HallCamera } from './components/board/HallCamera.jsx';
import { HallUpgradeDrawer, HERO_BAR_CLEAR_PX } from './components/drawer/HallUpgradeDrawer.jsx';
import { getUpgradeDef } from '../config/guildUpgrades.js';
import { QA_TOOLS } from '../config/buildFlags.js';
import { TokenInspectPopup } from './components/board/TokenInspectPopup.jsx';
import { FightPanelPopup } from './components/combat/FightPanelPopup.jsx';
import { FightTabStrip } from './components/combat/FightTab.jsx';

import { FPSCounter } from './components/base/FPSCounter.jsx';
import { TipLayer } from './components/base/Tooltip.jsx';
import { ItemHoverTip } from './components/drawer/ItemHoverTip.jsx';
import { ParticleOverlay } from './components/base/ParticleOverlay.jsx';
import { ErrorBoundary } from './components/base/ErrorBoundary.jsx';
import { ItemStubColumn } from './components/notifications/ItemStubColumn.jsx';
import { BannerStack } from './components/notifications/BannerStack.jsx';
import { HeroBannerLayer } from './components/notifications/HeroBannerLayer.jsx';
import { ScreenCalloutLayer } from './components/notifications/ScreenCalloutLayer.jsx';
import { TestDashboard } from './components/TestDashboard.jsx';
import { CatchUpOverlay } from './components/hud/CatchUpOverlay.jsx';
import { MatTopBar, MatLogo, SHOW_MAT_COUNTS } from './components/board/MatTopBar.jsx';
import { MatControls } from './components/board/MatControls.jsx';
import { LimesTargetMark } from './components/limes/LimesTargetMark.jsx';
import { LimesLessonSpeaker } from './components/limes/LimesLessonSpeaker.jsx';
import { Guidebook } from './components/limes/Guidebook.jsx';
import { MatRegionName } from './components/board/MatRegionName.jsx';
import { MatCapBadge } from './components/board/MatCapBadge.jsx';
import { MatUpkeepBadge } from './components/board/MatUpkeepBadge.jsx';
import { MatCoinCount } from './components/board/MatCoinCount.jsx';
import { MapModeBanner } from './components/board/MatModeControls.jsx';
import { PerfProfiler, usePerfHudShowing } from './dev/perf/PerfProfiler.jsx';
import { useDrawn } from './dev/perf/drawSwitches.js';

import { SettingsModal } from './modals/SettingsModal.jsx';
import { SlotSelectionModal } from './modals/SlotSelectionModal.jsx';
import { stopLandingScene } from './components/title/landingSceneHost.js';
import { HeroEditModal } from './modals/HeroEditModal.jsx';
import { ENGINE_EVENTS, UI_EVENTS } from '../systems/core/engineEvents.js';

/**
 * ReactRoot: the entry point for the React UI layer. Manages the top-level layout, provides
 * the DnD context, and orchestrates global modal overlays.
 *
 * ⭐ The UI reaches the engine one way: a component imports the engine module it reads or
 * commands (there is no engine context). An engine command announces its own change; the UI
 * publishes only UI events (`engineEvents.js`).
 */
const ReactRoot = () => {
    const ui = useUIModals();
    useGuidebookReplacesSettings(ui.settings);
    const { onInspectToken, onClearInspect } = useInspectTokenHandlers(ui.inspect);
    useInspectFollowsToken(ui.inspect);

    // A refused save (incompatible or corrupted) leaves the slot screen up; the notification
    // says why. `setup` is the new-game screen's choices, for an empty slot.
    // ⚠️ The title's live mat goes first, whole, before anything of the slot is read: it is a game
    // of its own, and none of it may still be running as the player's opens.
    const handleSlotSelect = (index, { catchUp = true, setup } = {}) => {
        stopLandingScene();
        return EngineBootstrap.startSlot(index, { catchUp, setup, onOpened: ui.slotSelection.close });
    };

    // "Load as I left it" reloads the page into the slot it put back: open it at once, as it was.
    const resumeRef = React.useRef(handleSlotSelect);
    resumeRef.current = handleSlotSelect;
    React.useEffect(() => {
        const slot = SaveManager.takeResumeSlot();
        if (slot != null) resumeRef.current(slot, { catchUp: false });
    }, []);

    // Dev only: the FPS counter stands down while the Perf HUD is up.
    const perfHudShowing = usePerfHudShowing();
    // Perf draw switches: each only stops DRAWING (see drawSwitches.js).
    const dockDrawn = useDrawn('dock');
    const drawersDrawn = useDrawn('drawers');
    const backgroundDrawn = useDrawn('background');
    const particlesDrawn = useDrawn('particles');
    const tooltipsDrawn = useDrawn('tooltips');

    const [debugMode, setDebugMode] = React.useState(() => SettingsManager.get('debugMode') ?? false);
    // Bubble menu side: left by default, right via the Settings toggle.
    const [menuRight, setMenuRight] = React.useState(() => SettingsManager.get('ui.bubbleMenuRight') ?? false);
    const [backgroundTile, setBackgroundTile] = React.useState(() => SettingsManager.get('ui.backgroundTile') ?? 'u_table_wood_spruce');
    // The wood table: drawn around the mat, and carried down with it as the camera looks up to the Hall's sky.
    const tableBackground = {
        backgroundImage: backgroundDrawn ? `url('/assets/ui/${backgroundTile}.png')` : 'none',
        backgroundRepeat: 'repeat',
        backgroundSize: '512px',
        imageRendering: 'pixelated',
        backgroundColor: '#0a0a0a'
    };
    const tableRef = React.useRef(null);

    React.useEffect(() => {
        const unsubscribe = EventBus.subscribe(ENGINE_EVENTS.SETTINGS_UPDATED, (s) => {
            setDebugMode(s.debugMode ?? false);
            setMenuRight(s.ui?.bubbleMenuRight ?? false);
            setBackgroundTile(s.ui?.backgroundTile ?? 'u_table_wood_spruce');
        }, UI_LISTENER);
        return () => unsubscribe();
    }, []);

    // A stress scenario from the perf harness (`?stress=…`) builds its own board, so the slot
    // picker has nothing left to ask. Dev and perf builds only; the event is published by
    // src/ui/dev/perf/stressScenarios.js.
    const closeSlotSelection = ui.slotSelection.close;
    React.useEffect(() => {
        if (!(import.meta.env.DEV || import.meta.env.MODE === 'perf')) return undefined;
        return EventBus.subscribe(UI_EVENTS.DEV_STRESS_STARTED, () => closeSlotSelection(), UI_LISTENER);
    }, [closeSlotSelection]);

    // The Hall star in the Upgrade drawer, by id: none (the drawer closed) until a star is clicked.
    const [hallStarId, setHallStarId] = React.useState(null);
    const isGuildView = ui.fullscreen.view === 'guild';
    const isAtlasOpen = ui.fullscreen.view === 'atlas';
    const isEncyclopediaOpen = ui.fullscreen.view === 'encyclopedia';
    const isBankOpen = ui.drawer.panes.includes('bank');

    // While the Bank is open the mat is not interactive at all. `useMatBankLock` is the one
    // place that reaches outside React (the drag sensor) to enforce it, so this is its only
    // writer, kept in step with the Bank's own open/closed state.
    React.useEffect(() => { setMatBankLocked(isBankOpen); }, [isBankOpen]);
    const isFullscreenOpen = ui.fullscreen.view !== null;
    React.useEffect(() => { setFullscreenViewOpen(isFullscreenOpen); }, [isFullscreenOpen]);

    // The top bar's Region name opens the Atlas the way its bubble does; a click while it is
    // already open leaves it open.
    const { isActive: isNavActive, toggle: navToggle } = ui.nav;
    const openAtlasFromBar = useCallback(() => {
        if (!isNavActive('atlas')) navToggle('atlas');
    }, [isNavActive, navToggle]);

    // A "look it up" link opens the Encyclopedia from anywhere, closing what is open (a card, the Bank).
    const { clear: clearInspect } = ui.inspect;
    React.useEffect(() => EventBus.subscribe(UI_EVENTS.OPEN_ENCYCLOPEDIA, () => {
        clearInspect();
        if (!isNavActive('encyclopedia')) navToggle('encyclopedia');
    }, UI_LISTENER), [isNavActive, navToggle, clearInspect]);

    const handleCloseGuildHall = useCallback(() => {
        ui.fullscreen.close();
        setHallStarId(null);
    }, [ui.fullscreen]);
    const closeHallStar = useCallback(() => setHallStarId(null), []);

    const openView = useViewClosing({ isNavActive, navToggle, closeHall: handleCloseGuildHall });

    // A book opened from a Token's recipe list brings that card back as it closes.
    useEncyclopediaBack(isEncyclopediaOpen, !!openView && openView !== 'encyclopedia', onInspectToken);

    const [inspectHeroId, setInspectHeroId] = React.useState(null);
    const closeInspectHero = React.useCallback(() => setInspectHeroId(null), []);
    // A Summoned worker has no hero sheet: every opener goes through this one gate.
    const openHeroSheet = useHeroSheetOpener(setInspectHeroId);

    useHeroSheetRequests(openHeroSheet);
    useOneBottomDrawer({ shopOpen: ui.shop.isOpen, heroId: inspectHeroId, closeShop: ui.shop.close, closeHero: closeInspectHero });
    // A banner pointing to its Token, clicked over the World Map, the Hall or the book: back to the mat first.
    const backToMat = React.useCallback(() => {
        if (isGuildView) handleCloseGuildHall();
        else ui.fullscreen.close();
    }, [isGuildView, handleCloseGuildHall, ui.fullscreen]);
    useShowOnMat({ awayOpen: isGuildView || isAtlasOpen, bookOpen: isEncyclopediaOpen, backToMat });

    // What is open, for the nav Limes's tip and the words a lesson step speaks in.
    const isShopOpen = ui.shop.isOpen;
    const cardType = ui.inspect.selection?.type === 'token' ? (ui.inspect.selection.id ?? null) : null;
    const limesScreens = React.useMemo(() => ({
        guildHall: isGuildView, star: hallStarId, worldMap: isAtlasOpen, bank: isBankOpen, shop: isShopOpen,
        encyclopedia: isEncyclopediaOpen, heroId: inspectHeroId, tokenType: cardType, settings: ui.settings.isOpen
    }), [isGuildView, hallStarId, isAtlasOpen, isBankOpen, isShopOpen, isEncyclopediaOpen, inspectHeroId, cardType, ui.settings.isOpen]);

    return (
        <DeckDndProvider>
            <TipLayer itemTip={ItemHoverTip} />
            <ScreenCalloutLayer />
            <LimesTargetMark />
            <LimesLessonSpeaker screens={limesScreens} />
            <WorldMapRequests openAtlas={openAtlasFromBar} />
            <div className="react-overlay absolute inset-0 z-50 pointer-events-none flex flex-col">
                {/* ⚠️ `overflow-clip`: the Hall's web runs past the column to the screen's edge, and a
                    hidden box would scroll to a focused star out there. `min-h-0`: a clipped box, unlike a
                    hidden one, would otherwise grow to its tallest content (the nav) past the screen. */}
                <div
                    ref={tableRef}
                    className="flex-1 min-h-0 relative flex overflow-clip bg-black"
                    style={tableBackground}
                >
                    <div
                        className={cn(
                            "absolute inset-0 bg-black/45 pointer-events-none transition-opacity duration-300 z-0",
                            (isGuildView || isBankOpen) ? "opacity-100" : "opacity-0"
                        )}
                    />

                    {!menuRight && <BubbleMenu ui={ui} side="left" limesScreens={limesScreens} />}
                    {/**
                     * The mat's column, under the camera that looks up from the mat to the Hall's
                     * sky (`HallCamera`). `min-w-0`: the column takes the room it is given, not its
                     * widest content's. ⚠️ `overflow-clip`, not `overflow-hidden`: mid-glide the
                     * mat or the Hall sits outside the column's box, and focus landing there would
                     * scroll a hidden box to it; a clipped box is no scroll container. While the Hall
                     * is open it clips only up and down: its sky's web runs on sideways under the
                     * nav (which is over this column) to the screen's edge.
                     * ⚠️ No layer of its own: the hero bar at its foot is drawn in the screen's
                     * layers, over the side drawers; everything else in it is in the `z-10` box.
                     * It reaches under the bubble menu to the resting orbs' drawn edge
                     * (`MAT_COLUMN_REACH_CLS`), so the mat, centred in it, leaves the same wood beside
                     * the orbs as at the screen's other edge.
                     */}
                    <div className={cn('flex-1 min-w-0 relative flex flex-col overflow-y-clip', MAT_COLUMN_REACH_CLS[menuRight ? 'right' : 'left'], isGuildView ? 'overflow-x-visible' : 'overflow-x-clip')}>
                        <div className="flex-1 min-h-0 relative flex flex-col z-10">
                        <HallCamera
                            open={isGuildView}
                            away={!isGuildView && (ui.fullscreen.view !== null || isBankOpen || ui.shop.isOpen || ui.settings.isOpen)}
                            sky={<HallSky />}
                            table={tableBackground}
                            tableAnchor={tableRef}
                            hall={
                                <>
                                    {/* Clear of the hero bar at the screen's foot, so no star's title is under it. */}
                                    <div className="flex-1 min-w-0 min-h-0 relative pointer-events-auto" style={{ paddingBottom: HERO_BAR_CLEAR_PX }}>
                                        <GuildHallBoard
                                            selectedUpgradeId={hallStarId}
                                            onSelectUpgrade={(def) => setHallStarId(def.id)}
                                        />
                                    </div>
                                </>
                            }
                        >
                        {/**
                         * The mat's side stays put while the Bank is open: the Bank and its Item
                         * drawer lie over it, so it is never measured or redrawn for them.
                         */}
                        <div className="flex-1 min-h-0 flex flex-col relative">
                        {/**
                         * The mat's room, under the camera that pans down from the mat to the world
                         * map (`WorldCamera`): the top bar goes with the mat, the hero bar below stays.
                         */}
                        <WorldCamera
                            open={isAtlasOpen}
                            away={!isAtlasOpen && (ui.fullscreen.view !== null || isBankOpen || ui.shop.isOpen || ui.settings.isOpen)}
                            world={<ErrorBoundary label="WorldScreen"><WorldScreen onClose={ui.fullscreen.close} menuRight={menuRight} /></ErrorBoundary>}
                            table={tableBackground}
                            tableAnchor={tableRef}
                        >
                        <div
                            data-dnd-surface="board"
                            data-dnd-region="board"
                            className="flex-1 min-w-0 overflow-hidden pointer-events-auto relative z-0 min-h-0 flex flex-col"
                        >
                            {/**
                             * The mat's top bar: above the Board in this column, never
                             * over it, so the box Board measures for its fit is the bar's
                             * height shorter and the mat shrinks to match.
                             */}
                            <PerfProfiler id="TopBar">
                                <MatTopBar
                                    left={<MatLogo />}
                                    middle={<MapModeBanner fallback={SHOW_MAT_COUNTS ? <><MatCapBadge /><MatUpkeepBadge /></> : <MatCoinCount />} />}
                                    right={<MatRegionName onOpenAtlas={openAtlasFromBar} />}
                                />
                            </PerfProfiler>
                            <div className="flex-1 min-w-0 min-h-0 relative">
                            <Board
                                inspectedHeroId={inspectHeroId}
                                inspectedTokenId={ui.inspect.selection?.type === 'token' ? (ui.inspect.selection.source?.instanceId ?? null) : null}
                                onInspectToken={onInspectToken}
                                onClearInspect={onClearInspect}
                            />
                            {/* The Encyclopedia lies over the mat but under the item stubs: a stub clicked while it is open turns to that item's chart. */}
                            {isEncyclopediaOpen && (
                                <ErrorBoundary label="EncyclopediaScreen" corner="top-left">
                                    <EncyclopediaScreen onClose={ui.fullscreen.close} />
                                </ErrorBoundary>
                            )}
                            {/**
                             * Over the mat, under the top bar: the item stubs at the right, taking
                             * no width from the mat. On the mat's side of the camera, so never over
                             * the Hall screen: they live in their own store, so what arrives
                             * meanwhile is there on the way back (loot flies to no stub).
                             */}
                            <ErrorBoundary label="Notifications" corner="top-right">
                                <ItemStubColumn />
                            </ErrorBoundary>
                            {/* Minimized fight windows: a strip of tabs at the mat's foot, above the hero bar. */}
                            <ErrorBoundary label="FightTabs" corner="bottom-left"><FightTabStrip /></ErrorBoundary>
                            </div>
                        </div>
                        </WorldCamera>
                        </div>
                        </HallCamera>
                        {/**
                         * The banners: a hero's rise over that hero from the hero bar below, the
                         * guild's stand at the top centre under where the mat's top bar sits. Outside
                         * the cameras, so they hold still on screen as the view glides.
                         */}
                        <ErrorBoundary label="HeroBanners" corner="bottom-center"><HeroBannerLayer /></ErrorBoundary>
                        <ErrorBoundary label="Banners" corner="top-center"><BannerStack /></ErrorBoundary>
                        <ErrorBoundary label="ArrivalCard" corner="bottom-center"><ArrivalCard /></ErrorBoundary>
                        </div>
                        {/**
                         * The hero bar, under both sides of the camera: on every screen, the
                         * Guild Hall's included. A crash in it stays local to it.
                         */}
                        {/**
                         * The foot of the screen, one row: the Controls button (Demolish, Search),
                         * the mat's only, then the hero bar in the rest. ⚠️ On the left it starts
                         * where the column does, at the resting orbs' edge, so the Controls can line
                         * up with the mat however near it comes; with the menu on the right it is
                         * margined back to the menu's edge. The Controls hide, keeping their room,
                         * under every screen that covers the mat.
                         */}
                        <div data-screen-foot className={cn('relative shrink-0 flex items-end', menuRight && 'mr-3')}>
                            <ErrorBoundary label="MatControls" corner="bottom-left">
                                <MatControls away={isGuildView || isAtlasOpen || isBankOpen || isShopOpen || isEncyclopediaOpen} />
                            </ErrorBoundary>
                            <div className="flex-1 min-w-0">
                                {dockDrawn && (
                                    <ErrorBoundary label="HeroDock" corner="bottom-left">
                                        <PerfProfiler id="HeroDock">
                                            <BottomHeroDock
                                                selectedHeroId={inspectHeroId}
                                                onOpenHero={openHeroSheet}
                                            />
                                        </PerfProfiler>
                                    </ErrorBoundary>
                                )}
                            </div>
                        </div>
                    </div>
                    {menuRight && <BubbleMenu ui={ui} side="right" limesScreens={limesScreens} />}
                    {/* The Guild Hall's Upgrade drawer, opened by a click on a star. */}
                    <ErrorBoundary label="HallUpgradeDrawer" corner={menuRight ? 'top-left' : 'top-right'}>
                        <HallUpgradeDrawer
                            upgradeDef={isGuildView && hallStarId ? getUpgradeDef(hallStarId) : null}
                            menuRight={menuRight}
                            onClose={closeHallStar}
                        />
                    </ErrorBoundary>
                    {isGuildView && <HallCloseX menuRight={menuRight} drawerOpen={!!hallStarId} onClose={handleCloseGuildHall} />}
                    {/**
                     * Loot flying off the mat: over the mat, under the drawers, the hero panel and
                     * the nav. ⚠️ Inside this overlay so its layer is compared with theirs; outside
                     * it, it is compared with the overlay as a whole. Nothing flies while the Bank
                     * is open: the mat is wholly under it and its Item drawer.
                     */}
                    {particlesDrawn && <ParticleOverlay disabled={ui.isAnyModalOpen || isBankOpen} />}
                    {/**
                     * The Hero drawer: a hero's panel rising from behind the hero bar, opened from
                     * the bar. A crash in it stays local.
                     */}
                    <ErrorBoundary label="HeroDrawer" corner={menuRight ? 'top-left' : 'top-right'}>
                        <HeroDrawer
                            menuRight={menuRight}
                            selectedHeroId={inspectHeroId}
                            onCloseHero={closeInspectHero}
                            onEditHero={(id) => ui.dock.openEdit(id)}
                        />
                    </ErrorBoundary>
                    {/**
                     * The bank drawer: a sibling of the nav rather than a child of the
                     * board column, because it has to reach across the notifications
                     * column, which the board column does not contain.
                     */}
                    {/**
                     * Perf HUD commit counting, dev only. A crash in the Bank drawer stays
                     * local to it.
                     */}
                    {drawersDrawn && <ErrorBoundary label="BankDrawer" corner={menuRight ? 'top-left' : 'top-right'}>
                        <PerfProfiler id="Drawer">
                            <BankDrawer drawer={ui.drawer} menuRight={menuRight} />
                        </PerfProfiler>
                    </ErrorBoundary>}
                    {/**
                     * The World Map drawer: the side drawer, beside the Bank's, while the world map is
                     * open. Its screen, under the camera, hands it the chosen place.
                     */}
                    {drawersDrawn && <ErrorBoundary label="WorldDrawer" corner={menuRight ? 'top-left' : 'top-right'}>
                        <WorldDrawer open={isAtlasOpen} menuRight={menuRight} onClose={ui.fullscreen.close} />
                    </ErrorBoundary>}
                    {/**
                     * The Shop, rising from the bottom beside the nav. A crash here stays local
                     * to it too.
                     */}
                    {drawersDrawn && <ErrorBoundary label="ShopPanel" corner={menuRight ? 'bottom-left' : 'bottom-right'}>
                        <ShopPanel isOpen={ui.shop.isOpen} onClose={ui.shop.close} menuRight={menuRight} />
                    </ErrorBoundary>}
                </div>
            </div>

            {/* The QA panel: dev and test builds always, a perf build behind Debug Mode, a ship build never. */}
            {(QA_TOOLS || (import.meta.env.MODE === 'perf' && debugMode)) && (
                <>
                    <TestDashboard />
                    {/**
                     * Hidden while the Perf HUD is on: its own frame loop and per-second
                     * commit would be measured by the HUD, and the HUD shows frames
                     * already.
                     */}
                    {!perfHudShowing && <FPSCounter />}
                </>
            )}

            {tooltipsDrawn && ui.inspect.selection?.type === 'token' && (ui.inspect.selection.source?.rect || ui.inspect.selection.source?.instanceId != null) && (
                <TokenInspectPopup
                    typeId={ui.inspect.selection.id}
                    instanceId={ui.inspect.selection.source?.instanceId}
                    anchorRect={ui.inspect.selection.source?.rect}
                    onClose={() => ui.inspect.clear()}
                />
            )}
            {/* The fight panel over the playmat; always mounted, so every fight's log is kept from its start. */}
            <FightPanelPopup onOpened={onClearInspect} />
            <Guidebook />
            <SlotSelectionModal isOpen={ui.slotSelection.isOpen} onSelect={handleSlotSelect} onOpenSettings={ui.settings.open} />
            {/* After the title: opened from its menu, Settings lies over it. */}
            <SettingsModal isOpen={ui.settings.isOpen} onClose={ui.settings.close} besideNav={!ui.slotSelection.isOpen} />
            {ui.dock.editHeroId && (
                <HeroEditModal
                    heroId={ui.dock.editHeroId}
                    isOpen
                    onClose={ui.dock.closeEdit}
                />
            )}
            {/* Over everything: the loading bar while time away is caught up, then the summary. */}
            <CatchUpOverlay />

        </DeckDndProvider>
    );
};

export default ReactRoot;
