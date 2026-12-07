import { Tooltip } from '../base/Tooltip.jsx';
import { EntityRibbon } from '../base/EntityRibbon.jsx';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { TargetChoice, TargetList } from './TargetSelector.jsx';
import { Section, Heading } from './cardParts.jsx';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { chanceText } from '../../../utils/Formatters.js';
import { lookUpRibbon } from '../encyclopedia/encyclopediaLink.js';
import { t } from '../../../i18n/index.js';

/**
 * A Hideout's card (`hideoutCard.js` says what): the camp it robs with Change Target, a guard on it,
 * the odds the hero on it is caught, its last theft, and what a theft takes; and the list of camps
 * in reach the card flips to. The pick and the list are the shared target selector
 * (`TargetSelector.jsx`), as a Laboratory's.
 */

const GOLD = 'var(--color-ui-gold)';
const itemName = (id) => getItem(id)?.name || id;

/** A camp as the target selector shows it: its name and the Crime level a thief is measured against. */
const campTarget = (camp) => ({ ...camp, sub: camp.crimeLevel != null ? t('hideoutCard.crimeLevel', { level: camp.crimeLevel }) : null });

/**
 * The one line under the camp (owner 2026-11-30): the chance to be caught, the hero's on it, or
 * with nobody on it the curve's even chance; the hover says how it was reached. A guard on the camp
 * is the Hideout's '!' and the list's Guarded; the last theft is its bubble on the mat.
 */
const CaughtLine = ({ block }) => {
    if (!block.camp) return null;
    const { caught, curve, skillName } = block;
    const chance = caught ? caught.chance : curve.evenChance;
    const tip = caught
        ? t('hideoutCard.caughtTip', { hero: caught.heroName, skill: skillName, thief: caught.thiefLevel, camp: caught.campLevel, chance: chanceText(caught.chance) })
        : t('hideoutCard.caughtTipEven', { chance: chanceText(curve.evenChance), skill: skillName });
    return (
        <Tooltip title={tip}>
            <span data-card-theft-caught={caught ? caught.chance : 'even'} className="ui-text-body text-gi-text cursor-help">
                {t('hideoutCard.caught')} <span className="font-bold tabular-nums" style={{ color: caught && caught.chance > curve.evenChance ? GOLD : undefined }}>{chanceText(chance)}</span>
            </span>
        </Tooltip>
    );
};

/** The theft: the camp it robs with its Crime level, the chance to be caught, Change Target (the target selector's face). */
export const TheftSection = ({ block, onChangeCamp }) => (
    <TargetChoice
        mark="camp"
        block="theft"
        heading={t('hideoutCard.stealsFrom')}
        chosen={block.camp ? campTarget(block.camp) : null}
        chosenAttr={block.camp ? { 'data-card-theft-camp': block.camp.typeId } : null}
        noneText={block.lost ? t('hideoutCard.campLost') : t('hideoutCard.noCamp')}
        noneAttr={{ 'data-card-theft-none': '' }}
        changeLabel={block.change?.label}
        onChange={onChangeCamp}
    >
        <CaughtLine block={block} />
    </TargetChoice>
);

/** What a theft at the chosen camp takes, each line at its chance: a Hideout's Loot (its Rare Loot is the card's own section). */
export const StealsSection = ({ block }) => {
    if (!block.steals.length) return null;
    return (
        <Section data-card-block="steals">
            <Heading>{t('hideoutCard.loot')}</Heading>
            {block.steals.map(s => (
                <EntityRibbon
                    key={s.itemId}
                    kind="item"
                    id={s.itemId}
                    minQty={s.min}
                    maxQty={s.max}
                    chance={chanceText(s.chance)}
                    data-card-steal={s.itemId}
                    size="sm"
                    wrap
                    onInspect={lookUpRibbon}
                />
            ))}
        </Section>
    );
};

/**
 * The camps in reach a Hideout can rob, nearest first (the target selector's list): one click picks
 * one. A guarded camp can be picked (it is robbed once its guard is beaten) and says so.
 */
export const CampList = ({ block, onChoose, onBack }) => (
    <TargetList
        mark="camp"
        title={t('hideoutCard.campsInReach')}
        options={block.options.map(o => ({
            ...campTarget(o),
            aside: (
                <>
                    {o.guarded && <span data-camp-guarded className="ui-text-small" style={{ color: GOLD }}>{t('hideoutCard.guarded')}</span>}
                    <span className="flex items-center gap-0.5">
                        {o.steals.map(id => <ItemIcon key={id} item={id} size={24} title={itemName(id)} />)}
                    </span>
                </>
            )
        }))}
        selectedId={block.camp?.id}
        emptyText={t('hideoutCard.noCampInReach')}
        onChoose={onChoose}
        onBack={onBack}
    />
);
