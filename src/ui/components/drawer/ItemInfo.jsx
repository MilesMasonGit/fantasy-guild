import { t } from '../../../i18n/index.js';
import { cn } from '../../utils/cn.js';
import { ItemIcon } from '../base/ItemIcon.jsx';
import { RuleLine } from '../base/EffectName.jsx';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { toolOf, neededToolOf, toolMeets } from '../../../config/registries/toolKinds.js';
import { getAllTokenTypes, tokenName } from '../../../config/registries/tokenRegistry.js';
import { listRecipes } from '../../../config/registries/recipePoolRegistry.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { weaponStyleOf } from '../../../config/registries/weaponStyles.js';
import { getCategoryInfo, isGearCategory, isWeaponCategory } from '../../../config/registries/equipmentCategories.js';
import { coinWorthOf } from '../../../config/registries/itemCoins.js';
import { itemTipFacts, itemTypeLabel } from './ItemTip.jsx';

/** The coin beside an item's worth: the top bar's coin, at its own 32 px. */
const COIN_SRC = '/assets/ui/u_coin_small.png';

/** How many places a tool's Used in line names on hover; the drawer names them all. */
const PLACES_ON_HOVER = 3;

const skillName = (id) => getSkill(id)?.name || id;

/** "A, B and C" */
function listText(names) {
    if (names.length < 2) return names[0] || '';
    return t('itemInfo.and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** The nodes a tool lets a hero work, by the work check's own rule, and the skill they are worked by. */
function toolPlaces(tool) {
    const places = [];
    const skills = [];
    for (const [id, def] of Object.entries(getAllTokenTypes())) {
        const need = neededToolOf(def);
        if (!need || !toolMeets(tool, need)) continue;
        const name = def?.name || tokenName(id);
        if (!places.includes(name)) places.push(name);
        const skill = def?.config?.skill;
        if (skill && !skills.includes(skill)) skills.push(skill);
    }
    return { places, skills };
}

/** The recipes that consume an item, and their skills. */
function recipesConsuming(itemId) {
    const names = [];
    const skills = [];
    for (const recipe of listRecipes()) {
        if (!recipe?.inputs?.some(i => i?.itemId === itemId)) continue;
        if (recipe.name && !names.includes(recipe.name)) names.push(recipe.name);
        if (recipe.skill && !skills.includes(recipe.skill)) skills.push(recipe.skill);
    }
    return { names, skills };
}

/** What it is in a word or two: "Tier 2 Fishing tool", "Sword", "Ore", "Drink". */
function typeWordOf(item, tool, toolSkills) {
    if (tool) return t('itemInfo.toolType', { tier: tool.tier, skill: toolSkills.length ? listText(toolSkills.map(skillName)) : itemTypeLabel(item) });
    const tags = Array.isArray(item?.tags) ? item.tags.filter(Boolean) : [];
    // A weapon's first tag is "Weapon"; its second names the kind.
    if (weaponStyleOf(item) && tags.length > 1 && /^weapon$/i.test(tags[0])) return tags[1];
    return tags[0] || itemTypeLabel(item);
}

/** Where it is used: the Used in lines, by the item's kind. `full` names every place (the drawer). */
function usedInLines(item, tool, places, full) {
    if (tool) {
        if (!places.places.length) return [];
        const skill = listText(places.skills.map(skillName));
        const shown = full ? places.places : places.places.slice(0, PLACES_ON_HOVER);
        const more = places.places.length - shown.length;
        return [more > 0
            ? t('itemInfo.usedAtMore', { skill, list: shown.join(', '), n: more })
            : t('itemInfo.usedAt', { skill, list: listText(shown) })];
    }
    const slot = item?.equipSlot;
    if (slot === 'drink' || slot === 'food') return [t(`itemInfo.${slot}`)];
    if (slot) {
        const label = getCategoryInfo(slot).label;
        const style = weaponStyleOf(item);
        if (style) return [t('itemInfo.equippedFor', { slot: label, skill: skillName(style) })];
        return [t(isGearCategory(slot) || isWeaponCategory(slot) ? 'itemInfo.equipped' : 'itemInfo.carried', { slot: label })];
    }
    const { names, skills } = recipesConsuming(item?.id);
    if (!skills.length) return [];
    const skillsText = listText(skills.map(skillName));
    return [full && names.length
        ? t('itemInfo.usedInRecipesList', { skills: skillsText, list: listText(names) })
        : t('itemInfo.usedInRecipes', { skills: skillsText })];
}

/**
 * The five parts as plain facts: the type word, the Used in lines (with a tool's own lines and
 * what a food restores), the effect lines (their rules only: no effect title, no explanation
 * line), and one item's worth in coins. `full` is the drawer's longer Used in.
 */
export function itemInfoFacts(item, { full = false } = {}) {
    const tip = itemTipFacts(item);
    const tool = toolOf(item);
    const places = tool ? toolPlaces(tool) : { places: [], skills: [] };
    const used = usedInLines(item, tool, places, full);
    if (tip.restores != null) used.push(t('itemTip.restores', { amount: tip.restores }));
    if (tip.baitSaving) used.push(tip.baitSaving);
    if (tip.breaks) used.push(tip.breaks);
    return {
        tip,
        type: typeWordOf(item, tool, places.skills),
        used,
        needs: tip.needs,
        effects: tip.effects.rows.map(row => ({ id: row.id, applied: !!row.applied, lines: row.lines })),
        worth: coinWorthOf(item)
    };
}

/** The coin and the number, nothing else. */
export const ItemWorth = ({ worth, className }) => (
    <span data-item-info-worth className={cn('inline-flex items-center gap-0.5 tabular-nums font-bold text-white', className)}>
        <img src={COIN_SRC} alt="" width={32} height={32} className="-my-2 -ml-1.5 shrink-0" style={{ imageRendering: 'pixelated' }} />
        {worth.toLocaleString('en-US')}
    </span>
);

const UsedLines = ({ facts, muted = false }) => (
    <>
        {facts.used.map(line => (
            <div key={line} data-item-info-used className={muted ? 'text-white/70' : 'text-white'}>{line}</div>
        ))}
        {facts.needs && (
            <div data-item-info-needs className={muted ? 'text-white/70' : 'text-white'}><SkillIconText text={facts.needs.text} icons={facts.needs.icons} /></div>
        )}
    </>
);

const EffectLines = ({ facts, hover, marker = false }) => (
    <>
        {facts.effects.map(row => row.lines.map((segments, i) => (
            <div key={`${row.id}-${i}`} data-item-info-effect={row.id} className={cn('leading-snug text-white', row.applied && 'pl-2', marker && 'flex gap-1.5')}>
                {marker && <span aria-hidden className="text-gi-gold">▸</span>}
                <RuleLine segments={segments} hover={hover} />
            </div>
        )))}
    </>
);

const hasEffects = (facts) => facts.effects.some(r => r.lines.length);
const hasUsed = (facts) => facts.used.length > 0 || !!facts.needs;

/**
 * One item's info, tooltip and drawer alike: name and count, what it is, where it is used, its
 * effect lines, its worth. `inDrawer` leaves the name to the drawer's header (and C's small sprite
 * to its 4× one) and lets effect names explain themselves on hover; a tooltip's box follows the
 * pointer, so nothing in it can be hovered. `look` is the screenshot page's variant.
 */
export const ItemInfo = ({ item, count = null, look = 'A', inDrawer = false }) => {
    const facts = itemInfoFacts(item, { full: inDrawer });
    const countText = count != null ? t('itemTip.count', { count: count.toLocaleString('en-US') }) : null;
    const name = !inDrawer && <span className="ui-text-title font-bold text-gi-gold">{item.name}</span>;
    const countEl = countText && <span data-item-info-count className="tabular-nums font-bold text-white">{countText}</span>;
    const hover = inDrawer;

    if (look === 'B') {
        return (
            <div data-item-info="B" className="flex flex-col gap-1.5 text-left self-stretch">
                <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0 flex flex-col">
                        <div className="flex items-baseline gap-1.5 flex-wrap">{name}{countEl}</div>
                        <span data-item-info-type className="ui-text-small font-bold uppercase tracking-wider text-gi-gold/75">{facts.type}</span>
                    </div>
                    <ItemWorth worth={facts.worth} className="mt-1" />
                </div>
                {hasUsed(facts) && <div className="flex flex-col gap-0.5 pt-1.5 border-t border-gi-border/40"><UsedLines facts={facts} /></div>}
                {hasEffects(facts) && <div className="flex flex-col gap-0.5 pt-1.5 border-t border-gi-border/40"><EffectLines facts={facts} hover={hover} /></div>}
            </div>
        );
    }

    if (look === 'C') {
        return (
            <div data-item-info="C" className="flex flex-col gap-1.5 text-left self-stretch">
                <div className="flex items-center gap-2">
                    {!inDrawer && <ItemIcon item={item} size={32} title={null} className="shrink-0" />}
                    <div className="flex-1 min-w-0 flex flex-col leading-tight">
                        <div className="flex items-baseline gap-1.5 flex-wrap">{name}{countEl}</div>
                        <span data-item-info-type className="ui-text-small text-gi-muted">{facts.type}</span>
                    </div>
                </div>
                {hasUsed(facts) && <div className="flex flex-col gap-0.5"><UsedLines facts={facts} muted /></div>}
                {hasEffects(facts) && <div className="flex flex-col gap-0.5"><EffectLines facts={facts} hover={hover} marker /></div>}
                <div className="flex justify-end pt-1 border-t border-gi-border/40"><ItemWorth worth={facts.worth} /></div>
            </div>
        );
    }

    return (
        <div data-item-info="A" className="flex flex-col gap-1 text-left self-stretch">
            <div className="flex items-baseline gap-1.5 flex-wrap">{name}{countEl}</div>
            <span data-item-info-type className="text-gi-muted">{facts.type}</span>
            <UsedLines facts={facts} />
            <EffectLines facts={facts} hover={hover} />
            <div className="pt-1"><ItemWorth worth={facts.worth} /></div>
        </div>
    );
};

export default ItemInfo;
