import { useMemo } from 'react';
import { Gift, Plus, X } from 'lucide-react';
import { useEntityStore } from '../../stores/useEntityStore';
import { Section } from '../shared/EditorLayout';
import { NumberCell } from '../shared/IOEntryList';
import { SKILLS, chestFindings } from '../../utils/constants';

/**
 * An item as its skill's Treasure Chest (`chest: { skill, entries: [{ itemId, weight, minQty, maxQty }] }`):
 * a finished cycle in the skill may drop one, at the hero's chest chance; using one from the Bank
 * opens it for one entry, picked by weight as a Rare drop table picks its find, its amount from Min
 * to Max. The game's reader is `src/config/registries/chestTables.js`, the opening
 * `src/systems/inventory/ItemUse.js`.
 *
 * Written only while it has a skill or an entry: clearing both drops the key, so every other item's
 * record stays byte-identical.
 */

const NEW_ENTRY = Object.freeze({ itemId: '', weight: 10, minQty: 1, maxQty: 1 });

/** A share of the openings, as the author reads it: `75%`. */
function percent(value) {
  const v = Number(value);
  if (!(v > 0)) return '—';
  return `${v >= 1 ? Math.round(v * 10) / 10 : Number(v.toPrecision(2))}%`;
}

export default function ChestBlock({ item, onPatch }) {
  const items = useEntityStore((s) => s.items);
  const chest = item?.chest && typeof item.chest === 'object' ? item.chest : null;
  const entries = Array.isArray(chest?.entries) ? chest.entries : [];
  const skill = typeof chest?.skill === 'string' ? chest.skill : '';
  const total = entries.reduce((sum, e) => sum + (Number(e.weight) > 0 ? Number(e.weight) : 0), 0);

  const itemList = useMemo(
    () => Object.values(items || {}).filter((i) => i?.id && i.id !== item?.id).sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id))),
    [items, item?.id]
  );
  // The chest's problems as the audits say them, held against every item (a second chest for its skill too).
  const itemId = item?.id;
  const problems = useMemo(
    () => (chest ? chestFindings({ items, isSkill: (id) => SKILLS.some((s) => s.id === id) }).filter((f) => f.entityId === itemId) : []),
    [chest, items, itemId]
  );

  const write = (next) => {
    const keep = next.skill || next.entries.length;
    onPatch({ chest: keep ? { skill: next.skill, entries: next.entries } : undefined });
  };
  const setEntry = (i, patch) => write({ skill, entries: entries.map((e, k) => (k === i ? { ...e, ...patch } : e)) });

  return (
    <Section title="Treasure Chest" icon={<Gift size={14} />}>
      <div data-field="chest" className="space-y-3">
        <p className="text-[11px] text-gray-500 leading-relaxed">
          Makes this item a skill&apos;s Treasure Chest. A finished cycle in that skill may drop one, at the
          hero&apos;s chest chance (a scroll special; no hero has one until it is in the game). Using a
          chest from the Bank opens it for one find from this table, picked by weight, its amount from
          Min to Max, straight into the Bank. A skill with no chest drops none. Blank: not a chest.
        </p>

        <label className="block w-48" data-chest-skill>
          <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600 block mb-0.5">Skill</span>
          <select
            aria-label="Skill"
            value={skill}
            onChange={(ev) => write({ skill: ev.target.value, entries })}
            className="w-full"
            style={{ fontSize: 12 }}
          >
            <option value="">Not a chest</option>
            {skill && !SKILLS.some((s) => s.id === skill) && <option value={skill}>{skill} (missing)</option>}
            {SKILLS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>

        {entries.length > 0 && (
          <div className="p-3 rounded-lg space-y-2" style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}>
            {entries.map((e, i) => {
              const known = !e.itemId || items?.[e.itemId];
              const share = total > 0 && Number(e.weight) > 0 ? Number(e.weight) / total : 0;
              return (
                <div key={i} data-chest-index={i} className="flex items-end gap-2">
                  <label className="flex-1 min-w-0 block">
                    <span className="text-[9px] font-bold uppercase tracking-wider text-gray-600 block mb-0.5">Find</span>
                    <select
                      aria-label="Find"
                      data-chest-item
                      value={e.itemId || ''}
                      onChange={(ev) => setEntry(i, { itemId: ev.target.value })}
                      className="w-full"
                      style={{ fontSize: 12 }}
                    >
                      <option value="">Choose an item</option>
                      {!known && <option value={e.itemId}>{e.itemId} (missing)</option>}
                      {itemList.map((it) => <option key={it.id} value={it.id}>{it.name || it.id}</option>)}
                    </select>
                  </label>
                  <div className="w-16" data-chest-weight>
                    <NumberCell label="Weight" value={e.weight ?? ''} min={0} onChange={(v) => setEntry(i, { weight: Math.max(0, Number.isFinite(v) ? v : 0) })} />
                  </div>
                  <div className="w-14" data-chest-min>
                    <NumberCell label="Min" value={e.minQty ?? 1} min={0} onChange={(v) => setEntry(i, { minQty: v, maxQty: Math.max(v, e.maxQty ?? 1) })} />
                  </div>
                  <div className="w-14" data-chest-max>
                    <NumberCell label="Max" value={e.maxQty ?? 1} min={0} onChange={(v) => setEntry(i, { maxQty: v, minQty: Math.min(v, e.minQty ?? 1) })} />
                  </div>
                  <span data-chest-share aria-label="Its share of the openings" className="w-12 text-right text-[11px] text-gray-300 pb-1">{percent(share * 100)}</span>
                  <button
                    type="button"
                    data-remove-chest
                    aria-label="Remove this find"
                    onClick={() => write({ skill, entries: entries.filter((_, k) => k !== i) })}
                    className="text-gray-500 hover:text-red-400 pb-1.5"
                    style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 0 }}
                  >
                    <X size={12} />
                  </button>
                </div>
              );
            })}
            <p className="text-[10px] text-gray-600 leading-relaxed">
              Weights are shares of the openings: 3 and 1 read as 75 % and 25 % of the chests opened.
            </p>
          </div>
        )}

        {problems.map((f, i) => (
          <p key={i} data-chest-problem className="text-[11px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
            {item.name || item.id} {f.message}.
          </p>
        ))}

        <button
          type="button"
          data-add-chest
          onClick={() => write({ skill, entries: [...entries, { ...NEW_ENTRY }] })}
          className="btn-ghost text-xs flex items-center gap-1"
          style={{ padding: '4px 10px' }}
        >
          <Plus size={12} /> Add a find
        </button>
      </div>
    </Section>
  );
}
