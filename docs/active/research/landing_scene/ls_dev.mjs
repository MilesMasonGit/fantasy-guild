// This worktree's dev server on its own port and Vite cache, for the landing scene's checks.
//     node ls_dev.mjs <worktree root> <port>
import path from 'node:path';

const root = path.resolve(process.argv[2] || '.');
const port = Number(process.argv[3]) || 5917;
const { createServer } = await import('vite');
const tailwind = (await import('@tailwindcss/postcss')).default;
const autoprefixer = (await import('autoprefixer')).default;
const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.js'),
    css: { postcss: { plugins: [tailwind({ base: root }), autoprefixer()] } },
    cacheDir: path.join(root, 'node_modules', `.vite-landing-${path.basename(root)}`),
    server: { port, strictPort: true, host: 'localhost', open: false },
    logLevel: 'warn',
    clearScreen: false
});
await server.listen();
console.log(`landing dev server http://localhost:${port}/ pid ${process.pid}`);
