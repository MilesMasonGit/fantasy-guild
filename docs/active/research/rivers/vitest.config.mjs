// Rivers research: Vitest in the node environment for time_node.test.js only (never the game's suite, which reads
// src/** alone). Run:
//     npx vitest run --config docs/active/research/rivers/vitest.config.mjs
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const root = fileURLToPath(new URL('../../../..', import.meta.url));

export default defineConfig({
    root,
    // Its own cache outside the shared node_modules.
    cacheDir: path.join(os.tmpdir(), 'fg-vite.gp1-rivers-vitest'),
    test: {
        environment: 'node',
        include: ['docs/active/research/rivers/time_node.test.js'],
        testTimeout: 600000
    }
});
