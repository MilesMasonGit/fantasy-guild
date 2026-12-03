import { useState, useCallback, useMemo } from 'react';
import { getGuidebook, closeGuidebook } from '../components/limes/guidebookStore.js';

/**
 * useUIModals
 * Modal state for the React layer. It subscribes to nothing and publishes nothing.
 */

/**
 * Nav targets that open as a drawer pane rather than a full-screen view. One set rather than a
 * chain of `||` comparisons: it is checked in three places (is-active, close, open) and a
 * target added to two of the three is a bubble that opens and then cannot be closed.
 */
const DRAWER_TARGETS = new Set(['bank']);

/**
 * The Shop's nav target. The Shop is its own panel (`ShopPanel`) with its own open flag
 * (`ui.shop`), not a pane of the Bank's drawer.
 */
const SHOP_TARGET = 'shop';

/** Nav targets that open as a full-screen view (`ui.fullscreen.view`). The Atlas and the Encyclopedia are overlays over the mat. */
const FULLSCREEN_TARGETS = new Set(['guild', 'atlas', 'encyclopedia']);

export const useUIModals = () => {
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);
    const [isSlotSelectionOpen, setIsSlotSelectionOpen] = useState(true);

    const [drawerState, setDrawerState] = useState({ panes: [] });

    const [isShopOpen, setIsShopOpen] = useState(false);

    const [editHeroId, setEditHeroId] = useState(null);

    const [inspectByPane, setInspectByPane] = useState({
        bank: null,
        shop: null,
        guild: null
    });
    const [inspectSelection, setInspectSelection] = useState(null);

    const [fullscreenView, setFullscreenView] = useState(null);

    // The Bank and the Shop are one at a time: opening one closes the other.
    const closeBankPane = useCallback(() => setDrawerState({ panes: [] }), []);
    const openShop = useCallback(() => {
        closeBankPane();
        setIsShopOpen(true);
    }, [closeBankPane]);

    // A direct open, outside the nav bar's toggle: it only adds a pane, never closes the nav's
    // other views.
    // ⚠️ One pane at a time: the drawer has a fixed width, and splitting it leaves each pane
    // too narrow. `panes` stays an array so existing readers keep working but never holds more
    // than one.
    const openDrawerTab = useCallback((tab) => {
        if (tab === SHOP_TARGET) {
            openShop();
            return;
        }
        setIsShopOpen(false);
        setDrawerState(s => ({
            ...s,
            panes: [tab]
        }));
    }, [openShop]);

    // The nav bubbles share an only-one-open rule: clicking a bubble closes whatever any other
    // has open, and clicking the active one closes it. Direct opens (`openDrawerTab`) neither
    // close other views nor are closed by them.
    const isNavActive = useCallback((target) => {
        switch (target) {
            case 'guild':
            case 'atlas':
            case 'encyclopedia': return fullscreenView === target;
            case 'bank': return drawerState.panes.includes('bank');
            case SHOP_TARGET: return isShopOpen;
            case 'settings': return isSettingsOpen;
            default: return false;
        }
    }, [fullscreenView, drawerState.panes, isSettingsOpen, isShopOpen]);

    // Settings and the Guidebook are windows over the open screen, one at a time: Settings opens
    // without closing the screen and replaces the Guidebook; any other bubble closes both, and
    // the bubble of the screen already under them only uncovers it.
    const navToggle = useCallback((target) => {
        const windowOpen = isSettingsOpen || getGuidebook().open;
        if (target === 'settings' && !isSettingsOpen) {
            closeGuidebook();
            setIsSettingsOpen(true);
            return;
        }
        if (target !== 'settings' && windowOpen) {
            closeGuidebook();
            setIsSettingsOpen(false);
            if (isNavActive(target)) return;
        }
        if (isNavActive(target)) {
            if (FULLSCREEN_TARGETS.has(target)) setFullscreenView(null);
            else if (DRAWER_TARGETS.has(target)) setDrawerState({ panes: [] });
            else if (target === SHOP_TARGET) setIsShopOpen(false);
            else if (target === 'settings') setIsSettingsOpen(false);
            return;
        }
        // Close everything now, then open the target next frame.
        setFullscreenView(null);
        setDrawerState({ panes: [] });
        setIsSettingsOpen(false);
        setIsShopOpen(false);
        requestAnimationFrame(() => {
            setFullscreenView(FULLSCREEN_TARGETS.has(target) ? target : null);
            setDrawerState(
                DRAWER_TARGETS.has(target)
                    ? { panes: [target] }
                    : { panes: [] }
            );
            setIsShopOpen(target === SHOP_TARGET);
        });
    }, [isNavActive, isSettingsOpen]);

    const fullscreenOpen = useCallback((view) => setFullscreenView(view), []);
    const fullscreenClose = useCallback(() => setFullscreenView(null), []);
    const fullscreen = useMemo(() => ({
        view: fullscreenView,
        open: fullscreenOpen,
        close: fullscreenClose
    }), [fullscreenView, fullscreenOpen, fullscreenClose]);

    const inspectGetByPane = useCallback((pane) => inspectByPane[pane] || null, [inspectByPane]);
    const inspectSet = useCallback((type, id, source = null, pane = null) => {
        const effectivePane = pane || (
            type === 'guild_upgrade' ? 'guild' :
            type === 'token' ? 'shop' :
            type === 'item' ? 'bank' : null
        );
        const nextSelection = { type, id, source, pane: effectivePane };

        setInspectSelection(prev => (
            prev && prev.type === type && prev.id === id && prev.source?.instanceId === source?.instanceId
                && prev.source?.rect?.top === source?.rect?.top && prev.pane === effectivePane
                ? prev
                : nextSelection
        ));

        if (effectivePane) {
            setInspectByPane(prev => (
                prev[effectivePane] && prev[effectivePane].type === type && prev[effectivePane].id === id
                    ? prev
                    : { ...prev, [effectivePane]: nextSelection }
            ));
        }
    }, []);
    const inspectClear = useCallback((pane = null) => {
        if (pane) {
            setInspectByPane(prev => ({ ...prev, [pane]: null }));
            setInspectSelection(prev => (prev?.pane === pane ? null : prev));
        } else {
            setInspectSelection(null);
        }
    }, []);
    const inspect = useMemo(() => ({
        selection: inspectSelection,
        getByPane: inspectGetByPane,
        set: inspectSet,
        clear: inspectClear
    }), [inspectSelection, inspectGetByPane, inspectSet, inspectClear]);

    const controls = {
        settings: {
            open: useCallback(() => setIsSettingsOpen(true), []),
            close: useCallback(() => setIsSettingsOpen(false), []),
            isOpen: isSettingsOpen
        },
        slotSelection: {
            close: useCallback(() => setIsSlotSelectionOpen(false), []),
            isOpen: isSlotSelectionOpen
        },
        fullscreen,
        drawer: {
            ...drawerState,
            isOpen: drawerState.panes.length > 0,
            open: openDrawerTab,
            closePane: useCallback(tab => {
                setDrawerState(s => ({ ...s, panes: s.panes.filter(p => p !== tab) }));
            }, [])
        },
        shop: {
            isOpen: isShopOpen,
            open: openShop,
            close: useCallback(() => setIsShopOpen(false), [])
        },
        dock: {
            editHeroId,
            openEdit: useCallback((heroId) => setEditHeroId(heroId), []),
            closeEdit: useCallback(() => setEditHeroId(null), [])
        },
        inspect,
        nav: {
            isActive: isNavActive,
            toggle: navToggle
        }
    };

    const isAnyModalOpen = isSettingsOpen ||
                           fullscreenView !== null;

    return { ...controls, isAnyModalOpen };
};
