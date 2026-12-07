import { cn } from '../../utils/cn.js';
import { Tooltip } from '../base/Tooltip.jsx';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { EFFECT_KEY, UNIT } from '../../../systems/board/EffectBreakdown.js';
import { t } from '../../../i18n/index.js';
import { explainOf } from '../base/effectExplain.js';
import {
    EFFECT_GLYPH, TONE_COLOUR, badgeText, badgeTone, badgeTip, amountColour, effectAmountText
} from './effectBadgeText.js';

/**
 * The Token card's effect badges (brief 600, the owner's look A): chips of an icon and a total,
 * laid out as a stat block three to a row, each hoverable for its sources. Everything shown comes
 * from `effectBreakdown`.
 */

/** Badges to a row: two rows hold a busy card's six. */
export const BADGE_COLUMNS = 3;

/** A chip inside a ribbon keeps the ribbon's click (its Encyclopedia link) to itself. */
const stop = (e) => e.stopPropagation();

/** One hover line: a name on the left, its amount on the right. */
const TipLine = ({ name, amount, colour, ...rest }) => (
    <div className="flex justify-between gap-4 ui-text-body" {...rest}>
        <span className="text-white/70">{name}</span>
        <span className="font-bold tabular-nums whitespace-nowrap" style={{ color: colour }}>{amount}</span>
    </div>
);

/** A badge's hover: what the effect means, one line per source, then the total, and the limit note when one holds it. */
const BadgeTipBody = ({ badge, extra }) => {
    const tip = badgeTip(badge);
    const explains = explainOf(badge.type)?.text;
    return (
        <div className="flex flex-col" data-badge-tip={badge.key}>
            {explains && <span className="ui-text-small text-white/70 mb-0.5" data-badge-tip-explains>{explains}</span>}
            {tip.lines.map(line => (
                <TipLine key={line.key} name={line.name} amount={line.amount} colour={amountColour(line.value)} data-badge-tip-source={line.key} />
            ))}
            <div className="flex justify-between gap-4 ui-text-body font-bold text-white border-t-2 border-white/15 mt-0.5 pt-0.5" data-badge-tip-total>
                <span>{t('effectBadges.card.total')}</span>
                <span className="tabular-nums" style={{ color: amountColour(tip.total.value) }}>{tip.total.amount}</span>
            </div>
            {tip.note && <span className="ui-text-small" style={{ color: TONE_COLOUR.held }} data-badge-tip-limit>{tip.note}</span>}
            {extra && <span className="ui-text-small text-white/70">{extra}</span>}
        </div>
    );
};

const TipTitle = ({ glyph, children }) => (
    <span className="inline-flex items-center gap-1.5">
        <PixelGlyph name={glyph} />
        {children}
    </span>
);

/** Lucky's hover adds the rare table's chance before and with it. */
const luckyExtra = (badge) => (badge.key === EFFECT_KEY.LUCKY
    ? t('effectBadges.card.luckyBase', { base: effectAmountText(UNIT.CHANCE, badge.base), final: effectAmountText(UNIT.CHANCE, badge.final) })
    : null);

/**
 * One chip: the effect's icon and the amount that counts, gold when a limit holds it. `small` is
 * the item line's edition.
 */
export const EffectChip = ({ badge, small = false, className }) => {
    const tone = badgeTone(badge);
    return (
        <Tooltip title={<TipTitle glyph={EFFECT_GLYPH[badge.key]}>{badge.name}</TipTitle>} content={<BadgeTipBody badge={badge} extra={luckyExtra(badge)} />} maxWidth={360}>
            <span
                data-effect-badge={badge.key}
                data-effect-badge-item={badge.itemId}
                data-effect-badge-held={badge.held ? 'true' : undefined}
                // ⚠️ An empty title hides the native title of a ribbon the chip sits in.
                data-tip=""
                onClick={stop}
                style={badge.held ? { borderColor: 'color-mix(in srgb, var(--color-ui-gold) 70%, transparent)' } : undefined}
                className={cn(
                    'inline-flex items-center bg-black/65 cursor-help tabular-nums font-bold whitespace-nowrap',
                    small ? 'gap-0.5 px-0.5 border ui-text-small shrink-0' : 'gap-1 pl-0.5 pr-1 border-2 ui-text-body min-w-0',
                    !badge.held && 'border-white/20',
                    className
                )}
            >
                <PixelGlyph name={EFFECT_GLYPH[badge.key] || 'unknown'} scale={small ? 1 : 2} className="text-white" />
                <span data-effect-badge-amount style={{ color: TONE_COLOUR[tone] }}>{badgeText(badge)}</span>
            </span>
        </Tooltip>
    );
};

/**
 * The badge row under the stats line: the Token's badges in the Effect names list's order. A
 * working hero's gear, perks and carried effects count in them like any other source. Nothing
 * when nothing boosts the Token.
 */
export const EffectBadgeGrid = ({ breakdown }) => {
    if (!breakdown?.effects?.length) return null;
    const { effects } = breakdown;
    return (
        <div
            data-effect-badges
            className="grid gap-1 mt-0.5"
            style={{ gridTemplateColumns: `repeat(${BADGE_COLUMNS}, minmax(0, 1fr))` }}
        >
            {effects.map(badge => <EffectChip key={badge.key} badge={badge} />)}
        </div>
    );
};

/** The item line's chips for one item (Double Item on an output, Efficiency on a need), or null. */
export const ItemBadges = ({ line }) => {
    if (!line?.effects?.length) return null;
    return (
        <span className="inline-flex items-center gap-1 shrink-0 mr-1" data-item-badges={line.itemId}>
            {line.effects.map(badge => <EffectChip key={badge.key} badge={badge} small />)}
        </span>
    );
};
