// node docs/active/research/card_layouts/capture.mjs [port] [cacheDir]
// Card layouts and backgrounds per skill (brief 970 P6): the comparison pictures, drawn by the
// running game. Its own dev server and a throwaway headless Chrome (a new guild in an empty save),
// the QA panel's Science and Hideout scenes, a QA Summoning Circle made in memory (no Circle is in
// the content yet), the other Tokens placed from the content. Every card is opened on the mat, its
// framed box cloned onto a stage at its full height, and the stage photographed: the proposals and
// the background treatments are the real cards' own elements, moved and restyled on the clone
// (nothing in the game's source changes). Saves the PNGs and report.json beside this file.
import { writeFileSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, onCleanup } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const [port0 = '5471', cacheDir = path.join(os.tmpdir(), 'vite-card-layouts')] = process.argv.slice(2);
const PORT = Number(port0);
const W = 1920;
const H = 1080;

const { createServer } = await import('vite');
const server = await createServer({
    root,
    configFile: path.join(root, 'vite.config.js'),
    cacheDir,
    server: { port: PORT, strictPort: true, host: 'localhost', open: false },
    logLevel: 'warn',
    clearScreen: false
});
await server.listen();
onCleanup(() => { server.close(); });

const LIB = readFileSync(path.join(here, 'stage_lib.js'), 'utf8');
const SPECS = JSON.parse(readFileSync(path.join(here, 'specs.json'), 'utf8'));

const report = { cards: {}, shots: [] };
const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(`http://localhost:${PORT}/`);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(600);

    const ticks = (n) => page.evaluate(`(() => { for (let i = 0; i < ${n}; i++) window.Game.GameLoop.runHandlers(100); })()`);
    const escape = async () => {
        for (let i = 0; i < 2; i++) {
            await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
            await sleep(250);
        }
    };

    report.science = await page.evaluate(`(async () => (await import('/src/ui/dev/scienceScene.js')).setUpScienceScene())()`);
    report.crime = await page.evaluate(`(async () => (await import('/src/ui/dev/crimeScene.js')).setUpCrimeScene())()`);
    console.log('scenes', report.science?.ok, report.crime?.ok);

    // The rest of the Tokens, from the content; the Circle and its summon in memory.
    report.placed = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const MP = await import('/src/systems/board/MatPlacement.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const I = await import('/src/config/registries/itemRegistry.js');
        const RP = await import('/src/config/registries/recipePoolRegistry.js');
        const SR = await import('/src/systems/board/StationRecipe.js');
        const K = await import('/src/systems/effects/statements.js');
        I.registerItems({ qa_nature_mote: { id: 'qa_nature_mote', name: 'Nature Mote', type: 'material', stackable: true, sprite: 'i_emerald_uncut' } });
        R.registerTokenTypes({
            qa_summoned_slime: { id: 'qa_summoned_slime', name: 'Summoned Small Slime', rarity: 'common', theme: 'qa', summon: { of: 'token_small_slime', skills: { farming: 10 } } },
            qa_circle: {
                id: 'qa_circle', name: 'Summoning Circle', tokenType: 'station', rarity: 'rare', theme: 'qa', uses: null, sprite: 't_campfire',
                summonCircle: { charges: 3, perLevel: 0.1 },
                config: { skill: 'summoning', skillRequired: 1, cycleTimeMs: 20000, xp: 0, inputs: [], outputs: [] },
                statements: [{ id: 'stm_qa_circle_station', keyword: K.KEYWORD.STATION, payload: { skill: 'summoning' } }]
            }
        });
        RP.registerRecipePools({ summoning: [{
            id: 'recipe_qa_summon_slime', name: 'Summoned Small Slime', skill: 'summoning', levelRequirement: 1, requiresContext: [],
            inputs: [{ itemId: 'item_redberry', quantity: 4 }, { itemId: 'qa_nature_mote', quantity: 1 }],
            outputs: [{ tokenId: 'qa_summoned_slime', chance: 100, minQty: 1, maxQty: 1 }],
            durationMs: 20000, xp: 12
        }] }, { takeOver: false });
        const put = (typeId, aim) => {
            const at = MP.findSpot(typeId, aim, { reach: 400 }) || MP.findSpotAnywhere(typeId, aim, {});
            const inst = at ? B.createTokenInstance(typeId, R.tokenStartingUses(typeId)) : null;
            return inst && P.placeTokenAt(inst, at)?.success ? inst : null;
        };
        const pick = (inst, test) => {
            if (!inst) return null;
            const def = R.getTokenType(inst.typeId);
            const pool = SR.poolFor(def);
            const r = pool.find(test) || pool.find(x => (x.inputs || []).length) || pool[0];
            if (r) SR.setSelectedRecipe(inst, r.id, def);
            return r?.id || null;
        };
        const out = {};
        const want = {
            station: ['token_furnace', { x: 700, y: 800 }],
            field: ['token_wheat_field', { x: 500, y: 650 }],
            spot: ['token_fishing_spot', { x: 1200, y: 900 }],
            foundation: ['token_wood_foundation', { x: 1500, y: 800 }],
            shrine: ['token_nature_shrine', { x: 1650, y: 650 }],
            enemy: ['token_goblin', { x: 1100, y: 250 }],
            camp: ['token_goblin_camp', { x: 800, y: 200 }],
            circle: ['qa_circle', { x: 1300, y: 600 }],
            workshop: ['token_workbench', { x: 600, y: 950 }],
            kitchen: ['token_cooking_pot', { x: 900, y: 950 }],
            apothecary: ['token_alchemy_table', { x: 300, y: 950 }],
            builders: ['token_builders_yard', { x: 1700, y: 950 }],
            crab: ['token_crab', { x: 1400, y: 150 }],
            wolf: ['token_wolf', { x: 1550, y: 300 }],
            slime: ['token_greater_slime', { x: 1250, y: 400 }]
        };
        for (const [k, [typeId, aim]] of Object.entries(want)) {
            const inst = put(typeId, aim);
            out[k] = inst ? inst.id : null;
        }
        const byId = (id) => B.getTokenById(id);
        out.stationRecipe = pick(byId(out.station), r => /copper bar/i.test(r.name || ''));
        out.fieldRecipe = pick(byId(out.field), r => /wheat/i.test(r.name || ''));
        out.foundationRecipe = pick(byId(out.foundation), r => true);
        out.circleRecipe = pick(byId(out.circle), r => r.id === 'recipe_qa_summon_slime');
        out.workshopRecipe = pick(byId(out.workshop), r => (r.inputs || []).length > 0);
        out.kitchenRecipe = pick(byId(out.kitchen), r => (r.inputs || []).length > 0);
        out.apothecaryRecipe = pick(byId(out.apothecary), r => (r.inputs || []).length > 0);
        out.buildersRecipe = pick(byId(out.builders), r => (r.inputs || []).length > 0);
        out.shrineRecipe = pick(byId(out.shrine), r => true);
        const firstOf = (typeId) => B.tokens().find(t => t.typeId === typeId)?.id || null;
        out.vein = firstOf('token_copper_ore_vein');
        out.tree = firstOf('token_oak_tree');
        out.hideout = firstOf('qa_crime_hideout');
        out.lab = firstOf('qa_science_lab');
        // Two kinds in its reach, so nothing is picked by itself: pick the first, as a player would.
        const L = await import('/src/systems/board/Laboratories.js');
        const lab = byId(out.lab);
        const kinds = lab ? L.kindsInReach(lab) : [];
        const kind = kinds[0]?.kind ?? kinds[0] ?? null;
        out.labKind = kind && L.setStudyKind(lab, kind) ? kind : null;
        return out;
    })()`);
    console.log('placed', report.placed);
    await ticks(5);
    await sleep(800);

    await page.evaluate(LIB);
    report.prep = await page.evaluate('window.__prep()');
    console.log('prep', report.prep);

    // Every card the pictures use, opened on the mat and cloned at its full height.
    const KINDS = SPECS.grab;
    for (const kind of KINDS) {
        const id = report.placed[kind];
        if (!id) { console.log('no token for', kind); continue; }
        await escape();
        await page.evaluate(`(() => { const el = document.querySelector('[data-token-id="${id}"]'); el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); })()`);
        await sleep(1000);
        const info = await page.evaluate(`window.__grab(${JSON.stringify(kind)})`);
        report.cards[kind] = info;
        console.log('grabbed', kind, info?.found ? `${info.height}px ${info.view} [${(info.blocks || []).join(',')}]` : 'NOT FOUND');
    }
    await escape();

    // The pictures: each a stage of cloned cards, photographed whole.
    for (const shot of SPECS.shots) {
        const box = await page.evaluate(`window.__compose(${JSON.stringify(shot)})`);
        if (!box?.ok) { console.log('compose failed', shot.name, box?.error); continue; }
        await page.setViewport(Math.max(W, box.width), Math.max(H, box.height));
        await sleep(400);
        await page.evaluate(`window.__fixArt()`);
        await sleep(300);
        const measured = await page.evaluate(`window.__measure()`);
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: box.width, height: box.height, scale: 1 } });
        writeFileSync(path.join(here, `${shot.name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push({ name: shot.name, width: box.width, height: box.height, cards: measured });
        console.log('saved', shot.name, box.width, 'x', box.height);
        await page.evaluate(`window.__unstage()`);
        await page.setViewport(W, H);
        await sleep(200);
    }
} finally {
    writeFileSync(path.join(here, 'report.json'), JSON.stringify(report, null, 2));
    await chrome.close?.();
    await server.close();
    process.exit(0);
}
