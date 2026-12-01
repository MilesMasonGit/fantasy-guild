// The build's name, shown beside the version in Settings.

/** What a build made without a name reads (the dev server, a plain `npm run build`). */
export const DEV_BUILD_NAME = 'dev build';

/**
 * The name stamped into a build (`__BUILD_NAME__`, set in `vite.config.js`): `FG_BUILD_NAME` when
 * the director makes a test build (the `_builds/` folder name), else "dev build". A ship build
 * carries none.
 * @param {string|undefined} fromEnv  `process.env.FG_BUILD_NAME`
 * @param {string} mode  the Vite mode
 */
export function stampedBuildName(fromEnv, mode) {
    if (mode === 'ship') return '';
    return (fromEnv || '').trim() || DEV_BUILD_NAME;
}

/** The line in Settings: "v0.8.x · 2026-11-29-features", or just the version with no name. */
export function versionLine(version, name) {
    return name ? `v${version} · ${name}` : `v${version}`;
}
