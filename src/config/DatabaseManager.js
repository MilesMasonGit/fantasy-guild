// Centralized Database Manager
// Coordinates all Vite JSON globs for standard game configuration.

export const DatabaseManager = {
    tokenFilesSingle: import.meta.glob('/data/tokens.json', { eager: true }),

    // Skill-pooled Token recipes, keyed by skill id.
    recipePoolFilesSingle: import.meta.glob('/data/tokenRecipes.json', { eager: true }),

    itemFilesSingle: import.meta.glob('/data/items.json', { eager: true }),

    // ⚠️ The named-effect library. A dead card-era `data/effects.json` (entries keyed "0"-"55",
    // carrying `targetEntityTypes`) must never be restored here.
    effectFilesSingle: import.meta.glob('/data/effects.json', { eager: true }),

    // The Starter Camp a new game opens on. Absent until the CMS first syncs one: the glob is then
    // empty and the game opens on its built-in camp (`starterCampRegistry.js`).
    starterCampFilesSingle: import.meta.glob('/data/starterCamp.json', { eager: true }),

    // Each skill's milestone perks. Absent until the CMS first syncs a perk table: no skill has any.
    skillPerkFilesSingle: import.meta.glob('/data/skillPerks.json', { eager: true }),

    // The Guild Hall's authored stars and constellations. Absent until the CMS first syncs a sky:
    // the Hall then holds only its built-in tracks (`hallStarRegistry.js`).
    hallStarFilesSingle: import.meta.glob('/data/hallStars.json', { eager: true }),

    // The world map's generation tables. Absent until the CMS first syncs them: the world is then
    // generated from the placeholder (`worldTablesRegistry.js`).
    worldFilesSingle: import.meta.glob('/data/world.json', { eager: true }),

    // The events that land on the mat. Absent until the CMS first syncs a table: no event lands
    // (`eventRegistry.js`).
    eventFilesSingle: import.meta.glob('/data/events.json', { eager: true }),

    // The shared mastery ladder and its XP curve. Absent until the CMS first syncs one: every kind
    // still climbs its levels on the placeholder curve, and no step gives anything
    // (`masteryLadderRegistry.js`).
    masteryLadderFilesSingle: import.meta.glob('/data/masteryLadder.json', { eager: true }),

    // The CMS's renamed ids, old to new (`renameTable.js`). Absent until a Sync first records a
    // rename: nothing is renamed, and a save loads with the ids it holds.
    renameFilesSingle: import.meta.glob('/data/renames.json', { eager: true }),
};
