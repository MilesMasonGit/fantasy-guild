import { useLayoutEffect, useRef, useState } from 'react';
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
import { lengthText, chanceText } from '../../../utils/Formatters.js';
import { t } from '../../../i18n/index.js';
import { levelNeed } from '../../../systems/core/levelNeed.js';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { getItem } from '../../../config/registries/itemRegistry.js';
import { tokenName } from '../../../config/registries/tokenRegistry.js';

/**
 * The recipe list a station's or Foundation's card flips to: one row per recipe, level first,
 * a hero-face divider at each permitted hero's level, the next locked recipes named but greyed, and a
 * search over inputs and outputs. One click on a row chooses it, except on an ingredient: that is
 * its own target (its own white outline, the row's goes out) and opens the ingredient's page in the
 * Encyclopedia, when the card gives `onLookUp`. Rows never wrap or cut off: the card grows to the
 * widest row, and the card's scroller takes the height.
 */

const WHITE = 'var(--color-ui-white)';
const GOLD = 'var(--color-ui-gold)';
const RED = 'var(--color-ui-red)';

/** A hero's face: the 16 px head shot at 2×. */
const FACE_PX = 32;

const qtyText = (min, max) => (min === max ? `${min}` : `${min}–${max}`);

const faceOf = (hero) => {
    const path = resolveSpritePath(hero?.icon || 'hn_recruit_icon_por') || resolveSpritePath(hero?.spriteId || 'hn_recruit_por');
    return path ? (path.startsWith('/') ? path : `/${path}`) : null;
};

const OutputIcon = ({ out, dim = false }) => (
    out.tokenId
        ? <TokenSprite typeId={out.tokenId} surface={TOKEN_SURFACE.CATALOGUE} alt="" className={dim ? 'opacity-60' : undefined} />
        : <ItemIcon item={out.itemId} size={32} title={null} className={dim ? 'opacity-60' : undefined} />
);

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
    const have = `Have ${input.have.toLocaleString('en-US')}, need ${input.need.toLocaleString('en-US')}`;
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
            <span style={{ color: input.short ? RED : undefined }}>{input.have.toLocaleString('en-US')}/{input.need.toLocaleString('en-US')}</span>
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

const OutputHeadline = ({ out }) => (
    <OutputTip out={out}>
        <span data-recipe-output={out.itemId || out.tokenId} className="inline-flex items-center gap-1 font-bold text-white">
            <OutputIcon out={out} />
            <span className="tabular-nums">{qtyText(out.min, out.max)}</span>
            <span>{out.name}</span>
        </span>
    </OutputTip>
);

const Byproduct = ({ out }) => (
    <OutputTip out={out} note={out.chance != null ? `${chanceText(out.chance)} base chance each craft` : null}>
        <span data-recipe-byproduct={out.itemId || out.tokenId} className="inline-flex items-center gap-0.5 ui-text-small text-gi-muted">
            <OutputIcon out={out} dim />
            <span>{out.name}</span>
            {out.chance != null && <span className="tabular-nums">{chanceText(out.chance)} base</span>}
        </span>
    </OutputTip>
);

/** A crop's grow time and how many harvests it gives once ripe. */
const CropTerms = ({ crop }) => {
    const harvests = `${crop.harvests.toLocaleString('en-US')} ${crop.harvests === 1 ? 'harvest' : 'harvests'}`;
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

const RecipeRow = ({ row, skill, crop = null, selected, onChoose, onLookUp }) => {
    const [hover, setHover] = useState(false);
    // The pointer on an ingredient link: the link is outlined, not the row.
    const [onLink, setOnLink] = useState(false);
    const rowLit = hover && !onLink;
    return (
        <button
            type="button"
            data-recipe-id={row.id}
            data-recipe-selected={selected ? 'true' : undefined}
            onClick={(e) => { e.stopPropagation(); onChoose(row.id); }}
            onPointerEnter={() => setHover(true)}
            onPointerLeave={() => { setHover(false); setOnLink(false); }}
            className={cn('flex items-center gap-2 px-1.5 py-0.5 text-left whitespace-nowrap cursor-pointer ui-text-body text-gi-text', selected && 'bg-gi-gold/15')}
            style={{
                outline: rowLit ? `2px solid ${WHITE}` : (selected ? `2px solid ${GOLD}` : 'none'),
                outlineOffset: -2
            }}
        >
            <RecipeLevel level={row.level} skill={skill}>
                <span data-recipe-level className="w-6 shrink-0 text-right tabular-nums font-bold" style={selected ? { color: GOLD } : undefined}>{row.level}</span>
            </RecipeLevel>
            {row.inputs.map(i => <InputPill key={i.itemId} input={i} onLookUp={onLookUp} onHover={setOnLink} />)}
            {row.requirements.map(r => <RequirementBar key={r.key} req={r} />)}
            {(row.inputs.length > 0 || row.requirements.length > 0) && <span className="text-gi-muted">→</span>}
            {row.main && <OutputHeadline out={row.main} />}
            {row.byproducts.map(b => <Byproduct key={b.itemId || b.tokenId} out={b} />)}
            <span className="flex-1" />
            {crop && <CropTerms crop={crop} />}
            {row.xp > 0 && <span data-recipe-xp className="ui-text-small text-gi-muted tabular-nums">+{row.xp.toLocaleString('en-US')} XP</span>}
            {row.durationMs > 0 && <RecipeTime row={row} />}
        </button>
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

/** A recipe no one in the guild can run yet: its level, what it makes and its name, greyed. Not choosable. */
const LockedRow = ({ entry, skill }) => {
    const out = (entry.recipe?.outputs || []).find(o => o?.itemId || o?.tokenId);
    const outName = out ? (out.tokenId ? tokenName(out.tokenId) : getItem(out.itemId)?.name) : null;
    const name = entry.recipe?.name || outName || entry.recipe?.id || '';
    return (
        <div data-recipe-locked={entry.level} aria-disabled="true" className="flex items-center gap-2 px-1.5 py-0.5 whitespace-nowrap ui-text-body text-gi-muted">
            <RecipeLevel level={entry.level} skill={skill}>
                <span className="w-6 shrink-0 text-right tabular-nums font-bold">{entry.level}</span>
            </RecipeLevel>
            {out && (
                <OutputTip out={{ ...out, name: outName || '' }}>
                    <OutputIcon out={out} dim />
                </OutputTip>
            )}
            <span data-recipe-locked-name className="font-bold">{name}</span>
        </div>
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

    // Opens scrolled to the current recipe, in whichever arrow-bar list holds the card.
    useLayoutEffect(() => {
        const root = rootRef.current;
        const row = root?.querySelector('[data-recipe-selected="true"]');
        const scroller = root?.closest('[data-scroll-list]');
        if (!row || !scroller) return;
        const r = row.getBoundingClientRect();
        const s = scroller.getBoundingClientRect();
        scroller.scrollTop += (r.top + r.height / 2) - (s.top + s.height / 2);
    }, []);

    // Escape goes back to the card, one layer at a time, before the card's own Escape closes it.
    useEscapeLayer(!!onBack, () => onBack?.());

    const hasRecipes = entries.some(e => e.kind === ENTRY.RECIPE || e.kind === ENTRY.LOCKED);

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
            <div className="bg-black/65 py-1 flex flex-col">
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
                    if (entry.kind === ENTRY.LOCKED) return <LockedRow key={`l${entry.key}`} entry={entry} skill={skill} />;
                    const row = recipeRowOf(entry.recipe, entry.level, instanceId, undefined, workSkill);
                    return <RecipeRow key={row.id} row={row} skill={skill} crop={isField ? cropTermsOf(entry.recipe) : null} selected={row.id === selectedRecipeId} onChoose={onChoose} onLookUp={onLookUp} />;
                })}
            </div>
        </div>
    );
};
