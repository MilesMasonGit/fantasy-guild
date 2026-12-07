import { cn } from '../../utils/cn.js';

/** `u_cancel_red.png` is 16 art pixels; UI sprites draw at 2×. */
export const CLOSE_X_PX = 32;

/**
 * The one close control on every panel, drawer and window (UI_STYLE "Panel headers"): the red
 * pixel X at 2×, a bare sprite with the icon button's white outline on hover. Extra props
 * (`data-*`, `title`) pass to the button.
 */
export const CloseX = ({ onClick, label = 'Close', className, ...rest }) => (
    <button
        type="button"
        aria-label={label}
        data-close-x
        onClick={onClick}
        className={cn('ui-icon-button shrink-0 p-0 bg-transparent border-0 cursor-pointer flex items-center justify-center', className)}
        {...rest}
    >
        <img
            src="/assets/ui/u_cancel_red.png"
            alt="Close"
            draggable={false}
            className="select-none pointer-events-none"
            style={{ width: CLOSE_X_PX, height: CLOSE_X_PX, imageRendering: 'pixelated' }}
        />
    </button>
);

/**
 * The side screens' title (UI_STYLE "Panel headers"): gold capitals, spaced out. Every screen's
 * name wears it, in a `PanelHeader` or in a header of the screen's own.
 */
export const PANEL_TITLE_CLASS = 'ui-text-title font-bold uppercase tracking-[0.12em] text-gi-gold';

/** The title strip under it: a line along its foot, tall enough for the X. */
export const PANEL_STRIP_CLASS = 'border-b border-gi-border/40 min-h-[44px] py-1.5';

/**
 * The one panel header: the title on the left (with an optional sprite), anything extra, then the
 * close X top right. A screen's search box is its last child, so it stands just left of the X.
 * Small floating pop-ups (tooltips) have no header. `titleProps` and `closeProps` carry `data-*`
 * hooks to the title and the X.
 */
export const PanelHeader = ({ title, sprite = null, onClose, closeLabel = 'Close', className, children, titleProps, closeProps }) => (
    <div data-panel-header className={cn('shrink-0 flex items-center gap-2', PANEL_STRIP_CLASS, className)}>
        {sprite}
        <span data-panel-title {...titleProps} className={cn('min-w-0', PANEL_TITLE_CLASS)}>{title}</span>
        <span className="flex-1" />
        {children}
        {onClose && <CloseX onClick={onClose} label={closeLabel} {...closeProps} />}
    </div>
);
