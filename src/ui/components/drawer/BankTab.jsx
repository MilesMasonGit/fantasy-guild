import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useGameState } from '../../hooks/useGameState.js';
import { cn } from '../../utils/cn.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { InventoryManager } from '../../../systems/inventory/InventoryManager.js';
import { SellSelectedPopup } from './SellSelectedPopup.jsx';
import * as EquipmentManager from '../../../systems/equipment/EquipmentManager.js';
import { unequipOrAnnounce } from '../dock/dockEquip.js';
import { useEntityDrag, useEntityDrop, DropTarget, mergeRefs } from '../../dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE } from '../../dnd/dragConstants.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { Tooltip } from '../base/Tooltip.jsx';
import { formatCompact } from '../../../utils/Formatters.js';
import { Landmark, Check, BoxSelect, X, ArrowDownUp } from 'lucide-react';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { ENGINE_EVENTS, UI_EVENTS } from '../../../systems/core/engineEvents.js';
import { EventBus } from '../../../systems/core/EventBus.js';
import { BANK_TAB_SLOTS, BANK_TAB_CAP, BANK_STARTING_SLOTS, homeTabOf, bankTabLayout, reorderTabIds } from '../../../systems/inventory/bankTabs.js';
import { t } from '../../../i18n/index.js';
import { ItemTipContent } from './ItemTip.jsx';
import { ItemInfo } from './ItemInfo.jsx';
import { useItemInfoLook } from './itemInfoLook.js';
import { itemTintName, itemTintStyle } from '../base/itemTint.js';
import { bankSearchMatches, sortForBank } from './bankSort.js';
import { useEscapeLayer } from '../../utils/escapeLayers.js';
import { pickBankItem, useBankPick, chooseShownEntry, setShownBankEntry } from './bankInspection.js';
import { dropIndexAt } from './bankDropIndex.js';
import { useHeroDrawerCover } from '../dock/heroDrawerCover.js';

/**
 * Bank pane: the guild bank as user-sortable tabs of compact reorderable item lists. Tabs
 * start at 1 and unlock via Guild Hall; each holds 64 kinds; lists pack compact with no slot grid.
 * Tabs reuse the inventory group system (groupOrder/groupDefs/itemOverrides, persisted). An
 * item with no override lives in the FIRST tab. Drag a tile onto a tile to reorder (between two
 * tiles to put it between them), onto a tab
 * to file it there, onto a hero to equip (payload kind 'item'). Search matches ALL tabs. A
 * tile's hover tooltip names the item; a click shows it in the Item drawer (`ItemDrawer`), which
 * opens with the Bank.
 */
export const BankTab = () => {
    const [activeTabId, setActiveTabId] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    // Select mode: multi-select stacks to drag-move between tabs, or to sell at once.
    const [selectMode, setSelectMode] = useState(false);
    const [selectedIds, setSelectedIds] = useState(() => new Set());
    const [confirmingSale, setConfirmingSale] = useState(false);
    // The item last clicked here or in a hero's inventory, kept for the session (`bankInspection.js`);
    // the Item drawer shows it.
    const pick = useBankPick();
    const gridRef = useRef(null);
    const coverPad = useHeroDrawerPad();

    const bank = useGameState(
        state => {
            const inv = state.inventory || {};
            return {
                stocked: Object.entries(inv.items || {})
                    .filter(([, data]) => (data?.quantity || 0) > 0)
                    .map(([id, data]) => ({ id, count: data.quantity })),
                groupOrder: [...(inv.groupOrder || [])],
                orderedByGroup: Object.fromEntries(
                    Object.entries(inv.groupDefs || {}).map(([id, def]) => [id, [...(def.orderedItems || [])]])
                ),
                titles: Object.fromEntries(
                    Object.entries(inv.groupDefs || {}).map(([id, def]) => [id, def.title || id])
                ),
                itemOverrides: { ...(inv.itemOverrides || {}) },
                maxTabs: inv.maxTabs ?? 1,
                maxSlots: inv.maxSlots ?? BANK_STARTING_SLOTS
            };
        },
        [ENGINE_EVENTS.INVENTORY_UPDATED]
    );

    const stocked = useMemo(() => {
        return bank.stocked
            .map(({ id, count }) => {
                const template = getItem(id);
                return template ? { id, count, template } : null;
            })
            .filter(Boolean);
    }, [bank.stocked]);

    const layoutInv = useMemo(() => ({
        groupOrder: bank.groupOrder,
        groupDefs: Object.fromEntries(Object.entries(bank.orderedByGroup).map(([id, orderedItems]) => [id, { orderedItems }])),
        itemOverrides: bank.itemOverrides
    }), [bank.groupOrder, bank.orderedByGroup, bank.itemOverrides]);
    const homeOf = (itemId) => homeTabOf(layoutInv, itemId);

    // Per-tab visual order: manually ordered ids first, then the rest.
    const tabItems = useMemo(() => {
        const byId = Object.fromEntries(stocked.map(e => [e.id, e]));
        const layout = bankTabLayout(layoutInv, stocked.map(e => e.id));
        return Object.fromEntries(Object.entries(layout).map(([gid, ids]) => [gid, ids.map(id => byId[id])]));
    }, [stocked, layoutInv]);

    const tabs = bank.groupOrder.map(id => ({ id, title: bank.titles[id] || 'Tab' }));
    const currentTabId = bank.groupOrder.includes(activeTabId) ? activeTabId : bank.groupOrder[0];

    const activeSearch = (searchQuery || '').trim();
    const searching = activeSearch.length > 0;
    const visible = useMemo(() => {
        return searching
            ? stocked.filter(e => bankSearchMatches(e.template, activeSearch))
            : (tabItems[currentTabId] || []);
    }, [searching, activeSearch, stocked, tabItems, currentTabId]);

    // Manual sorting is only meaningful on the plain tab view.
    const canReorder = !searching;

    /** Drop on a tile: reorder within this tab, unequip hero item, or file + position from another tab. */
    const handleTileDrop = (payload, targetId) => {
        if (payload?.kind !== 'item') return;
        if (payload.fromHeroId != null && payload.fromSlot != null) {
            return unequipOrAnnounce(EquipmentManager, payload.fromHeroId, payload.fromSlot);
        }
        if (payload.itemId === targetId || !canReorder) return;
        const ids = (tabItems[currentTabId] || []).map(x => x.id);
        const targetIndex = ids.indexOf(targetId);
        if (homeOf(payload.itemId) !== currentTabId) {
            return moveOrAnnounce(payload.itemId, currentTabId, targetIndex);
        } else {
            InventoryManager.setGroupOrder(currentTabId, reorderTabIds(ids, payload.itemId, targetId));
        }
    };

    /** Drop between tiles or on empty space: there in this tab (by the pointer), or unequip hero item. */
    const handleListDrop = (payload, { pointer } = {}) => {
        if (payload?.kind !== 'item') return;
        if (payload.fromHeroId != null && payload.fromSlot != null) {
            return unequipOrAnnounce(EquipmentManager, payload.fromHeroId, payload.fromSlot);
        }
        if (!canReorder) return;
        const ids = (tabItems[currentTabId] || []).map(x => x.id).filter(id => id !== payload.itemId);
        const tiles = [...(gridRef.current?.querySelectorAll('[data-bank-item]') || [])]
            .filter(el => el.getAttribute('data-bank-item') !== payload.itemId);
        // The tiles drawn are the tab's order; a mismatch (a redraw in flight) appends, as before.
        const at = tiles.length === ids.length
            ? dropIndexAt(tiles.map(el => el.getBoundingClientRect()), pointer)
            : ids.length;
        if (homeOf(payload.itemId) !== currentTabId) {
            return moveOrAnnounce(payload.itemId, currentTabId, at);
        } else {
            InventoryManager.setGroupOrder(currentTabId, [...ids.slice(0, at), payload.itemId, ...ids.slice(at)]);
        }
    };

    /** Drop on a tab: file the dragged stack — or unequip hero item — there. */
    const handleTabDrop = (tabId, payload) => {
        if (payload?.kind !== 'item') return;
        if (payload.fromHeroId != null && payload.fromSlot != null) {
            return unequipOrAnnounce(EquipmentManager, payload.fromHeroId, payload.fromSlot);
        }
        const ids = payload.selection?.length ? payload.selection : [payload.itemId];
        const refused = ids.filter(id => !InventoryManager.moveItemToGroup(id, tabId));
        if (payload.selection?.length) setSelectedIds(new Set(refused));
        if (refused.length) {
            announceTabFull(refused.length);
            if (refused.length === ids.length) return false;
        }
    };

    /** Put one tab, or every tab, in Bank order; items stay in their tabs. */
    const sortTabs = (tabIds) => {
        for (const gid of tabIds) {
            const ids = (tabItems[gid] || []).map(e => e.id);
            InventoryManager.setGroupOrder(gid, sortForBank(ids, getItem));
        }
    };

    const toggleSelected = useCallback((itemId) => {
        setSelectedIds(prev => {
            const next = new Set(prev);
            if (next.has(itemId)) next.delete(itemId); else next.add(itemId);
            return next;
        });
    }, []);

    const pickInspected = useCallback((itemId) => pickBankItem(itemId), []);
    // The drawer shows the item clicked while the Bank holds it, or picked from a hero, else the open
    // tab's first item.
    const shownEntry = useMemo(
        () => chooseShownEntry(stocked, pick, tabItems[currentTabId]?.[0] || null, getItem),
        [stocked, pick, tabItems, currentTabId]
    );
    const inspectedId = shownEntry?.id ?? null;
    // Before paint, so the drawer opening beside the Bank never shows a stale frame. Kept as the
    // Bank closes, so the drawer slides out still showing it.
    useLayoutEffect(() => { setShownBankEntry(shownEntry); }, [shownEntry]);

    const exitSelectMode = () => {
        setSelectMode(false);
        setSelectedIds(new Set());
        setConfirmingSale(false);
    };

    // Live entries for the current selection (stale ids drop out naturally).
    const selectedEntries = useMemo(
        () => stocked.filter(e => selectedIds.has(e.id)),
        [stocked, selectedIds]
    );
    // Only the Bank's stacks are sold: worn copies stay worn. The popup is the sale's confirm.
    const sellSelected = () => {
        setSelectedIds(new Set());
        setConfirmingSale(false);
    };

    return (
        <div className="h-full min-h-0 flex flex-row">
            <div className="flex-1 flex flex-col min-w-0">
            <div className="shrink-0 flex items-center gap-2 gi-drawer-pad-x py-2 border-b border-gi-border/40 flex-wrap">
                <BankTabStrip
                    tabs={tabs}
                    activeId={currentTabId}
                    onSelect={setActiveTabId}
                    firstItemByTab={Object.fromEntries(bank.groupOrder.map(gid => [gid, tabItems[gid]?.[0]?.template || null]))}
                    onDropToTab={handleTabDrop}
                />
                <Tooltip lines={[selectMode ? 'Exit select mode' : 'Select multiple items to move or sell']}>
                <button
                    onClick={() => (selectMode ? exitSelectMode() : setSelectMode(true))}
                    className={cn(
                        'ui-pixel-edge flex items-center gap-1.5 px-2 py-1 text-(length:--font-size-xs) font-bold uppercase tracking-wide transition-colors cursor-pointer',
                        selectMode
                            ? 'border-[var(--color-ui-white)] bg-white/15 text-gi-text'
                            : 'text-gi-muted hover:text-gi-text'
                    )}
                >
                    <BoxSelect size={11} /> {selectMode ? 'Done' : 'Select'}
                </button>
                </Tooltip>
                <BankSortButton
                    onSortTab={() => sortTabs([currentTabId])}
                    onSortAll={() => sortTabs(bank.groupOrder)}
                />
                {selectMode && (
                    <Tooltip lines={[t('bank.sellSelectedTip')]}>
                    <button
                        data-bank-sell-selected
                        disabled={selectedEntries.length === 0}
                        onClick={() => setConfirmingSale(true)}
                        className="ui-pixel-edge flex items-center gap-1.5 px-2 py-1 text-(length:--font-size-xs) font-bold uppercase tracking-wide transition-colors cursor-pointer text-[var(--color-ui-gold)] hover:text-gi-text disabled:opacity-40 disabled:cursor-default"
                    >
                        {t('bank.sellSelected', { count: selectedEntries.length })}
                    </button>
                    </Tooltip>
                )}
                <BankSearch value={searchQuery} onChange={setSearchQuery} />
                <Tooltip lines={searching
                    ? [t('bank.countSearch', { total: bank.maxSlots })]
                    : [t('bank.countTab', { slots: BANK_TAB_SLOTS }), t('bank.countBank', { used: stocked.length, total: bank.maxSlots })]}>
                <span
                    data-bank-slot-count
                    className={cn(
                        'text-(length:--font-size-xs) font-bold px-1.5 py-0.5 tabular-nums ml-auto',
                        (searching ? stocked.length >= bank.maxSlots : (tabItems[currentTabId]?.length || 0) >= BANK_TAB_SLOTS)
                            ? 'text-gi-danger' : 'text-gi-muted'
                    )}
                >
                    {searching
                        ? `${stocked.length}/${bank.maxSlots}`
                        : `${tabItems[currentTabId]?.length || 0}/${BANK_TAB_SLOTS}`}
                </span>
                </Tooltip>
            </div>

            <SellSelectedPopup
                open={confirmingSale && selectedEntries.length > 0}
                entries={selectedEntries}
                onClose={() => setConfirmingSale(false)}
                onSold={sellSelected}
            />

            {/**
             * No Upkeep toggle: the Upkeep Summary lives on the mat's top bar, so the Bank
             * shows its items only.
             */}
            {/* Compact reorderable list — the list is the "append here" target;
                tiles are reorder targets nested inside it. */}
            <DropTarget
                id={`bank-list-${currentTabId}`}
                surface={DND_SURFACE.DRAWER}
                accepts={p => p.kind === DRAG_KIND.ITEM && (canReorder || p.fromHeroId != null)}
                onDrop={handleListDrop}
                acceptClassName=""
                rejectClassName=""
                // A scrolling list: a tile scrolled out of it is no drop target (`DndKit`).
                data-scroll-list
                data-bank-list
                className="flex-1 overflow-y-auto custom-scrollbar gi-drawer-pad-x py-3"
                // The Hero drawer drawn over the list's foot: room to scroll its last items above it.
                style={coverPad ? { paddingBottom: coverPad } : undefined}
            >
                {searching && (
                    <div className="mb-2 text-(length:--font-size-xs) text-gi-muted italic">Searching all tabs — sorting is paused.</div>
                )}
                {visible.length > 0 ? (
                    <div ref={gridRef} className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-3">
                        {visible.map(entry => (
                            <ItemTile
                                key={entry.id}
                                entry={entry}
                                onPick={selectMode ? toggleSelected : pickInspected}
                                checked={selectMode && selectedIds.has(entry.id)}
                                inspected={!selectMode && entry.id === inspectedId}
                                selectMode={selectMode}
                                selectionIds={selectedIds}
                                canReorder={canReorder}
                                onReorderDrop={handleTileDrop}
                            />
                        ))}
                    </div>
                ) : (
                    <div className="h-full flex flex-col items-center justify-center gap-3 text-gi-muted/40">
                        <Landmark size={32} />
                        <span className="text-xs uppercase tracking-widest font-bold">
                            {stocked.length === 0 ? 'Bank empty' : 'No items here'}
                        </span>
                        {!searching && stocked.length > 0 && (
                            <span className="text-(length:--font-size-xs) normal-case">Drag items onto this tab to file them here.</span>
                        )}
                    </div>
                )}
            </DropTarget>
            </div>
        </div>
    );
};

/** The list's own foot padding (Tailwind's py-3), kept under the last row above the Hero drawer. */
const LIST_PAD_PX = 12;

/**
 * The foot padding the Bank's list needs while the Hero drawer is open over it: what the drawer
 * covers of the list, plus the list's own padding; 0 while it is closed or covers none.
 */
function useHeroDrawerPad() {
    const coverTop = useHeroDrawerCover();
    const [pad, setPad] = useState(0);
    useLayoutEffect(() => {
        const measure = () => {
            const list = document.querySelector('[data-bank-list]');
            const covered = coverTop == null || !list ? 0 : Math.ceil(list.getBoundingClientRect().bottom - coverTop);
            setPad(covered > 0 ? covered + LIST_PAD_PX : 0);
        };
        measure();
        if (coverTop == null) return undefined;
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [coverTop]);
    return pad;
}

/** Say a refused move where it happened: the tab it was dropped on is full. */
function announceTabFull(count) {
    EventBus.publish(UI_EVENTS.UI_SCREEN_CALLOUT, {
        text: count > 1 ? t('bank.tabFullMany', { count }) : t('bank.tabFull', { slots: BANK_TAB_SLOTS })
    });
}

/** File one item in a tab; a full tab says so and the drop counts as a miss (`false`). */
function moveOrAnnounce(itemId, tabId, targetIndex = -1) {
    if (InventoryManager.moveItemToGroup(itemId, tabId, targetIndex)) return true;
    announceTabFull(1);
    return false;
}

/** One banked item — a native drag source (kind 'item') and a reorder drop target.
 *  In select mode a checked tile drags the WHOLE selection (payload.selection).
 *  A click picks it (selects it, or shows it in the Item drawer); a press that moves 8 px is a
 *  drag instead, and dnd-kit swallows the click that ends it (`SENSOR_OPTIONS` in DndKit). */
const ItemTile = ({ entry, onPick, checked = false, inspected = false, selectMode = false, selectionIds = null, canReorder = false, onReorderDrop }) => {
    const drag = useEntityDrag({
        id: `item-src-${entry.id}`,
        kind: DRAG_KIND.ITEM,
        payload: {
            itemId: entry.id,
            ...(selectMode && checked && selectionIds?.size > 1 ? { selection: [...selectionIds] } : {})
        },
        sourceSurface: DND_SURFACE.DRAWER
    });
    const drop = useEntityDrop({
        id: `item-tile-${entry.id}`,
        surface: DND_SURFACE.DRAWER,
        accepts: p => p.kind === DRAG_KIND.ITEM && (p.fromHeroId != null || (canReorder && p.itemId !== entry.id)),
        onDrop: p => onReorderDrop(p, entry.id)
    });
    const nodeRef = useMemo(() => mergeRefs(drag.setNodeRef, drop.setNodeRef), [drag.setNodeRef, drop.setNodeRef]);
    return (
        <ItemTileBody
            entry={entry}
            onPick={onPick}
            checked={checked}
            inspected={inspected}
            selectMode={selectMode}
            cue={drop.valid}
            held={drag.isDragging}
            nodeRef={nodeRef}
            handleProps={drag.handleProps}
            droppableProps={drop.droppableProps}
        />
    );
};

// ⚠️ Apart from its drag hooks on purpose: dnd-kit redraws their holder at every drag start, end
// and change of target; the tile is memoised on what it draws.
const ItemTileBody = memo(function ItemTileBody({ entry, onPick, checked, inspected, selectMode, cue, held, nodeRef, handleProps, droppableProps }) {
    const { template, count } = entry;
    const hint = selectMode ? t(checked ? 'itemTip.clickToDeselect' : 'itemTip.clickToSelect') : t('itemTip.clickToInspect');
    const look = useItemInfoLook();
    return (
        <Tooltip
            title={look ? undefined : template.name}
            maxWidth={300}
            content={look
                ? <ItemInfo item={template} count={count} look={look} />
                : <ItemTipContent item={template} count={count} hint={hint} details={false} />}
        >
        <button
            ref={nodeRef}
            data-bank-item={template.id}
            data-bank-item-inspected={inspected || undefined}
            onClick={() => onPick?.(template.id)}
            {...handleProps}
            {...droppableProps}
            data-item-tint={itemTintName(template)}
            style={itemTintStyle(template)}
            className={cn(
                'ui-item-tile relative flex flex-col items-center justify-center p-3 transition-colors cursor-grab active:cursor-grabbing text-center min-w-0 min-h-0 aspect-square',
                checked && 'border-[var(--color-ui-white)] bg-gi-primary/15',
                inspected && 'border-[var(--color-ui-white)]',
                cue && 'ring-2 ring-gi-primary border-gi-primary',
                held && 'opacity-40'
            )}
        >
            {checked && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-gi-primary text-black flex items-center justify-center">
                    <Check size={11} strokeWidth={3} />
                </span>
            )}
            <ItemIcon item={template} size={64} className="shrink-0" title={null} />
            <span className="text-xs md:leading-[calc(1.25/0.875)] font-bold text-gi-text mt-1.5 tabular-nums">
                {formatCompact(count, 1)}
            </span>
        </button>
        </Tooltip>
    );
});

/**
 * BankTabStrip: the fixed, system-owned bank tabs. Always BANK_TAB_CAP slots; unlocked tabs
 * show the 32px sprite of their first item (or the slot number when empty), locked slots
 * render greyed with a lock. No player create/rename/delete. Tabs accept item drops (single
 * stack or a whole select-mode selection).
 */
const BankTabStrip = ({ tabs, activeId, onSelect, firstItemByTab, onDropToTab }) => {
    return (
        <div className="flex items-center gap-1 flex-wrap">
            {tabs.map((tab, i) => (
                <BankTabButton
                    key={tab.id}
                    tab={tab}
                    index={i}
                    first={firstItemByTab[tab.id]}
                    active={tab.id === activeId}
                    onSelect={onSelect}
                    onDropToTab={onDropToTab}
                />
            ))}
            {Array.from({ length: Math.max(0, BANK_TAB_CAP - tabs.length) }, (_, i) => (
                <Tooltip key={`locked-${i}`} lines={['Locked — unlock more tabs via Guild Hall upgrades']}>
                    <div data-bank-tab-locked className="ui-slot-empty w-10 h-10 flex items-center justify-center text-gi-muted/40 shrink-0">
                        <PixelGlyph name="lock" />
                    </div>
                </Tooltip>
            ))}
        </div>
    );
};

/** One bank tab — item drop target that files the dragged stack/selection here. */
const BankTabButton = ({ tab, index, first, active, onSelect, onDropToTab }) => {
    const drop = useEntityDrop({
        id: `bank-tab-${tab.id}`,
        surface: DND_SURFACE.DRAWER,
        accepts: p => p.kind === DRAG_KIND.ITEM,
        onDrop: p => onDropToTab(tab.id, p)
    });
    return (
        <BankTabButtonBody
            tab={tab}
            index={index}
            first={first}
            active={active}
            onSelect={onSelect}
            cue={drop.valid}
            dropRef={drop.setNodeRef}
            droppableProps={drop.droppableProps}
        />
    );
};

// ⚠️ Apart from its drop hook on purpose: dnd-kit redraws the hook's holder at every drag start,
// end and change of target; the tab is memoised on what it draws.
const BankTabButtonBody = memo(function BankTabButtonBody({ tab, index, first, active, onSelect, cue, dropRef, droppableProps }) {
    return (
        <button
            ref={dropRef}
            onClick={() => onSelect(tab.id)}
            {...droppableProps}
            title={first ? `Tab ${index + 1} — ${first.name}` : `Tab ${index + 1} (empty)`}
            className={cn(
                'ui-slot-empty w-10 h-10 flex items-center justify-center transition-colors shrink-0 cursor-pointer',
                active && 'border-[var(--color-ui-gold)]',
                cue && 'ring-2 ring-gi-primary border-gi-primary'
            )}
        >
            {first
                ? <ItemIcon item={first} size={32} className="pointer-events-none" />
                : <span className="text-(length:--font-size-xs) font-bold text-gi-muted">{index + 1}</span>}
        </button>
    );
});

/**
 * The Bank's Sort button, beside Select: a press opens a small menu asking this tab or the entire
 * Bank. Sorting is type, then tier, then name; the manual order holds until it is pressed.
 */
export const BankSortButton = ({ onSortTab, onSortAll }) => {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    useEscapeLayer(open, () => setOpen(false));
    useEffect(() => {
        if (!open) return undefined;
        const away = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
        document.addEventListener('pointerdown', away, true);
        return () => document.removeEventListener('pointerdown', away, true);
    }, [open]);
    const choose = (fn) => { setOpen(false); fn(); };
    const option = 'block w-full text-left px-2 py-1 whitespace-nowrap text-gi-muted hover:text-gi-text hover:bg-white/10 cursor-pointer';
    return (
        <div ref={box} className="relative">
            <Tooltip lines={[t('bank.sortTip')]}>
            <button
                data-bank-sort
                aria-expanded={open}
                onClick={() => setOpen(o => !o)}
                className={cn(
                    'ui-pixel-edge flex items-center gap-1.5 px-2 py-1 text-(length:--font-size-xs) font-bold uppercase tracking-wide transition-colors cursor-pointer',
                    open ? 'border-[var(--color-ui-white)] bg-white/15 text-gi-text' : 'text-gi-muted hover:text-gi-text'
                )}
            >
                <ArrowDownUp size={11} /> {t('bank.sort')}
            </button>
            </Tooltip>
            {open && (
                <div
                    data-bank-sort-menu
                    role="menu"
                    className="ui-pixel-edge absolute left-0 top-full mt-1 z-50 py-1 bg-gi-base text-(length:--font-size-xs) font-bold uppercase tracking-wide"
                >
                    <button role="menuitem" data-bank-sort-tab className={option} onClick={() => choose(onSortTab)}>{t('bank.sortTab')}</button>
                    <button role="menuitem" data-bank-sort-all className={option} onClick={() => choose(onSortAll)}>{t('bank.sortAll')}</button>
                </div>
            )}
        </div>
    );
};

// ⚠️ Inline, because the unlayered input reset in `styles/main.css` outranks Tailwind classes.
const SEARCH_INPUT_STYLE = { padding: 0, border: 'none', background: 'transparent', fontSize: 'var(--font-size-xs)' };

/** The Bank's search box, in its header: it searches every tab. */
const BankSearch = ({ value, onChange }) => (
    <div className="ui-pixel-edge flex items-center gap-1 px-2 py-1 w-44">
        <input
            data-bank-search
            value={value}
            onChange={e => onChange(e.target.value)}
            placeholder={t('bank.searchPlaceholder')}
            style={SEARCH_INPUT_STYLE}
            className="outline-none text-gi-text w-full min-w-0 leading-normal placeholder:text-gi-muted/60"
        />
        {value ? (
            <button
                onClick={() => onChange('')}
                title={t('bank.clearSearch')}
                aria-label={t('bank.clearSearch')}
                className="text-gi-muted hover:text-gi-text p-0.5 cursor-pointer shrink-0"
            >
                <X size={12} />
            </button>
        ) : null}
    </div>
);

export default BankTab;
