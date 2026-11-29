// node capture_built.mjs <url>
// The picked look A as built: the QA panel's Science scene, the ladder put on the default curve
// (ten XP to level 2, 5 % more a level) so a level shows part of its ring, and the cards of a QA Oak
// and the Wolf at level 1 (one XP in), 37 (partway) and 99, saved as built_A_<kind>_<level>.png
// beside this file. Nothing under src/ or data/ changes; it is gone on reload.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5297/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const chrome = await launchChrome({ width: W, height: H });
const report = {};
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); b.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN')); b?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 60000 });
    await sleep(3000);
    report.scene = await page.evaluate(`(async () => {
        const S = await import('/src/ui/dev/scienceScene.js');
        const R = await import('/src/config/registries/masteryLadderRegistry.js');
        const r = S.setUpScienceScene();
        R.registerMasteryLadder({ curve: { firstLevelXp: 10, stepPct: 5 }, ladder: R.masteryLadder() });
        return r;
    })()`);
    if (!report.scene?.ok) throw new Error('scene: ' + JSON.stringify(report.scene));
    const states = [[1, 1], [37, 23], [99, 0]];
    for (const [kind, id, kindId] of [['oak', report.scene.oakIds[0], 'qa_science_oak'], ['wolf', report.scene.wolfId, 'token_wolf']]) {
        for (const [level, extra] of states) {
            await page.evaluate(`(async () => {
                const S = await import('/src/ui/dev/scienceScene.js');
                const { GameState } = await import('/src/state/GameState.js');
                S.setMasteryLevel('${kindId}', ${level});
                GameState.state.progress.mastery['${kindId}'] += ${extra};
                document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            })()`);
            await sleep(300);
            await page.evaluate(`(() => { const el = document.querySelector('[data-token-id="${id}"]'); el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); })()`);
            await sleep(900);
            const info = await page.evaluate(`(() => {
                const c = document.querySelector('[data-token-card]');
                const s = c?.querySelector('[data-card-block="mastery"]');
                if (!s) return { found: false };
                const r = s.getBoundingClientRect();
                const d = s.querySelector('[data-mastery-dial]');
                return { found: true, box: { x: r.x, y: r.y, width: r.width, height: r.height }, dial: d?.getAttribute('data-mastery-dial'), progress: d?.getAttribute('data-dial-progress'), text: s.textContent };
            })()`);
            report[`${kind}_${level}`] = info;
            if (info.found) {
                const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.round(info.box.x) - 8, y: Math.round(info.box.y) - 4, width: Math.round(info.box.width) + 16, height: Math.round(info.box.height) + 8, scale: 1 } });
                writeFileSync(path.join(here, `built_A_${kind}_${level}.png`), Buffer.from(d.data, 'base64'));
            }
        }
    }
    report.errors = page.consoleErrors;
} finally {
    await chrome.close();
}
console.log(JSON.stringify(report, null, 1));
