import { t } from '../../../i18n/index.js';
import { CELL_STATE } from '../../../systems/world/frontier.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { SKILLS } from '../../../config/registries/skillRegistry.js';
import { countFull, haveNeedText } from '../../../utils/Formatters.js';
import { cn } from '../../utils/cn.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { itemTipProps } from '../base/Tooltip.jsx';
import { SkillIcon, skillArt } from '../base/SkillIcon.jsx';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { useSpriteFxVersion, outlineLayer, layerStyle } from '../../utils/spriteFx.js';
import { FLOOR_ITEM_PX } from '../../utils/lootFlight.js';
import { coinsText } from '../base/coinsText.js';
import { COIN_ITEM_ID } from '../../../config/registries/coinCosts.js';

const skillName = (id) => SKILLS[id]?.name || (id ? id.charAt(0).toUpperCase() + id.slice(1) : '');
const itemName = (id) => getItem(id)?.name || id;
const countCls = (short) => cn('tabular-nums', short ? 'text-[var(--color-ui-red)]' : 'text-white');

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
    const row = (key, attrs, icon, name, count, short) => (
        <div key={key} {...attrs} className="flex items-center gap-1.5 font-pixel ui-text-body">
            {icon}
            <span className="min-w-0 flex-1 text-white/85 break-words">{name}</span>
            <span className={cn('pl-2', countCls(short))}>{count}</span>
        </div>
    );
    return (
        <div className="flex flex-col gap-0.5">
            {price.items.map(r => row(r.itemId, { 'data-world-price-item': r.itemId, ...itemTipProps(r.itemId) }, <ItemIcon item={r.itemId} size={32} title={null} />, itemName(r.itemId), haveNeedText(r.have, r.need), r.short))}
            {price.skills.map(r => row(r.skill, { 'data-world-price-skill': r.skill }, <SkillIcon skillId={r.skill} size={32} />, skillName(r.skill), haveNeedText(r.have, r.need), r.short))}
            {price.coins && row('coins', { 'data-world-price-coins': true, ...itemTipProps(COIN_ITEM_ID) }, <ItemIcon item={COIN_ITEM_ID} size={32} title={null} />, t('matTopBar.coins'), haveNeedText(price.coins.have, price.coins.need), price.coins.short)}
        </div>
    );
};

/** The price as rows (sprite, name, have/need), the drawer's. */
export const PriceRows = ({ price }) => (
    <>
        <PriceRowList price={price} />
        <DroppedNote price={price} className="font-pixel ui-text-small" />
    </>
);

/** Every sprite in the hover is as big as loot lying on the mat at its natural size; skill icons match. */
const TIP_PX = FLOOR_ITEM_PX;

/** The outline's stand-in for art the outline generator has not drawn (`spriteFx.js`). */
const FALLBACK_RING = { work: 'var(--color-gi-success)', alert: 'rgb(239, 68, 68)' };

const itemSrc = (id) => resolveSpritePath(getItem(id));

/**
 * One sprite in the hover, with no name and no amount: `met` outlines it green (`work`) when the
 * guild has enough and red (`alert`) when not; left out, it has no outline.
 */
const TipSprite = ({ id, src, met }) => {
    useSpriteFxVersion();
    const outline = met === undefined ? null : (met ? 'work' : 'alert');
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
        </span>
    );
};

/** One section of the hover: a small heading over a row of sprites; nothing when it has none. */
const TipSection = ({ kind, heading, children }) => {
    const sprites = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
    if (!sprites.length) return null;
    return (
        <div {...{ [`data-world-tip-${kind}`]: true }} className="flex flex-col gap-0.5">
            <div className="ui-text-small text-white/55">{heading}</div>
            <div className="flex flex-wrap gap-1.5 py-px pl-px">{sprites}</div>
        </div>
    );
};

/**
 * The hover over a cell (its title is the place's name, `Tooltip`'s): the kind of land under it,
 * then sprites only, the names and amounts being the side panel's: for a place not yet settled
 * the skill levels it requires, then what it yields, then the items and coins it costs, each
 * requirement and cost outlined green when the guild has enough and red when not; then why it
 * cannot be settled when it is out of reach or its ring waits for a Guild Hall star.
 */
export const CellTip = ({ cell }) => {
    const price = cell.state !== CELL_STATE.SETTLED ? cell.price : null;
    return (
        <div data-world-tip={cell.id} className="flex flex-col gap-1">
            <div data-world-tip-terrain className="text-white/70">{cell.terrain}</div>
            {price && (
                <TipSection kind="requires" heading={t('worldMap.requires')}>
                    {price.skills.map(r => <TipSprite key={r.skill} id={r.skill} src={skillArt(r.skill).spritePath} met={!r.short} />)}
                </TipSection>
            )}
            <TipSection kind="yields" heading={t('worldMap.yields')}>
                {(cell.outputs || []).map(id => <TipSprite key={id} id={id} src={itemSrc(id)} />)}
            </TipSection>
            {price && (
                <TipSection kind="price" heading={t('worldMap.price')}>
                    {price.items.map(r => <TipSprite key={r.itemId} id={r.itemId} src={itemSrc(r.itemId)} met={!r.short} />)}
                    {price.coins && <TipSprite key="coins" id={COIN_ITEM_ID} src={itemSrc(COIN_ITEM_ID)} met={!price.coins.short} />}
                </TipSection>
            )}
            {cell.state === CELL_STATE.BEYOND && <div className="ui-text-small text-white/55">{t('worldMap.beyond')}</div>}
            {cell.lock && <div data-world-tip-lock className="ui-text-small text-white/70">{lockWords(cell.lock)}</div>}
        </div>
    );
};
