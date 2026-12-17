// the encyclopedia's flowchart: what flows into an entry and out of it, grown a step at a time, and where each box sits

import { HOW, COMBAT, itemKey, tokenKey, recipeKey, parseKey } from '../../../systems/progression/ledger/engine.js';
import { stationSkillOf } from '../../../systems/effects/statements.js';
import { getSkill, isCombatSkill } from '../../../config/registries/skillRegistry.js';
import { t } from '../../../i18n/index.js';
import { copiesText, countFull } from '../../../utils/Formatters.js';
import { KIND, EVENT_WAY } from './encyclopediaModel.js';
import { usedItemOfSource } from '../../../config/registries/itemUse.js';
import { withArticle } from '../../../systems/effects/toolNames.js';

/**
 * The chart reads left to right around the entry it starts from: its **ways in** come from the
 * left, one stacked "or" branch each, the most usual first; its **uses** go out to the right. A box
 * is something the player acts on: an item, a Token a hero works, an enemy and its camp, a station,
 * a map. A Token that only waits to grow into another (a sapling, a sprout, a stump) is no box: it
 * folds into a grow mark on the line. A crafted thing's way in is its ingredients and the station
 * that makes it: that station when one does, else a station type of just the stations that do.
 * What a step asks of a hero (a skill and level) sits on its line; a drop's odds sit on the
 * dropping box.
 *
 * A box on the left grows further left, one on the right further right; its **far side** (a left
 * box's other uses, a right box's other ways in) opens in place, between it and its neighbour:
 * the box moves out a column per column its far side takes, and the line to its neighbour runs
 * through. Clicking an open box folds both. Reads the encyclopedia only.
 */

/** How many ways in, or uses, a node shows before its stem count opens the rest. */
export const SHOWN_AT_FIRST = 8;

/** The start's id: every other node's id is its path from here. */
export const ROOT = 's';

/** The kind of a station-type entry: the stations that make one recipe (Smithing: Furnace, Iron Furnace). */
export const STATIONS = 'stations';

/** A way in from a station type to one of its stations. */
const MEMBER = 'member';

/** A use of a Token that another one's growing needs standing beside it. */
const NEARBY = 'growNearby';

/** Ways in that a guild repeats (a station, a vein, a place's Tokens): the usual ones, before chance and finds. */
const REPEATED = new Set([
    HOW.CRAFT, HOW.STATION, HOW.BUILD, HOW.WORK, HOW.CATCH, HOW.TRICKLE, HOW.UPGRADE,
    HOW.SPAWN, HOW.GROW, HOW.REGROW, HOW.WORLD, HOW.USE, HOW.THEFT, HOW.SELL
]);
const BY_CHANCE = new Set([HOW.DROP, HOW.BONUS, EVENT_WAY]);

/** Ways the player cannot take again (the opening Bank, the Starter Camp): off the chart, named in the card. */
const ONE_OFF = new Set([HOW.STARTER_BANK, HOW.STARTER_TOOL, HOW.STARTER_CAMP, HOW.HALL]);

/** Ways no hero takes: a spawner spawns, a stage grows, the Shop sells, an event lands, an item is used or sold from the Bank. */
const NO_HERO = new Set([HOW.SPAWN, HOW.GROW, HOW.REGROW, HOW.TRICKLE, HOW.SHOP, HOW.UPGRADE, MEMBER, EVENT_WAY, HOW.USE, HOW.SELL]);

/** Ways whose box says how many a cycle gives, as the card's Makes and Drops do. A catch lands one: its odds say it. */
const COUNTED = new Set([HOW.WORK, HOW.DROP, HOW.CRAFT, HOW.BONUS, HOW.TRICKLE, HOW.USE, HOW.THEFT]);

/** How deep growing stages fold (a stump grows a sapling grows a tree). */
const FOLD_DEPTH = 4;

const finite = (n, fallback) => (Number.isFinite(n) ? n : fallback);
const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');

/** The rows that say where a recipe is run: at a station, built on a Foundation, planted on one. */
const RUN_AT = new Set([HOW.STATION, HOW.BUILD, HOW.PLANT]);

/** Where a recipe is run, the first-reached station first, then by name: the station or Foundation rows. */
function stationsOf(book, key) {
    const rows = book.sourcesOf(key).filter(r => RUN_AT.has(r.how) && book.entryOf(r.via));
    const first = book.reachOf(key)?.via;
    return [...rows].sort((a, b) => (a.via === first ? 0 : 1) - (b.via === first ? 0 : 1) || book.nameOf(a.via).localeCompare(book.nameOf(b.via)));
}

const memo = new WeakMap();
const store = (book) => {
    if (!memo.has(book)) memo.set(book, { in: new Map(), out: new Map(), types: null, stationOf: new Map() });
    return memo.get(book);
};
const cached = (book, side, key, make) => {
    const map = store(book)[side];
    if (!map.has(key)) map.set(key, make());
    return map.get(key);
};

/** A station type's name: "Smithing Station"; a building's "Foundation". */
const stationTypeName = (skill) => (skill === 'construction'
    ? t('encyclopedia.foundation')
    : t('encyclopedia.stationType', { skill: getSkill(skill)?.name || capital(skill) }));

/**
 * Where a recipe is made, as the key of one entry: the station itself when only one makes it (the
 * Iron Furnace's Stone Foundation), else a station type of just the stations that make it, named
 * for its skill. Null for a recipe nothing offers.
 */
function stationOfRecipe(book, key) {
    const s = store(book);
    if (s.stationOf.has(key)) return s.stationOf.get(key);
    const def = book.entryOf(key)?.def;
    const rows = def?.skill ? stationsOf(book, key) : [];
    const members = [...new Set(rows.map(r => r.via))];
    let station = null;
    if (members.length === 1) station = { key: members[0], single: true };
    else if (members.length > 1) {
        const id = `station:${def.skill}:${members.map(k => parseKey(k).id).sort().join('+')}`;
        // A planting is any skill's, so Foundations of its kind are "Foundation", not its skill's stations.
        const name = rows.every(r => r.how === HOW.PLANT) ? t('encyclopedia.foundation') : stationTypeName(def.skill);
        station = { key: id, kind: STATIONS, id, name, def: { skill: def.skill }, members };
    }
    s.stationOf.set(key, station);
    return station;
}

/** Every station type, by key (built once per encyclopedia, from every recipe). */
function stationTypes(book) {
    const s = store(book);
    if (!s.types) {
        s.types = new Map();
        for (const recipe of book.byKind[KIND.RECIPE]) {
            const station = stationOfRecipe(book, recipe.key);
            if (station && !station.single && !s.types.has(station.key)) s.types.set(station.key, station);
        }
    }
    return s.types;
}

/** The entry behind any chart key: an item, Token, enemy, recipe, or a station type. */
export function entryOfKey(book, key) {
    return book.entryOf(key) ?? (typeof key === 'string' && key.startsWith('station:') ? stationTypes(book).get(key) ?? null : null);
}

/** The thing a recipe makes, when it makes one thing; else the recipe itself (it makes several). */
export function madeBy(book, key) {
    const outs = book.givesOf(key).filter(g => g.how === HOW.CRAFT && book.entryOf(g.key));
    return outs.length === 1 ? outs[0].key : key;
}

/** The record an item's price comes from (`valueSource`), as a key: the owner's usual way to have it. An item's Use names the item used. */
function anchorOf(book, entry) {
    const id = entry?.kind === KIND.ITEM ? entry.def?.valueSource : null;
    if (typeof id !== 'string' || !id) return null;
    const used = usedItemOfSource(id);
    if (used) return book.entryOf(itemKey(used)) ? itemKey(used) : null;
    if (book.entryOf(recipeKey(id))) return recipeKey(id);
    if (book.entryOf(tokenKey(id))) return tokenKey(id);
    return null;
}

const usualness = (row) => (row.oneOff ? 2 : row.maybe ? 1 : REPEATED.has(row.how) ? 0 : BY_CHANCE.has(row.how) ? 1 : 3);
const chanceOf = (row) => finite(row.chance, 1);

/** The words for a way with no box on its left, or a one-off start: a key under `encyclopedia.via`. */
function captionOf(how) {
    return {
        [HOW.STARTER_BANK]: 'starterBank', [HOW.STARTER_TOOL]: 'starterTool', [HOW.STARTER_CAMP]: 'starterCamp',
        [HOW.HALL]: 'guildHall', [HOW.SHOP]: 'shop', [EVENT_WAY]: 'event', [HOW.SELL]: 'sell'
    }[how] ?? null;
}

const blankWay = () => ({
    how: null, recipe: null, from: null, fromAmount: null, inputs: [], to: null,
    chance: null, takes: null, makes: null, caption: null, captionArgs: null, through: null, regrow: false,
    place: null, yields: null, rare: false, slot: null, ranks: null, star: null, toolKind: null, bait: null,
    gate: null, hideout: null
});

/**
 * How many one cycle of a row gives, as the card shows it (`{ min, max }`), or null where the card
 * shows none: a catch (each lands one: its odds say it), a rare find of one (the card's Rare finds),
 * a spawn, a growth, a place.
 */
function yieldsOf(row) {
    if (!Number.isFinite(row?.min) || !Number.isFinite(row?.max)) return null;
    if (row.rare) return row.min === 1 && row.max === 1 ? null : { min: row.min, max: row.max };
    return COUNTED.has(row.how) ? { min: row.min, max: row.max } : null;
}

/** A theft's level: the camp's Crime level its rule asks (`gates`). */
function theftGate(row) {
    const top = (row.gates || []).reduce((a, g) => (!a || g.level > a.level ? g : a), null);
    return top ? { skill: requirementSkill(top.skill), level: top.level } : null;
}

/** What a row adds to its way beside the box: its amount, a rare find, a catch's tool and bait, a Hall track's ranks, a theft's level and Hideout. */
function rowFacts(book, row) {
    const pool = row.how === HOW.CATCH && row.toolKind;
    const theft = row.how === HOW.THEFT;
    return {
        gate: theft ? theftGate(row) : null,
        hideout: theft && row.hideout ? book.nameOf(row.hideout) : null,
        yields: yieldsOf(row),
        rare: row.rare === true,
        slot: row.slot ?? null,
        ranks: Array.isArray(row.ranks) ? row.ranks : null,
        star: row.star?.name ?? null,
        toolKind: pool ? row.toolKind : null,
        bait: pool && row.bait ? book.nameOf(row.bait) : null
    };
}

/** An amount as a box shows it: "×6", "×2–4", as the card's. */
export function yieldText(yields) {
    if (!yields) return null;
    return yields.min === yields.max ? copiesText(yields.min) : `${copiesText(yields.min)}–${countFull(yields.max)}`;
}

/** Ranks whose amount moves: the first, then each that pays a different amount from the one before. */
function rankSteps(ranks) {
    const out = [];
    for (const r of ranks || []) if (!out.length || out[out.length - 1].quantity !== r.quantity) out.push(r);
    return out;
}

/**
 * A Guild Hall track's ranks in words, reference-style ("rank 1 ×2, rank 2 ×5, rank 3 ×8"): each rank
 * whose amount moves. `short`, for a box's two lines, names "rank" once ("rank 1 ×2, 2 ×5, 3 ×8") and
 * keeps a longer list to its first and last ("rank 1 ×10 … 10 ×100").
 */
export function ranksText(ranks, { short = false } = {}) {
    const steps = rankSteps(ranks);
    const amount = (r) => copiesText(r.quantity);
    const named = (r) => t('encyclopedia.rankAmount', { rank: r.rank, amount: amount(r) });
    if (!short) return steps.map(named).join(', ');
    if (!steps.length) return '';
    const bare = (r) => t('encyclopedia.rankAmountShort', { rank: r.rank, amount: amount(r) });
    if (steps.length <= 3) return [named(steps[0]), ...steps.slice(1).map(bare)].join(', ');
    return `${named(steps[0])} … ${bare(steps[steps.length - 1])}`;
}

/**
 * The world cells that place `key`, as ways in: one per ring every world holds it at (its wedge
 * named when only one wedge does), and, before the first of those, the first ring only some worlds
 * hold it at. `place.wedges` are the cells, likeliest first; `place.maybe` that only some worlds do.
 */
function worldWays(book, rows) {
    const byRing = new Map();
    for (const row of rows) {
        const place = book.placeOf(row.via);
        if (!place) continue;
        const at = byRing.get(place.ring) || { sure: [], maybe: [] };
        at[row.maybe ? 'maybe' : 'sure'].push(place);
        byRing.set(place.ring, at);
    }
    const rings = [...byRing.keys()].sort((a, b) => a - b);
    const firstSure = rings.find(ring => byRing.get(ring).sure.length) ?? Infinity;
    const firstMaybe = rings.find(ring => byRing.get(ring).maybe.length && ring < firstSure);
    const way = (ring, places, maybe) => {
        const lines = [...new Set(places.map(p => p.lineName))];
        const one = lines.length === 1;
        return {
            ...blankWay(), how: HOW.WORLD,
            caption: `${maybe ? 'someWorlds' : 'world'}${one ? 'Line' : 'Ring'}`,
            captionArgs: one ? { line: lines[0], ring } : { ring },
            place: { ring, maybe, wedges: places.map(p => p.key), line: one ? lines[0] : null }
        };
    };
    const out = [];
    if (firstMaybe != null) out.push(way(firstMaybe, byRing.get(firstMaybe).maybe, true));
    for (const ring of rings) if (byRing.get(ring).sure.length) out.push(way(ring, byRing.get(ring).sure, false));
    return out;
}

/** A recipe's inputs as the ledger spends them (a crop's seed per harvest), else as authored. */
function recipeInputs(book, key, row = null) {
    const inputs = row?.inputs
        ?? stationsOf(book, key)[0]?.inputs
        ?? (Array.isArray(book.entryOf(key)?.def?.inputs) ? book.entryOf(key).def.inputs : [])
            .filter(i => typeof i?.itemId === 'string')
            .map(i => ({ key: itemKey(i.itemId), quantity: Math.max(0, finite(Number(i.quantity), 1)) }));
    return inputs.filter(i => book.entryOf(i.key));
}

/** One way in from a `sourcesOf` row. */
function wayIn(book, row) {
    const way = { ...blankWay(), how: row.how, chance: row.chance, caption: captionOf(row.how), ...rowFacts(book, row) };
    if (row.how === EVENT_WAY) {
        if (row.event?.renamed) Object.assign(way, { caption: 'eventNamed', captionArgs: { name: row.event.name } });
        return way;
    }
    if (row.star) Object.assign(way, { caption: 'hallStar', captionArgs: { star: row.star.name } });
    if (row.how === HOW.CRAFT) {
        way.recipe = row.via;
        way.from = stationOfRecipe(book, row.via)?.key ?? null;
        way.makes = finite(row.perCycle, 1) > 0 ? finite(row.perCycle, 1) : 1;
        way.inputs = recipeInputs(book, row.via, row);
        return way;
    }
    if (ONE_OFF.has(row.how)) return way;
    const inputs = (row.inputs || []).filter(i => i.key !== row.via && book.entryOf(i.key));
    if (row.how === HOW.SHOP) {
        way.inputs = inputs;
        return way;
    }
    way.from = row.via && book.entryOf(row.via) ? row.via : null;
    // A catch's tool is held, never used up: it stands last on the way, after the bait.
    way.inputs = row.tool && book.entryOf(row.tool) ? [...inputs, { key: row.tool, quantity: null, held: true }] : inputs;
    return way;
}

/** A Token nobody works that only grows into another after a while: a sapling, a sprout, a stump. */
export function isGrowingStage(book, key) {
    const entry = book.entryOf(key);
    return entry?.kind === KIND.TOKEN && typeof entry.def?.grows?.into === 'string' && !!entry.def.grows.into && !entry.def?.config?.skill;
}

/**
 * Ways in with every growing stage folded: a way from a sapling becomes the ways to the sapling
 * (the forest that plants it, with its seed), `through` the sapling; a way that comes back to the
 * entry itself (its stump, fed a seedling, grows back) keeps only its cost, marked `regrow`.
 */
function foldStages(book, key, ways) {
    const out = [];
    const unfold = (way, through, depth) => {
        if (!way.from || !isGrowingStage(book, way.from)) {
            out.push(through.length ? { ...way, through } : way);
            return;
        }
        if (depth >= FOLD_DEPTH) return;
        for (const row of book.sourcesOf(way.from)) {
            const deeper = wayIn(book, row);
            unfold({ ...deeper, inputs: [...deeper.inputs, ...way.inputs] }, [way.from, ...through], depth + 1);
        }
    };
    for (const way of ways) unfold(way, [], 0);
    return out.map(w => (w.from === key && w.through ? regrowWay(book, w) : w));
}

/**
 * A way back to the entry from what it leaves behind. With nothing to feed it the way has no box on
 * its left, so its caption names the stage it regrows from.
 */
function regrowWay(book, way) {
    const regrow = { ...way, from: null, how: HOW.REGROW, regrow: true };
    if (way.inputs.length) return regrow;
    return { ...regrow, caption: 'regrowFrom', captionArgs: { stage: withArticle(book.nameOf(way.through[0])) } };
}

/**
 * Every way to have `key`, the most usual first: the one its price comes from (`valueSource`),
 * then the way the guild first reaches it, then the repeated ways (a recipe, a vein, a world cell) before
 * drops, one-off finds and the rest (the Shop), then the likelier, then by name. Growing stages fold
 * away; one-off starts leave (`oneOffWays` names them). A recipe is one way however many stations
 * make it; a recipe entry's own way is its station and inputs; a station type's ways are its stations.
 */
export function waysIn(book, key) {
    return cached(book, 'in', key, () => {
        const entry = entryOfKey(book, key);
        if (!entry) return [];
        if (entry.kind === STATIONS) {
            return [...entry.members]
                .sort((a, b) => book.nameOf(a).localeCompare(book.nameOf(b)))
                .map(member => ({ ...blankWay(), how: MEMBER, from: member }));
        }
        if (entry.kind === KIND.RECIPE) {
            return [{ ...blankWay(), how: HOW.CRAFT, recipe: key, from: stationOfRecipe(book, key)?.key ?? null, inputs: recipeInputs(book, key) }];
        }
        const anchor = anchorOf(book, entry);
        const first = book.reachOf(key)?.rule;
        const rank = (row) => [
            row.via && row.via === anchor ? 0 : 1,
            // Selling is one row for the ledger's rule per item sold.
            first && first.how === row.how && (first.via === row.via || row.how === HOW.SELL) ? 0 : 1,
            usualness(row),
            -chanceOf(row)
        ];
        const name = (row) => (row.via ? book.nameOf(row.via) : '');
        const rows = book.sourcesOf(key)
            .filter(row => !ONE_OFF.has(row.how))
            .map((row, i) => ({ row, i, rank: rank(row) }))
            .sort((a, b) => {
                for (let k = 0; k < a.rank.length; k++) if (a.rank[k] !== b.rank[k]) return a.rank[k] - b.rank[k];
                return name(a.row).localeCompare(name(b.row)) || a.i - b.i;
            })
            .map(({ row }) => row);
        // The world's cells stand together, where the likeliest of them ranks.
        const world = worldWays(book, rows.filter(row => row.how === HOW.WORLD));
        const ways = [];
        for (const row of rows) {
            if (row.how !== HOW.WORLD) ways.push(wayIn(book, row));
            else if (world.length) ways.push(...world.splice(0));
        }
        return foldStages(book, key, ways);
    });
}

/** The one-off starts `key` had (the opening Bank, the Starter Camp), as `encyclopedia.via` keys. */
export function oneOffWays(book, key) {
    return [...new Set(book.sourcesOf(key).filter(r => ONE_OFF.has(r.how)).map(r => captionOf(r.how)).filter(Boolean))];
}

/**
 * Everything `key` goes into or gives, each once: what spends it (a recipe's output, the Token it
 * is spent working), what it gives (a vein's ore, an enemy's drops, a station's recipes; a station
 * type gives what its stations make). A growing stage it goes into is skipped for what that grows
 * into (`through` it). Likelier first, then the lower level, then by name.
 */
export function waysOut(book, key) {
    return cached(book, 'out', key, () => {
        const entry = entryOfKey(book, key);
        if (!entry) return [];
        const out = [];
        if (entry.kind === STATIONS) {
            for (const member of entry.members) {
                for (const g of book.givesOf(member)) {
                    if (RUN_AT.has(g.how)) out.push({ ...blankWay(), how: g.how, recipe: g.key, to: madeBy(book, g.key), gives: true });
                }
            }
        }
        for (const u of book.usesOf(key)) {
            const way = { ...blankWay(), how: u.nearby ? NEARBY : u.how };
            if (u.how === HOW.CRAFT) {
                way.recipe = u.by;
                way.to = madeBy(book, u.by);
            } else {
                way.to = u.by;
            }
            way.takes = Number.isFinite(u.quantity) ? u.quantity : null;
            out.push(way);
        }
        for (const g of book.givesOf(key)) {
            const way = { ...blankWay(), how: g.how, chance: g.chance, gives: true, ...rowFacts(book, g) };
            if (RUN_AT.has(g.how)) {
                way.recipe = g.key;
                way.to = madeBy(book, g.key);
            } else {
                way.to = g.key;
                if (g.how === HOW.CRAFT) way.makes = finite(g.perCycle, 1);
            }
            out.push(way);
        }
        for (const way of out) {
            const through = [];
            while (way.to && isGrowingStage(book, way.to) && through.length < FOLD_DEPTH) {
                through.push(way.to);
                way.to = tokenKey(book.entryOf(way.to).def.grows.into);
            }
            if (through.length) way.through = through;
        }
        // One box per thing; a thing it gives twice (its outputs and its rare table, two catch pools) twice.
        const shownBy = new Map();
        const givesShown = new Set();
        const kept = out.filter(w => {
            if (!w.to || !book.entryOf(w.to) || w.to === key) return false;
            const give = w.gives ? `${w.to}|${w.how}|${w.slot}` : null;
            const first = !shownBy.has(w.to);
            if (!first && !(give && shownBy.get(w.to) === 'give' && !givesShown.has(give))) return false;
            if (first) shownBy.set(w.to, w.gives ? 'give' : 'use');
            if (give) givesShown.add(give);
            return true;
        });
        const chance = (w) => finite(w.chance, 1);
        const level = (w) => requirementOf(book, w.to, w.recipe)?.level ?? 0;
        return kept
            .map((w, i) => ({ w, i }))
            .sort((a, b) => chance(b.w) - chance(a.w)
                || level(a.w) - level(b.w)
                || book.nameOf(a.w.to).localeCompare(book.nameOf(b.w.to))
                || a.i - b.i)
            .map(({ w }) => w);
    });
}

/** A skill as a requirement names it: any fighting style is Combat. */
const requirementSkill = (skill) => (skill === COMBAT || isCombatSkill(skill) ? COMBAT : skill);

/** A recipe's skill and level, with the stations that make it (named on hover). */
function recipeRequirement(book, key) {
    const def = book.entryOf(key)?.def;
    if (!def?.skill) return null;
    return {
        skill: requirementSkill(def.skill),
        level: Math.max(1, Math.floor(finite(Number(def.levelRequirement), 1))),
        recipe: key,
        stations: stationsOf(book, key).map(r => r.via).filter((k, i, all) => all.indexOf(k) === i)
    };
}

/**
 * What a box asks of a hero: a crafted thing its recipe's skill and level (the recipe it is reached
 * through, else its most usual one), a vein or a chest the skill to work it, an enemy Combat at its
 * level. Null for a station or a station type (their recipes ask it), and for what asks nothing.
 */
export function requirementOf(book, key, recipe = null) {
    if (recipe) return recipeRequirement(book, recipe);
    const entry = entryOfKey(book, key);
    if (!entry || entry.kind === STATIONS) return null;
    if (entry.kind === KIND.RECIPE) return recipeRequirement(book, key);
    if (entry.kind === KIND.ITEM) {
        const craft = waysIn(book, key).find(w => w.recipe);
        return craft ? recipeRequirement(book, craft.recipe) : null;
    }
    if (entry.kind === KIND.ENEMY) {
        const level = Math.floor(finite(Number(entry.def?.enemy?.level), 0));
        return level > 0 ? { skill: COMBAT, level } : null;
    }
    if (stationSkillOf(entry.def)) return null;
    const skill = entry.def?.config?.skill;
    if (typeof skill !== 'string' || !skill) return null;
    return { skill: requirementSkill(skill), level: Math.max(1, Math.floor(finite(Number(entry.def.config.skillRequired), 1))) };
}

/**
 * What a hero needs to take one way in (its line): a recipe's skill, a vein's or chest's, an enemy's
 * level, the level settling a world cell asks (one wedge's only: wedges ask their own skills).
 */
export function wayInRequirement(book, way) {
    if (way.recipe) return recipeRequirement(book, way.recipe);
    if (way.how === HOW.WORLD) {
        if (!way.place?.line) return null;
        const top = (book.placeOf(way.place.wedges[0])?.gates || []).reduce((a, g) => (!a || g.level > a.level ? g : a), null);
        // The skill itself, never folded into Combat: settling Arcane asks Magic, not a fight.
        return top ? { skill: top.skill, level: top.level } : null;
    }
    if (way.how === HOW.THEFT) return way.gate;
    if (!way.from || NO_HERO.has(way.how) || ONE_OFF.has(way.how)) return null;
    return requirementOf(book, way.from);
}

/** What a hero needs to take one use of `key` (its line): the recipe, working what gives it, the Token a tool works. */
export function wayOutRequirement(book, key, way) {
    if (way.recipe) return recipeRequirement(book, way.recipe);
    if (way.gives && way.how === HOW.THEFT) return way.gate;
    if (way.gives) return [HOW.WORK, HOW.CATCH, HOW.REGROW, HOW.DROP].includes(way.how) ? requirementOf(book, key) : null;
    return [HOW.WORK, HOW.CATCH, HOW.HOLD].includes(way.how) ? requirementOf(book, way.to) : null;
}

/**
 * What a line means when nothing along it is used up: `word` the small word written on it
 * (`encyclopedia.line.*`), `tip` the sentence its hover says (`encyclopedia.lineTip.*`, naming
 * `from` and `to`). A line that is used up (an ingredient, a seed planted, bait, a price) has none.
 */
const lineWord = (word, tip = word, args = null) => ({ word, tip, args });

/** Whether a recipe is built on a Foundation rather than made at a station. */
const isBuilt = (book, recipe) => stationsOf(book, recipe).some(r => r.how === HOW.BUILD);

/** Whether a recipe is planted on a Foundation. */
const isPlanted = (book, recipe) => stationsOf(book, recipe).some(r => r.how === HOW.PLANT);

/**
 * The word for what comes out of a box (`key`) along a way: a vein gives, an enemy
 * drops, a rare find is found, an item used gives its drops; a catch's hover names its tool and
 * bait, a Hall track's its ranks.
 */
function givesWord(book, key, how, way = null) {
    if (way?.rare && (how === HOW.WORK || how === HOW.CATCH)) return lineWord('finds', 'rareFind');
    if (how === HOW.UPGRADE && way?.ranks) return lineWord('gives', 'givesHall', { star: way.star, ranks: ranksText(way.ranks) });
    if (how === HOW.CATCH && way?.toolKind) {
        return way.bait
            ? lineWord('catch', 'catchBait', { tool: way.toolKind, bait: way.bait })
            : lineWord('catch', 'catchWith', { tool: way.toolKind });
    }
    switch (how) {
        case HOW.WORK: return lineWord('gives');
        case HOW.TRICKLE:
        case HOW.UPGRADE: return lineWord('gives', 'givesPassive');
        case HOW.CATCH: return lineWord('catch');
        case HOW.DROP: return lineWord('drops');
        case HOW.BONUS: return lineWord('bonus');
        case HOW.SPAWN: return lineWord('spawns');
        case HOW.GROW: return lineWord('grows');
        case HOW.REGROW: return lineWord('leaves');
        case HOW.USE: return lineWord('use');
        case HOW.THEFT: return way?.hideout ? lineWord('stolen', 'stolenAt', { hideout: way.hideout }) : lineWord('stolen');
        default: return null;
    }
}

/** The word on a way in's line from its box (`way.from`): "made at" a station, "drops" from an enemy; null without a box. */
export function wayInWord(book, way) {
    if (!way?.from) return null;
    if (way.how === HOW.CRAFT) {
        if (isPlanted(book, way.recipe)) return lineWord('plantedOn');
        return isBuilt(book, way.recipe) ? lineWord('builtOn') : lineWord('madeAt');
    }
    if (way.how === MEMBER) return lineWord('oneOf');
    return givesWord(book, way.from, way.how, way);
}

/** The word on the line from a held tool on a way in (a catch's rod): held, never used up. */
export const heldWord = () => lineWord('held');

/** The word on the line from `key` to one of its uses: "tool for", "makes", "gives"; null when the use spends it. */
export function wayOutWord(book, key, way) {
    if (!way) return null;
    if (!way.gives) {
        if (way.how === HOW.HOLD) return lineWord('toolFor');
        if (way.how === NEARBY) return lineWord('beside');
        return null;
    }
    if (way.how === HOW.STATION) return lineWord('makes', 'madeAt');
    if (way.how === HOW.BUILD) return lineWord('builds', 'builtOn');
    if (way.how === HOW.PLANT) return lineWord('plants', 'plantedOn');
    if (way.how === HOW.CRAFT) return lineWord('makes', 'recipeMakes');
    return givesWord(book, key, way.how, way);
}

/** How many lines a way draws into the box it feeds: its things, or its words alone. */
const linksOfWay = (way) => (way.from ? 1 : 0) + way.inputs.length + (way.from || way.inputs.length ? 0 : 1);

/** Whether a branch item or a use's node is the line running through to the neighbour, not a box. */
export const isPass = (x) => x?.pass === true;

/** The far side of a node: a box on the left opens its other uses, one on the right its other ways in. */
export const farSideOf = (node) => (node.side === 'in' ? 'out' : node.side === 'out' ? 'in' : null);

/**
 * The chart from `start`, grown where the player clicked: every node `{ id, key, side, amount,
 * need, yields, ranks, star, held, recipe, chance, repeat, canGrow, canFar, grown, farOpen, ins, outs,
 * hiddenIn, hiddenOut, passBand }`. `side` is 'start', 'in' (left of its neighbour: grows further left) or
 * 'out' (right: grows further right). `amount` is how many one step takes (×2 Iron Ore to an
 * ingot); `need` how many one of the start takes, down that path (one of the box whose far side
 * opened, inside it); `yields` how many the line from it gives, as the card shows it, or for a Guild
 * Hall track its `ranks` and `star`; `held` a tool held on its way, never spent. `recipe` is the recipe a use is made by; `chance` the odds of the line that
 * reaches it. A node `repeat`s an entry already on its path and never grows. `ins` are branches
 * `{ id, way, from, inputs, req, through, word }`, `outs` uses `{ id, way, node, req, through, word }`
 * (`word`: what the line from `from`, or to the use, means, when it is not used up); each
 * shows `SHOWN_AT_FIRST` until opened. On an opened far side the neighbour is a pass, `{ id, key,
 * pass: true }`, where it would stand: the line it already has runs through; when the neighbour is
 * no way in or use there (a tool and the vein it works), `passBand` carries its line above the rest.
 * `hiddenIn` / `hiddenOut` count the lines on each side of a box not on screen.
 *
 * @param {Set<string>} grown   node ids clicked open (their own side)
 * @param {Set<string>} far     node ids whose far side was opened
 * @param {Set<string>} opened  node ids whose long list was opened, as `${id}<` or `${id}>`
 */
export function chartOf(book, start, { grown = new Set(), far = new Set(), opened = new Set() } = {}) {
    const make = (id, key, side, path, link) => {
        const repeat = path.includes(key);
        const ways = side === 'in' ? waysIn(book, key) : side === 'out' ? waysOut(book, key) : null;
        return {
            id, key, side, repeat,
            amount: link.amount ?? null,
            need: link.need ?? null,
            yields: link.yields ?? null,
            ranks: link.ranks ?? null,
            star: link.star ?? null,
            held: link.held === true,
            recipe: link.recipe ?? null,
            chance: link.chance ?? null,
            neighbour: link.neighbour ?? null,
            canGrow: !repeat && !!ways && ways.length > 0,
            canFar: false,
            grown: side === 'start',
            farOpen: false,
            ins: null, outs: null, hiddenIn: 0, hiddenOut: 0, passBand: null
        };
    };

    /** The first `SHOWN_AT_FIRST` of a list, or all once opened; the pass's own way is always among them. */
    const shownOf = (all, isOpen, holdsPass) => {
        const list = all.map((way, i) => ({ way, i }));
        if (isOpen) return list;
        const first = list.slice(0, SHOWN_AT_FIRST);
        const pass = holdsPass ? list.find(x => holdsPass(x.way)) : null;
        return pass && pass.i >= SHOWN_AT_FIRST ? [...first, pass] : first;
    };

    const growIn = (node, path, per, passKey = null) => {
        const all = waysIn(book, node.key);
        const holds = passKey ? (w) => w.from === passKey || w.inputs.some(i => i.key === passKey) : null;
        const here = [...path, node.key];
        let passed = false;
        const child = (id, key, link) => {
            if (passKey && !passed && key === passKey) {
                passed = true;
                return { id, key, pass: true };
            }
            const n = make(id, key, 'in', here, { ...link, neighbour: node.key });
            visit(n, here);
            return n;
        };
        node.ins = shownOf(all, opened.has(`${node.id}<`), holds).map(({ way, i }) => {
            const id = `${node.id}<${i}`;
            const makes = way.makes > 0 ? way.makes : 1;
            const from = way.from
                ? child(`${id}f`, way.from, {
                    amount: way.fromAmount,
                    need: way.fromAmount != null ? per * way.fromAmount : null,
                    chance: way.chance,
                    yields: way.yields,
                    ranks: way.ranks,
                    star: way.star
                })
                : null;
            const inputs = way.inputs.map((input, j) => child(`${id}.${j}`, input.key, input.held
                ? { held: true }
                : { amount: input.quantity, need: per * input.quantity / makes }));
            return { id, way, from, inputs, req: wayInRequirement(book, way), through: way.through, word: wayInWord(book, way) };
        });
        if (passKey && !passed) node.passBand = { id: `${node.id}<p`, key: passKey, side: 'in' };
    };

    const growOut = (node, path, passKey = null) => {
        const all = waysOut(book, node.key);
        const here = [...path, node.key];
        let passed = false;
        node.outs = shownOf(all, opened.has(`${node.id}>`), passKey ? (w) => w.to === passKey : null).map(({ way, i }) => {
            const id = `${node.id}>${i}`;
            const req = wayOutRequirement(book, node.key, way);
            const word = wayOutWord(book, node.key, way);
            if (passKey && !passed && way.to === passKey) {
                passed = true;
                return { id, way, node: { id: `${id}n`, key: way.to, pass: true }, req, through: way.through, word };
            }
            const n = make(`${id}n`, way.to, 'out', here, {
                recipe: way.recipe, chance: way.chance, neighbour: node.key, yields: way.yields, ranks: way.ranks, star: way.star
            });
            visit(n, here);
            return { id, way, node: n, req, through: way.through, word };
        });
        if (passKey && !passed) node.passBand = { id: `${node.id}>p`, key: passKey, side: 'out' };
    };

    const visit = (node, path) => {
        if (node.repeat) return;
        if (node.canGrow && grown.has(node.id)) {
            node.grown = true;
            if (node.side === 'in') growIn(node, path, Number.isFinite(node.need) ? node.need : 1);
            else growOut(node, path);
        }
        if (far.has(node.id) && farLinks(book, node) > 0) {
            node.farOpen = true;
            if (node.side === 'in') growOut(node, path, node.neighbour);
            else growIn(node, path, 1, node.neighbour);
        }
    };

    const root = make(ROOT, start, 'start', [], { need: 1 });
    root.canGrow = false;
    if (entryOfKey(book, start)) {
        growIn(root, [], 1);
        growOut(root, []);
    }
    for (const node of nodesOf(root)) countHidden(book, node);
    return root;
}

/** The lines on a node's far side besides the one to its neighbour. */
function farLinks(book, node) {
    if (node.side === 'in') return waysOut(book, node.key).filter(w => w.to !== node.neighbour).length;
    if (node.side === 'out') {
        return waysIn(book, node.key).reduce((n, w) => n + linksOfWay(w)
            - (w.from === node.neighbour ? 1 : 0) - w.inputs.filter(i => i.key === node.neighbour).length, 0);
    }
    return 0;
}

/** The lines on each side of a box that are not on screen. */
function countHidden(book, node) {
    const ins = waysIn(book, node.key);
    const outs = waysOut(book, node.key);
    const totalIn = ins.reduce((n, w) => n + linksOfWay(w), 0);
    let drawnIn = 0;
    if (node.ins) drawnIn = node.ins.reduce((n, b) => n + linksOfWay(b.way), 0);
    else if (node.side === 'out' && node.neighbour) {
        drawnIn = ins.some(w => w.from === node.neighbour || w.inputs.some(i => i.key === node.neighbour)) ? 1 : 0;
    }
    let drawnOut = 0;
    if (node.outs) drawnOut = node.outs.length;
    else if (node.side === 'in' && node.neighbour) drawnOut = outs.some(w => w.to === node.neighbour) ? 1 : 0;
    node.hiddenIn = Math.max(0, totalIn - drawnIn);
    node.hiddenOut = Math.max(0, outs.length - drawnOut);
    node.canFar = !node.repeat && !node.farOpen && node.side !== 'start' && farLinks(book, node) > 0;
}

/** Every node of a chart, the start first, then down each side in order (a pass is a line, not a node). */
export function nodesOf(chart) {
    const out = [];
    const walk = (node) => {
        out.push(node);
        for (const b of node.ins || []) for (const child of [b.from, ...b.inputs]) if (child && !isPass(child)) walk(child);
        for (const u of node.outs || []) if (!isPass(u.node)) walk(u.node);
    };
    walk(chart);
    return out;
}

/** The node with `id`, or null. */
export const findNode = (chart, id) => nodesOf(chart).find(n => n.id === id) ?? null;

/** Whether `id` is `of` or lies in what `of` grew. */
export const within = (id, of) => id === of || id.startsWith(`${of}<`) || id.startsWith(`${of}>`);

/** A need as the screen shows it: whole units, rounded up (half an ingot is still an ingot to make). */
export const needText = (need) => (Number.isFinite(need) ? Math.max(1, Math.ceil(need - 1e-9)) : null);
