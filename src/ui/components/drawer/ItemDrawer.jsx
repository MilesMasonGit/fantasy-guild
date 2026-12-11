import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ItemInfo } from './ItemInfo.jsx';
import { useHeroDrawerCover } from '../dock/heroDrawerCover.js';
import { DOCK_STRIP_PX } from '../dock/dockHeroView.js';
import { t } from '../../../i18n/index.js';
import { countFull } from '../../../utils/Formatters.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { PixelBook } from '../base/PixelBook.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { SideDrawer } from '../base/SideDrawer.jsx';
import { itemTintName, itemTintStyle } from '../base/itemTint.js';
import { useShownBankEntry, useLoneItemOpen, usePickedItem, closeLoneItem } from './bankInspection.js';
import { useGameState } from '../../hooks/useGameState.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import * as EquipmentManager from '../../../systems/equipment/EquipmentManager.js';
import { unequipOrAnnounce } from '../dock/dockEquip.js';
import { CloseX, PANEL_TITLE_CLASS, PANEL_STRIP_CLASS } from '../base/CloseX.jsx';
import { cn } from '../../utils/cn.js';
import { useClosing, CLOSES, pressedOn } from '../../utils/closing.js';
import { lifetimeOf } from '../../../systems/progression/collectionLog.js';
import { itemKey } from '../../../systems/progression/ledger/engine.js';
import { bankSaleWorth, sellFromBank } from '../../../systems/inventory/Coins.js';
import { applyItemUse } from '../../../systems/inventory/ItemUse.js';
import { InventoryManager } from '../../../systems/inventory/InventoryManager.js';
import { hasUse } from '../../../config/registries/itemUse.js';
import { ItemUseResult } from './ItemUseControl.jsx';
import { ItemAmounts, amountForPreset } from './ItemAmountControl.jsx';
import { KitButton, KIT_BUTTON_TONE } from '../base/KitButton.jsx';
import { lookUpItem } from '../encyclopedia/encyclopediaLink.js';
import { coinsText } from '../base/coinsText.js';

/** Item art is 32 px; the drawer shows it at 4×, a whole multiple, so it can be examined closely. */
export const DRAWER_SPRITE_PX = 128;

/**
 * Presses that keep the drawer open on its own: the drawer itself, and what opens it or shows
 * another item in it (the hero panel and bar, a Token's card), a tooltip, a window over it.
 */
const LONE_KEEPS = '[data-item-drawer], [data-hero-panel], [data-bottom-hero-dock], [data-token-card-popup], [data-tooltip], [data-gi-modal]';
const keepLoneOpen = (e) => pressedOn(e, LONE_KEEPS);

/**
 * The Item drawer: the side drawer (`SideDrawer`) in the Bank's gold, opened and closed with the
 * Bank, where it has no X. A right-click on an item elsewhere (a hero's slot, a card's loot row)
 * opens it on its own, the Bank closed: then it has its X and closes as a small floating thing
 * (Escape, a press outside), and the Bank opening takes it over. With the Bank it shows the item
 * last clicked in the Bank or a hero's inventory this session, else the open tab's first item,
 * else a calm empty line (`bankInspection.js` picks); on its own, the item right-clicked. Top
 * to bottom: the name with the book to its Encyclopedia page, the sprite at 4×, the item-info parts
 * as the Bank's tooltip shows them (`ItemInfo`) and its details, then how many to take (shared by
 * Use and Sell, starting on half the stack), the actions (Use, for an item that has one, and Sell;
 * neither when the Bank holds none) and, last of all, how many the save has ever collected. While a
 * hero's panel is open over it, the foot rises above the panel.
 *
 * The last Use's result stays under the actions while its item is shown, and after a Use that took
 * the whole stack on whatever the drawer shows next, until another item is picked or the Bank closes.
 * @param {{ open: boolean, menuRight?: boolean }} props
 */
export const ItemDrawer = ({ open, menuRight = false }) => {
    const lone = useLoneItemOpen();
    const bankEntry = useShownBankEntry();
    const pick = usePickedItem();
    const loneEntry = useLoneEntry(lone && !open ? pick?.id ?? null : null);
    const alone = lone && !open;
    const entry = alone ? loneEntry : bankEntry;
    const id = entry?.id ?? null;
    // The Bank opening takes the drawer over: it goes on showing the pick, now as the Bank's.
    useEffect(() => {
        if (open && lone) closeLoneItem();
    }, [open, lone]);
    useClosing(alone, closeLoneItem, { kind: CLOSES.SMALL, keepOpen: keepLoneOpen });
    // `movedTo`: the item the drawer moved on to once the Use took the whole stack.
    const [lastUse, setLastUse] = useState(null);
    useEffect(() => {
        if (!open) setLastUse(null);
    }, [open]);
    useEffect(() => {
        setLastUse((use) => {
            if (!use || id === use.itemId) return use;
            if (InventoryManager.hasItem(use.itemId)) return null;
            if (use.movedTo === undefined) return { ...use, movedTo: id };
            return id === use.movedTo ? use : null;
        });
    }, [id]);
    const shownUse = lastUse && (lastUse.itemId === id || lastUse.movedTo === id) ? lastUse : null;
    return (
        <SideDrawer open={open || lone} menuRight={menuRight} backdrop="bank" label={t('bank.drawer.label')} data-item-drawer={entry?.id || ''} data-item-drawer-alone={alone || undefined}>
            {entry
                ? <ItemDrawerBody key={entry.id} entry={entry} lastUse={shownUse} onUsed={setLastUse} onClose={alone ? closeLoneItem : null} wornAt={pick?.id === entry.id ? pick : null} />
                : <ItemDrawerEmpty />}
        </SideDrawer>
    );
};

/** The entry the drawer shows on its own for `id`: the Bank's count, kept current, and the item. */
function useLoneEntry(id) {
    const count = useGameState(
        state => (id ? (state.inventory?.items?.[id]?.quantity ?? 0) : 0),
        [ENGINE_EVENTS.INVENTORY_UPDATED, ENGINE_EVENTS.GAME_RESET],
        null,
        { deps: [id] }
    );
    const template = id ? getItem(id) : null;
    return template ? { id, count, template } : null;
}

/**
 * Whether the hero `wornAt` names still wears `itemId` in that slot, kept current: the drawer's
 * Unequip shows only then.
 */
function useStillWorn(itemId, wornAt) {
    const heroId = wornAt?.heroId ?? null;
    const slot = wornAt?.slot ?? null;
    return useGameState(
        state => {
            if (heroId == null || slot == null) return false;
            const hero = (state.heroes || []).find(h => h.id === heroId);
            return hero?.equipment?.[slot] === itemId;
        },
        [ENGINE_EVENTS.HEROES_UPDATED, ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, ENGINE_EVENTS.GAME_RESET],
        null,
        { deps: [itemId, heroId, slot] }
    );
}

/** The hero's name for the Unequip tip. */
function useHeroName(heroId) {
    return useGameState(
        state => (heroId == null ? '' : (state.heroes || []).find(h => h.id === heroId)?.name || ''),
        [ENGINE_EVENTS.HEROES_UPDATED, ENGINE_EVENTS.GAME_RESET],
        null,
        { deps: [heroId] }
    );
}

/**
 * The drawer's parts for one Bank entry `{ id, count, template }`. `onClose`: the drawer is open
 * on its own and shows its X. `wornAt`: the hero and slot the item was right-clicked in, for the
 * Unequip button while that hero still wears it there.
 */
export const ItemDrawerBody = ({ entry, lastUse = null, onUsed = null, onClose = null, wornAt = null }) => {
    const { template, count } = entry;
    const collected = lifetimeOf(itemKey(entry.id)).collected || 0;
    // The count being confirmed, fixed when Sell was pressed, or null: what is confirmed is what sells.
    const [confirming, setConfirming] = useState(null);
    const usable = hasUse(template);
    const [amount, setAmount] = useState(() => amountForPreset('half', count));
    // The stack shrinks as it is used or sold: the amount follows it down.
    const takeCount = Math.max(1, Math.min(count, amount));
    const use = () => {
        const result = applyItemUse(entry.id, takeCount);
        if (result) onUsed?.(result);
    };
    // Only the Bank's stack is sold: worn copies stay worn, and a carried consumable reads the Bank's count.
    const sell = () => {
        sellFromBank([{ itemId: entry.id, count: confirming }]);
        setConfirming(null);
    };
    const sale = confirming != null ? bankSaleWorth([{ itemId: entry.id, count: confirming }]) : null;
    const sellingAll = sale != null && sale.count >= count;
    // An item picked from a hero the Bank holds none of: nothing here to use or sell.
    const inBank = count > 0;
    const footRef = useRef(null);
    const coverPad = useHeroDrawerPad(footRef);
    // ⚠️ The store hands back its last answer for one draw after `wornAt` changes: read it only
    // while there is a hero and slot to read it for.
    const where = wornAt?.heroId != null && wornAt?.slot != null ? wornAt : null;
    const worn = useStillWorn(entry.id, where) && where != null;
    const heroName = useHeroName(worn ? where.heroId : null);
    const unequip = () => unequipOrAnnounce(EquipmentManager, where.heroId, where.slot);
    return (
        <>
            {/* 1. The name, and the book in the top corner. */}
            <header data-item-drawer-header data-panel-header className={cn('shrink-0 flex items-center gap-2 px-3', PANEL_STRIP_CLASS)}>
                <h3 data-panel-title className={cn('flex-1 min-w-0 m-0 break-words leading-tight', PANEL_TITLE_CLASS)}>{template.name}</h3>
                <button
                    type="button"
                    data-item-drawer-look-up
                    data-tip={t('encyclopedia.lookUp')}
                    aria-label={t('encyclopedia.lookUp')}
                    onClick={() => lookUpItem(entry.id)}
                    className="ui-icon-button shrink-0 w-8 h-8 flex items-center justify-center text-gi-muted hover:text-white cursor-pointer"
                >
                    <PixelBook />
                </button>
                {onClose && <CloseX data-item-drawer-close onClick={onClose} label={t('bank.drawer.close')} />}
            </header>
            {/* The arrow bars are siblings of the list: this column holds all three. */}
            <div className="flex-1 min-h-0 flex flex-col">
                <ArrowScrollList step={60} compact className="flex-1 min-h-0">
                    <div className="flex flex-col items-center gap-2 px-3 py-2 ui-text-body leading-snug">
                        {/* 2. The sprite at 4×, on its kind's tile surface. */}
                        <div
                            data-item-drawer-sprite
                            data-item-tint={itemTintName(template)}
                            style={itemTintStyle(template)}
                            className="ui-item-tile shrink-0 flex items-center justify-center p-2"
                        >
                            <ItemIcon item={template} size={DRAWER_SPRITE_PX} title={null} />
                        </div>
                        {/* 3. The item-info parts (count, what it is, the lines on its use, effect lines) and its details. */}
                        <ItemInfo item={template} count={count} name={false} hover details />
                    </div>
                </ArrowScrollList>
            </div>
            {/* 4. The actions (Use, Sell) and, the drawer's last line, Lifetime Collected. */}
            <footer ref={footRef} className="shrink-0 flex flex-col gap-2 px-3 pt-2 pb-3 border-t border-gi-border/40" style={coverPad ? { marginBottom: coverPad } : undefined}>
                {worn && !sale && (
                    <div className="flex flex-wrap items-center gap-2">
                        <KitButton
                            tone={KIT_BUTTON_TONE.MAIN}
                            onClick={unequip}
                            buttonClassName="py-1 px-3 text-xs"
                            data-tip={t('bank.drawer.unequipTip', { item: template.name, hero: heroName })}
                            data-item-drawer-unequip={where.slot}
                        >
                            {t('bank.drawer.unequip')}
                        </KitButton>
                    </div>
                )}
                {inBank && !sale && <ItemAmounts count={count} amount={takeCount} onAmount={setAmount} />}
                {inBank && <div data-item-drawer-actions className="flex flex-wrap items-center gap-2">
                    {sale ? (
                        <>
                            <p data-item-drawer-sell-confirm className="w-full ui-text-small text-amber-200 leading-snug">
                                {t(sellingAll ? 'bank.drawer.sellConfirmAll' : 'bank.drawer.sellConfirm', {
                                    count: countFull(sale.count), item: template.name, pay: coinsText(sale.coins)
                                })}
                                {sellingAll && <> {t('bank.sellNote')}</>}
                            </p>
                            <KitButton tone={KIT_BUTTON_TONE.MAIN} onClick={sell} buttonClassName="py-1 px-3 text-xs" data-item-drawer-sell-yes>
                                {t('common.confirm')}
                            </KitButton>
                            <KitButton tone={KIT_BUTTON_TONE.PLAIN} onClick={() => setConfirming(null)} buttonClassName="py-1 px-3 text-xs" data-item-drawer-sell-no>
                                {t('common.cancel')}
                            </KitButton>
                        </>
                    ) : (
                        <>
                            {usable && (
                                <KitButton
                                    tone={KIT_BUTTON_TONE.MAIN}
                                    onClick={use}
                                    buttonClassName="py-1 px-3 text-xs"
                                    data-tip={t('bank.drawer.useTip', { count: countFull(takeCount), item: template.name })}
                                    data-item-drawer-use
                                >
                                    {t('bank.drawer.use', { count: countFull(takeCount) })}
                                </KitButton>
                            )}
                            <KitButton
                                tone={KIT_BUTTON_TONE.MAIN}
                                onClick={() => setConfirming(takeCount)}
                                buttonClassName="py-1 px-3 text-xs"
                                data-tip={t('bank.drawer.sellTip', { count: countFull(takeCount), item: template.name })}
                                data-item-drawer-sell
                            >
                                {t('bank.drawer.sell', { count: countFull(takeCount) })}
                            </KitButton>
                        </>
                    )}
                </div>}
                {lastUse && !sale && <ItemUseResult result={lastUse} />}
                <div data-item-drawer-collected className="ui-text-small text-gi-muted tabular-nums">
                    {t('bank.drawer.collected', { count: countFull(collected) })}
                </div>
            </footer>
        </>
    );
};

/**
 * What the open Hero drawer covers of this drawer's foot, in px, 0 while it is closed or covers
 * none: the foot rises above it, so Use, Sell and Lifetime Collected stay in sight.
 */
function useHeroDrawerPad(footRef) {
    const coverTop = useHeroDrawerCover();
    const [pad, setPad] = useState(0);
    useLayoutEffect(() => {
        const measure = () => {
            const aside = footRef.current?.closest('[data-side-drawer]');
            const covered = coverTop == null || !aside
                ? 0
                : Math.ceil(aside.getBoundingClientRect().bottom - DOCK_STRIP_PX - coverTop);
            setPad(covered > 0 ? covered : 0);
        };
        measure();
        if (coverTop == null) return undefined;
        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, [coverTop, footRef]);
    return pad;
}

const ItemDrawerEmpty = () => (
    <div data-item-drawer-empty className="flex-1 flex flex-col items-center justify-center gap-2 px-4 text-center">
        <span className="ui-text-body font-bold text-gi-muted">{t('bank.drawer.empty')}</span>
        <span className="ui-text-small text-gi-muted/70">{t('bank.drawer.emptyHint')}</span>
    </div>
);

export default ItemDrawer;
