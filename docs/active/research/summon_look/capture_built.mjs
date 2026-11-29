// node capture_built.mjs <url>
// The built look A in the running game (a dev server of the branch, an empty save slot in headless
// Chrome's throwaway profile), set up as capture_game.mjs does: for each enemy a summon copies, a
// fixture summon Token with no sprite of its own is registered in the page (nothing under data/
// changes), a Summoned worker of it is called, and a real enemy of the same kind placed beside it;
// the game loop is stopped. Nothing is swapped in: the page draws what the branch draws. Saves each
// pair at rest and with the pointer on the summon: built_A_<kind>_rest.png, built_A_<kind>_hover.png.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5479/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const ENEMY_TYPES = { slime: 'token_small_slime', water: 'token_water_elemental', fire: 'token_fire_elemental', thorn: 'token_thorn_elemental' };
const at = { x: 230, y: 420 };
const report = { W, H, shots: [] };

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
        const P = await import('/src/systems/board/Placement.js');
        const Q = await import('/src/ui/dev/qaTools.js');
        const G = await import('/src/config/matGeometry.js');
        const enemies = ${JSON.stringify(ENEMY_TYPES)};
        const at = ${JSON.stringify(at)};
        const defs = {};
        for (const [k, of] of Object.entries(enemies)) {
            defs['qa_summoned_' + k] = { id: 'qa_summoned_' + k, name: 'Summoned ' + (T.getTokenType(of)?.name || k), rarity: 'common', theme: 'qa',
                summon: { of, skills: { mining: 10 } } };
        }
        T.registerTokenTypes(defs);
        Q.clearBoard();
        const heroId = window.GameState.state.heroes[0]?.id;
        const rows = {};
        let i = 0;
        for (const [k, of] of Object.entries(enemies)) {
            const x = at.x + i * 400;
            const y = at.y;
            i++;
            const circle = { id: 'qa_circle_' + k, x, y: y - G.artRadiusOf(of) - 72, typeId: of };
            const rec = S.chargeFromCircle(circle, 'qa_summoned_' + k, heroId);
            const placed = Q.devPlaceToken(of);
            const moved = placed?.instance ? P.moveTokenTo(placed.instance.id, { x: x + 170, y }) : null;
            rows[k] = { summon: rec?.id, spriteId: rec?.spriteId, tokenArt: T.tokenSpritePath('qa_summoned_' + k), enemy: placed?.instance?.id, moved: moved?.success ?? moved };
        }
        return rows;
    })()`);
    report.stopped = await page.evaluate(`(() => { window.Game.GameLoop.stop(); return true; })()`);
    await sleep(2500);
    await page.mouse('mouseMoved', W - 10, H - 10);
    await sleep(1500);

    const shot = async (name, clip) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots.push(name);
    };
    const boxOf = (sel) => `(() => { const e = document.querySelector('${sel}'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`;
    const drawn = (id) => `(() => {
        const fig = document.querySelector('[data-board-hero="${id}"]');
        const img = fig?.querySelector('img');
        return { src: img?.getAttribute('src'), loaded: !!img && img.complete && img.naturalWidth > 0,
            rings: [...(fig?.querySelectorAll('[data-sprite-ring]') || [])].map(e => [e.getAttribute('data-sprite-ring'), e.style.backgroundImage]),
            layers: fig ? fig.querySelectorAll('*').length : 0 };
    })()`;
    for (const [k, ids] of Object.entries(report.scene)) {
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
        ids.rest = await page.evaluate(drawn(ids.summon));
        await shot(`built_A_${k}_rest`, clip);
        await page.mouse('mouseMoved', hero.x + hero.w / 2, hero.y + hero.h / 2);
        await sleep(1200);
        ids.hover = await page.evaluate(drawn(ids.summon));
        await shot(`built_A_${k}_hover`, clip);
        await page.mouse('mouseMoved', W - 10, H - 10);
        await sleep(1200);
    }
    await shot('built_A_mat', { x: 0, y: 0, width: W, height: H });
    if (page.consoleErrors.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    writeFileSync(path.join(here, 'built_report.json'), JSON.stringify(report, null, 1));
    console.log(JSON.stringify(report.scene, null, 1), 'errors', report.consoleErrors?.length || 0);
} finally {
    await chrome.close();
}
