import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import fs from 'fs';

import { fileURLToPath } from 'url';
import { stampedBuildName } from './src/config/buildName.js';
// The sprites' hard shadows and coloured outlines are pictures generated from
// the art, into the git-ignored public/_gen/sprite-fx/: before a build, and
// when the dev server starts or a sprite changes.
import { spriteFxPlugin } from './scripts/spriteFx.mjs';
// The art bench (`/art-bench/`, dev server only; never in the build).
import { artBenchPlugin } from './scripts/artBench.mjs';
import { landingManualChunks, landingGuardFirstPlugin } from './scripts/landingGuardFirst.mjs';
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// The app version, taken from package.json at build time and injected as
// `__APP_VERSION__`, so the Settings screen has no hand-typed copy to drift.
//
// ⚠️ This is the APP version. It is NOT `GAME_VERSION` in `state/StateSchema.js`,
// which is the *save format* version and moves on its own schedule — they are
// deliberately different numbers and must not be reconciled.
const packageVersion = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8')
).version;

const IMAGE_RE = /\.(png|webp|jpe?g|gif|svg)$/i;

// The owner's scrap folders under public/assets: kept on disk, never preloaded or shipped.
const SCRAP_DIRS = new Set(['archive', 'maybe', 'waste']);

// Walk public/assets and list every image as a web path ("assets/heroes/hm_fighter_por.png").
// The AssetPreloader fetches this list at boot to warm the browser cache before first render.
function scanAssetImages() {
    const publicRoot = path.resolve(__dirname, 'public');
    const assetsDir = path.join(publicRoot, 'assets');
    const results = [];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) {
                if (!SCRAP_DIRS.has(entry.name)) walk(full);
            } else if (IMAGE_RE.test(entry.name)) {
                results.push(path.relative(publicRoot, full).split(path.sep).join('/'));
            }
        }
    };
    if (fs.existsSync(assetsDir)) walk(assetsDir);
    return results;
}

/** Delete every scrap folder Vite copied from public/assets into `dir/assets`. */
function removeScrapDirs(dir) {
    const walk = (d) => {
        if (!fs.existsSync(d)) return;
        for (const entry of fs.readdirSync(d, { withFileTypes: true })) {
            if (!entry.isDirectory()) continue;
            const full = path.join(d, entry.name);
            if (SCRAP_DIRS.has(entry.name)) fs.rmSync(full, { recursive: true, force: true });
            else walk(full);
        }
    };
    walk(path.join(dir, 'assets'));
}

function assetManifestPlugin() {
    let outDir = null;
    return {
        name: 'asset-image-manifest',
        configResolved(config) {
            outDir = path.resolve(config.root, config.build.outDir);
        },
        closeBundle() {
            if (outDir) removeScrapDirs(outDir);
        },
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                if (req.url && req.url.split('?')[0] === '/asset-manifest.json') {
                    res.setHeader('Content-Type', 'application/json');
                    res.end(JSON.stringify(scanAssetImages()));
                } else {
                    next();
                }
            });
        },
        generateBundle() {
            this.emitFile({
                type: 'asset',
                fileName: 'asset-manifest.json',
                source: JSON.stringify(scanAssetImages())
            });
        }
    };
}

// ⚠️ The main checkout holds every other session's git worktree under
// `.claude/worktrees/`. Watching them cost its dev server ~210,000 file
// handles, 2 GB of memory and minutes of scanning at every start, starving
// everything else the server does. A worktree's own server has none inside it.
const NESTED_WORKTREES = path.resolve(__dirname, '.claude', 'worktrees');
const sameCase = (p) => (process.platform === 'win32' ? p.toLowerCase() : p);
const NESTED_WORKTREES_KEY = sameCase(NESTED_WORKTREES.split(path.sep).join('/'));
function inNestedWorktree(file) {
    const f = sameCase(path.resolve(file).split(path.sep).join('/'));
    return f === NESTED_WORKTREES_KEY || f.startsWith(NESTED_WORKTREES_KEY + '/');
}

export default defineConfig(({ mode }) => ({
    // Honor an externally assigned port (e.g. tooling that sets PORT) so two
    // dev servers can run side-by-side; falls back to Vite's default 5173.
    server: {
        port: Number(process.env.PORT) || 5173,
        watch: { ignored: [inNestedWorktree] }
    },
    build: {
        // Perf mode (`npm run build:perf`) is the production build plus the measuring harness; its
        // own folder means it never overwrites the shipped `dist/`.
        ...(mode === 'perf' ? { outDir: 'dist-perf' } : {}),
        // Two pages: the game, and the live mat the title shows in a frame behind it (`landing.jsx`).
        rollupOptions: {
            input: {
                main: path.resolve(__dirname, 'index.html'),
                landing: path.resolve(__dirname, 'landing.html')
            },
            // ⚠️ The live mat page's guard must run before every other module of that page (`landingGuardFirst.mjs`).
            output: { manualChunks: landingManualChunks }
        }
    },
    define: {
        __APP_VERSION__: JSON.stringify(packageVersion),
        __BUILD_NAME__: JSON.stringify(stampedBuildName(process.env.FG_BUILD_NAME, mode))
    },
    plugins: [react(), assetManifestPlugin(), spriteFxPlugin({ root: __dirname }), artBenchPlugin({ root: __dirname }), landingGuardFirstPlugin()],
    resolve: {
        alias: {
            '@': path.resolve(__dirname, './src')
        }
    },
    esbuild: {
        loader: "jsx",
        include: /src\/.*\.jsx?$/,
        exclude: []
    }
}));
