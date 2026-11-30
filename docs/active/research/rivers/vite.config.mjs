// Rivers research: the game's own Vite config on a port and cache of its own, for the game itself (the capture of
// today's rivers) and for the harness page (the options).
//     npx vite --config docs/active/research/rivers/vite.config.mjs
// then open http://localhost:5497/ (the game) or http://localhost:5497/docs/active/research/rivers/harness.html.
import path from 'node:path';
import os from 'node:os';
import base from '../../../../vite.config.js';

const cfg = typeof base === 'function' ? await base({ command: 'serve', mode: 'development' }) : base;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../../..');
export default {
    ...cfg,
    root,
    cacheDir: path.join(os.tmpdir(), 'fg-vite.gp1-rivers'),
    server: { ...(cfg.server || {}), port: 5497, strictPort: true, open: false }
};
