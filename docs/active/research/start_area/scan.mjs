// Start area (brief 1230 A1): reads many meadow seeds through the game's own ground maker and says, for each, where its
// water and Stone lie and how open its middle is, so the candidates can be chosen from real mats. Nothing here changes
// the game.
//
//     node docs/active/research/start_area/scan.mjs <biome recipe> <first seed> <last seed> <out.json>
//
// The recipe is the one the shapes are made by (`groundRecipe.BIOME_RECIPES`): the meadow's for a river, the
// forest's for ponds. Its looks are not read here: the picture draws every candidate's grass as meadow.
import { writeFileSync } from 'node:fs';
import { makeGround, rangesOf, CODE } from '../../../../src/systems/atlas/GroundMaker.js';
import { BIOME_RECIPES } from '../../../../src/config/groundRecipe.js';

export const MAT = Object.freeze({ w: 1920, h: 1040 });
/** A recipe's ranges as a new place reads them: the built-in row (the world tables author no shares for these). */
export function rangesFor(biome) {
    const recipe = BIOME_RECIPES[biome];
    return rangesOf(recipe.shares, recipe.shares);
}

/** The game's own ground maker, as `Layout.shareGround` calls it. */
export function made(biome, seed) {
    return makeGround(BIOME_RECIPES[biome], rangesFor(biome), seed, MAT);
}

/** Connected groups of cells with `want(i)` true, side by side. */
function groups(cols, rows, want) {
    const seen = new Uint8Array(cols * rows);
    const out = [];
    for (let s = 0; s < cols * rows; s++) {
        if (seen[s] || !want(s)) continue;
        const g = [];
        const stack = [s];
        seen[s] = 1;
        while (stack.length) {
            const p = stack.pop();
            g.push(p);
            const c = p % cols;
            const r = (p - c) / cols;
            for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
                const nc = c + dc;
                const nr = r + dr;
                if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
                const q = nr * cols + nc;
                if (!seen[q] && want(q)) { seen[q] = 1; stack.push(q); }
            }
        }
        out.push(g);
    }
    return out.sort((a, b) => b.length - a.length);
}

/** What a meadow mat of this seed holds, as plain numbers. */
export function describe(biome, seed) {
    const m = made(biome, seed);
    const { cols, rows, cells } = m;
    const n = cols * rows;
    const centre = (g) => {
        let x = 0;
        let y = 0;
        for (const p of g) { x += (p % cols) + 0.5; y += Math.floor(p / cols) + 0.5; }
        return { x: Math.round(32 * x / g.length), y: Math.round(32 * y / g.length) };
    };
    const edgesOf = (g) => {
        const e = new Set();
        for (const p of g) {
            const c = p % cols;
            const r = (p - c) / cols;
            if (c === 0) e.add('W');
            if (c === cols - 1) e.add('E');
            if (r === 0) e.add('N');
            if (r === rows - 1) e.add('S');
        }
        return [...e].sort().join('');
    };
    const water = groups(cols, rows, (i) => cells[i] === CODE.WATER);
    const stone = groups(cols, rows, (i) => cells[i] === CODE.STONE);
    // The open middle: the share of the middle half of the mat (each way) that is grass.
    let mid = 0;
    let midGrass = 0;
    for (let i = 0; i < n; i++) {
        const c = i % cols;
        const r = (i - c) / cols;
        if (c < cols / 4 || c >= cols * 3 / 4 || r < rows / 4 || r >= rows * 3 / 4) continue;
        mid++;
        if (cells[i] === CODE.GRASS) midGrass++;
    }
    // Grass in a band 10 cells deep along each side: where a Forest edge would cost little water or Stone.
    const band = { W: [0, 0], E: [0, 0], N: [0, 0], S: [0, 0] };
    for (let i = 0; i < n; i++) {
        const c = i % cols;
        const r = (i - c) / cols;
        const g = cells[i] === CODE.GRASS ? 1 : 0;
        if (c < 10) { band.W[0]++; band.W[1] += g; }
        if (c >= cols - 10) { band.E[0]++; band.E[1] += g; }
        if (r < 8) { band.N[0]++; band.N[1] += g; }
        if (r >= rows - 8) { band.S[0]++; band.S[1] += g; }
    }
    const pct = (v) => Math.round(1000 * v / n) / 10;
    return {
        biome,
        seed,
        ok: m.ok,
        fails: m.fails,
        feature: m.feature,
        waterKinds: (m.rivers?.shapes || []).map(s => s.k),
        shares: { grass: pct(m.counts.grass), stone: pct(m.counts.stone), water: pct(m.counts.water) },
        water: water.slice(0, 4).map(g => ({ cells: g.length, at: centre(g), edges: edgesOf(g) })),
        stone: stone.slice(0, 5).map(g => ({ cells: g.length, at: centre(g), edges: edgesOf(g) })),
        stoneGroups: stone.length,
        waterGroups: water.length,
        openMiddle: Math.round(100 * midGrass / mid),
        sideGrass: Object.fromEntries(Object.entries(band).map(([k, [all, g]]) => [k, Math.round(100 * g / all)])),
        hall: { x: m.hall.x, y: m.hall.y }
    };
}

if (process.argv[1] && process.argv[1].endsWith('scan.mjs')) {
    const [biome, from, to, out] = process.argv.slice(2);
    const rows = [];
    for (let s = Number(from); s <= Number(to); s++) rows.push(describe(biome, s));
    writeFileSync(out, JSON.stringify(rows));
    console.log(`${rows.length} seeds, ${rows.filter(r => r.ok).length} met every ruling`);
}
