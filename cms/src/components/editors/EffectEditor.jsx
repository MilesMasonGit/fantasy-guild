import { Sparkles, ScrollText, Library, Boxes, Flame } from 'lucide-react';
import { useEntityStore } from '../../stores/useEntityStore';
import { Header, Section, Field, Empty } from '../shared/EditorLayout';
import { StatementList } from './Statements';
import { rulesLinesOf, effectRefsOf, hasWorkingStatements, statusBlockOf, MAX_STATUS_STACKS, VENOM_EFFECT_ID, SKILLS, isEnemyDef } from '../../utils/constants';
import { perkUsersOf } from '../../engine/skillPerks';
import { masteryUsersOf } from '../../engine/masteryLadder';

/**
 * The Effect editor: one named entry in the effect library.
 * ⚠️ The name is a title, never a description: there is deliberately no free-text description field, because an override lets a description drift from behaviour. The generated sentences under the name are the only description.
 * ⚠️ Editing an entry changes every bearer using it, so the used-by panel sits above the rules.
 */
export default function EffectEditor() {
  const activeId = useEntityStore((s) => s.activeEntityId);
  const effect = useEntityStore((s) => s.effects[activeId]);
  const tokens = useEntityStore((s) => s.tokens);
  const items = useEntityStore((s) => s.items);
  const skillPerks = useEntityStore((s) => s.skillPerks);
  const masteryLadder = useEntityStore((s) => s.masteryLadder);
  const updateEffect = useEntityStore((s) => s.updateEffect);
  const deleteEffect = useEntityStore((s) => s.deleteEffect);
  const setEffectStatements = useEntityStore((s) => s.setEffectStatements);
  const setActiveEntity = useEntityStore((s) => s.setActiveEntity);

  if (!effect) return <Empty text="Select an effect from the sidebar" />;

  const users = Object.values(tokens)
    .map((t) => ({ token: t, ref: effectRefsOf(t).find((r) => r.effectId === effect.id) }))
    .filter((u) => u.ref);

  const perkUsers = perkUsersOf(effect.id, skillPerks, (id) => SKILLS.find((s) => s.id === id)?.name || id);
  /** Steps of the Mastery Ladder: its rules reach every Token of a kind at that level. */
  const masteryUsers = masteryUsersOf(effect.id, masteryLadder);

  /** Enemies that carry it as a kind (`enemy.kinds`): it moves their own numbers in every fight. */
  const kindUsers = Object.values(tokens).filter((t) => Array.isArray(t?.enemy?.kinds) && t.enemy.kinds.includes(effect.id));

  const itemUsed = Object.values(items).some((i) => effectRefsOf(i).some((r) => r.effectId === effect.id));

  /** ⚠️ A library entry can be shared by Tokens and items: it reads as the hero's only when no Token uses it, and something a hero carries does. */
  const carried = users.length === 0 && (perkUsers.length > 0 || itemUsed);
  /** Held by enemies alone: an enemy's rules fire on every swing and hit, so no every-Nth count is offered. */
  const enemyHeld = (users.length > 0 || kindUsers.length > 0) && users.every((u) => isEnemyDef(u.token)) && !itemUsed && perkUsers.length === 0;

  const names = {
    carried,
    token: (id) => tokens[id]?.name || id,
    item: (id) => items[id]?.name || id,
  };

  const lines = rulesLinesOf(effect, names);
  const backed = hasWorkingStatements(effect);
  const status = statusBlockOf(effect);
  const setStatus = (patch) => updateEffect(effect.id, { status: { ...(status || { stacks: 1, ticks: 0 }), ...patch } });

  return (
    <div className="space-y-5">
      <Header
        name={effect.name}
        id={effect.id}
        onDelete={() => deleteEffect(effect.id)}
      />

      <Section title="Identity" icon={<Sparkles size={14} />}>
        <Field label="Name">
          <input
            value={effect.name || ''}
            onChange={(e) => updateEffect(effect.id, { name: e.target.value })}
            className="input w-full"
          />
          <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
            This is the title the player sees when the effect fires, and the name
            you pick it by. It never replaces the rules text below — a name can be
            evocative because the sentences always say what actually happens.
          </p>
        </Field>
      </Section>

      <Section title="Used by" icon={<Library size={14} />}>
        {kindUsers.length > 0 && (
          <p data-kind-users className="text-[11px] text-gray-400 leading-relaxed mb-2">
            A kind of: {kindUsers.map((t) => (
              <button key={t.id} type="button" className="hover:underline mr-1.5" onClick={() => setActiveEntity(t.id, 'token')}>{t.name || t.id}</button>
            ))}
            (an enemy always carries it: its numbers add to the enemy&rsquo;s own in every fight).
          </p>
        )}
        {perkUsers.length > 0 && (
          <p data-perk-users className="text-[11px] text-gray-400 leading-relaxed mb-2">
            A milestone perk: {perkUsers.map((u) => u.name).join(', ')} (the Skill Perks page).
          </p>
        )}
        {masteryUsers.length > 0 && (
          <p data-mastery-users className="text-[11px] text-gray-400 leading-relaxed mb-2">
            A mastery step: {masteryUsers.map((u) => u.name).join(', ')} (the Mastery Ladder page): on every Token of a kind at that level.
          </p>
        )}
        {users.length === 0 ? (perkUsers.length > 0 || kindUsers.length > 0 || masteryUsers.length > 0 ? null : (
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Nothing uses this effect yet. Not a problem if you are still building
            what it is for — add it from a Token&rsquo;s Rules section.
          </p>
        )) : (
          <>
            <p className="text-[11px] text-gray-400 leading-relaxed mb-2">
              {users.length === 1
                ? 'One Token uses this effect.'
                : `${users.length} Tokens use this effect — editing the rules below changes all of them.`}
            </p>
            {users.length > 0 && (itemUsed || perkUsers.length > 0) && (
              <p data-reach-ignored className="text-[11px] text-gray-500 leading-relaxed mb-2">
                Items and perks using this effect ignore its reach; only Tokens use it.
              </p>
            )}
            <div className="flex flex-wrap gap-1.5">
              {users.map(({ token: t, ref }) => (
                <button
                  key={t.id}
                  onClick={() => setActiveEntity(t.id, 'token')}
                  className="btn-ghost flex items-center gap-1 text-[11px]"
                  style={{ padding: '3px 8px' }}
                  title={ref.scale > 1 ? `Carries this at scale ${ref.scale}` : undefined}
                >
                  <Boxes size={11} /> {t.name}
                  {/* Bearers may carry their own strength, so the list shows which. */}
                  {ref.scale > 1 && (
                    <span style={{ color: 'var(--color-accent-hover)' }}>x{ref.scale}</span>
                  )}
                </button>
              ))}
            </div>
          </>
        )}
      </Section>

      {/* A status is an ordinary effect with a lifetime of its own: it lands only in a fight, stacks
          up to a cap, and ends with the fight or after its ticks. */}
      <Section title="Status" icon={<Flame size={14} />}>
        <label className="flex items-center gap-2 text-[11px] text-gray-300 cursor-pointer">
          <input
            type="checkbox"
            data-field="status-on"
            checked={!!status}
            onChange={(e) => updateEffect(effect.id, { status: e.target.checked ? { stacks: 1, ticks: 0 } : undefined })}
          />
          This effect is a status, like Venom or Burn
        </label>
        <p className="text-[10px] text-gray-600 mt-1.5 leading-relaxed">
          A status lands only on a fighter in a fight and always ends with the fight. Each landing
          adds a stack, and its rules count once per stack. Put what it does each tick in an
          &ldquo;On Tick&rdquo; rule (a tick is 3 seconds), and anything it changes while carried
          (Burn&rsquo;s half healing from food) in a Provides rule.
        </p>
        {status && (
          <div className="grid grid-cols-2 gap-3 mt-3">
            <Field label="Stacks up to">
              <input
                type="number" min={1} max={MAX_STATUS_STACKS}
                data-field="status-stacks"
                value={status.stacks}
                onChange={(e) => setStatus({ stacks: Number(e.target.value) || 1 })}
                className="input w-full"
              />
              <p className="text-[10px] text-gray-600 mt-1" data-field="status-stack-limit">1 does not stack: landing again renews it. At most {MAX_STATUS_STACKS}, the game&rsquo;s limit for every status.</p>
            </Field>
            <Field label="Lasts (ticks)">
              <input
                type="number" min={0}
                data-field="status-ticks"
                value={status.ticks}
                onChange={(e) => setStatus({ ticks: Math.max(0, Number(e.target.value) || 0) })}
                className="input w-full"
              />
              <p className="text-[10px] text-gray-600 mt-1">0 lasts the whole fight.</p>
            </Field>
          </div>
        )}
        {effect.id === VENOM_EFFECT_ID && (
          <p className="text-[10px] mt-2 leading-relaxed" style={{ color: 'var(--color-warning)' }}>
            The game knows Venom by its id ({VENOM_EFFECT_ID}): its ticks deal Poison damage, which Poison resistance cuts. Keep the id as it is.
          </p>
        )}
      </Section>

      <Section title="Rules" icon={<Sparkles size={14} />}>
        <StatementList
          statements={effect.statements || []}
          onChange={(next) => setEffectStatements(effect.id, next)}
          carried={carried}
          onToken={users.length > 0}
          enemyHeld={enemyHeld}
        />
      </Section>

      <Section title="Rules Text" icon={<ScrollText size={14} />}>
        <div
          className="rounded-lg p-3 space-y-1"
          style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(255,255,255,0.07)' }}
        >
          {!backed ? (
            <p className="text-[11px] italic" style={{ color: 'var(--color-warning)' }}>
              A name with nothing behind it. Every bearer referencing this gets no
              rule at all — give it a statement above, or delete it.
            </p>
          ) : (
            lines.map((line, i) => (
              <p key={i} className="text-[11px] text-gray-400 leading-relaxed">{line}</p>
            ))
          )}
        </div>
      </Section>
    </div>
  );
}
