import { cn } from '../../utils/cn.js';
import { CloseX } from '../base/CloseX.jsx';
import { columnWidthCss, NOTIFICATION_COLUMN } from './boardConstants.js';
import { t } from '../../../i18n/index.js';

/** The X keeps this far in from the screen's corner (and from the Upgrade drawer's edge). */
const GAP_PX = 12;

/**
 * The Guild Hall screen's X, top right, as every screen has one. Clear of the nav when the menu is
 * on the right, and beside the Upgrade drawer (never under it) while a star is open there.
 * ⚠️ In the screen-wide overlay (ReactRoot), not inside the camera's moving side, so it measures
 * from the screen's edge as the drawer does.
 * @param {{ menuRight?: boolean, drawerOpen?: boolean, onClose: () => void }} props
 */
export const HallCloseX = ({ menuRight = false, drawerOpen = false, onClose }) => {
    const right = menuRight
        ? `calc(var(--nav-inset-r, 0px) + ${GAP_PX}px)`
        : drawerOpen ? `calc(${columnWidthCss(NOTIFICATION_COLUMN)} + ${GAP_PX}px)` : `${GAP_PX}px`;
    return (
        <div
            data-hall-close-box
            className={cn(
                'absolute pointer-events-auto z-(--z-drawer)',
                menuRight && '[--nav-inset-r:84px] md:[--nav-inset-r:152px]'
            )}
            style={{ top: GAP_PX, right }}
        >
            <CloseX data-hall-close onClick={onClose} label={t('guildHall.close')} />
        </div>
    );
};

export default HallCloseX;
