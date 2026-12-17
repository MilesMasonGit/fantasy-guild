import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '../../utils/cn.js';
import { getTokenType, tokenName } from '../../../config/registries/tokenRegistry.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { EntityRibbon } from '../base/EntityRibbon.jsx';
import { ItemCostLine } from '../base/CostLine.jsx';
import { SkillIcon } from '../base/SkillIcon.jsx';
import { Tooltip } from '../base/Tooltip.jsx';
import { EffectName } from '../base/EffectName.jsx';
import { explainLinesOf } from '../base/effectExplain.js';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { PixelBook } from '../base/PixelBook.jsx';
import { LandmarkBlock } from '../drawer/LandmarkBlock.jsx';
import { LeaveMatControl, DemolishButton } from '../drawer/LeaveMatControl.jsx';
import { useTokenDetail } from './useTokenDetail.js';
import { subscribeToken } from './tokenEvents.js';
import { CARD_BLOCK, tokenCardModel, drivenBy, activityOf } from './tokenCard.js';
import { CARD_SECTION, inLayoutOrder, layoutOf } from './cardLayouts.js';
import { Section, Heading, CARD_TITLE_TEXT } from './cardParts.jsx';
import { ScrollingName } from '../base/ScrollingName.jsx';
import { RecipeChoice } from './RecipeSelector.jsx';
import { lengthText, chanceText, countFull } from '../../../utils/Formatters.js';
import { ArrowScrollList, PixelTriangle } from '../base/ArrowScrollList.jsx';
import { BOARD_EVENTS } from '../../../systems/board/boardEvents.js';
import * as BoardState from '../../../systems/board/BoardState.js';
import * as StationRecipe from '../../../systems/board/StationRecipe.js';
import * as Summons from '../../../systems/board/Summons.js';
import { GameState } from '../../../state/GameState.js';
import { RecipeList, RECIPE_LIST_MIN_PX, RECIPE_PANEL_PX } from './RecipeList.jsx';
import { PlantingList } from './PlantingList.jsx';
import * as Planting from '../../../systems/board/Planting.js';
import * as Demolition from '../../../systems/board/Demolition.js';
import { takeClearAsk, onClearAsk } from './clearAsk.js';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { takeRecipeListRequest, onRecipeListRequest } from './recipeFlip.js';
import { CloseX } from '../base/CloseX.jsx';
import { StatCell } from '../base/StatCell.jsx';
import { VitalBar } from '../base/VitalBar.jsx';
import { TokenSprite, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { lookUpRibbon, lookUpToken, lookUpRecipe, lookUpItem } from '../encyclopedia/encyclopediaLink.js';
import { inspectItem } from '../drawer/bankInspection.js';
import { t } from '../../../i18n/index.js';
import { onPoll } from './frameClock.js';
import { openEnemyInspect } from '../combat/fightPanelStore.js';
import { EffectBadgeGrid, EffectChip, ItemBadges } from './EffectBadges.jsx';
import { chanceBreakdownText, effectTagOf, TONE_COLOUR as BADGE_COLOUR } from './effectBadgeText.js';
import { EFFECT_KEY } from '../../../systems/board/EffectBreakdown.js';
import { STAR_COLOUR } from './fx/rareTwinkle.js';
import { levelNeed, skillLevel } from '../../../systems/core/levelNeed.js';
import * as SpawnerSystem from '../../../systems/board/SpawnerSystem.js';
import * as Growth from '../../../systems/board/Growth.js';
import { problemOf, problemText, PROBLEM_COLOUR, PROBLEM_SPRITE, severityOfTone } from './problemMark.js';
import { needsAbout } from './speechBubbles.js';
import { TheftSection, StealsSection, CampList } from './HideoutCard.jsx';
import * as Hideouts from '../../../systems/board/Hideouts.js';
import { StudySection, MasterySection, NodeList } from './LaboratoryCard.jsx';
import * as Laboratories from '../../../systems/board/Laboratories.js';
import { isEnemyDef } from '../../../config/registries/isEnemyDef.js';

/** The activity scenes are 256 px square; they only ever draw at whole multiples of it. */
export const CARD_ART_PX = 256;

/** The card's width in screen pixels. */
export const CARD_WIDTH_PX = 320;

/**
 * The widest the card grows so its two titles (the name, the choice's name) stay on one line
 * with its frame and tail it still stands beside a Token on a 1280 px window.
 * Past it a title is cut with an ellipsis, and slides to its end while hovered (`ScrollingName`).
 */
export const CARD_MAX_WIDTH_PX = 440;
/** The recipe card's least width: its list and the panel beside it, the gap and the card's padding. Wider than any other card. */
export const RECIPE_CARD_MIN_PX = RECIPE_LIST_MIN_PX + RECIPE_PANEL_PX + 6 + 12;

/** How dark the panel over the scene is: low enough that the scene shows, high enough for the text. */
const CARD_PANEL_TINT = 'bg-black/55';

/** How far an arrow press scrolls the card. */
const CARD_SCROLL_STEP_PX = 140;

/** The art's smallest scale on a card. */
const CARD_ART_MIN_SCALE = 2;

/** Clocks move without events: the card re-reads them this often while open. */
const CARD_REFRESH_MS = 1000;

const TONE_COLOUR = {
    warning: 'var(--color-ui-gold)',
    danger: 'var(--color-ui-red)'
};

const skillName = (id) => getSkill(id)?.name || (id ? id.charAt(0).toUpperCase() + id.slice(1) : '');

/** An icon and a number with a hover sentence. */
const Stat = ({ icon, text, tip, tone, ...rest }) => (
    <Tooltip title={tip}>
        <span className="inline-flex items-center gap-1 cursor-help" style={tone ? { color: TONE_COLOUR[tone] } : undefined} {...rest}>
            {icon}
            <span className="tabular-nums font-bold">{text}</span>
        </span>
    </Tooltip>
);

/**
 * What is wrong with the Token, said once: its reason bubble's on the mat, in full, in the same
 * tone (gold waiting, red can't), read each time the card redraws. Nothing when nothing is
 * wrong; a choice waiting is the recipe list the card opens on.
 */
export const ProblemLine = ({ instanceId }) => {
    const instance = BoardState.getTokenById(instanceId);
    if (!instance) return null;
    const problem = problemOf({
        alert: instance.alert || null,
        spawner: SpawnerSystem.spawnerAlertOf(instanceId),
        growth: Growth.growthAlertOf(instanceId),
        heroNeeds: needsAbout(instanceId).map(n => ({ kind: n.reason, severity: severityOfTone(n.tone), text: n.text })),
        typeId: instance.typeId
    });
    const text = problem ? problemText(problem, instanceId) : '';
    if (!text) return null;
    return (
        <Section data-card-block="problem" data-card-problem={problem.kind}>
            <span className="flex items-center gap-1.5 ui-text-body font-bold" style={{ color: PROBLEM_COLOUR[problem.severity] }}>
                <img src={PROBLEM_SPRITE[problem.severity]} alt="" draggable={false} className="w-4 h-4 shrink-0" style={{ imageRendering: 'pixelated' }} />
                {text}
            </span>
        </Section>
    );
};

/** The book: this card's entry in the Encyclopedia. */
const LookUpButton = ({ onClick }) => (
    <button
        type="button"
        data-card-look-up
        data-tip={t('encyclopedia.lookUp')}
        aria-label={t('encyclopedia.lookUp')}
        onClick={(e) => { e.stopPropagation(); onClick(); }}
        className="ui-icon-button shrink-0 w-8 h-8 p-0 bg-transparent border-0 flex items-center justify-center cursor-pointer"
    >
        <PixelBook />
    </button>
);

/**
 * The header: the Token's name on its band, on one line; on a card opened from the mat, Demolish,
 * the book and the X at its right. Over a scene the band is a see-through dark strip, so the scene
 * runs behind it; the name keeps the words' hard black outline.
 */
const NameBlock = ({ name, onClose, onLookUp, instanceId, overArt, enemy = false, onAskClear = null, className }) => (
    <header
        data-card-block="name"
        data-card-band={overArt ? 'scene' : 'plain'}
        className={cn('flex items-center gap-1 pl-2 pr-1 py-1 border-b-2 border-white/30', overArt ? 'bg-black/45' : 'bg-black/80', className)}
    >
        <ScrollingName as="h3" data-card-title textProps={CARD_TITLE_TEXT} className="flex-1 ui-text-title font-bold text-white leading-tight select-text">
            {name}
        </ScrollingName>
        {onClose && instanceId != null && !enemy && <DemolishButton instanceId={instanceId} onAsk={onAskClear} />}
        {onLookUp && <LookUpButton onClick={onLookUp} />}
        {onClose && (
            <CloseX data-card-close onClick={(e) => { e.stopPropagation(); onClose(); }} />
        )}
    </header>
);

/** A station with nothing chosen has no level (null) and no XP: neither cell shows. */
const WorkCells = ({ skillId, level, xp }) => (
    <>
        {level != null && (
            <StatCell caption={t('tokenCardView.level')} className="col-start-1 row-start-1">
                <Stat
                    icon={<SkillIcon skillId={skillId} size={16} />}
                    text={level}
                    tip={levelNeed(skillId, level).text}
                    data-card-skill={skillId}
                />
            </StatCell>
        )}
        {xp > 0 && (
            <StatCell caption={t('tokenCardView.xp')} className="col-start-2 row-start-1">
                <Stat text={`+${countFull(xp)}`} tip={t('tokenCardView.xpTip', { xp: countFull(xp), skill: skillName(skillId) })} />
            </StatCell>
        )}
    </>
);

/** The cycle line's hover: the time and, when something nearby changes it, the time without it. */
const cycleTip = (cycleMs, baseMs) => {
    const shown = lengthText(cycleMs);
    const base = lengthText(baseMs);
    if (!baseMs || shown === base) return t('tokenCardView.cycleTip');
    return t(cycleMs < baseMs ? 'tokenCardView.cycleTipFaster' : 'tokenCardView.cycleTipSlower', { base });
};

/** "8 of 10 left" for a node that comes back full, "8 left" for one with no full count. */
const chargesText = (uses, full) => {
    const left = countFull(uses);
    return full != null ? t('tokenCardView.chargesOf', { left, full: countFull(full) }) : t('tokenCardView.chargesLeft', { left });
};

const CycleCells = ({ cycleMs, baseMs, uses, full }) => (
    <>
        {cycleMs > 0 && (
            <StatCell caption={t('tokenCardView.time')} className="col-start-1 row-start-2">
                <Stat icon={<PixelGlyph name="clock" />} text={lengthText(cycleMs)} tip={cycleTip(cycleMs, baseMs)} data-card-cycle />
            </StatCell>
        )}
        {uses != null && (
            <StatCell caption={t('tokenCardView.charges')} className="col-start-2 row-start-2">
                <Stat
                    icon={<PixelGlyph name="charges" />}
                    text={chargesText(uses, full)}
                    tip={t('tokenCardView.chargesTip', { charges: chargesText(uses, full) })}
                    data-card-charges
                />
            </StatCell>
        )}
    </>
);

const CombatCells = ({ skillId, level, xp }) => (
    <>
        <StatCell caption={t('fight.card.style')}>
            <Stat
                icon={<SkillIcon skillId={skillId} size={16} />}
                text={skillName(skillId)}
                tip={t('fight.card.styleTip', { style: skillName(skillId) })}
                data-card-style={skillId}
            />
        </StatCell>
        <StatCell caption={t('tokenCardView.level')}>
            <Stat
                icon={<SkillIcon skillId={skillId} size={16} />}
                text={level}
                tip={skillLevel(skillId, level).text}
                data-card-skill={skillId}
            />
        </StatCell>
        <StatCell caption={t('tokenCardView.xp')}>
            <Stat text={`+${countFull(xp)}`} tip={t('tokenCardView.xpBeatenTip', { xp: countFull(xp) })} />
        </StatCell>
    </>
);

/** The enemy's health bar on its card, in screen px: the fight window's. */
const CARD_HP_BAR_PX = 14;

/** An enemy's health, as every other health bar: green, amber or red, the number on the bar. */
const HpBar = ({ cur, max }) => (
    <VitalBar data-card-hp value={Math.round(cur)} max={Math.round(max)} height={CARD_HP_BAR_PX} />
);

/** The item line's badges for `itemId` in a breakdown's `outputs` or `inputs`, or nothing. */
const itemBadges = (lines, itemId) => {
    const line = (lines || []).find(l => l.itemId === itemId);
    return line ? <ItemBadges line={line} /> : undefined;
};

/**
 * An enemy's card keeps it light: this button opens the fight window on the enemy at rest, where
 * its whole fight numbers are.
 */
const FightStatsButton = ({ typeId }) => (
    <button
        type="button"
        data-card-fight-stats={typeId}
        data-tip={t('tokenCardView.fightStatsTip')}
        onClick={(e) => { e.stopPropagation(); openEnemyInspect(typeId, e.currentTarget.getBoundingClientRect()); }}
        className="ui-frame-chamfer self-start px-3 py-1 ui-text-body font-bold cursor-pointer"
        style={{ color: 'var(--color-ui-gold)' }}
    >
        {t('tokenCardView.fightStats')}
    </button>
);

/**
 * The basic information in one block: as many cells to a row as fit, the HP bar across the top,
 * the effect badges under them; on an enemy's card from the mat, the button to its fight numbers.
 */
const StatsSection = ({ blocks, effects, fightStatsOf = null }) => {
    const hp = blocks.find(b => b.id === CARD_BLOCK.HP);
    const combat = blocks.find(b => b.id === CARD_BLOCK.COMBAT);
    const cells = blocks.filter(b => b.id !== CARD_BLOCK.HP && !(b.id === CARD_BLOCK.WORK && b.level == null && !(b.xp > 0)));
    return (
        <Section data-card-block="stats">
            {hp && <HpBar cur={hp.cur} max={hp.max} />}
            {cells.length > 0 && (
                // Level, XP, Time and Charges keep their own places in two columns; a Token without one leaves its cell empty.
                <div className={cn('grid gap-x-2 gap-y-1', combat ? 'grid-cols-[repeat(auto-fit,minmax(56px,1fr))]' : 'grid-cols-2')}>
                    {cells.map(block => {
                        if (block.id === CARD_BLOCK.COMBAT) return <CombatCells key="combat" {...block} />;
                        if (block.id === CARD_BLOCK.WORK) return <WorkCells key="work" {...block} />;
                        return <CycleCells key="cycle" {...block} />;
                    })}
                </div>
            )}
            {combat?.kinds?.length > 0 && (
                <span data-card-kinds className="ui-text-small text-gi-muted">{t('fight.card.kinds')}: <span className="text-gi-text">{combat.kinds.join(', ')}</span></span>
            )}
            <EffectBadgeGrid breakdown={effects} />
            {combat && fightStatsOf && <FightStatsButton typeId={fightStatsOf} />}
        </Section>
    );
};

/**
 * A Many Hands station's second recipe's cycle: a thin bar on the card (never on the mat), filled
 * from the engine's `SECOND_PROGRESS` without a redraw, started from where the cycle stood when the
 * card drew.
 */
const SecondProgress = ({ instanceId, elapsedMs, cycleMs }) => {
    const fill = useRef(null);
    const start = cycleMs > 0 ? Math.min(100, (elapsedMs / cycleMs) * 100) : 0;
    useEffect(() => subscribeToken(BOARD_EVENTS.SECOND_PROGRESS, instanceId, (p) => {
        if (fill.current) fill.current.style.width = `${Math.max(0, Math.min(100, Number(p?.percent) || 0))}%`;
    }), [instanceId]);
    return (
        <div data-card-second-progress className="h-1.5 bg-black/60 overflow-hidden">
            <div ref={fill} data-card-second-fill className="h-full bg-gi-gold" style={{ width: `${start}%` }} />
        </div>
    );
};

/**
 * A Many Hands station's second recipe: what it is, its time and its cycle, its
 * own problem in the mark's colour (the mat's mark is the first recipe's), and the button that
 * changes it. Its Requires and Loot follow it.
 */
const SecondRecipeSection = ({ block, instanceId, onChange }) => (
    <Section data-card-block="second" data-card-second-open={block.open ? 'true' : 'false'}>
        <div className="flex items-baseline justify-between gap-2">
            <Heading>{t('tokenCardView.secondRecipe')}</Heading>
            {block.cycleMs > 0 && (
                <Stat icon={<PixelGlyph name="clock" />} text={lengthText(block.cycleMs)} tip={t('tokenCardView.secondCycleTip')} data-card-second-cycle />
            )}
        </div>
        {block.recipeId ? (
            <button
                type="button"
                data-card-second-link={block.recipeId}
                data-tip={t('encyclopedia.lookUp')}
                onClick={(e) => { e.stopPropagation(); lookUpRecipe(block.recipeId); }}
                className="self-start ui-text-body font-bold text-white hover:underline cursor-pointer text-left"
            >
                {block.recipeName}
            </button>
        ) : (
            <span className="ui-text-body" style={{ color: 'var(--color-ui-gold)' }}>{block.change.empty}</span>
        )}
        {block.recipeId && block.open && <SecondProgress instanceId={instanceId} elapsedMs={block.elapsedMs} cycleMs={block.cycleMs} />}
        {block.problem && (
            <span
                data-card-second-problem={block.problem.kind}
                className="flex items-center gap-1.5 ui-text-body font-bold"
                style={{ color: PROBLEM_COLOUR[block.problem.severity] || 'var(--color-ui-gold)' }}
            >
                {PROBLEM_SPRITE[block.problem.severity] && (
                    <img src={PROBLEM_SPRITE[block.problem.severity]} alt="" draggable={false} className="w-4 h-4 shrink-0" style={{ imageRendering: 'pixelated' }} />
                )}
                {block.problem.text}
            </span>
        )}
        <button
            type="button"
            data-card-change-second
            onClick={(e) => { e.stopPropagation(); onChange?.(); }}
            className="ui-frame-chamfer self-start px-3 py-1 ui-text-body font-bold cursor-pointer"
            style={{ color: 'var(--color-ui-gold)' }}
        >
            {block.change.label}
        </button>
    </Section>
);

/** What the work takes: the tools a hero or the spot must have, and the items it uses up. `second`: a Many Hands station's second recipe's. */
const RequiresSection = ({ block, effects, second = false }) => {
    if (!block.needs.length && !block.tools.length) return null;
    return (
        <Section data-card-block={second ? 'second-requires' : 'requires'}>
            <Heading>{t('tokenCardView.requires')}</Heading>
            {block.tools.length > 0 && (
                <div data-card-tools className="flex flex-col gap-1">
                    {block.tools.map(tool => (
                        <EntityRibbon
                            key={tool.typeId || tool.itemId || tool.name}
                            kind={tool.typeId ? 'token' : 'item'}
                            id={tool.typeId || tool.itemId || undefined}
                            name={tool.name}
                            size="sm"
                            wrap
                            countText=""
                            data-card-tool={tool.typeId || tool.itemId || tool.tag}
                            className="bg-transparent border-white/40"
                            onInspect={tool.typeId || tool.itemId ? lookUpRibbon : undefined}
                        />
                    ))}
                </div>
            )}
            {block.needs.length > 0 && (
                <div data-card-needs className="flex flex-col gap-1">
                    {block.needs.map(n => (
                        <ItemCostLine
                            key={n.itemId}
                            itemId={n.itemId}
                            need={n.need}
                            have={n.have}
                            badge={itemBadges(effects?.inputs, n.itemId)}
                            onInspect={lookUpRibbon}
                        />
                    ))}
                </div>
            )}
        </Section>
    );
};

/**
 * One loot row, spelled the same on every card: its quantity and, when under 100 %, its chance. A
 * right-click shows the item in its drawer (the card stays open).
 */
const LootRow = ({ row, badge }) => (
    <EntityRibbon
        kind="item"
        id={row.itemId}
        data-card-loot-row={row.itemId}
        onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            inspectItem(row.itemId);
        }}
        minQty={row.min}
        maxQty={row.max}
        chance={row.chance != null && row.chance < 100 ? chanceText(row.chance) : undefined}
        badge={badge}
        size="sm"
        wrap
        onInspect={lookUpRibbon}
    />
);

/** What a Token drops, as the Loot section: a Token's makes and an enemy's drops read the same. */
const LootSection = ({ rows, effects, blockId = 'makes' }) => (
    <Section data-card-block={blockId}>
        <Heading>{t('tokenCardView.loot')}</Heading>
        <div data-card-makes className="flex flex-col gap-1">
            {rows.map(m => <LootRow key={m.itemId} row={m} badge={itemBadges(effects?.outputs, m.itemId)} />)}
        </div>
    </Section>
);

/** The rare drop table as its own section beside Loot, shut until clicked. */
const RareLootSection = ({ rare, effects }) => (
    <Section data-card-block="rare">
        <RareLoot rare={rare} lucky={luckyOf(effects)} />
    </Section>
);

/** A section per bonus drop source (a potion, a gear piece) the working hero brings. */
function bonusSections(bonus = []) {
    return bonusSources(bonus).map(group => (
        <Section key={group.key} data-card-block="bonus" data-card-bonus-source={group.source}>
            <div className="flex items-baseline justify-between gap-2">
                <Heading>{group.source}</Heading>
                <span data-card-bonus-hero-name className="ui-text-small text-gi-muted truncate">{group.heroName}</span>
            </div>
            <div className="flex flex-col gap-1">
                {group.rows.map((b, i) => (
                    <EntityRibbon
                        key={`${b.itemId}:${i}`}
                        kind="item"
                        id={b.itemId}
                        minQty={b.min}
                        maxQty={b.max}
                        chance={b.chance != null ? chanceText(b.chance) : undefined}
                        data-card-bonus={b.itemId}
                        data-card-bonus-hero={b.heroId}
                        size="sm"
                        wrap
                        onInspect={lookUpRibbon}
                    />
                ))}
            </div>
        </Section>
    ));
}

/** The bonus rows grouped by what brings them (a potion, a gear piece), in the order first met. */
function bonusSources(bonus) {
    const groups = new Map();
    for (const row of bonus) {
        const key = `${row.heroId}|${row.source}`;
        if (!groups.has(key)) groups.set(key, { key, source: row.source, heroName: row.heroName, rows: [] });
        groups.get(key).rows.push(row);
    }
    return [...groups.values()];
}

// Each catch lands one, so the odds stand where a count would.
const CatchRibbons = ({ catches, outputs }) => catches.map(c => (
    <EntityRibbon key={c.itemId} kind="item" id={c.itemId} countText={chanceText(c.chance)} badge={itemBadges(outputs, c.itemId)} size="sm" wrap onInspect={lookUpRibbon} />
));

/** A list that opens on a click, shut to begin with. */
const Collapsed = ({ label, children, ...rest }) => {
    const [open, setOpen] = useState(false);
    return (
        <div className="flex flex-col gap-1" {...rest}>
            <button
                type="button"
                data-card-collapse={open ? 'open' : 'shut'}
                aria-expanded={open}
                onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
                className="flex items-center gap-1.5 self-stretch text-left ui-text-body text-gi-text hover:text-white cursor-pointer"
            >
                <span className="inline-flex" style={open ? undefined : { transform: 'rotate(-90deg)' }}><PixelTriangle dir="down" /></span>
                <span className="font-bold">{label}</span>
            </button>
            {open && <div className="flex flex-col gap-1 pl-3">{children}</div>}
        </div>
    );
};

/** A water's catches: what the hero on it lands now, then the rest shut away by tool. */
const CatchSection = ({ catches: { heroName, setup, unable, groups }, effects }) => (
    <Section data-card-block="catch">
        {setup && (
            <div data-card-catch-setup className="flex flex-col gap-1">
                <Heading>{t('tokenCardView.catches', { hero: heroName })}</Heading>
                <span data-card-catch-gear className="ui-text-small text-gi-muted">
                    {setup.baitName ? t('tokenCardView.toolWithBait', { tool: setup.toolName, bait: setup.baitName }) : t('tokenCardView.toolNoBait', { tool: setup.toolName })}
                </span>
                <CatchRibbons catches={setup.catches} outputs={effects?.outputs} />
            </div>
        )}
        {unable && (
            <span data-card-catch-unable className="ui-text-body" style={{ color: 'var(--color-ui-gold)' }}>
                {t('tokenCardView.holdsNothing', { hero: heroName })}
            </span>
        )}
        {groups.length > 0 && <Heading>{setup ? t('tokenCardView.otherGear') : t('tokenCardView.catchesHeading')}</Heading>}
        {groups.map(group => (
            <Collapsed key={group.tool} label={group.label} data-card-catch-tool={group.tool}>
                {group.pools.map(pool => (
                    <div key={pool.bait || 'plain'} data-card-catch-pool={pool.bait || 'plain'} className="flex flex-col gap-1">
                        <span className="ui-text-small text-gi-muted">{pool.baitName ? t('tokenCardView.withBait', { bait: pool.baitName }) : t('tokenCardView.noBait')}</span>
                        <CatchRibbons catches={pool.catches} />
                    </div>
                ))}
            </Collapsed>
        ))}
    </Section>
);

/** "Fishing Rod or Harpoon". */
const toolsSpoken = (names) => names.join(t('fishing.card.toolsJoin'));

/**
 * A water's fish: every fish it can give where it stands, each with the tool that catches it, its
 * Fishing level (greyed while no hero has it) and the lure that picks it.
 */
const FishSection = ({ fish: { skillId, rows } }) => {
    return (
        <Section data-card-block="fish">
            <Heading>{t('fishing.card.heading')}</Heading>
            <div className="flex flex-col gap-1">
                {rows.map(row => {
                    const lure = row.lureNames.length ? t('fishing.card.lure', { lure: row.lureNames.join(', ') }) : null;
                    return (
                        // ⚠️ The lure stands on its own line: a ribbon's subtitle never wraps and would cut it off.
                        <div
                            key={row.itemId}
                            data-card-fish={row.itemId}
                            data-card-fish-reach={row.reachable ? 'in' : 'out'}
                            data-card-fish-lure={row.lures.join(' ') || undefined}
                            className={cn('flex flex-col gap-0.5', !row.reachable && 'opacity-50 grayscale')}
                        >
                            <EntityRibbon
                                kind="item"
                                id={row.itemId}
                                subtitle={toolsSpoken(row.toolNames)}
                                badge={<SkillIcon skillId={skillId} size={16} />}
                                countText={String(row.level)}
                                size="sm"
                                wrap
                                onInspect={lookUpRibbon}
                            />
                            {lure && <span data-card-fish-lure-name className="ui-text-small text-gi-muted pl-2 break-words">{lure}</span>}
                        </div>
                    );
                })}
            </div>
        </Section>
    );
};

/** What a lifecycle line's icon reads as in the Events section, unless the line names itself. */
const EVENT_LABEL_KEY = { grow: 'tokenCardView.eventGrows', regrow: 'tokenCardView.eventRegrows', spawn: 'tokenCardView.eventSpawns', clock: 'tokenCardView.eventTimer', reach: 'tokenCardView.eventReach' };

/** Each line as one sentence that names what it is about: "Spawns Oak Tree: 3/4". */
const EventsSection = ({ lines }) => (
    <Section data-card-block="lifecycle" className="ui-text-body text-gi-text">
        <Heading>{t('tokenCardView.events')}</Heading>
        {lines.map((line, i) => (
            <Tooltip key={i} title={line.tip}>
                <div data-card-life={line.icon} className={cn('flex items-center gap-1.5', line.tip && 'cursor-help')} style={line.tone ? { color: TONE_COLOUR[line.tone] } : undefined}>
                    <PixelGlyph name={line.icon} />
                    <span className="min-w-0">
                        <span className={line.tone ? undefined : 'text-gi-muted'}>{line.label || (EVENT_LABEL_KEY[line.icon] ? t(EVENT_LABEL_KEY[line.icon]) : undefined)}:</span>{' '}
                        <span className="tabular-nums font-bold">{line.text}</span>
                    </span>
                </div>
            </Tooltip>
        ))}
    </Section>
);

/** A card's wait bar, in the card's own pixels (2 px): as tall as the body type plus an edge each side. */
const CARD_BAR = Object.freeze({ U: 2, H: 10 });

/**
 * One wait, running or held: its icon and words, and under them a violet bar draining as the time
 * runs out with the time left written on it. A held wait's bar holds where it stands and says why
 * in words, in its tone (gold for waiting, red for can't). The card redraws each second
 * (`useCardClock`); the fill steps in the card's whole pixels.
 */
const StatusStrip = ({ strip }) => {
    const colour = strip.tone ? TONE_COLOUR[strip.tone] : undefined;
    const fill = Math.max(0, Math.min(1, Number(strip.fill) || 0));
    return (
        <Tooltip title={strip.tip}>
            <div data-card-strip={strip.kind} data-card-strip-state={strip.state} data-card-strip-held={strip.held ? 'true' : undefined} className="flex flex-col gap-1 cursor-help">
                <span className="flex items-center gap-1.5 ui-text-body text-gi-text" style={colour ? { color: colour } : undefined}>
                    <PixelGlyph name={strip.icon} />
                    <span data-card-strip-line className="min-w-0">{strip.line}</span>
                </span>
                <span
                    data-card-strip-bar
                    className="gi-bar gi-bar-wait block w-full"
                    style={{ '--bar-u': `${CARD_BAR.U}px`, height: CARD_BAR.H * CARD_BAR.U }}
                >
                    <span
                        data-card-strip-fill={Math.round(fill * 1000) / 1000}
                        data-bar-round=""
                        className="gi-bar-track"
                        style={{ '--work-bar-fill': String(fill) }}
                    />
                    <span
                        data-card-strip-time
                        className="gi-bar-time ui-text-body tabular-nums font-bold text-white"
                        style={colour ? { color: colour } : undefined}
                    >
                        {strip.time}
                    </span>
                </span>
            </div>
        </Tooltip>
    );
};

const StatusSection = ({ strips }) => (
    <Section data-card-block="status">
        {strips.map((strip, i) => <StatusStrip key={`${strip.kind}-${i}`} strip={strip} />)}
    </Section>
);

/**
 * One Token in reach this one boosts: its art, its name and the effects as their badges write them,
 * green, or red for one that works against it. Its own row rather than a ribbon, so a long name or
 * tag wraps instead of being cut off.
 */
export const SupportRow = ({ row }) => (
    <Tooltip title={t('tokenCardView.supportGives', { name: row.name, tags: row.tags.map(tag => tag.text).join(', ') })} lines={explainLinesOf(row.tags.map(tag => tag.type))}>
        <div
            data-card-support="to"
            data-card-support-tags={row.tags.map(tag => tag.text).join('|')}
            className="flex items-center gap-2 border border-white/40 p-1 cursor-help"
        >
            <span className="w-8 h-8 shrink-0 flex items-center justify-center bg-black border border-white/10">
                <TokenSprite typeId={row.typeId} surface={TOKEN_SURFACE.CATALOGUE} alt={row.name} />
            </span>
            <span className="flex-1 min-w-0 flex flex-col leading-tight">
                <span className="text-xs font-bold text-gi-text">{row.name}</span>
                {row.tags.map(tag => (
                    <span key={tag.text} className="text-(length:--font-size-xs)" style={{ color: BADGE_COLOUR[tag.against ? 'down' : 'up'] }}>{tag.text}</span>
                ))}
            </span>
        </div>
    </Tooltip>
);

const SupportSection = ({ boosts }) => (
    <Section data-card-block="support">
        <div data-card-boosts className="flex flex-col gap-1">
            <Heading>{t('tokenCardView.boosts')}</Heading>
            {boosts.map(r => <SupportRow key={r.id} row={r} />)}
        </div>
    </Section>
);

/**
 * The rare drop table as one group: its chance in the twinkle's colour and the Lucky badge on its
 * heading; a click opens the list of what it can find, each row as a Loot row at its odds, and
 * another shuts it. With Lucky counted, the hover says how the chance was reached.
 */
const RareLoot = ({ rare, lucky }) => {
    const [open, setOpen] = useState(false);
    const reached = chanceBreakdownText(lucky);
    return (
        <div data-card-rare={open ? 'open' : 'shut'} className="flex flex-col gap-1">
            <Tooltip title={t('effectBadges.card.rareLoot')} lines={reached ? [reached, t('effectBadges.card.rareTip')] : [t('effectBadges.card.rareTip')]}>
                <button
                    type="button"
                    data-card-rare-toggle
                    aria-expanded={open}
                    onClick={(e) => { e.stopPropagation(); setOpen(o => !o); }}
                    className="flex items-center gap-1.5 self-stretch text-left ui-text-body text-gi-text hover:text-white cursor-pointer"
                >
                    <span className="inline-flex" style={open ? undefined : { transform: 'rotate(-90deg)' }}><PixelTriangle dir="down" /></span>
                    <span className="font-bold">{t('effectBadges.card.rareLoot')}</span>
                    <span data-card-rare-chance className="font-bold tabular-nums" style={{ color: STAR_COLOUR }}>{chanceText(rare.chance)}</span>
                    <span className="flex-1" />
                    {lucky && <EffectChip badge={lucky} small />}
                </button>
            </Tooltip>
            {open && (
                <div data-card-rare-list className="flex flex-col gap-1 pl-3">
                    {rare.rows.map(r => <LootRow key={r.itemId} row={r} />)}
                </div>
            )}
        </div>
    );
};

const luckyOf = (effects) => effects?.effects.find(b => b.key === EFFECT_KEY.LUCKY) || null;

/** What the card's layout has no section of its own for: a landmark's challenge, a buff, the stations a tool drives. */
export const MoreBlock = ({ typeId }) => {
    const def = getTokenType(typeId);
    if (!def) return null;
    return (
        <div data-card-block="more" className="flex flex-col border-t-2 border-white/15 first:border-t-0">
            <LandmarkBlock def={def} />
            {def.buff && (
                <Section className="ui-text-body text-gi-text">
                    <Heading>{t(def.buff.target === 'hero' ? 'tokenCardView.buffsHero' : 'tokenCardView.buffsNearby')}</Heading>
                    {def.buff.modifiers.map((m, i) => {
                        const tag = effectTagOf(m);
                        return (
                            <span key={i} data-card-buff-tag className="tabular-nums" style={{ color: BADGE_COLOUR[tag.against ? 'down' : 'up'] }}>
                                <EffectName type={tag.type}>{tag.text}</EffectName>
                            </span>
                        );
                    })}
                </Section>
            )}
            <DrivesLine def={def} />
        </div>
    );
};

/** What a tool or support Token serves; nothing at all for one nothing uses. */
const DrivesLine = ({ def }) => {
    const driven = drivenBy(def);
    if (!driven.length) return null;
    return (
        <Section className="ui-text-body text-gi-text">
            <Tooltip title={t('tokenCardView.drivesTip')}>
                <span className="cursor-help">
                    <Heading>{def.isTool ? t('tokenCardView.toolFor') : t('tokenCardView.drives')}</Heading>{' '}
                    {driven.map(tokenName).join(', ')}
                </span>
            </Tooltip>
        </Section>
    );
};

/** Re-render each second while open, and on a fight's HP change. */
function useCardClock(instanceId, enemy) {
    const [, setNow] = useState(0);
    useEffect(() => {
        return onPoll(() => setNow(n => n + 1), CARD_REFRESH_MS);
    }, []);
    useEffect(() => {
        if (!enemy || instanceId == null) return undefined;
        let last = null;
        return subscribeToken(BOARD_EVENTS.PROGRESS, instanceId, (p) => {
            if (!p?.combat || p.enemyHp === last) return;
            last = p.enemyHp;
            setNow(n => n + 1);
        });
    }, [instanceId, enemy]);
}

/** The whole multiple of the 256 px art that covers a box of this size, `minScale` at least. */
export const coverScale = (w, h, minScale = 1) => Math.max(minScale, Math.ceil(Math.max(Number(w) || 0, Number(h) || 0) / CARD_ART_PX));

/** The art's scale and whole-pixel offsets to fill a box of this size, centred. */
export function artPlacement(w, h, minScale = CARD_ART_MIN_SCALE) {
    const scale = coverScale(w, h, minScale);
    const px = CARD_ART_PX * scale;
    return { scale, left: Math.round((w - px) / 2), top: Math.round((h - px) / 2) };
}

/**
 * Which face of the card shows: its blocks, or the recipe list Change flips it to. A Token with
 * nothing chosen yet opens on the list, and so does one whose list was asked for before the card
 * opened (coming back from looking an item up).
 */
function useCardView(instanceId, onViewChange, unchosen) {
    const opensOnList = () => takeRecipeListRequest(instanceId) || unchosen;
    const [view, setViewState] = useState(() => (opensOnList() ? 'recipes' : 'card'));
    const setView = useCallback((next) => {
        setViewState(next);
        onViewChange?.(next);
    }, [onViewChange]);
    const first = useRef(true);
    useEffect(() => {
        if (first.current) { first.current = false; return; }
        setView(opensOnList() ? 'recipes' : 'card');
    }, [instanceId]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => onRecipeListRequest((id) => {
        if (id === instanceId && takeRecipeListRequest(id)) setView('recipes');
    }), [instanceId, setView]);
    return [view, setView];
}

/** A window onto the card's art, at a whole multiple and whole-pixel offsets however big it is. */
const ArtWindow = ({ art, className, style, children }) => {
    const ref = useRef(null);
    const [place, setPlace] = useState(() => artPlacement(0, 0));
    const fit = useCallback(() => {
        const el = ref.current;
        if (!el) return;
        const next = artPlacement(el.offsetWidth, el.offsetHeight);
        setPlace(prev => (prev.scale === next.scale && prev.left === next.left && prev.top === next.top ? prev : next));
    }, []);
    // Measured once before the first paint; after that the observer below follows the size, which
    // changes with the card's content, so the card's clock re-rendering it measures nothing.
    useLayoutEffect(fit, [fit]);
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof ResizeObserver === 'undefined') return undefined;
        const ro = new ResizeObserver(fit);
        ro.observe(el);
        return () => ro.disconnect();
    }, [fit]);
    const px = CARD_ART_PX * place.scale;
    return (
        <div ref={ref} data-card-art-window className={cn('overflow-hidden', className)} style={style}>
            <img
                data-card-art-img
                data-card-art-scale={place.scale}
                src={art.path}
                alt=""
                draggable={false}
                className="absolute select-none pointer-events-none"
                // ⚠️ Inline: the page's image rule caps width at 100 % over a max-w class, squashing the art.
                style={{ left: place.left, top: place.top, width: px, height: px, maxWidth: 'none', imageRendering: 'pixelated' }}
            />
            {children}
        </div>
    );
};

/**
 * The card's body: the art behind the whole card, a window of it between the name and a
 * see-through panel. ⚠️ The height cap is on the card, not the list, so the arrow bars take their
 * room inside it and run over the art. A cap on the list alone puts them outside it, so a card
 * a few pixels over the cap gets bars taller than what they hide.
 */
const CardBody = ({ art, header, panel }) => (
    <>
        {art && <ArtWindow art={art} className="absolute inset-0" />}
        <ArrowScrollList step={CARD_SCROLL_STEP_PX} compact className="relative min-h-0 flex flex-col" barClassName="relative">
            {header}
            <div data-card-panel className={cn('flex flex-col', art ? CARD_PANEL_TINT : 'bg-gi-base')}>{panel}</div>
        </ArrowScrollList>
    </>
);

const STAT_BLOCKS = new Set([CARD_BLOCK.HP, CARD_BLOCK.COMBAT, CARD_BLOCK.WORK, CARD_BLOCK.CYCLE]);

/**
 * The card's question before a step that loses something: the sentence, Keep to stay as it is and
 * the step's own word to go ahead. `attrs`: the box's and the two buttons' data attributes.
 */
const CardConfirm = ({ text, keepLabel, confirmLabel, onConfirm, onKeep, attrs = {} }) => (
    <div {...attrs.box} className="mb-1.5 bg-black/75 border border-gi-gold/60 px-2 py-1.5 flex flex-col gap-1.5">
        <span className="ui-text-body text-white leading-tight">{text}</span>
        <div className="flex gap-1.5 justify-end">
            <button
                type="button"
                {...attrs.keep}
                onClick={(e) => { e.stopPropagation(); onKeep(); }}
                className="bg-black/65 px-2 py-0.5 ui-text-body text-gi-muted hover:text-white cursor-pointer"
            >
                {keepLabel}
            </button>
            <button
                type="button"
                {...attrs.confirm}
                onClick={(e) => { e.stopPropagation(); onConfirm(); }}
                className="bg-gi-gold/20 px-2 py-0.5 ui-text-body font-bold text-gi-gold hover:text-white cursor-pointer"
            >
                {confirmLabel}
            </button>
        </div>
    </div>
);

/**
 * The warning a Summoning Circle's card gives before a pick that dismisses its Summoned worker
 * (`Summons.dismissWarning`): its name and charges, Change to go ahead, Keep to stay as it is.
 */
const SummonDismissConfirm = ({ warning, onConfirm, onKeep }) => (
    <CardConfirm
        text={t('summon.dismissWarning', { name: warning.name, charges: t('summon.charges', { count: warning.charges }) })}
        keepLabel={t('summon.dismissKeep')}
        confirmLabel={t('summon.dismissConfirm')}
        onConfirm={onConfirm}
        onKeep={onKeep}
        attrs={{ box: { 'data-summon-dismiss': warning.heroId }, keep: { 'data-summon-dismiss-keep': '' }, confirm: { 'data-summon-dismiss-confirm': '' } }}
    />
);

/** "2 Wheat Seed", "2 Wheat Seed and 1 Acorn". */
const seedsText = (seeds) => seeds.map(s => `${s.quantity} ${getItem(s.itemId)?.name || s.itemId}`).join(t('tokenTimers.and'));

/**
 * The question before demolishing growing Farmland (`Planting.clearLoses`): the seeds planted in it
 * are lost. Demolish marks it; Keep leaves it growing.
 */
const ClearConfirm = ({ name, seeds, onConfirm, onKeep }) => (
    <CardConfirm
        text={t('planting.clearAsk', { name, seeds: seedsText(seeds) })}
        keepLabel={t('planting.clearKeep')}
        confirmLabel={t('planting.clearConfirm')}
        onConfirm={onConfirm}
        onKeep={onKeep}
        attrs={{ box: { 'data-clear-ask': seeds.map(s => s.itemId).join(' ') }, keep: { 'data-clear-keep': '' }, confirm: { 'data-clear-confirm': '' } }}
    />
);

/**
 * The Token card: the card a click on a Token opens. A header with the name, then one panel of
 * sections following `tokenCardModel`: the stat block with its effect badges, the recipe picked,
 * Requires, Loot and a section per bonus drop source, Rare finds or a water's fish and catches, Events, Boosts, an
 * enemy's fight, Drops. A section with nothing
 * to say is left out. Every icon and number explains itself on hover.
 */
export const TokenCard = ({ typeId, instanceId = null, onClose = null, onViewChange = null }) => {
    const def = getTokenType(typeId);
    const model = tokenCardModel(typeId, instanceId);
    const instance = instanceId != null ? BoardState.getTokenById(instanceId) : null;
    const choiceBlock = instance ? model?.blocks.find(b => b.id === CARD_BLOCK.RECIPE && b.change) : null;
    const choice = choiceBlock?.change || null;
    // Farmland's list is its plantings (`PlantingList`), not a recipe list.
    const planting = !!choiceBlock?.planting;
    // A Hideout's choice is the camp it robs, a Laboratory's the kind it studies: the list face of
    // each is what stands in its reach.
    const theft = instance ? model?.blocks.find(b => b.id === CARD_BLOCK.THEFT && b.change) : null;
    const study = instance ? model?.blocks.find(b => b.id === CARD_BLOCK.STUDY && b.change) : null;
    const reachPick = theft || study;
    const canList = !!choice || !!reachPick;
    const [view, setView] = useCardView(instanceId, onViewChange, choice ? !choice.chosen : (!!reachPick && !reachPick.change.chosen));
    // Charges, a picked recipe, a hero arriving: re-read on this Token's own events.
    useTokenDetail(instanceId, def);
    useCardClock(instanceId, isEnemyDef(def));

    // A Summoning Circle's pick that would dismiss its Summoned worker, held until the player says.
    const [dismissing, setDismissing] = useState(null);
    // A demolition that would lose growing Farmland's seeds, held until the player says: asked by
    // the name band's Demolish, or by Demolish mode opening this card (`clearAsk.js`).
    const [clearing, setClearing] = useState(null);
    useEffect(() => {
        const ask = () => {
            const seeds = Planting.clearLoses(BoardState.getTokenById(instanceId));
            setClearing(seeds.length ? seeds : null);
            if (seeds.length) setView('card');
        };
        if (takeClearAsk(instanceId)) ask();
        else setClearing(null);
        return onClearAsk((id) => {
            if (id === instanceId && takeClearAsk(id)) ask();
        });
    }, [instanceId, setView]);

    const listing = view === 'recipes' && canList;
    // A Many Hands station's second picker: the recipe list again, for its second recipe.
    const secondBlock = model?.blocks.find(b => b.id === CARD_BLOCK.SECOND) || null;
    const secondListing = view === 'second' && !!secondBlock && !!instance;
    // A recipe list (not a camp or a kind to study) has its panel beside it: the wide card.
    const recipeFace = secondListing || (listing && !theft && !study);
    const cardRef = useRef(null);
    const [titleWidth, setTitleWidth] = useState(CARD_WIDTH_PX);
    // The card as wide as its widest title on one line needs: the card's width less the room the
    // title has, plus the title's own width, between the usual width and the cap. Read after each
    // draw of a name.
    const titlesKey = model ? [model.name, ...model.blocks.map(b => b.recipeName || b.camp?.name || b.node?.name || '')].join('|') : '';
    useLayoutEffect(() => {
        const el = cardRef.current;
        if (!el || listing || secondListing) return;
        let want = CARD_WIDTH_PX;
        for (const title of el.querySelectorAll('[data-card-title]')) {
            const text = title.querySelector('[data-card-title-text]');
            if (text) want = Math.max(want, el.offsetWidth - title.clientWidth + text.offsetWidth);
        }
        want = Math.min(CARD_MAX_WIDTH_PX, Math.ceil(want));
        if (want !== titleWidth) {
            setTitleWidth(want);
            onViewChange?.(view);
        }
    }, [titlesKey, listing, secondListing, titleWidth, onViewChange, view]);
    if (!model) return null;
    const { art } = model;

    const pick = (recipeId) => {
        setDismissing(null);
        // `setSelectedRecipe` is the only writer, and refuses an id outside this Token's pool.
        if (StationRecipe.setSelectedRecipe(BoardState.getTokenById(instanceId), recipeId, def)) setView('card');
    };
    // One summon per Circle: picking another kind asks first, since it dismisses the one standing.
    const choose = (recipeId) => {
        const warning = Summons.dismissWarning(BoardState.getTokenById(instanceId), recipeId);
        if (warning) setDismissing({ recipeId, ...warning });
        else pick(recipeId);
    };
    // `Planting.plant` is the only way in: it refuses a pick it cannot take, and takes the seeds at once.
    const plantPick = (recipeId) => {
        if (Planting.plant(BoardState.getTokenById(instanceId), recipeId).success) setView('card');
    };
    const confirmClear = () => {
        setClearing(null);
        Demolition.mark(instanceId);
    };
    // `setSecondRecipe` is the only writer of a second recipe, and refuses the first's or one outside the pool.
    const chooseSecond = (recipeId) => {
        if (StationRecipe.setSecondRecipe(BoardState.getTokenById(instanceId), recipeId, def)) setView('card');
    };
    const clearSecond = () => {
        StationRecipe.clearSecondRecipe(BoardState.getTokenById(instanceId));
        setView('card');
    };
    // `setTarget` is the only writer of a Hideout's camp, and refuses one not in its reach.
    const chooseCamp = (campId) => {
        if (Hideouts.setTarget(BoardState.getTokenById(instanceId), campId)) setView('card');
    };
    // `setStudyKind` is the only writer of a Laboratory's kind, and refuses one it may not study.
    const chooseNode = (kind) => {
        if (Laboratories.setStudyKind(BoardState.getTokenById(instanceId), kind)) setView('card');
    };

    const { effects } = model;
    const stats = model.blocks.filter(b => STAT_BLOCKS.has(b.id));
    // Each section with its layout key: the layout puts them in order (`cardLayouts.js`).
    const K = CARD_SECTION;
    const at = (key, node) => (node ? { key, node } : null);
    const rareAt = (rare, key = 'rare') => (rare ? at(K.RARE, <RareLootSection key={key} rare={rare} effects={effects} />) : null);
    const lootAt = (rows, blockId) => (rows.length ? at(K.LOOT, <LootSection key={blockId} rows={rows} effects={effects} blockId={blockId} />) : null);
    const keyed = model.blocks.flatMap(block => {
        switch (block.id) {
            case CARD_BLOCK.RECIPE: return [
                at(K.CHOICE, <RecipeChoice key="recipe" block={block} instanceId={instanceId} onChangeRecipe={() => setView('recipes')} />),
                at(K.REQUIRES, <RequiresSection key="requires" block={block} effects={effects} />),
                lootAt(block.makes, 'makes'),
                rareAt(block.rare),
                ...bonusSections(block.bonus).map(node => at(K.BONUS, node)),
                block.fish ? at(K.FISH, <FishSection key="fish" fish={block.fish} />) : null,
                block.catches ? at(K.CATCH, <CatchSection key="catch" catches={block.catches} effects={effects} />) : null
            ];
            case CARD_BLOCK.SECOND: return [
                at(K.SECOND, <SecondRecipeSection key="second" block={block} instanceId={instanceId} onChange={() => setView('second')} />),
                at(K.SECOND, <RequiresSection key="second-requires" block={block} second />),
                block.makes.length ? at(K.SECOND, <LootSection key="second-makes" rows={block.makes} effects={effects} blockId="second-makes" />) : null
            ];
            case CARD_BLOCK.THEFT: return [
                at(K.CHOICE, <TheftSection key="theft" block={block} onChangeCamp={() => setView('recipes')} />),
                at(K.LOOT, <StealsSection key="steals" block={block} />),
                rareAt(block.rare, 'theft-rare')
            ];
            case CARD_BLOCK.STUDY: return [
                at(K.CHOICE, <StudySection key="study" block={block} onChangeNode={() => setView('recipes')} />),
                at(K.MASTERY, <MasterySection key="study-mastery" mastery={block.mastery} />)
            ];
            case CARD_BLOCK.MASTERY: return [at(K.MASTERY, <MasterySection key={`mastery-${block.kind}`} mastery={block} />)];
            case CARD_BLOCK.STATUS: return [at(K.STATUS, <StatusSection key="status" strips={block.strips} />)];
            case CARD_BLOCK.LIFECYCLE: return [at(K.LIFECYCLE, <EventsSection key="lifecycle" lines={block.lines} />)];
            case CARD_BLOCK.SUPPORT: return [at(K.SUPPORT, <SupportSection key="support" boosts={block.boosts} />)];
            case CARD_BLOCK.DROPS: return [lootAt(block.drops, 'drops'), rareAt(block.rare)];
            case CARD_BLOCK.MORE: return [at(K.MORE, <MoreBlock key="more" typeId={typeId} />)];
            default: return [];
        }
    }).filter(Boolean);
    if (stats.length > 0) keyed.unshift(at(K.STATS, <StatsSection key="stats" blocks={stats} effects={effects} fightStatsOf={onClose ? typeId : null} />));
    if (instanceId != null) keyed.push(at(K.PROBLEM, <ProblemLine key="problem" instanceId={instanceId} />));
    const sections = inLayoutOrder(keyed, layoutOf(def, activityOf(def))).map(s => s.node);

    const header = <NameBlock name={model.name} onClose={onClose} onLookUp={onClose ? () => lookUpToken(typeId) : null} instanceId={instanceId} overArt={!!art} enemy={!!model.enemy} onAskClear={setClearing} />;
    const panel = secondListing ? (
        <div className="p-1.5">
            {/* The first recipe is not offered: the two are always different. */}
            <RecipeList
                key={`${instanceId}:second`}
                def={def}
                instanceId={instanceId}
                selectedRecipeId={instance.secondRecipeId || null}
                excludeRecipeId={instance.selectedRecipeId || null}
                workerId={BoardState.workerOf(instanceId) || null}
                heroes={GameState.state?.heroes || []}
                onChoose={chooseSecond}
                onBack={() => setView('card')}
                onClear={instance.secondRecipeId ? clearSecond : undefined}
                clearLabel={t('tokenCardView.noSecondRecipe')}
                onLookUp={onClose ? (itemId) => lookUpItem(itemId, { back: { recipesOf: instanceId } }) : undefined}
            />
        </div>
    ) : listing && theft ? (
        <div className="p-1.5">
            <CampList key={instanceId} block={theft} onChoose={chooseCamp} onBack={() => setView('card')} />
        </div>
    ) : listing && study ? (
        <div className="p-1.5">
            <NodeList key={instanceId} block={study} onChoose={chooseNode} onBack={() => setView('card')} />
        </div>
    ) : listing && planting ? (
        <div className="p-1.5">
            <PlantingList
                key={instanceId}
                def={def}
                instanceId={instanceId}
                onChoose={plantPick}
                onBack={() => setView('card')}
                onLookUp={onClose ? (itemId) => lookUpItem(itemId, { back: { recipesOf: instanceId } }) : undefined}
            />
        </div>
    ) : listing ? (
        <div className="p-1.5">
            {dismissing && (
                <SummonDismissConfirm
                    warning={dismissing}
                    onConfirm={() => pick(dismissing.recipeId)}
                    onKeep={() => setDismissing(null)}
                />
            )}
            {/* Keyed by Token: another station's list starts with an empty search, scrolled to its own recipe. */}
            <RecipeList
                key={instanceId}
                def={def}
                instanceId={instanceId}
                selectedRecipeId={instance.selectedRecipeId || null}
                workerId={BoardState.workerOf(instanceId) || null}
                heroes={GameState.state?.heroes || []}
                onChoose={choose}
                onBack={() => setView('card')}
                onLookUp={onClose ? (itemId) => lookUpItem(itemId, { back: { recipesOf: instanceId } }) : undefined}
            />
        </div>
    ) : (
        <>
            {clearing && (
                <div className="p-1.5 pb-0">
                    <ClearConfirm name={model.name} seeds={clearing} onConfirm={confirmClear} onKeep={() => setClearing(null)} />
                </div>
            )}
            {sections}
            {instanceId != null && <LeaveMatControl instanceId={instanceId} />}
        </>
    );

    return (
        <div
            data-token-card={model.enemy ? 'enemy' : 'token'}
            data-card-art={art ? art.source : 'none'}
            data-card-view={secondListing ? 'second' : listing ? 'recipes' : 'card'}
            ref={cardRef}
            className="relative overflow-hidden flex flex-col max-h-[75vh]"
            style={listing || secondListing
                ? { width: 'max-content', minWidth: recipeFace ? RECIPE_CARD_MIN_PX : CARD_WIDTH_PX, maxWidth: 'calc(100vw - 48px)' }
                : { width: titleWidth }}
        >
            <CardBody art={art} header={header} panel={panel} />
        </div>
    );
};
