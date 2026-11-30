import { useEntityStore } from '../../stores/useEntityStore';
import { workspaceWorldFrom } from '../../engine/worldTables';
import {
  BIOMES, BIOME_TERRAIN_DEFAULTS, biomeRowOf, GROUND_LOOKS, GROUND_LOOK_TERRAINS, BIOME_GROUND_LOOKS, groundLooksOf
} from '../../../../src/config/biomeTerrain.js';
import { MAP_SYMBOL_NAMES, BUILT_IN_LOOKS, BUILT_IN_LOOK_OF_BIOME, mapLookOf } from '../../../../src/config/biomeLook.js';
import { NumberBox } from './BiomeTable';

const sectionHead = 'text-[10px] font-black uppercase tracking-wider text-gray-400';
const card = 'rounded-xl border bg-[#1a1a1e] border-white/10 p-4';

const BIOME_NAME = {
  meadow: 'Meadow', flower_meadow: 'Flower meadow', forest: 'Forest', cherry_grove: 'Cherry grove', mountain: 'Mountain',
  yellowstone: 'Yellowstone', volcano: 'Volcano', coast: 'Coast', bog: 'Bog',
};
const SYMBOL_NAME = { tree: 'Trees', peak: 'Peaks', rows: 'Field rows', reeds: 'Reeds', ripple: 'Ripples',
  flowers: 'Flowers', blossom: 'Blossom trees', pool: 'Hot pools', lava: 'Lava cracks', none: 'None' };

/** The look a biome's kits draw with when its row names none: its built-in land's, else the Plains'. */
const builtInLook = (biome) => BUILT_IN_LOOKS[BUILT_IN_LOOK_OF_BIOME[biome]] || BUILT_IN_LOOKS.plains;

const swatch = { width: 28, height: 20, padding: 0, border: '1px solid rgba(255,255,255,.2)', background: 'transparent', cursor: 'pointer' };

/**
 * Each biome's look on the game's world map: its three ground tones, the earth on a tile's side,
 * whether it paints as water, and the small symbol it scatters with how thickly (`src/config/biomeLook.js`).
 * Stored as the biome row's `map`; a row without one draws the built-in look. Drawing only: no place
 * is made differently.
 */
export default function BiomeLookTable() {
  const worldRecord = useEntityStore((s) => s.world);
  const setBiomeRow = useEntityStore((s) => s.setBiomeRow);
  const world = workspaceWorldFrom(worldRecord);
  const editable = !!worldRecord;
  const rowOf = (biome) => biomeRowOf(world?.biomes?.[biome], BIOME_TERRAIN_DEFAULTS[biome]);
  const lookOf = (biome) => ({ ...builtInLook(biome), ...(mapLookOf(world?.biomes?.[biome]?.map) || {}) });
  const write = (biome, patch) => {
    const { tones, side, water, symbol, odds } = { ...lookOf(biome), ...patch };
    setBiomeRow(biome, { ...rowOf(biome), map: { tones: [...tones], side, water, symbol, odds } });
  };
  const reset = (biome) => {
    const row = { ...rowOf(biome) };
    delete row.map;
    setBiomeRow(biome, row);
  };

  return (
    <section className={`${card} space-y-2`} aria-label="Biome map look">
      <h3 className={sectionHead}>Biome map look</h3>
      <p className="text-[10px] text-gray-500">
        How each biome is painted on the game&apos;s world map: three ground tones (light, middle, dark), the earth on a tile&apos;s
        side, whether it paints as water (with sand on its shores), and the small symbol it scatters with how often a spot holds one.
        A biome you have not set draws its built-in look (a biome without one draws as the Plains). Drawing only: no place is made
        differently.
      </p>
      {!editable && (
        <p className="text-[11px]" style={{ color: 'var(--color-warning)' }}>
          This workspace holds no world tables, so the table shows the built-in looks and cannot be edited here.
        </p>
      )}
      <table className="w-full text-[11px]" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="text-left text-gray-400">
            <th style={{ padding: '4px 6px', width: 120 }}>Biome</th>
            <th style={{ padding: '4px 6px' }}>Ground tones</th>
            <th style={{ padding: '4px 6px' }}>Tile side</th>
            <th style={{ padding: '4px 6px' }}>Water</th>
            <th style={{ padding: '4px 6px' }}>Symbol</th>
            <th style={{ padding: '4px 6px' }}>Symbols, %</th>
            <th style={{ padding: '4px 6px' }} />
          </tr>
        </thead>
        <tbody>
          {BIOMES.map((biome) => {
            const look = lookOf(biome);
            const own = !!mapLookOf(world?.biomes?.[biome]?.map);
            const name = BIOME_NAME[biome] || biome;
            return (
              <tr key={biome} data-biome-look={biome} style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
                <td style={{ padding: '4px 6px' }} className="font-bold">
                  {name}
                  {!own && <span className="ml-1 font-normal text-gray-500">built-in</span>}
                </td>
                <td style={{ padding: '4px 6px' }}>
                  <span className="flex items-center gap-1">
                    {look.tones.map((tone, i) => (
                      <input key={i} type="color" value={tone} disabled={!editable} style={swatch}
                        aria-label={`${name} ground tone ${i + 1}`}
                        onChange={(e) => write(biome, { tones: look.tones.map((t, j) => (j === i ? e.target.value : t)) })} />
                    ))}
                  </span>
                </td>
                <td style={{ padding: '4px 6px' }}>
                  <input type="color" value={look.side} disabled={!editable} style={swatch} aria-label={`${name} tile side`}
                    onChange={(e) => write(biome, { side: e.target.value })} />
                </td>
                <td style={{ padding: '4px 6px' }}>
                  <input type="checkbox" checked={!!look.water} disabled={!editable} aria-label={`${name} paints as water`}
                    onChange={(e) => write(biome, { water: e.target.checked })} />
                </td>
                <td style={{ padding: '4px 6px' }}>
                  <select value={look.symbol} disabled={!editable} aria-label={`${name} symbol`} style={{ fontSize: 11, padding: '1px 4px' }}
                    onChange={(e) => write(biome, { symbol: e.target.value })}>
                    {MAP_SYMBOL_NAMES.map((s) => <option key={s} value={s}>{SYMBOL_NAME[s] || s}</option>)}
                  </select>
                </td>
                <td style={{ padding: '4px 6px' }}>
                  <NumberBox key={`odds${look.odds}`} value={Math.round(look.odds * 100)} min={0} max={100} step={1}
                    label={`${name} symbols, percent of spots`} disabled={!editable}
                    onCommit={(v) => write(biome, { odds: v / 100 })} />
                </td>
                <td style={{ padding: '4px 6px' }}>
                  {editable && own && (
                    <button type="button" className="text-gray-400" onClick={() => reset(biome)} title={`Draw ${name} with its built-in look`}
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 11 }}>
                      Built-in
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

const TERRAIN_NAME = { grass: 'Grass', stone: 'Stone', water: 'Water' };

/**
 * Each biome's looks on a playmat: the look its Grass, its Stone and its Water are drawn in
 * (`src/config/biomeTerrain.js` `looks`). A look left at the built-in one is not stored, so the
 * biome follows the built-in look when new art replaces it. Drawing only: no place is made
 * differently, and every place of the biome redraws in the new look.
 */
export function BiomeGroundLooks() {
  const worldRecord = useEntityStore((s) => s.world);
  const setBiomeRow = useEntityStore((s) => s.setBiomeRow);
  const world = workspaceWorldFrom(worldRecord);
  const editable = !!worldRecord;
  const rowOf = (biome) => biomeRowOf(world?.biomes?.[biome], BIOME_TERRAIN_DEFAULTS[biome]);
  // Read at change time: a change may come before this card's last drawing (TESTING.md, "A click can beat React's effects").
  const write = (biome, terrain, id) => {
    const current = workspaceWorldFrom(useEntityStore.getState().world);
    const row = { ...biomeRowOf(current?.biomes?.[biome], BIOME_TERRAIN_DEFAULTS[biome]) };
    const looks = { ...(row.looks || {}) };
    if (id === BIOME_GROUND_LOOKS[biome]?.[terrain]) delete looks[terrain];
    else looks[terrain] = id;
    if (Object.keys(looks).length) row.looks = looks;
    else delete row.looks;
    setBiomeRow(biome, row);
  };
  const reset = (biome) => {
    const row = { ...rowOf(biome) };
    delete row.looks;
    setBiomeRow(biome, row);
  };

  return (
    <section className={`${card} space-y-2`} aria-label="Biome playmat look">
      <h3 className={sectionHead}>Biome playmat look</h3>
      <p className="text-[10px] text-gray-500">
        The look each biome&apos;s three terrains are drawn in on a place&apos;s playmat: its Grass, its Stone (the
        mountain&apos;s rocky ground, the coast&apos;s sand) and its Water (the water it brings: the coast&apos;s sea, Yellowstone&apos;s
        springs, every other biome&apos;s lakes and rivers). A look you have not set is the built-in one. Drawing only: no place is made
        differently, and every place of that biome redraws in the new look.
      </p>
      {!editable && (
        <p className="text-[11px]" style={{ color: 'var(--color-warning)' }}>
          This workspace holds no world tables, so the table shows the built-in looks and cannot be edited here.
        </p>
      )}
      <table className="w-full text-[11px]" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="text-left text-gray-400">
            <th style={{ padding: '4px 6px', width: 120 }}>Biome</th>
            {GROUND_LOOK_TERRAINS.map((t) => <th key={t} style={{ padding: '4px 6px' }}>{TERRAIN_NAME[t]}</th>)}
            <th style={{ padding: '4px 6px' }} />
          </tr>
        </thead>
        <tbody>
          {BIOMES.map((biome) => {
            const shown = groundLooksOf(world?.biomes, biome);
            const own = rowOf(biome).looks || {};
            const name = BIOME_NAME[biome] || biome;
            return (
              <tr key={biome} data-biome-ground={biome} style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
                <td style={{ padding: '4px 6px' }} className="font-bold">{name}</td>
                {GROUND_LOOK_TERRAINS.map((terrain) => (
                  <td key={terrain} style={{ padding: '4px 6px' }}>
                    <select value={shown[terrain] || ''} disabled={!editable} style={{ fontSize: 11, padding: '1px 4px' }}
                      aria-label={`${name} ${TERRAIN_NAME[terrain]} look`} data-ground-look={terrain}
                      onChange={(e) => write(biome, terrain, e.target.value)}>
                      {Object.entries(GROUND_LOOKS[terrain]).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                    </select>
                    {!own[terrain] && <span className="ml-1 text-gray-500">built-in</span>}
                  </td>
                ))}
                <td style={{ padding: '4px 6px' }}>
                  {editable && Object.keys(own).length > 0 && (
                    <button type="button" className="text-gray-400" onClick={() => reset(biome)} title={`Draw ${name}'s playmat in its built-in looks`}
                      style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 11 }}>
                      Built-in
                    </button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
