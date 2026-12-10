import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { paintWorld, tileStandIn, landOf, PAINT, DEFAULT_LOOKS } from '../ui/components/atlas/worldPicture.js';
import {
    MAP_SYMBOLS, MAP_SYMBOL_NAMES, BUILT_IN_LOOKS, mapLookOf, resolveLook, resolveWorldLooks
} from '../config/biomeLook.js';
import { biomeRowOf, BIOME_TERRAIN_DEFAULTS, normaliseBiomeTable, rollBiomeTerrain } from '../config/biomeTerrain.js';
import { normaliseWorldTables } from '../config/worldTablesShape.js';
import { mulberry32 } from '../systems/atlas/seededRandom.js';
import worldJson from '../../data/world.json';

/**
 * ⭐ The world map draws every biome: each biome's row in the biome table may carry its look on the
 * world map (`map`: tones, side, water, symbol, odds), read by the painter for every kit standing on
 * that biome. A biome without one draws exactly as the painter always drew.
 */

/** A fixed fixture world to ring 5: the five kits and an unknown one, scattered. */
const KITS = ['highland', 'woodland', 'plains', 'wetland', 'riverside', 'ashland'];
const fixtureCells = (kits = KITS) => {
    const cells = [];
    for (let q = -5; q <= 5; q++) {
        for (let r = -5; r <= 5; r++) {
            const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
            if (ring > 5) continue;
            cells.push({ q, r, ring, kit: ring === 0 ? undefined : kits[((q * 7 + r * 13) % kits.length + kits.length) % kits.length] });
        }
    }
    return cells;
};
const hashOf = (d) => createHash('sha256').update(Buffer.from(d.buffer, d.byteOffset, d.byteLength)).digest('hex').slice(0, 16);

/**
 * The painter's output with the built-in looks: the tiles' as before kits could name their looks,
 * the ground's as it is painted on past the tiles shown.
 */
const BEFORE = Object.freeze({
    world3: 'ab263fb189cf769e',
    world2: '452866d4a5a7db47',
    tiles: { highland: '1ac68a9e18a5db22', woodland: '5b1f3067af0b7f8e', plains: '9eec61989fc1fa32', wetland: 'febb38cdc5515859', riverside: 'eb9b7346267325a5', hall: '29f8a7057dec9136', ashland: '9eec61989fc1fa32' }
});

/** The looks picked for the four biomes no kit stands on yet (the owner's change pack writes them). */
const PICKED = Object.freeze({
    flower_meadow: { tones: ['#8cb85a', '#7aa64e', '#679343'], side: '#5a4a2c', water: false, symbol: 'flowers', odds: 0.7 },
    cherry_grove: { tones: ['#d7a3b3', '#c892a3', '#b48090'], side: '#6b4a3e', water: false, symbol: 'blossom', odds: 0.6 },
    yellowstone: { tones: ['#c98a4a', '#b87a40', '#a46a37'], side: '#6b4a2c', water: false, symbol: 'pool', odds: 0.4 },
    volcano: { tones: ['#4f4746', '#433c3b', '#373130'], side: '#2a2322', water: false, symbol: 'lava', odds: 0.5 }
});
/** The four picked symbols' pixels as drawn on the pick page (`docs/active/research/world_map_biomes`). */
const PICKED_SYMBOLS_HASH = '67dc60017d4594fd';

describe('the world map draws every biome', () => {
    const realLooks = resolveWorldLooks(normaliseWorldTables(worldJson));

    it('draws today\'s five lands pixel for pixel the same, with no looks given and with the real tables\' looks', () => {
        for (const looks of [undefined, realLooks]) {
            expect(hashOf(paintWorld({ cells: fixtureCells(), rings: 3, looks }).data)).toBe(BEFORE.world3);
            expect(hashOf(paintWorld({ cells: fixtureCells(), rings: 2, looks }).data)).toBe(BEFORE.world2);
            for (const [land, hash] of Object.entries(BEFORE.tiles)) expect(hashOf(tileStandIn(land, looks).data), land).toBe(hash);
        }
    });

    it('the real tables name no look for today\'s five biomes (the four new ones at most their picked looks), and every kit resolves to its built-in one', () => {
        for (const [biome, row] of Object.entries(normaliseWorldTables(worldJson).biomes)) {
            if (PICKED[biome] && row.map !== undefined) expect(row.map, biome).toEqual(PICKED[biome]);
            else expect(row.map, biome).toBeUndefined();
        }
        for (const land of Object.keys(BUILT_IN_LOOKS)) expect(realLooks[land]).toEqual(DEFAULT_LOOKS[land]);
        expect(Object.keys(realLooks).sort()).toEqual(Object.keys(BUILT_IN_LOOKS).sort());
        // The ground dials still read the old paint.
        expect(PAINT.riverside).toEqual({ tones: ['#4a83b0', '#3f76a2', '#356993'], side: '#5d5340', water: true });
        expect(PAINT.highland).toEqual({ tones: ['#8f8778', '#7a7366', '#655f54'], side: '#4d463d' });
    });

    const VOLCANO = { tones: ['#5a4a46', '#4a3c39', '#3a2f2d'], side: '#2a201e', symbol: 'peak', odds: 0.6 };
    const tables = (biomes, kits) => ({ kits, biomes });

    it('a kit on a biome with a look draws in that look, its tile too', () => {
        const looks = resolveWorldLooks(tables({ volcano: { map: VOLCANO } }, [
            { id: 'highland', biome: 'mountain' }, { id: 'ashfield', biome: 'volcano' }
        ]));
        expect(looks.ashfield).toEqual({ tones: VOLCANO.tones, side: VOLCANO.side, water: false, symbol: MAP_SYMBOLS.peak.map(p => [...p]), odds: 0.6 });
        expect(landOf({ ring: 2, kit: 'ashfield' }, looks)).toBe('ashfield');
        expect(landOf({ ring: 2, kit: 'ashfield' })).toBe('plains');
        const cells = fixtureCells(['highland', 'ashfield']);
        const withLook = paintWorld({ cells, rings: 3, looks });
        const without = paintWorld({ cells, rings: 3 });
        expect(Buffer.from(withLook.data).equals(Buffer.from(without.data))).toBe(false);
        // The volcano's dark tone is on the picture; without its look it is not.
        const has = (pic, hex) => {
            const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
            for (let i = 0; i < pic.data.length; i += 4) if (pic.data[i] === r && pic.data[i + 1] === g && pic.data[i + 2] === b) return true;
            return false;
        };
        expect(has(withLook, VOLCANO.tones[0])).toBe(true);
        expect(has(without, VOLCANO.tones[0])).toBe(false);
        expect(hashOf(tileStandIn('ashfield', looks).data)).not.toBe(BEFORE.tiles.plains);
        expect(hashOf(tileStandIn('highland', looks).data)).toBe(BEFORE.tiles.highland);
    });

    it('a biome\'s look recolours its built-in kit; fields left out keep the built-in ones', () => {
        const looks = resolveWorldLooks(tables({ meadow: { map: { tones: ['#cc99aa', '#bb8899', '#aa7788'] } } }, [{ id: 'plains', biome: 'meadow' }]));
        expect(looks.plains.tones).toEqual(['#cc99aa', '#bb8899', '#aa7788']);
        expect(looks.plains.side).toBe(BUILT_IN_LOOKS.plains.side);
        expect(looks.plains.odds).toBe(BUILT_IN_LOOKS.plains.odds);
        expect(looks.plains.symbol).toEqual(MAP_SYMBOLS.rows.map(p => [...p]));
    });

    it('a kit with no look of its own draws its biome\'s built-in one, or the Plains when it has neither', () => {
        const looks = resolveWorldLooks(tables({}, [{ id: 'crags', biome: 'mountain' }, { id: 'orchard', biome: 'cherry_grove' }]));
        expect(looks.crags).toEqual(resolveLook(null, BUILT_IN_LOOKS.highland));
        expect(looks.orchard).toBeUndefined();
        expect(landOf({ ring: 1, kit: 'orchard' }, looks)).toBe('plains');
    });

    it('a look is read field by field: malformed ones are dropped, the odds held to 0 to 1', () => {
        expect(mapLookOf(null)).toBeNull();
        expect(mapLookOf({})).toBeNull();
        expect(mapLookOf({ tones: ['#fff', '#000000', '#111111'], side: 'red', water: 'yes', symbol: 'dragon', odds: 'many' })).toBeNull();
        expect(mapLookOf({ tones: ['#AABBCC', ' #000000', '#111111'], side: '#222222', water: true, symbol: 'reeds', odds: 4 }))
            .toEqual({ tones: ['#aabbcc', '#000000', '#111111'], side: '#222222', water: true, symbol: 'reeds', odds: 1 });
        expect(MAP_SYMBOL_NAMES).toEqual(['tree', 'peak', 'rows', 'reeds', 'ripple', 'flowers', 'blossom', 'pool', 'lava', 'none']);
    });

    it('the picked symbols of the four new biomes are pixel lists the painter can stamp', () => {
        for (const name of ['flowers', 'blossom', 'pool', 'lava']) {
            const pixels = MAP_SYMBOLS[name];
            expect(pixels.length, name).toBeGreaterThan(0);
            for (const [dx, dy, c] of pixels) {
                expect(Number.isInteger(dx) && Number.isInteger(dy) && Math.abs(dx) <= 3 && Math.abs(dy) <= 3, name).toBe(true);
                expect(c, name).toMatch(/^#[0-9a-f]{6}$/);
            }
        }
        expect(hashOf(new Uint8Array(Buffer.from(JSON.stringify(['flowers', 'blossom', 'pool', 'lava'].map(n => MAP_SYMBOLS[n]))))))
            .toBe(PICKED_SYMBOLS_HASH);
        const looks = resolveWorldLooks(tables({ volcano: { map: { ...PICKED.volcano } } }, [{ id: 'ashfield', biome: 'volcano' }]));
        expect(looks.ashfield.symbol).toEqual(MAP_SYMBOLS.lava.map(p => [...p]));
        expect(hashOf(tileStandIn('ashfield', looks).data)).not.toBe(BEFORE.tiles.plains);
    });

    it('the look rides on the biome row and changes nothing a place is made from', () => {
        const row = biomeRowOf({ ...BIOME_TERRAIN_DEFAULTS.volcano, map: VOLCANO }, BIOME_TERRAIN_DEFAULTS.volcano);
        expect(row.map).toEqual(VOLCANO);
        const plain = biomeRowOf(BIOME_TERRAIN_DEFAULTS.volcano);
        expect(plain).not.toHaveProperty('map');
        const { map, ...terrain } = row;
        expect(map).toBeTruthy();
        expect(terrain).toEqual(plain);
        expect(rollBiomeTerrain(row, mulberry32(7))).toEqual(rollBiomeTerrain(plain, mulberry32(7)));
        expect(normaliseBiomeTable({ volcano: { map: VOLCANO } }).biomes.volcano.map).toEqual(VOLCANO);
        expect(biomeRowOf({ map: { odds: 'x' } })).not.toHaveProperty('map');
    });
});
