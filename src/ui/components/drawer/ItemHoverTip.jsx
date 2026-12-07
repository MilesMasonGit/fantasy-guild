import { getItem } from '../../../config/registries/itemRegistry.js';
import { ItemInfo } from './ItemInfo.jsx';

/**
 * An item's tooltip wherever its icon is drawn, the Bank tile's layout (`ItemInfo`), with the
 * place's own note under it (a slot's cycles left, a recipe's have and need). What the root's
 * `TipLayer` draws for an element given `itemTipProps`. An id the game no longer has shows its id.
 * @param {{ itemId: string, note?: string[]|null }} props
 */
export const ItemHoverTip = ({ itemId, note = null }) => {
    const item = getItem(itemId);
    const lines = (note || []).filter(Boolean);
    return (
        <div data-item-hover-tip={itemId} className="flex flex-col gap-1.5">
            {item
                ? <ItemInfo item={item} />
                : <span className="ui-text-title font-bold text-gi-gold">{itemId}</span>}
            {lines.length > 0 && (
                <div data-item-tip-note className="flex flex-col gap-0.5 pt-1.5 border-t border-gi-border/40 text-white/70">
                    {lines.map((line, i) => <div key={i}>{line}</div>)}
                </div>
            )}
        </div>
    );
};

export default ItemHoverTip;
