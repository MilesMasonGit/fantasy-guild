// the Encyclopedia's inspection pane: the selected entry as the mat shows it, on the book's left

import { useLayoutEffect, useRef } from 'react';
import { t } from '../../../i18n/index.js';
import { PixelFrame, FRAME_KIND } from '../base/PixelFrame.jsx';
import { CloseX } from '../base/CloseX.jsx';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { ItemInfo } from '../drawer/ItemInfo.jsx';
import { TokenCard, CARD_WIDTH_PX } from '../board/TokenCard.jsx';
import { tokenCardModel, CARD_BLOCK } from '../board/tokenCard.js';
import { KIND } from './encyclopediaModel.js';

/** The kinds the pane shows: an item's info, a Token's or an enemy's card. A recipe or a station type has none. */
const SHOWN = new Set([KIND.ITEM, KIND.TOKEN, KIND.ENEMY]);

/** The entry the pane shows for `key`, or null when its kind has no card. */
export function paneEntryOf(book, key) {
    const entry = key ? book.entryOf(key) : null;
    return entry && SHOWN.has(entry.kind) ? entry : null;
}

/**
 * Whether the pane's card for `entry` carries a mastery dial: a Token's or an enemy's card does once
 * the mastery ladder has a step; an item's info never.
 */
export function paneShowsMastery(entry) {
    if (!entry || entry.kind === KIND.ITEM) return false;
    return !!tokenCardModel(entry.id)?.blocks.some(b => b.id === CARD_BLOCK.MASTERY);
}

/** An item: its name and the close X over the item info the Item drawer shows. */
const ItemPane = ({ entry, have, onClose, maxHeight }) => (
    <PixelFrame
        kind={FRAME_KIND.CHAMFER}
        frameClassName="flex flex-col min-h-0 gap-1 p-2 bg-gi-surface/95 text-white"
        frameStyle={{ width: CARD_WIDTH_PX, maxHeight }}
    >
        <header data-codex-pane-header className="shrink-0 flex items-center gap-2">
            <ItemIcon item={entry.id} size={32} title={null} />
            <h3 data-codex-pane-name className="flex-1 min-w-0 ui-text-title font-bold text-gi-gold break-words leading-tight">{entry.name}</h3>
            <CloseX data-codex-pane-close onClick={onClose} label={t('common.close')} />
        </header>
        <ArrowScrollList step={60} compact className="flex-1 min-h-0">
            <div className="ui-text-body leading-snug">
                <ItemInfo item={entry.def} count={have} name={false} full hover details />
            </div>
        </ArrowScrollList>
    </PixelFrame>
);

/**
 * The selected entry, on the left of the chart: an item's info, a Token's or an enemy's card as a
 * click on it on the mat opens (its skill's layout, its book and its X); no instance, so nothing
 * of one Token's own state. Reports its width so the chart keeps its focus clear of it.
 */
export const EntryPane = ({ entry, have = null, onClose, onWidth, style }) => {
    const ref = useRef(null);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el || !onWidth) return undefined;
        const report = () => onWidth(el.offsetWidth);
        report();
        const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(report);
        ro?.observe(el);
        return () => ro?.disconnect();
    }, [onWidth, entry.key]);
    const { maxHeight, ...place } = style;
    return (
        <div ref={ref} data-codex-pane={entry.kind} data-codex-pane-key={entry.key} className="absolute z-10" style={place}>
            {entry.kind === KIND.ITEM ? (
                <ItemPane entry={entry} have={have} onClose={onClose} maxHeight={maxHeight} />
            ) : (
                <PixelFrame kind={FRAME_KIND.CHAMFER} frameClassName="flex flex-col min-h-0" frameStyle={{ maxHeight }}>
                    {/* Keyed by type: another Token's card starts on its own face. */}
                    <TokenCard key={entry.id} typeId={entry.id} onClose={onClose} />
                </PixelFrame>
            )}
        </div>
    );
};

export default EntryPane;
