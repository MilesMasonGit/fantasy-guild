// Start area (brief 1230 A1): the game's own Vite config on a port and cache of its own, for the harness page.
//     npx vite --config docs/active/research/start_area/vite.config.mjs
// then open http://localhost:5493/docs/active/research/start_area/harness.html (capture.mjs does).
import path from 'node:path';
import os from 'node:os';
import base from '../../../../vite.config.js';

const cfg = typeof base === 'function' ? await base({ command: 'serve', mode: 'development' }) : base;
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '../../../..');
export default {
    ...cfg,
    root,
    cacheDir: path.join(os.tmpdir(), 'fg-vite.start-area'),
    server: { ...(cfg.server || {}), port: 5493, strictPort: true, open: false }
};
