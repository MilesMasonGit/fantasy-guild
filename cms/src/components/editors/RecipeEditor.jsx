import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Plus, Trash2, X, AlertTriangle, Boxes, Hammer, Sprout } from 'lucide-react';
import {
  useEntityStore, makeInputEntry, makeOutputEntry, makeTokenOutputEntry,
} from '../../stores/useEntityStore';
import {
  SKILLS, skillsByLayer, KEYWORD, statementsOf, stationSkillOf, expandBearer,
  FOUNDATION_KINDS, foundationTierOf, foundationMinTierOf,
  stationKindLabel, recipeStationKinds, stationKindOffers, stationKindOf, retiredStationKindsOf, stationKindsOfSkill,
  cropTermsOf, CROP_MIN_GROW_MS, offeringTermsOf, shrineOf, SHRINE_MIN_MS,
  plantTermsOf, isPlantingRecipe, returnsToFoundation, PLANT_MIN_GROW_MS, plantingFaults,
} from '../../utils/constants';
import { SpriteField } from './LifecycleBlocks';
import { MasteryTrack } from './MasteryBlock';
import { NumberCell } from '../shared/IOEntryList';
import SupplyChainColumn from '../layout/SupplyChainColumn';
import { Field } from '../shared/EditorLayout';
import SimIntentControls from '../shared/SimIntentControls';
import SimAnswer from '../shared/SimAnswer';
import XpPin from '../shared/XpPin';
import TimePin from '../shared/TimePin';
import OutputsPin from '../shared/OutputsPin';
import PlanFields from '../shared/PlanFields';

/** Pooled recipes: authoring and review on one screen. A recipe is owned by its skill, not by any Token, so this is a top-level screen. It has a stable global `id`, minted on create and never edited here. */
export default function RecipeEditor() {
  const recipePools = useEntityStore((s) => s.recipePools);
  const tokens = useEntityStore((s) => s.tokens);
  const effects = useEntityStore((s) => s.effects);
  const addRecipe = useEntityStore((s) => s.addRecipe);
  const updateRecipe = useEntityStore((s) => s.updateRecipe);
  const deleteRecipe = useEntityStore((s) => s.deleteRecipe);
  const setActiveEntity = useEntityStore((s) => s.setActiveEntity);

  // Opened on one recipe when something asked for it (`focusRecipe`), else the first skill.
  const [focused] = useState(() => {
    const id = useEntityStore.getState().recipeFocus;
    if (!id) return null;
    for (const [skill, pool] of Object.entries(recipePools)) {
      const index = (pool || []).findIndex((r) => r?.id === id);
      if (index !== -1) return { skill, index };
    }
    return null;
  });
  const [activeSkill, setActiveSkill] = useState(focused?.skill || SKILLS[0]?.id || '');
  // Which recipe the side columns are editing. Index rather than id because a
  // pool is an array and `updateRecipe` addresses it that way.
  const [activeIdx, setActiveIdx] = useState(focused?.index || 0);
  useEffect(() => {
    if (useEntityStore.getState().recipeFocus) useEntityStore.getState().focusRecipe(null);
  }, []);

  /** A Foundation counts as drawing its `foundation.skill` pool even without a `Works as` statement; otherwise the Construction pool would read as nothing can make these. */
  const poolConsumers = useMemo(() => {
    const map = {};
    for (const t of Object.values(tokens)) {
      const skill = t.foundation?.skill || stationSkillOf(expandBearer(t, effects));
      if (!skill) continue;
      (map[skill] ||= []).push(t);
    }
    return map;
  }, [tokens, effects]);

  /** Context tags are read from the Tokens' own `Acts as` rules, not a hardcoded list. */
  const availableContext = useMemo(() => {
    const tags = new Set();
    for (const t of Object.values(tokens)) {
      for (const s of statementsOf(expandBearer(t, effects))) {
        if (s?.keyword === KEYWORD.ACTS_AS && s.payload?.tag) tags.add(s.payload.tag);
      }
      for (const p of t.provides || []) tags.add(typeof p === 'string' ? p : p?.tag);
    }
    tags.delete(undefined);
    return [...tags].sort();
  }, [tokens, effects]);

  const pool = recipePools[activeSkill] || [];
  // Clamped rather than reset in an effect: switching to a shorter pool would
  // otherwise leave `activeIdx` pointing past its end for one render.
  const idx = Math.min(activeIdx, Math.max(0, pool.length - 1));
  const activeRecipe = pool[idx];
  const building = buildsOnFoundation(activeRecipe);
  const planting = isPlantingRecipe(activeRecipe);

  const editSide = (key, mutate) =>
    updateRecipe(activeSkill, idx, { [key]: mutate([...(activeRecipe?.[key] || [])]) });
  const skillName = (id) => SKILLS.find((s) => s.id === id)?.name || id;

  return (
    <div className="flex h-full w-full overflow-hidden">
      <aside
        className="flex flex-col h-full border-r shrink-0 overflow-y-auto"
        style={{ width: 200, backgroundColor: 'var(--color-bg-surface)', borderColor: 'var(--color-border-subtle)' }}
      >
        <div className="px-3 py-2.5 border-b" style={{ borderColor: 'var(--color-border-subtle)' }}>
          <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>
            Skills
          </span>
        </div>

        {skillsByLayer().map(([layer, group]) => (
        <div key={layer}>
        <div
          className="px-3 py-1 text-[9px] font-black uppercase tracking-widest"
          style={{ color: 'var(--color-text-muted)', background: 'rgba(255,255,255,0.02)' }}
        >
          {layer}
        </div>
        {group.map((s) => {
          const count = (recipePools[s.id] || []).length;
          const stations = poolConsumers[s.id] || [];
          const orphanRecipes = count > 0 && stations.length === 0;
          const emptyPool = stations.length > 0 && count === 0;

          return (
            <button
              key={s.id}
              onClick={() => setActiveSkill(s.id)}
              className="w-full text-left px-3 py-2 border-b transition-colors hover:bg-white/5"
              style={{
                borderColor: 'rgba(255,255,255,0.04)',
                background: activeSkill === s.id ? 'var(--color-bg-hover)' : 'transparent',
                border: 'none',
                borderBottom: '1px solid rgba(255,255,255,0.04)',
                cursor: 'pointer',
              }}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="flex-1 text-sm truncate"
                  style={{ color: activeSkill === s.id ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}
                >
                  {s.name}
                </span>
                {(orphanRecipes || emptyPool) && (
                  <AlertTriangle size={11} style={{ color: 'var(--color-warning)' }} />
                )}
                <span className="text-[10px] text-gray-600">{count}</span>
              </div>
              <div className="text-[10px] text-gray-600 mt-0.5">
                {stations.length === 0 ? 'no stations' : `${stations.length} station${stations.length > 1 ? 's' : ''}`}
              </div>
            </button>
          );
        })}
        </div>
        ))}
      </aside>

      {/* ⚠️ No currency button, unlike a Token's Outputs: a recipe paying gold is not something the game reads. */}
      {activeRecipe && (
        <SupplyChainColumn
          side="left"
          title={planting ? 'Seeds' : building ? 'Building cost' : 'Inputs'}
          editable
          entries={activeRecipe.inputs || []}
          emptyHint={planting ? 'No seeds yet: a planting needs at least one.' : building ? 'Free to build (beyond the Foundation’s shop price).' : 'No inputs.'}
          onAdd={(itemId) => editSide('inputs', (list) => [...list, makeInputEntry(itemId)])}
          onUpdate={(i, p) => editSide('inputs', (list) => list.map((e, n) => (n === i ? { ...e, ...p } : e)))}
          onRemove={(i) => editSide('inputs', (list) => list.filter((_, n) => n !== i))}
        />
      )}

      <main className="flex-1 overflow-y-auto px-8 py-6 custom-scrollbar" style={{ background: '#0f0f12' }}>
        <div className="max-w-3xl mx-auto space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold text-white flex items-center gap-2">
                <BookOpen size={18} style={{ color: 'var(--color-accent)' }} />
                {skillName(activeSkill)} recipes
              </h2>
              <p className="text-[11px] text-gray-500 mt-1">
                Shared by every station that opts into this pool.
              </p>
            </div>
            <button
              onClick={() => addRecipe(activeSkill)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold"
              style={{ background: 'var(--color-accent-muted)', color: 'var(--color-accent-hover)', border: 'none', cursor: 'pointer' }}
            >
              <Plus size={14} /> New Recipe
            </button>
          </div>

          <PoolReview
            stations={poolConsumers[activeSkill] || []}
            recipeCount={pool.length}
            skillLabel={skillName(activeSkill)}
            onOpenToken={(id) => setActiveEntity(id, 'token')}
          />

          {pool.length === 0 ? (
            <p className="text-sm text-gray-600 py-8 text-center">
              No {skillName(activeSkill)} recipes yet.
            </p>
          ) : (
            <>
              {pool.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {pool.map((r, i) => (
                    <button
                      key={r.id || i}
                      type="button"
                      onClick={() => setActiveIdx(i)}
                      className="px-2.5 py-1 rounded-md text-[11px] font-bold"
                      style={{
                        cursor: 'pointer',
                        border: '1px solid',
                        borderColor: i === idx ? 'var(--color-accent)' : 'rgba(255,255,255,0.10)',
                        background: i === idx ? 'var(--color-accent-muted)' : 'rgba(255,255,255,0.03)',
                        color: i === idx ? 'var(--color-accent-hover)' : 'var(--color-text-secondary)',
                      }}
                    >
                      {r.name || 'Untitled'}
                    </button>
                  ))}
                </div>
              )}

              <RecipeCard
                key={activeRecipe?.id || idx}
                recipe={activeRecipe}
                tokens={tokens}
                stations={(poolConsumers[activeSkill] || []).filter((t) => !t.foundation)
                  .map((t) => ({ token: t, kind: stationKindOf(expandBearer(t, effects)) }))}
                skillName={skillName}
                availableContext={availableContext}
                onChange={(patch) => updateRecipe(activeSkill, idx, patch)}
                onDelete={() => { deleteRecipe(activeSkill, idx); setActiveIdx(0); }}
              />

              <PlanFields record={activeRecipe} onChange={(plan) => updateRecipe(activeSkill, idx, { plan })} />
            </>
          )}
        </div>
      </main>

      {activeRecipe && building && (
        <BuildsColumn
          recipe={activeRecipe}
          planting={planting}
          tokens={tokens}
          onPick={(tokenId) => updateRecipe(activeSkill, idx, { outputs: tokenId ? [makeTokenOutputEntry(tokenId)] : [] })}
          onOpenToken={(id) => setActiveEntity(id, 'token')}
        />
      )}

      {activeRecipe && !building && (
        <SupplyChainColumn
          side="right"
          title="Outputs"
          editable
          entries={activeRecipe.outputs || []}
          emptyHint="No outputs yet."
          onAdd={(itemId) => editSide('outputs', (list) => [...list, makeOutputEntry(itemId)])}
          onAddToken={(tokenId) => editSide('outputs', (list) => [...list, makeTokenOutputEntry(tokenId)])}
          onUpdate={(i, p) => editSide('outputs', (list) => list.map((e, n) => (n === i ? { ...e, ...p } : e)))}
          onRemove={(i) => editSide('outputs', (list) => list.filter((_, n) => n !== i))}
          footer={<OutputsPin sim={activeRecipe.sim} onChange={(patch) => updateRecipe(activeSkill, idx, { sim: { ...(activeRecipe.sim || {}), ...patch } })} />}
        />
      )}
    </div>
  );
}

/**
 * Whether a recipe builds on a Foundation: a non-empty `foundationKinds`.
 * Mirrors `buildsOnFoundation` in the game's `recipePoolRegistry.js`, which the
 * CMS cannot import (it loads the data files through Vite globs).
 */
function buildsOnFoundation(recipe) {
  return Array.isArray(recipe?.foundationKinds) && recipe.foundationKinds.length > 0;
}

/** A building recipe outputs exactly one Token, so this is a single picker; picking replaces the outputs. Outputs of another shape are shown, not silently dropped, until the author picks. A planting's Token is what the Farmland grows into. */
function BuildsColumn({ recipe, planting = false, tokens, onPick, onOpenToken }) {
  const outputs = recipe.outputs || [];
  const tokenOutputs = outputs.filter((o) => o?.tokenId);
  const current = tokenOutputs[0]?.tokenId || '';
  const wellFormed = outputs.length === 1 && tokenOutputs.length === 1;
  // Foundations are not something one builds onto another Foundation.
  const choices = Object.values(tokens)
    .filter((t) => !t.foundation)
    .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));

  return (
    <div
      className="flex flex-col h-full bg-[#16161a] border-x border-white/5 w-80 shrink-0 overflow-hidden"
      data-testid="builds-column"
    >
      <div className="p-3 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
        <h3 className="text-[10px] font-black uppercase tracking-widest text-gray-500 flex items-center gap-2">
          {planting ? <><Sprout size={12} /> Grows into</> : <><Hammer size={12} /> Builds</>}
        </h3>
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3 custom-scrollbar">
        {planting ? (
          <p className="text-[11px] text-gray-500 leading-relaxed" data-testid="grows-into-note">
            When it has grown, the Farmland <strong>becomes</strong> this Token where it stands.
          </p>
        ) : (
          <p className="text-[11px] text-gray-500 leading-relaxed">
            When a hero finishes one cycle, the Foundation <strong>becomes</strong> this Token
            where it stands.
          </p>
        )}
        <select
          aria-label={planting ? 'Grows into Token' : 'Builds Token'}
          value={current}
          onChange={(e) => onPick(e.target.value)}
          className="w-full"
          style={{ fontSize: 12 }}
        >
          <option value="">— pick a Token —</option>
          {current && !tokens[current] && <option value={current}>{current} (missing)</option>}
          {choices.map((t) => (
            <option key={t.id} value={t.id}>{t.name || t.id}</option>
          ))}
        </select>
        {current && tokens[current] && (
          <button
            onClick={() => onOpenToken(current)}
            className="flex items-center gap-1.5 text-[11px] text-gray-300 hover:text-white"
            style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            <Boxes size={12} style={{ color: 'var(--color-accent)' }} /> Open {tokens[current].name || current}
          </button>
        )}
        {!wellFormed && outputs.length > 0 && (
          <Callout tone="warning">
            <strong>{planting ? 'A planting becomes exactly one Token.' : 'A building recipe outputs exactly one Token.'}</strong> This one has{' '}
            {outputs.length} output{outputs.length > 1 ? 's' : ''}
            {outputs.length > tokenOutputs.length ? `, ${outputs.length - tokenOutputs.length} of them items` : ''}.
            Picking a Token above replaces them.
          </Callout>
        )}
      </div>
    </div>
  );
}

function PoolReview({ stations, recipeCount, skillLabel, onOpenToken }) {
  if (recipeCount > 0 && stations.length === 0) {
    return (
      <Callout tone="warning">
        <strong>{recipeCount} recipe{recipeCount > 1 ? 's' : ''} nothing can make.</strong> No
        station draws the {skillLabel} pool, so none of these can ever run. Turn on pooling
        for a {skillLabel} station in its Token editor.
      </Callout>
    );
  }

  if (stations.length > 0 && recipeCount === 0) {
    return (
      <Callout tone="warning">
        <strong>
          {stations.length} station{stations.length > 1 ? 's draw' : ' draws'} this pool, and it
          is empty.
        </strong>{' '}
        They will make nothing until a recipe is authored here.
      </Callout>
    );
  }

  if (stations.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-gray-500">
      <span>Drawn by:</span>
      {stations.map((t) => (
        <button
          key={t.id}
          onClick={() => onOpenToken(t.id)}
          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md"
          style={{ background: 'rgba(255,255,255,0.04)', border: 'none', cursor: 'pointer', color: 'var(--color-text-secondary)' }}
        >
          <Boxes size={10} /> {t.name}
        </button>
      ))}
    </div>
  );
}

function Callout({ tone, children }) {
  const color = tone === 'warning' ? 'var(--color-warning)' : 'var(--color-info)';
  return (
    <div
      className="flex items-start gap-2 p-3 rounded-lg text-[11px] leading-relaxed"
      style={{ background: 'rgba(255,255,255,0.02)', border: `1px solid ${color}33`, color: 'var(--color-text-secondary)' }}
    >
      <AlertTriangle size={13} style={{ color, flexShrink: 0, marginTop: 1 }} />
      <div>{children}</div>
    </div>
  );
}

/**
 * None ticked removes the field.
 * ⚠️ A Foundation's pool is filtered by its `foundation.skill` as well as its kind, so a ticked kind whose Foundations use another skill never shows this recipe.
 */
function FoundationKindsRow({ recipe, tokens, skillName, onChange }) {
  const kinds = Array.isArray(recipe.foundationKinds) ? recipe.foundationKinds : [];
  const foundations = Object.values(tokens).filter((t) => t.foundation && kinds.includes(t.foundation.kind));
  // A planting is offered on every Foundation of its kind, whatever skill builds the Foundation.
  const mismatched = isPlantingRecipe(recipe) ? [] : foundations.filter((t) => t.foundation.skill !== recipe.skill);
  const withoutFoundation = kinds.filter((k) => !foundations.some((t) => t.foundation.kind === k));
  const minTier = foundationMinTierOf(recipe);
  // Kinds that have Foundations, none of them at the minimum tier yet.
  const belowTier = kinds.filter((k) => {
    const ofKind = foundations.filter((t) => t.foundation.kind === k);
    return ofKind.length > 0 && !ofKind.some((t) => foundationTierOf(t) >= minTier);
  });

  return (
    <div data-testid="foundation-kinds">
      <label className="text-[10px] font-bold uppercase tracking-wider block mb-1 text-gray-500">
        Builds on Foundation
      </label>
      <p className="text-[10px] text-gray-600 mb-1.5 leading-relaxed" data-testid="foundation-kinds-note">
        {isPlantingRecipe(recipe)
          ? 'A planting is offered on every Foundation of a ticked kind, whoever builds it, and ordinary stations no longer see it.'
          : <>Tick a kind to make this a building recipe: a {skillName(recipe.skill)} hero builds its one
            Token output on that kind of Foundation, and ordinary stations no longer see it.</>}
      </p>
      <div className="flex flex-wrap gap-3">
        {FOUNDATION_KINDS.map((kind) => (
          <label key={kind} className="flex items-center gap-1.5 text-[11px] text-gray-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={kinds.includes(kind)}
              onChange={(e) => {
                const next = e.target.checked
                  ? [...kinds, kind]
                  : kinds.filter((k) => k !== kind);
                onChange(next.length > 0
                  ? { foundationKinds: next }
                  : { foundationKinds: undefined, foundationMinTier: undefined, plant: undefined });
              }}
            />
            {kind.charAt(0).toUpperCase() + kind.slice(1)}
          </label>
        ))}
      </div>
      {kinds.length > 0 && (
        <div className="mt-2 w-48">
          {/* A higher-tier Foundation builds everything a lower one can, like a tool's minimum tier. Unset is tier 1. */}
          <NumberCell
            label="Minimum Foundation tier"
            value={recipe.foundationMinTier ?? 1}
            min={1}
            onChange={(v) => onChange({ foundationMinTier: Math.max(1, Math.floor(v) || 1) })}
          />
        </div>
      )}
      {belowTier.length > 0 && (
        <p className="text-[10px] mt-1.5 leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          ⚠️ No {belowTier.join(' or ')} Foundation is tier {minTier} or higher yet, so nothing can build this there.
        </p>
      )}
      {mismatched.length > 0 && (
        <p className="text-[10px] mt-1.5 leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          ⚠️ {mismatched.map((t) => t.name || t.id).join(', ')}{' '}
          {mismatched.length > 1 ? 'are' : 'is'} built with{' '}
          {[...new Set(mismatched.map((t) => skillName(t.foundation.skill)))].join(' / ')}, not{' '}
          {skillName(recipe.skill)}, so this recipe will not appear on {mismatched.length > 1 ? 'them' : 'it'}.
        </p>
      )}
      {withoutFoundation.length > 0 && (
        <p className="text-[10px] mt-1 text-gray-600 leading-relaxed">
          No Token is a {withoutFoundation.join(' or ')} Foundation yet.
        </p>
      )}
    </div>
  );
}

/**
 * Which station makes this recipe, for a skill that splits its recipes between its stations (Smithing: the Smelter or the Blacksmith; Cooking: the Kitchen or the Brewery; Farming: a Field's crops, the Windmill's flour). One station per recipe, written as a one-kind `stationKinds`; Any station removes the field, and every station of the skill offers it. Every other skill has one station offering all of it, so its recipes show only who offers them. A retired kind still on the recipe narrows nothing and can be cleared.
 */
function StationKindsRow({ recipe, stations, skillName, onChange }) {
  const kinds = recipeStationKinds(recipe);
  const retired = retiredStationKindsOf(recipe);
  // The skill's own kinds, and any other one the recipe already names, so nothing it names is hidden.
  const choices = [...new Set([...stationKindsOfSkill(recipe.skill), ...kinds])];
  const offeredBy = stations.filter((s) => stationKindOffers(s.kind, recipe));
  const withoutStation = kinds.filter((k) => !stations.some((s) => s.kind === k));
  const write = (next) => onChange({ stationKinds: next.length > 0 ? next : undefined });
  const several = kinds.length > 1;
  return (
    <div data-testid="station-kinds">
      <label className="text-[10px] font-bold uppercase tracking-wider block mb-1 text-gray-500">
        Made at
      </label>
      {choices.length > 0 ? (
        <>
          <p className="text-[10px] text-gray-600 mb-1.5 leading-relaxed">
            The {skillName(recipe.skill)} station that makes this. Any station: every {skillName(recipe.skill)} station offers it.
          </p>
          <select
            aria-label="Made at"
            value={several ? '' : (kinds[0] || '')}
            onChange={(e) => write(e.target.value ? [e.target.value] : [])}
            style={{ fontSize: 12 }}
          >
            <option value="">{several ? 'Several stations (pick one)' : 'Any station'}</option>
            {choices.map((kind) => <option key={kind} value={kind}>{stationKindLabel(kind)}</option>)}
          </select>
          {several && (
            <p className="text-[10px] mt-1.5 leading-relaxed" style={{ color: 'var(--color-warning)' }} data-testid="station-kinds-several">
              ⚠️ Marked for {kinds.map(stationKindLabel).join(', ')}: a recipe is made at one station. Pick it.
            </p>
          )}
        </>
      ) : (
        <p className="text-[10px] text-gray-600 mb-1.5 leading-relaxed">
          Every {skillName(recipe.skill)} building offers it: one building per skill, its list gated by level.
        </p>
      )}
      {retired.length > 0 && (
        <p className="text-[10px] mt-1.5 leading-relaxed" style={{ color: 'var(--color-warning)' }} data-testid="station-kinds-retired">
          ⚠️ Still marked {retired.map(stationKindLabel).join(', ')}: {retired.length > 1 ? 'retired station kinds, which narrow' : 'a retired station kind, which narrows'} nothing.{' '}
          <button type="button" className="underline" onClick={() => write(kinds)}>Clear</button>
        </p>
      )}
      <p className="text-[10px] mt-1.5 text-gray-500 leading-relaxed" data-testid="station-kinds-offered">
        {offeredBy.length > 0
          ? <>Offered by: {offeredBy.map((s) => s.token.name || s.token.id).join(', ')}</>
          : <>No {skillName(recipe.skill)} station offers this yet.</>}
      </p>
      {withoutStation.length > 0 && (
        <p className="text-[10px] mt-1 leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          ⚠️ No {skillName(recipe.skill)} station is a {withoutStation.map(stationKindLabel).join(' or ')} yet.
        </p>
      )}
    </div>
  );
}

/**
 * A crop: how long it grows on a Field, how many harvests a ripe Field gives (its charges), and its ripe picture. Shown
 * for a recipe a Field offers (a station with a Field block whose kind offers it) or one that already has a crop block.
 * Its inputs are its seed, paid once per sowing, not per harvest. Any edit writes `harvests` and drops the retired
 * `load` and `endChance`, which the game reads only while no harvests are set.
 */
function CropRow({ recipe, fields, onChange }) {
  const terms = cropTermsOf(recipe);
  const crop = recipe.crop && typeof recipe.crop === 'object' ? recipe.crop : null;
  const write = (p) => {
    const next = { growMs: terms.growMs, harvests: terms.harvests, ...(crop || {}), ...p };
    delete next.load;
    delete next.endChance;
    if (!next.ripeSprite) delete next.ripeSprite;
    onChange({ crop: next });
  };
  const harvests = terms.harvests;
  const seeds = terms.seeds.length ? 'its inputs above (the seed)' : 'nothing (no inputs: add the seed as an input)';
  return (
    <div data-testid="crop-row" className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
      <label className="text-[10px] font-bold uppercase tracking-wider block text-gray-500">Crop (grown on a Field)</label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Grows for (min)">
          <input
            type="number" aria-label="Grows for (min)" min={1} step={5}
            value={Math.round(terms.growMs / 60000)}
            onChange={(e) => write({ growMs: Math.max(CROP_MIN_GROW_MS, Math.round(Number(e.target.value) || 1) * 60000) })}
            className="w-full"
          />
        </Field>
        <Field label="Harvests">
          <input
            type="number" aria-label="Harvests" min={1} step={1}
            value={terms.harvests}
            onChange={(e) => {
              const v = Math.floor(Number(e.target.value));
              if (v >= 1) write({ harvests: v });
            }}
            className="w-full"
          />
        </Field>
      </div>
      <SpriteField
        label="Ripe sprite" value={crop?.ripeSprite} placeholder="none: the Field's own art"
        onChange={(v) => write({ ripeSprite: typeof v === 'string' ? v.trim() : '' })}
      />
      <p className="text-[10px] text-gray-600 leading-relaxed" data-testid="crop-note">
        {fields.length ? `Grown on ${fields.map((t) => t.name || t.id).join(', ')}. ` : 'No Field offers this yet. '}
        Sowing costs {seeds}, once. A ripe Field is harvested {harvests} {harvests === 1 ? 'time' : 'times'} (a Composter adds more), each a cycle making the outputs; the last sows it again.
        {crop ? '' : ' (Not yet written: the game uses these defaults.)'}
      </p>
    </div>
  );
}

/**
 * A planting on Farmland: its seeds go in when the player picks it, it grows for its growing time with no hero, then the
 * Farmland becomes its one Token. Shown for a recipe that names the Farmland kind, or one with a planting block already.
 * Any skill's (Farming's Fields and Bushes, Forestry's Forests). Without the block, a Farmland recipe is a build.
 */
function PlantingRow({ recipe, tokens, skillName, onChange }) {
  const written = recipe.plant && typeof recipe.plant === 'object' && !Array.isArray(recipe.plant);
  const kinds = Array.isArray(recipe.foundationKinds) ? recipe.foundationKinds : [];
  const farmlands = Object.values(tokens).filter((t) => t.foundation && kinds.includes(t.foundation.kind));
  const builtWith = [...new Set(farmlands.map((t) => t.foundation.skill).filter(Boolean))].map(skillName).join(' / ');
  if (!written) {
    return (
      <div data-testid="planting-row" className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
        <div className="flex items-center gap-2">
          <label className="text-[10px] font-bold uppercase tracking-wider block text-gray-500 flex-1">Planting (grown on Farmland)</label>
          <button type="button" data-planting-add className="btn-ghost text-[10px] flex items-center gap-1" style={{ padding: '2px 8px' }} onClick={() => onChange({ plant: {} })}>
            <Sprout size={10} /> Make it a planting
          </button>
        </div>
        <p className="text-[10px] text-gray-600 leading-relaxed" data-testid="planting-note">
          As it stands this is a build: a {skillName(recipe.skill)} hero builds it{builtWith ? `, on Farmland built with ${builtWith}` : ''}.
          A planting is any skill&apos;s instead: its inputs are the seeds, it takes no hero time and grows for a set time by itself.
        </p>
      </div>
    );
  }
  const terms = plantTermsOf(recipe);
  const growMs = Number(recipe.plant.growMs) > 0 ? Number(recipe.plant.growMs) : null;
  const into = terms?.tokenId ? tokens[terms.tokenId] : null;
  const harvests = into ? Math.floor(Number(into.uses)) : NaN;
  const faults = plantingFaults(recipe);
  const minutes = growMs ? Math.round(growMs / 600) / 100 : '';
  return (
    <div data-testid="planting-row" className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <label className="text-[10px] font-bold uppercase tracking-wider block text-gray-500 flex-1">Planting (grown on Farmland)</label>
        <button type="button" data-planting-remove className="btn-ghost text-[10px]" style={{ padding: '2px 8px' }} onClick={() => onChange({ plant: undefined })}>
          Not a planting
        </button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Grows for (min)">
          <input
            type="number" aria-label="Grows for (min)" min={0} step="any"
            value={minutes}
            placeholder="none yet"
            onChange={(e) => {
              const v = Number(e.target.value);
              const next = { ...recipe.plant };
              if (e.target.value === '' || !(v > 0)) delete next.growMs;
              else next.growMs = Math.max(PLANT_MIN_GROW_MS, Math.round(v * 60000));
              onChange({ plant: next });
            }}
            className="w-full"
          />
        </Field>
      </div>
      <p className="text-[10px] text-gray-600 leading-relaxed" data-testid="planting-note">
        Its seeds are its inputs (left), taken when the player picks it on Farmland. It grows
        {growMs ? ` ${formatGrow(growMs)}` : ' for its growing time'} with no hero; Grow Time that reaches the Farmland
        ({skillName(recipe.skill)}&apos;s or every skill&apos;s) shortens it. Then the Farmland becomes {into ? (into.name || into.id) : 'its Token (right)'}.
        {into && returnsToFoundation(into)
          ? ` ${into.name || into.id} turns back into Farmland after its last harvest${harvests >= 1 ? ` (${harvests} harvest${harvests === 1 ? '' : 's'}, more with Crop Load)` : ''}, so each planting gives one round of harvests and the next needs seeds and growing again.`
          : into ? ` ${into.name || into.id} stays once grown and is worked as it is in the wild.` : ''}
      </p>
      <p className="text-[10px] text-gray-600 leading-relaxed" data-testid="planting-unused">
        A planting takes no hero time and teaches no XP, so it has no Build Time or XP to set, and it needs nothing beside it, so no context; the harvests are the grown Token&apos;s own work.
      </p>
      {faults.map((f) => (
        <p key={f.field + f.text} className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }} data-testid="planting-fault">
          ⚠️ This recipe {f.text}
        </p>
      ))}
    </div>
  );
}

/** A growing time in words: "45 s", "30 min", "2.5 h". */
function formatGrow(ms) {
  if (ms < 60000) return `for ${Math.round(ms / 1000)} s`;
  if (ms < 3600000) return `for ${Math.round(ms / 6000) / 10} min`;
  return `for ${Math.round(ms / 360000) / 10} h`;
}

/**
 * An offering: how long one cycle of it keeps a shrine lit. Shown for a recipe a shrine offers (a station with a Shrine
 * block whose kind offers it) or one that already has an offering block. Its inputs are the offering, spent each cycle.
 */
function OfferingRow({ recipe, shrines, onChange }) {
  const terms = offeringTermsOf(recipe);
  const written = recipe.offering && typeof recipe.offering === 'object';
  const most = shrines.length ? Math.min(...shrines.map((t) => shrineOf(t).maxLitMs)) : null;
  return (
    <div data-testid="offering-row" className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
      <label className="text-[10px] font-bold uppercase tracking-wider block text-gray-500">Offering (burned at a shrine)</label>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Keeps it lit for (s)">
          <input
            type="number" aria-label="Keeps it lit for (s)" min={1} step={5}
            value={Math.round(terms.litMs / 1000)}
            onChange={(e) => onChange({ offering: { ...(written ? recipe.offering : {}), litMs: Math.max(SHRINE_MIN_MS, Math.round(Number(e.target.value) || 1) * 1000) } })}
            className="w-full"
          />
        </Field>
      </div>
      <p className="text-[10px] text-gray-600 leading-relaxed" data-testid="offering-note">
        {shrines.length ? `Burned at ${shrines.map((t) => t.name || t.id).join(', ')}. ` : 'No shrine offers this yet. '}
        Each cycle spends its inputs above and keeps the shrine lit {Math.round(terms.litMs / 1000)} s longer
        {most != null ? `, up to its most (${Math.round(most / 60000)} min)` : ''}. It makes nothing else: leave its outputs empty.
        {written ? '' : ' (Not yet written: the game uses this default.)'}
      </p>
    </div>
  );
}

/** A crop's old mastery track, edited or removed as a Token's Mastery block; its caller shows it only while one is there. */
function CropMasteryRow({ recipe, onChange }) {
  const effects = useEntityStore((s) => s.effects);
  const present = recipe.mastery && typeof recipe.mastery === 'object';
  return (
    <div data-testid="crop-mastery-row" className="rounded-lg border border-white/10 bg-black/20 p-3 space-y-2">
      <div className="flex items-center gap-2">
        <label className="text-[10px] font-bold uppercase tracking-wider block text-gray-500 flex-1">Mastery track (Science)</label>
        {present ? (
          <button type="button" className="btn-ghost text-[10px]" style={{ padding: '2px 8px' }} onClick={() => onChange({ mastery: undefined })}>Remove</button>
        ) : (
          <button type="button" data-crop-mastery-add className="btn-ghost text-[10px] flex items-center gap-1" style={{ padding: '2px 8px' }} onClick={() => onChange({ mastery: { ranks: [] } })}>
            <Plus size={10} /> Add
          </button>
        )}
      </div>
      {present && <MasteryTrack block={recipe.mastery} holder={recipe} kind="Recipe" effects={effects} onChange={(v) => onChange({ mastery: v })} />}
    </div>
  );
}

function RecipeCard({ recipe, tokens, stations = [], skillName, availableContext, onChange, onDelete }) {
  const building = buildsOnFoundation(recipe);
  const planting = isPlantingRecipe(recipe);
  const onFarmland = (Array.isArray(recipe.foundationKinds) && recipe.foundationKinds.includes('farmland')) || recipe.plant !== undefined;
  const [tagDraft, setTagDraft] = useState('');
  // A context requirement is `{ tag, minTier, chargeCost }`, not a bare tag. Help is free, so the
  // engine never reads `chargeCost`: it stays in the data but has no box.
  const context = recipe.requiresContext || [];
  const contextTags = context.map((c) => c.tag);

  const patchContext = (i, p) =>
    onChange({ requiresContext: context.map((c, idx) => (idx === i ? { ...c, ...p } : c)) });

  const addTag = (tag) => {
    const t = tag.trim();
    if (!t || contextTags.includes(t)) { setTagDraft(''); return; }
    onChange({ requiresContext: [...context, { tag: t, minTier: 1, chargeCost: 0 }] });
    setTagDraft('');
  };

  const suggestions = availableContext.filter(
    (t) => !contextTags.includes(t) && (!tagDraft || t.toLowerCase().includes(tagDraft.toLowerCase()))
  );

  return (
    <section className="rounded-xl p-4 border bg-[#1a1a1e] border-white/10 space-y-4">
      <div className="flex items-center gap-2">
        <input
          type="text"
          value={recipe.name}
          onChange={(e) => onChange({ name: e.target.value })}
          className="flex-1 font-bold"
          style={{ fontSize: 14 }}
        />
        <button
          onClick={onDelete}
          className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10"
          style={{ background: 'none', border: 'none', cursor: 'pointer' }}
          title="Delete recipe"
        >
          <Trash2 size={14} />
        </button>
      </div>

      <SimAnswer entityId={recipe.id} record={recipe} />

      <FoundationKindsRow recipe={recipe} tokens={tokens} skillName={skillName} onChange={onChange} />

      {onFarmland && <PlantingRow recipe={recipe} tokens={tokens} skillName={skillName} onChange={onChange} />}

      {/* A building recipe is made on a Foundation, never at a station, so it has no station kinds. */}
      {!building && <StationKindsRow recipe={recipe} stations={stations} skillName={skillName} onChange={onChange} />}

      {/* A crop: a Field offering it, or a crop block already written. */}
      {!building && (stations.some((s) => s.token.field && stationKindOffers(s.kind, recipe)) || recipe.crop) && (
        <CropRow
          recipe={recipe}
          fields={stations.filter((s) => s.token.field && stationKindOffers(s.kind, recipe)).map((s) => s.token)}
          onChange={onChange}
        />
      )}

      {/* An old crop mastery track, retired: shown only to be removed. */}
      {!building && recipe.mastery && (
        <CropMasteryRow recipe={recipe} onChange={onChange} />
      )}

      {/* An offering: a shrine offering it, or an offering block already written. */}
      {!building && (stations.some((s) => s.token.shrine && stationKindOffers(s.kind, recipe)) || recipe.offering) && (
        <OfferingRow
          recipe={recipe}
          shrines={stations.filter((s) => s.token.shrine && stationKindOffers(s.kind, recipe)).map((s) => s.token)}
          onChange={onChange}
        />
      )}

      {/* N context requirements, ALL of which must be present. A higher tier satisfies a lower requirement. A planting reads none, so it is shown only to be removed. */}
      {(!planting || context.length > 0) && (
      <div data-testid="requires-context">
        <label className="text-[10px] font-bold uppercase tracking-wider block mb-1.5 text-gray-500">
          Requires context (all of)
        </label>
        {planting && (
          <p className="text-[10px] mb-1.5 leading-relaxed" style={{ color: 'var(--color-warning)' }} data-testid="planting-context-unread">
            ⚠️ A planting needs nothing beside it, so the game never reads these. Remove them.
          </p>
        )}
        <div className="space-y-1.5 mb-2">
          {context.length === 0 && (
            <span className="text-[11px] text-gray-600">
              No context — runs whenever the station has inputs.
            </span>
          )}
          {context.map((c, i) => (
            <div key={i} className="rounded-lg border border-white/10 bg-black/20 p-2 space-y-2">
              <div className="flex items-center gap-1.5">
                <Boxes size={12} style={{ color: 'var(--color-accent)', flexShrink: 0 }} />
                <span className="flex-1 text-xs truncate text-gray-200">{c.tag}</span>
                <button
                  onClick={() => onChange({ requiresContext: context.filter((_, idx) => idx !== i) })}
                  className="text-gray-600 hover:text-red-400"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 0 }}
                  title="Remove"
                >
                  <X size={12} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <NumberCell
                  label="Min tier"
                  value={c.minTier ?? 1}
                  min={1}
                  onChange={(v) => patchContext(i, { minTier: Math.max(1, v) })}
                />
              </div>
            </div>
          ))}
        </div>
        <input
          type="text"
          value={tagDraft}
          onChange={(e) => setTagDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); addTag(tagDraft); } }}
          placeholder="Add a context tag…"
          className="w-full"
          style={{ fontSize: 11 }}
        />
        {suggestions.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-1.5">
            {suggestions.slice(0, 8).map((t) => (
              <button
                key={t}
                onClick={() => addTag(t)}
                className="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
                style={{ border: 'none', cursor: 'pointer' }}
              >
                {t}
              </button>
            ))}
          </div>
        )}
        {context.length > 1 && !planting && (
          <p className="text-[10px] text-gray-600 mt-1.5">
            All {context.length} must be nearby at once for this recipe to run.
          </p>
        )}
      </div>
      )}

      {/* Timing belongs to the recipe, so a Feast can take longer than Bread on the same station. A planting has none: it grows by itself. */}
      <div className="grid grid-cols-2 gap-4">
        {!planting && (<>
        <Field label={building ? 'Build Time (ms)' : 'Cycle Time (ms)'} derived={recipe.sim?.timePinned !== true}>
          <input
            type="number"
            min={0}
            step={500}
            value={recipe.durationMs ?? 12000}
            onChange={(e) => onChange({ durationMs: Number(e.target.value) })}
            className="w-full"
          />
          <TimePin sim={recipe.sim} onChange={(patch) => onChange({ sim: { ...(recipe.sim || {}), ...patch } })} />
        </Field>
        <Field label="XP" derived={recipe.sim?.xpPinned !== true}>
          <input
            type="number"
            min={0}
            value={recipe.xp ?? 0}
            onChange={(e) => onChange({ xp: Number(e.target.value) })}
            className="w-full"
          />
          <XpPin sim={recipe.sim} onChange={(patch) => onChange({ sim: { ...(recipe.sim || {}), ...patch } })} />
        </Field>
        </>)}
        {/* The worker's level in this recipe's skill. It gates this recipe
            alone, not the whole station. */}
        <Field label="Level Requirement">
          <input
            type="number"
            min={1}
            value={recipe.levelRequirement ?? 1}
            onChange={(e) => onChange({ levelRequirement: Number(e.target.value) })}
            className="w-full"
          />
        </Field>
      </div>

      {/* ⚠️ A recipe states its level as `levelRequirement`; a Token states it as `config.skillRequired`. The names are not interchangeable. */}
      {!planting && (<>
      <div className="pt-3 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
        <SimIntentControls
          sim={recipe.sim}
          onChange={(patch) => onChange({ sim: { ...(recipe.sim || {}), ...patch } })}
          cycleMs={recipe.durationMs}
          level={recipe.levelRequirement ?? 1}
        >
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={!!recipe.downcycle}
              onChange={(e) => onChange({ downcycle: e.target.checked })}
              className="rounded border-white/10 text-emerald-500 cursor-pointer mt-0.5"
            />
            <span className="text-[11px] text-gray-300 leading-relaxed">
              <strong>Downcycle</strong>
              <span className="block text-gray-500">
                a return leg — breaks things back into ingredients; priced by the
                recovery dial, never an anchor
              </span>
            </span>
          </label>
        </SimIntentControls>
      </div>
      {(recipe.durationMs < 10000 || recipe.durationMs > 30000) && (
        <p className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          ⚠️ Outside the 10–30s band.
        </p>
      )}
      </>)}

    </section>
  );
}
