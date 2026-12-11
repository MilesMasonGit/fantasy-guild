// the world's generation: a seeded hex world of origins around the Guild Hall (pure)

import { mulberry32, seedFromText } from '../atlas/seededRandom.js';
import { cellId, cellsWithin, ringCells, neighbours, sideOf, parseCellId, ringOf as ringOfCell } from './hex.js';
import { STRICT_RINGS, PRICE_FROM, SKILL_OF, lineById, kitById as kitIn } from '../../config/worldTablesShape.js';

/**
 * One run's world, from its seed and the world tables (`worldTablesShape.js`). A new game makes the
 * strict rings whole (`wholeRings`) and each cell past them only once the guild can see it
 * ({@link generateFarCells}); either way a cell is the one the whole world would hold. Nothing here
 * runs per tick.
 *
 * 1. **Wedges.** The six lines take the six hex sides in an order shuffled from the seed, each
 *    order weighted by how many natural neighbours it puts side by side (`neighbourStrength` to
 *    the power of their weight), then turned to a random side.
 * 2. **Main origins.** In the strict rings each wedge's ring-n table is dealt across its n cells:
 *    every origin once before any twice, so the inner rings hold every origin the tables list.
 *    Each cell gets at least `mainPerCell`. A wild cell draws from all of its line's strict tables.
 * 3. **Blends.** A cell takes `blendsPerNeighbour` origins from each other wedge it touches, from
 *    that line's table of the cell's own ring.
 * 4. **Key origins.** Each key origin of ring n is put on enough ring-n cells that every cell of
 *    ring n − 1 (the Hall's cell for ring 1) touches one: whichever way the guild went, the next
 *    ring's keys are a step away.
 * 5. **Specialties.** Each strict ring draws from its own bag (every specialty ⌊cells / kinds⌋
 *    times, the rest one each), walking the rings outward; once `pityWindow` cells are drawn, a
 *    specialty the ring's bag still holds that none of the last `pityWindow` cells had comes next,
 *    the longest missing first. With more specialties than the window that is always so, and the
 *    specialties go round in turn. Wild cells draw freely. A cell holding nothing of its
 *    specialty's line takes one of that line's origins for its ring, so the specialty's new tier
 *    shows on the map with the rest.
 * 6. **Kits** by the line's lean. Then **guaranteed camps**: each camp a strict ring's `camps` lists
 *    goes to one cell of that ring (owner: every Live enemy has a guaranteed place in every world),
 *    one of its own `kits` where the ring has one, else one whose kit names it, else any; always the
 *    least loaded of those, so they spread over the ring.
 * 7. **Requirements.** A cell's price is gathered from one cell one ring in (the Hall's for ring 1)
 *    and, where its ring's template says, the Hall's cell: two places at most, all of earlier rings.
 *    Its skill levels follow the template. Wild rings grow the last strict ring's template.
 * 8. **Wild extremes.** Each wild cell is either one origin almost everywhere (`composition`) or
 *    an odd layout.
 *
 * Every step draws from its own stream, seeded from the run seed, the step and the ring, never from
 * `Math.random`, so a world is the same on every machine and a ring added outward later would not
 * move anything inside it. What cannot be met is listed in `problems`, never papered over.
 *
 * ⚠️ A stream serves a whole ring, its cells in walking order, and how many draws a cell takes
 * depends on what it holds: one cell past the strict rings is made by running its ring's steps
 * over the whole ring and keeping that cell. The steps are the per-ring functions below, shared by
 * both ways, so a cell made late cannot drift from the whole world's.
 *
 * Pure: reads only what it is handed. The game passes the registry's Tokens; the ledger its own.
 */

export const WORLD_VERSION = 3;

/** How an origin came to be in a cell. */
export const ORIGIN_ROLE = Object.freeze({ HALL: 'hall', MAIN: 'main', BLEND: 'blend', KEY: 'key', SPECIALTY: 'specialty' });

/** A wild cell's oddness. */
export const EXTREME = Object.freeze({ COMPOSITION: 'composition', LAYOUT: 'layout' });

/** What the generation could not meet. */
export const PROBLEM = Object.freeze({
    EMPTY_TABLE: 'empty-table',
    KEY_UNPLACED: 'key-unplaced',
    NO_SPECIALTIES: 'no-specialties',
    NO_PRICE_SOURCE: 'no-price-source',
    NO_PRICE_MATERIAL: 'no-price-material'
});

/** Author-facing words, kept together for translation. */
export const WORLD_GEN_TEXT = Object.freeze({
    emptyTable: (line, ring) => `The ${line} line has no origins for ring ${ring}: its cells there have no main origin`,
    keyUnplaced: (key, ring) => `The key origin ${key} could not be put within reach of every ring ${ring - 1} cell`,
    noSpecialties: 'The tables list no specialties: no cell has one',
    noPriceSource: (cell) => `No cell one ring in from ${cell} yields a material to ask for: its price falls back on the Hall's cell`,
    noPriceMaterial: (cell) => `Cell ${cell}'s price found no material to ask for in the places it is gathered from`
});

const HALL_ID = cellId(0, 0);
const MAX_LEVEL = 99;

/** A random stream for one step of one ring, from the run seed. */
function streamOf(seed, step, ring = '') {
    return mulberry32(seedFromText(`${seed}|${step}|${ring}`));
}

function pickIndex(random, n) {
    return Math.floor(random() * n);
}

/** One entry by weight (`weightOf`), or null from an empty list. */
function pickWeighted(random, list, weightOf) {
    let total = 0;
    for (const e of list) total += weightOf(e);
    if (!(total > 0)) return list.length ? list[pickIndex(random, list.length)] : null;
    let x = random() * total;
    for (const e of list) {
        x -= weightOf(e);
        if (x < 0) return e;
    }
    return list[list.length - 1];
}

function shuffled(random, list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) {
        const j = pickIndex(random, i + 1);
        [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
}

/** `base` to a whole power, by multiplying: `Math.pow` may round differently between engines. */
function power(base, exponent) {
    let out = 1;
    for (let i = 0; i < exponent; i++) out *= base;
    return out;
}

function permutations(list) {
    if (list.length <= 1) return [list];
    const out = [];
    for (let i = 0; i < list.length; i++) {
        const rest = [...list.slice(0, i), ...list.slice(i + 1)];
        for (const tail of permutations(rest)) out.push([list[i], ...tail]);
    }
    return out;
}

/** The six lines around the sides: `order[side]` is a line id. */
export function arrangeWedges(tables, random) {
    const pair = new Map();
    const key = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
    for (const n of tables.neighbours) pair.set(key(n.a, n.b), (pair.get(key(n.a, n.b)) || 0) + n.weight);
    const scoreOf = (cycle) => {
        let score = 0;
        for (let i = 0; i < cycle.length; i++) score += pair.get(key(cycle[i], cycle[(i + 1) % cycle.length])) || 0;
        return score;
    };
    const [first, ...rest] = tables.lines.map(l => l.id);
    const orders = permutations(rest).map(tail => [first, ...tail]);
    const chosen = pickWeighted(random, orders, (cycle) => power(tables.neighbourStrength, scoreOf(cycle)));
    const turn = pickIndex(random, chosen.length);
    return chosen.map((_, side) => chosen[(side + turn) % chosen.length]);
}

/** How many of each wedge pair's natural-neighbour weight an order puts side by side. */
export function neighbourScore(tables, order) {
    let score = 0;
    for (let side = 0; side < order.length; side++) {
        const a = order[side];
        const b = order[(side + 1) % order.length];
        for (const n of tables.neighbours) {
            if ((n.a === a && n.b === b) || (n.a === b && n.b === a)) score += n.weight;
        }
    }
    return score;
}

/** A line's origins for a cell of `ring`: its own table in the strict rings, all of them pooled beyond. */
function originPool(line, ring) {
    if (ring <= STRICT_RINGS) return line.origins[ring] || [];
    const pooled = new Map();
    for (let n = 1; n <= STRICT_RINGS; n++) {
        for (const o of line.origins[n] || []) if (!pooled.has(o.id)) pooled.set(o.id, o);
    }
    return [...pooled.values()];
}

const hasOrigin = (cell, id) => cell.origins.some(o => o.id === id);

/** The cells around `cell` that exist in this world. */
function around(cell, byId) {
    return neighbours(cell).map(n => byId.get(cellId(n.q, n.r))).filter(Boolean);
}

/** Every material the origins of `cells` yield, each once, in origin order. */
function materialsAt(cells, materialsOf) {
    const out = [];
    for (const cell of cells) {
        for (const o of cell.origins) {
            for (const m of materialsOf(o.id) || []) if (!out.includes(m)) out.push(m);
        }
    }
    return out;
}

/** A ring's price template: its own in the strict rings, the last strict ring's grown beyond. */
export function priceTemplateOf(tables, ring) {
    if (ring <= STRICT_RINGS) return tables.prices[ring];
    const base = tables.prices[STRICT_RINGS];
    const beyond = ring - STRICT_RINGS;
    const growth = power(tables.wild.priceGrowth, beyond);
    return {
        items: base.items.map(s => ({ ...s, qty: Math.round(s.qty * growth) })),
        skills: base.skills.map(s => ({ ...s, level: Math.min(MAX_LEVEL, s.level + tables.wild.levelStep * beyond) })),
        coins: Math.round((base.coins || 0) * growth)
    };
}

/** The line each strict-ring origin is first listed under. */
function lineOfOriginIn(tables) {
    const out = new Map();
    for (const line of tables.lines) {
        for (let n = 1; n <= STRICT_RINGS; n++) {
            for (const o of line.origins[n] || []) if (!out.has(o.id)) out.set(o.id, line.id);
        }
    }
    return out;
}

/** A cell as the generation starts it, from its place on the grid (`hex.ringCells`). */
function newCell(runSeed, wedges, c) {
    const id = cellId(c.q, c.r);
    return {
        id, q: c.q, r: c.r, ring: c.ring,
        tier: Math.min(c.ring, STRICT_RINGS),
        wedge: c.ring === 0 ? null : wedges[c.side],
        wild: c.ring > STRICT_RINGS,
        seed: seedFromText(`${runSeed}|cell|${id}`),
        origins: [],
        kit: null,
        specialty: null,
        requires: null,
        payFrom: [],
        extreme: null,
        camps: []
    };
}

/**
 * What the steps read: the run seed, the tables, the wedges, the cells by id and by ring (each ring
 * in walking order), the problems found so far, and what an origin yields.
 */
function contextOf({ runSeed, tables, wedges, cells, materialsOf, problems }) {
    const byId = new Map(cells.map(c => [c.id, c]));
    const byRing = new Map();
    for (const c of cells) {
        if (!byRing.has(c.ring)) byRing.set(c.ring, []);
        byRing.get(c.ring).push(c);
    }
    return {
        runSeed, tables, wedges, byId, materialsOf, problems,
        ringOf: (n) => byRing.get(n) || [],
        lineOfOrigin: lineOfOriginIn(tables),
        hallMaterials: null
    };
}

// ── the steps, one ring at a time ───────────────────────────────────────────────────────────────

/** 2. Main origins. */
function dealMains(ctx, n) {
    const { tables, problems } = ctx;
    const random = streamOf(ctx.runSeed, 'main', n);
    for (const line of tables.lines) {
        const wedgeCells = ctx.ringOf(n).filter(c => c.wedge === line.id);
        const pool = originPool(line, n);
        if (!pool.length) {
            if (n <= STRICT_RINGS) problems.push({ kind: PROBLEM.EMPTY_TABLE, line: line.id, ring: n, message: WORLD_GEN_TEXT.emptyTable(line.name, n) });
            continue;
        }
        const dealt = n <= STRICT_RINGS ? shuffled(random, pool) : [];
        const slots = Math.max(wedgeCells.length * tables.mainPerCell, dealt.length);
        for (let i = 0; i < slots; i++) {
            const cell = wedgeCells[i % wedgeCells.length];
            const origin = i < dealt.length
                ? dealt[i]
                : pickWeighted(random, pool.filter(o => !hasOrigin(cell, o.id)), o => o.weight);
            if (origin && !hasOrigin(cell, origin.id)) cell.origins.push({ id: origin.id, line: line.id, role: ORIGIN_ROLE.MAIN });
        }
    }
}

/** 3. Blends from each other wedge a cell touches. */
function blendIn(ctx, n) {
    const { tables, wedges } = ctx;
    if (!(tables.blendsPerNeighbour > 0)) return;
    const random = streamOf(ctx.runSeed, 'blend', n);
    for (const cell of ctx.ringOf(n)) {
        // Read from the grid, not the cells generated, so a ring added outward later would leave
        // this one's blends as they are.
        const touched = [];
        for (const spot of neighbours(cell)) {
            const side = sideOf(spot);
            const wedge = side === null ? null : wedges[side];
            if (wedge && wedge !== cell.wedge && !touched.includes(wedge)) touched.push(wedge);
        }
        touched.sort((a, b) => wedges.indexOf(a) - wedges.indexOf(b));
        for (const lineId of touched) {
            const line = lineById(tables, lineId);
            // A world kept from older tables may name a line they no longer list.
            if (!line) continue;
            for (let b = 0; b < tables.blendsPerNeighbour; b++) {
                const pick = pickWeighted(random, originPool(line, n).filter(o => !hasOrigin(cell, o.id)), o => o.weight);
                if (pick) cell.origins.push({ id: pick.id, line: line.id, role: ORIGIN_ROLE.BLEND });
            }
        }
    }
}

/** 4. Key origins of strict ring `n` within a step of every cell one ring in. */
function placeKeys(ctx, n) {
    const { byId, problems, lineOfOrigin } = ctx;
    const random = streamOf(ctx.runSeed, 'keys', n);
    const inner = ctx.ringOf(n - 1);
    const outer = ctx.ringOf(n);
    for (const key of ctx.tables.keys[n] || []) {
        const outward = (cell) => around(cell, byId).filter(c => c.ring === n);
        const uncovered = () => inner.filter(c => !outward(c).some(o => hasOrigin(o, key)));
        let open = uncovered();
        while (open.length) {
            let best = [];
            let bestGain = 0;
            for (const cell of outer) {
                if (hasOrigin(cell, key)) continue;
                const gain = open.filter(c => outward(c).includes(cell)).length;
                if (gain > bestGain) { best = [cell]; bestGain = gain; } else if (gain === bestGain && gain > 0) best.push(cell);
            }
            if (!best.length) {
                problems.push({ kind: PROBLEM.KEY_UNPLACED, origin: key, ring: n, message: WORLD_GEN_TEXT.keyUnplaced(key, n) });
                break;
            }
            const fewest = Math.min(...best.map(c => c.origins.length));
            const pool = best.filter(c => c.origins.length === fewest);
            const cell = pool[pickIndex(random, pool.length)];
            cell.origins.push({ id: key, line: lineOfOrigin.get(key) || null, role: ORIGIN_ROLE.KEY });
            open = uncovered();
        }
    }
}

/**
 * 5. Specialties of ring `n`: a bag per strict ring with the pity rule; wild cells draw freely.
 * `pity` carries the strict rings' history from one ring into the next.
 */
function dealSpecialties(ctx, n, pity) {
    const skills = ctx.tables.specialties;
    const random = streamOf(ctx.runSeed, 'specialty', n);
    const ring = ctx.ringOf(n);
    if (n > STRICT_RINGS) {
        for (const cell of ring) cell.specialty = skills[pickIndex(random, skills.length)];
        return;
    }
    const window = ctx.tables.pityWindow;
    const { lastSeen } = pity;
    const bag = new Map(skills.map(s => [s, Math.floor(ring.length / skills.length)]));
    for (const s of shuffled(random, skills).slice(0, ring.length % skills.length)) bag.set(s, bag.get(s) + 1);
    for (const cell of ring) {
        const left = skills.filter(s => bag.get(s) > 0);
        const due = pity.drawn >= window ? left.filter(s => !((lastSeen.get(s) ?? -Infinity) >= pity.drawn - window)) : [];
        let pick;
        if (due.length) {
            const oldest = Math.min(...due.map(s => lastSeen.get(s) ?? -1));
            const longest = due.filter(s => (lastSeen.get(s) ?? -1) === oldest);
            pick = longest[pickIndex(random, longest.length)];
        } else {
            pick = pickWeighted(random, left, s => bag.get(s));
        }
        cell.specialty = pick;
        bag.set(pick, bag.get(pick) - 1);
        lastSeen.set(pick, pity.drawn);
        pity.drawn++;
    }
}

/** 5b. The specialty's line in the cell, so its new tier shows on the map. */
function addSpecialtyOrigins(ctx, n) {
    const { tables } = ctx;
    const random = streamOf(ctx.runSeed, 'specialty-origin', n);
    for (const cell of ctx.ringOf(n)) {
        const line = tables.lines.find(l => l.skill && l.skill === cell.specialty);
        if (!line || cell.origins.some(o => o.line === line.id)) continue;
        const pick = pickWeighted(random, originPool(line, n).filter(o => !hasOrigin(cell, o.id)), o => o.weight);
        if (pick) cell.origins.push({ id: pick.id, line: line.id, role: ORIGIN_ROLE.SPECIALTY });
    }
}

/**
 * 6. Kits by the line's lean.
 *
 * ⚠️ The world map paints a ring's ground before its places are made ({@link peekKits}): a kit
 * must come from the ring's own stream and the cell's wedge alone, never from what a cell holds.
 */
function dealKits(ctx, n) {
    const { tables } = ctx;
    const kitIds = tables.kits.map(k => k.id);
    const random = streamOf(ctx.runSeed, 'kit', n);
    for (const cell of ctx.ringOf(n)) {
        const lean = Object.entries(lineById(tables, cell.wedge)?.kits || {});
        const pick = lean.length ? pickWeighted(random, lean, ([, weight]) => weight)?.[0] : kitIds[pickIndex(random, kitIds.length)];
        cell.kit = pick ?? null;
    }
}

/** 6b. Guaranteed camps of strict ring `n`, each in one cell of its ring. */
function placeCamps(ctx, n) {
    const { tables } = ctx;
    const random = streamOf(ctx.runSeed, 'camps', n);
    const ring = ctx.ringOf(n);
    for (const camp of tables.camps?.[n] || []) {
        const naming = (cell) => {
            const kit = kitIn(tables, cell.kit);
            return !!kit && (kit.camps.includes(camp.id) || kit.bossCamps.includes(camp.id));
        };
        const own = ring.filter(c => camp.kits.includes(c.kit));
        const preferred = own.length ? own : ring.filter(naming);
        const least = (cells) => Math.min(...cells.map(c => c.camps.length));
        // ⚠️ A kit's preference never piles camps on one cell: past one more than the ring's
        // least loaded, the camp goes wherever the ring is lightest.
        const pool = preferred.length && least(preferred) <= least(ring) + 1 ? preferred : ring;
        const fewest = least(pool);
        const lightest = pool.filter(c => c.camps.length === fewest);
        const cell = lightest[pickIndex(random, lightest.length)];
        if (cell && !cell.camps.includes(camp.id)) cell.camps.push(camp.id);
    }
}

/** 7. Requirements, gathered from one cell one ring in and, where the template says, the Hall's. */
function priceRing(ctx, n) {
    const { tables, byId, materialsOf, problems } = ctx;
    const hall = byId.get(HALL_ID);
    if (!ctx.hallMaterials) ctx.hallMaterials = materialsAt([hall], materialsOf);
    const hallMaterials = ctx.hallMaterials;
    const random = streamOf(ctx.runSeed, 'requires', n);
    const template = priceTemplateOf(tables, n);
    for (const cell of ctx.ringOf(n)) {
        const inward = around(cell, byId).filter(c => c.ring === n - 1);
        const stocked = inward.filter(c => materialsAt([c], materialsOf).length);
        const choices = stocked.length ? stocked : inward;
        if (!stocked.length && template.items.some(s => !s.item)) {
            problems.push({ kind: PROBLEM.NO_PRICE_SOURCE, cellId: cell.id, message: WORLD_GEN_TEXT.noPriceSource(cell.id) });
        }
        const source = choices[pickIndex(random, choices.length)];
        const placeMaterials = { [PRICE_FROM.SOURCE]: materialsAt([source], materialsOf), [PRICE_FROM.HALL]: hallMaterials };
        const placeId = { [PRICE_FROM.SOURCE]: source.id, [PRICE_FROM.HALL]: HALL_ID };
        const items = [];
        const used = new Set();
        const places = new Set();
        const ask = (itemId, qty) => {
            const row = items.find(i => i.itemId === itemId);
            if (row) row.qty += qty; else items.push({ itemId, qty });
            used.add(itemId);
        };
        for (const slot of template.items) {
            if (slot.item) { ask(slot.item, slot.qty); continue; }
            const other = slot.from === PRICE_FROM.HALL ? PRICE_FROM.SOURCE : PRICE_FROM.HALL;
            let from = slot.from;
            let fresh = placeMaterials[from].filter(m => !used.has(m));
            if (!fresh.length) {
                const elsewhere = placeMaterials[other].filter(m => !used.has(m));
                if (elsewhere.length) { from = other; fresh = elsewhere; }
            }
            const pool = fresh.length ? fresh : placeMaterials[from].filter(m => used.has(m));
            if (!pool.length) continue;
            ask(pool[pickIndex(random, pool.length)], slot.qty);
            places.add(placeId[from]);
        }
        if (template.items.some(s => !s.item) && !places.size) {
            problems.push({ kind: PROBLEM.NO_PRICE_MATERIAL, cellId: cell.id, message: WORLD_GEN_TEXT.noPriceMaterial(cell.id) });
        }
        const skillsAsked = [];
        for (const slot of template.skills) {
            const skill = slot.skill === SKILL_OF.LINE ? lineById(tables, cell.wedge)?.skill
                : slot.skill === SKILL_OF.SPECIALTY ? cell.specialty
                    : slot.skill;
            if (!skill) continue;
            const row = skillsAsked.find(s => s.skill === skill);
            if (row) row.level = Math.max(row.level, slot.level); else skillsAsked.push({ skill, level: slot.level });
        }
        cell.requires = { items, skills: skillsAsked };
        cell.payFrom = [...new Set([placeId[PRICE_FROM.SOURCE], placeId[PRICE_FROM.HALL]])].filter(id => places.has(id));
    }
}

/** 8. Wild extremes of wild ring `n`. */
function makeExtremes(ctx, n) {
    const { tables } = ctx;
    const random = streamOf(ctx.runSeed, 'wild', n);
    for (const cell of ctx.ringOf(n)) {
        const mains = cell.origins.filter(o => o.role === ORIGIN_ROLE.MAIN);
        const layouts = tables.wild.layouts;
        const composition = mains.length && (!layouts.length || random() < tables.wild.extremeShare);
        if (composition) cell.extreme = { kind: EXTREME.COMPOSITION, focus: mains[pickIndex(random, mains.length)].id };
        else if (layouts.length) cell.extreme = { kind: EXTREME.LAYOUT, layout: pickWeighted(random, layouts, l => l.weight).id };
    }
}

/** The origins of wild ring `n` (steps 2 to 5b): all a ring further out reads of it. */
function wildRingOrigins(ctx, n) {
    dealMains(ctx, n);
    blendIn(ctx, n);
    if (ctx.tables.specialties.length) dealSpecialties(ctx, n, null);
    addSpecialtyOrigins(ctx, n);
}

// ── whole worlds and far cells ──────────────────────────────────────────────────────────────────

/** The rings a world holds whole: every ring, unless it was made with fewer (`wholeRings`). */
export function wholeRingsOf(world) {
    return Number.isInteger(world?.wholeRings) ? world.wholeRings : (world?.rings ?? 0);
}

/**
 * Generate one run's world.
 *
 * @param {object} options
 * @param {number} options.seed the run seed
 * @param {object} options.tables normalised world tables (`normaliseWorldTables`)
 * @param {(originId: string) => string[]} [options.materialsOf] the items an origin yields, for prices
 * @param {string[]} [options.hallOrigins] the origins of the Hall's cell (the Starter Camp's)
 * @param {number} [options.wholeRings] make only rings 0 to this one (never fewer than the strict
 *   rings); the world says so as `wholeRings`, and {@link generateFarCells} makes the rest. Every
 *   ring when left out.
 * @returns {{version: number, seed: number, strictRings: number, rings: number, wedges: string[],
 *   cells: object[], problems: object[], wholeRings?: number}}
 */
export function generateWorld({ seed, tables, materialsOf = () => [], hallOrigins = [], wholeRings = null }) {
    if (!tables || !Array.isArray(tables.lines)) throw new TypeError('generateWorld() needs normalised world tables');
    const runSeed = (Number(seed) >>> 0);
    const rings = STRICT_RINGS + tables.wild.rings;
    const made = Number.isInteger(wholeRings) ? Math.min(rings, Math.max(STRICT_RINGS, wholeRings)) : rings;
    const problems = [];
    const wedges = arrangeWedges(tables, streamOf(runSeed, 'wedges'));
    const cells = cellsWithin(made).map(c => newCell(runSeed, wedges, c));
    const ctx = contextOf({ runSeed, tables, wedges, cells, materialsOf, problems });
    const hall = ctx.byId.get(HALL_ID);
    for (const id of hallOrigins) {
        if (!hasOrigin(hall, id)) hall.origins.push({ id, line: ctx.lineOfOrigin.get(id) || null, role: ORIGIN_ROLE.HALL });
    }

    for (let n = 1; n <= made; n++) dealMains(ctx, n);
    for (let n = 1; n <= made; n++) blendIn(ctx, n);
    for (let n = 1; n <= STRICT_RINGS; n++) placeKeys(ctx, n);
    if (!tables.specialties.length) {
        problems.push({ kind: PROBLEM.NO_SPECIALTIES, message: WORLD_GEN_TEXT.noSpecialties });
    } else {
        // ⚠️ The pity rule's history runs on from one strict ring into the next ("the last 4
        // options"): kept per ring, a ring's first draws are free and could bunch one specialty.
        const pity = { lastSeen: new Map(), drawn: 0 };
        for (let n = 1; n <= made; n++) dealSpecialties(ctx, n, pity);
    }
    for (let n = 1; n <= made; n++) addSpecialtyOrigins(ctx, n);
    for (let n = 1; n <= made; n++) dealKits(ctx, n);
    for (let n = 1; n <= STRICT_RINGS; n++) placeCamps(ctx, n);
    for (let n = 1; n <= made; n++) priceRing(ctx, n);
    for (let n = STRICT_RINGS + 1; n <= made; n++) makeExtremes(ctx, n);

    const world = { version: WORLD_VERSION, seed: runSeed, strictRings: STRICT_RINGS, rings, wedges, cells, problems };
    if (made < rings) world.wholeRings = made;
    return world;
}

/**
 * The kit each cell of rings 1 to `upTo` is dealt, read ahead without making a place: the world
 * map paints a place's ground before the place is made. A ring's kits come from its own stream, one
 * draw per cell in walking order, by the lean of the cell's wedge ({@link dealKits}, the step itself),
 * so a place made later, alone or with its whole ring, takes the kit read here. Past the world's
 * last ring the reading goes on the same way, for ground no place stands on. The world is read,
 * never changed.
 *
 * @param {object} options
 * @param {{seed: number, wedges: string[]}} options.world
 * @param {object} options.tables normalised world tables
 * @param {number} options.upTo the furthest ring read
 * @returns {Map<string, string|null>} each cell's kit by id, the Hall's cell left out
 */
export function peekKits({ world, tables, upTo }) {
    const runSeed = world?.seed >>> 0;
    const wedges = world?.wedges || [];
    const out = new Map();
    for (let n = 1; n <= upTo; n++) {
        const ring = ringCells(n).map(c => ({ id: cellId(c.q, c.r), ring: n, wedge: wedges[c.side], kit: null }));
        dealKits({ runSeed, tables, ringOf: () => ring }, n);
        for (const cell of ring) out.set(cell.id, cell.kit);
    }
    return out;
}

/**
 * Cells of a world past the rings it holds whole, each as {@link generateWorld} makes it for the
 * whole world: its ring's steps run over the whole ring in memory and only the cells asked for are
 * kept. The world is read, never changed: its seed, extent, wedges, its Hall and, for a ring's
 * price, the ring inside it where the world holds it (the strict rings always), else that ring's
 * origins made the same way.
 *
 * @param {object} options
 * @param {object} options.world a world holding at least its strict rings
 * @param {Iterable<string>} options.ids the cells wanted; one the world holds already, or that lies
 *   outside its rings or inside its strict rings, is left out
 * @param {object} options.tables normalised world tables
 * @param {(originId: string) => string[]} [options.materialsOf]
 * @returns {{cells: object[], problems: object[]}} the new cells in the grid's order, and what their
 *   generation could not meet
 */
export function generateFarCells({ world, ids, tables, materialsOf = () => [] }) {
    if (!tables || !Array.isArray(tables.lines)) throw new TypeError('generateFarCells() needs normalised world tables');
    const held = new Map((world?.cells || []).map(c => [c.id, c]));
    const hall = held.get(HALL_ID);
    const wanted = new Set();
    const rings = new Set();
    for (const id of ids || []) {
        const at = parseCellId(id);
        if (!at || held.has(id) || !hall) continue;
        const n = ringOfCell(at);
        if (n <= STRICT_RINGS || n > world.rings) continue;
        wanted.add(id);
        rings.add(n);
    }
    const runSeed = world?.seed >>> 0;
    const wedges = world?.wedges || [];
    const made = new Map();
    const problems = [];
    for (const n of [...rings].sort((a, b) => a - b)) {
        const own = ringCells(n).map(c => newCell(runSeed, wedges, c));
        const inner = ringCells(n - 1).map(c => held.get(cellId(c.q, c.r)) || made.get(cellId(c.q, c.r)) || null);
        if (n - 1 > STRICT_RINGS && inner.some(c => !c)) {
            const fresh = ringCells(n - 1).map(c => newCell(runSeed, wedges, c));
            wildRingOrigins(contextOf({ runSeed, tables, wedges, cells: fresh, materialsOf, problems: [] }), n - 1);
            fresh.forEach((c, i) => { if (!inner[i]) inner[i] = c; });
        }
        const found = [];
        const ctx = contextOf({ runSeed, tables, wedges, cells: [hall, ...inner.filter(Boolean), ...own], materialsOf, problems: found });
        wildRingOrigins(ctx, n);
        dealKits(ctx, n);
        priceRing(ctx, n);
        makeExtremes(ctx, n);
        for (const cell of own) if (wanted.has(cell.id)) made.set(cell.id, cell);
        problems.push(...found.filter(p => wanted.has(p.cellId)));
    }
    const cells = cellsWithin(world?.rings ?? 0).map(c => made.get(cellId(c.q, c.r))).filter(Boolean);
    return { cells, problems };
}
