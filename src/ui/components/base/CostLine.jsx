import { EntityRibbon } from './EntityRibbon.jsx';
import { SkillIcon } from './SkillIcon.jsx';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { countShort, countFull } from '../../../utils/Formatters.js';
import { t } from '../../../i18n/index.js';
import { GREY_OFF } from '../../utils/greys.js';

/**
 * The two lines every full cost list uses (the Atlas Price, a Token card's Requires, the Guild Hall
 * upgrade, the recipe card): the shared item bar with its own colours, so a cost reads as a cost.
 * The outline and the bar's tint carry the colour; every number is white, so a red or greyed line
 * still reads at a glance. Small hover boxes and compact pills keep sprites only.
 */

/** Each look: the bar's fill, its outline, the name's colour. */
export const COST_LOOK = {
    enough: { bg: '#0e1d14', line: 'var(--color-ui-green)', name: '#f8fafc' },
    short: { bg: '#220e13', line: 'var(--color-ui-red)', name: '#f8fafc' },
    met: { bg: '#0e1730', line: '#4d7cff', name: '#f8fafc' },
    // The met look seen through the owner's off grey, worked out once: a filter over the whole bar
    // would grey the level too, and the level stays white.
    unmet: { bg: '#0c0f11', line: '#424e5b', name: '#898c8c' }
};

/** The number on the bar and in the line under it. */
export const COST_NUMBER = 'var(--color-ui-white)';
/** The words of the line under the bar ("In bank:"), a step quieter than its number. */
export const COST_UNDER_WORDS = 'rgba(255, 255, 255, 0.8)';

/** Whether the skill line shows its "Best hero: 12" line under the bar. */
export const SHOW_BEST_HERO = true;

/** The under-line starts under the name: the bar's padding and edge, the sprite box, the gap. */
const UNDER_INDENT_PX = 50;

/** The bar's colours as a style: the 1 px border and a 1 px inset ring make a 2 px outline without moving the bar's contents. */
const barStyle = (look) => ({
    background: look.bg,
    borderColor: look.line,
    boxShadow: `inset 0 0 0 1px ${look.line}`
});

/** A text with one white number in it: the template's words around the number, the number itself white. */
const WordsWithNumber = ({ text, mark, number }) => {
    const [before, after = ''] = text.split(mark);
    return (
        <>
            {before}
            <span data-cost-under-number style={{ color: COST_NUMBER }}>{number}</span>
            {after}
        </>
    );
};

/** The plain line under a bar: words and a short number, the exact number in the game's tooltip unless `tip` is false. */
const UnderLine = ({ textKey, short, exact, kind, tip = true }) => {
    const mark = '\u0001';
    return (
        <div
            data-cost-under={kind}
            data-tip={tip ? t(textKey, { amount: exact }) : undefined}
            className="ui-text-small leading-tight pt-0.5 tabular-nums"
            style={{ color: COST_UNDER_WORDS, paddingLeft: UNDER_INDENT_PX }}
        >
            <WordsWithNumber text={t(textKey, { amount: mark })} mark={mark} number={short} />
        </div>
    );
};

/**
 * An item cost: sprite, name and the amount needed (short, exact on hover), outlined green when the
 * Bank has enough and red when not; "In bank: 1k" under it. Its hover is the item's tooltip, `note`
 * under it. `onInspect` and `onClick` as the bar's. Coins are an item like any other here.
 */
export const ItemCostLine = ({ itemId, need, have, note, onInspect, onClick, badge, ...rest }) => {
    const enough = have >= need;
    const look = enough ? COST_LOOK.enough : COST_LOOK.short;
    return (
        <div data-cost-line="item" data-cost-item={itemId} data-cost-enough={enough ? 'true' : 'false'} {...rest}>
            <EntityRibbon
                kind="item"
                id={itemId}
                amount={need}
                countClassName="text-[var(--color-ui-white)]"
                title={note}
                badge={badge}
                size="sm"
                wrap
                onInspect={onInspect}
                onClick={onClick}
                style={barStyle(look)}
            />
            <UnderLine textKey="costLine.inBank" kind="bank" short={countShort(have)} exact={countFull(have)} />
        </div>
    );
};

/**
 * A skill requirement: the skill's icon and name and the level needed, outlined blue when a hero
 * meets it and greyed when not; "Best hero: 12" under it while `SHOW_BEST_HERO`. `best` is the
 * highest level among the heroes who count. `tips` false drops its hovers, for a line inside a
 * hover box.
 */
export const SkillNeedLine = ({ skillId, need, best, tips = true, ...rest }) => {
    const met = best >= need;
    const look = met ? COST_LOOK.met : COST_LOOK.unmet;
    const name = getSkill(skillId)?.name || skillId;
    const icon = <SkillIcon skillId={skillId} size={32} />;
    return (
        <div data-cost-line="skill" data-cost-skill={skillId} data-cost-met={met ? 'true' : 'false'} {...rest}>
            <EntityRibbon
                kind="item"
                name={met ? name : <span style={{ color: look.name }}>{name}</span>}
                icon={met ? icon : <span data-grey="off" className="inline-flex" style={{ filter: GREY_OFF }}>{icon}</span>}
                countText={<span style={{ color: COST_NUMBER }}>{t('costLine.level', { level: need })}</span>}
                title={tips ? name : null}
                size="sm"
                wrap
                style={barStyle(look)}
            />
            {SHOW_BEST_HERO && (
                <UnderLine textKey="costLine.bestHero" kind="best" short={countShort(best)} exact={countFull(best)} tip={tips} />
            )}
        </div>
    );
};
