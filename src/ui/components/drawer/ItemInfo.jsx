import { t } from '../../../i18n/index.js';
import { countFull } from '../../../utils/Formatters.js';
import { cn } from '../../utils/cn.js';
import { RuleLine } from '../base/EffectName.jsx';
import { SkillIconText } from '../base/SkillIconText.jsx';
import { toolOf, toolKindLabel, neededToolOf, toolMeets } from '../../../config/registries/toolKinds.js';
import { getAllTokenTypes } from '../../../config/registries/tokenRegistry.js';
import { stackWorth } from '../../../config/registries/itemCoins.js';
import { getSkill } from '../../../config/registries/skillRegistry.js';
import { weaponStyleOf } from '../../../config/registries/weaponStyles.js';
import { itemTipFacts, itemTypeLabel, ItemDetailLines } from './ItemTip.jsx';

const skillName = (id) => getSkill(id)?.name || id;

/** One line on how an item is used: what it says, and its kind (`bait-saving`, `breaks`, `restores`). */
const line = (kind, text) => ({ kind, text });

/** "A, B and C" */
function listText(names) {
    if (names.length < 2) return names[0] || '';
    return t('itemInfo.and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** What it is in a word or two: "Sword", "Ore", "Drink". A weapon's first tag is "Weapon"; its second names the kind. */
export function typeWordOf(item) {
    const tags = Array.isArray(item?.tags) ? item.tags.filter(Boolean) : [];
    if (weaponStyleOf(item) && tags.length > 1 && /^weapon$/i.test(tags[0])) return tags[1];
    return tags[0] || itemTypeLabel(item);
}

/** The skills of the nodes a tool lets a hero work, by the work check's own rule, each once. */
function toolSkills(tool) {
    const skills = [];
    for (const def of Object.values(getAllTokenTypes())) {
        const need = neededToolOf(def);
        if (!need || !toolMeets(tool, need)) continue;
        const skill = def?.config?.skill;
        if (skill && !skills.includes(skill)) skills.push(skill);
    }
    return skills;
}

/** A tool's own lines past its type word: the Bait it saves, its chance to break. */
function toolLines(tip) {
    return [line('bait-saving', tip.baitSaving), line('breaks', tip.breaks)].filter(l => l.text);
}

/** "Tier 3 Fishing tool": a tool's tier and the skill of the nodes it works (its kind's name for none). */
function toolTypeWord(tool) {
    const skills = toolSkills(tool);
    const skill = skills.length ? listText(skills.map(skillName)) : toolKindLabel(tool.kind);
    return t('itemInfo.toolType', { tier: tool.tier, skill });
}

/**
 * The item-info parts as plain facts: the type word, the lines on its use (a tool's Bait saving, a
 * break chance, what a food restores), the level it needs, and the effect lines (each effect's
 * rules only: no title, no explanation line). No list of where it is used and no line on the slot
 * it is carried in: the type word says what it is. `tip` is everything else the item says.
 */
export function itemInfoFacts(item) {
    const tip = itemTipFacts(item);
    const tool = toolOf(item);
    const used = tool ? toolLines(tip) : [];
    // A weapon breaks at a defeat, a lure at a catch.
    if (!tool && tip.breaks) used.push(line('breaks', tip.breaks));
    if (tip.restores != null) used.push(line('restores', t('itemTip.restores', { amount: tip.restores })));
    return {
        tip,
        type: tool ? toolTypeWord(tool) : typeWordOf(item),
        used,
        needs: tip.needs,
        effects: tip.effects.rows.map(row => ({ id: row.id, applied: !!row.applied, lines: row.lines })),
        // One item's worth, by the rule selling uses; 0 (none authored) shows no coin.
        worth: stackWorth(item, 1)
    };
}

/** The top bar's coin, at its own 32 px. */
const COIN_SRC = '/assets/ui/u_coin_small.png';

/** One item's worth: the coin and the number, no word. */
const ItemWorth = ({ worth }) => (
    <span data-item-info-worth className="mt-1 shrink-0 inline-flex items-center gap-0.5 tabular-nums font-bold text-white">
        <img src={COIN_SRC} alt="" width={32} height={32} className="-my-2 -ml-1.5 shrink-0" style={{ imageRendering: 'pixelated' }} />
        {countFull(worth)}
    </span>
);

const Part = ({ children, ...rest }) => (
    <div className="flex flex-col gap-0.5 pt-1.5 border-t border-gi-border/40" {...rest}>{children}</div>
);

/**
 * What an item is, one layout wherever it is shown (the Bank's tooltip, the Item drawer, the
 * Encyclopedia): its name and count, what it is, the lines on its use, its effect lines; `details`
 * adds the rest (a weapon's stats, resists, its description).
 * - `name={false}` where a header already says the name (the drawer, the Encyclopedia).
 * - `hover`: effect names explain themselves on hover. ⚠️ Never inside a tooltip: its box follows
 *   the pointer, so nothing in it can be hovered.
 */
export const ItemInfo = ({ item, count = null, name = true, hover = false, details = false }) => {
    const facts = itemInfoFacts(item);
    const lines = facts.effects.filter(r => r.lines.length);
    return (
        <div data-item-info className="flex flex-col gap-1.5 text-left self-stretch">
            <div data-item-info-head className="flex items-start gap-3">
                <div className="flex-1 min-w-0 flex flex-col">
                    <div className="flex items-baseline gap-1.5 flex-wrap">
                        {name && <span data-item-info-name className="ui-text-title font-bold text-gi-gold">{item.name}</span>}
                        {count != null && (
                            <span data-item-info-count className="tabular-nums font-bold text-white">
                                {t('itemTip.count', { count: countFull(count) })}
                            </span>
                        )}
                    </div>
                    <span data-item-info-type className="ui-text-small font-bold uppercase tracking-wider text-gi-gold/75">{facts.type}</span>
                </div>
                {facts.worth > 0 && <ItemWorth worth={facts.worth} />}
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

/** The details past the parts; what a food restores is already among the lines on its use. */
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
