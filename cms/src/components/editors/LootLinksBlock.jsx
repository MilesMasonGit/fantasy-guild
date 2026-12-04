import { useMemo } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { useEntityStore } from '../../stores/useEntityStore';
import { Section } from '../shared/EditorLayout';
import { specialsFindings, refineYieldOf, LOOT_LINK_FIELDS } from '../../utils/constants';
import { proposeNextTier, proposeRefinedBy, refiningRecipesOf, recipesOfPools } from '../../engine/lootLinkProposals';

/**
 * An item's two loot links (`src/config/registries/lootLinks.js`), each a field the content agent
 * sets: `nextTier`, the item a work cycle's line of this item lands as on a Transmute, and
 * `refinedBy`, the recipe whose first output it lands as under Refine, at that recipe's own rate.
 * The game derives neither; each picker shows the editor's suggestion
 * (`engine/lootLinkProposals.js`) to take with one click, and the check's findings on this item.
 *
 * Written only while set: clearing a link drops its key, so every other item's record stays
 * byte-identical.
 */

const byName = (a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id));

/** One unit's refined amount as the author reads it: `0.5`. */
function perUnitText(n) {
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 100) / 100);
}

export default function LootLinksBlock({ item, onPatch }) {
  const items = useEntityStore((s) => s.items);
  const tokens = useEntityStore((s) => s.tokens);
  const effects = useEntityStore((s) => s.effects);
  const recipePools = useEntityStore((s) => s.recipePools);
  const itemId = item?.id;
  const next = typeof item?.[LOOT_LINK_FIELDS.NEXT_TIER] === 'string' ? item[LOOT_LINK_FIELDS.NEXT_TIER] : '';
  const refinedBy = typeof item?.[LOOT_LINK_FIELDS.REFINED_BY] === 'string' ? item[LOOT_LINK_FIELDS.REFINED_BY] : '';

  const itemList = useMemo(
    () => Object.values(items || {}).filter((i) => i?.id && i.id !== itemId).sort(byName),
    [items, itemId]
  );
  const recipes = useMemo(() => recipesOfPools(recipePools), [recipePools]);
  const refining = useMemo(() => refiningRecipesOf(itemId, recipePools), [itemId, recipePools]);
  const tierProposal = useMemo(() => proposeNextTier(itemId, { tokens, items, recipePools }), [itemId, tokens, items, recipePools]);
  const refineProposal = useMemo(() => proposeRefinedBy(itemId, { tokens, recipePools }), [itemId, tokens, recipePools]);
  const problems = useMemo(
    () => (next || refinedBy
      ? specialsFindings({ tokens, items, effects, recipes }).filter((f) => f.entityType === 'Item' && f.entityId === itemId && (f.field === LOOT_LINK_FIELDS.NEXT_TIER || f.field === LOOT_LINK_FIELDS.REFINED_BY))
      : []),
    [next, refinedBy, tokens, items, effects, recipes, itemId]
  );

  const set = (field, value) => onPatch({ [field]: value || undefined });
  const nameOfItem = (id) => items?.[id]?.name || id;
  const recipeOf = (id) => recipes.find((r) => r.id === id) || null;
  const nameOfRecipe = (id) => recipeOf(id)?.name || id;
  const refined = refinedBy && recipeOf(refinedBy) ? refineYieldOf(itemId, recipeOf(refinedBy)) : null;

  return (
    <Section title="Loot links" icon={<ArrowUpRight size={14} />}>
      <div data-field="loot-links" className="space-y-3">
        <p className="text-[11px] text-gray-500 leading-relaxed">
          What the scroll specials turn this item into when a work cycle gives it. Transmute lands it as its
          next tier; Refine lands it as what its recipe makes, at the recipe&apos;s own rate, the recipe&apos;s
          other items not taken and no XP for its skill. Blank: never transmuted or refined.
        </p>

        <div className="grid grid-cols-2 gap-4">
          <div className="block" data-link="next-tier">
            <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600 block mb-0.5">Next tier (Transmute)</span>
            <select
              aria-label="Next tier"
              value={next}
              onChange={(ev) => set(LOOT_LINK_FIELDS.NEXT_TIER, ev.target.value)}
              className="w-full"
              style={{ fontSize: 12 }}
            >
              <option value="">None</option>
              {next && !items?.[next] && <option value={next}>{next} (missing)</option>}
              {itemList.map((it) => <option key={it.id} value={it.id}>{it.name || it.id}</option>)}
            </select>
            <span data-suggest="next-tier" className="text-[10px] text-gray-600 leading-relaxed block mt-1">
              {tierProposal.itemId ? (
                <>
                  Suggested: {nameOfItem(tierProposal.itemId)} (the same skill and tags, from level {tierProposal.level}).{' '}
                  {tierProposal.itemId !== next && (
                    <button type="button" data-take="next-tier" className="btn-ghost text-[10px]" style={{ padding: '1px 6px' }}
                      onClick={() => set(LOOT_LINK_FIELDS.NEXT_TIER, tierProposal.itemId)}>Use it</button>
                  )}
                </>
              ) : tierProposal.why === 'several'
                ? `No suggestion: ${tierProposal.choices.map(nameOfItem).join(', ')} all come next. Your call.`
                : tierProposal.why === 'top'
                  ? 'No suggestion: nothing of the same skill and tags comes further up.'
                  : 'No suggestion: no node, water or Field gives it for sure.'}
            </span>
          </div>

          <div className="block" data-link="refined-by">
            <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600 block mb-0.5">Refined by (Refine)</span>
            <select
              aria-label="Refined by"
              value={refinedBy}
              onChange={(ev) => set(LOOT_LINK_FIELDS.REFINED_BY, ev.target.value)}
              className="w-full"
              style={{ fontSize: 12 }}
            >
              <option value="">None</option>
              {refinedBy && !refining.some((r) => r.id === refinedBy) && (
                <option value={refinedBy}>{nameOfRecipe(refinedBy)} ({recipeOf(refinedBy) ? 'cannot refine it' : 'missing'})</option>
              )}
              {refining.map((r) => <option key={r.id} value={r.id}>{r.name || r.id}</option>)}
            </select>
            <span data-suggest="refined-by" className="text-[10px] text-gray-600 leading-relaxed block mt-1">
              {refineProposal ? (
                <>
                  Suggested: {nameOfRecipe(refineProposal.recipeId)}
                  {refineProposal.otherInputs.length > 0 && ` (it also takes ${refineProposal.otherInputs.map(nameOfItem).join(', ')}, which Refine skips: check it is the step meant)`}.{' '}
                  {refineProposal.recipeId !== refinedBy && (
                    <button type="button" data-take="refined-by" className="btn-ghost text-[10px]" style={{ padding: '1px 6px' }}
                      onClick={() => set(LOOT_LINK_FIELDS.REFINED_BY, refineProposal.recipeId)}>Use it</button>
                  )}
                </>
              ) : 'No suggestion: no recipe takes it first and makes an item every time.'}
            </span>
            {refined && (
              <span data-refine-rate className="text-[10px] text-gray-400 leading-relaxed block mt-1">
                One {item.name || itemId} lands as {perUnitText(refined.perUnit)} {nameOfItem(refined.itemId)}, a part made whole by chance.
              </span>
            )}
          </div>
        </div>

        {problems.map((f, i) => (
          <p key={i} data-link-problem className="text-[11px] leading-relaxed" style={{ color: f.severity === 'warning' ? 'var(--color-text-muted)' : 'var(--color-warning)' }}>
            {item.name || itemId} {f.message}.
          </p>
        ))}
      </div>
    </Section>
  );
}
