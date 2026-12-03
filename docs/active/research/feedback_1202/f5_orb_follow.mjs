// node f5_orb_follow.mjs <url>
// Brief 1150 F5: at the maximised window at 125 % (1536x824 CSS px), where the orb slides farthest,
// hover the tucked Bank orb, then walk the pointer right to the popped orb in 4 px steps, and
// report whether it stayed out the whole way and that a press on it opens the Bank.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5417/'] = process.argv.slice(2);
const sizes = [[1536, 824, 1.25], [2560, 1080, 1]];
const chrome = await launchChrome({ width: 1536, height: 824 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1536, 824, 1.25);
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
    const mouse = async (x, y, type = 'mouseMoved') => { await page.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, pointerType: 'mouse' }); };
    const orb = () => page.evaluate(`(() => { const r = document.querySelector('#bank-bubble-target button').getBoundingClientRect(); return { x: r.x, r: r.right, cy: r.y + r.height / 2 }; })()`);
    for (const [w, h, dpr] of sizes) {
        await page.setViewport(w, h, dpr);
        // A pressed orb keeps the focus, and a focused orb stays out.
        await page.evaluate('document.activeElement?.blur?.()');
        await mouse(w - 30, Math.round(h / 2));
        await sleep(1200);
        const rest = await orb();
        const mat = await page.evaluate(`document.querySelector('[data-mat-surface]').getBoundingClientRect().left`);
        const y = Math.round(rest.cy);
        await mouse(Math.round(rest.x + (rest.r - rest.x) * 0.25 > 2 ? rest.x + (rest.r - rest.x) * 0.25 : 4), y);
        await sleep(400);
        const popped = await orb();
        let fell = null;
        for (let x = Math.round(rest.x + (rest.r - rest.x) * 0.25); x < Math.round(popped.x + 20); x += 4) {
            await mouse(Math.max(2, x), y);
            await sleep(40);
            const now = await orb();
            if (Math.abs(now.x - popped.x) > 1) { fell = { x, at: now.x }; break; }
        }
        await sleep(300);
        const end = await orb();
        await mouse(Math.round(end.x + 20), y, 'mousePressed');
        await mouse(Math.round(end.x + 20), y, 'mouseReleased');
        await sleep(1500);
        const bank = await page.evaluate(`document.querySelector('#bank-bubble-target').getAttribute('data-nav-bubble')`);
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: Math.max(0, y - 120), width: Math.round(mat + 200), height: 240, scale: 1 } });
        writeFileSync(path.join(here, `f5_after_orb_follow_${w}x${h}@${dpr}.png`), Buffer.from(d.data, 'base64'));
        console.log(JSON.stringify({ size: `${w}x${h}@${dpr}`, matLeft: mat, rest, popped, slid: Math.round(popped.x - rest.x), fellBackAt: fell, bankAfterPress: bank }));
        // Close the Bank again: a press at the orb's centre.
        const open = await orb();
        const cx = Math.round((open.x + open.r) / 2);
        await mouse(cx, y);
        await sleep(200);
        await mouse(cx, y, 'mousePressed');
        await mouse(cx, y, 'mouseReleased');
        await sleep(1500);
        console.log('closed', await page.evaluate(`document.querySelector('#bank-bubble-target').getAttribute('data-nav-bubble')`));
    }
} finally {
    await chrome.close();
}
