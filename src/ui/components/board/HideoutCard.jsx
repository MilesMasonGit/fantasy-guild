import { cn } from '../../utils/cn.js';
import { Tooltip } from '../base/Tooltip.jsx';
import { EntityRibbon } from '../base/EntityRibbon.jsx';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { TargetChoice, TargetList } from './TargetSelector.jsx';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { chanceText } from '../../../utils/Formatters.js';
import { lookUpRibbon } from '../encyclopedia/encyclopediaLink.js';
import { lastTheftText } from './hideoutCard.js';

/**
 * A Hideout's card (`hideoutCard.js` says what): the camp it robs with Change camp, a guard on it,
 * the odds the hero on it is caught, its last theft, and what a theft takes; and the list of camps
 * in reach the card flips to. The pick and the list are the shared target selector
 * (`TargetSelector.jsx`), as a Laboratory's.
 */

const GOLD = 'var(--color-ui-gold)';
const itemName = (id) => getItem(id)?.name || id;

const Section = ({ children, className, ...rest }) => (
    <section className={cn('px-2 py-1.5 flex flex-col gap-1 border-t-2 border-white/15 first:border-t-0', className)} {...rest}>
        {children}
    </section>
);

const Heading = ({ children }) => (
    <span className="ui-text-small font-bold gi-caps tracking-wider text-gi-muted">{children}</span>
);

/** A camp as the target selector shows it: its name and the Crime level a thief is measured against. */
const campTarget = (camp) => ({ ...camp, sub: camp.crimeLevel != null ? `Crime ${camp.crimeLevel}` : null });

/** The caught odds: the hero's, or the curve's even chance with nobody on it. */
const CaughtLine = ({ block }) => {
    if (!block.camp) return null;
    const { caught, curve, skillName } = block;
    if (caught) {
        const tip = `${caught.heroName}'s ${skillName} ${caught.thiefLevel} against the camp's ${caught.campLevel}: caught on ${chanceText(caught.chance)} of thefts. Below the camp's level often, above it rarely.`;
        return (
            <Tooltip title={tip}>
                <span data-card-theft-caught={caught.chance} className="ui-text-body text-gi-text cursor-help">
                    Caught <span className="font-bold tabular-nums" style={{ color: caught.chance > curve.evenChance ? GOLD : undefined }}>{chanceText(caught.chance)}</span>
                </span>
            </Tooltip>
        );
    }
    return (
        <span data-card-theft-caught="even" className="ui-text-small text-gi-muted">
            Caught {chanceText(curve.evenChance)} at the camp&apos;s own {skillName} level; more below it, less above
        </span>
    );
};

/** The theft: the camp it robs, its guard, the odds, the last theft, Change camp (the target selector's face). */
export const TheftSection = ({ block, onChangeCamp }) => (
    <TargetChoice
        mark="camp"
        block="theft"
        heading="Robs"
        chosen={block.camp ? campTarget(block.camp) : null}
        chosenAttr={block.camp ? { 'data-card-theft-camp': block.camp.typeId } : null}
        noneText={block.lost ? 'Its camp is out of reach' : 'No camp chosen'}
        noneAttr={{ 'data-card-theft-none': '' }}
        changeLabel={block.change?.label}
        onChange={onChangeCamp}
    >
        {block.guard && (
            <span data-card-theft-guard={block.guard.typeId} className="ui-text-body" style={{ color: GOLD }}>
                Guarded: a {block.guard.name} caught a thief and stands on it until beaten
            </span>
        )}
        <CaughtLine block={block} />
        {block.last && (
            <span data-card-theft-last={block.last.caught ? 'caught' : 'stole'} className="ui-text-small text-gi-muted">
                Last: {lastTheftText(block.last, itemName)}
            </span>
        )}
    </TargetChoice>
);

/** What a theft at the chosen camp takes, each line at its chance, then its rare finds. */
export const StealsSection = ({ block, rare }) => {
    if (!block.steals.length && !rare) return null;
    return (
        <Section data-card-block="steals">
            <Heading>Steals</Heading>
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
            {rare}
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
        title="Camps in reach"
        options={block.options.map(o => ({
            ...campTarget(o),
            aside: (
                <>
                    {o.guarded && <span data-camp-guarded className="ui-text-small" style={{ color: GOLD }}>Guarded</span>}
                    <span className="flex items-center gap-0.5">
                        {o.steals.map(id => <ItemIcon key={id} item={id} size={24} title={itemName(id)} />)}
                    </span>
                </>
            )
        }))}
        selectedId={block.camp?.id}
        emptyText="No camp in reach to rob. Set the Hideout near an enemy camp; bosses are never robbed."
        onChoose={onChoose}
        onBack={onBack}
    />
);
