// The game's source files and the import resolver shared by tools/cycles.mjs and
// tools/reachability.mjs. A regex scan, not a parser: their outputs are leads.
import { readdirSync, statSync, existsSync } from 'fs';
import { resolve, dirname, join } from 'path';
import { fileURLToPath } from 'url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const SRC = join(ROOT, 'src');

function allFiles(dir, out = []) {
    for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        const st = statSync(p);
        if (st.isDirectory()) allFiles(p, out);
        else if (/\.(js|jsx)$/.test(name)) out.push(p.replace(/\\/g, '/'));
    }
    return out;
}

/** Every .js and .jsx file under src/, forward-slashed. */
export const files = allFiles(SRC);
export const fileSet = new Set(files);

/** The src/ file an import specifier names, or null for an npm package. */
export function resolveImport(fromFile, spec) {
    // '@/' alias → src/ (vite.config.js); other bare specifiers are npm packages.
    if (spec.startsWith('@/')) spec = join(SRC, spec.slice(2)).replace(/\\/g, '/');
    else if (!spec.startsWith('.')) return null;
    const base = resolve(dirname(fromFile), spec).replace(/\\/g, '/');
    for (const cand of [base, base + '.js', base + '.jsx', base + '/index.js', base + '/index.jsx']) {
        if (fileSet.has(cand)) return cand;
        if (existsSync(cand) && /\.(js|jsx)$/.test(cand)) return cand.replace(/\\/g, '/');
    }
    return null;
}

/** Strip block and line comments in ONE left-to-right pass, so only real code
 *  is scanned. One pass matters: a line comment that mentions a glob such as
 *  data/*.json must not open a block comment that swallows the imports below
 *  it. (FreeMatGuards.test.js's `codeOf` strips block comments first.) */
export function codeOf(text) {
    return text.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/[^\n]*/g, (m, pre) => (pre ?? '') + ' ');
}
