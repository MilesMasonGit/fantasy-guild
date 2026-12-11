import { t } from '../../../i18n/index.js';
import { CELL_STATE } from '../../../systems/world/frontier.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { SKILLS } from '../../../config/registries/skillRegistry.js';
import { countFull, countShort } from '../../../utils/Formatters.js';
import { cn } from '../../utils/cn.js';
import { ItemCostLine, SkillNeedLine } from '../base/CostLine.jsx';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { useSpriteFxVersion, outlineLayer, layerStyle } from '../../utils/spriteFx.js';
import { FLOOR_ITEM_PX } from '../../utils/lootFlight.js';
import { coinsText } from '../base/coinsText.js';
import { COIN_ITEM_ID } from '../../../config/registries/coinCosts.js';

const skillName = (id) => SKILLS[id]?.name || (id ? id.charAt(0).toUpperCase() + id.slice(1) : '');
const itemName = (id) => getItem(id)?.name || id;

/** What a cell's price lacks, as words for the disabled Settle: "Short of 3 Copper Ore, Mining 5". */
export function shortWords(price) {
    const parts = [
        ...price.items.filter(r => r.short).map(r => `${countFull(r.need - r.have)} ${itemName(r.itemId)}`),
        ...price.skills.filter(r => r.short).map(r => `${skillName(r.skill)} ${r.need}`),
        ...(price.coins?.short ? [coinsText(price.coins.need - price.coins.have)] : [])
    ];
    return parts.length ? t('worldMap.short', { what: parts.join(', ') }) : null;
}

/** Why a cell's ring cannot be settled yet, as words naming its Guild Hall star, or null when it can. */
export function lockWords(lock) {
    if (!lock?.stars?.length) return null;
    return t('worldMap.ringLocked', { star: lock.stars.map(s => s.name).join(' or ') });
}

/** The items a price names that the game no longer has, said once under the price; null with none. */
const DroppedNote = ({ price, className }) => {
    if (!price.dropped?.length) return null;
    return <div data-world-price-dropped className={cn('text-white/55', className)}>{t('worldMap.dropped', { what: price.dropped.join(', ') })}</div>;
};

/** Whether a price asks nothing at all. */
const asksNothing = (price) => !price.items.length && !price.skills.length && !price.coins;

const PriceRowList = ({ price }) => {
    if (asksNothing(price)) return <div className="font-pixel ui-text-body text-white/60">{t('worldMap.nothingAsked')}</div>;
    return (
        <div className="flex flex-col gap-1">
            {price.items.map(r => <ItemCostLine key={r.itemId} itemId={r.itemId} need={r.need} have={r.have} data-world-price-item={r.itemId} />)}
            {price.skills.map(r => <SkillNeedLine key={r.skill} skillId={r.skill} need={r.need} best={r.have} data-world-price-skill={r.skill} />)}
            {price.coins && <ItemCostLine itemId={COIN_ITEM_ID} need={price.coins.need} have={price.coins.have} data-world-price-coins />}
        </div>
    );
};

/** The price as the shared cost lines, the drawer's. */
export const PriceRows = ({ price }) => (
    <>
        <PriceRowList price={price} />
        <DroppedNote price={price} className="font-pixel ui-text-small" />
    </>
);

/** Every sprite in the hover is as big as loot lying on the mat at its natural size. */
const TIP_PX = FLOOR_ITEM_PX;

/** The outline's stand-in for art the outline generator has not drawn (`spriteFx.js`). */
const FALLBACK_RING = { work: 'var(--color-gi-success)', alert: 'rgb(239, 68, 68)', hover: '#ffffff' };

const itemSrc = (id) => resolveSpritePath(getItem(id));

/**
 * One sprite in the hover, with no name: outlined `outline` (`spriteFx` kinds: `work` green,
 * `alert` red, `hover` white), or none; `amount`, when given, stands in white at its foot, where a
 * loot pile on the mat shows its count.
 */
const TipSprite = ({ id, src, outline = null, amount }) => {
    useSpriteFxVersion();
    const ring = outline && src ? outlineLayer(src, TIP_PX, outline) : null;
    const fallback = outline && !ring ? FALLBACK_RING[outline] : null;
    return (
        <span
            data-world-tip-sprite={id}
            data-world-tip-outline={outline || undefined}
            className="relative inline-block shrink-0"
            style={{ width: TIP_PX, height: TIP_PX, outline: fallback ? `2px solid ${fallback}` : undefined }}
        >
            {ring && <span aria-hidden="true" style={layerStyle(ring.url, -ring.pad, -ring.pad, TIP_PX + 2 * ring.pad, TIP_PX + 2 * ring.pad)} />}
            {src && (
                <img src={src} alt="" draggable={false} className="absolute left-0 top-0 select-none" style={{ width: TIP_PX, height: TIP_PX, maxWidth: 'none', imageRendering: 'pixelated' }} />
            )}
            {amount !== undefined && (
                <span data-world-tip-amount className="absolute -bottom-1 -right-1 ui-text-body ui-text-outline-2 font-bold leading-none tabular-nums text-white">
                    {countShort(amount)}
                </span>
            )}
        </span>
    );
};

/** One section of the hover: a small heading over its rows or sprites; nothing when it has none. */
const TipSection = ({ kind, heading, column = false, children }) => {
    const parts = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
    if (!parts.length) return null;
    return (
        <div {...{ [`data-world-tip-${kind}`]: true }} className="flex flex-col gap-0.5">
            <div className="ui-text-small text-white/55">{heading}</div>
            <div className={column ? 'flex flex-col gap-1' : 'flex flex-wrap gap-1.5 py-px pl-px pb-1'}>{parts}</div>
        </div>
    );
};

/**
 * The hover over a cell (its title is the place's name, `Tooltip`'s), top to bottom: the kind of
 * land under it; for a place not yet settled, the skill levels it requires as the shared skill
 * lines, then its settling costs as sprites, each with the amount at its foot and outlined green
 * when the guild has enough and red when not; why it cannot be settled when it is out of reach or
 * its ring waits for a Guild Hall star; and last what it yields, outlined white. Nothing in it has
 * a hover of its own.
 */
export const CellTip = ({ cell }) => {
    const price = cell.state !== CELL_STATE.SETTLED ? cell.price : null;
    return (
        <div data-world-tip={cell.id} className="flex flex-col gap-1">
            <div data-world-tip-terrain className="text-white/70">{cell.terrain}</div>
            {price && (
                <TipSection kind="requires" heading={t('worldMap.requires')} column>
                    {price.skills.map(r => <SkillNeedLine key={r.skill} skillId={r.skill} need={r.need} best={r.have} tips={false} data-world-tip-skill={r.skill} />)}
                </TipSection>
            )}
            {price && (
                <TipSection kind="price" heading={t('worldMap.price')}>
                    {price.items.map(r => <TipSprite key={r.itemId} id={r.itemId} src={itemSrc(r.itemId)} outline={r.short ? 'alert' : 'work'} amount={r.need} />)}
                    {price.coins && <TipSprite key="coins" id={COIN_ITEM_ID} src={itemSrc(COIN_ITEM_ID)} outline={price.coins.short ? 'alert' : 'work'} amount={price.coins.need} />}
                </TipSection>
            )}
            {cell.state === CELL_STATE.BEYOND && <div className="ui-text-small text-white/55">{t('worldMap.beyond')}</div>}
            {cell.lock && <div data-world-tip-lock className="ui-text-small text-white/70">{lockWords(cell.lock)}</div>}
            <TipSection kind="yields" heading={t('worldMap.yields')}>
                {(cell.outputs || []).map(id => <TipSprite key={id} id={id} src={itemSrc(id)} outline="hover" />)}
            </TipSection>
        </div>
    );
};
