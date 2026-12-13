// Where a spawned Token lands

/**
 * The destinations a `Spawns` rule may choose from.
 *
 * ## ⭐ Why this is a vocabulary and not a fallback rule
 * The obvious implementation is "put it on the bearer's tile; if that is taken,
 * find the nearest free one". That works, and it hides the most important part
 * of the behaviour from the person authoring it — *"nearest"* becomes a rule the
 * author cannot see, cannot predict and cannot change.
 *
 * Make it a **choice** from a short list. An author picks where it lands, the
 * says which, and there is no hidden fallback anywhere.
 *
 * ## ⚠️ Locations, not entities
 * This is the one place in the grammar that names a **tile** rather than a
 * thing standing on one. Filters select entities and always will; a spawn needs
 * somewhere to put something, and an empty tile is not an entity. Keeping that
 * in its own small vocabulary is what stops "empty tile" leaking into the filter
 * system, where every existing filter would then need an answer for a tile that
 * holds nothing.
 */

export const PLACEMENT = Object.freeze({
    /** Replace whatever is on the bearer's own tile. The death-drop case. */
    HERE: 'here',
    /** The closest tile with nothing on it. */
    NEAREST_FREE: 'nearest_free',
    /** Any free tile, chosen at random. */
    RANDOM_FREE: 'random_free'
});

/**
 * @type {ReadonlyArray<{id: string, label: string, hint: string}>}
 */
export const PLACEMENTS = Object.freeze([
    {
        id: PLACEMENT.HERE,
        label: 'where this one stands',
        hint: 'Replaces this Token where it stands. How a thing leaves something behind when it goes.'
    },
    {
        id: PLACEMENT.NEAREST_FREE,
        label: 'on the nearest free spot',
        hint: 'The closest empty spot. Nothing happens if the board is full.'
    },
    {
        id: PLACEMENT.RANDOM_FREE,
        label: 'on a random free spot',
        hint: 'Any empty spot at all. Nothing happens if the board is full.'
    }
]);

/** One placement's declaration, or null. */
export function getPlacement(id) {
    return PLACEMENTS.find(p => p.id === id) || null;
}

/** The placement a statement uses. Absent means the bearer's own tile. */
export function placementOf(payload) {
    return getPlacement(payload?.placement) ? payload.placement : PLACEMENT.HERE;
}

/** How many random free spots `random_free` tries before keeping the roomiest. */
export const RANDOM_FREE_DARTS = 40;
