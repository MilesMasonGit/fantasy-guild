import { useMemo, useState } from 'react';
import { Plus, X, Sprout } from 'lucide-react';
import { useEntityStore, makeLifecycleBlock, makeWeightedTokenEntry, makeTrickleEntry, TOKEN_LIFECYCLE_BLOCKS } from '../../stores/useEntityStore';
import {
  FOUNDATION_KINDS, RESPAWN_MODES, RESPAWN_DEFAULTS, RESPAWN_MIN_MS, skillsByLayer,
  expandBearer, stationSkillOf, stationKindOf, stationKindOffers, stationKindLabel, cropTermsOf,
  fieldOf, STANDARD_REACH_U, SKILLS, isWarCampBlock, shopCoinsOf, bandsOfShop, shopBandFindings, FIRST_LATER_BAND_FROM,
  shrineOf, offeringTermsOf, SHRINE_MIN_MS, statementsOf, KEYWORD, CAMP_GROUND_CHOICES, campGroundWords, isEnemyDef,
  groveTieOf,
} from '../../utils/constants';
import { Section, Field } from '../shared/EditorLayout';
import { ItemPicker, ItemList } from './Statements';
import SpritePickerModal from './SpritePickerModal';
import { MasteryTrack, LaboratoryBlock } from './MasteryBlock';
import { resolveSpritePath } from '../../../../src/utils/AssetManager.js';

/**
 * The Token Lifecycle blocks: spawner, grows, foundation, shop, trickle, respawn, field, camp and shrine, each added or removed as a whole.
 * ⚠️ Removing a block writes `undefined`, which JSON.stringify omits, so an absent block stays absent in the file.
 */

const BLOCK_INFO = {
  spawner: { title: 'Spawner', what: 'Adds new Tokens to the mat on a clock, up to its allowance.' },
  grows: { title: 'Grows', what: 'Becomes another Token after a time (Sapling → Tree); a Stump regrows only while the Forest that planted its tree stands, for free; any other growth may cost an item.' },
  foundation: { title: 'Foundation', what: 'Bought at the Shop and built on with a recipe.' },
  shop: { title: 'Shop', what: 'Sold at the Shop, priced in items and coins.' },
  trickle: { title: 'Passive Production', what: 'Drops these items beside the Token once a lap (10 minutes, shortened by Guild Hall stars), all on one timer, no hero needed (Guild Hall only, for now). The Wishing Well adds its Water to the Hall’s.' },
  respawn: { title: 'Respawns', what: 'Comes back after it runs out instead of leaving the mat: refills where it stands after a rest, or regrows from another Token (Tree → Sapling → Tree).' },
  field: { title: 'Field', what: 'Grows its own crop: empty, growing, ripe. Its crops are the recipes it works (a Field or Herb Garden station); the player picks one on it.' },
  camp: { title: 'Camp', what: 'Heroes sent to it work the Tokens of its skill within its reach, one hero per Token (a Logging Camp, a Farmstead). Built on a Foundation like a station.' },
  shrine: { title: 'Shrine', what: 'Its rules (its blessing) hold only while it is lit. A Faith hero working it spends an offering each cycle, which keeps it lit longer; untended it burns down and the blessing goes out.' },
  laboratory: { title: 'Laboratory', what: 'Studies one node in its reach, picked on its card, for its kind’s mastery (a Science station of kind Laboratory). How high a node it reaches.' },
  mastery: { title: 'Mastery track (retired)', what: 'The game no longer reads it: every kind climbs the one Mastery Ladder. Remove it.' },
};

export default function LifecycleBlocks({ token, onChange }) {
  const tokens = useEntityStore((s) => s.tokens);
  const items = useEntityStore((s) => s.items);
  const effects = useEntityStore((s) => s.effects);
  const recipePools = useEntityStore((s) => s.recipePools);

  const tokenOptions = useMemo(
    () => Object.values(tokens)
      .filter(Boolean)
      .map((t) => ({ id: t.id, name: t.name || t.id }))
      .sort((a, b) => a.name.localeCompare(b.name)),
    [tokens]
  );

  const shopGroupNames = useMemo(
    () => [...new Set(Object.values(tokens).map((t) => t?.shop?.group).filter(Boolean))].sort(),
    [tokens]
  );

  // Who owns which tree, as the game works it out from the spawners.
  const groves = useMemo(() => groveTieOf(Object.keys(tokens), (id) => tokens[id] || null), [tokens]);

  const set = (key, value) => onChange(key, value);

  return (
    <Section title="Spawning and Building" icon={<Sprout size={14} />}>
      <div className="space-y-3">
        {TOKEN_LIFECYCLE_BLOCKS.map((key) => {
          const present = token[key] !== undefined && token[key] !== null;
          // A retired block is shown only to be removed, never offered.
          if (key === 'mastery' && !present) return null;
          return (
            <div
              key={key}
              data-block={key}
              className="p-3 rounded-lg"
              style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.06)' }}
            >
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold text-gray-200">{BLOCK_INFO[key].title}</span>
                <span className="flex-1 text-[10px] text-gray-600 truncate">{BLOCK_INFO[key].what}</span>
                {present ? (
                  <button className="btn-ghost text-[10px]" style={{ padding: '2px 8px' }} onClick={() => set(key, undefined)}>
                    Remove
                  </button>
                ) : (
                  <button className="btn-ghost text-[10px] flex items-center gap-1" style={{ padding: '2px 8px' }} onClick={() => set(key, makeLifecycleBlock(key))}>
                    <Plus size={10} /> Add
                  </button>
                )}
              </div>

              {present && (
                <div className="mt-3">
                  {key === 'spawner' && (
                    <SpawnerBlock block={token.spawner} grove={groves.isGrove(token.id)} tokenOptions={tokenOptions} items={items} onChange={(v) => set('spawner', v)} />
                  )}
                  {key === 'spawner' && (token.spawner.spawns || []).some((s) => isEnemyDef(tokens[s?.typeId])) && (
                    <CampGroundField value={token.campGround} onChange={(v) => set('campGround', v)} />
                  )}
                  {key === 'grows' && (
                    <GrowsBlock block={token.grows} selfId={token.id} tokens={tokens} groves={groves} tokenOptions={tokenOptions} items={items} onChange={(v) => set('grows', v)} />
                  )}
                  {key === 'foundation' && (
                    <FoundationBlock block={token.foundation} onChange={(v) => set('foundation', v)} />
                  )}
                  {key === 'shop' && (
                    <ShopBlock key={token.id} block={token.shop} items={items} groupNames={shopGroupNames} onChange={(v) => set('shop', v)} />
                  )}
                  {key === 'trickle' && (
                    <TrickleBlock lines={token.trickle} items={items} onChange={(v) => set('trickle', v)} />
                  )}
                  {key === 'respawn' && (
                    <RespawnBlock block={token.respawn} selfId={token.id} tokens={tokens} tokenOptions={tokenOptions} onChange={(v) => set('respawn', v)} />
                  )}
                  {key === 'field' && (
                    <FieldBlock block={token.field} token={token} effects={effects} recipePools={recipePools} items={items} onChange={(v) => set('field', v)} />
                  )}
                  {key === 'camp' && (
                    <CampBlock block={token.camp} selfId={token.id} tokens={tokens} effects={effects} onChange={(v) => set('camp', v)} />
                  )}
                  {key === 'shrine' && (
                    <ShrineBlock block={token.shrine} token={token} effects={effects} recipePools={recipePools} items={items} onChange={(v) => set('shrine', v)} />
                  )}
                  {key === 'laboratory' && <LaboratoryBlock block={token.laboratory} onChange={(v) => set('laboratory', v)} />}
                  {key === 'mastery' && (
                    <MasteryTrack block={token.mastery} holder={token} effects={effects} tokens={tokens} onChange={(v) => set('mastery', v)} />
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function SpawnerBlock({ block, grove, tokenOptions, items, onChange }) {
  const patch = (p) => onChange({ ...block, ...p });
  return (
    <div className="space-y-3">
      <WeightedTokenList
        label="Spawns"
        entries={block.spawns || []}
        tokenOptions={tokenOptions}
        onChange={(spawns) => patch({ spawns })}
      />
      <div className="grid grid-cols-2 gap-3">
        <IntField label="Allowance" min={1} value={block.allowance} onChange={(allowance) => patch({ allowance })} />
        <IntField label="Interval (ms)" min={1000} step={1000} value={block.intervalMs} onChange={(intervalMs) => patch({ intervalMs })} />
      </div>
      <ItemList
        label="Upkeep (per spawn)"
        entries={block.upkeep || []}
        items={items}
        canCreate={false}
        onChange={(upkeep) => patch({ upkeep })}
      />
      <p className="text-[10px] text-gray-600">
        {grove
          ? 'A Forest or Orchard: one of its Spawns regrows, so it owns what it plants. It plants for free (any upkeep is ignored), lands its Tokens within its reach, counts only its own against its allowance, and its trees’ Stumps regrow only while it stands.'
          : 'Lands its Tokens within its reach, and its allowance counts its family standing there, map Tokens included. An enemy camp lands anywhere and counts only what it spawned.'}
      </p>
    </div>
  );
}

/**
 * An enemy camp's fitting ground (`campGround`): where a new place lays it, on one of the ticked grounds while there is
 * room, else on any dry ground. None ticked drops the key: any dry ground. Kept in the chips' order.
 */
function CampGroundField({ value, onChange }) {
  const current = campGroundWords(value);
  const toggle = (word) => {
    const next = current.includes(word) ? current.filter((w) => w !== word) : [...current, word];
    const ordered = CAMP_GROUND_CHOICES.map((c) => c.id).filter((id) => next.includes(id));
    onChange(ordered.length ? ordered : undefined);
  };
  return (
    <div data-field="camp-ground" className="mt-3" title="Where a new place lays this camp. Shore is dry land touching water. None ticked: any dry ground.">
      <span className="text-[10px] font-bold uppercase tracking-wider block text-gray-500">Fitting ground (where a new place lays it)</span>
      <div className="flex flex-wrap gap-1 mt-1">
        {CAMP_GROUND_CHOICES.map((choice) => {
          const on = current.includes(choice.id);
          return (
            <button
              key={choice.id}
              type="button"
              data-camp-ground={choice.id}
              aria-pressed={on}
              onClick={() => toggle(choice.id)}
              className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors ${on
                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
                : 'bg-white/5 border-white/10 text-gray-400 hover:text-gray-200'}`}
            >
              {choice.label}
            </button>
          );
        })}
      </div>
      <p className="text-[10px] leading-relaxed text-gray-500 mt-1">
        {current.length
          ? 'A new place lays it on the ticked ground while there is room, else on any dry ground. The player may still move it anywhere its Stands on allows.'
          : 'None ticked: any dry ground.'}
      </p>
    </div>
  );
}

/**
 * A growth: what it becomes and when, and what it pays from the Bank when it grows (a seedling), written only while it has
 * entries, so a plain growth's file stays as it was. A Stump's Forest is not named here: the game works it out from the
 * spawners (`groveTieOf`), and this says which it is. A retired list of needed Tokens is shown only to be dropped.
 */
function GrowsBlock({ block, selfId, tokens, groves, tokenOptions, items, onChange }) {
  const patch = (p) => {
    const next = { ...block, ...p };
    if (Array.isArray(next.cost) && next.cost.length === 0) delete next.cost;
    onChange(next);
  };
  const dropRetired = () => {
    const next = { ...block };
    delete next.needsNearby;
    onChange(next);
  };
  const wayBack = groves.needsGrove(selfId);
  const owners = groves.ownersOf(selfId).map((id) => tokens[id]?.name || id);
  const ownerNames = owners.length < 2 ? owners[0] || '' : `${owners.slice(0, -1).join(', ')} or ${owners[owners.length - 1]}`;
  let tie = 'Grows wherever it stands.';
  if (wayBack && owners.length) tie = `Regrows only while the ${ownerNames} that planted it stands (worked out from its Spawns), for free: a cost is ignored. Grow Time that reaches it (a Hall star such as Green Thumb) shortens it, as any growth.`;
  else if (wayBack) tie = 'A tree regrows from it, but no Forest or Orchard plants that tree, so it never grows back: add the tree to a spawner’s Spawns.';
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Grows into">
          <TokenSelect value={block.into} tokenOptions={tokenOptions} onChange={(into) => patch({ into })} />
        </Field>
        <IntField label="After (ms)" min={1000} step={1000} value={block.afterMs} onChange={(afterMs) => patch({ afterMs })} />
      </div>
      {block.needsNearby !== undefined && (
        <div data-field="retired-needs-nearby" className="flex items-center gap-2">
          <span className="flex-1 text-[10px] text-amber-400/80">A retired list of the Tokens it needs nearby is saved here; the game no longer reads it.</span>
          <button className="btn-ghost text-[10px]" style={{ padding: '2px 8px' }} onClick={dropRetired}>Drop it</button>
        </div>
      )}
      <div data-field="grow-cost">
        <ItemList
          label="Costs when it grows (from the Bank)"
          entries={Array.isArray(block.cost) ? block.cost : []}
          items={items}
          canCreate={false}
          onChange={(cost) => patch({ cost })}
        />
      </div>
      <p data-field="grove-tie" className="text-[10px] text-gray-600">
        {tie}
        {!wayBack && Array.isArray(block.cost) && block.cost.length
          ? ' When it grows it pays the cost; with none in the Bank it stops and says what it needs.'
          : ''}
      </p>
    </div>
  );
}

function FoundationBlock({ block, onChange }) {
  const patch = (p) => onChange({ ...block, ...p });
  return (
    <div className="grid grid-cols-2 gap-3">
      <Field label="Kind">
        <select value={block.kind || ''} onChange={(e) => patch({ kind: e.target.value })} className="w-full">
          {!FOUNDATION_KINDS.includes(block.kind) && <option value={block.kind || ''}>{block.kind || '— pick —'}</option>}
          {FOUNDATION_KINDS.map((k) => (
            <option key={k} value={k}>{k.charAt(0).toUpperCase() + k.slice(1)}</option>
          ))}
        </select>
      </Field>
      <Field label="Built with skill">
        <SkillSelect value={block.skill} onChange={(skill) => patch({ skill })} />
      </Field>
      {/* A building recipe names a minimum tier; a higher tier builds everything a lower one can. Unset is tier 1. */}
      <IntField label="Tier" min={1} value={block.tier ?? 1} onChange={(tier) => patch({ tier })} />
    </div>
  );
}

function ShopBlock({ block, items, groupNames = [], onChange }) {
  const patch = (p) => onChange({ ...block, ...p });
  return (
    <div className="space-y-3">
      <ItemList
        label="Price (copies from 1)"
        entries={block.price || []}
        items={items}
        canCreate={false}
        onChange={(price) => patch({ price })}
      />
      <ShopCoinsField block={block} onChange={onChange} />
      <WholeAmountField
        label="Coin step a copy (optional)" field="shop-coin-step" value={block.coinStep}
        placeholder="0" hint="What each further copy in the first band adds to its coins."
        onChange={(coinStep) => {
          const { coinStep: _drop, ...rest } = block;
          onChange(coinStep > 0 ? { ...rest, coinStep } : rest);
        }}
      />
      <ShopBandsEditor block={block} items={items} onChange={onChange} />
      <Field label="Shop section">
        <SkillSelect value={block.section} onChange={(section) => patch({ section })} general />
      </Field>
      <Field label="Shop group (optional)">
        <input
          type="text" list="shop-group-names" data-field="shop-group"
          value={block.group || ''} placeholder="Tokens sharing a label are one Shop row with a dropdown"
          onChange={(e) => {
            const group = e.target.value;
            const { group: _drop, ...rest } = block;
            onChange(group.trim() ? { ...rest, group } : rest);
          }}
          className="w-full" style={{ fontSize: 11 }}
        />
        <datalist id="shop-group-names">
          {groupNames.map((g) => <option key={g} value={g} />)}
        </datalist>
      </Field>
      <ShopSkillIcons skills={block.skills} onChange={(skills) => {
        const { skills: _drop, ...rest } = block;
        onChange(skills.length ? { ...rest, skills } : rest);
      }} />
      <Field label="Place in the list (optional)">
        <input
          type="number" min={1} step={1} data-field="shop-order" aria-label="Place in the list"
          value={block.order ?? ''} placeholder="Lowest first; blank goes after the numbered ones"
          onChange={(e) => {
            const { order: _drop, ...rest } = block;
            const order = Math.round(Number(e.target.value));
            onChange(e.target.value !== '' && order >= 1 ? { ...rest, order } : rest);
          }}
          className="w-full" style={{ fontSize: 11 }}
        />
      </Field>
    </div>
  );
}

/**
 * The coins the Shop asks beside the items, written as `coins` only when a whole number above 0
 * (`coinCosts.js`); blank or 0 writes nothing and asks none. The words typed are kept while typing.
 */
function ShopCoinsField({ block, onChange }) {
  const [draft, setDraft] = useState(block.coins == null ? '' : String(block.coins));
  const write = (text) => {
    setDraft(text);
    const n = Number(text);
    const { coins: _drop, ...rest } = block;
    onChange(text.trim() !== '' && Number.isInteger(n) && n > 0 ? { ...rest, coins: n } : rest);
  };
  const coins = shopCoinsOf({ shop: block });
  return (
    <Field label="Coins (optional)">
      <input
        type="number" min={0} step={1} data-field="shop-coins" aria-label="Coins"
        value={draft} placeholder="0"
        onChange={(e) => write(e.target.value)}
        className="w-full" style={{ fontSize: 11 }}
      />
      <p data-field="shop-coins-line" className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
        {coins > 0 ? `Asks ${coins} ${coins === 1 ? 'coin' : 'coins'} beside the items.` : 'Asks no coins.'} A whole number; blank asks none.
      </p>
    </Field>
  );
}

/**
 * A whole number of 0 or more, written through `onChange` as a number (null when blank or not
 * whole). The words typed are kept while typing.
 */
function WholeAmountField({ label, field, value, placeholder, hint, min = 0, onChange }) {
  const [draft, setDraft] = useState(value == null ? '' : String(value));
  const write = (text) => {
    setDraft(text);
    const n = Number(text);
    onChange(text.trim() !== '' && Number.isInteger(n) && n >= min ? n : null);
  };
  return (
    <Field label={label}>
      <input
        type="number" min={min} step={1} data-field={field} aria-label={label}
        value={draft} placeholder={placeholder}
        onChange={(e) => write(e.target.value)}
        className="w-full" style={{ fontSize: 11 }}
      />
      {hint && <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">{hint}</p>}
    </Field>
  );
}

/**
 * The later price bands (`shop.bands`, `src/config/shopBands.js`): each starts at a copy, asks its
 * own items and coins, and adds its coin step a copy. The price above is the first band.
 */
function ShopBandsEditor({ block, items, onChange }) {
  const bands = Array.isArray(block.bands) ? block.bands : [];
  const write = (next) => {
    const { bands: _drop, ...rest } = block;
    onChange(next.length ? { ...rest, bands: next } : rest);
  };
  const patchBand = (i, p) => write(bands.map((b, j) => (j === i ? { ...b, ...p } : b)));
  const dropKey = (i, key, value) => {
    const { [key]: _drop, ...rest } = bands[i] || {};
    write(bands.map((b, j) => (j === i ? (value > 0 ? { ...rest, [key]: value } : rest) : b)));
  };
  const read = bandsOfShop(block);
  const lastFrom = read.length ? read[read.length - 1].from : 1;
  const findings = shopBandFindings(block);
  return (
    <Field label="Price bands by copy (optional)">
      <div className="space-y-2" data-field="shop-bands">
        {bands.map((band, i) => (
          <div key={i} data-band={i} className="border border-gray-800 rounded p-2 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] text-gray-500">Band {i + 2}</span>
              <RemoveButton onClick={() => write(bands.filter((_, j) => j !== i))} />
            </div>
            <WholeAmountField
              key={`from-${i}-${bands.length}`}
              label="From copy" field="shop-band-from" min={FIRST_LATER_BAND_FROM} value={band.from} placeholder={String(FIRST_LATER_BAND_FROM)}
              onChange={(from) => patchBand(i, { from: from ?? band.from })}
            />
            <ItemList
              label="Items"
              entries={Array.isArray(band.price) ? band.price : []}
              items={items}
              canCreate={false}
              onChange={(price) => patchBand(i, { price })}
            />
            <WholeAmountField
              key={`coins-${i}-${bands.length}`}
              label="Coins" field="shop-band-coins" value={band.coins} placeholder="0"
              onChange={(coins) => dropKey(i, 'coins', coins)}
            />
            <WholeAmountField
              key={`step-${i}-${bands.length}`}
              label="Coin step a copy" field="shop-band-coin-step" value={band.coinStep} placeholder="0"
              onChange={(coinStep) => dropKey(i, 'coinStep', coinStep)}
            />
          </div>
        ))}
        <button
          type="button" data-field="shop-band-add"
          onClick={() => write([...bands, { from: lastFrom + 3, price: [] }])}
          className="flex items-center gap-1 text-[10px] text-gray-400 hover:text-gray-200"
          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          <Plus size={11} /> Add a band
        </button>
        <p data-field="shop-bands-line" className="text-[10px] text-gray-600 leading-relaxed">
          {read.map((b, j) => {
            const to = read[j + 1] ? read[j + 1].from - 1 : null;
            const copies = to == null ? `copies ${b.from}+` : (to === b.from ? `copy ${b.from}` : `copies ${b.from}-${to}`);
            return `${copies}: ${b.coins} coins${b.coinStep > 0 ? ` +${b.coinStep} a copy` : ''}`;
          }).join('; ')}. A copy is one standing in the place, built on or not.
        </p>
        {findings.map((f) => (
          <p key={f.path} className="text-[10px] text-amber-400 leading-relaxed">{f.message}.</p>
        ))}
      </div>
    </Field>
  );
}

/** The skill icons a sold Token shows in the Shop, in order. Authored, not worked out from recipes. */
function ShopSkillIcons({ skills, onChange }) {
  const list = Array.isArray(skills) ? skills : [];
  const nameOf = (id) => SKILLS.find((s) => s.id === id)?.name || `${id} (not a skill)`;
  const groups = skillsByLayer();
  return (
    <Field label="Skill icons (optional)">
      <div className="flex flex-wrap items-center gap-1.5" data-field="shop-skills">
        {list.map((id, i) => (
          <span key={`${id}-${i}`} data-skill={id} className="flex items-center gap-1 text-[11px] text-gray-300 px-1.5 py-0.5 rounded" style={{ background: 'rgba(255,255,255,0.06)' }}>
            {nameOf(id)}
            <RemoveButton onClick={() => onChange(list.filter((_, idx) => idx !== i))} />
          </span>
        ))}
        <select
          value="" aria-label="Add a skill icon" data-field="shop-skill-add"
          onChange={(e) => { if (e.target.value) onChange([...list, e.target.value]); }}
          style={{ fontSize: 11 }}
        >
          <option value="">+ add icon</option>
          {groups.map(([label, group]) => (
            <optgroup key={label} label={label}>
              {group.filter((s) => !list.includes(s.id)).map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </div>
      <p className="text-[10px] text-gray-600 mt-1">
        Hints what it is good for; they need not match what it builds.
      </p>
    </Field>
  );
}

function TrickleBlock({ lines, items, onChange }) {
  const list = Array.isArray(lines) ? lines : [];
  const patchLine = (i, p) => onChange(list.map((l, idx) => (idx === i ? { ...l, ...p } : l)));
  return (
    <div className="space-y-2">
      {list.map((line, i) => (
        <div key={i} className="grid grid-cols-[1fr_70px_auto] gap-2 items-end">
          <ItemPicker label="Item" value={line.itemId} items={items} canCreate={false} onPick={(itemId) => patchLine(i, { itemId })} />
          <IntField label="Qty" min={1} value={line.quantity} onChange={(quantity) => patchLine(i, { quantity })} />
          <RemoveButton onClick={() => onChange(list.filter((_, idx) => idx !== i))} />
        </div>
      ))}
      <button className="btn-ghost text-[10px] flex items-center gap-1" style={{ padding: '2px 8px' }} onClick={() => onChange([...list, makeTrickleEntry()])}>
        <Plus size={10} /> Add line
      </button>
    </div>
  );
}

/** Seconds as the note says them: `30 s`. */
const seconds = (ms) => `${Math.round((Number(ms) || 0) / 1000)} s`;

/** How long `fromId` takes to grow back into `toId` along its Grows chain, or null when it never does. */
function regrowTime(fromId, toId, tokens) {
  const seen = new Set();
  let id = fromId;
  let total = 0;
  while (id && tokens[id]?.grows && !seen.has(id)) {
    seen.add(id);
    total += Number(tokens[id].grows.afterMs) || 0;
    id = tokens[id].grows.into;
    if (id === toId) return total;
  }
  return null;
}

/**
 * How a Token comes back after it runs out. A refill rests where it stands for its time, then refills to its starting charges all at once. A regrow becomes another Token at 0, whose own Grows block brings it back, so its time is set there and only shown here.
 * Switching the mode rewrites the block, so a file never carries a refill's time on a regrow or the other way round.
 */
function RespawnBlock({ block, selfId, tokens, tokenOptions, onChange }) {
  const mode = RESPAWN_MODES.includes(block.mode) ? block.mode : RESPAWN_DEFAULTS.mode;
  const switchTo = (next) => {
    if (next === block.mode) return;
    onChange(next === 'regrow' ? { mode: 'regrow', into: '' } : { mode: 'refill', afterMs: RESPAWN_DEFAULTS.afterMs });
  };
  const into = mode === 'regrow' && block.into ? tokens[block.into] : null;
  const back = into ? regrowTime(block.into, selfId, tokens) : null;
  const nearby = mode === 'refill' && Array.isArray(block.needsNearby) ? block.needsNearby : [];
  const refill = (p) => onChange(refillBlock({ afterMs: block.afterMs ?? RESPAWN_DEFAULTS.afterMs, restingSprite: block.restingSprite, needsNearby: nearby, ...p }));
  let note;
  if (mode === 'refill') {
    note = 'At 0 charges it stays where it stands, resting, then refills to its starting charges all at once. With a resting sprite it is drawn as that picture while it rests (every vein shares one empty rock; its name still says which ore); without one, as its own art, greyed.';
    if (nearby.length) note += ' Its rest stands still while the Token below that owns it is gone (a Bare apple tree whose Orchard is gone stays Bare); Grow Time that reaches it shortens it, as any rest.';
  }
  else if (!block.into) note = 'Pick the Token it becomes at 0 charges; that Token’s Grows block brings it back.';
  else if (!into) note = `${block.into} does not exist.`;
  else if (back === null) note = `${into.name || block.into} never grows back into this Token: give it a Grows block that ends here.`;
  else note = `At 0 charges it becomes ${into.name || block.into}, which grows back in ${seconds(back)} (set on its Grows block).`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Comes back by">
          <select aria-label="Comes back by" value={mode} onChange={(e) => switchTo(e.target.value)} className="w-full">
            <option value="refill">Refilling where it stands</option>
            <option value="regrow">Regrowing from another Token</option>
          </select>
        </Field>
        {mode === 'refill' ? (
          <IntField
            label="Rests for (ms)" min={RESPAWN_MIN_MS} step={1000}
            value={block.afterMs ?? RESPAWN_DEFAULTS.afterMs}
            onChange={(afterMs) => refill({ afterMs })}
          />
        ) : (
          <Field label="Regrows from">
            <TokenSelect
              ariaLabel="Regrows from"
              value={block.into}
              tokenOptions={tokenOptions.filter((t) => t.id !== selfId)}
              onChange={(next) => onChange({ mode: 'regrow', into: next })}
            />
          </Field>
        )}
      </div>
      {mode === 'refill' && (
        <RestingSpriteField
          value={block.restingSprite}
          onChange={(restingSprite) => refill({ restingSprite })}
        />
      )}
      {mode === 'refill' && (
        <div data-field="refill-needs-nearby">
          <label className="text-[10px] font-bold uppercase tracking-wider block mb-1.5 text-gray-500">Refills only while its own one of these stands</label>
          <div className="space-y-1.5">
            {nearby.map((typeId, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <div className="flex-1 min-w-0">
                  <TokenSelect
                    ariaLabel="Refills only with in reach"
                    value={typeId}
                    tokenOptions={tokenOptions.filter((t) => t.id !== selfId)}
                    onChange={(next) => refill({ needsNearby: nearby.map((id, idx) => (idx === i ? next : id)) })}
                  />
                </div>
                <RemoveButton onClick={() => refill({ needsNearby: nearby.filter((_, idx) => idx !== i) })} />
              </div>
            ))}
          </div>
          <button className="btn-ghost text-[10px] flex items-center gap-1 mt-1.5" style={{ padding: '2px 8px' }} onClick={() => refill({ needsNearby: [...nearby, ''] })}>
            <Plus size={10} /> Add Token
          </button>
        </div>
      )}
      <p className="text-[10px] text-gray-600">{note}</p>
    </div>
  );
}

/**
 * The crops a Field offers: the recipes of its `Works as` skill its station kind offers (a building recipe never), as the
 * game's `recipesForToken` reads them. Empty when it works as nothing.
 */
function cropsOfToken(token, effects, recipePools) {
  const expanded = expandBearer(token, effects);
  const skill = stationSkillOf(expanded);
  if (!skill) return { skill: null, kind: null, crops: [] };
  const kind = stationKindOf(expanded);
  const crops = (recipePools[skill] || []).filter((r) => r && !(Array.isArray(r.foundationKinds) && r.foundationKinds.length)
    && stationKindOffers(kind, r));
  return { skill, kind, crops };
}

/** Minutes as the note says them: `60 min`, `1 h 30 min`. */
const minutes = (ms) => {
  const total = Math.round((Number(ms) || 0) / 60000);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
};

/**
 * A Field: its shared pictures while empty and while growing (a ripe Field is drawn as its crop's ripe sprite, set on
 * the crop recipe), and the crop a new copy starts ripe with (a map's wild patch). Each key is written only while set,
 * so an empty block stays `{}`.
 */
function FieldBlock({ block, token, effects, recipePools, items, onChange }) {
  const patch = (key, value) => {
    const next = { ...block };
    const text = typeof value === 'string' ? value.trim() : '';
    if (text) next[key] = text;
    else delete next[key];
    onChange(next);
  };
  const { skill, kind, crops } = cropsOfToken(token, effects, recipePools);
  const start = block.startsWith ? crops.find((r) => r.id === block.startsWith) : null;
  const seedText = (r) => (cropTermsOf(r).seeds.map((s) => `${s.quantity} ${items?.[s.itemId]?.name || s.itemId}`).join(', ') || 'nothing');
  const kindName = kind ? stationKindLabel(kind) : null;
  let note;
  if (!skill) note = 'A Field works as a station (a Works as rule, Farming, kind Field or Herb Garden): give it one, and its crops are those recipes.';
  else if (!crops.length) note = `No ${kindName ? `${kindName} ` : ''}recipe of its skill yet: add crop recipes (Made at ${kindName || 'it'}).`;
  else note = `Crops: ${crops.map((r) => `${r.name || r.id} (${minutes(cropTermsOf(r).growMs)}, ${cropTermsOf(r).harvests} harvests, sown for ${seedText(r)})`).join('; ')}.`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <SpriteField label="Empty sprite" value={block.emptySprite} placeholder="none: its own art" onChange={(v) => patch('emptySprite', v)} />
        <SpriteField label="Growing sprite" value={block.growingSprite} placeholder="none: the empty sprite" onChange={(v) => patch('growingSprite', v)} />
      </div>
      <Field label="Starts ripe with">
        <select aria-label="Starts ripe with" value={block.startsWith || ''} onChange={(e) => patch('startsWith', e.target.value)} className="w-full" style={{ fontSize: 11 }}>
          <option value="">— nothing: starts empty —</option>
          {block.startsWith && !start && <option value={block.startsWith}>{block.startsWith} (not one of its crops)</option>}
          {crops.map((r) => <option key={r.id} value={r.id}>{r.name || r.id}</option>)}
        </select>
      </Field>
      <p className="text-[10px] text-gray-600" data-field="field-note">
        {note}
        {block.startsWith
          ? ' A new copy starts ripe with the crop chosen above, which is also its pick (a map’s wild patch); it sows again from the Bank like any Field.'
          : ' A new copy starts empty: the player picks a crop on it, and it sows for one seed from the Bank.'}
      </p>
    </div>
  );
}

/**
 * The Tokens a camp of `skill` would hand out, by name: those whose own work names the skill and that
 * are not stations (a Field excepted), Foundations, spawners, enemies or camps, as the game's
 * `Camps.worksType` reads them.
 */
function campWorkNames(skill, selfId, tokens, effects) {
  if (!skill) return [];
  const names = [];
  for (const t of Object.values(tokens || {})) {
    if (!t || t.id === selfId || t.config?.skill !== skill || t.requiresHero === false) continue;
    if (t.enemy || t.spawner || t.foundation || t.camp) continue;
    const expanded = expandBearer(t, effects);
    if (stationSkillOf(expanded) && !fieldOf(t)) continue;
    names.push(t.name || t.id);
  }
  return names.sort((a, b) => a.localeCompare(b));
}

/**
 * A camp: the skill whose Tokens it hands out. It reaches the game's one standard reach, which no camp sets: a `reach`
 * an older block still carries is not read by the game. A combat style makes it a War Camp, whose heroes fight enemies.
 */
function CampBlock({ block, selfId, tokens, effects, onChange }) {
  const patch = (p) => onChange({ ...block, ...p });
  const reach = STANDARD_REACH_U;
  const names = campWorkNames(block.skill, selfId, tokens, effects);
  const skillName = SKILLS.find((s) => s.id === block.skill)?.name || block.skill;
  let note;
  if (!block.skill) note = 'Pick the skill whose Tokens its heroes work, or a combat style for a War Camp.';
  else if (isWarCampBlock(block)) note = `A War Camp: a hero sent to it fights every enemy within ${reach} u, one at a time, in the style of the weapon in their hands. Any combat style marks it; the style picked limits nothing.`;
  else if (!names.length) note = `No ${skillName} Token a camp could work exists yet (stations never count; Fields do).`;
  else note = `A hero sent to it works, one at a time, the nearest free ${skillName} Token within ${reach} u: ${names.slice(0, 8).join(', ')}${names.length > 8 ? `, and ${names.length - 8} more` : ''}. Stations never count; Fields do.`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Works">
          <div data-field="camp-skill"><SkillSelect value={block.skill} onChange={(skill) => patch({ skill })} /></div>
        </Field>
      </div>
      <p className="text-[10px] text-gray-600" data-field="camp-note">
        {note} Every camp, like every nearby rule, reaches the game&apos;s one standard reach, {reach} u centre to centre (the mat is 160 u a step).
      </p>
    </div>
  );
}

/**
 * A shrine: the most it can be lit at once. Its offerings are the recipes its Works as station offers (Faith, kind
 * Shrine), each keeping it lit for its own time (set on the recipe); its rules are its blessing, off while it is out.
 */
const litTime = (ms) => (ms < 60000 ? seconds(ms) : minutes(ms));

function ShrineBlock({ block, token, effects, recipePools, items, onChange }) {
  const terms = shrineOf({ shrine: block });
  const { skill, kind, crops: offerings } = cropsOfToken(token, effects, recipePools);
  const expanded = expandBearer(token, effects);
  const blessings = statementsOf(expanded).filter((s) => s?.keyword !== KEYWORD.STATION);
  const inputsText = (r) => ((r.inputs || []).map((i) => `${i.quantity ?? 1} ${items?.[i.itemId]?.name || i.itemId}`).join(' and ') || 'nothing');
  let note;
  if (!skill) note = 'A shrine works as a station (a Works as rule, Faith, kind Shrine): its offerings are that station’s recipes.';
  else if (!offerings.length) note = `No ${kind ? `${stationKindLabel(kind)} ` : ''}recipe of its skill yet: add offering recipes (Made at ${kind ? stationKindLabel(kind) : 'it'}).`;
  else note = `Offerings: ${offerings.map((r) => `${r.name || r.id} (${inputsText(r)}, lit ${litTime(offeringTermsOf(r).litMs)})`).join('; ')}.`;
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="Lit at most (min)">
          <input
            type="number" aria-label="Lit at most (min)" min={1} step={1}
            value={Math.round(terms.maxLitMs / 60000)}
            onChange={(e) => onChange({ ...block, maxLitMs: Math.max(SHRINE_MIN_MS, Math.round(Number(e.target.value) || 1) * 60000) })}
            className="w-full"
          />
        </Field>
      </div>
      <p className="text-[10px] text-gray-600" data-field="shrine-note">
        {note} {blessings.length
          ? `Its ${blessings.length === 1 ? 'rule is its blessing' : `${blessings.length} rules are its blessing`}, on only while it is lit.`
          : 'It has no rule yet: give it a blessing (Can’t Run Out, Fortune, Valiant, Wisdom, Echo, or any rule), which holds only while it is lit.'}
        {' '}A hero offers only when a whole offering fits under the most; a shrine that is out always takes one.
      </p>
    </div>
  );
}

/** A refill block in the file's order; no resting sprite, or no Token it needs in reach, leaves no key. */
function refillBlock({ afterMs, restingSprite, needsNearby }) {
  const sprite = typeof restingSprite === 'string' ? restingSprite.trim() : '';
  const out = { mode: 'refill', afterMs };
  if (sprite) out.restingSprite = sprite;
  if (Array.isArray(needsNearby) && needsNearby.length) out.needsNearby = needsNearby;
  return out;
}

/** The picture a resting Token is drawn as: typed, or picked from the sprite browser. */
function RestingSpriteField({ value, onChange }) {
  return <SpriteField label="Resting sprite" value={value} placeholder="none: its own art, greyed" onChange={onChange} />;
}

/** A sprite id: typed, or picked from the sprite browser, with a small preview. */
export function SpriteField({ label, value, placeholder, onChange }) {
  const [picking, setPicking] = useState(false);
  const path = value ? resolveSpritePath(value) : null;
  return (
    <Field label={label}>
      <div className="flex gap-2 items-center">
        <div className="w-8 h-8 rounded border border-white/10 bg-black/40 flex items-center justify-center overflow-hidden flex-shrink-0">
          {path && (
            <img
              src={path.startsWith('/') ? path : `/${path}`}
              className="w-7 h-7 object-contain pixel-art"
              alt=""
              onError={(e) => { e.target.style.visibility = 'hidden'; }}
            />
          )}
        </div>
        <input
          type="text"
          aria-label={label}
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="flex-1 min-w-0"
        />
        <button type="button" onClick={() => setPicking(true)} className="btn-ghost text-xs" style={{ padding: '6px 10px' }}>
          Browse
        </button>
      </div>
      <SpritePickerModal isOpen={picking} onClose={() => setPicking(false)} onSelect={(spriteId) => onChange(spriteId)} />
    </Field>
  );
}

function WeightedTokenList({ label, entries, tokenOptions, onChange }) {
  const patchRow = (i, p) => onChange(entries.map((e, idx) => (idx === i ? { ...e, ...p } : e)));
  return (
    <div>
      <label className="text-[10px] font-bold uppercase tracking-wider block mb-1.5 text-gray-500">{label}</label>
      <div className="space-y-1.5">
        {entries.map((entry, i) => (
          <div key={i} className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              <TokenSelect value={entry.typeId} tokenOptions={tokenOptions} onChange={(typeId) => patchRow(i, { typeId })} />
            </div>
            <span className="text-[10px] text-gray-600">weight</span>
            <input
              type="number" min={1} value={entry.weight ?? 1}
              onChange={(e) => patchRow(i, { weight: Math.max(1, Math.round(Number(e.target.value)) || 1) })}
              className="w-16" style={{ fontSize: 11, padding: '3px 6px' }}
            />
            <RemoveButton onClick={() => onChange(entries.filter((_, idx) => idx !== i))} />
          </div>
        ))}
      </div>
      <button className="btn-ghost text-[10px] flex items-center gap-1 mt-1.5" style={{ padding: '2px 8px' }} onClick={() => onChange([...entries, makeWeightedTokenEntry()])}>
        <Plus size={10} /> Add Token
      </button>
    </div>
  );
}

/** Picks a Token id. A value that names no Token is still shown, not dropped. */
function TokenSelect({ value, tokenOptions, onChange, ariaLabel }) {
  const known = tokenOptions.some((t) => t.id === value);
  return (
    <select aria-label={ariaLabel} value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-full" style={{ fontSize: 11 }}>
      <option value="">— pick a Token —</option>
      {value && !known && <option value={value}>{value} (missing)</option>}
      {tokenOptions.map((t) => (
        <option key={t.id} value={t.id}>{t.name}</option>
      ))}
    </select>
  );
}

/** Picks a skill id; `general` adds the Shop's catch-all section. */
function SkillSelect({ value, onChange, general = false }) {
  const groups = skillsByLayer();
  const known = (general && value === 'general') || groups.some(([, g]) => g.some((s) => s.id === value));
  return (
    <select value={value || ''} onChange={(e) => onChange(e.target.value)} className="w-full">
      {!value && <option value="">— pick a skill —</option>}
      {value && !known && <option value={value}>{value} (not a skill)</option>}
      {general && <option value="general">General</option>}
      {groups.map(([label, group]) => (
        <optgroup key={label} label={label}>
          {group.map((s) => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function IntField({ label, value, onChange, min = 0, max = Infinity, step = 1 }) {
  return (
    <Field label={label}>
      <input
        type="number" min={min} max={Number.isFinite(max) ? max : undefined} step={step} value={value ?? ''}
        aria-label={label}
        onChange={(e) => onChange(Math.min(max, Math.max(min, Math.round(Number(e.target.value)) || min)))}
        className="w-full"
      />
    </Field>
  );
}

function RemoveButton({ onClick }) {
  return (
    <button
      onClick={onClick}
      className="text-gray-600 hover:text-red-400"
      style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 0 }}
    >
      <X size={11} />
    </button>
  );
}
