// node make_built_picked.mjs <change pack or world tables .json>
// Proof of the built pick: reads the world tables from a change pack's world entry (or a bare world
// tables file), resolves every land's look the way the game does (normaliseWorldTables, then
// resolveWorldLooks, with one fixture kit standing on each of the four new biomes, since no real
// kit does yet), and draws them with the game's own painter (worldPicture.js). Writes
// built_picked.png: the four new biomes' maps, each in its wedge between its natural neighbours as
// on the pick page, at 2x (Flower meadow, Cherry grove top; Yellowstone, Volcano below), then the nine tiles
// at 3x: today's five (Highland, Woodland, Plains, Wetland, Riverside), then the four new ones.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { paintWorld, paintRope, ringEdges, tileStandIn, landOf } from '../../../../src/ui/components/atlas/worldPicture.js';
import { cellCentreArt, TILE_MID, TILE_LIFT, TILE_W, TILE_H, HEX_R } from '../../../../src/ui/components/atlas/worldMapLayout.js';
import { normaliseWorldTables } from '../../../../src/config/worldTablesShape.js';
import { resolveWorldLooks } from '../../../../src/config/biomeLook.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = process.argv[2];
if (!source) throw new Error('usage: node make_built_picked.mjs <change pack or world tables .json>');
const raw = JSON.parse(readFileSync(source, 'utf8'));
const worldRaw = Array.isArray(raw.entries) ? raw.entries.find(e => e.kind === 'world').value : raw;
const tables = normaliseWorldTables(worldRaw);

const NEW = [
    { id: 'flower_meadow', ring: ['plains', 'flower_meadow', 'woodland', 'wetland', 'riverside', 'highland'] },
    { id: 'cherry_grove', ring: ['woodland', 'cherry_grove', 'plains', 'highland', 'riverside', 'wetland'] },
    { id: 'yellowstone', ring: ['highland', 'yellowstone', 'wetland', 'riverside', 'woodland', 'plains'] },
    { id: 'volcano', ring: ['highland', 'volcano', 'riverside', 'wetland', 'plains', 'woodland'] }
];
// A fixture kit on each new biome, named after it, beside the real kits.
const looks = resolveWorldLooks({ ...tables, kits: [...tables.kits, ...NEW.map(b => ({ id: b.id, biome: b.id }))] });
for (const b of NEW) if (!looks[b.id]) throw new Error(`${b.id} has no look in these tables`);

const RINGS = 3;
const WORLD_RINGS = 7;
const FOG = [22, 27, 38];

function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Six wedges round the Hall, one land each, as on the pick page (make_looks.mjs). */
function fixtureCells(order) {
    const cells = [];
    for (let q = -WORLD_RINGS; q <= WORLD_RINGS; q++) {
        for (let r = -WORLD_RINGS; r <= WORLD_RINGS; r++) {
            const ring = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
            if (ring > WORLD_RINGS) continue;
            const { x, y } = cellCentreArt({ q, r });
            const angle = Math.atan2(y, x) + Math.PI + ring * 0.22 + (ring > 1 ? (hash(q, r, 1) - 0.5) * 0.7 : 0);
            const wedge = ((Math.floor(angle / (Math.PI / 3)) % 6) + 6) % 6;
            cells.push({ id: `${q},${r}`, q, r, ring, kit: ring === 0 ? undefined : order[wedge] });
        }
    }
    return cells;
}

const over = (dst, dw, src, sw, sh, ox, oy) => {
    for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
            const s = (y * sw + x) * 4;
            if (src[s + 3] < 128) continue;
            const dx = ox + x;
            const dy = oy + y;
            if (dx < 0 || dy < 0 || dx >= dw || dy * dw + dx >= dst.length / 4) continue;
            const d = (dy * dw + dx) * 4;
            dst[d] = src[s]; dst[d + 1] = src[s + 1]; dst[d + 2] = src[s + 2]; dst[d + 3] = 255;
        }
    }
};

/** The painted world, the shown cells' tiles (back row first), then the rope: at 1x art. */
function drawMap(cells) {
    const world = paintWorld({ cells, rings: RINGS, looks });
    const { width, height, originX, originY } = world;
    const data = new Uint8ClampedArray(world.data);
    const shown = cells.filter(c => c.ring <= RINGS).sort((a, b) => cellCentreArt(a).y - cellCentreArt(b).y || a.q - b.q);
    for (const cell of shown) {
        const art = cellCentreArt(cell);
        over(data, width, tileStandIn(landOf(cell, looks), looks).data, TILE_W, TILE_H, originX + art.x - TILE_MID.x, originY + art.y - TILE_LIFT - TILE_MID.y);
    }
    over(data, width, paintRope(ringEdges(cells, RINGS, cellCentreArt), world).data, width, height, 0, 0);
    return { width, height, originX, originY, data };
}

/** A crop round the Hall to `reach` rings, as plain RGBA at 1x. */
function crop(pic, reach) {
    const halfW = Math.ceil((1.5 * reach + 1) * HEX_R);
    const halfH = Math.ceil(Math.sqrt(3) * (reach + 0.5) * HEX_R);
    const w = 2 * halfW;
    const h = 2 * halfH;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const sx = pic.originX - halfW + x;
            const sy = pic.originY - halfH + y;
            const d = (y * w + x) * 4;
            const inside = sx >= 0 && sy >= 0 && sx < pic.width && sy < pic.height;
            const s = (sy * pic.width + sx) * 4;
            data.set(inside ? [pic.data[s], pic.data[s + 1], pic.data[s + 2], 255] : [...FOG, 255], d);
        }
    }
    return { w, h, data };
}

const maps = NEW.map(b => crop(drawMap(fixtureCells(b.ring)), RINGS + 0.6));
const tileLands = ['highland', 'woodland', 'plains', 'wetland', 'riverside', ...NEW.map(b => b.id)];
const GAP = 8;
const TILE_K = 3;
const MAP_K = 2;
const mapW = maps[0].w * MAP_K;
const mapH = maps[0].h * MAP_K;
const tilesW = tileLands.length * (TILE_W + GAP) * TILE_K + GAP * TILE_K;
const W = Math.max(2 * mapW + 3 * GAP, tilesW + 2 * GAP);
const H = 2 * mapH + 3 * GAP + (TILE_H + 2 * GAP) * TILE_K;
const png = new PNG({ width: W, height: H });
for (let i = 0; i < W * H; i++) png.data.set([...FOG, 255], i * 4);
const blit = (src, sw, sh, ox, oy, k = 1) => {
    for (let y = 0; y < sh * k; y++) {
        for (let x = 0; x < sw * k; x++) {
            const s = (Math.floor(y / k) * sw + Math.floor(x / k)) * 4;
            if (src[s + 3] < 128) continue;
            png.data.set([src[s], src[s + 1], src[s + 2], 255], ((oy + y) * W + ox + x) * 4);
        }
    }
};
maps.forEach((m, i) => blit(m.data, m.w, m.h, GAP + (i % 2) * (mapW + GAP), GAP + Math.floor(i / 2) * (mapH + GAP), MAP_K));
const tilesY = 2 * mapH + 3 * GAP + GAP * TILE_K;
tileLands.forEach((land, i) => blit(tileStandIn(land, looks).data, TILE_W, TILE_H, GAP + (GAP + i * (TILE_W + GAP)) * TILE_K, tilesY, TILE_K));
writeFileSync(path.join(here, 'built_picked.png'), PNG.sync.write(png));
console.log(`built_picked.png ${W}x${H}: ${NEW.map(b => `${b.id} ${tables.biomes[b.id].map.symbol}`).join(', ')}`);
