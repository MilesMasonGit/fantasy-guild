import { t } from '../../../i18n/index.js';
import { cn } from '../../utils/cn.js';
import { RuleLine } from '../base/EffectName.jsx';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { toolOf } from '../../../config/registries/toolKinds.js';
import { listRecipes } from '../../../config/registries/recipePoolRegistry.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { weaponStyleOf } from '../../../config/registries/weaponStyles.js';
import { getCategoryInfo, isGearCategory, isWeaponCategory } from '../../../config/registries/equipmentCategories.js';
import { itemTipFacts, itemTypeLabel, ItemDetailLines } from './ItemTip.jsx';

const skillName = (id) => getSkill(id)?.name || id;

/** One Used in line: what it says, and its kind (`slot`, `recipes`, `tool`, `works`, `bait-saving`, `breaks`, `restores`). */
const line = (kind, text) => ({ kind, text });

/** "A, B and C" */
function listText(names) {
    if (names.length < 2) return names[0] || '';
    return t('itemInfo.and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** The recipes that consume an item, and their skills, each once. */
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

/** What it is in a word or two: "Sword", "Ore", "Drink". A weapon's first tag is "Weapon"; its second names the kind. */
export function typeWordOf(item) {
    const tags = Array.isArray(item?.tags) ? item.tags.filter(Boolean) : [];
    if (weaponStyleOf(item) && tags.length > 1 && /^weapon$/i.test(tags[0])) return tags[1];
    return tags[0] || itemTypeLabel(item);
}

/**
 * Where an item is used, by its kind: a drink or food by its slot, gear by its slot (and a weapon's
 * fighting skill), a material by the skills of the recipes that consume it (`full` names the
 * recipes too). A tool's lines are its own (`toolLines`).
 */
function usedInLines(item, full) {
    const slot = item?.equipSlot;
    if (slot === 'drink' || slot === 'food') return [line('slot', t(`itemInfo.${slot}`))];
    if (slot) {
        const label = getCategoryInfo(slot).label;
        const style = weaponStyleOf(item);
        if (style) return [line('slot', t('itemInfo.equippedFor', { slot: label, skill: skillName(style) }))];
        return [line('slot', t(isGearCategory(slot) || isWeaponCategory(slot) ? 'itemInfo.equipped' : 'itemInfo.carried', { slot: label }))];
    }
    const { names, skills } = recipesConsuming(item?.id);
    if (!skills.length) return [];
    const skillsText = listText(skills.map(skillName));
    return [line('recipes', full && names.length
        ? t('itemInfo.usedInRecipesList', { skills: skillsText, list: listText(names) })
        : t('itemInfo.usedInRecipes', { skills: skillsText }))];
}

/** A tool's lines: its kind and tier, the nodes it works, the Bait it saves, its chance to break. */
function toolLines(tip) {
    return [line('tool', tip.tool), line('works', tip.works), line('bait-saving', tip.baitSaving), line('breaks', tip.breaks)].filter(l => l.text);
}

/**
 * The item-info parts as plain facts: the type word, the Used in lines (a tool's own lines, what a
 * food restores), the level it needs, and the effect lines (each effect's rules only: no title, no
 * explanation line). `full` is the drawer's longer Used in. `tip` is everything else the item says.
 */
export function itemInfoFacts(item, { full = false } = {}) {
    const tip = itemTipFacts(item);
    const used = toolOf(item) ? toolLines(tip) : usedInLines(item, full);
    // A weapon breaks at a defeat, a lure at a catch.
    if (!toolOf(item) && tip.breaks) used.push(line('breaks', tip.breaks));
    if (tip.restores != null) used.push(line('restores', t('itemTip.restores', { amount: tip.restores })));
    return {
        tip,
        type: typeWordOf(item),
        used,
        needs: tip.needs,
        effects: tip.effects.rows.map(row => ({ id: row.id, applied: !!row.applied, lines: row.lines }))
    };
}

const Part = ({ children, ...rest }) => (
    <div className="flex flex-col gap-0.5 pt-1.5 border-t border-gi-border/40" {...rest}>{children}</div>
);

/**
 * What an item is, one layout wherever it is shown (the Bank's tooltip, the Item drawer, the
 * Encyclopedia): its name and count, what it is, where it is used, its effect lines; `details`
 * adds the rest (a weapon's stats, resists, its description).
 * - `name={false}` where a header already says the name (the drawer, the Encyclopedia).
 * - `full`: the drawer's longer Used in lines.
 * - `hover`: effect names explain themselves on hover. ⚠️ Never inside a tooltip: its box follows
 *   the pointer, so nothing in it can be hovered.
 */
export const ItemInfo = ({ item, count = null, name = true, full = false, hover = false, details = false }) => {
    const facts = itemInfoFacts(item, { full });
    const lines = facts.effects.filter(r => r.lines.length);
    return (
        <div data-item-info className="flex flex-col gap-1.5 text-left self-stretch">
            <div data-item-info-head className="flex flex-col">
                <div className="flex items-baseline gap-1.5 flex-wrap">
                    {name && <span data-item-info-name className="ui-text-title font-bold text-gi-gold">{item.name}</span>}
                    {count != null && (
                        <span data-item-info-count className="tabular-nums font-bold text-white">
                            {t('itemTip.count', { count: count.toLocaleString('en-US') })}
                        </span>
                    )}
                </div>
                <span data-item-info-type className="ui-text-small font-bold uppercase tracking-wider text-gi-gold/75">{facts.type}</span>
            </div>
            {(facts.used.length > 0 || facts.needs) && (
                <Part data-item-info-used-in>
                    {facts.used.map(({ kind, text }) => <div key={kind} data-item-info-used={kind} className="text-white">{text}</div>)}
                    {facts.needs && (
                        <div data-item-info-needs className="text-white"><SkillIconText text={facts.needs.text} icons={facts.needs.icons} /></div>
                    )}
                </Part>
            )}
            {lines.length > 0 && (
                <Part data-item-info-effects>
                    {lines.map(row => row.lines.map((segments, i) => (
                        <div key={`${row.id}-${i}`} data-item-info-effect={row.id} className={cn('leading-snug text-white', row.applied && 'pl-2')}>
                            <RuleLine segments={segments} hover={hover} />
                        </div>
                    )))}
                </Part>
            )}
            {details && <DetailPart tip={facts.tip} />}
        </div>
    );
};

/** The details past the parts; what a food restores is already in its Used in. */
const DetailPart = ({ tip }) => {
    const shown = { ...tip, restores: null };
    const any = shown.stats || shown.arrow || shown.ammo || shown.offHand || shown.resists.length || shown.cuts.length || shown.description;
    if (!any) return null;
    return (
        <div data-item-info-details className="flex flex-col gap-1 pt-1.5 border-t border-gi-border/40">
            <ItemDetailLines facts={shown} />
        </div>
    );
};

export default ItemInfo;
