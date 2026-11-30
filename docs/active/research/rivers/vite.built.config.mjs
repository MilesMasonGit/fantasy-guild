// The rivers as built: the game's own Vite config on a port and cache of its own (the port from RIVERS_PORT, 5498
// by default), for the running game and for built.html.
//     npx vite --config docs/active/research/rivers/vite.built.config.mjs
import path from 'node:path';
import os from 'node:os';
import base from '../../../../vite.config.js';

const cfg = typeof base === 'function' ? await base({ command: 'serve', mode: 'development' }) : base;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../../..');
const port = Number(process.env.RIVERS_PORT) || 5498;
export default {
    ...cfg,
    root,
    cacheDir: path.join(os.tmpdir(), `fg-vite.${path.basename(root)}-built-${port}`),
    server: { ...(cfg.server || {}), port, strictPort: true, open: false }
};
