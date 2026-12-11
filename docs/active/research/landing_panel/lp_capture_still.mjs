// Takes the still behind the panel looks: a new guild on this worktree's dev server, four more heroes
// put on jobs (a fight with a goblin, a wolf, a cow, a field), cropped to the mat at 1920 x 1080.
//     node lp_capture_still.mjs http://localhost:5833/ <this folder>
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const base = process.argv[2] || 'http://localhost:5833/';
const out = path.join(path.resolve(process.argv[3] || '.'), 'src');
mkdirSync(out, { recursive: true });
// A tall window, so the mat is big enough to cut a 1920 x 1080 picture out of it at the game's own scale.
const chrome = await launchChrome({ width: 2400, height: 1300 });
try {
    const page = await chrome.newPage();
    await page.setViewport(2400, 1300);
    await page.navigate(base);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const click = (text) => page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === ${JSON.stringify(text)} || b.textContent.trim().toUpperCase().endsWith(${JSON.stringify(text)})); if (b) b.click(); return !!b; })()`);
    await click('NEW GAME');
    await page.waitFor(`!!document.querySelector('[data-world-map][data-world-picture-ms]')`, { timeoutMs: 90000 });
    await sleep(1500);
    await click('BEGIN');
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 120000 });
    await sleep(3000);
    await click('CLOSE');
    await sleep(800);
    console.log(await page.evaluate(`(async () => {
        const q = await import('/src/ui/dev/qaTools.js');
        const G = window.Game;
        q.hireHero(); q.hireHero(); q.hireHero();
        const placed = ['token_goblin', 'token_wolf', 'token_cow', 'token_wheat_field'].map(id => id + ':' + q.devPlaceToken(id).success);
        const heroes = G.HeroManager.getAllHeroes().filter(h => !h.isVillager);
        const toks = Object.values(G.GameState.state.board.tokens);
        const jobs = ['token_goblin', 'token_wheat_field', 'token_wolf', 'token_cow'];
        const orders = heroes.map((h, i) => { const tk = toks.filter(t => t.typeId === jobs[i % jobs.length]).at(-1); return h.name + ' -> ' + (tk && tk.typeId) + ': ' + JSON.stringify(tk ? G.Flags.orderToken(h.id, tk).success : null); });
        for (let i = 0; i < 60; i++) G.GameLoop.runHandlers(100);
        return placed.join(', ') + ' | ' + orders.join(' | ');
    })()`));
    await sleep(1500);
    // The "joined the guild" notes stay 8 seconds; they are the game's own messages, not part of the picture.
    await sleep(10000);
    const left = await page.evaluate(`(() => { const e = document.querySelector('[data-mat-board]').getBoundingClientRect(); return { x: e.x, y: e.y, w: e.width, h: e.height }; })()`);
    console.log(JSON.stringify(left));
    const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 330, y: 112, width: 1920, height: 1080, scale: 1 } });
    writeFileSync(path.join(out, 'mat_still.png'), Buffer.from(d.data, 'base64'));
} finally {
    await chrome.close();
}
