// Token registry (loader)

/**
 * The Token registry — the *type* half of "a Token is a definition plus board
 * state". Board state lives on the instance (see `BoardState.js`); this
 * holds everything true of every copy.
 *
 * ## Definitions live in `data/`, not here
 * Definitions load from `data/tokens.json`; this file is a loader plus accessors.
 *
 * ⚠️ Design commentary on authoring and retuning Tokens lives in `docs/archive/token_content_notes.md`.
 *
 * The rule that most needs restating here, because a test depends on it:
 * ⚠️ **every material a tool is made from must have a source that needs no tool**,
 * so a lost tool can always be made again. `ContentRules.test.js` asserts it
 * mechanically (`toolRule.toolMaterialGaps`) — it is the only thing preventing
 * a tool hard-lock.
 *
 * ⚠️ **Never hand-edit `data/tokens.json`.**
 * The CMS writes it wholesale; anything added by hand is destroyed on the next
 * sync.
 */

import { DatabaseManager } from '../DatabaseManager.js';
import { recipesForToken, contextTagsOf } from './recipePoolRegistry.js';
import { resolveSpritePath } from '../../utils/AssetManager.js';
import { summonLook } from './summonLook.js';
import { EFFECTS } from './effectRegistry.js';
import { expandBearer } from '../../systems/effects/effectLibrary.js';
import { migrateAppliesTargets } from '../../systems/effects/effectMigration.js';
import { standsOnWords, campGroundWords } from '../../systems/atlas/TerrainMap.js';
import { neverWearsOut, ENEMY_USES } from '../../systems/core/wearRule.js';
import { RETIRED_WATER_TOKENS } from './fishingSpots.js';
import { endTermsOf, CHANCE_LIFE } from './tokenConstants.js';

/**
 * Read `tokens.json` into one keyed object. An entry missing an `id` takes its
 * key, matching how items behave. The retired fixed waters (`RETIRED_WATER_TOKENS`) are left out
 * while the data still holds them: nothing places one, and the audit names them for deletion.
 */
function loadJsonTokens() {
    const tokens = {};

    for (const source of [DatabaseManager.tokenFilesSingle]) {
        for (const [path, module] of Object.entries(source || {})) {
            try {
                const data = module.default || module;
                for (const [typeId, def] of Object.entries(data)) {
                    if (RETIRED_WATER_TOKENS.includes(typeId)) continue;
                    if (!def.id) def.id = typeId;
                    // Library references become the statements the game runs on, once, here, so everything downstream keeps reading `def.statements`.
                    // Inline statements lose the retired enemy flag here;
                    // library statements already lost it in `effectRegistry`.
                    tokens[typeId] = expandBearer(migrateAppliesTargets(def), EFFECTS);
                }
            } catch (error) {
                console.warn(`[TokenRegistry] Error loading token JSON from ${path}:`, error);
            }
        }
    }

    return tokens;
}

/**
 * Every Token definition, keyed by id.
 *
 * ⚠️ **Deliberately NOT frozen.** `registerTokenTypes` mutates it for test
 * fixtures — see its own note below.
 *
 * @type {Record<string, object>}
 */
export const TOKENS = loadJsonTokens();

/**
 * Add Token definitions at runtime. **For test fixtures only.**
 *
 * ## Why this exists
 * Engine tests need Tokens with *stable, known* numbers — a producer that makes
 * exactly 2 of something every 12s, a consumer that needs exactly 5. Shipped content would make
 * every balance change a test-breaking change, so **content should be free to be retuned without
 * the engine suite noticing.**
 *
 * Fixtures live in `src/tests/fixtures/testTokens.js` and are all prefixed
 * `fixture_`, so they can never collide with content and are trivially
 * filterable. Vitest isolates module registries per test file, so registering
 * them never leaks into the content validation suite.
 *
 * ⚠️ **Nothing in `src/systems` or `src/ui` may call this.** It is a seam for
 * tests, not an extension point — content belongs in this file, where the
 * validation rules can see it.
 */
export function registerTokenTypes(definitions) {
    // Expanded on the way in, exactly as the JSON loader expands shipped
    // content, so a fixture may author its rules either way: inline
    // `statements` (which most do, and which still work untouched) or an
    // `effects` reference into a fixture library registered beforehand.
    for (const [typeId, def] of Object.entries(definitions || {})) {
        TOKENS[typeId] = expandBearer(migrateAppliesTargets(def), EFFECTS);
    }
    tokenRegistryVersion++;
}

/**
 * ## The registry version
 * Bumped on every `registerTokenTypes` call — today only a CMS re-sync (which
 * reloads the page) or a test re-registering a type mid-file. Nothing in the
 * shipped game changes content at runtime. A reader that memoises something
 * derived from a Token *type* (not an instance) — `SpawnerSystem.familyOf`'s
 * cache — keys on this too, so a test that re-registers a type cannot see a
 * stale answer.
 */
let tokenRegistryVersion = 0;

/** The registry's own version — see above. */
export function registryVersion() {
    return tokenRegistryVersion;
}

/** A Token definition by id, or null. */
export function getTokenType(typeId) {
    return TOKENS[typeId] || null;
}

/** Every Token definition, keyed by id. */
export function getAllTokenTypes() {
    return TOKENS;
}

/**
 * Whether a Token type is a landmark (an endgame site): authored `landmark: true` in the CMS. A
 * landmark counts toward the Token cap (`MatCap`), is never pushed (`MatPlacement`), cannot be
 * moved by the player (`Placement.moveTokenTo`) and cannot be demolished (`Demolition`).
 */
export function isLandmarkType(typeId) {
    return getTokenType(typeId)?.landmark === true;
}

const ANYWHERE_DRY = Object.freeze([]);

/**
 * The grounds a Token type may stand on, its "Stands on" (`standsOn`): the words the game knows
 * (`TerrainMap.STANDS_ON`), each once, in the CMS's order, an old Rock or Sand read as Stone
 * (`TerrainMap.standsOnWords`). An empty list means anywhere dry.
 *
 * ⚠️ An unknown word is dropped rather than read as a ground nothing gives: a typo or a renamed
 * word must not leave a Token with nowhere to stand. The boot audit names it.
 */
export function standsOnOf(typeId) {
    const list = getTokenType(typeId)?.standsOn;
    if (!Array.isArray(list) || list.length === 0) return ANYWHERE_DRY;
    return standsOnWords(list);
}

/**
 * The ground an enemy camp fits, where a new place lays it (`campGround`, the CMS's Spawner block):
 * Shore, Grass or Stone, each once, in the chips' order (`TerrainMap.campGroundWords`). Empty: any
 * dry ground. A preference for the layout, never a rule of where the camp may stand.
 */
export function campGroundOf(typeId) {
    const list = getTokenType(typeId)?.campGround;
    if (!Array.isArray(list) || list.length === 0) return ANYWHERE_DRY;
    return campGroundWords(list);
}

const NOTHING_NEAR = Object.freeze([]);

/**
 * The Token types one of which must stand within Near of this type's centre, its "Stands near"
 * (`standsNear`): an Arcane node only in reach of a leyline or an altar. Empty: no such rule.
 *
 * ⚠️ An id with no Token behind it is dropped, as an unknown "Stands on" word is: a renamed Token
 * must not leave this one with nowhere to stand. The boot audit names it.
 */
export function standsNearOf(typeId) {
    const list = getTokenType(typeId)?.standsNear;
    if (!Array.isArray(list) || list.length === 0) return NOTHING_NEAR;
    const ids = list.filter(id => typeof id === 'string' && id && id !== typeId && getTokenType(id));
    return ids.length ? ids : NOTHING_NEAR;
}

/** A Token's display name, falling back to its id so the UI never renders blank. */
export function tokenName(typeId) {
    return getTokenType(typeId)?.name || typeId || 'Unknown Token';
}

/**
 * A Token's starting charges — `null` for unlimited use.
 *
 * Deliberately returns `null` rather than `Infinity` or `0`: `null` and `0` are
 * opposites (never depletes vs spent), and every charge comparison has to check
 * `== null` first.
 *
 * ## `uses` is the ONLY charge field
 * `uses` is the sole charge field: this is its sole reader, and the CMS's own
 * Token editor writes it.
 *
 * ⚠️ **Never read a `charges` field here.** If the CMS ever grows one it will be a proposal,
 * not the pool — reading it would silently multiply some Tokens' lifetimes twentyfold.
 * `uses` is the field; anything else by that name is data about a Token, not its charges.
 *
 * A station or a support never wears out (`wearRule.js`): its type starts unlimited whatever
 * `uses` it authors, so every copy made from here (bought, built, spawned, laid by a map) is.
 * An enemy is one use (`ENEMY_USES`) whatever it authors. A type that runs out by chance (one that
 * comes back, `tokenConstants.endTermsOf`) starts with its one life (`CHANCE_LIFE`), whatever its
 * `uses` says: there the count only sets the chance.
 */
export function tokenStartingUses(typeId) {
    const def = getTokenType(typeId);
    if (!def) return null;
    // Mirrors `enemyProfile.isEnemyDef`, which reads this registry.
    if (def.enemy?.level != null) return ENEMY_USES;
    if (neverWearsOutType(typeId)) return null;
    return endTermsOf(def) ? CHANCE_LIFE : (def.uses ?? null);
}

/** {@link neverWearsOutType}'s answers, per type id, for one registry version. */
let neverWears = { version: -1, byType: new Map() };

/**
 * Whether a Token type never wears out (`wearRule.neverWearsOut`): a station or a support.
 * Memoised per type on the registry's version, because `Charges.isUnlimited` asks it on every
 * charge check.
 */
export function neverWearsOutType(typeId) {
    if (neverWears.version !== tokenRegistryVersion) neverWears = { version: tokenRegistryVersion, byType: new Map() };
    let answer = neverWears.byType.get(typeId);
    if (answer === undefined) {
        answer = neverWearsOut(getTokenType(typeId));
        neverWears.byType.set(typeId, answer);
    }
    return answer;
}

/** The sprite path for a Token's art: a summon's is {@link summonLook}'s, its enemy's until its own is drawn. */
export function tokenSpritePath(typeId) {
    const def = getTokenType(typeId);
    if (!def) return null;
    const look = summonLook(def, getTokenType);
    const sprite = look ? look.sprite : (def.sprite || typeId);
    const resolved = resolveSpritePath(sprite);
    if (!resolved) return null;
    return resolved.startsWith('/') ? resolved : `/${resolved}`;
}

/**
 * Every way a Token can produce, as `[{ inputs, outputs, requiresContext }]`.
 *
 * Flattens "authored on the config" and "decided by a recipe" into one list, so
 * content validation can reason about the economy without re-deriving which
 * kind of Token it is holding. Recipe-less Tokens yield a single entry.
 */
export function productionRoutes(typeId) {
    const def = TOKENS[typeId];
    if (!def) return [];

    // Pooled recipes count as routes, so
    // content validation sees a Kitchen's whole Cooking pool. Without this,
    // opting a station into a pool would silently exempt everything it makes
    // from rule 1's check that a tool's materials need no tool.
    const recipes = recipesForToken(def);
    if (recipes.length) {
        return recipes.map(r => ({
            id: r.id,
            inputs: r.inputs || [],
            outputs: r.outputs || [],
            requiresContext: contextTagsOf(r)
        }));
    }
    if (!def.config?.outputs?.length) return [];
    return [{
        id: null,
        inputs: def.config.inputs || [],
        outputs: def.config.outputs,
        requiresContext: []
    }];
}

// Pure, so the progression ledger's rate calculator reads outputs exactly as the board rolls them.
export { outputRange, rollOutputQuantity, expectedOutputQuantity } from './tokenConstants.js';

import {
    KEYWORD as STATEMENT_KEYWORD,
    statementsOf as statementList,
    getProvidedTagsWithTiers
} from '../../systems/effects/statements.js';

/**
 * Whether a Token affects its neighbours **by sitting beside them**.
 *
 * Used to decide whether a Token is "support" — something that serves nearby
 * work and therefore wears one charge per cycle served.
 *
 * ⚠️ **Triggered blocks do not count.** A Triggered Token is not ambient
 * support: it wears when it *fires*, which `TriggerSystem` handles.
 * Counting it here too would wear it twice for one event — once as a reaction
 * and once as a bystander.
 */
export function hasAdjacencyEffect(def) {
    return statementList(def).some(s => isAmbientSupport(s));
}

/**
 * Which statements make a Token *ambient support* — something that serves its
 * neighbours simply by sitting beside them, and therefore wears one charge per
 * cycle served.
 *
 * A triggered statement is excluded:
 * it wears when it **fires**, and counting it here too would wear it
 * twice for one event.
 */
function isAmbientSupport(statement) {
    if (statement?.when?.event) return false;
    return statement?.keyword === STATEMENT_KEYWORD.PROVIDES
        || statement?.keyword === STATEMENT_KEYWORD.GRANTS;
}

/**
 * The capabilities a Token hands its neighbours, as `{ [tag]: highestTier }`.
 * Lives in `statements.js` (a pure reader, so the lifecycle audit — which the
 * CMS also loads — can use it without pulling in this registry) and is
 * re-exported here so existing imports keep working.
 */
export { getProvidedTagsWithTiers } from '../../systems/effects/statements.js';

/** Which context tags are TOOLS rather than recipe definitions. */
export function toolContextTags() {
    const tags = new Set();
    for (const def of Object.values(TOKENS)) {
        if (!def.isTool) continue;
        for (const tag of Object.keys(getProvidedTagsWithTiers(def))) tags.add(tag);
    }
    return tags;
}
