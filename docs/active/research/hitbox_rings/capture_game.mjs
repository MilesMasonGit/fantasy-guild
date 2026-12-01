// node docs/active/research/hitbox_rings/capture_game.mjs
// The hitbox ring looks (brief 1020 H2, T-821) for the owner's pick, in the running game: a dev
// server of this branch on its own port, headless Chrome, a new guild on the Starter mat. An Oak is
// carried twice (real mouse input; Escape cancels each drag, so nothing on the mat moves): once
// coming close to a lone tree, once pushed into the crowd of trees. For each look the prototype's
// switch (`HitboxRings.jsx`, `globalThis.__hitboxRingLook`) is set before the drag. Saves each shot
// to shots/ and composes them into one labelled page, page.png. Both servers stop at the end.
// ⚠️ The owner picked C (2026-12-01) and the switch is gone: page.png is the record of the pick,
// and run again now every row would show C.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const shots = path.join(here, 'shots');
mkdirSync(shots, { recursive: true });
const W = 1600;
const H = 1000;
const CLIP = 260;
const ZOOM = 2;
const LOOKS = {
    A: 'Faint white line; where Tokens would touch, a short sharp white arc',
    B: 'Gold over a black shadow, like the reach ring; a solid gold arc and a spark between',
    C: 'Pale blue, two pixels wide; a wide soft glow where they would touch'
};
const SCENES = {
    near: 'Coming close to a tree',
    crowd: 'Pushed into a crowd'
};

const server = await startDevServer({ port: 5494 });
const chrome = await launchChrome({ width: W, height: H });
const report = { shots: {} };
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(server.url + '/');
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const click = (label, ends = false) => page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => { const t = b.textContent.trim().toUpperCase(); return ${ends} ? t.endsWith('${label}') : t === '${label}'; })?.click(); })()`);
    await click('NEW GAME');
    await sleep(2000);
    await click('BEGIN', true);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    for (let i = 0; i < 3; i++) { await click('CLOSE'); await sleep(500); }
    // Nothing moves while the shots are taken.
    await page.evaluate('window.Game.GameLoop.stop(), true');

    report.scene = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const M = await import('/src/systems/board/MatPlacement.js');
        const G = await import('/src/config/matGeometry.js');
        const oaks = B.tokens().filter(t => t.typeId === 'token_oak_tree');
        const near = (t) => oaks.filter(o => o !== t && Math.hypot(o.x - t.x, o.y - t.y) < 200).length;
        const crowd = [...oaks].sort((a, b) => near(b) - near(a))[0];
        const lone = [...oaks].filter(o => o !== crowd).sort((a, b) => near(a) - near(b));
        const carried = lone[0];
        const target = lone.find(o => o !== carried && Math.hypot(o.x - crowd.x, o.y - crowd.y) > 150) || lone[1];
        // A free point about half a Token's width from touching the target.
        const gapTo = M.minGap(carried.typeId, target.typeId) + M.roomRadiusOf(carried.typeId) * 0.6;
        let close = null;
        for (let i = 0; i < 16 && !close; i++) {
            const a = (i / 16) * Math.PI * 2;
            const p = { x: target.x + Math.cos(a) * gapTo, y: target.y + Math.sin(a) * gapTo };
            const s = M.findSpot(carried.typeId, p, { excludeId: carried.id });
            if (s && s.nudge === 0) close = p;
        }
        const r = document.querySelector('[data-board-origin]').getBoundingClientRect();
        const s = r.width / G.matW();
        const scr = (p) => ({ x: r.left + p.x * s, y: r.top + p.y * s });
        const hit = document.querySelector('[data-token-hit="' + carried.id + '"]').getBoundingClientRect();
        return {
            carried: { id: carried.id, at: { x: hit.left + hit.width / 2, y: hit.top + hit.height / 2 } },
            near: close ? scr(close) : null,
            crowd: scr({ x: crowd.x, y: crowd.y }),
            hitR: M.hitRadiusOf(carried.typeId), scale: s
        };
    })()`);
    console.log('scene', JSON.stringify(report.scene));

    const ghostCentre = () => page.evaluate(`(() => { const e = document.querySelector('[data-carried-ghost]'); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
    const carryAndShoot = async (look, sceneId, to) => {
        await page.evaluate(`globalThis.__hitboxRingLook = ${JSON.stringify(look)}, true`);
        const from = report.scene.carried.at;
        await page.mouse('mouseMoved', from.x, from.y);
        await sleep(150);
        await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 24; i++) {
            await page.mouse('mouseMoved', from.x + (to.x - from.x) * i / 24, from.y + (to.y - from.y) * i / 24, { button: 'left', buttons: 1 });
            await sleep(16);
        }
        await sleep(500);
        const g = (await ghostCentre()) || to;
        const name = `${sceneId}_${look || 'none'}`;
        // Kept on the mat: a crowd by the mat's edge is shot off-centre rather than with the nav bar.
        const m = await page.evaluate(`(() => { const r = document.querySelector('[data-board-origin]').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom }; })()`);
        const cx = Math.round(Math.min(Math.max(g.x - CLIP / 2, m.l), m.r - CLIP));
        const cy = Math.round(Math.min(Math.max(g.y - CLIP / 2, m.t), m.b - CLIP));
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: cx, y: cy, width: CLIP, height: CLIP, scale: 1 } });
        writeFileSync(path.join(shots, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots[name] = { ghost: g, rings: await page.evaluate(`document.querySelector('[data-hitbox-rings]')?.querySelectorAll('svg > g > g').length ?? 0`) };
        // Escape cancels the drag: the Oak springs back and nothing on the mat moves.
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(200);
        await page.mouse('mouseReleased', to.x, to.y, { button: 'left', buttons: 0, clickCount: 1 });
        await sleep(700);
    };
    for (const [sceneId, to] of [['near', report.scene.near], ['crowd', report.scene.crowd]]) {
        if (!to) continue;
        for (const look of [null, ...Object.keys(LOOKS)]) await carryAndShoot(look, sceneId, to);
    }
    report.consoleErrors = page.consoleErrors.slice(0, 20);
} finally {
    writeFileSync(path.join(here, 'game_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
    await server.close();
}

// The page: a row per look (A, B, C) under a row of today (no rings), a column per scene.
const cell = CLIP * ZOOM;
const LABEL_W = 340;
const HEAD_H = 120;
const GAP = 16;
const rows = [['Today', 'No rings (as built now)', 'none'], ...Object.entries(LOOKS).map(([k, v]) => [k, v, k])];
const sceneIds = Object.keys(SCENES);
const pageW = LABEL_W + sceneIds.length * (cell + GAP) + GAP;
const pageH = HEAD_H + rows.length * (cell + GAP) + GAP;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const wrap = (s, n) => {
    const out = [];
    let line = '';
    for (const w of s.split(' ')) {
        if ((line + ' ' + w).trim().length > n) { out.push(line.trim()); line = w; } else line += ' ' + w;
    }
    if (line.trim()) out.push(line.trim());
    return out;
};
let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pageW}" height="${pageH}"><rect width="100%" height="100%" fill="#1d1a17"/>`
    + `<text x="${GAP}" y="44" font-family="Arial, sans-serif" font-size="30" font-weight="bold" fill="#f4ead8">Hitbox rings while dragging an Oak: pick A, B or C</text>`
    + `<text x="${GAP}" y="80" font-family="Arial, sans-serif" font-size="20" fill="#cfc4b0">Each circle is a Token's hitbox. Where two would touch, both brighten. Shots at 2x.</text>`;
sceneIds.forEach((s, i) => {
    svg += `<text x="${LABEL_W + i * (cell + GAP) + cell / 2}" y="${HEAD_H - 14}" text-anchor="middle" font-family="Arial, sans-serif" font-size="22" fill="#f4ead8">${esc(SCENES[s])}</text>`;
});
rows.forEach(([letter, caption], r) => {
    const y = HEAD_H + r * (cell + GAP);
    svg += `<text x="${GAP}" y="${y + 70}" font-family="Arial, sans-serif" font-size="${letter.length > 1 ? 40 : 64}" font-weight="bold" fill="#f2c14e">${esc(letter)}</text>`;
    wrap(caption, 26).forEach((line, j) => {
        svg += `<text x="${GAP}" y="${y + 120 + j * 28}" font-family="Arial, sans-serif" font-size="21" fill="#f4ead8">${esc(line)}</text>`;
    });
});
svg += '</svg>';
const layers = [];
for (const [, , key] of rows) {
    for (const s of sceneIds) {
        const file = path.join(shots, `${s}_${key}.png`);
        try {
            const input = await sharp(file).resize(cell, cell, { kernel: 'nearest' }).png().toBuffer();
            layers.push({ input, left: LABEL_W + sceneIds.indexOf(s) * (cell + GAP), top: HEAD_H + rows.findIndex(x => x[2] === key) * (cell + GAP) });
        } catch { /* a scene the mat had no room for */ }
    }
}
await sharp(Buffer.from(svg)).composite(layers).png().toFile(path.join(here, 'page.png'));
console.log('page.png written', JSON.stringify(report.shots));
process.exit(0);
