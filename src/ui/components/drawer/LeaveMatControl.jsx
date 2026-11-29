import { useSyncExternalStore } from 'react';
import { cn } from '../../utils/cn.js';
import { useGameState } from '../../hooks/useGameState.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import * as Demolition from '../../../systems/board/Demolition.js';
import * as Landmarks from '../../../systems/board/Landmarks.js';
import * as Placement from '../../../systems/board/Placement.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { t } from '../../../i18n/index.js';
import { Tooltip } from '../base/Tooltip.jsx';
import { MAP_MODE } from '../../hooks/useMapMode.js';
import { mapModeIconSrc, mapModeIconPx } from '../board/mapModeCursor.js';

const ACTION_CLS = 'w-full px-3 py-2 border-2 text-xs font-bold transition-colors cursor-pointer';

/** One Token's demolition state: marked, the reason it may not be, and the dev layout tool's removal. */
function useLeaveView(instanceId) {
    const layoutEditing = useSyncExternalStore(Landmarks.onLayoutEditingChange, Landmarks.isLayoutEditing);
    return useGameState(
        () => {
            const instance = BoardState.getTokenById(instanceId);
            if (!instance) return null;
            const check = Demolition.canMark(instance);
            return {
                id: instance.id,
                marked: Demolition.isMarked(instance),
                refusal: check.success ? null : check.reason,
                devRemove: layoutEditing && Demolition.canDemolish(instance)
                    && BoardState.originOf(instance) === BoardState.ORIGIN.PLACED
            };
        },
        [BOARD_EVENTS.TILE_CHANGED, ENGINE_EVENTS.GAME_RESET],
        null,
        { deps: [instanceId, layoutEditing] }
    );
}

/**
 * Demolish as an icon in the card's name band (owner 2026-11-29): the Controls panel's Demolish
 * mark. A click marks the Token (a Construction hero takes it down) or, marked, cancels it, as the
 * card's old Demolish button did, with no confirm; on a marked Token it stands on a gold square.
 * A Token `Demolition.canMark` refuses shows it greyed, its reason on hover.
 */
export const DemolishButton = ({ instanceId }) => {
    const view = useLeaveView(instanceId);
    if (!view) return null;
    const px = mapModeIconPx(MAP_MODE.DEMOLISH);
    const tip = view.refusal || t(view.marked ? 'demolish.cancel' : 'demolish.mark');
    return (
        <Tooltip title={tip}>
            <button
                type="button"
                aria-label={tip}
                data-demolish={view.refusal ? undefined : (view.marked ? 'cancel' : 'mark')}
                data-demolish-refusal={view.refusal ? view.id : undefined}
                aria-disabled={view.refusal ? 'true' : undefined}
                onClick={(e) => {
                    e.stopPropagation();
                    if (view.refusal) return;
                    if (view.marked) Demolition.unmark(view.id);
                    else Demolition.mark(view.id);
                }}
                className={cn(
                    'ui-icon-button shrink-0 w-8 h-8 p-0 border-0 flex items-center justify-center',
                    view.refusal ? 'cursor-default' : 'cursor-pointer',
                    view.marked ? 'bg-gi-gold/30' : 'bg-transparent'
                )}
            >
                <img
                    src={mapModeIconSrc(MAP_MODE.DEMOLISH)}
                    alt=""
                    draggable={false}
                    width={px}
                    height={px}
                    className="select-none pointer-events-none"
                    style={{ imageRendering: 'pixelated', ...(view.refusal ? { opacity: 0.35, filter: 'grayscale(1)' } : null) }}
                />
            </button>
        </Tooltip>
    );
};

/**
 * The card's foot: while the dev layout tool is on, a placed Token (a landmark included) can be
 * removed at once. Demolish itself is the name band's icon ({@link DemolishButton}).
 */
export const LeaveMatControl = ({ instanceId }) => {
    const view = useLeaveView(instanceId);
    if (!view?.devRemove) return null;
    return (
        <button
            type="button"
            data-dev-remove={view.id}
            onClick={() => Placement.removePlacedToken(view.id)}
            className={cn(ACTION_CLS, 'bg-[#181412] border-sky-400/40 text-sky-200 hover:border-sky-300')}
        >
            Remove now (layout tool)
        </button>
    );
};
