#!/usr/bin/env node
/**
 * The agents' helper for change packs (format: cms/incoming/README.md).
 *
 *   node cms/changePackTool.mjs check <pack.json>
 *       Says whether the CMS will accept the pack, and why not.
 *   node cms/changePackTool.mjs stamp <pack.json> [--from <workspace.json>]
 *       Fills in the "fingerprint" of every edit and delete from the workspace the pack is made
 *       against: by default the CMS workspace on disk, else the newest CMS autosave
 *       (cms/backups/autosave_*.json) while it is newer than data/, else data/ with the plan
 *       (cms/packWorkspace.mjs). Every command prints which.
 *       Overwrites the fingerprints already there, so stamp right after reading the values.
 *   node cms/changePackTool.mjs gate <pack.json> [--from <workspace.json>] [--write]
 *       The agent gate (src/engine/packGate.js): applies the pack to the same workspace in memory,
 *       works the ledger out before and after, and says what moves. Exits 1 when the pack is
 *       blocked: it adds a Block finding, moves a stage beyond the tolerance undeclared ("intent"
 *       in the README), or adds a waiver. --write records the verdict in the pack as "gate".
 *   node cms/changePackTool.mjs world [--seeds <n>] [--from <workspace.json>]
 *       The Ledger's World plan over many worlds (src/engine/ledgerWorld.js): generates seeds 1 to
 *       n (100 by default) and says how many pass checks F, what fails in how many worlds, the
 *       per-skill bands and the price spreads per ring.
 *   node cms/changePackTool.mjs balance [--from <workspace.json>] [--out <pack.json>] [--levers=<a,b>] [--json <result.json>]
 *       The Ledger's balancing preview (src/engine/ledgerBalance.js): the stages and walls before
 *       and after the numbers it proposes, the largest moves, and what numbers cannot fix. --out
 *       writes the proposals as a change pack (never into cms/incoming/: a preview is not for the
 *       inbox); --json writes the whole preview.
 *   node cms/changePackTool.mjs coins [--from <workspace.json>] [--rows <n>] [--json <result.json>]
 *       The ledger's coins (src/engine/ledgerCoins.js): what one hero earns by each stage, every
 *       price that may ask coins with the coin curve's proposal, each enemy's Coin drop beside what
 *       its loot sells for. For the coin pack: only `balance` writes coin numbers, and only for
 *       prices that already ask coins.
 *
 * Reads only; writes nothing but the pack file it was given (stamp, and gate with --write) and the
 * files balance is told to write.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { validatePack, fingerprint, currentValue } from './src/engine/changePacks.js';
import { loadWorkspace as loadWorkspaceAt } from './packWorkspace.mjs';

const cmsDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(cmsDir, '..');

function readJson(file) {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
}

// Every command that reads a workspace prints its source, which names the file and why it was chosen.
const loadWorkspace = (from) => loadWorkspaceAt(root, from);

/**
 * The ledger's engines through Vite, as the CMS runs them: they use Vite's own imports (the
 * calibration's bundled sources), which plain Node cannot load.
 */
async function gateEngine() {
    const { createServer } = await import('vite');
    const server = await createServer({
        configFile: false, root: cmsDir, logLevel: 'error', appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
    });
    const jobs = await server.ssrLoadModule('/src/engine/ledgerJobs.js');
    const gate = await server.ssrLoadModule('/src/engine/packGate.js');
    const compare = await server.ssrLoadModule('/src/engine/ledgerCompare.js');
    return { server, jobs, gate, compare };
}

const [cmd, file, ...rest] = process.argv.slice(2);

if (cmd === 'world') {
    const args = process.argv.slice(3);
    const opt = (name) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : null; };
    const { source, workspace } = loadWorkspace(opt('--from'));
    const { createServer } = await import('vite');
    const server = await createServer({
        configFile: false, root: cmsDir, logLevel: 'error', appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
        const world = await server.ssrLoadModule('/src/engine/ledgerWorld.js');
        const context = world.workspaceWorldContext(workspace);
        console.log(`Against ${source}.`);
        console.log(world.sweepText(world.sweepWorkspace(context, Number(opt('--seeds')) || 100)));
    } finally {
        await server.close();
    }
    process.exit(0);
}

if (cmd === 'balance') {
    const args = process.argv.slice(3);
    const opt = (name) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : null; };
    const incoming = path.join(cmsDir, 'incoming') + path.sep;
    for (const flag of ['--out', '--json']) {
        const target = opt(flag);
        if (target && (path.resolve(target) + path.sep).startsWith(incoming)) {
            console.error(`Refused: ${flag} points into cms/incoming/. A balancing preview is staged elsewhere (the session scratchpad), never in the owner's inbox.`);
            process.exit(2);
        }
    }
    const leverFlag = args.find((a) => a.startsWith('--levers='));
    const levers = leverFlag ? leverFlag.slice('--levers='.length).split(',').map((l) => l.trim()).filter(Boolean) : null;
    const { source, workspace } = loadWorkspace(opt('--from'));
    const { createServer } = await import('vite');
    const server = await createServer({
        configFile: false, root: cmsDir, logLevel: 'error', appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
        const balance = await server.ssrLoadModule('/src/engine/ledgerBalance.js');
        const valid = Object.values(balance.LEVER);
        const unknown = (levers || []).filter((l) => !valid.includes(l));
        if (levers && (!levers.length || unknown.length)) {
            console.error(`Refused: ${unknown.length ? `unknown lever ${unknown.join(', ')}` : '--levers names no lever'}. Valid levers: ${valid.join(', ')}.`);
            process.exit(2);
        }
        const result = balance.workspaceBalance(workspace);
        console.log(`Against ${source}. Worked out in ${(result.ms / 1000).toFixed(1)} s, ${result.rounds} round(s).`);
        console.log(balance.balanceText(result));
        if (opt('--json')) {
            fs.writeFileSync(opt('--json'), JSON.stringify(result, (k, v) => (v === Infinity ? 'Infinity' : v), 2) + '\n');
            console.log(`The whole preview written to ${opt('--json')}.`);
        }
        if (opt('--out')) {
            const pack = balance.balancePack(workspace, result, levers ? { levers } : {});
            fs.writeFileSync(opt('--out'), JSON.stringify(pack, null, 2) + '\n');
            const check = validatePack(pack);
            console.log(`Change pack written to ${opt('--out')}: ${pack.entries.length} entr${pack.entries.length === 1 ? 'y' : 'ies'}${check.ok ? '' : ` (the CMS would refuse it: ${check.errors.join(' ')})`}.`);
            if (levers) {
                const left = result.proposals.filter((p) => !levers.includes(p.lever)).length;
                console.log(`The pack kept the levers ${levers.join(', ')} and left out ${left} proposal${left === 1 ? '' : 's'} of other levers (it declares no stage intent).`);
            }
        }
    } finally {
        await server.close();
    }
    process.exit(0);
}

if (cmd === 'coins') {
    const args = process.argv.slice(3);
    const opt = (name) => { const i = args.indexOf(name); return i !== -1 ? args[i + 1] : null; };
    const { source, workspace } = loadWorkspace(opt('--from'));
    const { createServer } = await import('vite');
    const server = await createServer({
        configFile: false, root: cmsDir, logLevel: 'error', appType: 'custom',
        server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
    });
    try {
        const coins = await server.ssrLoadModule('/src/engine/ledgerCoins.js');
        const result = coins.workspaceCoins(workspace);
        console.log(`Against ${source}.`);
        console.log(coins.coinsText(result, { rows: Number(opt('--rows')) || 40 }));
        if (opt('--json')) {
            fs.writeFileSync(opt('--json'), JSON.stringify(result, (k, v) => (v === Infinity ? 'Infinity' : v), 2) + '\n');
            console.log(`The whole list written to ${opt('--json')}.`);
        }
    } finally {
        await server.close();
    }
    process.exit(0);
}

if (!['check', 'stamp', 'gate'].includes(cmd) || !file) {
    console.log('Usage: node cms/changePackTool.mjs check|stamp|gate <pack.json> [--from <workspace.json>] [--write]');
    console.log('       node cms/changePackTool.mjs world [--seeds <n>] [--from <workspace.json>]');
    console.log('       node cms/changePackTool.mjs balance [--from <workspace.json>] [--out <pack.json>] [--levers=<a,b>] [--json <result.json>]');
    console.log('       node cms/changePackTool.mjs coins [--from <workspace.json>] [--rows <n>] [--json <result.json>]');
    process.exit(2);
}
const fromIdx = rest.indexOf('--from');
const fromFile = fromIdx !== -1 ? rest[fromIdx + 1] : null;

let pack;
try {
    pack = readJson(file);
} catch (err) {
    console.error('Not valid JSON: ' + err.message);
    process.exit(1);
}

if (cmd === 'stamp') {
    const { source, workspace } = loadWorkspace(fromFile);
    let stamped = 0;
    for (const entry of pack.entries || []) {
        if (entry?.op !== 'edit' && entry?.op !== 'delete') continue;
        const current = currentValue(workspace, entry.kind, entry.id);
        if (!current) {
            console.warn(`Not in the workspace, left unstamped: ${entry.kind} ${entry.id}`);
            continue;
        }
        entry.fingerprint = fingerprint(current);
        stamped += 1;
    }
    fs.writeFileSync(file, JSON.stringify(pack, null, 2) + '\n');
    console.log(`Stamped ${stamped} entr${stamped === 1 ? 'y' : 'ies'} against ${source}`);
}

const check = validatePack(pack, { fileName: path.basename(file) });
if (cmd === 'gate') {
    if (!check.ok) {
        console.error('Blocked: the CMS will refuse this pack:\n- ' + check.errors.join('\n- '));
        process.exit(1);
    }
    const { source, workspace } = loadWorkspace(fromFile);
    const engine = await gateEngine();
    let result;
    try {
        result = engine.gate.runGate(workspace, pack, engine.jobs.workspaceSnapshot);
    } finally {
        await engine.server.close();
    }
    const { moveText, stageMoveText } = engine.compare;
    const list = (title, lines) => { if (lines.length) console.log(`${title}\n${lines.map((l) => '- ' + l).join('\n')}`); };
    console.log(`${result.verdict === 'pass' ? 'PASS' : 'BLOCKED'}: ${result.summary}`);
    console.log(`Against ${source} (${result.workspaceFingerprint}).`);
    list('Why it is blocked:', result.blocks.map((b) => b.message));
    list('Stage times:', result.diff.stages.filter((s) => s.pct || s.lost).map(stageMoveText));
    list(`Moved entries (${result.diff.moved.length}, furthest first):`, result.diff.moved.slice(0, 15).map((m) => `${m.name}: ${moveText(m)}`)
        .concat(result.diff.moved.length > 15 ? [`and ${result.diff.moved.length - 15} more`] : []));
    list('Checks added:', result.diff.added.map((f) => `${f.severity}: ${f.name ? f.name + ': ' : ''}${f.message}`));
    list('Checks cleared:', result.diff.cleared.map((f) => `${f.severity}: ${f.name ? f.name + ': ' : ''}${f.message}`));
    list('Notes:', result.notes);
    if (rest.includes('--write')) {
        pack.gate = engine.gate.gateRecord(result);
        fs.writeFileSync(file, JSON.stringify(pack, null, 2) + '\n');
        console.log('Written into the pack as "gate".');
    }
    process.exit(result.verdict === 'pass' ? 0 : 1);
}
if (check.ok) {
    console.log(`OK: ${pack.entries.length} entr${pack.entries.length === 1 ? 'y' : 'ies'}, ready for review in the CMS.`);
} else {
    console.error('The CMS will refuse this pack:\n- ' + check.errors.join('\n- '));
    process.exit(1);
}
