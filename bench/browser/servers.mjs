// Servers for the drawing and drag benches: a Vite dev server, or the perf build
// (`vite build --mode perf` → dist-perf/) served by Vite's preview, each on a port of its own.
// Both run inside the bench process, so they cannot outlive it; the A/B mode's perf servers run
// in processes of their own, stopped with the bench (`startPerfServerProcess`).

import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { onCleanup } from './cdp.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** A port nothing is listening on right now. Never 5173/5174 (the owner's dev and CMS). */
export function freePort() {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.unref();
        srv.on('error', reject);
        srv.listen(0, () => {
            const { port } = srv.address();
            srv.close(() => (port === 5173 || port === 5174 ? resolve(freePort()) : resolve(port)));
        });
    });
}

async function waitForHttp(url, timeoutMs = 120000) {
    const t0 = Date.now();
    let lastErr = null;
    while (Date.now() - t0 < timeoutMs) {
        try {
            const res = await fetch(url);
            if (res.ok) return;
            lastErr = new Error(`HTTP ${res.status}`);
        } catch (err) { lastErr = err; }
        await new Promise((r) => setTimeout(r, 250));
    }
    throw new Error(`${url} did not answer: ${lastErr?.message}`);
}

/**
 * The dev server. ⚠️ Its own dependency cache: two Vite servers sharing `node_modules/.vite`
 * rewrite each other's pre-bundled dependencies and the owner's server starts answering
 * 504 "Outdated Optimize Dep". One per checkout ({@link benchCacheDir}).
 */
export async function startDevServer({ port } = {}) {
    const { createServer } = await import('vite');
    port = port || await freePort();
    const server = await createServer({
        root,
        configFile: path.join(root, 'vite.config.js'),
        cacheDir: benchCacheDir(root),
        server: { port, strictPort: true, host: 'localhost', open: false },
        logLevel: 'warn',
        clearScreen: false
    });
    await server.listen();
    const close = () => server.close().catch(() => {});
    const unregister = onCleanup(() => { server.close(); });
    const url = `http://localhost:${port}`;
    await waitForHttp(url);
    return { url, build: 'dev', close: async () => { unregister(); await close(); } };
}

/**
 * The bench dev server's dependency cache for the checkout at `checkoutRoot`. ⚠️ Every worktree
 * reaches the same `node_modules` through its junction, so one fixed name there would be shared
 * by every worktree's bench; the name carries the checkout's path.
 */
export function benchCacheDir(checkoutRoot) {
    const key = createHash('sha1').update(path.resolve(checkoutRoot).toLowerCase()).digest('hex').slice(0, 8);
    return path.join(checkoutRoot, 'node_modules', `.vite-bench-${path.basename(checkoutRoot)}-${key}`);
}

/**
 * `vite build --mode perf` into dist-perf/. Returns how long it took.
 * `profile`: unminified, with source maps, into its own dist-perf-prof/ (`bench/profile.mjs`), so
 * a profile names the game's functions and files and the measuring build is never replaced.
 */
export function buildPerf({ profile = false } = {}) {
    const t0 = Date.now();
    const extra = profile ? ['--minify', 'false', '--sourcemap', '--outDir', PROFILE_OUT_DIR] : [];
    const res = spawnSync(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--mode', 'perf', '--logLevel', 'error', ...extra], {
        cwd: root, stdio: ['ignore', 'inherit', 'inherit'], windowsHide: true
    });
    if (res.status !== 0) throw new Error(`vite build --mode perf failed (exit ${res.status})`);
    return (Date.now() - t0) / 1000;
}

/** The profiling build's folder (git-ignored). */
export const PROFILE_OUT_DIR = 'dist-perf-prof';

/** How old dist-perf/ (or another build folder) is, for `--no-build`. */
export function perfBuildInfo(outDir = 'dist-perf') {
    const index = path.join(root, outDir, 'index.html');
    if (!fs.existsSync(index)) return null;
    return { builtAt: fs.statSync(index).mtime };
}

/** Serve dist-perf/ (the production build plus the measuring harness), or another build folder. */
export async function startPerfServer({ port, outDir = 'dist-perf' } = {}) {
    if (!perfBuildInfo(outDir)) throw new Error(`${outDir}/ is missing: run without --no-build (or npm run build:perf)`);
    const { preview } = await import('vite');
    port = port || await freePort();
    const server = await preview({
        root,
        configFile: path.join(root, 'vite.config.js'),
        mode: 'perf',
        build: { outDir },
        preview: { port, strictPort: true, host: 'localhost', open: false },
        logLevel: 'warn',
        clearScreen: false
    });
    const httpServer = server.httpServer;
    const closeSync = () => { try { httpServer.closeAllConnections?.(); httpServer.close(); } catch { /* closed */ } };
    const unregister = onCleanup(closeSync);
    const url = `http://localhost:${port}`;
    await waitForHttp(url);
    return {
        url,
        build: 'perf',
        close: async () => {
            unregister();
            await new Promise((r) => { try { httpServer.closeAllConnections?.(); httpServer.close(() => r()); } catch { r(); } });
        }
    };
}

/**
 * `vite preview`'s arguments for serving a build folder: `npm run preview:perf`'s, on `port`.
 * `--strictPort`, so a port taken since {@link freePort} fails here instead of serving elsewhere.
 */
export function perfPreviewArgs({ outDir = 'dist-perf', port }) {
    return ['preview', '--mode', 'perf', '--outDir', outDir, '--port', String(port), '--strictPort'];
}

/**
 * Serve a build folder from a process of its own, as `npm run preview:perf` does: the A/B mode's
 * servers. ⚠️ An A/B side served inside the bench process ({@link startPerfServer}) shares one event
 * loop with the devtools connection and the pointer the bench drives, while the other side's server
 * (`--ab=<url>`) is a process of its own: the two sides would not be served alike.
 */
export async function startPerfServerProcess({ port, outDir = 'dist-perf' } = {}) {
    if (!perfBuildInfo(outDir)) throw new Error(`${outDir}/ is missing: run without --no-build (or npm run build:perf)`);
    port = port || await freePort();
    const child = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ...perfPreviewArgs({ outDir, port })], {
        cwd: root, stdio: ['ignore', 'ignore', 'inherit'], windowsHide: true
    });
    const exited = new Promise((r) => child.once('exit', r));
    const kill = () => { if (child.exitCode === null && child.signalCode === null) child.kill(); };
    const unregister = onCleanup(kill);
    const url = `http://localhost:${port}`;
    let answered = false;
    const stoppedEarly = exited.then((code) => {
        if (!answered) throw new Error(`vite preview on port ${port} stopped (exit ${code}) before it answered`);
    });
    // Handled by the race below; without this its rejection after the race would be unhandled.
    stoppedEarly.catch(() => {});
    try {
        await Promise.race([waitForHttp(url), stoppedEarly]);
    } catch (err) {
        unregister();
        kill();
        throw err;
    } finally {
        answered = true;
    }
    return {
        url,
        build: 'perf',
        pid: child.pid,
        close: async () => { unregister(); kill(); await exited; }
    };
}
