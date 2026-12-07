import { useState } from 'react';
import { t } from '../../../i18n/index.js';
import { countFull } from '../../../utils/Formatters.js';
import { GIModal } from '../base/GIModal.jsx';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { KitButton, KIT_BUTTON_TONE } from '../base/KitButton.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { coinsText } from '../base/coinsText.js';
import { stackWorth } from '../../../config/registries/itemCoins.js';
import { bankSaleWorth, sellFromBank } from '../../../systems/inventory/Coins.js';
import { ItemAmounts, AmountPresets, amountForPreset } from './ItemAmountControl.jsx';

/** Every line on half its stack, as a sale starts. */
const halves = (entries) => Object.fromEntries(entries.map(e => [e.id, amountForPreset('half', e.count)]));

/**
 * The Bank's Sell selected: a window listing the selected stacks, each with its own amount (the
 * presets, slider and number box Use and Sell share), every line starting on half its stack. The
 * bar over the lines sets every line to one preset of its own stack; a line changed after it keeps
 * its own amount until the bar is pressed again. The window is the sale's confirm: its total says
 * what sells and for how much, and Cancel (or Escape, or the X) sells nothing.
 * `entries`: live Bank entries `{ id, count, template }`; a stack that shrinks holds its line to it.
 * @param {{ open: boolean, entries: object[], onClose: () => void, onSold: (sale: object) => void }} props
 */
export const SellSelectedPopup = ({ open, entries, onClose, onSold }) => (
    <GIModal isOpen={open} onClose={onClose} title={t('bank.sellPopup.title')} maxWidth="max-w-lg">
        {open && <SellSelectedBody entries={entries} onClose={onClose} onSold={onSold} />}
    </GIModal>
);

const SellSelectedBody = ({ entries, onClose, onSold }) => {
    const [amounts, setAmounts] = useState(() => halves(entries));
    const amountOf = (e) => Math.max(1, Math.min(e.count, amounts[e.id] ?? amountForPreset('half', e.count)));
    const lines = entries.map(e => ({ itemId: e.id, count: amountOf(e) }));
    const sale = bankSaleWorth(lines);
    const sellingAll = entries.some(e => amountOf(e) >= e.count);
    const setEvery = (preset) => setAmounts(Object.fromEntries(entries.map(e => [e.id, amountForPreset(preset, e.count)])));
    const sell = () => {
        const sold = sellFromBank(lines);
        onSold?.(sold);
    };
    // The bar reads a preset only while every line stands on it.
    const everyOn = (preset) => entries.length > 0 && entries.every(e => amountOf(e) === amountForPreset(preset, e.count));
    const biggest = entries.reduce((n, e) => Math.max(n, e.count), 0);
    return (
        <div data-bank-sell-popup className="flex flex-col gap-3 ui-text-body">
            <div data-bank-sell-every className="flex flex-col gap-1">
                <span className="ui-text-small font-bold text-gi-muted uppercase tracking-wide">{t('bank.sellPopup.every')}</span>
                <AmountPresets count={biggest} pickedOf={everyOn} onPreset={setEvery} attr="data-bank-sell-every-preset" />
            </div>
            <ArrowScrollList step={60} compact className="max-h-[50vh] min-h-0">
                <div className="flex flex-col gap-2 pr-1">
                    {entries.map((e) => {
                        const n = amountOf(e);
                        return (
                            <div key={e.id} data-bank-sell-line={e.id} className="flex flex-col gap-1 pt-2 border-t border-gi-border/40">
                                <div className="flex items-center gap-2">
                                    <ItemIcon item={e.template} size={32} />
                                    <span className="flex-1 min-w-0 truncate font-bold text-white">{e.template?.name || e.id}</span>
                                    <span className="ui-text-small text-gi-muted tabular-nums">{t('bank.sellPopup.held', { count: countFull(e.count) })}</span>
                                    <span data-bank-sell-line-pay className="ui-text-small text-[var(--color-ui-gold)] tabular-nums">{coinsText(stackWorth(e.template, n))}</span>
                                </div>
                                <ItemAmounts
                                    count={e.count}
                                    amount={n}
                                    onAmount={(v) => setAmounts(prev => ({ ...prev, [e.id]: v }))}
                                />
                            </div>
                        );
                    })}
                </div>
            </ArrowScrollList>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-gi-border/40">
                <p data-bank-sell-confirm className="w-full ui-text-small text-amber-200 leading-snug">
                    {t('bank.sellSelectedConfirm', {
                        stacks: t('bank.stacks', { count: sale.stacks, amount: countFull(sale.stacks) }),
                        items: t('bank.items', { count: sale.count, amount: countFull(sale.count) }),
                        pay: coinsText(sale.coins)
                    })}
                    {sellingAll && <> {t('bank.sellNote')}</>}
                </p>
                <KitButton tone={KIT_BUTTON_TONE.MAIN} onClick={sell} disabled={sale.stacks === 0} buttonClassName="py-1 px-3 text-xs" data-bank-sell-yes>
                    {t('common.confirm')}
                </KitButton>
                <KitButton tone={KIT_BUTTON_TONE.PLAIN} onClick={onClose} buttonClassName="py-1 px-3 text-xs" data-bank-sell-no>
                    {t('common.cancel')}
                </KitButton>
            </div>
        </div>
    );
};

export default SellSelectedPopup;
