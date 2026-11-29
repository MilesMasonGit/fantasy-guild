/** Economic simulator, pass 2 of 5: ANCHOR. Elects exactly one anchor source per item: the lowest-level source, ties breaking to the more common rarity, then Token before Recipe before an item's Use (which ranks at the level its item is first had at). A designer can override with an explicit Anchor flag on one output; passive and deferred Token kinds never anchor. An election, stored, flagged or ranked first, that would deadlock the price walk by waiting on a source that also yields its item gives way to the best source that deadlocks nothing (`settleDeadlocks`), and no re-election card offers a source that would deadlock it in any way (`waitRound`). Value-independent: nothing here asks what anything is worth. An election is written back to the item's `valueSource` by `sim/writeBack.js`; this pass itself writes nothing, a caller gets a Map. */

import { TOKEN_RARITIES } from '../../../../src/config/registries/tokenConstants.js';
import { isDeferredKind } from './fieldAdapter.js';
import { makeRow, SEVERITY } from './rows.js';
import { makeRefusal } from './refusals.js';

/** Where a rarity sits on the ladder; lower is commoner. `TOKEN_RARITIES` is imported from the game because the array order is the tier order. A source with no rarity (every Recipe) ranks as common, so a Recipe loses to a Token only through the Token-before-Recipe tie-break. */
export function rarityRank(entity) {
    const index = TOKEN_RARITIES.indexOf(entity?.rarity);
    return index === -1 ? 0 : index;
}

/** A Use loses a tie to a Token or a Recipe at its level: the item it is used from may come from that very source, which must then price the drop it shares with the item, or each would wait on the other. */
const KIND_RANK = Object.freeze({ token: 0, recipe: 1, use: 2 });

function kindRank(entity) {
    return KIND_RANK[entity?.kind] ?? 0;
}

/** A candidate's level: its own, or for a Use the level worked out for it (`level` on the record), where none ranks last. */
function candidateLevel(candidate) {
    const level = candidate.entity.kind === 'use' ? candidate.level : candidate.entity.level;
    return Number.isFinite(level) ? level : Infinity;
}

/** The election comparator: level, rarity, kind, then id. The id comparison makes indistinguishable candidates elect the same one, so re-runs are byte-identical. */
export function compareCandidates(a, b) {
    const level = candidateLevel(a) - candidateLevel(b);
    if (level !== 0 && !Number.isNaN(level)) return level;
    const rarity = rarityRank(a.entity) - rarityRank(b.entity);
    if (rarity !== 0) return rarity;
    const kind = kindRank(a.entity) - kindRank(b.entity);
    if (kind !== 0) return kind;
    return a.entity.id < b.entity.id ? -1 : a.entity.id > b.entity.id ? 1 : 0;
}

const KIND_WORD = Object.freeze({ token: 'Token', recipe: 'Recipe', use: 'Use' });

function describeReason(candidate, viaFlag) {
    if (viaFlag) return 'explicit anchor flag';
    const kindWord = KIND_WORD[candidate.entity.kind] ?? 'Token';
    const rarity = candidate.entity.rarity ?? 'no rarity';
    const level = candidate.entity.kind === 'use'
        ? `${Number.isFinite(candidate.level) ? candidate.level : 'none'}, its item's`
        : candidate.entity.level;
    return `lowest level (${level}) · ${rarity} · ${kindWord}`;
}

function itemEntries(items) {
    if (!items) return [];
    if (Array.isArray(items)) return items.map((def, i) => [def?.id ?? String(i), def]);
    return Object.entries(items);
}

/**
 * Run the ANCHOR pass.
 *
 * @param {Array} entities  adapted entities (from `adaptCorpus`)
 * @param {object} ctx
 * @param {Map} ctx.skipped  entity id → 'inert' | 'untagged' (from the TIME pass)
 * @param {object|Array} ctx.items  the item corpus, for orphans and stickiness
 * @param {Set<string>} ctx.tokenIds  every Token id, for the Token-output refusal
 * @returns {{ elections: Map, candidates: Map, refused: Set, useLevels: Map, rows: Array }}
 */
export function runAnchorPass(entities, { skipped = new Map(), items = {}, tokenIds = new Set() } = {}) {
    const rows = [];
    const refused = new Set();

    // The Token-output refusal: pricing a Token-as-product needs its productive lifetime value, which is not known until after the tuning pass, so it is refused as a named deferral.
    // ⚠️ It must be decided here, not in pricing: a refused recipe must not anchor anything either.
    for (const entity of entities) {
        if (skipped.has(entity.id)) continue;
        const tokenOutputs = entity.outputs.filter(o => tokenIds.has(o.itemId));
        if (tokenOutputs.length > 0) {
            refused.add(entity.id);
            rows.push(makeRefusal('token-output-recipe', {
                what: `${entity.name} outputs a Token (${tokenOutputs.map(o => o.itemId).join(', ')}).`,
                why: 'That is a deferred shape — outputs must be items for now, because pricing a Token as a product needs its productive lifetime value, which nothing knows this early in the run.',
            }, { entityId: entity.id }));
        }
    }

    const candidates = new Map();
    const noteCandidate = (itemId, record) => {
        if (!candidates.has(itemId)) candidates.set(itemId, []);
        candidates.get(itemId).push(record);
    };

    for (const entity of entities) {
        const skipReason = skipped.get(entity.id);
        // Inert entities produce nothing, so they are not sources and are not mentioned anywhere.
        if (skipReason === 'inert') continue;
        for (const output of entity.outputs) {
            if (!output.itemId) continue;
            // ⚠️ An output that can never drop (a quantity range of 0-0, or a chance of 0) is not a source: letting it anchor would price an item from a supply that does not exist. It is treated as absent, so the item falls through to the orphan Critical, which says the true thing and offers the remedy.
            if (output.abundance <= 0) continue;
            let ineligible = null;
            if (skipReason === 'untagged') ineligible = 'untagged';
            else if (refused.has(entity.id)) ineligible = 'refused';
            else if (isDeferredKind(entity)) ineligible = 'deferred';
            else if (entity.downcycle) ineligible = 'downcycle';
            noteCandidate(output.itemId, { entity, output, ineligible });
        }
    }

    const itemRecords = new Map(itemEntries(items).map(([id, def]) => [def?.id ?? id, def]));
    // Every item in the corpus, plus anything an output references that the corpus does not contain.
    const allItemIds = [...new Set([...itemRecords.keys(), ...candidates.keys()])].sort();

    const useLevels = levelsOfUses(entities, candidates);
    for (const list of candidates.values()) {
        list.forEach((c, i) => {
            if (c.entity.kind === 'use') list[i] = { ...c, level: useLevels.get(c.entity.id) };
        });
    }

    const elections = new Map();
    // itemId → its eligible sources in election order, and a stored anchor that is no longer one.
    const picks = new Map();

    for (const itemId of allItemIds) {
        const all = candidates.get(itemId) || [];
        const eligible = all.filter(c => !c.ineligible);

        // A deferred-kind producer never anchors, but must not be silently forgotten either.
        for (const c of all.filter(c => c.ineligible === 'deferred')) {
            rows.push(makeRow(
                SEVERITY.INFO,
                'deferred-scope-source',
                `${c.entity.name} produces ${itemId} but is a ${c.entity.tokenType} — out of scope for v1, so it neither anchors nor is tuned.`,
                { entityId: c.entity.id, itemId }
            ));
        }

        if (eligible.length === 0) {
            if (all.length === 0) {
                rows.push(makeRefusal('orphan-item', {
                    what: `${itemId} has no source at all.`,
                    why: 'Nothing produces it, so nothing derives its value and it stays unpriced.',
                }, { itemId }));
            } else if (all.every(c => c.ineligible === 'untagged')) {
                // Every source skipped as untagged is an Info row during the transition, not the Critical an orphan gets.
                rows.push(makeRow(
                    SEVERITY.INFO,
                    'untagged-only-item',
                    `${itemId} is produced only by untagged sources (${all.map(c => c.entity.id).join(', ')}) — not priced this run.`,
                    { itemId, remedies: ['Tag one of its sources with a Tempo and a Purpose.'] }
                ));
            } else {
                rows.push(makeRefusal('deferred-only-item', {
                    what: `${itemId} is produced only by out-of-scope sources (${all.map(c => `${c.entity.id}: ${c.ineligible}`).join(', ')}).`,
                    why: 'None of them can anchor, so there is no derivation chain and the item stays unpriced.',
                }, { itemId }));
            }
            continue;
        }

        const flagged = eligible.filter(c => c.output.anchor);
        if (flagged.length > 1) {
            rows.push(makeRow(
                SEVERITY.INFO,
                'multiple-anchor-flags',
                `${itemId} has ${flagged.length} outputs flagged as its anchor (${flagged.map(c => c.entity.id).join(', ')}) — the election rule picked between them.`,
                { itemId, remedies: ['Leave the flag on exactly one output.'] }
            ));
        }
        // Flagged outputs first: a flag wins the election, and an unflagged source is reached only when every flagged one would deadlock the walk.
        const ranked = [
            ...flagged.sort(compareCandidates),
            ...eligible.filter(c => !c.output.anchor).sort(compareCandidates),
        ];

        // Stickiness: an existing election is read from the item's `valueSource` and kept even when a newer source would now out-rank it; a different winner becomes an Info row and a one-click re-election, never a silent re-price.
        // ⚠️ The single deliberate exception to the simulator never reading its own output.
        const stored = itemRecords.get(itemId)?.valueSource ?? null;
        const storedCandidate = stored ? eligible.find(c => c.entity.id === stored) : null;

        picks.set(itemId, { ranked, stale: stored && !storedCandidate ? stored : null });
        elections.set(itemId, storedCandidate
            ? electionOf(itemId, storedCandidate, { sticky: true, reason: `kept: stored election (${describeReason(storedCandidate, storedCandidate.output.anchor)})` })
            : electionOf(itemId, ranked[0], { reason: describeReason(ranked[0], ranked[0].output.anchor) }));
    }

    const byId = new Map(entities.map(e => [e.id, e]));
    const moved = settleDeadlocks(picks, elections, byId);

    for (const [itemId, { ranked, stale }] of picks) {
        const election = elections.get(itemId);
        if (stale) {
            rows.push(makeRow(
                SEVERITY.INFO,
                'stale-election',
                `${itemId}'s stored anchor ${stale} is no longer an eligible source — re-electing ${election.sourceName}.`,
                { itemId, entityId: stale }
            ));
        }

        let passed = moved.get(itemId) ?? null;
        if (election.sticky) {
            // The card names the best source that out-ranks the kept one and deadlocks nothing, so accepting it can never leave a chain unpriced.
            // ⚠️ Every way round counts here, an ingredient loop too: a card the next Recalculate would have to undo is no offer.
            for (const candidate of ranked) {
                if (candidate.entity.id === election.sourceId) break;
                const { wait, together } = cardMove(itemId, candidate, { byId, elections, picks });
                if (!wait) {
                    const others = together.filter(id => id !== itemId);
                    rows.push(makeRefusal('anchor-candidate-changed', {
                        what: `${candidate.entity.name} would now out-rank ${election.sourceName} as ${itemId}'s anchor${others.length ? `, together with ${others.join(', ')}, which it also yields: re-electing one without the others would deadlock the price walk` : ''}.`,
                        why: 'The stored election is kept until you say otherwise, because adding one Token must never silently re-price a chain.',
                    }, {
                        itemId,
                        entityId: candidate.entity.id,
                        detail: { kept: election.sourceId, wouldElect: candidate.entity.id, ...(others.length ? { together: others } : {}) },
                    }));
                    break;
                }
                passed ??= { candidate, wait, stored: false, card: true };
            }
        }
        if (passed) rows.push(deadlockRow(itemId, passed, election, byId));
    }

    return { elections, candidates, refused, useLevels, rows };
}

/**
 * What re-electing `candidate` for `itemId` would have to move to deadlock nothing: `{ wait: null, together }`
 * when moving `together` (the item and every other item it must take along) to the candidate leaves the walk a
 * way in, or `{ wait }`, the way round that no move fixes.
 * ⚠️ Two sources that yield the same items must not split their anchors, or each waits on the other for the
 * items the other prices. So an item the candidate also yields joins the move when that is the wait, and the
 * candidate out-ranks the item's own anchor too (it would be that item's card anyway); one it does not
 * out-rank, or a wait through an ingredient, is no offer.
 */
function cardMove(itemId, candidate, { byId, elections, picks }) {
    const together = [itemId];
    for (;;) {
        const wait = waitRound(new Set(together), candidate.entity.id, { byId, elections }, { ingredients: true });
        if (!wait) return { wait: null, together };
        const step = wait.path[0];
        if (step?.kind !== 'yields' || together.includes(step.itemId) || !outRanks(candidate.entity.id, step.itemId, { elections, picks })) return { wait };
        together.push(step.itemId);
    }
}

/** Whether `sourceId` ranks above the anchor `itemId` has now. */
function outRanks(sourceId, itemId, { elections, picks }) {
    const ranked = picks.get(itemId)?.ranked ?? [];
    const at = ranked.findIndex(c => c.entity.id === sourceId);
    const now = ranked.findIndex(c => c.entity.id === elections.get(itemId)?.sourceId);
    return at !== -1 && now !== -1 && at < now;
}

/** One item's election record, from the candidate it elects. */
function electionOf(itemId, candidate, { sticky = false, reason }) {
    return {
        itemId,
        sourceId: candidate.entity.id,
        sourceName: candidate.entity.name,
        kind: candidate.entity.kind,
        level: candidate.entity.kind === 'use' ? candidate.level : candidate.entity.level,
        reason,
        sticky,
        output: candidate.output,
    };
}

/**
 * The way the price walk would wait from `candidateId` round to itself if it anchored `itemIds` (a Set), every
 * other election as it stands, or null when there is none. The walk prices a source once every item it needs,
 * and every item it also yields that another source anchors, has a value: it waits on the anchors of those
 * items. The candidate deadlocks when it waits, any number of steps on, on a source that waits on it for one of
 * these very items: one that also yields it, or (`ingredients`) one that needs it. Breadth first, so the way
 * named is a shortest one: `{ path: [{ from, to, itemId, kind: 'needs' | 'yields' }], closes: { at, kind, itemId } }`.
 * ⚠️ It must read waits exactly as `pricingPass` does (`inputValuePerCycle`, `coOutputsSettled`), every
 * output whatever its chance included: a wait the walk does not have would refuse a good source, and one it
 * has but this misses would let a deadlock through. Each source is visited once, so one call costs one pass
 * over the sources' inputs and outputs.
 */
function waitRound(itemIds, candidateId, { byId, elections }, { ingredients = false } = {}) {
    const anchorOf = (id) => (itemIds.has(id) ? candidateId : elections.get(id)?.sourceId ?? null);
    const reachedBy = new Map([[candidateId, null]]);
    const queue = [candidateId];
    for (let head = 0; head < queue.length; head += 1) {
        const entity = byId.get(queue[head]);
        if (!entity) continue;
        const yielded = entity.id !== candidateId ? entity.outputs.find(o => itemIds.has(o.itemId)) : null;
        const needed = !yielded && ingredients ? entity.inputs.find(i => itemIds.has(i.itemId)) : null;
        if (yielded || needed) {
            const path = [];
            for (let step = reachedBy.get(entity.id); step; step = reachedBy.get(step.from)) path.unshift(step);
            return { path, closes: { at: entity.id, kind: yielded ? 'yields' : 'needs', itemId: (yielded ?? needed).itemId } };
        }
        const follow = (item, kind) => {
            const to = item ? anchorOf(item) : null;
            if (!to || to === entity.id || reachedBy.has(to)) return;
            reachedBy.set(to, { from: entity.id, to, itemId: item, kind });
            queue.push(to);
        };
        for (const input of entity.inputs) follow(input.itemId, 'needs');
        for (const output of entity.outputs) follow(output.itemId, 'yields');
    }
    return null;
}

/**
 * Move every election that deadlocks the walk to the best-ranked source that deadlocks nothing, so a chain
 * that can be priced is priced. Returns itemId → what was passed over, for its row.
 * ⚠️ Only a wait that closes through a source also yielding the item moves an election here: of a source
 * that needs an item and the source that yields it too, the one that needs it gives way, which is the
 * direction the walk can enter. A loop of ingredients alone (a recipe cycle) is left to the walk's own
 * recipe-cycle refusal: no source in it is the one to blame, and re-electing one would re-price content
 * that has a named refusal today.
 * ⚠️ An election the rule chose gives way before a stored one, which is the author's: two sources that yield
 * the same two items each wait on the other, and the one an author never chose is the one to move.
 * ⚠️ A source left behind is barred for that item for the rest of the run, so no election returns to one
 * it left: each item moves at most once per source it has, and the scan ends.
 */
function settleDeadlocks(picks, elections, byId) {
    const graph = { byId, elections };
    const moved = new Map();
    const barred = new Set();
    const contested = [...picks.keys()].filter(id => picks.get(id).ranked.length > 1);
    for (let changed = true; changed;) {
        changed = false;
        const order = [...contested.filter(id => !elections.get(id).sticky), ...contested.filter(id => elections.get(id).sticky)];
        for (const itemId of order) {
            const election = elections.get(itemId);
            const only = new Set([itemId]);
            const wait = waitRound(only, election.sourceId, graph);
            if (!wait) continue;
            barred.add(`${itemId}|${election.sourceId}`);
            const { ranked } = picks.get(itemId);
            const next = ranked.find(c => !barred.has(`${itemId}|${c.entity.id}`) && !waitRound(only, c.entity.id, graph, { ingredients: true }));
            if (!next) continue;
            const candidate = ranked.find(c => c.entity.id === election.sourceId);
            if (!moved.has(itemId)) moved.set(itemId, { candidate, wait, stored: election.sticky, card: false });
            elections.set(itemId, electionOf(itemId, next, {
                reason: `${describeReason(next, next.output.anchor)}; ${moved.get(itemId).candidate.entity.name} would deadlock the price walk`,
            }));
            changed = true;
            break;
        }
    }
    return moved;
}

/** The row naming a source passed over because it would deadlock the walk, and the way it would wait round. */
function deadlockRow(itemId, { candidate, wait, stored, card }, election, byId) {
    const nameOf = (id) => byId.get(id)?.name ?? id;
    const name = candidate.entity.name;
    const verb = (kind) => (kind === 'needs' ? 'needs' : 'also yields');
    const steps = wait.path.map(s => `${nameOf(s.from)} ${verb(s.kind)} ${s.itemId}, priced by ${nameOf(s.to)}`);
    const end = `${nameOf(wait.closes.at)} ${verb(wait.closes.kind)} ${wait.closes.itemId}`;
    const why = steps.length === 0
        ? `${name} needs ${wait.closes.itemId} to make it: it would wait on itself, and no chain through it would get a value.`
        : `${[...steps, end].join(steps.length > 1 ? '; ' : ', and ')}: each would wait on the other, and neither chain would get a value.`;
    const what = card
        ? `${name} would out-rank ${election.sourceName} as ${itemId}'s anchor, but it would deadlock the price walk, so it is not offered.`
        : stored
            ? `${itemId}'s stored anchor ${name} would deadlock the price walk, so ${election.sourceName} prices it instead.`
            : candidate.output.anchor
                ? `${itemId}'s anchor flag is on ${name}, which would deadlock the price walk, so ${election.sourceName} prices it instead.`
                : `${name} ranks first as ${itemId}'s anchor but would deadlock the price walk, so ${election.sourceName} prices it instead.`;
    return makeRefusal('anchor-would-deadlock', { what, why }, {
        itemId,
        entityId: candidate.entity.id,
        detail: { passedOver: candidate.entity.id, elected: election.sourceId, stored, flagged: candidate.output.anchor, path: wait.path, closes: wait.closes },
        elected: election.sourceName,
        source: name,
        through: wait.path[0]?.itemId ?? null,
        closes: wait.closes.kind,
        at: nameOf(wait.closes.at),
    });
}

/**
 * The level each item's Use ranks and is banded at (entity id → level, null when its item has no
 * source): the level its item is first had at, the lowest of its item's eligible sources, since a Use
 * is had as soon as its item is. Stickiness and flags play no part: they choose a price, not when an
 * item is first had.
 * ⚠️ An item had only through Uses is had at their item's level, worked out first. Uses that feed
 * each other (A's Use drops B, B's Use drops A) are a loop with no way in through them: inside it,
 * the Use of an item still being worked out counts as never had.
 */
function levelsOfUses(entities, candidates) {
    const first = new Map();
    const visiting = new Set();
    const firstLevel = (itemId) => {
        if (first.has(itemId)) return first.get(itemId);
        if (visiting.has(itemId)) return Infinity;
        visiting.add(itemId);
        let best = Infinity;
        for (const c of candidates.get(itemId) || []) {
            if (c.ineligible) continue;
            const level = c.entity.kind === 'use' ? firstLevel(c.entity.usedItemId) : c.entity.level;
            if (level < best) best = level;
        }
        visiting.delete(itemId);
        first.set(itemId, best);
        return best;
    };
    const levels = new Map();
    for (const entity of entities) {
        if (entity.kind !== 'use') continue;
        const level = firstLevel(entity.usedItemId);
        levels.set(entity.id, Number.isFinite(level) ? level : null);
    }
    return levels;
}
