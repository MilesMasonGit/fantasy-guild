// @vitest-environment node
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { transformSync } from 'esbuild';
import { landingGuardProblem, landingManualChunks, moduleRunOrder, LANDING_GUARD } from '../../scripts/landingGuardFirst.mjs';
import viteConfig from '../../vite.config.js';

/**
 * The live mat page's guard must run before any other module of that page in the build too (the
 * build checks its own output with `landingGuardProblem`). The bundles here are shaped as Rollup
 * hands them to a plugin; the first is the shape the build had when the guard ran last.
 */

const ROOT = 'C:/game';
const chunk = (fileName, moduleIds, imports = [], extra = {}) => ({ type: 'chunk', fileName, moduleIds, imports, isEntry: false, facadeModuleId: null, ...extra });
const bundleOf = (...chunks) => Object.fromEntries(chunks.map(c => [c.fileName, c]));
const SHARED = [`${ROOT}/src/systems/core/SaveFiles.js`, `${ROOT}/src/systems/core/SettingsManager.js`];
const POLYFILL = '\0vite/modulepreload-polyfill.js';

describe('the landing page runs its guard first', () => {
    it('finds the build where the shared chunk, and the save files with it, ran before the guard', () => {
        const bundle = bundleOf(
            chunk('assets/landing-a.js', [`${ROOT}/src/landingGuard.js`, `${ROOT}/src/landing.jsx`, `${ROOT}/landing.html`],
                ['assets/landingSceneHost-b.js'], { isEntry: true, facadeModuleId: `${ROOT}/landing.html` }),
            chunk('assets/landingSceneHost-b.js', [POLYFILL, ...SHARED]),
            chunk('assets/main-c.js', [`${ROOT}/src/main.jsx`, `${ROOT}/index.html`], ['assets/landingSceneHost-b.js'],
                { isEntry: true, facadeModuleId: `${ROOT}/index.html` })
        );
        expect(moduleRunOrder(bundle, 'assets/landing-a.js').slice(0, 3)).toEqual([POLYFILL, ...SHARED]);
        expect(landingGuardProblem(bundle)).toMatch(/runs 2 module\(s\) before src\/landingGuard\.js, the first src\/systems\/core\/SaveFiles\.js/);
    });

    it('passes the build where the guard has a chunk of its own, imported before the shared one', () => {
        const bundle = bundleOf(
            chunk('assets/landing-a.js', [`${ROOT}/src/landing.jsx`, `${ROOT}/landing.html`],
                ['assets/modulepreload-polyfill-p.js', 'assets/landingGuard-g.js', 'assets/landingSceneHost-b.js'],
                { isEntry: true, facadeModuleId: `${ROOT}/landing.html` }),
            chunk('assets/modulepreload-polyfill-p.js', [POLYFILL]),
            chunk('assets/landingGuard-g.js', [`${ROOT}/src/landingGuard.js`]),
            chunk('assets/landingSceneHost-b.js', SHARED)
        );
        expect(landingGuardProblem(bundle)).toBeNull();
    });

    it('follows a chunk imported by an imported chunk, depth first', () => {
        const bundle = bundleOf(
            chunk('l.js', [`${ROOT}/landing.html`], ['g.js', 'x.js'], { isEntry: true, facadeModuleId: `${ROOT}\\landing.html` }),
            chunk('g.js', [`${ROOT}\\src\\landingGuard.js`], ['deep.js']),
            chunk('deep.js', [`${ROOT}/src/systems/core/SaveFiles.js`]),
            chunk('x.js', [`${ROOT}/src/other.js`])
        );
        expect(landingGuardProblem(bundle)).toMatch(/runs 1 module\(s\)/);
    });

    it('says so when there is no landing page or no guard in it', () => {
        expect(landingGuardProblem(bundleOf(chunk('m.js', [], [], { isEntry: true, facadeModuleId: `${ROOT}/index.html` })))).toMatch(/no entry chunk/);
        expect(landingGuardProblem(bundleOf(chunk('l.js', [`${ROOT}/landing.html`], [], { isEntry: true, facadeModuleId: `${ROOT}/landing.html` })))).toMatch(/not part of/);
    });

    it('the game\'s build puts the guard and the polyfill in chunks of their own, and checks its output', () => {
        const cfg = viteConfig({ mode: 'production', command: 'build' });
        const manualChunks = cfg.build.rollupOptions.output.manualChunks;
        expect(manualChunks).toBe(landingManualChunks);
        expect(manualChunks(`C:\\game\\${LANDING_GUARD.split('/').join('\\')}`)).toBe('landingGuard');
        expect(manualChunks(`/game/${LANDING_GUARD}`)).toBe('landingGuard');
        expect(manualChunks(POLYFILL)).toBe('modulepreload-polyfill');
        expect(manualChunks(`${ROOT}/src/systems/core/SaveFiles.js`)).toBeUndefined();
        expect(manualChunks(`${ROOT}/src/landing.jsx`)).toBeUndefined();
        expect(cfg.plugins.flat().some(p => p?.name === 'landing-guard-first')).toBe(true);
    });

    it('the page\'s entry imports its guard first as the build compiles it (a JSX tag there would put React\'s import first)', () => {
        const source = fs.readFileSync(path.resolve(process.cwd(), 'src/landing.jsx'), 'utf8');
        const compiled = transformSync(source, { loader: 'jsx', jsx: 'automatic', format: 'esm' }).code;
        expect(compiled.match(/^import\s[^;]*;/m)?.[0]).toMatch(/from "\.\/landingGuard\.js"/);
    });
});
