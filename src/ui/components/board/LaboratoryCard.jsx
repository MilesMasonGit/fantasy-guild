import { createContext, useContext } from 'react';
import { Tooltip } from '../base/Tooltip.jsx';
import { TargetChoice, TargetList } from './TargetSelector.jsx';
import { Section, Heading } from './cardParts.jsx';
import { t } from '../../../i18n/index.js';
import { MasteryDial } from './MasteryDial.jsx';

/**
 * A Laboratory's card (`laboratoryCard.js` says what): the kind it studies with Change Target, its
 * mastery, and the list of kinds in reach the card flips to, as a station's card flips to its
 * recipes; and the mastery section a node's own card shows. The pick and the list are the shared
 * target selector (`TargetSelector.jsx`), as a Hideout's.
 */

const GOLD = 'var(--color-ui-gold)';

/** A kind as the target selector shows it: its name and the level a study of it asks in Science. */
const kindTarget = (node, skillName) => ({ ...node, sub: node.level != null ? t('laboratoryCard.kindLevel', { skill: skillName, level: node.level }) : null });

/**
 * A kind's mastery (the owner's pick A): the dial, its level in the middle and a ring of gold to the
 * next level, beside it the kind's name, the XP into the level and the next step of the ladder with
 * its buff (its rules on hover), or that the kind is fully mastered. The steps held on hover over
 * the dial and the name. `title`: the section's heading.
 */
/** Provided true around a card that must leave its mastery section out (the Encyclopedia's pane: its toolbar shows the dial). */
export const MasteryHiddenContext = createContext(false);

export const MasterySection = ({ mastery, title = t('laboratoryCard.mastery') }) => {
    const hidden = useContext(MasteryHiddenContext);
    if (!mastery || hidden) return null;
    const held = mastery.held.map(s => `${s.level}: ${s.buff}`);
    const heldTip = held.length
        ? [t('science.card.held', { kind: mastery.name }), ...held]
        : [t('science.card.noneHeld', { kind: mastery.name })];
    return (
        <Section data-card-block="mastery" data-mastery-kind={mastery.kind}>
            <Heading>{title}</Heading>
            <div className="flex items-center gap-3">
                <Tooltip lines={heldTip}>
                    <span className="cursor-help inline-flex"><MasteryDial mastery={mastery} /></span>
                </Tooltip>
                <div className="flex flex-col min-w-0 leading-tight gap-0.5">
                    <Tooltip lines={heldTip}>
                        <span data-mastery-name className="ui-text-body text-white cursor-help break-words">{t('science.card.name', { kind: mastery.name })}</span>
                    </Tooltip>
                    {mastery.mastered ? (
                        <span data-mastery-full className="ui-text-small" style={{ color: GOLD }}>{t('science.card.full')}</span>
                    ) : (
                        <>
                            <span data-mastery-xp className="ui-text-small text-gi-muted tabular-nums">
                                {t('science.card.xp', { into: Number(mastery.intoLevel || 0).toLocaleString('en-US'), need: Number(mastery.levelXp || 0).toLocaleString('en-US') })}
                            </span>
                            {mastery.next && (
                                <Tooltip lines={mastery.next.lines}>
                                    <span data-mastery-next={mastery.next.level} className="ui-text-small text-gi-muted cursor-help">
                                        {t('science.card.next', { level: mastery.next.level })}<span style={{ color: GOLD }}>{mastery.next.buff}</span>
                                    </span>
                                </Tooltip>
                            )}
                        </>
                    )}
                </div>
            </div>
        </Section>
    );
};

/** The study: the kind it studies, the hero's level against it, Change Target (the target selector's face). */
export const StudySection = ({ block, onChangeNode }) => (
    <TargetChoice
        mark="node"
        block="study"
        heading={t('laboratoryCard.studies')}
        // No level under the kind: the stat line's level is the kind's (`laboratoryCard.js`).
        chosen={block.node || null}
        chosenAttr={block.node ? { 'data-card-study-node': block.node.typeId } : null}
        noneText={block.lost ? t('laboratoryCard.cannotStudy') : t('laboratoryCard.noKind')}
        noneAttr={{ 'data-card-study-none': '' }}
        changeLabel={block.change?.label}
        onChange={onChangeNode}
    >
        {block.away && (
            <span data-card-study-away className="ui-text-small text-gi-muted">
                {block.node?.inReach ? t('laboratoryCard.awayReady', { name: block.node.name }) : t('laboratoryCard.away', { name: block.node?.name || t('laboratoryCard.ofItsKind') })}
            </span>
        )}
        {block.hero && block.hero.level < block.hero.needs && (
            <span data-card-study-short className="ui-text-small" style={{ color: GOLD }}>
                {t('laboratoryCard.heroShort', { name: block.hero.name, skill: block.skillName, level: block.hero.level, needs: block.hero.needs })}
            </span>
        )}
    </TargetChoice>
);

const REFUSAL_KEY = Object.freeze({ level: 'laboratoryCard.refusalLevel', mastered: 'laboratoryCard.refusalMastered' });

/**
 * The kinds in reach a Laboratory can study, nearest first (the target selector's list): one click
 * picks one. A kind above the Laboratory's level or fully mastered is shown, greyed, and cannot be
 * picked.
 */
export const NodeList = ({ block, onChoose, onBack }) => (
    <TargetList
        mark="node"
        title={t('laboratoryCard.kindsInReach')}
        options={block.options.map(o => ({
            ...kindTarget(o, block.skillName),
            refusalText: o.refusal && REFUSAL_KEY[o.refusal] ? t(REFUSAL_KEY[o.refusal]) : null,
            aside: <span className="ui-text-small text-gi-muted tabular-nums">{t('laboratoryCard.masteryLevel', { level: o.masteryLevel })}</span>
        }))}
        selectedId={block.node?.id}
        emptyText={t('laboratoryCard.nothingInReach')}
        onChoose={onChoose}
        onBack={onBack}
    />
);
