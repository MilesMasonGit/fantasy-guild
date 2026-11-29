// each biome's look on the world map's painted world: its three tones, its earth, whether it is water, its symbol and how thick it lies (pure, import-free: the CMS reads it too)

/**
 * A biome's map look is the `map` field of its row in the biome table (`data/world.json`
 * `biomes.<biome>.map`, authored on the CMS's World page, the Biome map look card):
 *
 *     map: { tones: ['#aeaa5c', '#9b984f', '#878544'],  // light, middle and dark ground, as #rrggbb
 *            side: '#6b5a33',                          // the earth on a board tile's side
 *            water: false,                             // painted as water (sand on its shores), as the Riverside
 *            symbol: 'rows',                           // the small pixel symbol it scatters (MAP_SYMBOLS)
 *            odds: 0.35 }                              // how often a symbol spot holds one, 0 to 1
 *
 * Every field may be left out: a missing or malformed one is taken from the built-in look of the
 * kit (or, for a kit without one, of the kit's biome), and from the Plains past that. A biome with
 * no `map` at all draws exactly as before the field existed.
 *
 * ⚠️ Drawing only: nothing that makes or runs a world reads this field.
 */

/** The small pixel symbols a land may scatter, as art pixels around a point: `[dx, dy, '#rrggbb']`. */
export const MAP_SYMBOLS = Object.freeze({
    tree: Object.freeze([[0, 2, '#4a3220'], [0, 3, '#4a3220'],
        ...[[-1, -2], [0, -2], [1, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]]
            .map(([x, y]) => [x, y, '#2b5427']),
        ...[[-1, -2], [-1, -1], [0, -2], [-2, -1]].map(([x, y]) => [x, y, '#6c9c4c'])]),
    peak: Object.freeze((() => {
        const out = [];
        for (let h = 0; h < 6; h++) for (let w = -h; w <= h; w++) out.push([w, h - 5, w < 0 ? '#b3ab9b' : '#4a453c']);
        out.push([0, -5, '#ecebe6'], [-1, -4, '#ecebe6'], [0, -4, '#d5d3cc']);
        return out;
    })()),
    rows: Object.freeze([...[-3, -2, -1, 0, 1, 2, 3].map(w => [w, 0, '#c6c072']), ...[-3, -2, -1, 0, 1, 2, 3].map(w => [w, 2, '#6f6d38'])]),
    reeds: Object.freeze([[0, 0, '#a7bf6c'], [0, -1, '#a7bf6c'], [2, 0, '#a7bf6c'], [2, -2, '#a7bf6c'], [2, -1, '#a7bf6c'],
        [-2, 1, '#2f5560'], [-1, 1, '#2f5560'], [3, 1, '#2f5560']]),
    ripple: Object.freeze([[-1, 0, '#9cc8e4'], [0, -1, '#9cc8e4'], [1, 0, '#9cc8e4']]),
    flowers: Object.freeze([[0, 1, '#4f7a34'], [-2, 2, '#4f7a34'], [2, 2, '#4f7a34'], [0, 0, '#f2a7c3'], [1, -1, '#f2a7c3'],
        [-2, 1, '#f4d35e'], [2, 1, '#f4f1e8']]),
    blossom: Object.freeze([[0, 2, '#4a3220'], [0, 3, '#4a3220'],
        ...[[-1, -2], [0, -2], [1, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]]
            .map(([x, y]) => [x, y, '#a9436a']),
        ...[[-1, -2], [-1, -1], [0, -2], [-2, -1]].map(([x, y]) => [x, y, '#f0b3c6'])]),
    pool: Object.freeze([...[[-1, -1], [0, -1], [1, -1], [-2, 0], [2, 0], [-1, 1], [0, 1], [1, 1]].map(([x, y]) => [x, y, '#f0d070']),
        [-1, 0, '#3f9fc0'], [0, 0, '#3f9fc0'], [1, 0, '#3f9fc0'], [-1, 0, '#9fd8e4']]),
    lava: Object.freeze([...[[-3, 0], [-2, 0], [-1, 1], [1, 0], [2, 0], [3, -1]].map(([x, y]) => [x, y, '#d9481c']),
        [0, 1, '#ffb347'], [-1, 0, '#2a2120'], [2, -1, '#2a2120']]),
    none: Object.freeze([])
});
export const MAP_SYMBOL_NAMES = Object.freeze(Object.keys(MAP_SYMBOLS));

const look = (tones, side, symbol, odds, water = false) => Object.freeze({ tones: Object.freeze(tones), side, water, symbol, odds });

/** The looks the painter has always drawn, by kit (the Hall's cell is `hall`). */
export const BUILT_IN_LOOKS = Object.freeze({
    highland: look(['#8f8778', '#7a7366', '#655f54'], '#4d463d', 'peak', 0.45),
    woodland: look(['#55803f', '#47703a', '#3a5f31'], '#4a3a24', 'tree', 0.8),
    plains: look(['#aeaa5c', '#9b984f', '#878544'], '#6b5a33', 'rows', 0.35),
    wetland: look(['#5d8264', '#4e7258', '#41624b'], '#3f4a36', 'reeds', 0.4),
    riverside: look(['#4a83b0', '#3f76a2', '#356993'], '#5d5340', 'ripple', 0.35, true),
    hall: look(['#a8865a', '#987750', '#876946'], '#5a4028', 'none', 0)
});

/** For a kit without a built-in look of its own, the built-in look of its biome. */
export const BUILT_IN_LOOK_OF_BIOME = Object.freeze({
    mountain: 'highland', forest: 'woodland', meadow: 'plains', bog: 'wetland', coast: 'riverside'
});

const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const HEX = /^#[0-9a-f]{6}$/i;
const colour = (v) => (typeof v === 'string' && HEX.test(v.trim()) ? v.trim().toLowerCase() : null);

/**
 * An authored map look with only its well-formed fields, or null when it has none: the rest is
 * taken from the look under it ({@link resolveLook}).
 */
export function mapLookOf(raw) {
    if (!isObject(raw)) return null;
    const out = {};
    if (Array.isArray(raw.tones) && raw.tones.length === 3 && raw.tones.every(colour)) out.tones = raw.tones.map(colour);
    if (colour(raw.side)) out.side = colour(raw.side);
    if (typeof raw.water === 'boolean') out.water = raw.water;
    if (typeof raw.symbol === 'string' && MAP_SYMBOL_NAMES.includes(raw.symbol)) out.symbol = raw.symbol;
    if (typeof raw.odds === 'number' && Number.isFinite(raw.odds)) out.odds = Math.min(1, Math.max(0, raw.odds));
    return Object.keys(out).length ? out : null;
}

/**
 * A whole look for the painter: `authored` over `base` over the Plains, the symbol given as its
 * pixels (`[dx, dy, '#rrggbb']`). Plain arrays and values only, so it crosses to the painter's worker.
 */
export function resolveLook(authored, base = BUILT_IN_LOOKS.plains) {
    const merged = { ...BUILT_IN_LOOKS.plains, ...(base || {}), ...(mapLookOf(authored) || {}) };
    return {
        tones: [...merged.tones],
        side: merged.side,
        water: !!merged.water,
        symbol: (MAP_SYMBOLS[merged.symbol] || MAP_SYMBOLS.none).map(p => [...p]),
        odds: merged.odds
    };
}

/**
 * The look of every land the world map can paint, by land (a kit's id; the Hall's cell `hall`):
 * the built-in six, then each kit of the tables with its biome's authored look over the kit's
 * built-in one (or its biome's). A kit with neither is left out, and the painter draws it as the
 * Plains, as it always has.
 *
 * @param {object|null} tables normalised world tables (`worldTablesShape.normaliseWorldTables`)
 * @returns {Record<string, {tones: string[], side: string, water: boolean, symbol: Array, odds: number}>}
 */
export function resolveWorldLooks(tables) {
    const out = {};
    for (const [land, built] of Object.entries(BUILT_IN_LOOKS)) out[land] = resolveLook(null, built);
    for (const kit of Array.isArray(tables?.kits) ? tables.kits : []) {
        if (!isObject(kit) || typeof kit.id !== 'string' || !kit.id || kit.id === 'hall') continue;
        const authored = mapLookOf(tables?.biomes?.[kit.biome]?.map);
        const base = BUILT_IN_LOOKS[kit.id] || BUILT_IN_LOOKS[BUILT_IN_LOOK_OF_BIOME[kit.biome]] || null;
        if (!authored && !base) continue;
        out[kit.id] = resolveLook(authored, base);
    }
    return out;
}
