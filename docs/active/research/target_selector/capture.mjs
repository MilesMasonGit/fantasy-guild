// node docs/active/research/target_selector/capture.mjs [port] [cacheDir]
// The target selector in the running game: its own dev server and a throwaway headless Chrome (a new
// guild in an empty save), the QA panel's Science scene then its Hideout scene, real ticks, and
// the cards read and photographed. Saves <name>.png and report.json beside this file:
// - hideout_auto_face / hideout_auto_list: the QA Hideout, its pasture the only camp in reach,
//   picked by itself;
// - hideout_kept_list: a second pasture in the QA Hideout's reach: its pick kept, two rows;
// - hideout_several_list: a new Hideout with both pastures in reach: nothing picked, two rows;
// - lab_several_list: the QA Laboratory, a QA Oak and a Wolf in reach: nothing picked;
// - lab_auto_face / lab_auto_list: the Wolf moved off, the QA Oak picked by itself;
// - camp_dial: an enemy camp's card with its enemy's mastery dial.
import { writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep, onCleanup } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../../..');
const [port0 = '5461', cacheDir = path.join(os.tmpdir(), 'vite-target-selector')] = process.argv.slice(2);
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

const report = { shots: [] };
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
    const closeCard = async () => {
        await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        await sleep(250);
        await page.evaluate(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        await sleep(250);
    };
    const openCard = async (id) => {
        await closeCard();
        await page.evaluate(`(() => { const el = document.querySelector('[data-token-id="${id}"]'); el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); })()`);
        await sleep(900);
    };
    /** What the open card says of its selector, and its box. */
    const cardInfo = () => page.evaluate(`(() => {
        const c = document.querySelector('[data-token-card]');
        if (!c) return { found: false };
        const r = c.getBoundingClientRect();
        const rows = [...c.querySelectorAll('[data-target-option]')].map(o => ({ id: o.getAttribute('data-target-option'), text: o.textContent, picked: o.style.outline.includes('2px') }));
        return {
            found: true, view: c.getAttribute('data-card-view'), box: { x: r.x, y: r.y, width: r.width, height: r.height },
            chosen: c.querySelector('[data-target-chosen]')?.textContent ?? null,
            none: c.querySelector('[data-target-none]')?.textContent ?? null,
            change: c.querySelector('[data-target-choice] button')?.textContent ?? null,
            rows,
            dials: [...c.querySelectorAll('[data-card-block="mastery"]')].map(s => ({ kind: s.getAttribute('data-mastery-kind'), level: s.querySelector('[data-mastery-dial]')?.getAttribute('data-mastery-dial'), text: s.textContent }))
        };
    })()`);
    const shoot = async (name) => {
        const info = await cardInfo();
        report[name] = info;
        if (!info.found) { console.log('no card for', name); return; }
        const b = info.box;
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, Math.round(b.x) - 6), y: Math.max(0, Math.round(b.y) - 6), width: Math.round(b.width) + 12, height: Math.round(b.height) + 12, scale: 1 } });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name, info.view, info.chosen || info.none, info.rows.length, 'rows');
    };
    const toList = async () => {
        await page.evaluate(`document.querySelector('[data-target-choice] button')?.click()`);
        await sleep(500);
    };
    const gearOf = (id) => page.evaluate(`document.querySelector('[data-token-overlay="${id}"] [data-station-gear]')?.getAttribute('data-station-gear') ?? null`);

    // The Science scene first: it puts the QA ladder in while the content has none, so dials show.
    report.science = await page.evaluate(`(async () => (await import('/src/ui/dev/scienceScene.js')).setUpScienceScene())()`);
    report.crime = await page.evaluate(`(async () => (await import('/src/ui/dev/crimeScene.js')).setUpCrimeScene())()`);
    console.log('scenes', report.science, report.crime);

    // Before any tick: nothing picked anywhere.
    report.before = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        return B.tokens().filter(t => t.typeId === 'qa_crime_hideout' || t.typeId === 'qa_crime_quiet_hideout' || t.typeId === 'qa_science_lab').map(t => ({ typeId: t.typeId, stealFrom: t.stealFrom ?? null, studyKind: t.studyKind ?? null }));
    })()`);
    await ticks(5);
    report.after = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        return B.tokens().filter(t => t.typeId === 'qa_crime_hideout' || t.typeId === 'qa_crime_quiet_hideout' || t.typeId === 'qa_science_lab').map(t => ({ id: t.id, typeId: t.typeId, stealFrom: t.stealFrom ?? null, studyKind: t.studyKind ?? null }));
    })()`);
    console.log('picks', report.after);
    const hideout = report.after.find(t => t.typeId === 'qa_crime_hideout');
    const lab = report.after.find(t => t.typeId === 'qa_science_lab');
    await sleep(600);
    report.hideoutGearAtRest = await gearOf(hideout.id);
    report.labGearAtRest = await gearOf(lab.id);

    await openCard(hideout.id);
    await shoot('hideout_auto_face');
    await toList();
    await shoot('hideout_auto_list');

    // A second pasture in the QA Hideout's reach changes nothing; a new Hideout between both picks nothing.
    report.second = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const MP = await import('/src/systems/board/MatPlacement.js');
        const H = await import('/src/systems/board/Hideouts.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const N = await import('/src/systems/board/nearby.js');
        const hide = B.getTokenById('${hideout.id}');
        const first = B.getTokenById(hide.stealFrom);
        const put = (typeId, aim) => {
            const at = MP.findSpot(typeId, aim, { reach: 240 });
            const inst = at ? B.createTokenInstance(typeId, R.tokenStartingUses(typeId)) : null;
            return inst && P.placeTokenAt(inst, at)?.success ? inst : null;
        };
        const pasture2 = put('qa_crime_pasture', { x: hide.x, y: hide.y + 190 });
        for (let i = 0; i < 400; i++) window.Game.GameLoop.runHandlers(100);
        // In one go, with no tick between: a Hideout on open ground, then two pastures beside it.
        const G = await import('/src/config/matGeometry.js');
        let between = null;
        for (const aim of [{ x: 400, y: 400 }, { x: G.matW() - 400, y: 400 }, { x: 400, y: G.matH() - 400 }, { x: G.matW() - 400, y: G.matH() - 400 }]) {
            const h = put('qa_crime_hideout', aim);
            if (!h) continue;
            const a = put('qa_crime_pasture', { x: h.x + 170, y: h.y });
            const b = put('qa_crime_pasture', { x: h.x - 170, y: h.y + 40 });
            if (a && b && H.campsInReach(h).length >= 2) { between = h; break; }
        }
        for (let i = 0; i < 5; i++) window.Game.GameLoop.runHandlers(100);
        return {
            pasture2: pasture2?.id ?? null,
            inReachOfFirst: H.campsInReach(hide).map(c => c.id),
            firstStill: hide.stealFrom === first.id,
            between: between?.id ?? null,
            betweenCamps: between ? H.campsInReach(between).map(c => c.id) : [],
            betweenPick: between?.stealFrom ?? null
        };
    })()`);
    console.log('second', report.second);
    await sleep(500);
    await openCard(hideout.id);
    await toList();
    await shoot('hideout_kept_list');
    if (report.second.between) {
        await openCard(report.second.between);
        await shoot('hideout_several_list');
    }

    // The Laboratory: a QA Oak and the Wolf in reach, nothing picked; the Wolf moved off, the Oak picked.
    await openCard(lab.id);
    await shoot('lab_several_list');
    report.wolfMoved = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const MP = await import('/src/systems/board/MatPlacement.js');
        const N = await import('/src/systems/board/nearby.js');
        const L = await import('/src/systems/board/Laboratories.js');
        const lab = B.getTokenById('${lab.id}');
        const wolf = B.getTokenById(${JSON.stringify(report.science.wolfId)});
        if (!wolf) return { wolf: false, kind: lab.studyKind ?? null };
        const far = MP.findSpot(wolf.typeId, { x: lab.x, y: lab.y - N.reachRadius() * 2.2 }, { reach: 300 });
        const moved = far ? P.moveTokenTo(wolf.id, far)?.success : false;
        for (let i = 0; i < 5; i++) window.Game.GameLoop.runHandlers(100);
        return { wolf: true, moved, kinds: L.kindsInReach(lab), kind: lab.studyKind ?? null };
    })()`);
    console.log('wolf', report.wolfMoved);
    await sleep(500);
    await openCard(lab.id);
    await shoot('lab_auto_face');
    await toList();
    await shoot('lab_auto_list');

    // An enemy camp's card: the content's own camp on the mat if there is one, else the QA Pasture.
    report.camp = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const C = await import('/src/systems/board/Camps.js');
        const camps = B.tokens().filter(t => C.isEnemyCamp(t));
        const real = camps.find(t => !t.typeId.startsWith('qa_')) || camps[0];
        return real ? { id: real.id, typeId: real.typeId, enemies: C.enemiesOf(real.typeId) } : null;
    })()`);
    console.log('camp', report.camp);
    if (report.camp) {
        await openCard(report.camp.id);
        await shoot('camp_dial');
    }
    await closeCard();
    report.errors = page.consoleErrors?.slice(0, 20) ?? [];
} finally {
    writeFileSync(path.join(here, 'report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
    await server.close();
}
process.exit(0);
