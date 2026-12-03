import { FishingHook } from 'lucide-react';
import { spotOf, RETIRED_SPOT_FIELDS } from '../../../../src/config/registries/fishingSpots.js';
import { BIOMES } from '../../../../src/config/biomeTerrain.js';
import { Section, Field } from '../shared/EditorLayout';

/**
 * A fishing spot kind (`spot: { biomes, everyMinutes, most, stayMinutes }`): a Token that arrives on
 * the mat's water by itself (any water: the sea, a lake, a river or a spring alike), stays its time,
 * worked or not, and leaves. The game's reader is `src/config/registries/fishingSpots.js`; the engine
 * is `src/systems/board/FishingSpots.js`. A spot still carrying the retired `water` list is shown
 * as such; Recalculate removes it (`writeBack.js`). One still carrying a retired chance to move on or
 * unworked time is shown as such too, and setting its stay drops them.
 *
 * Written only while ticked: unticking drops the key, so every other Token's record stays
 * byte-identical. Ticking it on a Token that stands nowhere yet also ticks Water in Stands on, since
 * a spot can only land on water.
 */

const NEW_SPOT = Object.freeze({ everyMinutes: 10, most: 3, stayMinutes: 20 });

const biomeLabel = (id) => id.split('_').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

/** A chip row's next list: `id` toggled, kept in `order`. */
const toggled = (list, id, order) => {
  const now = Array.isArray(list) ? list : [];
  const next = now.includes(id) ? now.filter((x) => x !== id) : [...now, id];
  return order.filter((x) => next.includes(x));
};

function Chip({ on, onClick, children, ...rest }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={`px-2 py-0.5 rounded-md text-[11px] border transition-colors ${on
        ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200'
        : 'bg-white/5 border-white/10 text-gray-400 hover:text-gray-200'}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export default function FishingSpotBlock({ token, onPatch }) {
  const raw = token?.spot && typeof token.spot === 'object' ? token.spot : null;
  const spot = raw ? spotOf(token) : null;

  const setSpot = (patch) => onPatch({ spot: { ...raw, ...patch } });
  const number = (key) => (e) => setSpot({ [key]: Math.max(0, Number(e.target.value) || 0) });
  const retired = raw ? RETIRED_SPOT_FIELDS.filter((key) => raw[key] !== undefined) : [];
  const setStay = (e) => {
    const next = { ...raw, stayMinutes: Math.max(0, Number(e.target.value) || 0) };
    for (const key of RETIRED_SPOT_FIELDS) delete next[key];
    onPatch({ spot: next });
  };

  const turnOn = () => {
    const patch = { spot: { ...NEW_SPOT } };
    if (!(token.standsOn || []).length) patch.standsOn = ['water'];
    onPatch(patch);
  };

  return (
    <Section title="Fishing spot" icon={<FishingHook size={14} />}>
      <div data-field="fishing-spot" className="space-y-3">
        <label className="flex items-center gap-2 cursor-pointer select-none">
          <input
            type="checkbox"
            aria-label="A fishing spot"
            data-spot-on
            checked={!!raw}
            onChange={(e) => (e.target.checked ? turnOn() : onPatch({ spot: undefined }))}
            className="rounded border-white/10 text-emerald-500 cursor-pointer"
          />
          <span className="text-xs text-gray-300">A fishing spot: arrives on the water by itself and leaves again</span>
        </label>

        {raw && (
          <>
            {raw.water !== undefined && (
              <p data-spot-retired-water className="text-[10px] text-amber-300/80">
                It still names water kinds, which no longer narrow anything: all water is water. Recalculate removes them.
              </p>
            )}
            <div title="The Regions it arrives in, by biome. None ticked: any Region.">
              <span className="text-xs text-gray-300">In</span>
              <div className="flex flex-wrap gap-1 mt-1">
                {BIOMES.map((b) => (
                  <Chip key={b} data-spot-biome={b} on={(raw.biomes || []).includes(b)} onClick={() => setSpot({ biomes: toggled(raw.biomes, b, BIOMES) })}>
                    {biomeLabel(b)}
                  </Chip>
                ))}
                {!(raw.biomes || []).length && <span className="text-[10px] ml-1 text-gray-500">any Region</span>}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Arrives about every (minutes)">
                <input type="number" min={0} step={0.5} aria-label="Arrives about every" data-spot-every value={raw.everyMinutes ?? 0} onChange={number('everyMinutes')} className="w-full" />
              </Field>
              <Field label="Most at once on a mat">
                <input type="number" min={0} step={1} aria-label="Most at once" data-spot-most value={raw.most ?? 0} onChange={number('most')} className="w-full" />
              </Field>
              <Field label="Stays (minutes)">
                <input type="number" min={0} step={1} aria-label="Stays" data-spot-stay value={raw.stayMinutes ?? (spot ? spot.stayMs / 60000 : 0)} onChange={setStay} className="w-full" />
              </Field>
            </div>
            {retired.length > 0 && (
              <p data-spot-retired className="text-[10px] text-amber-300/80">
                It still carries a retired chance to move on after a catch or an unworked time; the game no longer moves a spot on after a catch, and reads the unworked time as its stay until one is set. Setting its stay drops them.
              </p>
            )}
            <p data-spot-summary className="text-[10px] text-gray-500 leading-relaxed">
              {spot?.everyMs > 0 && spot.most > 0
                ? <>One arrives on the water every {raw.everyMinutes} minutes or so (each wait drawn from half to one and a half of it), up to {spot.most} on a mat at once.</>
                : <>It never arrives by itself: give it a rate and a most of at least 1 (an event can still land it).</>}
              {' '}{spot?.stayMs > 0
                ? <>It stays {spot.stayMs / 60000} minutes once it lands, worked or not, then leaves.</>
                : <>It never leaves by itself: give it a stay of 1 minute or more.</>}
              {' '}It never counts toward the Token cap. Its catch is its catch pools: a pool can name the biomes it holds for.
            </p>
          </>
        )}
      </div>
    </Section>
  );
}
