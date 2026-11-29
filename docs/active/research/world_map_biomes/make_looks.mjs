// node make_looks.mjs
// Draws each candidate look for the four new biomes with the game's own world map painter
// (src/ui/components/atlas/worldPicture.js: the painted world, the board tile stand-ins, the rope),
// on a fixture world where the new biome sits between its natural neighbours and all five of
// today's lands show. Writes looks/<biome>_<letter>.png (the map at 1x art; the page shows it larger),
// looks/<biome>_<letter>_close.png (the band just past the tiles in its wedge, at 3x),
// looks/<biome>_<letter>_tiles.png (the six tiles side by side at 2x) and looks/<biome>_today.png
// (the biome drawn as today: as the Plains). Then run build_page.mjs.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import { paintWorld, paintRope, ringEdges, tileStandIn, landOf, DEFAULT_LOOKS } from '../../../../src/ui/components/atlas/worldPicture.js';
import { cellCentreArt, TILE_MID, TILE_LIFT, TILE_W, TILE_H, HEX_R } from '../../../../src/ui/components/atlas/worldMapLayout.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, 'looks');
mkdirSync(out, { recursive: true });

const RINGS = 3;
const WORLD_RINGS = 7;
const look = (tones, side, symbol, odds) => ({ tones, side, water: false, symbol, odds });
const at = (list, colour) => list.map(([x, y]) => [x, y, colour]);

// ------------------------------------------------------------------ the candidate symbols (art pixels, as the painter's own)

const SYM = {
    // flower meadow
    flowerTrio: [...at([[0, 1], [-2, 2], [2, 2]], '#4f7a34'), ...at([[0, 0], [1, -1]], '#f2a7c3'), ...at([[-2, 1]], '#f4d35e'), ...at([[2, 1]], '#f4f1e8')],
    flowerRow: [...at([-3, -2, -1, 0, 1, 2, 3].map(w => [w, 1]), '#6f7a38'), ...at([[-3, 0], [1, 0]], '#e88fb0'), ...at([[-1, 0], [3, 0]], '#f4d35e'), ...at([[-2, 0], [2, 0]], '#c9a6e6'), ...at([[0, 0]], '#f4f1e8')],
    lavender: [...at([[-2, 1], [0, 1], [2, 1]], '#5a6e3a'), ...at([[-2, -1], [0, -2], [0, -1], [2, -1]], '#b9a0dc'), ...at([[-2, 0], [0, 0], [2, 0]], '#8a6cb4')],
    // cherry grove
    blossomTree: [...at([[0, 2], [0, 3]], '#4a3220'),
        ...at([[-1, -2], [0, -2], [1, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]], '#d9779a'),
        ...at([[-1, -2], [-1, -1], [0, -2], [-2, -1]], '#f7c9da')],
    blossomTreeDeep: [...at([[0, 2], [0, 3]], '#4a3220'),
        ...at([[-1, -2], [0, -2], [1, -2], [-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-2, 0], [-1, 0], [0, 0], [1, 0], [2, 0], [-1, 1], [0, 1], [1, 1]], '#a9436a'),
        ...at([[-1, -2], [-1, -1], [0, -2], [-2, -1]], '#f0b3c6')],
    petals: [...at([[0, 1], [0, 2]], '#4a3220'), ...at([[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0]], '#e995b4'), ...at([[-1, -1], [0, -1]], '#fbd9e5'),
        ...at([[-3, 2], [3, 1], [2, 3], [-2, -2]], '#f7cfdc')],
    // yellowstone
    prismPool: [...at([[-2, -1], [-1, -1], [0, -1], [1, -1], [2, -1], [-3, 0], [3, 0], [-2, 1], [-1, 1], [0, 1], [1, 1], [2, 1]], '#d9822b'),
        ...at([[-2, 0], [2, 0]], '#e8d46a'), ...at([[-1, 0], [0, 0], [1, 0]], '#4fb3c9')],
    geyser: [...at([[-1, 2], [0, 2], [1, 2]], '#5a5246'), ...at([[0, 1], [0, 0], [-1, -1], [0, -1], [0, -2], [1, -2]], '#f2f0ea'), ...at([[1, -1], [-1, -3], [0, -3], [1, -4]], '#d9d6ce')],
    bluePool: [...at([[-1, -1], [0, -1], [1, -1], [-2, 0], [2, 0], [-1, 1], [0, 1], [1, 1]], '#f0d070'), ...at([[-1, 0], [0, 0], [1, 0]], '#3f9fc0'), ...at([[-1, 0]], '#9fd8e4')],
    // volcano
    lavaCrack: [...at([[-3, 0], [-2, 0], [-1, 1], [1, 0], [2, 0], [3, -1]], '#d9481c'), ...at([[0, 1]], '#ffb347'), ...at([[-1, 0], [2, -1]], '#2a2120')],
    smokingCone: (() => {
        const list = [];
        for (let h = 0; h < 5; h++) for (let w = -h; w <= h; w++) list.push([w, h - 3, w < 0 ? '#5a524e' : '#2f2a28']);
        list.push([0, -3, '#ff7a2a'], [-1, -2, '#ffd166'], [0, -2, '#ff7a2a'], [1, -2, '#d9481c'], [0, -5, '#9a9490'], [1, -6, '#b5b0ab'], [0, -7, '#9a9490']);
        return list;
    })(),
    lavaPool: [...at([[-1, -1], [0, -1], [1, -1], [-2, 0], [2, 0], [-1, 1], [0, 1], [1, 1]], '#2a1a14'), ...at([[-1, 0], [1, 0]], '#f06a1e'), ...at([[0, 0]], '#ffc04d')]
};

/**
 * The four new biomes, each with the five lands in the order round it (its natural neighbours on
 * either side), and its two or three looks.
 */
const BIOMES = [
    {
        id: 'flower_meadow', name: 'Flower meadow', ring: ['plains', 'flower_meadow', 'woodland', 'wetland', 'riverside', 'highland'],
        looks: {
            A: { look: look(['#8cb85a', '#7aa64e', '#679343'], '#5a4a2c', SYM.flowerTrio, 0.7), line: 'Bright spring green, thick with little pink, yellow and white flowers on stems.' },
            B: { look: look(['#b5b860', '#a2a653', '#8e9247'], '#6b5a33', SYM.flowerRow, 0.45), line: 'The Plains\' gold-green a shade fresher, its field rows turned into rows of mixed flowers.' },
            C: { look: look(['#97a86a', '#87985e', '#768652'], '#5a4a2c', SYM.lavender, 0.6), line: 'Soft sage green with tufts of lavender: purple, cooler than the Plains.' }
        }
    },
    {
        id: 'cherry_grove', name: 'Cherry grove', ring: ['woodland', 'cherry_grove', 'plains', 'highland', 'riverside', 'wetland'],
        looks: {
            A: { look: look(['#6f9650', '#618646', '#53753c'], '#4a3a24', SYM.blossomTree, 0.7), line: 'A lighter Woodland green with the Woodland\'s trees in pink blossom.' },
            B: { look: look(['#d7a3b3', '#c892a3', '#b48090'], '#6b4a3e', SYM.blossomTreeDeep, 0.6), line: 'The whole ground blossom pink, with deep pink trees on it.' },
            C: { look: look(['#7aa05a', '#6c914f', '#5d8045'], '#4a3a24', SYM.petals, 0.55), line: 'Fresh green with small pink trees and fallen petals scattered round them.' }
        }
    },
    {
        id: 'yellowstone', name: 'Yellowstone', ring: ['highland', 'yellowstone', 'wetland', 'riverside', 'woodland', 'plains'],
        looks: {
            A: { look: look(['#c9ad5a', '#b89c4e', '#a68a43'], '#6b5530', SYM.prismPool, 0.4), line: 'Sulphur ochre with hot springs: a blue pool ringed yellow then orange.' },
            B: { look: look(['#c8c0ae', '#b8af9c', '#a69d8a'], '#6a6152', SYM.geyser, 0.45), line: 'Pale grey-white crust with geysers: a dark vent and a white puff of steam.' },
            C: { look: look(['#c98a4a', '#b87a40', '#a46a37'], '#6b4a2c', SYM.bluePool, 0.4), line: 'Rusty orange ground with small blue pools ringed yellow.' }
        }
    },
    {
        id: 'volcano', name: 'Volcano', ring: ['highland', 'volcano', 'riverside', 'wetland', 'plains', 'woodland'],
        looks: {
            A: { look: look(['#4f4746', '#433c3b', '#373130'], '#2a2322', SYM.lavaCrack, 0.5), line: 'Black basalt split by glowing orange lava cracks.' },
            B: { look: look(['#6e6764', '#605956', '#524c49'], '#352f2c', SYM.smokingCone, 0.4), line: 'Ash grey with small dark cones, each glowing at the top under a wisp of smoke.' },
            C: { look: look(['#7a4a3a', '#6a3f32', '#5a352a'], '#3a2620', SYM.lavaPool, 0.4), line: 'Red-brown rock with little pools of lava in dark rims.' }
        }
    }
];

// ------------------------------------------------------------------ the fixture world

function hash(x, y, s) {
    let h = (x * 374761393 + y * 668265263 + s * 2147483647) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Six wedges round the Hall, one land each, the borders twisting outwards and nudged cell by cell. */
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

// ------------------------------------------------------------------ drawing the map as the game stacks it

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
function drawMap(cells, looks) {
    const world = paintWorld({ cells, rings: RINGS, looks });
    const { width, height, originX, originY } = world;
    const data = new Uint8ClampedArray(world.data);
    const shown = cells.filter(c => c.ring <= RINGS).sort((a, b) => cellCentreArt(a).y - cellCentreArt(b).y || a.q - b.q);
    const tiles = new Map();
    for (const cell of shown) {
        const land = landOf(cell, looks);
        if (!tiles.has(land)) tiles.set(land, tileStandIn(land, looks));
        const art = cellCentreArt(cell);
        over(data, width, tiles.get(land).data, TILE_W, TILE_H, originX + art.x - TILE_MID.x, originY + art.y - TILE_LIFT - TILE_MID.y);
    }
    const rope = paintRope(ringEdges(cells, RINGS, cellCentreArt), world);
    over(data, width, rope.data, width, height, 0, 0);
    return { width, height, originX, originY, data };
}

/** A crop round the Hall to `reach` rings, scaled by `k` (whole pixels). */
function crop(pic, reach, k) {
    const halfW = Math.ceil((1.5 * reach + 1) * HEX_R);
    const halfH = Math.ceil(Math.sqrt(3) * (reach + 0.5) * HEX_R);
    const w = 2 * halfW;
    const h = 2 * halfH;
    const png = new PNG({ width: w * k, height: h * k });
    for (let y = 0; y < h * k; y++) {
        for (let x = 0; x < w * k; x++) {
            const sx = pic.originX - halfW + Math.floor(x / k);
            const sy = pic.originY - halfH + Math.floor(y / k);
            const d = (y * w * k + x) * 4;
            const inside = sx >= 0 && sy >= 0 && sx < pic.width && sy < pic.height;
            const s = (sy * pic.width + sx) * 4;
            png.data[d] = inside ? pic.data[s] : 22;
            png.data[d + 1] = inside ? pic.data[s + 1] : 27;
            png.data[d + 2] = inside ? pic.data[s + 2] : 38;
            png.data[d + 3] = 255;
        }
    }
    return png;
}

/** The six tiles in a row (the new one last), at `k`x, on the fog colour. */
function tileRow(lands, looks, k) {
    const gap = 6;
    const w = lands.length * (TILE_W + gap) + gap;
    const h = TILE_H + 2 * gap;
    const png = new PNG({ width: w * k, height: h * k });
    const base = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) base.set([22, 27, 38, 255], i * 4);
    lands.forEach((land, i) => over(base, w, tileStandIn(land, looks).data, TILE_W, TILE_H, gap + i * (TILE_W + gap), gap));
    for (let y = 0; y < h * k; y++) {
        for (let x = 0; x < w * k; x++) {
            const s = (Math.floor(y / k) * w + Math.floor(x / k)) * 4;
            png.data.set(base.subarray(s, s + 4), (y * w * k + x) * 4);
        }
    }
    return png;
}

/**
 * A close-up at `k`x of the band just past the shown tiles (the painter shades the ground under the
 * tiles and leaves it bare), towards the middle of `land`'s ring-4 cells, before the fog thickens.
 */
function closeUp(pic, cells, land, k) {
    const mine = cells.filter(c => c.ring === 4 && c.kit === land).map(cellCentreArt);
    const mx = mine.reduce((s, p) => s + p.x, 0) / mine.length;
    const my = mine.reduce((s, p) => s + p.y, 0) / mine.length;
    const reach = 3.6 * Math.sqrt(3) * HEX_R / Math.hypot(mx, my);
    const cx = Math.round(mx * reach);
    const cy = Math.round(my * reach);
    const w = 180;
    const h = 110;
    const png = new PNG({ width: w * k, height: h * k });
    for (let y = 0; y < h * k; y++) {
        for (let x = 0; x < w * k; x++) {
            const sx = Math.min(pic.width - 1, Math.max(0, pic.originX + cx - w / 2 + Math.floor(x / k)));
            const sy = Math.min(pic.height - 1, Math.max(0, pic.originY + cy - h / 2 + Math.floor(y / k)));
            const s = (sy * pic.width + sx) * 4;
            png.data.set(pic.data.subarray(s, s + 3), (y * w * k + x) * 4);
            png.data[(y * w * k + x) * 4 + 3] = 255;
        }
    }
    return png;
}

const save = (png, name) => {
    writeFileSync(path.join(out, `${name}.png`), PNG.sync.write(png));
    console.log('saved', name);
};

const FIVE = ['highland', 'woodland', 'plains', 'wetland', 'riverside'];
const report = [];
for (const biome of BIOMES) {
    const cells = fixtureCells(biome.ring);
    // Today: the new biome's kit has no look and is drawn as the Plains.
    save(crop(drawMap(cells, DEFAULT_LOOKS), RINGS + 0.6, 1), `${biome.id}_today`);
    for (const [letter, { look: l, line }] of Object.entries(biome.looks)) {
        const looks = { ...DEFAULT_LOOKS, [biome.id]: l };
        const map = drawMap(cells, looks);
        save(crop(map, RINGS + 0.6, 1), `${biome.id}_${letter}`);
        save(closeUp(map, cells, biome.id, 3), `${biome.id}_${letter}_close`);
        save(tileRow([...FIVE, biome.id], looks, 2), `${biome.id}_${letter}_tiles`);
        report.push({ biome: biome.id, name: biome.name, letter, line, tones: l.tones, side: l.side, odds: l.odds });
    }
}
writeFileSync(path.join(here, 'looks.json'), JSON.stringify({ biomes: BIOMES.map(b => ({ id: b.id, name: b.name, ring: b.ring })), looks: report }, null, 2));
