import { KEYWORD, statementsOf } from './statements.js';
import { EFFECT_TYPES } from './constants.js';
import { getPaletteEntry } from '../../config/registries/modifierPalette.js';
import { EFFECT_ID_PREFIX } from './effectLibrary.js';
import { ROLE } from '../../config/registries/roleRegistry.js';
import { stationKindLabel } from '../../config/registries/tokenConstants.js';

/**
 * Moves every inline statement into a named library entry. A shared module because it must run over two copies of the same content:
 * the game's `data/` and the CMS workspace (`cms/src/stores/useEntityStore.js`) in the
 * author's browser localStorage. If the two produced different libraries, the next
 * "Sync to Game" would silently unwind the migration.
 *
 * ⚠️ Pure, because the CMS imports it.
 *
 * Identical statements (everything but `id`) become ONE entry, so shared capability grants
 * become one named effect many Tokens share. One entry per distinct statement: grouping is
 * left to the owner, since a wrong grouping silently changes a rule's meaning.
 *
 * Generated names describe the mechanism and are provisional; renaming one in the CMS
 * updates every bearer.
 */

/** `Copper Ore` → `copper_ore`. Local and tiny; the CMS's own slug is not pure. */
function slug(text) {
    return String(text || '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '') || 'effect';
}

/** `copper_ore` → `Copper Ore`, for turning an id into words when no name exists. */
function titleCase(text) {
    return String(text || '')
        .replace(/^(item|token|status)_/, '')
        .split(/[_\s]+/)
        .filter(Boolean)
        .map(word => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/**
 * A provisional name for one statement. Deliberately describes the mechanism, not the
 * fiction: a generated name that guessed at flavour would be a hand-written description.
 *
 * @param {object} statement
 * @param {(id: string) => string} nameOf resolves an item/token id to its name
 */
export function provisionalName(statement, nameOf = titleCase) {
    const payload = statement?.payload || {};

    switch (statement?.keyword) {
        case KEYWORD.ACTS_AS: {
            const tag = titleCase(payload.tag) || 'Capability';
            return Number(payload.tier) > 1 ? `${tag} Tier ${payload.tier}` : tag;
        }
        case KEYWORD.REQUIRES:
            return `Needs ${titleCase(payload.tag) || 'a Capability'}`;
        case KEYWORD.STATION:
            return payload.stationKind
                ? `${stationKindLabel(payload.stationKind)} Station`
                : `${titleCase(payload.skill) || 'Station'} Station`;
        case KEYWORD.PROVIDES: {
            const entry = getPaletteEntry(payload.type);
            const label = entry?.label || titleCase(payload.type) || 'Effect';
            // `inverted` axes (Work Time) run backwards (a negative value is the buff), so the
            // direction word is read off the palette rather than the sign.
            const positive = Number(payload.value) >= 0;
            const good = entry?.inverted ? !positive : positive;
            return `${label} ${good ? 'Bonus' : 'Penalty'}`;
        }
        case KEYWORD.GRANTS:
            return payload.itemId ? `Bonus ${nameOf(payload.itemId)}` : 'Bonus Drop';
        case KEYWORD.CONVERTS:
            return payload.produces?.[0]?.itemId
                ? `${nameOf(payload.produces[0].itemId)} Conversion`
                : 'Conversion';
        case KEYWORD.APPLIES:
            return payload.statusId ? `Applies ${titleCase(payload.statusId)}` : 'Applies a Status';
        case KEYWORD.CANNOT:
            return 'Placement Limit';
        default:
            return 'Effect';
    }
}

/** Everything about a statement except its id — the dedup key. */
function fingerprint(statement) {
    const { id: _id, ...rest } = statement || {};
    return JSON.stringify(rest);
}

/**
 * Migrate a set of bearers. Bearers that already carry `effects` refs are passed through
 * untouched, so running this twice is a no-op rather than a second library.
 *
 * @param {Record<string, object>} bearers tokens or items
 * @param {object} options
 * @param {Record<string, object>} options.existing a library to add to
 * @param {(id: string) => string} options.nameOf id to display name
 * @returns {{ effects: Record<string, object>, bearers: Record<string, object>, moved: number }}
 */
export function migrateBearers(bearers = {}, { existing = {}, nameOf = titleCase } = {}) {
    const effects = { ...existing };
    const out = {};
    let moved = 0;

    // fingerprint -> entry id, so an identical statement on a second Token reuses the entry.
    const byFingerprint = new Map();
    for (const [id, entry] of Object.entries(effects)) {
        for (const statement of statementsOf(entry)) {
            byFingerprint.set(fingerprint(statement), id);
        }
    }

    const uniqueId = (base) => {
        let candidate = base;
        let n = 2;
        while (effects[candidate]) candidate = `${base}_${n++}`;
        return candidate;
    };

    for (const [bearerId, def] of Object.entries(bearers)) {
        const statements = statementsOf(def);

        // Already migrated, or nothing to move.
        if (!statements.length) {
            out[bearerId] = def;
            continue;
        }

        const refs = [];
        for (const statement of statements) {
            const print = fingerprint(statement);
            let effectId = byFingerprint.get(print);

            if (!effectId) {
                const name = provisionalName(statement, nameOf);
                effectId = uniqueId(`${EFFECT_ID_PREFIX}_${slug(name)}`);
                effects[effectId] = {
                    id: effectId,
                    name,
                    // The statement keeps its original id, so any live save's
                    // per-statement upkeep and cooldown state still matches.
                    statements: [{ ...statement }],
                    autoSyncId: true
                };
                byFingerprint.set(print, effectId);
            }

            // One bearer never names an entry twice (`duplicateRefsOf`): a Token
            // carrying the same statement verbatim in two places collapses to a
            // single ref rather than an unresolvable pair.
            if (!refs.some(ref => ref.effectId === effectId)) {
                refs.push({ effectId, scale: 1 });
            }
            moved += 1;
        }

        const next = { ...def, effects: [...(def.effects || []), ...refs] };
        delete next.statements;
        out[bearerId] = next;
    }

    return { effects, bearers: out, moved };
}

/**
 * The retired `payload.target` flag on `Applies` becomes the enemy role.
 *
 * - `target === 'enemy'` becomes `target: { role: 'opponent' }`, flag removed.
 * - `target === 'hero'` flag removed (with no role the rule already means the hero).
 * - No flag, another keyword, or any other value: returned as is. An unknown value is left
 *   in place on purpose; `ContentAudit` names it, which is louder than a guess.
 * - A statement that already names a role keeps it; only the flag goes.
 * - Idempotent, and returns the SAME object when there is nothing to change.
 *
 * ⚠️ On a Token rule the old flag preferred the enemy on the filtered tiles; migrated, it
 * means what the role means everywhere: the creature the hero in this moment is fighting.
 *
 * ⚠️ Called from two places like `migrateBearers`: the game registries on load
 * (`effectRegistry`, `tokenRegistry`) and the CMS store on every load path. If only the game
 * converted, the next "Sync to Game" would write the old flag back into `data/`.
 *
 * @param {object} statement
 * @returns {object}
 */
export function migrateAppliesTarget(statement) {
    if (statement?.keyword !== KEYWORD.APPLIES) return statement;
    const payload = statement.payload;
    if (!payload || !Object.prototype.hasOwnProperty.call(payload, 'target')) return statement;
    if (payload.target !== 'enemy' && payload.target !== 'hero') return statement;

    const { target: flag, ...rest } = payload;
    const next = { ...statement, payload: rest };
    if (flag === 'enemy' && !statement.target?.role) {
        next.target = { ...(statement.target || {}), role: ROLE.OPPONENT };
    }
    return next;
}

/**
 * Effect types folded into another, by the type each is read as now. Can't Run Out was Refresh at a
 * shrine and on the Motherlode perk: one effect, a chance a cycle uses no charge.
 */
export const RETIRED_EFFECT_TYPES = Object.freeze({ NEVER_RUNS_OUT: EFFECT_TYPES.REFRESH });

/**
 * A statement whose effect type was folded into another (`RETIRED_EFFECT_TYPES`) takes the type it
 * became; its bucket, value, narrowing and everything else stay. Any other statement is returned
 * as is, the SAME object. Idempotent.
 *
 * ⚠️ Called from the same places as `migrateAppliesTarget` (through `migrateStatement`), for the
 * same reason: if only the game converted, the next "Sync to Game" would write the old type back.
 */
export function migrateRetiredType(statement) {
    const type = statement?.payload?.type;
    const into = typeof type === 'string' && Object.prototype.hasOwnProperty.call(RETIRED_EFFECT_TYPES, type)
        ? RETIRED_EFFECT_TYPES[type] : null;
    if (!into) return statement;
    return { ...statement, payload: { ...statement.payload, type: into } };
}

/**
 * Effect types cut from the game outright, each by the name the boot audit and the pack check give
 * it. A statement still carrying one gives nothing: the game's loaders drop it ({@link admitStatements}).
 */
export const CUT_EFFECT_TYPES = Object.freeze({ GROVE_FELLING: 'Grove Felling' });

/** Whether `type` is an effect type cut from the game ({@link CUT_EFFECT_TYPES}). */
export function isCutType(type) {
    return typeof type === 'string' && Object.prototype.hasOwnProperty.call(CUT_EFFECT_TYPES, type);
}

/** The cut types one bearer's or library entry's statements carry, each once, in order. */
export function cutTypesIn(def) {
    const types = statementsOf(def).map(statement => statement?.payload?.type).filter(isCutType);
    return [...new Set(types)];
}

/** `def` without the statements carrying a cut type; the same object when none does. */
export function withoutCutStatements(def) {
    const statements = statementsOf(def);
    const kept = statements.filter(statement => !isCutType(statement?.payload?.type));
    return kept.length === statements.length ? def : { ...def, statements: kept };
}

/**
 * {@link migrateStatements}, then the cut types dropped: what the game's loaders (`effectRegistry`,
 * `tokenRegistry`) run on everything they read. The same object when nothing changed.
 *
 * ⚠️ Game only. The CMS runs {@link migrateStatements} alone and keeps the authored rule, so the
 * content pack that deletes it is stamped against what the workspace holds; a Sync writing it back
 * is harmless, since the game drops it again. The pack check refuses a pack that writes one.
 */
export function admitStatements(def) {
    return withoutCutStatements(migrateStatements(def));
}

/** One statement brought to today's shape: the retired `Applies` flag and the retired effect types. */
export function migrateStatement(statement) {
    return migrateRetiredType(migrateAppliesTarget(statement));
}

/** `fn` over one bearer or library entry's `statements`; the same object when no statement changed. */
function mapStatements(def, fn) {
    const statements = statementsOf(def);
    if (!statements.length) return def;
    let changed = false;
    const next = statements.map((statement) => {
        const migrated = fn(statement);
        if (migrated !== statement) changed = true;
        return migrated;
    });
    return changed ? { ...def, statements: next } : def;
}

/**
 * {@link migrateStatement} over one bearer or library entry's `statements`: what the game's loaders
 * (`effectRegistry`, `tokenRegistry`) and the CMS store run on everything they read. Returns the
 * same object when no statement changed, so content already in today's shape is never copied.
 */
export function migrateStatements(def) {
    return mapStatements(def, migrateStatement);
}

/** {@link migrateStatements} over a keyed collection (effects, tokens, items); the same object when none changed. */
export function migrateStatementsIn(collection = {}) {
    let changed = false;
    const out = {};
    for (const [id, def] of Object.entries(collection || {})) {
        out[id] = migrateStatements(def);
        if (out[id] !== def) changed = true;
    }
    return changed ? out : collection;
}
