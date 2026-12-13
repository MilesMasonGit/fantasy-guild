// The time away a save slot has built up, for its ring in the slot list (`AwayRing`).

import { awayText } from '../../../utils/Formatters.js';
import { CATCH_UP } from '../../../config/loopConstants.js';
import { t } from '../../../i18n/index.js';

/**
 * How long since slot `info` was saved, as loading it would catch up: `{ ms, fraction, text }`,
 * `ms` never past `CATCH_UP.CAP_MS` (only that much is ever played), `fraction` of that limit (the
 * ring's fill), `text` in the summary's words (`3h 12m`, `24h`). Under `CATCH_UP.SHOW_GAP_MS` a
 * load plays nothing, and it reads `<1m`. Null for an empty or damaged slot or one with no save time.
 */
export function slotAway(info, now = Date.now()) {
    if (!info || info.damaged) return null;
    const savedAt = Number(info.lastSavedAt);
    if (!(savedAt > 0)) return null;
    const ms = Math.min(CATCH_UP.CAP_MS, Math.max(0, now - savedAt));
    return {
        ms,
        fraction: ms / CATCH_UP.CAP_MS,
        text: ms < CATCH_UP.SHOW_GAP_MS ? t('titleScreen.awayUnderMinute') : awayText(ms)
    };
}
