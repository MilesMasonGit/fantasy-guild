import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowScrollList } from '../base/ArrowScrollList.jsx';
import { useEscapeLayer } from '../../utils/escapeLayers.js';
import { cn } from '../../utils/cn.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { TokenSprite, TOKEN_SURFACE } from '../base/TokenSprite.jsx';
import { Tooltip, itemTipProps } from '../base/Tooltip.jsx';
import { PixelGlyph } from '../base/PixelGlyph.jsx';
import { recipeListFor, ENTRY } from '../../../systems/board/RecipeList.js';
import { skillLabel } from './recipeText.js';
import { recipeRowOf } from './recipeRows.js';
import { skillLevelText } from '../dock/heroPanelSkills.js';
import { resolveSpritePath } from '../../../utils/AssetManager.js';
import { fieldOf, cropTermsOf } from '../../../config/registries/tokenConstants.js';
import { lengthText, chanceText, countFull, haveNeedText } from '../../../utils/Formatters.js';
import { t } from '../../../i18n/index.js';
import { levelNeed } from '../../../systems/core/levelNeed.js';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { tokenName } from '../../../config/registries/tokenRegistry.js';
import { GREY_OFF } from '../../utils/greys.js';

/**
 * The recipe list a station's or Foundation's card flips to, output first: one row per recipe, its
 * level, what it makes and that name; a hero-face divider at each permitted hero's level; the next
 * locked recipes greyed with their level; a search over inputs and outputs. A click on a row picks
 * it (gold) and the panel beside the list shows it: what it makes, what it consumes (have/need),
 * what it requires, XP, cycle time and the Choose button, which chooses it. A locked recipe shows
 * there too, its button greyed with the level it needs. An ingredient in the panel is its own link
 * to its Encyclopedia page when the card gives `onLookUp`. The list scrolls by the thin arrows; the
 * panel stays beside it.
 */

const WHITE = 'var(--color-ui-white)';
const GOLD = 'var(--color-ui-gold)';
const RED = 'var(--color-ui-red)';

/** A hero's face: the 16 px head shot at 2×. */
const FACE_PX = 32;
/** The list column's least width, and the side panel's, in px: the recipe card is wider than the others. */
export const RECIPE_LIST_MIN_PX = 220;
export const RECIPE_PANEL_PX = 300;
/** How tall the list column may grow before it scrolls by its arrows. */
const LIST_MAX_HEIGHT = 'min(420px, 50vh)';
/** One press of the list's arrows: about three rows. */
const LIST_STEP_PX = 108;

const qtyText = (min, max) => (min === max ? `${min}` : `${min}–${max}`);

const faceOf = (hero) => {
    const path = resolveSpritePath(hero?.icon || 'hn_recruit_icon_por') || resolveSpritePath(hero?.spriteId || 'hn_recruit_por');
    return path ? (path.startsWith('/') ? path : `/${path}`) : null;
};

const OutputIcon = ({ out, dim = false, off = false }) => {
    const cls = dim ? 'opacity-60' : undefined;
    const icon = out.tokenId
        ? <TokenSprite typeId={out.tokenId} surface={TOKEN_SURFACE.CATALOGUE} alt="" className={cls} />
        : <ItemIcon item={out.itemId} size={32} title={null} className={cls} />;
    return off ? <span data-grey="off" className="inline-flex shrink-0" style={{ filter: GREY_OFF }}>{icon}</span> : icon;
};

/** An output's hover: an item's full tooltip with `note` under it, else a built Token's name and `note`. */
const OutputTip = ({ out, note = null, children }) => (out.tokenId
    ? <Tooltip title={out.name} lines={note ? [note] : undefined}>{children}</Tooltip>
    : <span {...itemTipProps(out.itemId, note)} className="inline-flex">{children}</span>);

/**
 * An input: sprite and have/need, red when short; its hover is the item's tooltip with the have
 * and need under it. With `onLookUp` it is a link of its own inside the row: hovering it outlines
 * it and not the row, and a click opens its page without choosing the recipe.
 */
const InputPill = ({ input, onLookUp, onHover }) => {
    const [hover, setHover] = useState(false);
    const lit = (on) => { setHover(on); onHover?.(on); };
    const have = haveNeedText(input.have, input.need);
    return (
        <span
            {...itemTipProps(input.itemId, onLookUp ? [have, t('encyclopedia.ingredientTip'), t('encyclopedia.ingredientBack')] : [have])}
            data-recipe-input={input.itemId}
            data-short={input.short ? 'true' : undefined}
            data-recipe-input-link={onLookUp ? 'true' : undefined}
            role={onLookUp ? 'link' : undefined}
            aria-label={onLookUp ? `${input.name}: ${t('encyclopedia.ingredientTip')}` : undefined}
            onClick={onLookUp ? (e) => { e.stopPropagation(); onLookUp(input.itemId); } : undefined}
            onPointerEnter={onLookUp ? () => lit(true) : undefined}
            onPointerLeave={onLookUp ? () => lit(false) : undefined}
            className="inline-flex items-center gap-0.5 tabular-nums"
            style={onLookUp && hover ? { outline: `2px solid ${WHITE}`, outlineOffset: 0 } : undefined}
        >
            <ItemIcon item={input.itemId} size={32} title={null} />
            <span style={{ color: input.short ? RED : undefined }}>{haveNeedText(input.have, input.need, true)}</span>
        </span>
    );
};

/** A tool, beside-it Token, Foundation rung or the ground a build needs: the card's hollow bar, red when unmet. */
const RequirementBar = ({ req }) => {
    const unmet = req.met === false;
    return (
        <Tooltip title={req.name} lines={[req.tip || (unmet ? 'Not beside this station' : 'Needed beside the station')]}>
            <span
                data-recipe-requirement={req.key}
                data-unmet={unmet ? 'true' : undefined}
                className="inline-flex items-center gap-1 h-8 px-1.5 border"
                style={{ borderColor: unmet ? RED : 'rgba(255,255,255,0.4)', color: unmet ? RED : undefined }}
            >
                {req.typeId && <TokenSprite typeId={req.typeId} surface={TOKEN_SURFACE.CATALOGUE} alt="" />}
                <span>{req.name}</span>
            </span>
        </Tooltip>
    );
};

const OutputHeadline = ({ out, off = false }) => (
    <OutputTip out={out}>
        <span data-recipe-output={out.itemId || out.tokenId} className={cn('inline-flex items-center gap-1 font-bold', off ? 'text-gi-muted' : 'text-white')}>
            <OutputIcon out={out} off={off} />
            {(out.min !== 1 || out.max !== 1) && <span className="tabular-nums">{qtyText(out.min, out.max)}</span>}
            <span className="whitespace-normal">{out.name}</span>
        </span>
    </OutputTip>
);

const Byproduct = ({ out }) => (
    <OutputTip out={out} note={out.chance != null ? `${chanceText(out.chance)} base chance each craft` : null}>
        <span data-recipe-byproduct={out.itemId || out.tokenId} className="inline-flex items-center gap-1 ui-text-small text-gi-muted">
            <OutputIcon out={out} dim />
            <span>{out.name}</span>
            {out.chance != null && <span className="tabular-nums">{chanceText(out.chance)} base</span>}
        </span>
    </OutputTip>
);

/** A crop's grow time and how many harvests it gives once ripe. */
const CropTerms = ({ crop }) => {
    const harvests = `${countFull(crop.harvests)} ${crop.harvests === 1 ? 'harvest' : 'harvests'}`;
    return (
        <Tooltip title="Once sown" lines={[`Grows for ${lengthText(crop.growMs)}, then gives ${harvests}`]}>
            <span data-recipe-crop className="inline-flex items-center gap-1 ui-text-small text-gi-muted tabular-nums">
                <PixelGlyph name="grow" />{lengthText(crop.growMs)}
                <span data-recipe-harvests>{harvests}</span>
            </span>
        </Tooltip>
    );
};

/**
 * The recipe's own time and, on the mat, the time it really takes here beside it, even when equal: the base muted, an arrow, the real time in white. ⚠️ Not struck
 * through: a line through the pixel font hides the base's digits.
 */
const RecipeTime = ({ row }) => {
    const base = lengthText(row.durationMs);
    const here = lengthText(row.workMs || row.durationMs);
    const both = !!row.onMat;
    const lines = both
        ? [`Recipe: ${base}`, `At this station: ${here}`]
        : ['One round of work takes this long'];
    return (
        <Tooltip title="Work time" lines={lines}>
            <span data-recipe-time className="inline-flex items-center gap-1 ui-text-small text-gi-muted tabular-nums">
                <PixelGlyph name="clock" />
                <span data-recipe-time-base>{base}</span>
                {both && <span aria-hidden="true">→</span>}
                {both && <span data-recipe-time-here className="text-white">{here}</span>}
            </span>
        </Tooltip>
    );
};

/** A row's main output, read from the recipe as the panel reads it. */
const mainOutputOf = (recipe) => {
    const out = (recipe?.outputs || []).filter(o => (o?.itemId || o?.tokenId) && !o.currency);
    const main = out.find(o => o?.chance == null || Number(o.chance) >= 100) || out[0] || null;
    if (!main) return null;
    return { itemId: main.tokenId ? null : main.itemId, tokenId: main.tokenId || null, name: main.tokenId ? tokenName(main.tokenId) : (getItem(main.itemId)?.name || main.itemId) };
};

/**
 * One row of the list: the level, what it makes, its name. `picked`: shown in the panel (gold);
 * `current`: the recipe the Token runs now (its level in gold). `locked`: no one in the guild can
 * run it yet, greyed; it can still be picked to read it.
 */
const RecipeRow = ({ recipe, level, skill, picked, current = false, locked = false, onPick }) => {
    const [hover, setHover] = useState(false);
    const out = mainOutputOf(recipe);
    const name = out?.name || recipe?.name || recipe?.id || '';
    return (
        <button
            type="button"
            data-recipe-id={locked ? undefined : recipe?.id}
            data-recipe-locked={locked ? level : undefined}
            data-recipe-row={recipe?.id}
            data-recipe-picked={picked ? 'true' : undefined}
            data-recipe-selected={current ? 'true' : undefined}
            onClick={(e) => { e.stopPropagation(); onPick(); }}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => setHover(false)}
            className={cn(
                'flex items-center gap-2 px-1.5 py-0.5 text-left whitespace-nowrap cursor-pointer ui-text-body',
                locked ? 'text-gi-muted' : 'text-gi-text',
                picked && 'bg-gi-gold/15'
            )}
            style={{
                outline: hover ? `2px solid ${WHITE}` : (picked ? `2px solid ${GOLD}` : 'none'),
                outlineOffset: -2
            }}
        >
            <RecipeLevel level={level} skill={skill}>
                <span data-recipe-level className="w-6 shrink-0 text-right tabular-nums font-bold" style={current ? { color: GOLD } : undefined}>{level}</span>
            </RecipeLevel>
            {out ? (
                <OutputTip out={out}>
                    <OutputIcon out={out} off={locked} />
                </OutputTip>
            ) : <span className="w-8 shrink-0" />}
            <span data-recipe-name className="font-bold">{name}</span>
        </button>
    );
};

/** A small caption over a part of the panel. */
const PanelCaption = ({ children }) => (
    <span className="ui-text-small text-gi-muted uppercase tracking-wide">{children}</span>
);

/**
 * The panel beside the list: the picked recipe's specifics and its Choose button. `locked`: no one
 * in the guild can run it yet; the button is greyed with the level it needs.
 */
const RecipePanel = ({ pickedEntry, row, skill, crop, current, locked, onChoose, onLookUp }) => {
    const need = locked && skill ? levelNeed(skill, pickedEntry.level) : null;
    return (
        <div data-recipe-panel={row.id} data-recipe-panel-locked={locked ? 'true' : undefined} className="flex flex-col gap-2 p-2 bg-black/65 ui-text-body text-gi-text" style={{ width: RECIPE_PANEL_PX }}>
            {row.main && <OutputHeadline out={row.main} off={locked} />}
            {row.byproducts.length > 0 && (
                <div className="flex flex-wrap gap-x-2 gap-y-1">
                    {row.byproducts.map(b => <Byproduct key={b.itemId || b.tokenId} out={b} />)}
                </div>
            )}
            {row.inputs.length > 0 && (
                <div data-recipe-panel-inputs className="flex flex-col gap-1">
                    <PanelCaption>{t('tokenCardView.recipeConsumes')}</PanelCaption>
                    <div className="flex flex-wrap gap-x-2 gap-y-1">
                        {row.inputs.map(i => <InputPill key={i.itemId} input={i} onLookUp={onLookUp} />)}
                    </div>
                </div>
            )}
            {row.requirements.length > 0 && (
                <div data-recipe-panel-requires className="flex flex-col gap-1">
                    <PanelCaption>{t('tokenCardView.requires')}</PanelCaption>
                    <div className="flex flex-wrap gap-1">
                        {row.requirements.map(r => <RequirementBar key={r.key} req={r} />)}
                    </div>
                </div>
            )}
            {(crop || row.xp > 0 || row.durationMs > 0) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {row.xp > 0 && <span data-recipe-xp className="ui-text-small text-gi-muted tabular-nums">+{countFull(row.xp)} XP</span>}
                    {row.durationMs > 0 && <RecipeTime row={row} />}
                    {crop && <CropTerms crop={crop} />}
                </div>
            )}
            <button
                type="button"
                data-recipe-choose={row.id}
                disabled={locked || current}
                onClick={(e) => { e.stopPropagation(); onChoose(row.id); }}
                className={cn(
                    'self-stretch px-2 py-1 ui-text-body font-bold border',
                    locked || current
                        ? 'bg-black/40 border-white/20 text-gi-muted cursor-default'
                        : 'bg-gi-gold/20 border-gi-gold/70 text-gi-gold hover:text-white cursor-pointer'
                )}
            >
                {need
                    ? <SkillIconText text={need.text} icons={need.icons} />
                    : t(current ? 'tokenCardView.recipeChosen' : 'tokenCardView.recipeChoose')}
            </button>
        </div>
    );
};

/** A row's level column, its hover the level writer's words: "Needs [icon] Smithing 15". */
const RecipeLevel = ({ level, skill, children }) => {
    const words = skill ? levelNeed(skill, level) : null;
    return (
        <Tooltip content={words ? <SkillIconText text={words.text} icons={words.icons} /> : null}>
            {children}
        </Tooltip>
    );
};

/** A thin line with the faces of the permitted heroes whose level is here; the worker's ringed gold. */
const HeroDivider = ({ entry, heroesById, skill }) => (
    <div data-recipe-divider={entry.level} className="flex items-center gap-1 px-1.5 py-0.5">
        {entry.heroes.map(h => {
            const hero = heroesById.get(h.heroId);
            const face = faceOf(hero);
            const lines = [`${skillLabel(skill)} ${skillLevelText(h.level)}`];
            if (h.isWorker) lines.push('Working this station');
            return (
                <Tooltip key={h.heroId} title={hero?.name || h.heroId} lines={lines}>
                    <span
                        data-recipe-face={h.heroId}
                        data-worker={h.isWorker ? 'true' : undefined}
                        className="inline-flex shrink-0 rounded-full overflow-hidden"
                        style={{ width: FACE_PX, height: FACE_PX, boxShadow: h.isWorker ? `0 0 0 2px ${GOLD}` : undefined }}
                    >
                        {face && (
                            <img
                                src={face}
                                alt=""
                                draggable={false}
                                className="select-none pointer-events-none"
                                style={{ width: FACE_PX, height: FACE_PX, imageRendering: 'pixelated' }}
                            />
                        )}
                    </span>
                </Tooltip>
            );
        })}
        <div className="h-0.5 flex-1 min-w-4 bg-white/30" />
    </div>
);

/**
 * `excludeRecipeId`: a recipe not offered (a Many Hands station's second list leaves out its first
 * recipe). `onClear`, with `clearLabel`: a button beside Back that chooses nothing (its second recipe
 * stopped).
 *
 * @param {{ def: object, instanceId?: string|null, selectedRecipeId?: string|null,
 *   excludeRecipeId?: string|null, workerId?: string|null, heroes?: object[], onChoose: (id: string) => void,
 *   onBack?: () => void, onClear?: () => void, clearLabel?: string, onLookUp?: (itemId: string) => void }} props
 */
export const RecipeList = ({ def, instanceId = null, selectedRecipeId = null, excludeRecipeId = null, workerId = null, heroes = [], onChoose, onBack, onClear, clearLabel = '', onLookUp }) => {
    const [query, setQuery] = useState('');
    const rootRef = useRef(null);
    const listed = recipeListFor(def, { workerId, heroes, query });
    const { skill } = listed;
    const entries = excludeRecipeId
        ? listed.entries.filter(e => !(e.kind === ENTRY.RECIPE && e.recipe?.id === excludeRecipeId))
        : listed.entries;
    const heroesById = new Map((heroes || []).map(h => [h?.id, h]));
    const isField = !!fieldOf(def);
    // The skill the card's Time cell narrows Work Time rules to, so a row and the card agree.
    const workSkill = def?.config?.skill || def?.foundation?.skill || null;

    // The recipe the panel shows: the one the Token runs, else the first in the list. Kept as the
    // entry itself, so a search that hides its row leaves the panel as it is.
    const [picked, setPicked] = useState(() => {
        const choosable = entries.filter(e => e.kind === ENTRY.RECIPE || e.kind === ENTRY.LOCKED);
        return choosable.find(e => e.recipe?.id === selectedRecipeId) || choosable[0] || null;
    });

    // Opens scrolled to the current recipe, in the list's own arrow-bar scroller.
    useLayoutEffect(() => {
        const root = rootRef.current;
        const row = root?.querySelector('[data-recipe-selected="true"]');
        const scroller = row?.closest('[data-scroll-list]');
        if (!row || !scroller) return;
        const r = row.getBoundingClientRect();
        const s = scroller.getBoundingClientRect();
        scroller.scrollTop += (r.top + r.height / 2) - (s.top + s.height / 2);
    }, []);

    // Escape goes back to the card, one layer at a time, before the card's own Escape closes it.
    useEscapeLayer(!!onBack, () => onBack?.());

    const hasRecipes = entries.some(e => e.kind === ENTRY.RECIPE || e.kind === ENTRY.LOCKED);
    const pickedLocked = picked?.kind === ENTRY.LOCKED;
    const pickedRow = picked ? recipeRowOf(picked.recipe, picked.level, instanceId, undefined, workSkill) : null;

    return (
        <div ref={rootRef} data-recipe-list className="flex flex-col gap-1.5">
            <div className="flex items-center gap-1.5">
                <input
                    type="text"
                    data-recipe-search
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search"
                    aria-label="Search recipes"
                    className="flex-1 min-w-0 bg-black/65 border border-white/30 focus:border-white px-2 py-1 ui-text-body text-white outline-none"
                />
                {onClear && (
                    <button
                        type="button"
                        data-recipe-clear
                        onClick={(e) => { e.stopPropagation(); onClear(); }}
                        className="shrink-0 bg-black/65 px-2 py-1 ui-text-body text-gi-muted hover:text-white cursor-pointer"
                    >
                        {clearLabel}
                    </button>
                )}
                {onBack && (
                    <button
                        type="button"
                        data-recipe-back
                        onClick={(e) => { e.stopPropagation(); onBack(); }}
                        className="shrink-0 bg-black/65 px-2 py-1 ui-text-body text-gi-muted hover:text-white cursor-pointer"
                    >
                        Back
                    </button>
                )}
            </div>
            <div className="flex items-start gap-1.5">
                <div data-recipe-column className="flex flex-col flex-1 min-h-0 overflow-hidden bg-black/65" style={{ minWidth: RECIPE_LIST_MIN_PX, maxHeight: LIST_MAX_HEIGHT }}>
                    <ArrowScrollList step={LIST_STEP_PX} compact className="flex-1 min-h-0 py-1 flex flex-col">
                        {!hasRecipes && !query && (
                            <div data-recipe-empty className="px-2 py-3 ui-text-body text-gi-muted">
                                No {skillLabel(skill)} recipes yet.
                            </div>
                        )}
                        {query && !entries.some(e => e.kind === ENTRY.RECIPE) && (
                            <div data-recipe-no-match className="px-2 py-1 ui-text-body text-gi-muted">Nothing matches.</div>
                        )}
                        {entries.map(entry => {
                            if (entry.kind === ENTRY.HEROES) {
                                return <HeroDivider key={`h${entry.level}`} entry={entry} heroesById={heroesById} skill={skill} />;
                            }
                            const id = entry.recipe?.id;
                            const locked = entry.kind === ENTRY.LOCKED;
                            return (
                                <RecipeRow
                                    key={locked ? `l${entry.key}` : id}
                                    recipe={entry.recipe}
                                    level={entry.level}
                                    skill={skill}
                                    locked={locked}
                                    current={!locked && id === selectedRecipeId}
                                    picked={picked?.recipe?.id === id}
                                    onPick={() => setPicked(entry)}
                                />
                            );
                        })}
                    </ArrowScrollList>
                </div>
                {pickedRow && (
                    <RecipePanel
                        pickedEntry={picked}
                        row={pickedRow}
                        skill={skill}
                        crop={isField ? cropTermsOf(picked.recipe) : null}
                        current={!pickedLocked && pickedRow.id === selectedRecipeId}
                        locked={pickedLocked}
                        onChoose={onChoose}
                        onLookUp={onLookUp}
                    />
                )}
            </div>
        </div>
    );
};
