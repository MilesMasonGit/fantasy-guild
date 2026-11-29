import { useMemo } from 'react';
import { GraduationCap, Plus, Trash2, Pencil, Library } from 'lucide-react';
import { useEntityStore } from '../../stores/useEntityStore';
import { Section } from '../shared/EditorLayout';
import {
  rulesLinesOf, scaleStatement, getPaletteEntry, getKeyword, MAX_SCALE,
  MAX_MASTERY_LEVEL, DEFAULT_MASTERY_CURVE, masteryCurveOf, xpForMasteryLevel, ladderMessages,
} from '../../utils/constants';

/**
 * The Mastery Ladder page: the one ladder every kind of gathering node and enemy climbs in Science
 * mastery, and the XP curve its levels sit on. Each step is reached at its mastery level and gives
 * its library effect to every Token of a kind at that level, guild-wide; on an enemy kind Speed is
 * the hero's swing time against it. Sync to Game writes `data/masteryLadder.json`.
 */

/** Whether an effect has a number a scale would multiply. */
const scalable = (effect) => (effect?.statements || []).some((st) =>
  getPaletteEntry(st?.payload?.type)?.scales || getKeyword(st?.keyword)?.scales);

/** The levels the read-out shows the curve's XP at. */
const READ_OUT = [5, 25, 50, 75, MAX_MASTERY_LEVEL];

export default function MasteryLadderPage({ setCurrentView }) {
  const ladder = useEntityStore((s) => s.masteryLadder);
  const effects = useEntityStore((s) => s.effects);
  const tokens = useEntityStore((s) => s.tokens);
  const items = useEntityStore((s) => s.items);
  const setStep = useEntityStore((s) => s.setMasteryStep);
  const removeStep = useEntityStore((s) => s.removeMasteryStep);
  const setCurve = useEntityStore((s) => s.setMasteryCurve);
  const addEffect = useEntityStore((s) => s.addEffect);
  const setActiveEntity = useEntityStore((s) => s.setActiveEntity);

  /** A step's rules reach the kind's Tokens, so they read as a Token's. */
  const names = useMemo(() => ({
    token: (id) => tokens[id]?.name || id,
    item: (id) => items[id]?.name || id,
    effect: (id) => effects?.[id]?.name || id,
  }), [tokens, items, effects]);
  const library = useMemo(
    () => Object.values(effects || {}).filter((e) => e?.id).sort((a, b) => (a.name || a.id).localeCompare(b.name || b.id)),
    [effects]
  );

  const rows = Array.isArray(ladder?.ladder) ? ladder.ladder : [];
  const authoredCurve = ladder?.curve || {};
  const curve = masteryCurveOf(authoredCurve);
  const findings = ladderMessages(ladder, effects);

  const openEffect = (effectId) => {
    setActiveEntity(effectId, 'effect');
    setCurrentView?.('editor');
  };
  const newEffect = (index, row) => {
    const effectId = addEffect({ name: `Mastery ${row.level}` });
    setStep(index, { ...row, effectId });
    openEffect(effectId);
  };
  const addStep = () => {
    // The next multiple of 5 above the highest step.
    const top = rows.reduce((most, r) => Math.max(most, Number(r.level) || 0), 0);
    setStep(-1, { level: Math.min(MAX_MASTERY_LEVEL, Math.floor(top / 5) * 5 + 5), effectId: '', scale: 1 });
  };
  const curveNumber = (key) => (e) => {
    const raw = e.target.value;
    setCurve({ [key]: raw === '' ? undefined : Number(raw) });
  };

  return (
    <div className="h-full overflow-y-auto p-4 space-y-4" data-testid="mastery-ladder-page">
      <Section title="Mastery Ladder" icon={<GraduationCap size={14} />}>
        <p className="text-[11px] leading-relaxed mb-3" style={{ color: 'var(--color-text-muted)' }}>
          Every kind of gathering node and enemy (Copper Ore Vein, Oak, Wolf: one kind each, guild-wide) climbs its own
          mastery level from 1 to {MAX_MASTERY_LEVEL} on this one ladder, by studies at a Laboratory. Each step, reached at
          its level, gives its library effect to every Token of that kind, now and later: Skill XP (the work&apos;s own
          skill, or the hero&apos;s combat style on a kill), Lucky (the kind&apos;s rare table) and Speed (work time on a
          node; on an enemy, the hero&apos;s swing time against it). Only standing Provides rules reach the Tokens; leave the
          effect&apos;s aim and reach as they are. A mastery-only find is a rare-table line with a mastery level, on the
          Token itself.
        </p>

        {!ladder && (
          <button type="button" data-mastery-start onClick={() => setCurve({})} className="btn-ghost flex items-center gap-1 text-xs">
            <Plus size={13} /> Start the ladder
          </button>
        )}

        {ladder && (
          <div className="space-y-4">
            <div data-mastery-curve className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--color-text-muted)' }}>The curve</div>
              <div className="flex items-center gap-4 flex-wrap text-[11px]" style={{ color: 'var(--color-text-secondary)' }}>
                <label className="flex items-center gap-1">
                  XP to level 2
                  <input
                    type="number" min={1} step={1} data-mastery-first
                    value={authoredCurve.firstLevelXp ?? ''} placeholder={String(DEFAULT_MASTERY_CURVE.firstLevelXp)}
                    onChange={curveNumber('firstLevelXp')} className="w-16" style={{ fontSize: 11, padding: '1px 4px' }}
                  />
                </label>
                <label className="flex items-center gap-1">
                  each level after it
                  <input
                    type="number" min={0} step={0.25} data-mastery-pct
                    value={authoredCurve.stepPct ?? ''} placeholder={String(DEFAULT_MASTERY_CURVE.stepPct)}
                    onChange={curveNumber('stepPct')} className="w-16" style={{ fontSize: 11, padding: '1px 4px' }}
                  />
                  % more
                </label>
                <label className="flex items-center gap-1" title="The mastery XP each study at a Laboratory gives the kind it studies.">
                  mastery XP a study
                  <input
                    type="number" min={1} step={1} data-mastery-per-study
                    value={authoredCurve.xpPerStudy ?? ''} placeholder={String(DEFAULT_MASTERY_CURVE.xpPerStudy)}
                    onChange={curveNumber('xpPerStudy')} className="w-16" style={{ fontSize: 11, padding: '1px 4px' }}
                  />
                </label>
              </div>
              <p className="text-[11px]" data-mastery-readout style={{ color: 'var(--color-text-muted)' }}>
                {READ_OUT.map((level) => `level ${level} at ${xpForMasteryLevel(level, curve).toLocaleString()} XP`).join(', ')}
                {' '}({curve.xpPerStudy} XP a study, so about {Math.ceil(xpForMasteryLevel(MAX_MASTERY_LEVEL, curve) / curve.xpPerStudy).toLocaleString()} studies to {MAX_MASTERY_LEVEL}). A blank number reads as the placeholder&apos;s, the balancer&apos;s to set.
              </p>
            </div>

            <div className="space-y-2" data-mastery-steps>
              {rows.map((row, index) => {
                const effect = row.effectId ? effects?.[row.effectId] : null;
                const lines = effect
                  ? rulesLinesOf({ statements: (effect.statements || []).map((st) => scaleStatement(st, row.scale)) }, names)
                  : [];
                return (
                  <div key={index} data-mastery-step={index} className="rounded-lg border border-white/10 bg-black/20 px-3 py-2 space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <label className="flex items-center gap-1 text-[11px]" style={{ color: 'var(--color-text-secondary)' }}>
                        Level
                        <input
                          type="number" min={1} max={MAX_MASTERY_LEVEL} step={1} value={row.level} data-mastery-level
                          onChange={(e) => setStep(index, { ...row, level: e.target.value })}
                          className="w-14" style={{ fontSize: 11, padding: '1px 4px' }}
                        />
                      </label>
                      <select
                        value={row.effectId} data-mastery-effect
                        onChange={(e) => setStep(index, { ...row, effectId: e.target.value })}
                        className="text-xs flex-1 min-w-40"
                      >
                        <option value="">No effect picked</option>
                        {row.effectId && !effect && <option value={row.effectId}>{row.effectId} (missing)</option>}
                        {library.map((e) => <option key={e.id} value={e.id}>{e.name || e.id}</option>)}
                      </select>
                      {effect && scalable(effect) && (
                        <label className="flex items-center gap-1 text-[10px]" style={{ color: 'var(--color-text-muted)' }} title="How strong this step's version is, 1-5; the effect itself is unchanged.">
                          x
                          <input
                            type="number" min={1} max={MAX_SCALE} step={1} value={row.scale}
                            onChange={(e) => setStep(index, { ...row, scale: e.target.value })}
                            className="w-11" style={{ fontSize: 10, padding: '1px 4px' }}
                          />
                        </label>
                      )}
                      {effect ? (
                        <button type="button" onClick={() => openEffect(effect.id)} className="btn-ghost flex items-center gap-1 text-[10px]" style={{ padding: '2px 6px' }} title="Open this effect in the Effect editor">
                          <Pencil size={11} /> Edit effect
                        </button>
                      ) : (
                        <button type="button" data-mastery-new-effect onClick={() => newEffect(index, row)} className="btn-ghost flex items-center gap-1 text-[10px]" style={{ padding: '2px 6px' }} title="Make a new library effect for this step and open it">
                          <Library size={11} /> New effect
                        </button>
                      )}
                      <button type="button" data-mastery-remove onClick={() => removeStep(index)} className="btn-ghost" style={{ padding: '2px 6px' }} title="Remove this step (the effect itself is kept)">
                        <Trash2 size={12} />
                      </button>
                    </div>
                    {lines.map((line, i) => (
                      <p key={i} className="text-[11px] leading-relaxed" style={{ color: 'var(--color-text-secondary)' }}>{line}</p>
                    ))}
                  </div>
                );
              })}
            </div>

            {findings.length > 0 && (
              <ul data-mastery-findings className="text-[11px] list-disc pl-4 space-y-0.5" style={{ color: 'var(--color-warning)' }}>
                {findings.map((f, i) => <li key={i}>{f.charAt(0).toUpperCase() + f.slice(1)}</li>)}
              </ul>
            )}

            <button type="button" data-mastery-add onClick={addStep} className="btn-ghost flex items-center gap-1 text-xs">
              <Plus size={13} /> Add a step
            </button>
          </div>
        )}
      </Section>
    </div>
  );
}
