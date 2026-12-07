import { useRef } from 'react';
import { useGameState } from '../../hooks/useGameState.js';
import { useWholeWidth } from '../../hooks/useWholeWidth.js';
import { ENGINE_EVENTS } from '../../../systems/core/engineEvents.js';
import { getCoins } from '../../../systems/inventory/Coins.js';
import { EntityRibbon } from '../base/EntityRibbon.jsx';
import { TOP_BAR_ICON, TopBarIcon, useReportTopBarMiddle } from './MatTopBar.jsx';
import { t } from '../../../i18n/index.js';
import { countFull } from '../../../utils/Formatters.js';

/** What changes the count: a sale (or any coin change) and a load or new game. */
const COIN_EVENTS = [ENGINE_EVENTS.COINS_UPDATED, ENGINE_EVENTS.GAME_LOADED, ENGINE_EVENTS.GAME_RESET];

/** The slot's dark well, sunk into the signboard: the frames' line outside, black inside. */
export const COIN_SLOT_FILL = '#1f120a';
/** The slot's two lines and its room to the count, px. */
export const COIN_SLOT_LINE_PX = 2;
export const COIN_SLOT_PAD_PX = 6;

/**
 * The guild's coins in the top bar, in the item bar style, sunk in a slot in the signboard. The
 * slot is an even number of whole px wide (the count measured, `useWholeWidth`), so centred in
 * the bar's even middle its edges land on whole pixels.
 */
export const MatCoinCount = () => {
    const coins = useGameState(() => getCoins(), COIN_EVENTS);
    const countRef = useRef(null);
    const countW = useWholeWidth(countRef);
    // The border and the padding on both sides (the black line is drawn inside the padding).
    const edge = 2 * (COIN_SLOT_LINE_PX + COIN_SLOT_PAD_PX);
    const slotW = countW ? countW + edge + ((countW + edge) % 2) : undefined;
    // The bar keeps this much on its centre line: the banner window gives way on a small window.
    useReportTopBarMiddle(slotW || 0);
    return (
        <span
            data-mat-coins-slot
            className="shrink-0 flex items-center justify-center"
            style={{
                width: slotW,
                padding: `0 ${COIN_SLOT_PAD_PX}px`,
                background: COIN_SLOT_FILL,
                border: `${COIN_SLOT_LINE_PX}px solid var(--color-ui-frame)`,
                boxShadow: `inset 0 0 0 ${COIN_SLOT_LINE_PX}px #000`
            }}
        >
            <span ref={countRef} data-mat-coins-measure className="w-max flex">
                <EntityRibbon
                    data-mat-coins
                    size="xs"
                    name={t('matTopBar.coins')}
                    title={t('matTopBar.coinsTip')}
                    icon={<TopBarIcon src={TOP_BAR_ICON.COINS} />}
                    countText={<span data-mat-coins-count className="tabular-nums">{countFull(coins)}</span>}
                    className="whitespace-nowrap cursor-default"
                />
            </span>
        </span>
    );
};

export default MatCoinCount;
