// what a world cell's mat holds: its kit's work, its specialty's better things, its chests and its wild oddness (pure)

import { STRICT_RINGS, heroTokensOf, kitById, lineById, KIT_BIOME, DEFAULT_BIOME, kitBiome } from '../../config/worldTablesShape.js';
import { biomeRow, rollBiomeTerrain } from '../../config/biomeTerrain.js';
import { mulberry32, seedFromText } from '../atlas/seededRandom.js';
import { apportion } from '../atlas/Budget.js';
import { rollGround, rangesOf } from '../atlas/GroundMaker.js';
import { recipeOfBiome, WORK_TERRAIN } from '../../config/groundRecipe.js';
import { ORIGIN_ROLE, EXTREME } from './generate.js';

/**
 * A settled place's mat, worked out from its world cell and the world tables (owner, the world map
 * concept's "What goes on a mat"): natural work for about four to six heroes, and room left for building.
 *
 * 1. **The kit** (`kit.work`, heroes per skill) covers most skills in its own balance. A skill's
 *    heroes become Tokens by `heroTokens` (about five veins, four trees, two waters, one camp keep
 *    one hero busy). Its Tokens are the cell's own origins of that skill (its line and its
 *    specialty three times as heavily as a blend), else the everyday ones: that skill's origins of
 *    the earlier rings and the Hall's cell, materials the guild already has.
 * 2. **The specialty** means better things, not more: its skill gets at least `specialtyHeroes` of
 *    work, all of it the cell's own origins of that skill (never the everyday ones), one of them
 *    the rarest origin of its line's table for the ring. A combat specialty makes one of the kit's
 *    camps its boss camp (`kit.bossCamps`).
 * 2b. **Guaranteed camps** (the ring's `camps` the generation gave this cell) stand on the mat
 *    whatever the kit's combat work, and fill that work first: the kit's everyday camps take only
 *    what is left.
 * 3. Work for a skill nothing fills goes to the cell's own line, so the heroes kept busy hold;
 *    every origin the map shows stands on the mat at least once; and past {@link MAX_HEROES} the
 *    kit's largest everyday share gives way.
 * 3b. **The ground leans the work**: on a place made by the terrain shares, a skill whose nodes stand
 *    on a terrain gets more of the kit's work the more of that terrain the place rolled, the heroes
 *    kept busy unchanged ({@link leanedWork}).
 * 4. **Wild extremes**: one origin almost everywhere (`wild.compositionShare` of the nodes), or an
 *    odd layout ({@link LAYOUT_GROUND}).
 * 5. **Terrain**: its biome's row in the world tables (`biomeTerrain.js`): its shares of Grass,
 *    Stone and Water, which the layout rolls from the cell's own seed (`GroundMaker.js`); a wild
 *    place's odd layout instead the inland water shapes it may roll, its sea's share and its Stone
 *    patches, each range rolled once, as every place was made before the shares; **arrival**: the
 *    enemies the place arrives with.
 *
 * The camps, the rare node and the terrain are picked by the cell's own seed, so a cell always
 * writes the same. ⚠️ The terrain rolls on a stream of its own: drawing from the mat's stream would
 * move every camp and rare node after it.
 *
 * Pure: reads only what it is handed. `skillOf(typeId)` is a Token's work skill.
 */

/** The work that is camps rather than nodes. */
export const COMBAT = 'combat';

/** How heavily each kind of origin takes its skill's work: the cell's line and specialty first. */
export const ROLE_WEIGHT = Object.freeze({
    [ORIGIN_ROLE.MAIN]: 3,
    [ORIGIN_ROLE.KEY]: 3,
    [ORIGIN_ROLE.SPECIALTY]: 3,
    [ORIGIN_ROLE.BLEND]: 1,
    [ORIGIN_ROLE.HALL]: 1
});

/** How many heroes' work a cell gets when its kit names none: all of it on its own origins. */
export const DEFAULT_HEROES = 5;

/** The most heroes a mat's natural work keeps busy (owner: four to six); the rest is built. */
export const MAX_HEROES = 6;

export { KIT_BIOME, DEFAULT_BIOME, kitBiome };

/** The odd layouts a wild cell may have (owner: islands, a chasm, mostly water, little building room). */
export const WILD_LAYOUT = Object.freeze({ ISLANDS: 'islands', CHASM: 'chasm', MOSTLY_WATER: 'mostly_water', CRAMPED: 'cramped' });

/**
 * What each odd layout does to the mat: `water` the sea's share and `inland` its inland water,
 * `ridge` a band of Stone across the mat, `stone` outcrops added, `nodes` the nodes multiplied.
 * ⚠️ First values, for the owner's look.
 */
export const LAYOUT_GROUND = Object.freeze({
    [WILD_LAYOUT.ISLANDS]: Object.freeze({ water: 0.4, inland: 'lake' }),
    [WILD_LAYOUT.MOSTLY_WATER]: Object.freeze({ water: 0.45 }),
    [WILD_LAYOUT.CHASM]: Object.freeze({ ridge: true }),
    [WILD_LAYOUT.CRAMPED]: Object.freeze({ stone: 8, nodes: 1.5 })
});

const byText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

/** The everyday origins of `skill` for a cell of tier `tier`: earlier rings' and the Hall's, weighted. */
function everydayOf(skill, tier, tables, skillOf, hallOrigins) {
    const out = new Map();
    for (const id of hallOrigins) if (skillOf(id) === skill) out.set(id, (out.get(id) || 0) + 1);
    for (const line of tables.lines) {
        for (let n = 1; n < tier; n++) {
            for (const o of line.origins[n] || []) {
                if (skillOf(o.id) === skill) out.set(o.id, (out.get(o.id) || 0) + o.weight);
            }
        }
    }
    return out;
}

/** The cell's own origins of `skill`, weighted by role. */
function ownOf(cell, skill, skillOf) {
    const out = new Map();
    for (const o of cell.origins || []) {
        if (skillOf(o.id) !== skill) continue;
        out.set(o.id, Math.max(out.get(o.id) || 0, ROLE_WEIGHT[o.role] ?? 1));
    }
    return out;
}

/** The rarest origin of the specialty's line for a tier: the lowest weight, the first listed of a tie. */
function rarestOf(tables, skill, tier, skillOf) {
    const line = tables.lines.find(l => l.skill === skill);
    let best = null;
    for (const o of line?.origins[tier] || []) {
        if (skillOf(o.id) !== skill) continue;
        if (!best || o.weight < best.weight) best = o;
    }
    return best?.id || null;
}

/** Add `n` of `typeId` to a node map. */
const addTo = (map, typeId, n) => {
    if (n > 0) map.set(typeId, (map.get(typeId) || 0) + n);
};

/** How many Tokens `heroes` of `skill` is: at least one for any work at all. */
function tokensFor(tables, skill, heroes) {
    return heroes > 0 ? Math.max(1, Math.round(heroes * heroTokensOf(tables, skill))) : 0;
}

/**
 * The mat a cell writes.
 *
 * @param {object} cell a world cell (`generate.js`)
 * @param {object} tables normalised world tables
 * @param {object} lookups
 * @param {(typeId: string) => string|null} lookups.skillOf a Token's work skill
 * @param {string[]} [lookups.hallOrigins] the Hall's cell's origins (the Starter Camp's)
 * @param {boolean} [lookups.lean] false: the kit's work as it is, not leaned by the ground (a measure's baseline)
 * @returns {{
 *   biome: string, shares: {grass: number[], stone: number[], water: number[]}|null, groundSeed: number,
 *   heroes: Record<string, number>, work: Record<string, number>,
 *   nodes: {typeId: string, count: number, skill: string|null}[],
 *   camps: {typeId: string, count: number}[],
 *   arrival: {typeId: string, count: number}[],
 *   stone: {outcrops: number, ridge: boolean}, water: number, inland: string|string[],
 *   rare: string|null, extreme: object|null
 * }}
 */
export function cellMat(cell, tables, { skillOf = () => null, hallOrigins = [], lean = true } = {}) {
    const tier = Math.min(Math.max(1, cell?.ring || 1), STRICT_RINGS);
    const kit = kitById(tables, cell?.kit);
    const random = mulberry32(seedFromText(`${cell?.seed >>> 0}|mat`));
    const specialty = cell?.specialty || null;
    const extreme = cell?.extreme || null;
    // A wild place's odd layout keeps the ground it was made with before the terrain shares: it may break them.
    const odd = extreme?.kind === EXTREME.LAYOUT;
    const biome = kitBiome(tables, cell?.kit);
    const row = biomeRow(tables, biome);
    const shares = odd ? null : (row.shares || biomeRow(null, biome).shares);

    const heroes = { ...(kit?.work || {}) };
    if (!Object.keys(heroes).length) {
        const line = lineById(tables, cell?.wedge);
        if (line?.skill) heroes[line.skill] = DEFAULT_HEROES;
    }
    if (specialty) heroes[specialty] = Math.max(heroes[specialty] || 0, tables.specialtyHeroes ?? 1);

    const nodes = new Map();
    const skillOfNode = new Map();
    const camps = new Map();
    let leftover = 0;
    let rare = null;
    let bossCamp = null;
    const fromHeroes = (skill, h) => tokensFor(tables, skill, h);
    const guaranteed = [...new Set((cell?.camps || []).filter(id => typeof id === 'string' && id))];
    // A skill's natural nodes: the cell's own origins of it, else (never for the specialty) the everyday ones.
    const poolOf = (skill) => {
        const own = ownOf(cell, skill, skillOf);
        return skill === specialty || own.size ? own : everydayOf(skill, tier, tables, skillOf, hallOrigins);
    };
    const work = lean && shares
        ? leanedWork(heroes, rolledTargets(biome, shares, cell?.seed >>> 0), shares, {
            tables, specialty, leans: (skill) => poolOf(skill).size > 0
        })
        : null;

    for (const skill of Object.keys(heroes).sort(byText)) {
        const count = work?.tokens[skill] ?? tokensFor(tables, skill, heroes[skill]);
        if (!count) continue;
        if (skill === COMBAT) {
            const everyday = kit?.camps || [];
            const boss = specialty === COMBAT ? (kit?.bossCamps || []) : [];
            let left = count - guaranteed.length;
            if (boss.length) {
                bossCamp = boss[Math.floor(random() * boss.length)];
                addTo(camps, bossCamp, 1);
                left--;
            }
            for (let i = 0; i < left && everyday.length; i++) addTo(camps, everyday[Math.floor(random() * everyday.length)], 1);
            continue;
        }
        const pool = poolOf(skill);
        if (skill === specialty) {
            const candidate = rarestOf(tables, skill, tier, skillOf);
            if (candidate && !pool.has(candidate) && count > 1) {
                rare = candidate;
                addTo(nodes, rare, 1);
                skillOfNode.set(rare, skill);
            }
        }
        const want = rare && skill === specialty ? count - 1 : count;
        if (!pool.size) {
            leftover += heroes[skill] * want / count;
            continue;
        }
        for (const [typeId, n] of Object.entries(apportion(Object.fromEntries(pool), want))) {
            addTo(nodes, typeId, n);
            skillOfNode.set(typeId, skill);
        }
    }

    for (const id of guaranteed) addTo(camps, id, 1);

    // Work nothing could fill goes to the cell's own line, as heroes, so the heroes kept busy hold.
    if (leftover > 0) {
        const own = new Map();
        for (const o of cell?.origins || []) if (o.role !== ORIGIN_ROLE.BLEND) own.set(o.id, ROLE_WEIGHT[o.role] ?? 1);
        if (!own.size) for (const o of cell?.origins || []) own.set(o.id, 1);
        const weight = [...own.values()].reduce((a, b) => a + b, 0);
        for (const [typeId, w] of [...own].sort(([a], [b]) => byText(a, b))) {
            const skill = skillOf(typeId);
            addTo(nodes, typeId, fromHeroes(skill, leftover * w / weight));
            if (!skillOfNode.has(typeId)) skillOfNode.set(typeId, skill);
        }
    }

    // Every origin the map shows stands on the mat: one its kit gave no Token gets one (half a
    // hero's work when its skill is none of the kit's).
    for (const o of cell?.origins || []) {
        if (nodes.has(o.id)) continue;
        const skill = skillOf(o.id);
        addTo(nodes, o.id, heroes[skill] ? 1 : Math.max(1, Math.round(heroTokensOf(tables, skill) / 2)));
        skillOfNode.set(o.id, skill);
    }

    // At most `MAX_HEROES` of natural work: the largest share of nodes that is not the
    // specialty's gives way first, then, if that is not enough, the specialty's own; never an
    // origin's or the rare node's last Token.
    const busyNow = () => busyOf(nodes, skillOfNode, camps, tables);
    const keep = new Set([...(cell?.origins || []).map(o => o.id), ...(rare ? [rare] : [])]);
    for (const spareSpecialty of [true, false]) {
        for (let guard = 0; guard < 500 && busyNow() > MAX_HEROES + 1e-9; guard++) {
            let cut = null;
            for (const [typeId, n] of nodes) {
                const skill = skillOfNode.get(typeId);
                if ((spareSpecialty && skill === specialty) || n <= (keep.has(typeId) ? 1 : 0)) continue;
                const load = n / heroTokensOf(tables, skill);
                if (!cut || load > cut.load || (load === cut.load && byText(typeId, cut.typeId) < 0)) cut = { typeId, load };
            }
            if (!cut) break;
            nodes.set(cut.typeId, nodes.get(cut.typeId) - 1);
            if (!nodes.get(cut.typeId)) nodes.delete(cut.typeId);
        }
    }
    // Last, when camps alone keep it over: the camps give way, the most of one kind first, never
    // the specialty's boss camp or a guaranteed camp's last.
    for (let guard = 0; guard < 100 && busyNow() > MAX_HEROES + 1e-9; guard++) {
        const cut = [...camps].filter(([id, n]) => n > (id === bossCamp || guaranteed.includes(id) ? 1 : 0))
            .sort(([a, x], [b, y]) => y - x || byText(a, b))[0];
        if (!cut) break;
        camps.set(cut[0], cut[1] - 1);
        if (!camps.get(cut[0])) camps.delete(cut[0]);
    }

    const ground = odd ? (LAYOUT_GROUND[extreme.layout] || {}) : {};
    let counts = Object.fromEntries(nodes);
    const total = Object.values(counts).reduce((a, b) => a + b, 0);

    // One origin almost everywhere: the focus takes its share, the rest keep their balance.
    if (extreme?.kind === EXTREME.COMPOSITION && extreme.focus && total > 0) {
        const focus = Math.round(total * (tables.wild?.compositionShare ?? 0.75));
        const rest = { ...counts };
        delete rest[extreme.focus];
        counts = { ...apportion(rest, total - focus), [extreme.focus]: focus };
        if (!skillOfNode.has(extreme.focus)) skillOfNode.set(extreme.focus, skillOf(extreme.focus));
    }
    if (ground.nodes > 1 && total > 0) counts = apportion(counts, Math.round(total * ground.nodes));

    const terrain = rollBiomeTerrain(row, mulberry32(seedFromText(`${cell?.seed >>> 0}|terrain`)));

    const list = (map) => [...map].map(([typeId, count]) => ({ typeId, count }));
    return {
        biome,
        shares: shares ? { grass: [...shares.grass], stone: [...shares.stone], water: [...shares.water] } : null,
        groundSeed: (cell?.seed >>> 0),
        heroes,
        work: work ? { ...work.heroes } : { ...heroes },
        nodes: Object.entries(counts).filter(([, n]) => n > 0).sort(([a], [b]) => byText(a, b))
            .map(([typeId, count]) => ({ typeId, count, skill: skillOfNode.get(typeId) ?? null })),
        camps: list(camps),
        arrival: (cell?.arrival || []).map(r => ({ ...r })),
        stone: { outcrops: terrain.stone + (ground.stone || 0), ridge: !!ground.ridge },
        water: Number.isFinite(ground.water) ? ground.water : terrain.sea,
        inland: ground.inland || [...row.water],
        rare,
        extreme
    };
}

/**
 * A place's rolled shares of Grass, Stone and Water in percent (`GroundMaker.rollGround`'s, the same the layout
 * makes the ground with and the world map's dials show), from its biome's ranges and its seed: no mat is laid.
 */
function rolledTargets(biome, shares, seed) {
    const recipe = recipeOfBiome(biome, shares);
    const ranges = rangesOf(shares, recipe.shares);
    return { targets: rollGround(recipe, ranges, seed).targets, ranges };
}

/**
 * Natural nodes lean with the ground (owner): the work of each skill whose nodes stand on a terrain
 * (`WORK_TERRAIN`) is scaled by `1 + SHARE_LEAN × (rolled share / usual share − 1)` of its terrain, the
 * usual being the middle of the biome's range, then all of them together are scaled back to the kit's
 * total, so the heroes kept busy stay the same: a stonier place gets more veins and fewer trees. Only work
 * that becomes nodes leans (`leans`): fishing, with no nodes of its own today, does not. The specialty keeps
 * its floor. Tokens are then whole numbers chosen together: each skill's nearest, then, while the heroes
 * they keep busy are off what the kit's own Tokens keep busy by more than {@link WORK_HOLD}, one Token at a
 * time towards it, on the skill whose leaned share wants that step most.
 *
 * @returns {{heroes: Record<string, number>, tokens: Record<string, number>, factors: Record<string, number>}|null}
 *   null when no skill leans
 */
function leanedWork(heroes, rolled, shares, { tables, specialty, leans }) {
    const skills = Object.keys(heroes).filter(k => WORK_TERRAIN[k] && heroes[k] > 0 && leans(k)).sort(byText);
    if (!skills.length) return null;
    const factors = {};
    for (const t of ['grass', 'stone', 'water']) {
        const [lo, hi] = rolled.ranges[t];
        const usual = (lo + hi) / 2;
        factors[t] = usual > 0 ? Math.max(0.1, 1 + SHARE_LEAN * (rolled.targets[t] / usual - 1)) : 1;
    }
    const out = { ...heroes };
    const total = skills.reduce((n, k) => n + heroes[k], 0);
    const raw = skills.reduce((n, k) => n + heroes[k] * factors[WORK_TERRAIN[k]], 0);
    for (const k of skills) out[k] = heroes[k] * factors[WORK_TERRAIN[k]] * total / raw;
    const floor = tables.specialtyHeroes ?? 1;
    if (specialty && skills.includes(specialty) && out[specialty] < floor) {
        const others = total - out[specialty];
        if (total - floor <= 0 || others <= 0) return null;
        for (const k of skills) out[k] = k === specialty ? floor : out[k] * (total - floor) / others;
    }
    const per = (k) => heroTokensOf(tables, k);
    const tokens = {};
    let goal = 0;
    for (const k of skills) {
        tokens[k] = Math.max(1, Math.round(out[k] * per(k)));
        goal += tokensFor(tables, k, heroes[k]) / per(k);
    }
    const busy = () => skills.reduce((n, k) => n + tokens[k] / per(k), 0);
    for (let guard = 0; guard < 4 * skills.length; guard++) {
        const off = busy() - goal;
        if (Math.abs(off) <= WORK_HOLD + 1e-9) break;
        let best = null;
        const step = off > 0 ? -1 : 1;
        for (const k of skills) {
            if (tokens[k] + step < 1) continue;
            const after = Math.abs(off + step / per(k));
            if (after >= Math.abs(off) - 1e-12) continue;
            // The skill whose own leaned share wants the step most, so the lean survives the holding.
            const pull = step * (out[k] * per(k) - tokens[k]);
            if (!best || pull > best.pull + 1e-12 || (Math.abs(pull - best.pull) <= 1e-12 && after < best.after)) best = { k, after, pull };
        }
        if (!best) break;
        tokens[best.k] += step;
    }
    return { heroes: out, tokens, factors };
}

/**
 * How strongly a skill's work follows its terrain's share: 1 is in proportion (a place a tenth stonier
 * than usual gets about a tenth more mining before the total is held), 0 none. ⚠️ First value, for the
 * balancer.
 */
export const SHARE_LEAN = 1;

/**
 * The most the heroes a place's leaned nodes keep busy may differ from what the kit's own would, in heroes:
 * a quarter, under one Token's worth of farming (a third) or fishing (a half), so the lean is not rounded away.
 */
export const WORK_HOLD = 0.25;

/** The heroes nodes and camps keep busy: each skill's Tokens over what one hero keeps busy. */
function busyOf(nodes, skillOfNode, camps, tables) {
    let sum = 0;
    for (const [typeId, n] of nodes) sum += n / heroTokensOf(tables, skillOfNode.get(typeId));
    let campCount = 0;
    for (const n of camps.values()) campCount += n;
    return sum + campCount / heroTokensOf(tables, COMBAT);
}

/** The heroes a mat's natural work keeps busy: each skill's Tokens over what one hero keeps busy. */
export function busyHeroes(mat, tables) {
    return busyOf(new Map(mat.nodes.map(n => [n.typeId, n.count])), new Map(mat.nodes.map(n => [n.typeId, n.skill])),
        new Map(mat.camps.map(c => [c.typeId, c.count])), tables);
}
