// Tests: CMS workspaces built from the game's data files.

/** The workspace `/api/load-game-data` builds from `data/` (vite-plugin-cms-api.js). */
export function workspaceFromFiles(files) {
    const recipePools = {};
    for (const recipe of files['tokenRecipes.json']) (recipePools[recipe.skill || 'general'] ||= []).push(recipe);
    return { items: files['items.json'], tokens: files['tokens.json'], effects: files['effects.json'], recipePools };
}
