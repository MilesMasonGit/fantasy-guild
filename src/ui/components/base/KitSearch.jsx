import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { cn } from '../../utils/cn.js';

// ⚠️ Inline, because the unlayered input reset in `styles/main.css` outranks Tailwind classes.
const SEARCH_INPUT_STYLE = { padding: 0, border: 'none', background: 'transparent', fontSize: 'var(--font-size-xs)' };

/**
 * The side screens' search box (UI_STYLE "Panel headers"): a small box with the frames' line, in
 * the title strip just left of the X. A clear button shows once something is typed.
 * `focusOnMount` takes the keys at once. ⚠️ Not `autoFocus`: that scrolls a clipped room to the
 * box while the screen is still sliding in, and the room stays scrolled.
 * `inputProps` carries the screen's `data-*` hook for the input.
 */
export const KitSearch = ({ value, onChange, onEnter, placeholder, clearLabel, focusOnMount = false, className, inputProps }) => {
    const input = useRef(null);
    useEffect(() => {
        if (focusOnMount) input.current?.focus({ preventScroll: true });
    }, [focusOnMount]);
    return (
        <div data-kit-search className={cn('ui-pixel-edge flex items-center gap-1 px-2 py-1 w-44 shrink-0', className)}>
            <input
                ref={input}
                {...inputProps}
                value={value}
                onChange={e => onChange(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') onEnter?.(); }}
                placeholder={placeholder}
                aria-label={placeholder}
                style={SEARCH_INPUT_STYLE}
                className="outline-none text-gi-text w-full min-w-0 leading-normal placeholder:text-gi-muted/60"
            />
            {value ? (
                <button
                    type="button"
                    onClick={() => onChange('')}
                    aria-label={clearLabel}
                    className="text-gi-muted hover:text-gi-text p-0.5 cursor-pointer shrink-0"
                >
                    <X size={12} />
                </button>
            ) : null}
        </div>
    );
};

export default KitSearch;
