import { useEscapeLayer } from '../../utils/escapeLayers.js';
import { cn } from '../../utils/cn.js';
import { Tooltip } from '../base/Tooltip.jsx';
import { TokenSprite, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { t } from '../../../i18n/index.js';
import { MasteryDial } from './MasteryDial.jsx';

/**
 * A Laboratory's card (`laboratoryCard.js` says what): the kind it studies with Change kind, its
 * mastery, and the list of kinds in reach the card flips to, as a station's card flips to its
 * recipes; and the mastery section a node's own card shows. Nearly the Hideout's card
 * (`HideoutCard.jsx`).
 */

const GOLD = 'var(--color-ui-gold)';

const Section = ({ children, className, ...rest }) => (
    <section className={cn('px-2 py-1.5 flex flex-col gap-1 border-t-2 border-white/15 first:border-t-0', className)} {...rest}>
        {children}
    </section>
);

const Heading = ({ children }) => (
    <span className="ui-text-small font-bold gi-caps tracking-wider text-gi-muted">{children}</span>
);

/** One kind: its art, its name and the level a study of it asks in Science. */
const NodeName = ({ node, skillName }) => (
    <span className="flex items-center gap-2 min-w-0">
        <span className="w-8 h-8 shrink-0 flex items-center justify-center bg-black border border-white/10">
            <TokenSprite typeId={node.typeId} surface={TOKEN_SURFACE.CATALOGUE} alt="" />
        </span>
        <span className="flex flex-col min-w-0 leading-tight">
            <span className="ui-text-body font-bold text-white truncate">{node.name}</span>
            {node.level != null && <span className="ui-text-small text-gi-muted">{skillName} {node.level}</span>}
        </span>
    </span>
);

/**
 * A kind's mastery (the owner's pick A): the dial, its level in the middle and a ring of gold to the
 * next level, beside it the kind's name, the XP into the level and the next step of the ladder with
 * its buff (its rules on hover), or that the kind is fully mastered. The steps held on hover over
 * the dial and the name. `title`: the section's heading.
 */
export const MasterySection = ({ mastery, title = 'Mastery' }) => {
    if (!mastery) return null;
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

/** The study: the kind it studies, the hero's level against it, Change kind. */
export const StudySection = ({ block, onChangeNode }) => (
    <Section data-card-block="study">
        <Heading>Studies</Heading>
        {block.node
            ? <span data-card-study-node={block.node.typeId}><NodeName node={block.node} skillName={block.skillName} /></span>
            : (
                <span data-card-study-none className="ui-text-body" style={{ color: GOLD }}>
                    {block.lost ? 'It cannot study its kind' : 'No kind chosen'}
                </span>
            )}
        {block.away && (
            <span data-card-study-away className="ui-text-small text-gi-muted">
                {block.node?.inReach ? `No ${block.node.name} in reach is ready: the study waits for one` : `No ${block.node?.name || 'Token of its kind'} in reach: the study waits for one`}
            </span>
        )}
        {block.hero && block.hero.level < block.hero.needs && (
            <span data-card-study-short className="ui-text-small" style={{ color: GOLD }}>
                {block.hero.name}&apos;s {block.skillName} {block.hero.level} is below its {block.hero.needs}
            </span>
        )}
        {block.change && (
            <button
                type="button"
                data-card-change-node
                onClick={(e) => { e.stopPropagation(); onChangeNode?.(); }}
                className="ui-frame-chamfer self-start px-3 py-1 ui-text-body font-bold cursor-pointer"
                style={{ color: GOLD }}
            >
                {block.change.label}
            </button>
        )}
    </Section>
);

const REFUSAL_TEXT = Object.freeze({ level: 'Needs a higher Laboratory', mastered: 'Mastered' });

/**
 * The kinds in reach a Laboratory can study, nearest first: one click picks one. A kind above the
 * Laboratory's level or fully mastered is shown, greyed, and cannot be picked.
 */
export const NodeList = ({ block, onChoose, onBack }) => {
    useEscapeLayer(!!onBack, () => onBack?.());
    return (
        <div data-node-list className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
                <span className="flex-1 ui-text-body font-bold text-white">Kinds in reach</span>
                {onBack && (
                    <button
                        type="button"
                        data-node-back
                        onClick={(e) => { e.stopPropagation(); onBack(); }}
                        className="shrink-0 bg-black/65 px-2 py-1 ui-text-body text-gi-muted hover:text-white cursor-pointer"
                    >
                        Back
                    </button>
                )}
            </div>
            <div className="bg-black/65 py-1 flex flex-col">
                {!block.options.length && (
                    <div data-node-empty className="px-2 py-3 ui-text-body text-gi-muted">
                        Nothing in reach to study. Set the Laboratory near a vein, a tree, a bush, a Field, a Fishing Spot or an enemy.
                    </div>
                )}
                {block.options.map(o => {
                    const pickable = !o.refusal;
                    return (
                        <button
                            key={o.id}
                            type="button"
                            disabled={!pickable}
                            data-node-option={o.id}
                            data-node-refusal={o.refusal || undefined}
                            data-node-selected={o.id === block.node?.id ? 'true' : undefined}
                            onClick={(e) => { e.stopPropagation(); if (pickable) onChoose(o.id); }}
                            className={cn(
                                'flex items-center gap-2 px-2 py-1 text-left',
                                pickable ? 'cursor-pointer hover:bg-white/10' : 'opacity-50 cursor-default',
                                o.id === block.node?.id && 'outline outline-2 outline-white'
                            )}
                        >
                            <NodeName node={o} skillName={block.skillName} />
                            <span className="flex-1" />
                            {o.refusal
                                ? <span className="ui-text-small text-gi-muted">{REFUSAL_TEXT[o.refusal]}</span>
                                : <span className="ui-text-small text-gi-muted tabular-nums">Mastery {o.masteryLevel}</span>}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};
