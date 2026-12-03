// Equipment Category Registry
//
// Equipment categories are DATA, not constants baked into the engine, so
// adding a category must be an authoring change with no engine edit.
// Everything downstream derives from this table.
// A category's cap is a property OF THE CATEGORY: most allow 1, a few
// allow 2. Nothing else constrains the hero's grid.
//
// The grid itself is fully flexible: nine slots, any item in any slot,
// gear and consumables sharing one pool. That is what makes the gear-vs-
// consumables ratio a real decision rather than a fixed layout.

/** How many slots a hero's loadout grid has. Rendered 3×3. */
export const GRID_SLOT_COUNT = 9;

/**
 * What a category is FOR. Consumers branch on this rather than on category
 * ids, so a new gear type or a new consumable class needs no engine change.
 *
 *   gear        — worn equipment; contributes stats, can be damaged/lost
 *   sustenance  — food, eaten on need (the 25% rule), and drink, a work buff
 *   consumable  — potions, elixirs, poisons, bait, arrows, Motes
 *   scroll      — scrolls, read one at a time from the Bank's stack, beside the drink
 */
export const CATEGORY_KINDS = {
    GEAR: 'gear',
    SUSTENANCE: 'sustenance',
    CONSUMABLE: 'consumable',
    SCROLL: 'scroll'
};

/** Unlimited — the `Consumable` class is deliberately uncapped. */
export const UNCAPPED = Infinity;

/**
 * The authored category table. An item declares its category through its
 * `equipSlot` field; the id here is what that field must match.
 *
 * To add a category — `belt`, say — append a row. Nothing else changes.
 */
export const EQUIPMENT_CATEGORY_DEFS = [
    // --- Gear (most cap at 1, hands and trinkets allow 2) ---------
    {
        id: 'hand',
        label: 'Hand',
        icon: '⚔️',
        kind: CATEGORY_KINDS.GEAR,
        cap: 2,
        // Two hands: one weapon (the one swung, the only one that lends), and
        // beside it an off-hand item (`offHand: true`: a shield, a quiver) or a
        // gathering tool. A two-handed weapon (`hands: 2`) takes both
        // (`toolKinds.handsOf`, enforced by `EquipmentManager.equipItem`).
        weapon: true
    },
    { id: 'hat',     label: 'Hat',     icon: '🎩',  kind: CATEGORY_KINDS.GEAR, cap: 1 },
    { id: 'chest',   label: 'Chest',   icon: '🛡️',  kind: CATEGORY_KINDS.GEAR, cap: 1 },
    { id: 'gloves',  label: 'Gloves',  icon: '🧤',  kind: CATEGORY_KINDS.GEAR, cap: 1 },
    { id: 'boots',   label: 'Boots',   icon: '🥾',  kind: CATEGORY_KINDS.GEAR, cap: 1 },
    { id: 'cape',    label: 'Cape',    icon: '🧣',  kind: CATEGORY_KINDS.GEAR, cap: 1 },
    { id: 'trinket', label: 'Trinket', icon: '💍',  kind: CATEGORY_KINDS.GEAR, cap: 2 },

    // --- Consumables (three classes, only the last is uncapped) ---
    { id: 'food',       label: 'Food',       icon: '🍖', kind: CATEGORY_KINDS.SUSTENANCE, cap: 1 },
    {
        id: 'drink',
        label: 'Drink',
        icon: '🍺',
        kind: CATEGORY_KINDS.SUSTENANCE,
        cap: 1,
        // ⚠️ One drink always: work potions and elixirs count as this one drink
        // (`consumableRule.isDrinkLike`), and Loadout Slots never raises it.
        fixedCap: true
    },
    {
        id: 'consumable',
        label: 'Consumable',
        icon: '🧪',
        kind: CATEGORY_KINDS.CONSUMABLE,
        // Uncapped on purpose: a wall of potions and ammo is a legitimate build.
        cap: UNCAPPED
    },
    {
        id: 'scroll',
        label: 'Scroll',
        icon: '📜',
        kind: CATEGORY_KINDS.SCROLL,
        cap: 1,
        // ⚠️ One scroll always, as one drink: Loadout Slots never raises it.
        fixedCap: true
    }
];

/**
 * Id → definition lookup, DERIVED from the table rather than snapshotted at
 * module load. It is memoised on the table's length so lookups stay O(1),
 * but a category appended to `EQUIPMENT_CATEGORY_DEFS` is picked up.
 *
 * That matters because the table is the single source of truth: a
 * snapshot would mean "adding a category" silently required a reload.
 */
let byIdCache = null;
let byIdCacheSize = -1;

function byId() {
    if (byIdCache && byIdCacheSize === EQUIPMENT_CATEGORY_DEFS.length) return byIdCache;
    byIdCache = new Map(EQUIPMENT_CATEGORY_DEFS.map(def => [def.id, def]));
    byIdCacheSize = EQUIPMENT_CATEGORY_DEFS.length;
    return byIdCache;
}

/** The definition for a category id, or null. */
export function getCategoryDef(categoryId) {
    return byId().get(categoryId) || null;
}

/** True when this id names a real, equippable category. */
export function isEquipCategory(categoryId) {
    return byId().has(categoryId);
}

/** Whether a guild's Loadout Slots may raise this category's cap: never for Drink or Scroll. */
export function isCapFixed(categoryId) {
    return getCategoryDef(categoryId)?.fixedCap === true;
}

/** How many of this category a hero may carry. 0 for unknown categories. */
export function getCategoryCap(categoryId) {
    return byId().get(categoryId)?.cap ?? 0;
}

/** Every category id, in authored order. */
export function listCategoryIds() {
    return EQUIPMENT_CATEGORY_DEFS.map(def => def.id);
}

/** Category ids of a given kind — e.g. every gear type, for armour effects. */
export function categoryIdsOfKind(kind) {
    return EQUIPMENT_CATEGORY_DEFS.filter(def => def.kind === kind).map(def => def.id);
}

/** True when items of this category are worn gear (stats, defeat-loss). */
export function isGearCategory(categoryId) {
    return getCategoryDef(categoryId)?.kind === CATEGORY_KINDS.GEAR;
}

/** True when items of this category are food or drink, eaten and drunk on need. */
export function isSustenanceCategory(categoryId) {
    return getCategoryDef(categoryId)?.kind === CATEGORY_KINDS.SUSTENANCE;
}

/** True when items of this category are Consumables: potions, bait, arrows and the like. */
export function isConsumableCategory(categoryId) {
    return getCategoryDef(categoryId)?.kind === CATEGORY_KINDS.CONSUMABLE;
}

/** True when items of this category are scrolls. */
export function isScrollCategory(categoryId) {
    return getCategoryDef(categoryId)?.kind === CATEGORY_KINDS.SCROLL;
}

/** True when this category's items count as weapons for combat. */
export function isWeaponCategory(categoryId) {
    return getCategoryDef(categoryId)?.weapon === true;
}

/** Display info for a category, with a safe fallback for unknown ids. */
export function getCategoryInfo(categoryId) {
    const def = getCategoryDef(categoryId);
    return def
        ? { icon: def.icon, label: def.label, kind: def.kind, cap: def.cap }
        : { icon: '❔', label: categoryId || 'Empty', kind: null, cap: 0 };
}
