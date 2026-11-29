import { useState } from 'react';
import { t } from '../../../i18n/index.js';
import { cn } from '../../utils/cn.js';

/** The amounts Use and Sell take of a stack: one, half (rounded up), all but one, all. */
export const AMOUNT_PRESETS = Object.freeze(['one', 'half', 'allButOne', 'all']);

/** How many a preset takes of a stack of `count`, at least 1. */
export function amountForPreset(preset, count) {
    const n = Math.max(1, Math.floor(Number(count) || 0));
    if (preset === 'half') return Math.max(1, Math.ceil(n / 2));
    if (preset === 'allButOne') return Math.max(1, n - 1);
    if (preset === 'all') return n;
    return 1;
}

/** `n` as an amount of a stack of `count`: a whole number from 1 to the stack. */
export function clampAmount(n, count) {
    const top = Math.max(1, Math.floor(Number(count) || 0));
    const v = Math.floor(Number(n));
    if (!Number.isFinite(v) || v < 1) return 1;
    return Math.min(top, v);
}

/** Whether a preset would only mean 1 on this stack, and is greyed. */
export const presetIdle = (preset, count) => count <= 1 && (preset === 'half' || preset === 'allButOne');

/**
 * The four presets as small square chips in one row, the one matching the amount in gold, as a
 * selected tab is. `pickedOf(preset)` says which is matched; `onPreset(preset)` picks one.
 * Shared by the amount control and the Sell popup's bar over every line.
 */
export const AmountPresets = ({ count, pickedOf, onPreset, attr = 'data-item-amount-preset' }) => (
    <div className="flex items-center gap-1">
        {AMOUNT_PRESETS.map((preset) => {
            const idle = presetIdle(preset, count);
            const picked = !idle && pickedOf(preset);
            return (
                <button
                    key={preset}
                    type="button"
                    {...{ [attr]: preset }}
                    data-picked={picked ? 'true' : 'false'}
                    disabled={idle}
                    onClick={() => onPreset(preset)}
                    className={cn(
                        // ⚠️ No wrapping: at the drawer's narrowest, in capitals, "All -1" broke onto two lines.
                        'ui-pixel-edge flex-1 whitespace-nowrap px-1 py-0.5 bg-black/40 ui-text-small font-bold transition-colors',
                        idle ? 'text-gi-muted/40 cursor-not-allowed'
                            : picked ? 'text-[var(--color-ui-gold)] cursor-pointer'
                                : 'text-white/70 hover:text-[var(--color-ui-white)] cursor-pointer'
                    )}
                >
                    {t(`bank.amount.${preset}`)}
                </button>
            );
        })}
    </div>
);

/**
 * The number box: what is typed is the amount, held to the stack. A number over the stack reads
 * as the stack at once; 0 or less reads as 1. An emptied box keeps the last amount until a number
 * is typed, and shows it again on leaving (or Enter).
 */
const AmountBox = ({ count, amount, onAmount, label }) => {
    const [text, setText] = useState(null);
    const commit = () => setText(null);
    return (
        <input
            type="number"
            inputMode="numeric"
            data-item-amount-box
            aria-label={label}
            min={1}
            max={count}
            step={1}
            value={text ?? String(amount)}
            onChange={(e) => {
                const raw = e.target.value;
                if (raw.trim() === '') { setText(''); return; }
                const n = clampAmount(raw, count);
                // A number the stack can't give is shown as what it does give.
                setText(String(n) === raw ? raw : String(n));
                onAmount(n);
            }}
            onBlur={commit}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); e.currentTarget.blur(); } }}
            className="ui-pixel-edge shrink-0 w-16 px-1 py-0.5 bg-black/40 ui-text-small font-bold text-white tabular-nums text-center"
        />
    );
};

/**
 * How many of a stack to take, for Use and Sell alike: the four presets, then, for a stack of more
 * than one, a `ui-range` slider over the whole stack and a number box beside it. Every part shows
 * the same amount. Half and All −1 are greyed on a stack of one, where they would mean 1.
 * @param {{ count: number, amount: number, onAmount: (n: number) => void, label?: string }} props
 */
export const ItemAmounts = ({ count, amount, onAmount, label = t('bank.amount.label'), ...rest }) => (
    <div data-item-amounts className="w-full flex flex-col gap-1.5" {...rest}>
        <AmountPresets
            count={count}
            pickedOf={(preset) => amountForPreset(preset, count) === amount}
            onPreset={(preset) => onAmount(amountForPreset(preset, count))}
        />
        {count > 1 && (
            <div className="flex items-center gap-2">
                <input
                    type="range"
                    data-item-amount-slider
                    aria-label={label}
                    min={1}
                    max={count}
                    step={1}
                    value={amount}
                    onChange={(e) => onAmount(clampAmount(e.target.value, count))}
                    className="ui-range flex-1 min-w-0"
                />
                <AmountBox count={count} amount={amount} onAmount={onAmount} label={label} />
            </div>
        )}
    </div>
);
