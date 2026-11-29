// node capture_built.mjs <url> [width] [height]
// The built hover moment in the running game, for comparison with the picked look B: the same
// scene and the same states as capture_game.mjs (a new guild in an empty save slot, a Furnace
// placed with no recipe, a Wood Foundation, a hero on a Redberry Bush), with real pointer moves
// and waits, and no mock-up drawn: what the game draws itself. Saves built_B_<l|s>_<state>_<rest|
// hover>.png beside this file. At a small window (1280 x 720) the oak grove and the Foundation.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5397/', W0 = '1920', H0 = '1080'] = process.argv.slice(2);
const W = +W0;
const H = +H0;
const small = W < 1600;
const tag = small ? 's' : 'l';
const report = { W, H, shots: [] };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    const mouse = async (x, y) => {
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    };
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(700); };
    await away();

    report.scene = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const Q = await import('/src/ui/dev/qaTools.js');
        const F = await import('/src/systems/board/Flags.js');
        const P = await import('/src/systems/board/Placement.js');
        const all = B.tokens();
        const byType = (t) => all.filter(k => k.typeId === t);
        const out = {};
        out.vein = byType('token_copper_ore_vein')[0]?.id;
        out.oak = byType('token_oak_tree').sort((a, b) => b.y - a.y || b.x - a.x)[0]?.id;
        const fd = Q.devPlaceToken('token_wood_foundation')?.instance?.id ?? null;
        out.foundationMove = fd ? P.moveTokenTo(fd, { x: 300, y: 400 })?.success : null;
        out.foundation = fd;
        const bush = byType('token_redberry_bush').sort((a, b) => a.y - b.y)[0];
        out.bush = bush?.id;
        ${small ? '' : `const placed = Q.devPlaceToken('token_furnace'); out.furnace = placed?.instance?.id ?? null;`}
        const hs = window.GameState.state.heroes;
        const heroId = Array.isArray(hs) ? (hs[0]?.id ?? hs[0]?.heroId) : Object.keys(hs || {})[0];
        out.heroId = heroId;
        ${small ? '' : `if (heroId && bush) out.order = F.orderToken(heroId, B.getTokenById(bush.id));`}
        return out;
    })()`);
    console.log('scene', report.scene);
    if (!small) {
        report.work = await page.evaluate(`(async () => {
            const B = await import('/src/systems/board/BoardState.js');
            for (let i = 0; i < 600 && B.workerOf('${report.scene.bush}') !== '${report.scene.heroId}'; i++) window.Game.GameLoop.runHandlers(100);
            for (let i = 0; i < 40; i++) window.Game.GameLoop.runHandlers(100);
            return { worker: B.workerOf('${report.scene.bush}') };
        })()`);
        console.log('work', report.work);
        await sleep(1500);
    }

    const centreOf = (id) => page.evaluate(`(() => { const el = document.querySelector('[data-token-art][data-token-id="${id}"]'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width }; })()`);
    const hover = async (id) => {
        const c = await centreOf(id);
        await mouse(Math.round(c.x) + 1, Math.round(c.y) + 4);
        // Past the 0.4 s moment.
        await sleep(700);
        return c;
    };
    const grab = async (name, c, box = small ? { l: 150, r: 150, t: 175, b: 110 } : { l: 190, r: 190, t: 235, b: 140 }) => {
        const clip = { x: Math.max(0, Math.round(c.x - box.l)), y: Math.max(0, Math.round(c.y - box.t)), width: box.l + box.r, height: box.t + box.b, scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
        console.log('saved', name);
    };
    /** What the moment drew on Token `id`, read from the page: for the report. */
    const probe = (id) => page.evaluate(`(() => {
        const o = document.querySelector('[data-token-overlay="${id}"]');
        const art = document.querySelector('[data-token-art][data-token-id="${id}"]');
        const lift = art?.querySelector('[data-token-lift]');
        return {
            lifted: lift?.getAttribute('data-lifted') === 'true', liftTop: lift?.style.top || '',
            footprint: !!art?.querySelector('[data-token-footprint]'),
            strip: !!o?.querySelector('[data-token-strip]'),
            gear: o?.querySelector('[data-token-strip] [data-station-gear]')?.getAttribute('data-station-gear') ?? null,
            skill: o?.querySelector('[data-strip-skill]')?.getAttribute('data-strip-skill') ?? null,
            name: o?.querySelector('[data-token-name]')?.textContent ?? null,
            mark: o?.querySelector('[data-problem-mark]')?.getAttribute('data-problem-mark') ?? null,
            ring: !!document.querySelector('[data-near-ring]')
        };
    })()`);

    const states = small
        ? [{ key: 'oak', id: report.scene.oak }, { key: 'foundation', id: report.scene.foundation, rest: true }]
        : [
            { key: 'foundation', id: report.scene.foundation, rest: true },
            { key: 'vein', id: report.scene.vein },
            { key: 'furnace', id: report.scene.furnace, rest: true },
            { key: 'bush', id: report.scene.bush }
        ];
    for (const st of states) {
        if (!st.id) { console.log('missing', st.key); continue; }
        const wide = st.key === 'foundation' ? (small ? { l: 170, r: 170, t: 170, b: 150 } : { l: 290, r: 290, t: 280, b: 250 }) : undefined;
        await away();
        const c = await centreOf(st.id);
        if (st.rest) {
            await grab(`built_B_${tag}_${st.key}_rest`, c, wide);
            report[`${st.key}_rest`] = await probe(st.id);
        }
        await hover(st.id);
        await grab(`built_B_${tag}_${st.key}_hover`, c, wide);
        report[`${st.key}_hover`] = await probe(st.id);
        console.log(st.key, report[`${st.key}_hover`]);
    }
    // A quick sweep: the pointer crosses the Tokens without resting; nothing but outlines.
    if (!small && report.scene.vein && report.scene.furnace) {
        await away();
        const ids = [report.scene.vein, report.scene.furnace, report.scene.bush, report.scene.foundation].filter(Boolean);
        let seen = false;
        for (const id of ids) {
            const c = await centreOf(id);
            await mouse(Math.round(c.x), Math.round(c.y));
            await sleep(120);
            const p = await probe(id);
            seen = seen || p.lifted || !!p.name || p.skill != null;
        }
        report.sweepShowedMoment = seen;
        console.log('sweep showed the moment:', seen);
    }
    const d = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(here, `built_B_${tag}_mat.png`), Buffer.from(d.data, 'base64'));
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, `built_report_${tag}.json`), JSON.stringify(report, null, 1));
    await chrome.close();
}
