import { forwardRef } from 'react';
import { cn } from '../../utils/cn.js';

/**
 * The side screens' tab (UI_STYLE "Tabs"): a chip with the frames' line, white on hover. The open
 * one is filled gold with dark words, and those words have no outline: the game's black outline
 * on dark letters over gold blurs them (`.ui-kit-tab-on` in tailwind.css). The others keep the
 * game's outlined white words on a dark well.
 */
export const kitTabClass = (on) => (on
    ? 'ui-pixel-edge ui-kit-tab-on cursor-pointer bg-gi-gold text-[#1a1206] border-[var(--color-ui-gold)]'
    : 'ui-pixel-edge cursor-pointer bg-black/40 text-white');

/**
 * One tab. `on` marks the open one (`aria-pressed`, or `aria-current` with `current`); `className`
 * lays it out (size, padding, text size). Other props (`data-*`, `onClick`, drop props) go on the
 * button.
 */
export const KitTab = forwardRef(function KitTab({ on = false, current = false, className, children, ...rest }, ref) {
    return (
        <button
            ref={ref}
            type="button"
            data-kit-tab={on ? 'on' : 'off'}
            {...(current ? { 'aria-current': on ? 'page' : undefined } : { 'aria-pressed': on })}
            {...rest}
            className={cn(kitTabClass(on), className)}
        >
            {children}
        </button>
    );
});

export default KitTab;
