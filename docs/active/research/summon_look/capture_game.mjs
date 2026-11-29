// node capture_game.mjs <url> [spots.json]
// The running game (a dev server of this branch, an empty save slot in headless Chrome's throwaway
// profile): a new guild; for each enemy a summon copies, a fixture summon Token is registered in the
// page (nothing under data/ changes) with no sprite of its own, a Summoned worker of it is called,
// and a real enemy of the same kind is placed beside it. The game loop is then stopped so nothing
// moves. Saves the whole mat (mat.png), and for each spot and kind the pair as the branch draws it
// (the fallback: the enemy's art, untinted) and with each look's picture (looks/, make_looks.mjs)
// swapped into the summon's figure in the page: shots/<ground>_<kind>_<look>.png. shots/mat_first_run.png
// is from a first run that did not clear the mat and placed the pairs 330 u apart.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { LOOKS, PAD } from './make_looks.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
mkdirSync(shots, { recursive: true });
const [url = 'http://localhost:5477/', spotsFile] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const ENEMY_TYPES = { slime: 'token_small_slime', water: 'token_water_elemental', fire: 'token_fire_elemental', thorn: 'token_thorn_elemental' };
// Mat points (mat units) where each ground's row stands: the summons in a row, each real enemy
// 170 u to its right; the mat is cleared first (Hall included) so only ground shows.
const spots = spotsFile ? JSON.parse(readFileSync(spotsFile, 'utf8')) : { light: { x: 230, y: 420 } };
const dataUrl = (f) => 'data:image/png;base64,' + readFileSync(path.join(here, 'looks', f)).toString('base64');
const report = { W, H, spots, shots: [] };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
    await sleep(800);

    report.scene = await page.evaluate(`(async () => {
        const T = await import('/src/config/registries/tokenRegistry.js');
        const S = await import('/src/systems/board/Summons.js');
        const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const Q = await import('/src/ui/dev/qaTools.js');
        const enemies = ${JSON.stringify(ENEMY_TYPES)};
        const spots = ${JSON.stringify(spots)};
        const defs = {};
        for (const [k, of] of Object.entries(enemies)) {
            defs['qa_summoned_' + k] = { id: 'qa_summoned_' + k, name: 'Summoned ' + (T.getTokenType(of)?.name || k), rarity: 'common', theme: 'qa',
                summon: { of, skills: { mining: 10 } } };
        }
        T.registerTokenTypes(defs);
        Q.clearBoard();
        const hs = window.GameState.state.heroes;
        const heroId = hs[0]?.id;
        const out = { heroId, rows: {} };
        for (const [ground, at] of Object.entries(spots)) {
            const row = out.rows[ground] = {};
            let i = 0;
            for (const [k, of] of Object.entries(enemies)) {
                const x = at.x + i * 400;
                const y = at.y;
                i++;
                const circle = { id: 'qa_circle_' + ground + '_' + k, x, y: y - (await import('/src/config/matGeometry.js')).artRadiusOf(of) - 72, typeId: of };
                const rec = S.chargeFromCircle(circle, 'qa_summoned_' + k, heroId);
                const placed = Q.devPlaceToken(of);
                const moved = placed?.instance ? P.moveTokenTo(placed.instance.id, { x: x + 170, y }) : null;
                row[k] = { summon: rec?.id, spriteId: rec?.spriteId, tokenArt: T.tokenSpritePath('qa_summoned_' + k), enemy: placed?.instance?.id, moved: moved?.success ?? moved };
            }
        }
        return out;
    })()`);
    report.stopped = await page.evaluate(`(() => { window.Game.GameLoop.stop(); return true; })()`);
    console.log('scene', JSON.stringify(report.scene, null, 1));
    await sleep(2500);
    await page.mouse('mouseMoved', W - 10, H - 10);
    await sleep(1500);

    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
        writeFileSync(path.join(shots, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
    };
    await shot('mat', { x: 0, y: 0, width: W, height: H });

    // Each summon figure's and enemy's box on screen, and the art size the mat draws a 1x1 Token at.
    const boxOf = (sel) => `(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`;
    for (const [ground, row] of Object.entries(report.scene.rows)) {
        for (const [k, ids] of Object.entries(row)) {
            const hero = await page.evaluate(boxOf(`[data-board-hero="${ids.summon}"] img`));
            const enemy = await page.evaluate(boxOf(`[data-token-id="${ids.enemy}"] img`));
            ids.heroBox = hero;
            ids.enemyBox = enemy;
            if (!hero || !enemy) continue;
            const pad = Math.round(hero.w * 0.35);
            const x0 = Math.floor(Math.min(hero.x, enemy.x) - pad);
            const y0 = Math.floor(Math.min(hero.y, enemy.y) - pad);
            const x1 = Math.ceil(Math.max(hero.x + hero.w, enemy.x + enemy.w) + pad);
            const y1 = Math.ceil(Math.max(hero.y + hero.h, enemy.y + enemy.h) + pad * 1.6);
            const clip = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
            await shot(`${ground}_${k}_fallback`, clip);
            for (const letter of Object.keys(LOOKS)) {
                await page.evaluate(`(() => {
                    const img = document.querySelector('[data-board-hero="${ids.summon}"] img');
                    if (!img.dataset.w) { img.dataset.w = img.style.width || ''; img.dataset.h = img.style.height || ''; img.dataset.src = img.src; }
                    const base = parseFloat(getComputedStyle(img).width);
                    const n = img.naturalWidth || 64;
                    const grown = base * (n + ${2 * PAD}) / n;
                    img.src = '${dataUrl(`look_${letter}_${k}.png`)}';
                    img.style.width = grown + 'px';
                    img.style.height = grown + 'px';
                    img.style.maxWidth = 'none';
                })()`);
                await sleep(250);
                await shot(`${ground}_${k}_${letter}`, clip);
                await page.evaluate(`(() => {
                    const img = document.querySelector('[data-board-hero="${ids.summon}"] img');
                    img.src = img.dataset.src; img.style.width = img.dataset.w; img.style.height = img.dataset.h; img.style.maxWidth = '';
                    delete img.dataset.w;
                })()`);
            }
        }
    }
    report.fit = await page.evaluate(`(() => { const a = document.querySelector('[data-token-art] img, [data-token-id] img'); return a ? { shown: a.getBoundingClientRect().width, natural: a.naturalWidth } : null; })()`);
    // The darker grounds, as the game draws their sheets (muted), and the size of one ground pixel:
    // the page lays its dark rows on these, since the Starter mat has no dark ground.
    report.grounds = await page.evaluate(`(async () => {
        const G = await import('/src/ui/components/board/groundSheets.js');
        const R = await import('/src/config/registries/terrainRegistry.js');
        const S = await import('/src/ui/components/board/groundScreen.js');
        const out = { groundPixel: S.groundPixel(), sheets: {} };
        for (const id of ['grass_dark', 'stone', 'grass']) {
            const t = G.mutedSheet(R.sheetPath(id));
            if (!t) continue;
            const c = document.createElement('canvas');
            c.width = R.SHEET_PX; c.height = R.SHEET_PX;
            const bytes = t.data || t;
            c.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(bytes), R.SHEET_PX, R.SHEET_PX), 0, 0);
            out.sheets[id] = c.toDataURL('image/png');
        }
        return out;
    })()`);
    for (const [id, url] of Object.entries(report.grounds.sheets || {})) {
        writeFileSync(path.join(shots, `ground_${id}.png`), Buffer.from(url.split(',')[1], 'base64'));
        report.grounds.sheets[id] = `shots/ground_${id}.png`;
    }
    if (page.consoleErrors.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    writeFileSync(path.join(here, 'game_report.json'), JSON.stringify(report, null, 1));
    console.log('fit', report.fit, 'errors', report.consoleErrors?.length || 0);
} finally {
    await chrome.close();
}
