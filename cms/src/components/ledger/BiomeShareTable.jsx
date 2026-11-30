import { useEntityStore } from '../../stores/useEntityStore';
import { workspaceWorldFrom } from '../../engine/worldTables';
import { BIOMES, BIOME_TERRAIN_DEFAULTS, SHARE_TERRAINS, biomeRowOf } from '../../../../src/config/biomeTerrain.js';
import { FLOOR, WATER_CAP } from '../../../../src/config/groundRecipe.js';
import { RangeBoxes } from './BiomeTable';

const sectionHead = 'text-[10px] font-black uppercase tracking-wider text-gray-400';
const card = 'rounded-xl border bg-[#1a1a1e] border-white/10 p-4';

const BIOME_NAME = {
  meadow: 'Meadow', flower_meadow: 'Flower meadow', forest: 'Forest', cherry_grove: 'Cherry grove', mountain: 'Mountain',
  yellowstone: 'Yellowstone', volcano: 'Volcano', coast: 'Coast', bog: 'Bog',
};
const TERRAIN_NAME = { grass: 'Grass', stone: 'Stone', water: 'Water' };
const LEAST = Math.round(FLOOR * 100);
const MOST = { grass: 100, stone: 100, water: Math.round(WATER_CAP * 100) };

const percentOf = (share) => Math.round(share * 1000) / 10;

/** Whether a row's three ranges can add up to the whole mat. */
function fits(shares) {
  const least = SHARE_TERRAINS.reduce((n, t) => n + shares[t][0], 0);
  const most = SHARE_TERRAINS.reduce((n, t) => n + shares[t][1], 0);
  return least <= 1 + 1e-9 && most >= 1 - 1e-9;
}

/**
 * Each biome's ground shares: the range of the mat its Grass, Stone and Water take on every new place, each place
 * rolling its own shares within them from its seed (`src/config/biomeTerrain.js` `shares`, made by
 * `src/systems/atlas/GroundMaker.js`). Stored as the biome row's `shares`, in shares of the mat; a row without one
 * takes the built-in ranges. Edits reach the game with Sync and change only places settled after it.
 */
export default function BiomeShareTable() {
  const worldRecord = useEntityStore((s) => s.world);
  const setBiomeRow = useEntityStore((s) => s.setBiomeRow);
  const world = workspaceWorldFrom(worldRecord);
  const editable = !!worldRecord;
  const rowOf = (biome) => biomeRowOf(world?.biomes?.[biome], BIOME_TERRAIN_DEFAULTS[biome]);
  const write = (biome, terrain, range) => {
    const row = rowOf(biome);
    setBiomeRow(biome, { ...row, shares: { ...row.shares, [terrain]: range } });
  };

  return (
    <section className={`${card} space-y-2`} aria-label="Biome ground shares">
      <h3 className={sectionHead}>Biome ground shares</h3>
      <p className="text-[10px] text-gray-500">
        How much of a new place&apos;s mat each terrain takes, in percent: each place rolls its own shares inside these ranges from
        its seed, the biome&apos;s standing-out terrains first and the last taking what is left. Every place keeps at least {LEAST} % of
        each terrain and at most {MOST.water} % water. A wild place&apos;s odd layout is made from the table below instead and may break
        these. A change reaches places settled after the next Sync; places already settled keep their ground.
      </p>
      {!editable && (
        <p className="text-[11px]" style={{ color: 'var(--color-warning)' }}>
          This workspace holds no world tables, so the table shows the game&apos;s built-in ranges and cannot be edited here.
        </p>
      )}
      <table className="w-full text-[11px]" style={{ borderCollapse: 'collapse' }}>
        <thead>
          <tr className="text-left text-gray-400">
            <th style={{ padding: '4px 6px', width: 120 }}>Biome</th>
            {SHARE_TERRAINS.map((t) => <th key={t} style={{ padding: '4px 6px', width: 150 }}>{TERRAIN_NAME[t]}, % of the mat</th>)}
            <th style={{ padding: '4px 6px' }} />
          </tr>
        </thead>
        <tbody>
          {BIOMES.map((biome) => {
            const row = rowOf(biome);
            return (
              <tr key={biome} data-share-row={biome} style={{ borderTop: '1px solid var(--color-border-subtle)' }}>
                <td style={{ padding: '4px 6px' }} className="font-bold">{BIOME_NAME[biome] || biome}</td>
                {SHARE_TERRAINS.map((t) => (
                  <td key={t} style={{ padding: '4px 6px' }}>
                    <RangeBoxes range={row.shares[t]} min={LEAST} max={MOST[t]} step={1} label={`${BIOME_NAME[biome] || biome} ${TERRAIN_NAME[t]}`}
                      disabled={!editable} toShown={percentOf} fromShown={(v) => v / 100} onChange={(range) => write(biome, t, range)} />
                  </td>
                ))}
                <td style={{ padding: '4px 6px' }} data-share-warning={fits(row.shares) ? undefined : biome}>
                  {!fits(row.shares) && (
                    <span style={{ color: 'var(--color-warning)' }}>These cannot add up to 100 %: the last rolled takes what is left, outside its range.</span>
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
