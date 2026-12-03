// Drag system constants: the shared vocabulary of the pointer-tracked drag-and-drop built on
// dnd-kit (see DndKit.jsx): payload kinds, the surfaces the pointer can be over, and the SFX
// clip names (all already present in AudioSystem's map).

/** The z of the drag overlay, the thing in the hand: over every screen, so over the mat. */
export const DRAG_OVERLAY_Z = 2000;

/** Payload kinds a draggable can carry. */
export const DRAG_KIND = {
    /** A board object: dragged to or from the mat, or straight off a loot sprite. */
    TOKEN: 'token',
    ITEM: 'item',
    /**
     * A hero's flag: moves the flag. Carries `heroId`. Started by the flag itself, by a hero on
     * the board, or by a hero on the bar, in the Bank's column or on their sheet
     * (`rosterFlagPayload`): the player never moves a hero.
     */
    FLAG: 'flag',
    /**
     * A Token on the mat the player may not move now (`Movable`: an enemy in a fight), picked up
     * only to say so: its ghost shows the refusal mark, nothing takes it, and it springs back.
     * Carries `typeId`, `from.instanceId` and `refusal`, the words said over it.
     */
    UNMOVABLE: 'unmovable'
};

/**
 * What a hero picked up off the mat carries: a flag, as on the mat, so it gets the same ghost,
 * snapping and order line. `from.dock` is what lets it also reorder the bar or the column
 * (`isRosterFlag`), which a flag picked up on the mat does not.
 */
export function rosterFlagPayload(heroId, name, from = { dock: true }) {
    return { kind: DRAG_KIND.FLAG, heroId, name, from };
}

export const isRosterFlag = (payload) => payload?.kind === DRAG_KIND.FLAG && !!payload.from?.dock;

/**
 * Surfaces the pointer can hover over during a drag. The big containers tag themselves with
 * `data-dnd-region="drawer|board"`, and the provider hit-tests the pointer against their rects,
 * snapshotted at drag start (`surfaceWithinRegions`). Drop targets carry their own surface as
 * `data-dnd-surface`.
 */
export const DND_SURFACE = {
    DRAWER: 'drawer',
    BOARD: 'board'
};

/**
 * SFX clips (keys into AudioSystem._getSfxPath). Fired via the `audio:play` EventBus channel.
 * There's no dedicated 'error' clip, so invalid reuses the soft cloth `unassign` sound.
 */
export const DRAG_SFX = {
    pickup: 'drag',
    invalid: 'unassign',
    dropDefault: 'drop',
    // A Foundation handed back to the Shop: coins in the hand.
    refund: 'quest_claim',
    dropByKind: {
        // Tokens are weighty physical objects resting on a surface, so
        // they reuse the solid card-place thunk rather than a light click.
        [DRAG_KIND.TOKEN]: 'card_place',
        [DRAG_KIND.FLAG]: 'hero_assign',
        [DRAG_KIND.ITEM]: 'item_equip'
    }
};

/**
 * What a drop target's `onDrop` returns for a drop it refused and has already said why (the mat,
 * finding no spot): a miss, and the dragged thing's own miss handler (`onMiss`) is not asked.
 */
export const DROP_REFUSED = Object.freeze({ refused: true });
