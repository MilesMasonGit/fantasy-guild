import { t } from '../../../i18n/index.js';
import { countFull } from '../../../utils/Formatters.js';
import { getItem } from '../../../config/registries/itemRegistry.js';

/** What a Use gave, in words: "7 Wheat Seed, 2 Oak Seedling and 4 more", at most three named. */
function gotText(paid) {
    const named = paid.slice(0, 3).map(({ itemId, quantity }) => `${countFull(quantity)} ${getItem(itemId)?.name || itemId}`);
    const list = named.join(', ');
    return paid.length > 3 ? t('bank.drawer.usedMore', { list, more: countFull(paid.length - 3) }) : list;
}

/**
 * The last Use's result, small, under the actions: what it gave, and what the Bank had no room
 * for, which waits on the mat as loot (the Bank Full banner says so too).
 * @param {{ result: { itemId: string, used: number, paid: object[], waiting: object[] } }} props
 */
export const ItemUseResult = ({ result }) => {
    const item = getItem(result.itemId)?.name || result.itemId;
    const count = countFull(result.used);
    return (
        <div data-item-use-result={result.itemId} className="flex flex-col gap-0.5 ui-text-small leading-snug">
            <p className="text-white/85">
                {result.paid.length
                    ? t('bank.drawer.used', { count, item, got: gotText(result.paid) })
                    : t('bank.drawer.usedNothing', { count, item })}
            </p>
            {result.waiting.length > 0 && (
                <p data-item-use-waiting className="text-amber-200">
                    {t('bank.drawer.usedWaiting', { count: result.waiting.length })}
                </p>
            )}
        </div>
    );
};
