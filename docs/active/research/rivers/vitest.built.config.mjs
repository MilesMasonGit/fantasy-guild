// Rivers as built: Vitest in the node environment for time_built.test.js only (never the game's suite, which reads
// src/** alone). Run:
//     RIVERS_BUILT_OUT=<file.json> npx vitest run --config docs/active/research/rivers/vitest.built.config.mjs
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('../../../..', import.meta.url));

export default defineConfig({
    root,
    cacheDir: path.join(os.tmpdir(), 'fg-vite.gp1-rivers-built'),
    test: {
        environment: 'node',
        include: ['docs/active/research/rivers/time_built.test.js'],
        testTimeout: 900000
    }
});
