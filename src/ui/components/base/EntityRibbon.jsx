import { cn } from '../../utils/cn.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { getTokenType, tokenName } from '../../../config/registries/tokenRegistry.js';
import { ItemIcon } from './ItemIcon.jsx';
import { TokenSprite, TOKEN_SURFACE } from './TokenSprite.jsx';
import { countShort, countFull, copiesText, haveNeedText, chanceText } from '../../../utils/Formatters.js';
import { Sparkles } from 'lucide-react';
import { PixelGlyph } from './PixelGlyph.jsx';
import { itemTipProps } from './Tooltip.jsx';

/**
 * EntityRibbon: standard minimalist ribbon row for items, tokens and loot.
 * Distinct from the square badges used in inventory (which represent owned assets): this row
 * view represents what the player *needs*, what a station *outputs*, what a Token *costs*, or
 * what a loot table *drops*.
 * Layout: [ Sprite (32px, scales to 64px on hover overflowing) | Name + Subtitle | Quantity /
 * Chance (crossfades on hover) ]
 * `amount` shows a count abbreviated (`+5.9k`, after `sign`) that crossfades to the exact number
 * (`+5,900`) on hover, coloured by `countClassName` when given; `countText` shows its text as
 * given. `icon` replaces the sprite (a skill's icon). `badge` stands just before the count (a
 * small mark). `wrap` lets a long name run onto a second line instead of being cut off (a narrow
 * card); the subtitle is always cut off, with the full text in the hover tip (`title`).
 * An item's row hovers with the item's full tooltip (`itemTipProps`), `title` (a line or lines) as its note under it;
 * with `fullItemTip` false it hovers with `title` alone, as any other row.
 * Other props (data attributes, `style`) go on the bar.
 */
export const EntityRibbon = ({
    kind,
    id,
    refId,
    itemId,
    typeId,
    name,
    quantity,
    minQty,
    maxQty,
    chance,
    interval,
    subtitle,
    have,
    required,
    isDiscovered = true,
    // Optional game tooltip on hover (`data-tip`). Defaults to the entity's name (a long one is
    // cut off); pass a sentence when the row needs explaining rather than naming, or `null` for none.
    // On an item's row the item's full tooltip shows instead, with a sentence here as its note.
    title,
    size = 'md',
    onClick,
    onInspect,
    amount,
    sign = '×',
    countText,
    countClassName,
    icon,
    badge,
    wrap = false,
    fullItemTip = true,
    className,
    ...rest
}) => {
    const rawId = id || refId || itemId || typeId;

    let resolvedKind = kind;
    if (!resolvedKind) {
        // No `gold` kind: gold is retired and `item_coins` is an ordinary item now.
        if (rawId === 'xp') {
            resolvedKind = 'xp';
        } else if (rawId && getTokenType(rawId)) {
            resolvedKind = 'token';
        } else {
            // ⚠️ There is no `enemy` branch here: enemies are Tokens, so an enemy id resolves
            // on the `token` branch above, which is why that branch is checked first.
            resolvedKind = 'item';
        }
    }

    const itemDef = resolvedKind === 'item' && rawId ? getItem(rawId) : null;
    const tokenDef = resolvedKind === 'token' && rawId ? getTokenType(rawId) : null;

    let displayName = name;
    if (!displayName) {
        if (!isDiscovered) {
            displayName = '???';
        } else if (resolvedKind === 'xp') {
            displayName = 'Experience';
        } else if (resolvedKind === 'token') {
            displayName = tokenDef ? tokenName(rawId) : rawId;

        } else {
            displayName = itemDef?.name || rawId || 'Unknown';
        }
    }

    let qtyDisplay = null;
    if (have !== undefined && required !== undefined) {
        qtyDisplay = haveNeedText(have, required);
    } else if (minQty !== undefined && maxQty !== undefined) {
        qtyDisplay = minQty === maxQty ? `×${minQty}` : `×${minQty}–${maxQty}`;
    } else if (quantity !== undefined && quantity !== null) {
        if (typeof quantity === 'number') {
            qtyDisplay = copiesText(quantity, true);
        } else {
            qtyDisplay = String(quantity).startsWith('×') || String(quantity).startsWith('x') || String(quantity).startsWith('+')
                ? quantity
                : `×${quantity}`;
        }
    }

    const subLabel = interval || subtitle || (!isDiscovered ? 'Undiscovered' : null);

    const isRequirement = have !== undefined && required !== undefined;
    const isShort = isRequirement && have < required;

    const handleClick = (e) => {
        if (onInspect) {
            e.stopPropagation();
            onInspect(resolvedKind, rawId);
        } else if (onClick) {
            onClick(e);
        }
    };

    const isInteractive = Boolean(onClick || onInspect);

    const itemTip = itemDef && isDiscovered && !icon && fullItemTip ? itemTipProps(itemDef.id, typeof title === 'string' || Array.isArray(title) ? title : null) : null;
    const tip = itemTip || { 'data-tip': title === null ? undefined : (title || displayName || undefined) };

    // Always enable the hover chance transition if chance is provided (even for 100% /
    // guaranteed drops).
    const hasHoverChance = chance !== undefined && chance !== null && qtyDisplay !== null;
    const hasAmount = typeof amount === 'number' && Number.isFinite(amount);

    // xs is the top bar's compact bar: no count column at all when there is no count.
    const compact = size === 'xs';
    const hasCount = hasAmount || countText != null || qtyDisplay !== null || (chance !== undefined && chance !== null);

    // Size configs: 32px sprites in a 32px box, but for xs.
    const sizeConfig = {
        // The mat's top bar: a 32 px sprite and title text.
        xs: {
            box: 'w-8 h-8',
            iconSize: 32,
            text: 'ui-text-title',
            sub: 'ui-text-body',
            pad: 'px-2 py-1 gap-2'
        },
        sm: {
            box: 'w-8 h-8',
            iconSize: 32,
            text: 'text-xs',
            sub: 'text-(length:--font-size-xs)',
            pad: 'p-1.5 gap-2.5'
        },
        md: {
            box: 'w-8 h-8',
            iconSize: 32,
            text: 'text-xs md:leading-[calc(1.25/0.875)]',
            sub: 'text-(length:--font-size-xs)',
            pad: 'p-2 gap-2.5'
        },
        lg: {
            box: 'w-8 h-8',
            iconSize: 32,
            text: 'text-sm font-bold',
            sub: 'text-xs',
            pad: 'p-2.5 gap-3'
        }
    }[size] || {
        box: 'w-8 h-8',
        iconSize: 32,
        text: 'text-xs md:leading-[calc(1.25/0.875)]',
        sub: 'text-(length:--font-size-xs)',
        pad: 'p-2 gap-2.5'
    };

    return (
        <div
            data-item-bar
            {...rest}
            onClick={isInteractive ? handleClick : undefined}
            className={cn(
                'group relative flex items-center rounded-lg border transition-all select-none overflow-visible hover:z-30',
                sizeConfig.pad,
                isShort
                    ? 'bg-[#221316] border-gi-danger/40'
                    : 'bg-[#181412] border-white/10 hover:border-white/25',
                isInteractive && 'cursor-pointer hover:bg-[#201b18] active:scale-[0.99]',
                className
            )}
            {...tip}
        >
            {/**
             * Sprite Box: 32px base, smoothly scales to 64px (scale-[2]) overflowing the
             * container on hover.
             */}
            <div
                className={cn(
                    sizeConfig.box,
                    'relative rounded-md bg-black border border-white/10 flex items-center justify-center shrink-0 group-hover:border-white/25 transition-colors overflow-visible z-10'
                )}
            >
                <div data-item-bar-sprite className={cn(sizeConfig.box, 'relative flex items-center justify-center transition-transform duration-200 ease-out group-hover:scale-[2] group-hover:z-50 pointer-events-none origin-center')}>
                    {icon ?? (!isDiscovered ? (
                        <PixelGlyph name="unknown" data-item-unknown className="text-gi-muted/60" />
                    ) : resolvedKind === 'xp' ? (
                        <Sparkles size={20} className="text-amber-400" />
                    ) : resolvedKind === 'token' ? (
                        <TokenSprite
                            typeId={rawId}
                            surface={TOKEN_SURFACE.CATALOGUE}
                            alt={displayName}
                        />
                    ) : (
                        <ItemIcon
                            item={itemDef || rawId}
                            size={sizeConfig.iconSize}
                            isDiscovered={isDiscovered}
                            title={null}
                        />
                    ))}
                </div>
            </div>

            <div className="flex-1 min-w-0 flex flex-col justify-center">
                <span
                    data-item-bar-name
                    className={cn(
                        sizeConfig.text,
                        'font-bold leading-tight transition-colors group-hover:text-white',
                        wrap ? 'break-words' : 'truncate',
                        !isDiscovered ? 'text-gi-muted/60 italic' : 'text-gi-text'
                    )}
                >
                    {displayName}
                </span>
                {subLabel && (
                    // ⚠️ The subtitle never wraps, even with `wrap`: a second line makes the row taller than its neighbours.
                    <span className={cn(sizeConfig.sub, 'text-gi-muted truncate leading-tight mt-0.5')}>
                        {subLabel}
                    </span>
                )}
            </div>

            {badge}

            {(!compact || hasCount) && (
            <div className={cn('relative flex flex-col items-end justify-center shrink-0 tabular-nums', !compact && 'min-w-[3.5rem]')}>
                {hasAmount ? (
                    // Both counts share one grid cell, so the column is as wide as the longer one.
                    <div className="grid justify-items-end">
                        <span
                            data-item-bar-count
                            className={cn(sizeConfig.text, 'col-start-1 row-start-1 font-bold tracking-tight transition-all duration-200 group-hover:opacity-0 group-hover:-translate-y-1', countClassName || 'text-gi-text')}
                        >
                            {sign}{countShort(amount)}
                        </span>
                        <span
                            data-item-bar-count-exact
                            className={cn(sizeConfig.text, 'col-start-1 row-start-1 font-bold tracking-tight opacity-0 translate-y-1 transition-all duration-200 group-hover:opacity-100 group-hover:translate-y-0', countClassName || 'text-white')}
                        >
                            {sign}{countFull(Math.round(amount))}
                        </span>
                    </div>
                ) : countText != null ? (
                    <span data-item-bar-count className={cn(sizeConfig.text, 'font-bold tracking-tight text-gi-text whitespace-nowrap')}>
                        {countText}
                    </span>
                ) : hasHoverChance ? (
                    <div className="relative flex items-center justify-end w-full">
                        <span
                            className={cn(
                                sizeConfig.text,
                                'font-bold tracking-tight transition-all duration-200 group-hover:opacity-0 group-hover:-translate-y-1',
                                isShort ? 'text-gi-danger font-semibold' : 'text-gi-text'
                            )}
                        >
                            {qtyDisplay}
                        </span>

                        <span
                            className={cn(
                                sizeConfig.text,
                                'absolute inset-0 flex items-center justify-end font-bold tracking-wider text-gi-primary transition-all duration-200 opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                            )}
                        >
                            {typeof chance === 'number' ? chanceText(chance) : chance}
                        </span>
                    </div>
                ) : (
                    <>
                        {qtyDisplay && (
                            <span
                                className={cn(
                                    sizeConfig.text,
                                    'font-bold tracking-tight',
                                    isShort ? 'text-gi-danger font-semibold' : 'text-gi-text'
                                )}
                            >
                                {qtyDisplay}
                            </span>
                        )}
                        {chance !== undefined && chance !== null && (
                            <span
                                className={cn(
                                    sizeConfig.sub,
                                    'font-bold uppercase tracking-wider text-gi-primary'
                                )}
                            >
                                {typeof chance === 'number' ? chanceText(chance) : chance}
                            </span>
                        )}
                    </>
                )}
            </div>
            )}
        </div>
    );
};
