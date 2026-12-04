// Effect registry (loader)

import { DatabaseManager } from '../DatabaseManager.js';
import { admitStatements, cutTypesIn } from '../../systems/effects/effectMigration.js';

/** Each entry that arrived carrying a cut effect type, by id: the types its dropped rules had. */
const CUT_RULES = new Map();

/**
 * One entry on its way into the library, in the shape the game runs.
 *
 * ⚠️ The retired `target: 'enemy'` flag becomes the enemy role here, a retired effect type the type
 * it was folded into (Can't Run Out is Refresh), and a rule of a type cut from the game is dropped,
 * on every entry — shipped and fixture alike — so nothing downstream ever sees any of them. What was
 * dropped is kept by id for the boot audit to name ({@link cutRulesOf}).
 */
function admit(effectId, entry) {
    const cut = cutTypesIn(entry);
    if (cut.length) CUT_RULES.set(effectId, cut);
    else CUT_RULES.delete(effectId);
    return admitStatements(entry);
}

/** The cut effect types entry `effectId` carried as authored, its rules dropped at load; none for most. */
export function cutRulesOf(effectId) {
    return CUT_RULES.get(effectId) || [];
}

/**
 * The named effect library — every rule in the game, once, with a name.
 *
 * Bearers (Tokens today, items from P4) store references; this holds the
 * entries they point at. `tokenRegistry` resolves the two together at load, so
 * nothing downstream of it knows the library exists.
 *
 * ## ⚠️ `data/effects.json` has been this name before
 * An old card-era file of this name (56 entries keyed `"0"`–`"55"`, each a name and a `targetEntityTypes` list) was orphaned and deleted. Do not restore it.
 *
 * The old library failed because **the names had no mechanism behind them.**
 * An entry here is a name wrapping real statements, which generate their own sentence and are consumed by the
 * same board systems that have always consumed them — and `ContentAudit`
 * enforces that a named effect cannot exist without a statement that
 * works.
 *
 * ⚠️ **Never hand-edit `data/effects.json`.** The CMS writes it
 * wholesale on sync; anything added by hand is destroyed on the next one.
 */
function loadJsonEffects() {
    const effects = {};

    for (const source of [DatabaseManager.effectFilesSingle]) {
        for (const [path, module] of Object.entries(source || {})) {
            try {
                const data = module.default || module;
                for (const [effectId, entry] of Object.entries(data)) {
                    if (!entry.id) entry.id = effectId;
                }
                for (const [effectId, entry] of Object.entries(data)) {
                    effects[effectId] = admit(effectId, entry);
                }
            } catch (error) {
                console.warn(`[EffectRegistry] Error loading effect JSON from ${path}:`, error);
            }
        }
    }

    return effects;
}

/**
 * Every library entry, keyed by id.
 *
 * ⚠️ **Deliberately NOT frozen**, for the same reason `TOKENS` is not:
 * `registerEffects` mutates it for test fixtures.
 *
 * @type {Record<string, object>}
 */
export const EFFECTS = loadJsonEffects();

/**
 * Add library entries at runtime. **For test fixtures only.**
 *
 * Mirrors `registerTokenTypes` exactly, including its rule: nothing in
 * `src/systems` or `src/ui` may call this. A fixture Token that references
 * `fixture_effect_*` needs the entry to exist before it is expanded.
 */
export function registerEffects(entries) {
    for (const [effectId, entry] of Object.entries(entries || {})) {
        EFFECTS[effectId] = admit(effectId, entry);
    }
    version++;
}

let version = 0;

/** Bumped by every {@link registerEffects}: a reader keeping something worked out over the whole library redoes it. */
export function effectsVersion() {
    return version;
}

/** One entry, or null. */
export function getEffect(effectId) {
    return EFFECTS[effectId] || null;
}

/** An entry's display name, falling back to its id so a sentence never reads blank. */
export function effectName(effectId) {
    return EFFECTS[effectId]?.name || effectId || '';
}
