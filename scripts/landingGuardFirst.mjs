// The title's live mat page (`landing.html`) must run its guard (`src/landingGuard.js`) before any
// other module of the game: the guard refuses storage writes, and takes away the desktop app's door
// (`window.__TAURI__`) that `SaveFiles.js` reads the moment it loads.
// ⚠️ In a build an entry's shared chunks run before the entry's own code, so the guard gets a chunk
// of its own, imported first; so does the module-preload polyfill Vite puts ahead of each page's
// script, which, shared by both pages, would otherwise bring the whole shared chunk in first.

export const LANDING_GUARD = 'src/landingGuard.js';
const LANDING_PAGE = 'landing.html';
const POLYFILL = 'vite/modulepreload-polyfill';

const slashed = (id) => id.split('\\').join('/');

/** `build.rollupOptions.output.manualChunks`: the two chunks above; everything else as Rollup splits it. */
export function landingManualChunks(id) {
    const file = slashed(id);
    if (file.endsWith(`/${LANDING_GUARD}`)) return 'landingGuard';
    if (file.includes(POLYFILL)) return 'modulepreload-polyfill';
    return undefined;
}

/**
 * The modules an entry chunk runs, in the order a browser runs them: each imported chunk first, depth
 * first, in the order they are imported, then the chunk's own modules in its order.
 * @param {Record<string, { type: string, imports?: string[], moduleIds?: string[] }>} bundle Rollup's output bundle
 * @param {string} entryFileName
 */
export function moduleRunOrder(bundle, entryFileName) {
    const order = [];
    const seen = new Set();
    const visit = (fileName) => {
        if (seen.has(fileName)) return;
        seen.add(fileName);
        const chunk = bundle[fileName];
        if (chunk?.type !== 'chunk') return;
        for (const dep of chunk.imports) visit(dep);
        order.push(...chunk.moduleIds);
    };
    visit(entryFileName);
    return order;
}

/** Why the landing page's guard would not run first in this bundle, or null when it would. */
export function landingGuardProblem(bundle) {
    const entry = Object.values(bundle).find(c => c.type === 'chunk' && c.isEntry
        && c.facadeModuleId && slashed(c.facadeModuleId).endsWith(`/${LANDING_PAGE}`));
    if (!entry) return `no entry chunk for ${LANDING_PAGE}`;
    const order = moduleRunOrder(bundle, entry.fileName);
    const at = order.findIndex(id => slashed(id).endsWith(`/${LANDING_GUARD}`));
    if (at < 0) return `${LANDING_GUARD} is not part of ${LANDING_PAGE}`;
    const before = order.slice(0, at).filter(id => !slashed(id).includes(POLYFILL));
    if (!before.length) return null;
    const names = before.slice(0, 3).map(id => slashed(id).replace(/^.*\/(src|node_modules)\//, '$1/'));
    return `${LANDING_PAGE} runs ${before.length} module(s) before ${LANDING_GUARD}, the first ${names.join(', ')}`;
}

/** The build fails when the landing page's guard would not run first. */
export function landingGuardFirstPlugin() {
    return {
        name: 'landing-guard-first',
        apply: 'build',
        generateBundle(_options, bundle) {
            const problem = landingGuardProblem(bundle);
            if (problem) this.error(problem);
        }
    };
}
