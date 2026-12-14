// Bank this version's saves: a new game, an hour in and a big late guild, made through the engine
// (`src/tests/fixtures/saveBank.js`) and written to `src/tests/fixtures/saveBank/<GAME_VERSION>/`,
// then the whole bank checked once (`src/tests/SaveBank.test.js`). TESTING.md, "The save bank".
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEST = 'src/tests/SaveBank.test.js';
const BANK = path.join(root, 'src/tests/fixtures/saveBank');

// Without another seed: the bank is the same file each time it is made from the same code and content.
const env = { ...process.env };
delete env.FG_TEST_SEED;

execSync(`npx vitest run ${TEST}`, { cwd: root, stdio: 'inherit', env: { ...env, FG_BANK_SAVES: '1' } });
execSync(`npx vitest run ${TEST}`, { cwd: root, stdio: 'inherit', env });

for (const version of fs.readdirSync(BANK).sort()) {
    const dir = path.join(BANK, version);
    for (const file of fs.readdirSync(dir).sort()) {
        console.log(`${version}/${file}: ${(fs.statSync(path.join(dir, file)).size / 1024).toFixed(0)} KB`);
    }
}
