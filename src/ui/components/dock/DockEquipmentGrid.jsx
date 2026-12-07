import { memo, useMemo, useState, useEffect } from 'react';
import { cn } from '../../utils/cn.js';
import { useGameState } from '../../hooks/useGameState.js';
import * as EquipmentManager from '../../../systems/equipment/EquipmentManager.js';
import { useEntityDrag, useEntityDrop, mergeRefs } from '../../dnd/DndKit.jsx';
import { DRAG_KIND, DND_SURFACE } from '../../dnd/dragConstants.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { itemTipProps } from '../base/Tooltip.jsx';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { SLOT_ORDER, categoryOfItem, getCategoryInfo, CATEGORY_KINDS } from '../../../config/registries/equipmentConstants.js';
import { formatCompact } from '../../../utils/Formatters.js';
import { EventBus, UI_LISTENER } from '../../../systems/core/EventBus.js';
import { equipOrAnnounce, unequipOrAnnounce } from './dockEquip.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import { doseLeftOf } from '../../../systems/hero/ConsumptionSystem.js';
import { slotDoseTip } from './slotDoseTip.js';
import { slotIconOf } from '../base/slotIcons.js';
import { itemTintStyle } from '../base/itemTint.js';
import { EffectChip } from '../board/EffectBadges.jsx';
import { onPoll } from '../board/frameClock.js';
import { carriedPreservation } from '../../../systems/board/EffectBreakdown.js';
import { meetsGearRequirements } from '../../../config/registries/weaponStyles.js';
import { toolOf } from '../../../config/registries/toolKinds.js';
import { needsLine } from '../drawer/ItemTip.jsx';
import { inspectFromHero, inspectItem } from '../drawer/bankInspection.js';
import { t } from '../../../i18n/index.js';

/**
 * Whether a worn item lends nothing for want of a level it asks for (a requirement authored after it
 * was put on). ⚠️ Not a tool: the tool gate never asks for a level, so a tool still works.
 */
function wornBelowLevel(itemId, hero) {
    const item = itemId ? getItem(itemId) : null;
    return !!item && !toolOf(item) && !meetsGearRequirements(item, hero);
}

/** How often a slot's Preservation badge looks again: a building placed or a hero arriving changes it. */
const BADGE_REFRESH_MS = 1000;

/** The Preservation badge of a carried item (`carriedPreservation`), or null; redrawn only when it changes. */
function useCarriedBadge(heroId, itemId) {
    const [badge, setBadge] = useState(() => (itemId ? carriedPreservation(heroId, itemId) : null));
    useEffect(() => {
        if (!itemId) {
            setBadge(null);
            return undefined;
        }
        const look = () => {
            const next = carriedPreservation(heroId, itemId);
            setBadge(prev => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
        };
        look();
        return onPoll(look, BADGE_REFRESH_MS);
    }, [heroId, itemId]);
    return badge;
}

/** How long a slot keeps its shine layer after an item lands: the sweep plus a little slack. */
export const EQUIP_SHINE_MS = 400;

/**
 * DockEquipmentGrid: the pinned card's loadout grid: NINE flexible slots in 3 rows of 3, as
 * 64px item sprites. Gear and consumables share the grid, and any item may sit in any slot.
 * Supports drag-to-equip directly onto any slot; drag to another slot (moves or swaps), another
 * hero or the Bank; dragged off the panel and let go where nothing takes it, the item comes off
 * into the Bank. A right-click shows the item in the Item drawer (the Bank's, or the drawer on
 * its own with the Bank closed), where its Unequip button takes it off; with the drawer open a
 * click shows it there too.
 */
export const DockEquipmentGrid = ({ heroId }) => {
    // The slot an item just landed in, and a count so a second landing in the same slot plays again.
    const [shine, setShine] = useState(null);

    useEffect(() => {
        // EventBus ignores a handler's return value, so the shine timers are cleared here.
        const timers = new Set();
        let count = 0;
        const handleEquipped = (data) => {
            if ((data?.action === 'equip' || data?.action === 'move') && data?.heroId === heroId && data?.slot != null) {
                count += 1;
                const mine = count;
                setShine({ slot: data.slot, n: mine });
                const timer = setTimeout(() => {
                    timers.delete(timer);
                    setShine(prev => (prev?.n === mine ? null : prev));
                }, EQUIP_SHINE_MS);
                timers.add(timer);
            }
        };

        const unsubscribe = EventBus.subscribe(ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, handleEquipped, UI_LISTENER);
        // A shine cut short ends now, so a switch to another hero does not inherit it.
        return () => {
            unsubscribe();
            timers.forEach(clearTimeout);
            if (timers.size > 0) setShine(null);
        };
    }, [heroId]);

    // Flat projection of the grid (see the useGameState selector contract): returning
    // `hero.equipment` itself would share the live object and this would silently stop
    // updating. Bank quantity rides along in the same signature (rather than a second
    // useGameState call) so a slot's badge updates the moment a Consumable/Food/Drink is spent
    // from the bank. That is a supply-chain mechanic (ConsumptionSystem.js), not a hero stat,
    // so it lives in `inventory`, not on the equipped item itself.
    const gridState = useGameState(
        state => {
            const hero = (state.heroes || []).find(h => h.id === heroId);
            if (!hero) return null;
            const grid = SLOT_ORDER.map(slot => hero.equipment?.[slot] || null);
            const ids = grid.map(id => id || '').join('|');
            const qty = grid.map(id => (id ? (state.inventory?.items?.[id]?.quantity ?? 0) : '')).join('|');
            const unmet = grid.map(id => (wornBelowLevel(id, hero) ? '1' : '')).join('|');
            const left = grid.map(id => {
                const dose = id ? doseLeftOf(hero, id) : null;
                return dose ? `${dose.count}${dose.unit === 'fight' ? 'f' : 'c'}` : '';
            }).join('|');
            return `${ids}::${qty}::${unmet}::${left}`;
        },
        [
            ENGINE_EVENTS.HEROES_UPDATED, ENGINE_EVENTS.HERO_EQUIPMENT_CHANGED, ENGINE_EVENTS.INVENTORY_UPDATED, ENGINE_EVENTS.GAME_RESET,
            // A dose is counted as its hero's cycle or fight starts.
            BOARD_EVENTS.CYCLE_START, BOARD_EVENTS.COMBAT_ENGAGED
        ],
        (payload, event) => (event === BOARD_EVENTS.CYCLE_START || event === BOARD_EVENTS.COMBAT_ENGAGED ? payload?.heroId === heroId : true),
        { deps: [heroId] }
    );

    if (gridState === null) return null;
    const [idsPart, qtyPart, unmetPart, leftPart] = gridState.split('::');
    const itemIds = idsPart.split('|').map(id => (id === '' ? null : id));
    const quantities = qtyPart.split('|').map(q => (q === '' ? null : Number(q)));
    const unmet = unmetPart.split('|').map(u => u === '1');
    const left = leftPart.split('|').map(l => (l ? { count: Number(l.slice(0, -1)), unit: l.endsWith('f') ? 'fight' : 'cycle' } : null));

    return (
        <div className="grid grid-cols-[repeat(3,minmax(0,70px))] gap-1">
            {SLOT_ORDER.map((slot, i) => (
                <EquipSlotCell
                    key={slot}
                    heroId={heroId}
                    slot={slot}
                    itemId={itemIds[i]}
                    quantity={quantities[i]}
                    unmet={unmet[i]}
                    doseLeft={left[i]}
                    shineKey={shine?.slot === slot ? shine.n : null}
                />
            ))}
        </div>
    );
};

/**
 * Let go where nothing took it: off the hero panel the item comes off into the Bank and the ghost
 * vanishes where it was let go; over the panel (its own slot, a gap) it springs back.
 */
export function slotDragMiss(payload, { pointer } = {}) {
    if (!pointer || typeof document === 'undefined') return null;
    const under = typeof document.elementFromPoint === 'function' ? document.elementFromPoint(pointer.x, pointer.y) : null;
    if (under?.closest?.('[data-hero-panel]')) return null;
    if (!unequipOrAnnounce(EquipmentManager, payload.fromHeroId, payload.fromSlot)) return null;
    return { x: pointer.x, y: pointer.y };
}

/** One slot: right-click to inspect, drag to another slot, another hero, the Bank or off the panel, drop to equip. */
const EquipSlotCell = ({ heroId, slot, itemId, quantity, unmet = false, doseLeft = null, shineKey = null }) => {
    const drag = useEntityDrag({
        id: `dock-equip-${heroId}-${slot}`,
        kind: DRAG_KIND.ITEM,
        payload: { itemId, fromHeroId: heroId, fromSlot: slot, onMiss: slotDragMiss },
        sourceSurface: DND_SURFACE.DRAWER,
        disabled: !itemId
    });

    const dropId = `dock-slot-drop-${heroId}-${slot}`;
    const drop = useEntityDrop({
        id: dropId,
        surface: DND_SURFACE.DRAWER,
        accepts: p => p.kind === DRAG_KIND.ITEM && !(p.fromHeroId === heroId && p.fromSlot === slot),
        onDrop: (p) => {
            if (p.itemId) return equipOrAnnounce(EquipmentManager, heroId, p.itemId, slot, p);
        }
    });
    const nodeRef = useMemo(() => mergeRefs(drag.setNodeRef, drop.setNodeRef), [drag.setNodeRef, drop.setNodeRef]);

    return (
        <EquipSlotBody
            heroId={heroId}
            slot={slot}
            itemId={itemId}
            quantity={quantity}
            unmet={unmet}
            doseCount={doseLeft?.count ?? 0}
            doseUnit={doseLeft?.unit ?? null}
            shineKey={shineKey}
            cue={drop.valid}
            held={drag.isDragging}
            nodeRef={nodeRef}
            handleProps={drag.handleProps}
            droppableProps={drop.droppableProps}
        />
    );
};

// ⚠️ Apart from its drag hooks on purpose: dnd-kit redraws their holder at every drag start, end
// and change of target; the slot is memoised on what it draws.
const EquipSlotBody = memo(function EquipSlotBody({ heroId, slot, itemId, quantity, unmet, doseCount, doseUnit, shineKey, cue, held, nodeRef, handleProps, droppableProps }) {
    const item = itemId ? getItem(itemId) : null;
    // ⚠️ An id with no item was deleted in the CMS after the save was written. The slot names it
    // rather than looking empty, since it still takes a slot until the player clears it.
    const missing = !!itemId && !item;
    const category = itemId ? categoryOfItem(itemId) : null;
    const info = getCategoryInfo(category);
    const showQuantity = item && info.kind && info.kind !== CATEGORY_KINDS.GEAR;
    const badge = useCarriedBadge(heroId, itemId);

    return (
        <div
            ref={nodeRef}
            data-equip-slot={slot}
            // With the Item drawer open, a click shows the item there; a drag swallows its click.
            onClick={item ? () => inspectFromHero(itemId, { heroId, slot }) : undefined}
            // A right-click always shows the item in its drawer, the Bank open or not. An item gone
            // from the game has nothing to show: its right-click clears the slot, as its tip says.
            onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                if (item) inspectItem(itemId, { heroId, slot });
                else if (missing) unequipOrAnnounce(EquipmentManager, heroId, slot);
            }}
            // The item's full tooltip, with what this slot adds under it: unmet needs, or the dose left.
            {...(missing ? { 'data-tip': t('equipment.missing', { item: itemId }) }
                : item ? itemTipProps(itemId, unmet ? t('equipment.unmet', { item: item.name, needs: needsLine(item) })
                    : doseCount ? slotDoseTip(item.name, { count: doseCount, unit: doseUnit }) : null)
                    : {})}
            style={item ? itemTintStyle(item) : undefined}
            className={cn(
                'relative aspect-square flex items-center justify-center overflow-visible transition-colors select-none',
                item
                    ? 'ui-item-tile cursor-grab active:cursor-grabbing'
                    : 'ui-slot-empty',
                cue && 'ring-2 ring-emerald-400 border-emerald-400 bg-emerald-950/40',
                held && 'opacity-40'
            )}
            {...handleProps}
            {...droppableProps}
        >
            {item ? (
                <span
                    style={{ imageRendering: 'pixelated' }}
                    data-equip-unmet={unmet ? '' : undefined}
                    className={cn('ui-loadout-item flex items-center justify-center pointer-events-none', unmet && 'gi-grey-off')}
                >
                    <ItemIcon item={item} size={64} title={null} />
                </span>
            ) : missing ? (
                <span data-equip-missing className="px-1 text-center ui-text-small font-semibold leading-tight break-all text-gi-danger pointer-events-none">
                    {itemId}
                </span>
            ) : (
                <span className="text-sm opacity-20 text-gi-muted pointer-events-none">+</span>
            )}
            {/* An item just landed: the button shine passes over the slot once. */}
            {shineKey != null && <span key={shineKey} data-equip-shine className="ui-shine ui-shine-once" />}
            {category && (
                <SlotMark category={category} />
            )}
            {badge && (
                <span className="absolute top-0.5 left-0.5" data-slot-badge>
                    <EffectChip badge={badge} small />
                </span>
            )}
            {showQuantity && (
                <span className={cn(
                    'absolute -bottom-1 -left-1 min-w-[18px] h-[18px] px-1 pointer-events-none',
                    'bg-gi-label-bg text-gi-label-text border-2 border-black',
                    'ui-text-body font-bold leading-none tabular-nums flex items-center justify-center',
                    quantity === 0 && 'bg-gi-danger text-white'
                )}>
                    {formatCompact(quantity, 1)}
                </span>
            )}
        </div>
    );
});

/** A filled slot's kind mark in its corner (Lucide, the icon rule's gear slot icons). */
function SlotMark({ category }) {
    const Icon = slotIconOf(category);
    return (
        <Icon
            size={16}
            strokeWidth={2.5}
            data-slot-kind={category}
            aria-hidden="true"
            className="absolute bottom-0.5 right-0.5 pointer-events-none text-white/80"
            style={{ filter: 'drop-shadow(2px 2px 0 #000)' }}
        />
    );
}
