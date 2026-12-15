import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { SRC, listFiles, readSource, codeOf, rel, setScanTimeout } from './fixtures/sourceScan.js';

/**
 * ⭐ A ship build has no QA panel, and its desktop shell has no QA-only command either: the one
 * switch that builds the page in ship mode (`tauri.ship.conf.json`, run by `npm run
 * tauri:build:ship`) also turns on the shell's `ship` Cargo feature, which leaves out
 * `crash_test_panic` and its registration. Dev and test builds keep both.
 */

setScanTimeout();

const ROOT = path.resolve(SRC, '..');
const read = (file) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const json = (file) => JSON.parse(read(file));
const CFG = '#[cfg(not(feature = "ship"))]';

/** The non-blank line before the first line matching `pattern` in `text`. */
function lineBefore(text, pattern) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const at = lines.findIndex(l => pattern.test(l));
    expect(at, String(pattern)).toBeGreaterThan(0);
    return lines.slice(0, at);
}

describe('one switch makes a ship build, page and shell', () => {
    it('the ship config builds the page in ship mode and the shell with the ship feature', () => {
        const scripts = json('package.json').scripts;
        expect(scripts['tauri:build:ship']).toContain('src-tauri/tauri.ship.conf.json');
        expect(scripts['build:ship']).toMatch(/--mode ship\b/);
        const ship = json('src-tauri/tauri.ship.conf.json').build;
        expect(ship.beforeBuildCommand).toBe('npm run build:ship');
        expect(ship.features).toContain('ship');
    });

    it('dev and test builds turn nothing of it on', () => {
        const test = json('src-tauri/tauri.conf.json').build;
        expect(test.features ?? []).not.toContain('ship');
        expect(test.beforeBuildCommand).not.toMatch(/ship/);
        expect(test.beforeDevCommand).not.toMatch(/ship/);
        expect(read('src-tauri/Cargo.toml')).toMatch(/\[features\][^[]*\nship = \[\]/);
        expect(read('src-tauri/Cargo.toml')).not.toMatch(/default = \[[^\]]*ship/);
    });

    it('the shell leaves the QA panic out of a ship build: its command and its registration', () => {
        const crashes = lineBefore(read('src-tauri/src/crashes.rs'), /^pub fn crash_test_panic\b/);
        expect(crashes.slice(-2)).toEqual([CFG, '#[tauri::command]']);
        const lib = lineBefore(read('src-tauri/src/lib.rs'), /^crashes::crash_test_panic\b/);
        expect(lib[lib.length - 1]).toBe(CFG);
    });

    it('only the QA panel asks for the QA panic, so a ship page never calls a missing command', () => {
        const callers = listFiles().filter(f => codeOf(readSource(f)).includes('crash_test_panic')).map(rel);
        expect(callers).toEqual(['ui/dev/crashTest.js']);
        const importers = listFiles().filter(f => /from ['"][./]*(?:dev\/)?crashTest\.js['"]/.test(codeOf(readSource(f)))).map(rel);
        expect(importers).toEqual(['ui/components/TestDashboard.jsx']);
        const root = codeOf(readSource(`${SRC}/ui/ReactRoot.jsx`));
        expect(root).toMatch(/\(QA_TOOLS \|\|[^\n]*\)\s*&&\s*\(\s*<>\s*<TestDashboard \/>/);
    });
});
