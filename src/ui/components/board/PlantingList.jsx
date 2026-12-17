import { Fragment, useState } from 'react';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { useEscapeLayer } from '../../utils/escapeLayers.js';
import { cn } from '../../utils/cn.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { Tooltip } from '../base/Tooltip.jsx';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { SkillNeedLine } from '../base/CostLine.jsx';
import { lengthText } from '../../../utils/Formatters.js';
import { t } from '../../../i18n/index.js';
import {
    OutputIcon, OutputTip, InputLine, PanelCaption, RecipeLevel,
    RECIPE_LIST_MIN_PX, RECIPE_PANEL_PX, LIST_MAX_HEIGHT, LIST_STEP_PX
} from './RecipeList.jsx';
import { plantingGroupsOf } from './plantingList.js';
import * as Planting from '../../../systems/board/Planting.js';

/**
 * Farmland's planting list, the recipe list's sibling (`RecipeList.jsx`, same parts and look): its
 * plantings in three groups (Fields, Bushes, Orchards and Forests), each row with what it grows
 * into, its seeds and its growing time here, and why it cannot be picked now. A click on a row shows
 * it in the panel beside the list; the panel's Plant button plants it (`onChoose`), and the seeds go
 * at once. No hero and no Construction: the level a row asks is the guild's best in its own skill.
 */

const WHITE = 'var(--color-ui-white)';
const GOLD = 'var(--color-ui-gold)';
const RED = 'var(--color-ui-red)';

/** A refusal's colour: short of seeds waits for them (gold); a level or the ground is a can't (red). */
const refusalColour = (refusal) => (refusal?.code === Planting.REFUSAL.SEEDS ? GOLD : RED);

/** Why a row cannot be picked, with the level writer's skill icons where it names a level. */
const RefusalText = ({ refusal }) => (refusal.icons
    ? <SkillIconText text={refusal.text} icons={refusal.icons} />
    : <span>{refusal.text}</span>);

/** The growing time here and, when something in reach changes it, the planting's own. */
const GrowTime = ({ row }) => {
    const here = lengthText(row.growMs);
    const base = lengthText(row.baseGrowMs);
    const lines = [t('planting.growTimeTip', { time: here, into: row.name })];
    if (base !== here) lines.push(t('planting.growTimeBase', { time: base }));
    return (
        <Tooltip title={t('planting.growTime')} lines={lines}>
            <span data-planting-grow={row.growMs} className="inline-flex items-center gap-1 ui-text-small text-gi-muted tabular-nums">
                <PixelGlyph name="grow" />{here}
            </span>
        </Tooltip>
    );
};

/** One row: the level, what it grows into, its name; under it its seeds and growing time, and why it cannot be picked. */
const PlantingRow = ({ row, picked, onPick }) => {
    const [hover, setHover] = useState(false);
    const refused = !!row.refusal;
    return (
        <button
            type="button"
            data-recipe-row={row.id}
            data-planting-row={row.id}
            data-planting-refused={row.refusal?.code}
            data-recipe-picked={picked ? 'true' : undefined}
            onClick={(e) => { e.stopPropagation(); onPick(); }}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
            className={cn('flex items-center gap-2 px-1.5 py-0.5 text-left cursor-pointer ui-text-body', refused ? 'text-gi-muted' : 'text-gi-text', picked && 'bg-gi-gold/15')}
            style={{ outline: hover ? `2px solid ${WHITE}` : (picked ? `2px solid ${GOLD}` : 'none'), outlineOffset: -2 }}
        >
            <RecipeLevel level={row.level} skill={row.skill}>
                <span data-recipe-level className="w-6 shrink-0 text-right tabular-nums font-bold">{row.level}</span>
            </RecipeLevel>
            <OutputTip out={{ tokenId: row.typeId, name: row.name }}>
                <OutputIcon out={{ tokenId: row.typeId }} off={refused} />
            </OutputTip>
            <span className="flex flex-col min-w-0 leading-tight">
                <span data-recipe-name className="font-bold whitespace-nowrap">{row.name}</span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                    {row.seeds.map(s => (
                        <span key={s.itemId} data-planting-seed={s.itemId} className="inline-flex items-center gap-0.5 ui-text-small tabular-nums" style={s.short ? { color: RED } : undefined}>
                            <ItemIcon item={s.itemId} size={16} title={null} />{s.need}
                        </span>
                    ))}
                    <GrowTime row={row} />
                </span>
                {row.refusal && (
                    <span data-planting-refusal={row.refusal.code} className="ui-text-small" style={{ color: refusalColour(row.refusal) }}>
                        <RefusalText refusal={row.refusal} />
                    </span>
                )}
            </span>
        </button>
    );
};

/** The panel beside the list: what the picked row grows into, its seeds, its level, its growing time and the Plant button. */
const PlantingPanel = ({ row, onChoose, onLookUp }) => {
    const refused = !!row.refusal;
    return (
        <div data-recipe-panel={row.id} data-planting-panel={row.id} className="flex flex-col gap-2 p-2 bg-black/65 ui-text-body text-gi-text" style={{ width: RECIPE_PANEL_PX }}>
            <OutputTip out={{ tokenId: row.typeId, name: row.name }}>
                <span data-recipe-output={row.typeId} className={cn('inline-flex items-center gap-1 font-bold', refused ? 'text-gi-muted' : 'text-white')}>
                    <OutputIcon out={{ tokenId: row.typeId }} off={refused} />
                    <span className="whitespace-normal">{row.name}</span>
                </span>
            </OutputTip>
            {row.seeds.length > 0 && (
                <div data-recipe-panel-inputs className="flex flex-col gap-1">
                    <PanelCaption>{t('planting.seeds')}</PanelCaption>
                    <div className="flex flex-col gap-1">
                        {row.seeds.map(s => <InputLine key={s.itemId} input={s} onLookUp={onLookUp} />)}
                    </div>
                </div>
            )}
            {row.skill && row.level > 0 && (
                <div data-recipe-panel-requires className="flex flex-col gap-1">
                    <PanelCaption>{t('tokenCardView.requires')}</PanelCaption>
                    <SkillNeedLine skillId={row.skill} need={row.level} best={row.best} data-recipe-panel-level={row.level} />
                </div>
            )}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <GrowTime row={row} />
            </div>
            <button
                type="button"
                data-recipe-choose={row.id}
                data-planting-plant={row.id}
                disabled={refused}
                onClick={(e) => { e.stopPropagation(); onChoose(row.id); }}
                className={cn(
                    'self-stretch px-2 py-1 ui-text-body font-bold border',
                    refused ? 'bg-black/40 border-white/20 cursor-default' : 'bg-gi-gold/20 border-gi-gold/70 text-gi-gold hover:text-white cursor-pointer'
                )}
                style={refused ? { color: refusalColour(row.refusal) } : undefined}
            >
                {refused ? <RefusalText refusal={row.refusal} /> : t('planting.plant')}
            </button>
        </div>
    );
};

/**
 * @param {{ def: object, instanceId: string, onChoose: (recipeId: string) => void, onBack?: () => void,
 *   onLookUp?: (itemId: string) => void }} props
 */
export const PlantingList = ({ def, instanceId, onChoose, onBack, onLookUp }) => {
    const [query, setQuery] = useState('');
    const groups = plantingGroupsOf(def, instanceId, { query });
    const rows = groups.flatMap(g => g.rows);
    // The row the panel shows: the first that can be planted, else the first. Read afresh each draw
    // (the Bank changes), and kept as it was while a search hides it.
    const [kept, setKept] = useState(() => rows.find(r => !r.refusal) || rows[0] || null);
    const pickedId = kept?.id || null;
    const picked = rows.find(r => r.id === pickedId) || kept;

    // Escape goes back to the card, one layer at a time, before the card's own Escape closes it.
    useEscapeLayer(!!onBack, () => onBack?.());

    return (
        <div data-recipe-list data-planting-list className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
                <input
                    type="text"
                    data-recipe-search
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={t('planting.search')}
                    aria-label={t('planting.search')}
                    className="flex-1 min-w-0 bg-black/65 border border-white/30 focus:border-white px-2 py-1 ui-text-body text-white outline-none"
                />
                {onBack && (
                    <button
                        type="button"
                        data-recipe-back
                        onClick={(e) => { e.stopPropagation(); onBack(); }}
                        className="shrink-0 bg-black/65 px-2 py-1 ui-text-body text-gi-muted hover:text-white cursor-pointer"
                    >
                        {t('common.back')}
                    </button>
                )}
            </div>
            <div className="flex items-start gap-1.5">
                <div data-recipe-column className="flex flex-col flex-1 min-h-0 overflow-hidden bg-black/65" style={{ minWidth: RECIPE_LIST_MIN_PX, maxHeight: LIST_MAX_HEIGHT }}>
                    <ArrowScrollList step={LIST_STEP_PX} compact className="flex-1 min-h-0 py-1 flex flex-col">
                        {!groups.length && !query && (
                            <div data-recipe-empty className="px-2 py-3 ui-text-body text-gi-muted">{t('planting.noneYet')}</div>
                        )}
                        {!groups.length && query && (
                            <div data-recipe-no-match className="px-2 py-1 ui-text-body text-gi-muted">{t('planting.noMatch')}</div>
                        )}
                        {groups.map(g => (
                            <Fragment key={g.group}>
                                <div data-planting-group={g.group} className="px-1.5 pt-1.5 pb-0.5">
                                    <PanelCaption>{g.label}</PanelCaption>
                                </div>
                                {g.rows.map(row => (
                                    <PlantingRow key={row.id} row={row} picked={row.id === pickedId} onPick={() => setKept(row)} />
                                ))}
                            </Fragment>
                        ))}
                    </ArrowScrollList>
                </div>
                {picked && <PlantingPanel row={picked} onChoose={onChoose} onLookUp={onLookUp} />}
            </div>
        </div>
    );
};
