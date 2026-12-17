import { useState, useMemo } from 'react';
import { Settings2, Tag as TagIcon, Timer, HelpCircle, Swords, Lock, BookOpen, Sparkles, X, Plus, Gauge } from 'lucide-react';
import { useEntityStore, makeTokenConfig } from '../../stores/useEntityStore';
import { useSimulationStore } from '../../stores/useSimulationStore';
import { HIDEOUT_KIND, LABORATORY_KIND, TOKEN_RARITIES, SKILLS, skillsByLayer, deriveTokenType, stationSkillOf, stationKindOf, STATION_KINDS, stationKindLabel, stationKindOffers, recipeStationKinds, stationKindsOfSkill, isRetiredStationKind, ENEMY_STYLES, enemyFilledStats, MAX_ENEMY_KINDS, enemyKindsOf, enemyFightNumbers, isKindCandidate, kindResistances, ATTACK_SPEED_MS, RETIRED_ENEMY_FIELDS, LEFTOVER_ENEMY_FIELDS, DAMAGE_TYPES, DAMAGE_GROUPS, RESISTANCE_STEPS, damageTypeLabel, isDamageTypeId, isDamageGroupId, typesOfGroup, withGroupFilled, expandBearer, isWorkedWithoutSkill, WORK_SKILL_WHY, STANDS_ON_CHOICES, standsOnWords, TOOL_KINDS, tierValue, neverWearsReason, NEVER_WEARS_WHY, ENEMY_USES, neededToolOf, toolNeedPhrase, hasCatchPools, chargesOf, RESPAWN_DEFAULTS, enemyCoinDropOf, isEnemyDef, isPlantingRecipe, plantTermsOf, returnsHomeFault } from '../../utils/constants';
import { Header, Section, Field, Empty } from '../shared/EditorLayout';
import SimIntentControls from '../shared/SimIntentControls';
import SimAnswer from '../shared/SimAnswer';
import XpPin from '../shared/XpPin';
import TimePin from '../shared/TimePin';
import SpritePickerModal from './SpritePickerModal';
import Statements from './Statements';
import LifecycleBlocks from './LifecycleBlocks';
import CatchPoolsBlock from './CatchPoolsBlock';
import FishingSpotBlock from './FishingSpotBlock';
import SpotRateBlock from './SpotRateBlock';
import RareTableBlock from './RareTableBlock';
import StealTableBlock from './StealTableBlock';
import HideoutBlock from './HideoutBlock';
import EnemyMovesFields from './EnemyMovesFields';
import { SummonedWorkerSection, SummoningCircleFields } from './SummonBlocks';
import SetAllTypes from './SetAllTypes';
import PlanFields from '../shared/PlanFields';
import { resolveSpritePath } from '../../../../src/utils/AssetManager.js';

/** The Token editor. */
export default function TokenEditor() {
  const activeId = useEntityStore((s) => s.activeEntityId);
  const token = useEntityStore((s) => s.tokens[activeId]);
  const updateToken = useEntityStore((s) => s.updateToken);
  const deleteToken = useEntityStore((s) => s.deleteToken);
  const setTokenPooling = useEntityStore((s) => s.setTokenPooling);
  const recipePools = useEntityStore((s) => s.recipePools);
  const effects = useEntityStore((s) => s.effects);

  // Which field the sprite picker fills: 'sprite', 'cardArt', or null when closed.
  const [pickerFor, setPickerFor] = useState(null);
  const [tagDraft, setTagDraft] = useState('');

  const update = (key, value) => updateToken(activeId, { [key]: value });
  // Kept in the game's order; none ticked drops the key, which means anywhere dry. Read as the game reads it, so an old Rock or Sand shows, and is kept, as Stone.
  const toggleStandsOn = (word) => {
    const current = standsOnWords(token.standsOn);
    const next = current.includes(word) ? current.filter((w) => w !== word) : [...current, word];
    const ordered = STANDS_ON_CHOICES.map((c) => c.id).filter((id) => next.includes(id));
    update('standsOn', ordered.length ? ordered : undefined);
  };
  // "Stands near": kept while it has a row (a blank row is one being filled); none drops the key.
  const standsNear = Array.isArray(token?.standsNear) ? token.standsNear : [];
  const setStandsNear = (next) => update('standsNear', next.length ? next : undefined);
  const allTokens = useEntityStore((s) => s.tokens);
  const nearOptions = useMemo(
    () => Object.values(allTokens || {}).filter((t) => t?.id && t.id !== activeId).sort((a, b) => String(a.name || a.id).localeCompare(String(b.name || b.id))),
    [allTokens, activeId]
  );
  const updateConfig = (patch) =>
    updateToken(activeId, { config: { ...(token.config || makeTokenConfig()), ...patch } });
  // Merged rather than replaced so the per-output intent in the IO list and the Tempo/Purpose here cannot clobber one another.
  const updateSim = (patch) => updateToken(activeId, { sim: { ...(token.sim || {}), ...patch } });

  const config = token?.config;
  const stationSkill = stationSkillOf(expandBearer(token, effects));
  const isPooled = !!stationSkill;
  const stationKind = stationKindOf(expandBearer(token, effects));
  // A Hideout robs a camp and a Laboratory studies a node: neither runs a recipe of its skill.
  const runsNoRecipe = stationKind === HIDEOUT_KIND || stationKind === LABORATORY_KIND;
  const pooledRecipes = isPooled ? (recipePools[stationSkill] || []).filter((r) => stationKindOffers(stationKind, r)) : [];
  const skillName = (id) => SKILLS.find((s) => s.id === id)?.name || id;
  const isUnlimited = token?.uses == null;
  const spritePath = token?.sprite ? resolveSpritePath(token.sprite) : null;
  const cardArtPath = token?.cardArt ? resolveSpritePath(token.cardArt) : null;

  // ⚠️ The type and the rules text are DERIVED, never typed: a picker can disagree with what it classifies. Both read the Token's statements, which are references to the effect library, so the Token is expanded first; an unexpanded Token would show every station as an untyped resource and every rules panel as empty.
  const expanded = useMemo(() => expandBearer(token, effects), [token, effects]);
  const derived = useMemo(() => deriveTokenType(expanded), [expanded]);
  // The game's own rule: a station or a support is unlimited whatever its Charges say, so the field is not offered on one.
  const neverWears = useMemo(() => neverWearsReason(expanded), [expanded]);

  // ⚠️ Read the DERIVED type, not the stored `tokenType`: the stored one is only rewritten by Recalculate, so ticking a hero can fight this would change nothing until a recalculation, and the section that sets the field would be hidden behind it.
  const isEnemy = derived.type === 'enemy';
  const enemy = token?.enemy || null;
  const enemyStats = useMemo(
    () => (isEnemyDef({ enemy }) ? enemyFightNumbers({ enemy }, effects) : null),
    [enemy, effects]
  );

  if (!token) return <Empty text="Select a Token from the sidebar to edit" />;

  // A Token that comes back holds Charges and gets them all back when it returns (`tokenConstants.chargesOf`).
  const comesBack = !!token.respawn && !token.spawner && !token.foundation;

  return (
    <div className="max-w-2xl mx-auto space-y-6 pb-10">
      <Header name={token.name} id={token.id} sprite={token.sprite} size={token.size} onDelete={() => deleteToken(activeId)} />

      {/* Read-only summary of what the simulator decided. ⚠️ Renders nothing at all when there is nothing to say, heading included. */}
      <TokenSummary token={token} derived={derived} needsSkill={isWorkedWithoutSkill(expanded)} />

      <Section title="Identity" icon={<Settings2 size={14} />}>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Display Name" className="col-span-2">
            <input type="text" value={token.name} onChange={(e) => update('name', e.target.value)} className="w-full" />
          </Field>

          {/* ⚠️ There is no Entity ID field: ids are automatic. The store slugs the id from the name on rename, de-duplicates collisions (`uniqueId`) and rewrites references (`performRename`). `autoSyncId` is deliberately not forced to true on load, because that would rename an entity whose id carries a collision suffix and churn every reference to it. */}

          <Field label="Sprite" className="col-span-2">
            <div className="flex gap-2 items-center">
              <div className="w-10 h-10 rounded border border-white/10 bg-black/40 flex items-center justify-center overflow-hidden flex-shrink-0">
                {spritePath ? (
                  <img
                    src={spritePath.startsWith('/') ? spritePath : `/${spritePath}`}
                    className="w-8 h-8 object-contain pixel-art"
                    alt=""
                    onError={(e) => { e.target.style.visibility = 'hidden'; }}
                  />
                ) : (
                  <HelpCircle size={16} className="text-gray-600" />
                )}
              </div>
              <input
                type="text"
                value={token.sprite || ''}
                onChange={(e) => update('sprite', e.target.value)}
                placeholder="sprite_id or assets/..."
                className="flex-1 min-w-0"
              />
              <button onClick={() => setPickerFor('sprite')} className="btn-ghost text-xs" style={{ padding: '6px 10px' }}>
                Browse
              </button>
            </div>
          </Field>

          <Field label="Rarity">
            <select
              value={token.rarity ?? ''}
              onChange={(e) => update('rarity', e.target.value || undefined)}
              className="w-full"
            >
              {TOKEN_RARITIES.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
            {/* Rarity is drop frequency, not power. */}
            <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
              How often it drops — not how strong it is.
            </p>
          </Field>

          <Field label="Grid Size">
            <select
              value={token.size ?? 1}
              onChange={(e) => update('size', Number(e.target.value))}
              className="w-full"
            >
              <option value={1}>1×1 (Standard — 128px)</option>
              <option value={2}>2×2 (Large — 256px)</option>
            </select>
            <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
              1 tile slot, or 4 tile slots on the playmat.
            </p>
          </Field>

          {/* The picture behind this Token's card in the game (`tokenCard.cardArtOf`). Empty: the scene for its activity, or a plain card. Written only when set, so every other Token's record stays unchanged. */}
          <Field label="Card art" className="col-span-2">
            <div className="flex gap-2 items-center">
              <div className="w-10 h-10 rounded border border-white/10 bg-black/40 flex items-center justify-center overflow-hidden flex-shrink-0">
                {cardArtPath ? (
                  <img
                    data-card-art-preview
                    src={cardArtPath.startsWith('/') ? cardArtPath : `/${cardArtPath}`}
                    className="w-10 h-10 object-cover pixel-art"
                    alt=""
                    onError={(e) => { e.target.style.visibility = 'hidden'; }}
                  />
                ) : (
                  <HelpCircle size={16} className="text-gray-600" />
                )}
              </div>
              <input
                type="text"
                aria-label="Card art"
                value={token.cardArt || ''}
                onChange={(e) => update('cardArt', e.target.value.trim() ? e.target.value : undefined)}
                placeholder="Empty: the scene for its activity"
                className="flex-1 min-w-0"
              />
              <button onClick={() => setPickerFor('cardArt')} className="btn-ghost text-xs" style={{ padding: '6px 10px' }}>
                Browse
              </button>
              {token.cardArt && (
                <button data-card-art-clear onClick={() => update('cardArt', undefined)} className="btn-ghost text-xs" style={{ padding: '6px 10px' }}>
                  Clear
                </button>
              )}
            </div>
            <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
              A 256 px picture from backgrounds/, shown behind this Token's card. Empty uses its activity's scene.
            </p>
          </Field>
        </div>
      </Section>

      <Section title={isEnemy ? 'Fight' : 'Work Cycle'} icon={<Timer size={14} />}>
        {/* A Token is not single-purpose. */}
        {!config ? (
          <p className="text-[11px] text-gray-500 leading-relaxed">
            No production. Add an input or output in the sidebars to give this Token a
            work cycle. A pure context, buff or manager Token has none at all, which is
            fine — a Token can do more than one job, or none.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Skill">
                <select value={config.skill || ''} onChange={(e) => updateConfig({ skill: e.target.value })} className="w-full">
                  <option value="">—</option>
                  {skillsByLayer().map(([label, group]) => (
                    <optgroup key={label} label={label}>
                      {group.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </Field>
              <Field label="Skill Required (Access)">
                <input
                  type="number"
                  min={1}
                  value={config.skillRequired ?? 1}
                  onChange={(e) => updateConfig({ skillRequired: Math.max(1, Number(e.target.value)) })}
                  className="w-full"
                />
              </Field>
              {/* A private station carries flat timing here; a pooled one has none, because each recipe defines its own. */}
              {isPooled ? (
                <Field label="Cycle Time">
                  <div
                    className="w-full px-3 py-2 rounded-lg text-xs"
                    style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.05)', color: 'var(--color-text-muted)' }}
                  >
                    set per recipe
                  </div>
                </Field>
              ) : (
                <Field label="Cycle Time (ms)" derived={token.sim?.timePinned !== true}>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={config.cycleTimeMs ?? 12000}
                    onChange={(e) => updateConfig({ cycleTimeMs: Number(e.target.value) })}
                    className="w-full"
                  />
                  <TimePin sim={token.sim} onChange={updateSim} />
                </Field>
              )}
              {isEnemy ? (
                // A kill pays its level's XP (the Enemy section's numbers), never a work cycle's.
                <Field label="XP per cycle">
                  <div className="text-[11px] text-gray-500 leading-relaxed" data-field="enemy-cycle-xp">
                    {Number(config.xp) > 0 ? `${config.xp}: a kill never pays it (it pays its level's XP). ` : "A kill pays its level's XP, below."}
                    {Number(config.xp) > 0 && (
                      <button
                        type="button"
                        className="hover:underline"
                        style={{ color: 'var(--color-warning)' }}
                        data-field="enemy-cycle-xp-remove"
                        onClick={() => {
                          const rest = { ...config };
                          delete rest.xp;
                          update('config', rest);
                        }}
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </Field>
              ) : isPooled ? (
                <Field label="XP per cycle">
                  <div
                    className="w-full px-3 py-2 rounded-lg text-xs"
                    style={{ background: 'rgba(0,0,0,0.25)', border: '1px solid rgba(255,255,255,0.05)', color: 'var(--color-text-muted)' }}
                  >
                    set per recipe
                  </div>
                </Field>
              ) : (
                <Field label="XP per cycle" derived={token.sim?.xpPinned !== true}>
                  <input
                    type="number"
                    min={0}
                    value={config.xp ?? 0}
                    onChange={(e) => updateConfig({ xp: Number(e.target.value) })}
                    className="w-full"
                  />
                  <XpPin sim={token.sim} onChange={updateSim} />
                </Field>
              )}
            </div>
            {/* `needsTool: { kind, minTier }`, written only when a kind is picked: a hero must hold a tool of that kind, at that tier or better, in hand to work this Token. Water's need is set by its catch pools instead. */}
            {hasCatchPools(token) ? (
              <div className="mt-4" data-field="needs-tool-pools">
                <Field label="Needs tool">
                  <div className="text-[11px] text-gray-400 leading-relaxed">
                    Set by the catch pools: a {toolNeedPhrase(neededToolOf(token))}, at any tier.
                  </div>
                  {token.needsTool && (
                    <div className="flex items-center gap-2 mt-2">
                      <span className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
                        Its own Needs tool is ignored.
                      </span>
                      <button type="button" data-clear-needs-tool onClick={() => update('needsTool', undefined)} className="btn-ghost text-xs" style={{ padding: '2px 8px' }}>
                        Clear
                      </button>
                    </div>
                  )}
                </Field>
              </div>
            ) : (
            <div className="grid grid-cols-2 gap-4 mt-4">
              <Field label="Needs tool">
                <select
                  aria-label="Needs tool"
                  data-field="needs-tool"
                  value={token.needsTool?.kind || ''}
                  onChange={(e) => update('needsTool', e.target.value
                    ? { kind: e.target.value, minTier: tierValue(token.needsTool?.minTier) }
                    : undefined)}
                  className="w-full"
                >
                  <option value="">No tool</option>
                  {TOOL_KINDS.map((k) => (
                    <option key={k.id} value={k.id}>{k.label}</option>
                  ))}
                </select>
                <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
                  Only a hero holding this kind of tool in hand may work it.
                </p>
              </Field>
              {token.needsTool?.kind && (
                <Field label="Lowest tool tier">
                  <input
                    type="number"
                    min={1}
                    aria-label="Lowest tool tier"
                    data-field="needs-tool-tier"
                    value={tierValue(token.needsTool.minTier)}
                    onChange={(e) => update('needsTool', { ...token.needsTool, minTier: tierValue(Number(e.target.value)) })}
                    className="w-full"
                  />
                  <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
                    A tool of this tier or higher (an item's Tool Tier) will do.
                  </p>
                </Field>
              )}
            </div>
            )}
            {!isPooled && (config.cycleTimeMs < 10000 || config.cycleTimeMs > 30000) && (
              <p className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
                ⚠️ Outside the 10–30s band. That band keeps the board at roughly one
                completion every few seconds across eight heroes — an unhurried rhythm
                where every drop still registers.
              </p>
            )}
            <div className="pt-4 mt-4 border-t" style={{ borderColor: 'var(--color-border-subtle)' }}>
              <SimIntentControls
                sim={token.sim}
                onChange={updateSim}
                cycleMs={isPooled ? undefined : config.cycleTimeMs}
                level={config.skillRequired ?? 1}
              />
            </div>
          </>
        )}
      </Section>

      <CatchPoolsBlock token={token} onPatch={(patch) => updateToken(activeId, patch)} />

      <FishingSpotBlock token={token} onPatch={(patch) => updateToken(activeId, patch)} />

      <SpotRateBlock token={token} onPatch={(patch) => updateToken(activeId, patch)} />

      <RareTableBlock token={token} onPatch={(patch) => updateToken(activeId, patch)} />

      {isEnemy && <StealTableBlock token={token} onPatch={(patch) => updateToken(activeId, patch)} />}

      {stationKind === HIDEOUT_KIND && <HideoutBlock token={token} onPatch={(patch) => updateToken(activeId, patch)} />}

      <Section title="Lifecycle" icon={<Timer size={14} />}>
        <div className="grid grid-cols-2 gap-4">
          {/* ⚠️ The label is Charges and the field is `uses`, deliberately: Charges is the game's own word (the Token card badge, `Charges.js`). Not the retired top-level `charges` field, which is stripped on every Recalculate (`RETIRED_TOKEN_FIELDS`). */}
          {isEnemy ? (
            <Field label="Charges">
              <div data-field="enemy-one-use" className="text-[11px] text-gray-400 leading-relaxed">
                One fight. Its kill uses it up, and only its camp brings another.
              </div>
              {token.uses !== ENEMY_USES && !isUnlimited && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
                    Its {token.uses} Charges are ignored.
                  </span>
                  <button type="button" data-clear-charges onClick={() => update('uses', ENEMY_USES)} className="btn-ghost text-xs" style={{ padding: '2px 8px' }}>
                    Set to 1
                  </button>
                </div>
              )}
            </Field>
          ) : neverWears ? (
            <Field label="Charges">
              <div data-field="never-wears" className="text-[11px] text-gray-400 leading-relaxed">
                Never wears out. {NEVER_WEARS_WHY[neverWears]}
              </div>
              {!isUnlimited && (
                <div className="flex items-center gap-2 mt-2">
                  <span className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
                    Its {token.uses} Charges are ignored.
                  </span>
                  <button type="button" data-clear-charges onClick={() => update('uses', null)} className="btn-ghost text-xs" style={{ padding: '2px 8px' }}>
                    Clear
                  </button>
                </div>
              )}
            </Field>
          ) : comesBack ? (
            <ChargesField token={token} tokens={allTokens} onPatch={(patch) => updateToken(activeId, patch)} />
          ) : (
          <Field label="Charges">
            <div className="flex items-center gap-2">
              <input
                type="number"
                min={1}
                value={isUnlimited ? '' : token.uses}
                disabled={isUnlimited}
                placeholder={isUnlimited ? 'unlimited' : ''}
                onChange={(e) => update('uses', Math.max(1, Number(e.target.value)))}
                className="w-full"
              />
            </div>
            <label className="flex items-center gap-2 mt-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isUnlimited}
                onChange={(e) => update('uses', e.target.checked ? null : 100)}
                className="rounded border-white/10 text-emerald-500 cursor-pointer"
              />
              <span className="text-[11px] text-gray-400">Never depletes</span>
            </label>
          </Field>
          )}

          <div className="space-y-2">
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={token.requiresHero !== false}
                onChange={(e) => update('requiresHero', e.target.checked)}
                className="rounded border-white/10 text-emerald-500 cursor-pointer"
              />
              <span className="text-xs text-gray-300">Requires a hero</span>
            </label>
            <label
              className="flex items-center gap-2 cursor-pointer select-none"
              title="An endgame site: it counts toward the Token cap, nothing pushes it, and the player cannot demolish it"
            >
              <input
                type="checkbox"
                checked={token.landmark === true}
                onChange={(e) => update('landmark', e.target.checked ? true : undefined)}
                className="rounded border-white/10 text-emerald-500 cursor-pointer"
              />
              <span className="text-xs text-gray-300">Landmark (endgame site)</span>
            </label>
            {token.landmark === true && (
              <p className="text-[10px] leading-relaxed text-gray-500">
                Counts toward the Token cap; never pushed or demolished. Its inspection shows
                the skill, level and items from the Work Cycle.
              </p>
            )}
            {/* `staysPut: true`, written ONLY when ticked: the game's `FixedTokens.isFixed` reads it, so nothing the game does pushes any copy of this Token, wherever it came from (a map, the Shop, a spawner, an old save). */}
            <label
              className="flex items-center gap-2 cursor-pointer select-none"
              title="Trees, fruit trees and veins: nothing the game does pushes it aside, wherever it came from. The player can still drag it, and demolish it."
            >
              <input
                type="checkbox"
                aria-label="Stays where it stands"
                data-field="stays-put"
                checked={token.staysPut === true}
                onChange={(e) => update('staysPut', e.target.checked ? true : undefined)}
                className="rounded border-white/10 text-emerald-500 cursor-pointer"
              />
              <span className="text-xs text-gray-300">Stays where it stands</span>
            </label>
            {token.staysPut === true && (
              <p className="text-[10px] leading-relaxed text-gray-500">
                Nothing the game does pushes it aside, wherever it came from (a map, the Shop, a
                spawner). The player can still drag it, and demolish it.
              </p>
            )}
            {(token.returnsToFoundation !== undefined || (!token.foundation && !token.spawner && !isEnemy)) && (
              <ReturnsToFarmland token={token} id={activeId} recipePools={recipePools} onChange={(v) => update('returnsToFoundation', v)} />
            )}
            {/* `clearable: true`, written ONLY when ticked: the game's `Demolition.isClearable` reads it. */}
            <label
              className="flex items-center gap-2 cursor-pointer select-none"
              title="Wild Forests and Stumps: the player may demolish one even where a map placed it. The Starter Camp's own Tokens stay as laid."
            >
              <input
                type="checkbox"
                aria-label="Can be cleared where a map placed it"
                data-field="clearable"
                checked={token.clearable === true}
                onChange={(e) => update('clearable', e.target.checked ? true : undefined)}
                className="rounded border-white/10 text-emerald-500 cursor-pointer"
              />
              <span className="text-xs text-gray-300">Can be cleared where a map placed it</span>
            </label>
            <div data-field="stands-on" title="The ground the cell under the Token's centre must be. Shore is dry land touching water. None ticked: anywhere dry.">
              <span className="text-xs text-gray-300">Stands on</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {STANDS_ON_CHOICES.map((choice) => {
                  const on = standsOnWords(token.standsOn).includes(choice.id);
                  return (
                    <button
                      key={choice.id}
                      type="button"
                      data-stands-on={choice.id}
                      aria-pressed={on}
                      onClick={() => toggleStandsOn(choice.id)}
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
                {(token.standsOn || []).length ? 'Only on the ticked ground. Shore is dry land touching water.' : 'None ticked: anywhere dry.'}
              </p>
            </div>
            <div data-field="stands-near" title="A Token of one of these types must stand within Near of this one, wherever it is put or built: an Arcane node beside a leyline or an altar. None: no such rule.">
              <span className="text-xs text-gray-300">Stands near (one of these in reach)</span>
              <div className="space-y-1 mt-1">
                {standsNear.map((typeId, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <select
                      aria-label="Stands near"
                      data-stands-near={i}
                      value={typeId}
                      onChange={(e) => setStandsNear(standsNear.map((id, idx) => (idx === i ? e.target.value : id)))}
                      className="flex-1 min-w-0 bg-white/5 border border-white/10 rounded-md text-[11px] text-gray-200 px-1.5 py-0.5"
                    >
                      <option value="">Choose a Token</option>
                      {nearOptions.map((t) => <option key={t.id} value={t.id}>{t.name || t.id}</option>)}
                    </select>
                    <button type="button" aria-label="Remove" className="btn-ghost text-[10px]" style={{ padding: '2px 6px' }} onClick={() => setStandsNear(standsNear.filter((_, idx) => idx !== i))}>
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
              <button type="button" data-stands-near-add className="btn-ghost text-[10px] flex items-center gap-1 mt-1" style={{ padding: '2px 8px' }} onClick={() => setStandsNear([...standsNear, ''])}>
                <Plus size={10} /> Add Token
              </button>
            </div>
          </div>
        </div>
        {token.requiresHero === false && (
          <p className="text-[10px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
            ⚠️ An unstaffed Token must be strictly worse per tile than the staffed
            equivalent. If it out-produces one, the test suite fails.
          </p>
        )}
      </Section>

      <Section title="Tags" icon={<TagIcon size={14} />}>
        <Field label="Tags">
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(token.tags || []).length === 0 && (
              <span className="text-[11px] text-gray-600">No tags.</span>
            )}
            {(token.tags || []).map((t) => (
              <span
                key={t}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] bg-white/5 border border-white/10 text-gray-300"
              >
                {t}
                <button
                  onClick={() => update('tags', (token.tags || []).filter((x) => x !== t))}
                  className="text-gray-500 hover:text-red-400"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, lineHeight: 0 }}
                >
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={tagDraft}
              onChange={(e) => setTagDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  const t = tagDraft.trim();
                  if (t && !(token.tags || []).includes(t)) update('tags', [...(token.tags || []), t]);
                  setTagDraft('');
                }
              }}
              placeholder="Add a tag and press Enter"
              className="flex-1"
              style={{ fontSize: 12 }}
            />
            <button
              onClick={() => {
                const t = tagDraft.trim();
                if (t && !(token.tags || []).includes(t)) update('tags', [...(token.tags || []), t]);
                setTagDraft('');
              }}
              className="btn-ghost flex items-center"
              style={{ padding: '4px 10px' }}
            >
              <Plus size={13} />
            </button>
          </div>
          <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
            Targeting labels — a rule can say “to nearby Coast Tokens”. They
            match <strong>exactly</strong>, including case.
          </p>
        </Field>
      </Section>

      <Section title="Rules" icon={<Sparkles size={14} />}>
        <Statements token={token} />
      </Section>

      {/* Station-ness is a `Works as` statement. This checkbox is a shortcut that writes it using the config's skill; the Rules list edits the same sentence and can name a different skill. */}
      {config && (
        <Section title="Recipes" icon={<BookOpen size={14} />}>
          <label className="flex items-start gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={isPooled}
              disabled={!config.skill}
              onChange={(e) => setTokenPooling(activeId, e.target.checked ? config.skill : null, stationKind)}
              className="rounded border-white/10 text-emerald-500 cursor-pointer mt-0.5"
            />
            <span className="text-xs text-gray-300">
              Works as a{' '}
              <strong>{stationSkill ? skillName(stationSkill) : (config.skill ? skillName(config.skill) : '…')}</strong>{' '}
              station, drawing that skill's recipe pool
              {!config.skill && !stationSkill && (
                <span className="text-gray-500"> — pick a skill first</span>
              )}
            </span>
          </label>

          {isPooled ? (
            <div className="space-y-2">
              {/* The kind narrows the pool to the recipes that name it (and those naming no station). It is written on the same Works as rule. Only a skill that splits its recipes (Farming, Faith, Smithing, Cooking) offers kinds; a retired kind still set narrows nothing. */}
              <label className="flex items-center gap-2 text-xs text-gray-300" data-testid="station-kind">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">Station kind</span>
                <select
                  aria-label="Station kind"
                  value={stationKind || ''}
                  onChange={(e) => setTokenPooling(activeId, stationSkill, e.target.value || null)}
                  style={{ fontSize: 12 }}
                >
                  <option value="">
                    {stationKindsOfSkill(stationSkill).length > 0
                      ? `Any station (the ${skillName(stationSkill)} recipes marked for no station)`
                      : `Any station (every ${skillName(stationSkill)} recipe)`}
                  </option>
                  {stationKind && !stationKindsOfSkill(stationSkill).includes(stationKind) && (
                    <option value={stationKind}>
                      {isRetiredStationKind(stationKind) ? `${stationKindLabel(stationKind)} (retired)` : STATION_KINDS.includes(stationKind) ? stationKindLabel(stationKind) : `${stationKind} (unknown)`}
                    </option>
                  )}
                  {stationKindsOfSkill(stationSkill).map((k) => <option key={k} value={k}>{stationKindLabel(k)}</option>)}
                </select>
              </label>
              <p className="text-[11px] text-gray-400 leading-relaxed">
                {stationKind === HIDEOUT_KIND
                  ? <>A Hideout runs no recipe, of {skillName(stationSkill)} or any skill: it robs the enemy camp the player picks on its card (the Hideout block below).</>
                  : stationKind === LABORATORY_KIND
                  ? <>A Laboratory runs no recipe, of {skillName(stationSkill)} or any skill: it studies the node the player picks on its card, for its kind&apos;s mastery (the Laboratory block).</>
                  : stationKind && isRetiredStationKind(stationKind)
                  ? <>{stationKindLabel(stationKind)} is a retired station kind, which narrows nothing: this station runs the {skillName(stationSkill)} recipes marked for no station, as one with no kind does. Pick a kind, or Any station to clear it.</>
                  : stationKind
                    ? <>This station runs the {skillName(stationSkill)} recipes marked {stationKindLabel(stationKind)}, and those marked for no station.</>
                    : stationKindsOfSkill(stationSkill).length > 0
                      ? <>This station runs the {skillName(stationSkill)} recipes marked for no station; a recipe marked for a {stationKindsOfSkill(stationSkill).map(stationKindLabel).join(' or ')} is made there alone.</>
                      : <>This station can run anything in the {skillName(stationSkill)} pool.</>}{' '}
                {!runsNoRecipe && <>The player picks which one; its neighbours decide whether the pick can run
                right now. A station has no recipes of its own.</>}
              </p>
              {runsNoRecipe ? null : pooledRecipes.length === 0 ? (
                <p className="text-[11px] text-gray-600">
                  The pool is empty. Author recipes in the Recipes screen.
                </p>
              ) : (
                <div className="space-y-1">
                  {pooledRecipes.map((r, i) => (
                    <div
                      key={i}
                      className="flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs"
                      style={{ background: 'rgba(255,255,255,0.03)' }}
                    >
                      <span className="flex-1 truncate text-gray-300">{r.name}</span>
                      {recipeStationKinds(r).length > 0 && (
                        <span className="text-[10px] text-gray-500">{recipeStationKinds(r).map(stationKindLabel).join(', ')}</span>
                      )}
                      <span className="text-[10px] text-gray-600">
                        {(r.requiresContext || []).map((c) => c.tag).join(' + ') || 'no context'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-gray-500 leading-relaxed">
              Private station: its inputs and outputs are the ones in the sidebars, and it
              makes the same thing regardless of what sits beside it. Turn pooling on for a
              station that should make many things depending on its context.
            </p>
          )}
        </Section>
      )}

      {/* Always present, never conditional on `isEnemy`: it is what makes a Token an enemy, so hiding it would hide the only control that sets it. */}
      <Section title="Enemy" icon={<Swords size={14} />}>
        <label className="flex items-center gap-2.5 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isEnemy}
            onChange={(e) =>
              update('enemy', e.target.checked ? { level: 1, style: 'melee' } : undefined)
            }
          />
          <span className="text-[11px] text-gray-300">A hero can fight this</span>
        </label>

        {!isEnemy ? (
          <p className="text-[10px] text-gray-600 mt-2 leading-relaxed">
            An enemy is a Token like any other (D-104). Tick this and it gains a level;
            everything else about it — its sprite, its charges, what it drops — is
            authored exactly the way a Forest is.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-4 mt-3">
              <Field label="Level">
                <input
                  type="number"
                  min={1}
                  aria-label="Level"
                  data-field="enemy-level"
                  value={enemy?.level ?? 1}
                  onChange={(e) =>
                    update('enemy', { ...enemy, level: Math.max(1, Number(e.target.value) || 1) })
                  }
                  className="w-full"
                />
              </Field>
              <Field label="Style">
                <select
                  value={enemy?.style || 'melee'}
                  onChange={(e) => update('enemy', { ...enemy, style: e.target.value })}
                  className="w-full"
                >
                  {ENEMY_STYLES.map((st) => (
                    <option key={st} value={st}>
                      {st.charAt(0).toUpperCase() + st.slice(1)}
                    </option>
                  ))}
                </select>
              </Field>
              <EnemyCoinDrop key={token.id} enemy={enemy} onChange={(next) => update('enemy', next)} />
            </div>

            <EnemyKinds enemy={enemy} effects={effects} onChange={(next) => update('enemy', next)} />

            <EnemyNumbers enemy={enemy} effects={effects} onChange={(next) => update('enemy', next)} />

            <EnemyResistances enemy={enemy} effects={effects} onChange={(next) => update('enemy', next)} />

            <EnemyLeftovers enemy={enemy} onChange={(next) => update('enemy', next)} />

            <EnemyMovesFields enemy={enemy} effects={effects} onChange={(next) => update('enemy', next)} />

            {/* Read-only, and built by the GAME's own profile (level table, kinds, the numbers typed
                above) rather than a copy of it here — so what the author is shown is what the fight uses. */}
            {enemyStats && (
              <div className="mt-3 p-3 rounded-lg" style={{ background: 'rgba(255,255,255,0.02)', border: '1px dashed rgba(255,255,255,0.12)' }}>
                <div className="flex items-center gap-1.5 mb-2 text-gray-500">
                  <Lock size={11} />
                  <span className="text-[10px] gi-caps tracking-wider">What the fight uses</span>
                </div>
                <div className="grid grid-cols-5 gap-3 text-[11px]">
                  <div><div className="text-gray-600 text-[10px]">HP</div><div className="text-gray-200 font-semibold">{enemyStats.hp}</div></div>
                  <div><div className="text-gray-600 text-[10px]">Hit</div><div className="text-gray-200 font-semibold" data-field="enemy-preview-hit">{Math.round(enemyStats.hit * 100) / 100} {movesText(enemyStats.moves) ? `· ${movesText(enemyStats.moves)}` : 'Crush'}</div></div>
                  <div><div className="text-gray-600 text-[10px]">Resists</div><div className="text-gray-200 font-semibold" data-field="enemy-preview-resists">{resistancesText(enemyStats.resistances)}</div></div>
                  <div><div className="text-gray-600 text-[10px]">Attacks every</div><div className="text-gray-200 font-semibold">{(enemyStats.attackSpeed / 1000).toFixed(1)}s</div></div>
                  <div><div className="text-gray-600 text-[10px]">XP</div><div className="text-gray-200 font-semibold">{enemyStats.xpAwarded}</div></div>
                </div>
                <div className="grid grid-cols-3 gap-3 text-[11px] mt-2">
                  <div><div className="text-gray-600 text-[10px]">Dodge</div><div className="text-gray-200 font-semibold">{enemyStats.dodge}</div></div>
                  <div><div className="text-gray-600 text-[10px]">Accuracy</div><div className="text-gray-200 font-semibold">{enemyStats.accuracy}</div></div>
                  <div><div className="text-gray-600 text-[10px]">Crit</div><div className="text-gray-200 font-semibold">{enemyStats.critChance}%</div></div>
                </div>
                <p className="text-[10px] text-gray-600 mt-2.5 leading-relaxed">
                  A level {enemy?.level ?? 1} enemy with no kinds is an even fight for a level {enemy?.level ?? 1} hero
                  holding their tier's weapon: a duel of ten or more attacks. Its kinds are added here, as the fight adds them.
                  What it <strong>drops</strong> is authored as its outputs, in the Drops column.
                </p>
              </div>
            )}
          </>
        )}
      </Section>

      <SummonedWorkerSection token={token} tokens={allTokens} effects={effects} onChange={(next) => update('summon', next)} />
      <SummoningCircleFields token={token} stationSkill={stationSkill} onChange={(next) => update('summonCircle', next)} />

      <LifecycleBlocks token={token} onChange={update} />

      <PlanFields record={token} onChange={(plan) => update('plan', plan)} />

      <SpritePickerModal
        isOpen={pickerFor != null}
        onClose={() => setPickerFor(null)}
        onSelect={(spriteId) => update(pickerFor === 'cardArt' ? 'cardArt' : 'sprite', spriteId)}
      />
    </div>
  );
}

/**
 * The enemy kinds: none, one or two library effects the enemy always carries, picked in two boxes
 * (`enemyKinds.js`). A kind is an ordinary effect, edited in the Effects library; its numbers add to
 * the ones below in every fight. Only an effect that can be a trait is offered (`isKindCandidate`: no
 * status, every rule a combat number or a fight moment). Written in box order; none drops the key.
 * A kind naming no effect the library holds shows as None (the audit names it).
 */
function EnemyKinds({ enemy, effects, onChange }) {
  const kinds = enemyKindsOf(enemy, effects);
  const offered = Object.values(effects || {})
    .filter((e) => e?.id && isKindCandidate(e))
    .sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id));
  const write = (next) => {
    const copy = { ...enemy };
    const ids = next.filter(Boolean);
    if (ids.length) copy.kinds = ids; else delete copy.kinds;
    onChange(copy);
  };
  const pick = (slot, id) => {
    const next = Array.from({ length: MAX_ENEMY_KINDS }, (_, i) => kinds[i] || '');
    next[slot] = id;
    write(next.filter((k, i) => k && next.indexOf(k) === i));
  };
  const nameOf = (id) => effects?.[id]?.name || id;
  /** What one kind does to this enemy, by the game's own numbers: the enemy with it against the enemy without any. */
  const summaryOf = (effectId) => {
    const bare = enemyFightNumbers({ enemy: { level: enemy?.level ?? 1 } }, effects);
    const kinded = enemyFightNumbers({ enemy: { level: enemy?.level ?? 1, kinds: [effectId] } }, effects);
    if (!bare || !kinded) return '';
    const parts = [];
    const resists = resistancesText(kinded.resistances);
    if (resists !== 'none') parts.push(`resists ${resists}`);
    if (kinded.dodge !== bare.dodge) parts.push(`Dodge ${kinded.dodge - bare.dodge > 0 ? '+' : ''}${kinded.dodge - bare.dodge}`);
    if (kinded.accuracy !== bare.accuracy) parts.push(`Accuracy ${kinded.accuracy - bare.accuracy > 0 ? '+' : ''}${kinded.accuracy - bare.accuracy}`);
    if (kinded.critChance !== bare.critChance) parts.push(`Crit ${kinded.critChance}%`);
    if (Math.abs(kinded.hit - bare.hit) > 1e-9) parts.push(`hits ×${Math.round((kinded.hit / bare.hit) * 100) / 100}`);
    if (kinded.attackSpeed !== bare.attackSpeed) parts.push(`attacks every ${(kinded.attackSpeed / 1000).toFixed(1)}s`);
    return parts.join('; ') || 'no numbers of its own';
  };

  return (
    <div className="mt-3" data-field="enemy-kinds">
      <span className="text-[10px] font-bold uppercase tracking-wider block mb-1.5 text-gray-500">Kinds (none, one or two effects it always carries)</span>
      <div className="grid grid-cols-2 gap-3">
        {Array.from({ length: MAX_ENEMY_KINDS }, (_, slot) => {
          const current = kinds[slot] || null;
          const taken = new Set(kinds.filter((_, i) => i !== slot));
          const disabled = slot > kinds.length;
          return (
            <select
              key={slot}
              aria-label={`Kind ${slot + 1}`}
              data-field={`enemy-kind-${slot + 1}`}
              value={current || ''}
              disabled={disabled}
              onChange={(e) => pick(slot, e.target.value)}
              className={`w-full ${disabled ? 'opacity-40' : ''}`}
            >
              <option value="">None</option>
              {current && !offered.some((e) => e.id === current) && <option value={current}>{nameOf(current)}</option>}
              {offered.filter((e) => !taken.has(e.id)).map((e) => (
                <option key={e.id} value={e.id}>{e.name || e.id}</option>
              ))}
            </select>
          );
        })}
      </div>
      <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed" data-field="enemy-kinds-note">
        {kinds.length
          ? kinds.map((id) => `${nameOf(id)}: ${summaryOf(id)}.`).join(' ')
          : 'The player finds out its kinds by fighting it. A kind is an effect from the library; its numbers add to the ones below.'}
      </p>
    </div>
  );
}

/**
 * Marks older content may carry that the game no longer reads (`LEFTOVER_ENEMY_FIELDS`: a boss tick,
 * Hostile, a budget scale, traits), shown only while one is there, with a button to remove them.
 */
function EnemyLeftovers({ enemy, onChange }) {
  const left = LEFTOVER_ENEMY_FIELDS.filter((f) => enemy?.[f] !== undefined);
  if (!left.length) return null;
  return (
    <p className="text-[11px] mt-3 leading-relaxed" style={{ color: 'var(--color-warning)' }} data-field="enemy-leftovers">
      {`${left.join(', ')}: the game no longer reads ${left.length > 1 ? 'these' : 'this'} (a boss is what a boss camp spawns; the level fills the numbers). `}
      <button
        type="button"
        className="hover:underline"
        data-field="enemy-leftovers-remove"
        onClick={() => {
          const copy = { ...enemy };
          for (const f of left) delete copy[f];
          onChange(copy);
        }}
      >
        Remove
      </button>
    </p>
  );
}

/** The numbers the level fills, each one the author may replace, in the order the fight card lists them. */
const ENEMY_NUMBER_FIELDS = [
  { field: 'hp', label: 'HP', min: 1 },
  { field: 'hit', label: 'Hit', min: 0.25 },
  { field: 'xp', label: 'XP', min: 0 },
  { field: 'speed', label: 'Attacks every', wide: true },
  { field: 'dodge', label: 'Dodge', min: 0 },
  { field: 'accuracy', label: 'Accuracy', min: 0 },
  { field: 'critChance', label: 'Crit %', min: 0 },
];

/**
 * The coins one kill drops, as a pile collected into the guild's coins (`coinCosts.js`), written as
 * `coinDrop` only when a whole number above 0; blank or 0 drops none. Coin Find in reach raises it.
 */
function EnemyCoinDrop({ enemy, onChange }) {
  const [draft, setDraft] = useState(enemy?.coinDrop == null ? '' : String(enemy.coinDrop));
  const write = (text) => {
    setDraft(text);
    const n = Number(text);
    const rest = { ...(enemy || {}) };
    delete rest.coinDrop;
    onChange(text.trim() !== '' && Number.isInteger(n) && n > 0 ? { ...rest, coinDrop: n } : rest);
  };
  const coins = enemyCoinDropOf({ enemy });
  return (
    <Field label="Coin drop">
      <input
        type="number" min={0} step={1} aria-label="Coin drop" data-field="enemy-coin-drop"
        value={draft} placeholder="0"
        onChange={(e) => write(e.target.value)}
        className="w-full"
      />
      <p data-field="enemy-coin-drop-line" className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
        {coins > 0 ? `Each kill drops ${coins} ${coins === 1 ? 'coin' : 'coins'}.` : 'Drops no coins.'} Blank drops none.
      </p>
    </Field>
  );
}

/** `Peck Stab, Scratch Slash, Flutter`: an enemy's moves (the profile's) for the preview, or null without any. */
function movesText(moves) {
  if (!Array.isArray(moves) || !moves.length) return null;
  return moves.map((m) => `${m.name || 'Strike'}${m.hits ? ` ${damageTypeLabel(m.type)}` : ''}`).join(', ');
}

/** `Slash 50%, Crush weak 50%`, or `none`: a resistances map, in type order. */
function resistancesText(map) {
  const ids = DAMAGE_TYPES.map((x) => x.id).filter((id) => map?.[id]);
  if (!ids.length) return 'none';
  return ids.map((id) => (map[id] < 0 ? `${damageTypeLabel(id)} weak ${-map[id]}%` : `${damageTypeLabel(id)} ${map[id]}%`)).join(', ');
}

const STEP_WORDS = { 100: 'Resist 100% (immune)', 50: 'Resist 50%', 25: 'Resist 25%', '-25': 'Weak 25%', '-50': 'Weak 50%', '-100': 'Weak 100%' };

/** `Resist 25%`, `Weak 50%`, `None`: a signed resistance in the player's words. */
const resistWords = (n) => (n > 0 ? `Resist ${n}%` : n < 0 ? `Weak ${-n}%` : 'None');

/**
 * What the enemy resists and is weak to, by damage type, in fixed steps: resist 25, 50
 * or 100 %, weak 25, 50 or 100 %. Written as `resistances: { slash: 50, crush: -50 }`; Set all fills a
 * group's three types, and a line still on a group (ignored by the game) shows with a Split button.
 * Its kinds add their lines to these in a fight, so a type one touches shows what the fight adds up
 * to (the Crab's own Crush −100 and Armoured's 50 make weak 50 %).
 * Removing the last line drops the key. Retired numbers (Armour, Pierce) still on older content
 * show here with a button to remove them.
 */
function EnemyResistances({ enemy, effects, onChange }) {
  const own = enemy?.resistances && typeof enemy.resistances === 'object' ? enemy.resistances : {};
  const addedByKinds = kindResistances(enemyKindsOf(enemy, effects), effects);
  const write = (next) => {
    const copy = { ...enemy };
    if (Object.keys(next).length) copy.resistances = next; else delete copy.resistances;
    onChange(copy);
  };
  const setLine = (id, step) => {
    const next = { ...own };
    if (step === '') delete next[id]; else next[id] = Number(step);
    write(next);
  };
  const fillGroup = (groupId, step) => write(withGroupFilled(own, groupId, step));
  const ids = DAMAGE_TYPES.map((x) => x.id);
  const rows = ids.filter((id) => own[id] != null || addedByKinds[id] != null);
  const groupLines = Object.keys(own).filter((id) => isDamageGroupId(id));
  const unknown = Object.keys(own).filter((id) => !isDamageTypeId(id) && !isDamageGroupId(id));
  const free = ids.filter((id) => own[id] == null);
  const retired = RETIRED_ENEMY_FIELDS.filter((f) => enemy?.[f] != null && enemy?.[f] !== '');

  return (
    <div className="mt-3" data-field="enemy-resistances">
      <span className="text-[10px] font-bold uppercase tracking-wider block mb-1.5 text-gray-500">Resistances and weaknesses</span>
      <div className="flex flex-col gap-1.5">
        {rows.map((id) => {
          const mine = own[id] != null;
          return (
            <div key={id} className="flex items-center gap-2" data-field={`enemy-resist-${id}`}>
              <span className="text-[11px] text-gray-300 w-24">{damageTypeLabel(id)}</span>
              <select
                aria-label={`${damageTypeLabel(id)} resistance`}
                data-field={`enemy-resist-${id}-step`}
                value={mine ? String(own[id]) : ''}
                onChange={(e) => setLine(id, e.target.value)}
                className={`flex-1 ${mine ? '' : 'text-gray-500 italic'}`}
              >
                <option value="">None</option>
                {RESISTANCE_STEPS.map((step) => (
                  <option key={step} value={String(step)}>{STEP_WORDS[step]}</option>
                ))}
              </select>
              {addedByKinds[id] != null && (
                <span className="text-[10px] text-gray-500 w-40" data-field={`enemy-resist-${id}-total`}>
                  {`kinds add ${addedByKinds[id] > 0 ? '+' : ''}${addedByKinds[id]}: ${resistWords((Number(own[id]) || 0) + addedByKinds[id])} in a fight`}
                </span>
              )}
            </div>
          );
        })}
        {groupLines.map((id) => (
          <div key={id} className="text-[11px]" style={{ color: 'var(--color-warning)' }} data-field={`enemy-resist-${id}`}>
            {`${damageTypeLabel(id)} ${own[id]}: a group carries no number, the game ignores it. `}
            {RESISTANCE_STEPS.includes(Number(own[id])) && (
              <button type="button" className="hover:underline mr-2" data-field={`enemy-resist-${id}-split`} onClick={() => fillGroup(id, Number(own[id]))}>
                {`Split into ${typesOfGroup(id).map(damageTypeLabel).join(', ')}`}
              </button>
            )}
            <button type="button" className="hover:underline" onClick={() => setLine(id, '')}>Remove it</button>
          </div>
        ))}
        {unknown.map((id) => (
          <div key={id} className="text-[11px]" style={{ color: 'var(--color-warning)' }} data-field="enemy-resist-unknown">
            {`"${id}" is not a damage type. `}
            <button type="button" className="hover:underline" onClick={() => setLine(id, '')}>Remove it</button>
          </div>
        ))}
        {free.length > 0 && (
          <select
            aria-label="Add a resistance"
            data-field="enemy-resist-add"
            value=""
            onChange={(e) => e.target.value && setLine(e.target.value, '50')}
            className="w-full text-gray-400"
          >
            <option value="">Add a resistance or weakness…</option>
            {DAMAGE_GROUPS.map((g) => (
              <optgroup key={g.id} label={g.label}>
                {DAMAGE_TYPES.filter((t) => t.group === g.id && free.includes(t.id)).map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
        <SetAllTypes dataField="enemy-resist-fill" steps={RESISTANCE_STEPS} stepWords={STEP_WORDS} initial={50} onFill={fillGroup} />
      </div>
      <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
        Shown on the enemy&apos;s card. Only types carry numbers: Set all fills a group&apos;s three types, and a kind&apos;s lines add to the ones you write. Keep most enemies to 0 or 1 lines, bosses up to 3, and never shut out every type a style can reach.
      </p>
      {retired.length > 0 && (
        <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--color-warning)' }} data-field="enemy-retired-numbers">
          {retired.map((f) => (f === 'armor' ? `Armour ${enemy.armor}` : `Pierce ${enemy.pierce}`)).join(', ')}: retired, the fight ignores it (use Slash, Crush and Stab resistances).{' '}
          <button
            type="button"
            className="hover:underline"
            onClick={() => {
              const copy = { ...enemy };
              for (const f of retired) delete copy[f];
              onChange(copy);
            }}
          >
            Remove
          </button>
        </p>
      )}
    </div>
  );
}
const SPEED_WORDS = { fast: 'Fast', normal: 'Normal', slow: 'Slow' };
const speedWords = (id) => `${(ATTACK_SPEED_MS[id] || 0) / 1000} s (${SPEED_WORDS[id] || id})`;

/**
 * The enemy's own numbers, shown filled from the level (greyed, "from level") until the author types
 * one, which is then written on the enemy ("yours", with a button back to the filled value). Its
 * kinds add to these in a fight, as every effect does. The Hit may be a fraction: a hit of 2.25
 * rolls 2 or 3, as every hit's fraction does. Changing the level moves every number the author has
 * not typed.
 */
function EnemyNumbers({ enemy, effects, onChange }) {
  const filled = enemyFilledStats(enemy);
  const source = enemyKindsOf(enemy, effects).length ? 'from level; kinds add in a fight' : 'from level';
  const authored = (field) => enemy?.[field] !== undefined && enemy?.[field] !== null && enemy?.[field] !== '';
  const set = (field, value) => {
    const copy = { ...enemy };
    if (value === undefined) delete copy[field]; else copy[field] = value;
    onChange(copy);
  };

  return (
    <div className="mt-3">
      <span className="text-[10px] font-bold uppercase tracking-wider block mb-1.5 text-gray-500">Numbers (filled from the level; type to change)</span>
      <div className="grid grid-cols-4 gap-3">
        {ENEMY_NUMBER_FIELDS.map(({ field, label, min, wide }) => {
          const own = authored(field);
          const shown = own ? enemy[field] : filled[field];
          return (
            <div key={field} className={wide ? 'col-span-2' : undefined}>
              <span className="text-[10px] text-gray-500 block mb-1">{label}</span>
              {field === 'speed' ? (
                <select
                  aria-label={`Enemy ${label}`}
                  data-field={`enemy-${field}`}
                  value={own ? enemy.speed : ''}
                  onChange={(e) => set('speed', e.target.value || undefined)}
                  className={`w-full ${own ? '' : 'text-gray-500 italic'}`}
                >
                  <option value="">{speedWords(filled.speed)}</option>
                  {Object.keys(ATTACK_SPEED_MS).map((id) => (
                    <option key={id} value={id}>{speedWords(id)}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="number"
                  min={min}
                  step={field === 'hit' ? 0.25 : 1}
                  aria-label={`Enemy ${label}`}
                  data-field={`enemy-${field}`}
                  value={shown}
                  onChange={(e) => {
                    const raw = e.target.value;
                    const n = Number(raw) || 0;
                    set(field, raw === '' ? undefined : Math.max(min, field === 'hit' ? Math.round(n * 100) / 100 : Math.floor(n)));
                  }}
                  className={`w-full ${own ? '' : 'text-gray-500 italic'}`}
                />
              )}
              <div className="text-[10px] mt-1 leading-tight" data-field={`enemy-${field}-source`}>
                {own ? (
                  <button type="button" className="text-amber-400 hover:underline" onClick={() => set(field, undefined)}>
                    yours · back to {field === 'speed' ? speedWords(filled.speed) : filled[field]}
                  </button>
                ) : (
                  <span className="text-gray-600">{source}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** What the last Recalculate decided about this Token: a derivation warning when its shape is broken (no rules and no work cycle, or a Market paying no currency), and the simulator's answer. ⚠️ Returns null when it has nothing to say, heading included. */
function TokenSummary({ token, derived, needsSkill }) {
  const answer = useSimulationStore((s) => s.simAnswers[token.id]);

  if (!answer && !derived?.warn && !needsSkill) return null;

  return (
    <Section title="What the simulator decided" icon={<Gauge size={14} />}>
      {derived?.warn && (
        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          ⚠️ {derived.why}.
        </p>
      )}
      {/* The game's own rule, read live, so it clears the moment a skill is picked; no Recalculate needed. */}
      {needsSkill && (
        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--color-warning)' }}>
          ⚠️ This Token is worked by a hero but names no skill. {WORK_SKILL_WHY}
        </p>
      )}

      <SimAnswer entityId={token.id} record={token} />
    </Section>
  );
}

const secondsText = (ms) => `${Math.round((Number(ms) || 0) / 1000)} s`;

/** How a Token that comes back returns once its Charges are spent: its refill's rest, or the Token it falls to and that one's growth. */
function returnText(token, tokens) {
  const respawn = token.respawn || {};
  if (respawn.mode === 'regrow') {
    const into = tokens?.[respawn.into];
    if (!into) return 'Regrows: names no Token to fall to yet.';
    const grows = Number(into.grows?.afterMs);
    return Number.isFinite(grows) && grows > 0
      ? `Regrows as ${into.name || into.id} in ${secondsText(grows)}.`
      : `Regrows as ${into.name || into.id}, which has no growth back yet.`;
  }
  return `Refreshes after ${secondsText(respawn.afterMs ?? RESPAWN_DEFAULTS.afterMs)}.`;
}

/**
 * `returnsToFoundation: true`, written only when ticked: planted on Farmland, the Token's last harvest turns it back into
 * that empty Farmland (`plantingState.returnsHome`). Names the plantings that grow it, and says so when it has no Charges
 * and so no last harvest, in the game's own words (`returnsHomeFault`).
 */
function ReturnsToFarmland({ token, id, recipePools, onChange }) {
  const ticked = token.returnsToFoundation === true;
  const grownBy = Object.values(recipePools || {}).flat()
    .filter((r) => isPlantingRecipe(r) && plantTermsOf(r).tokenId === id)
    .map((r) => r.name || r.id);
  const fault = returnsHomeFault(token);
  return (
    <div data-field="returns-to-foundation-block">
      <label
        className="flex items-center gap-2 cursor-pointer select-none"
        title="A Field planted on Farmland: its last harvest turns it back into empty Farmland, ready for seeds"
      >
        <input
          type="checkbox"
          aria-label="Turns back into Farmland after its last harvest"
          data-field="returns-to-foundation"
          checked={ticked}
          onChange={(e) => onChange(e.target.checked ? true : undefined)}
          className="rounded border-white/10 text-emerald-500 cursor-pointer"
        />
        <span className="text-xs text-gray-300">Turns back into Farmland after its last harvest</span>
      </label>
      {(ticked || grownBy.length > 0) && (
        <p className="text-[10px] leading-relaxed text-gray-500 mt-1" data-field="returns-to-foundation-note">
          {ticked
            ? 'Planted on Farmland, its last harvest turns it back into that empty Farmland, ready for seeds again (Evergreen gives the seeds back). Found in the wild, it comes back as its Respawns block says, or is spent. '
            : 'Planted on Farmland, it stays once grown and is worked as it is in the wild. '}
          {grownBy.length ? `Grown from: ${grownBy.join(', ')}.` : 'No planting grows it yet.'}
        </p>
      )}
      {fault && (
        <p className="text-[10px] leading-relaxed mt-1" style={{ color: 'var(--color-warning)' }} data-field="returns-to-foundation-fault">
          ⚠️ It {fault.text}
        </p>
      )}
    </div>
  );
}

/**
 * The Charges of a Token that comes back (`uses`, a whole number from 1): each round of work uses one, and it gets them all
 * back when it returns. No "never" box: a node is made endless by removing its Respawns block. While only the retired
 * `endChance` is authored, the count the game reads from it shows, and typing a count writes `uses` in its place.
 */
function ChargesField({ token, tokens, onPatch }) {
  const charges = chargesOf(token);
  const bridged = !(Math.floor(Number(token.uses)) >= 1) && Number(token.endChance) > 0;
  return (
    <Field label="Charges">
      <input
        type="number" min={1} step={1} aria-label="Charges" data-field="charges"
        value={charges ?? ''}
        placeholder="none"
        onChange={(e) => {
          const v = Math.floor(Number(e.target.value));
          if (v >= 1) onPatch({ uses: v, endChance: undefined });
        }}
        className="w-full"
      />
      <div data-field="charges-note" className="text-[10px] text-gray-500 mt-1 leading-relaxed">
        {charges == null
          ? 'No Charges: give it 1 or more, or remove its Respawns block to make it endless.'
          : `Each round of work uses one. ${returnText(token, tokens)}`}
        {bridged && ` From its old chance to run out (${token.endChance} %); type a count to write it in its place.`}
      </div>
    </Field>
  );
}
