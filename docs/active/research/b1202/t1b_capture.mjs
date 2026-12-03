// node t1b_capture.mjs <url>
// Settings open beside the nav: at each window size, hover the Encyclopedia orb (the widest name),
// follow it out in 4 px steps, check the orb and its name are on top (not under the window), then
// press it: Settings closes and the Encyclopedia opens. Also checks the Settings panel fits.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5481/'] = process.argv.slice(2);
const SIZES = [[1536, 824, 1.25, true], [1920, 1080, 1, true], [1600, 1000, 1], [2560, 1440, 1], [1024, 700, 1, true]];
const chrome = await launchChrome({ width: 1920, height: 1080 });
const report = [];
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1080, 1);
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
    await page.evaluate(`document.querySelector('nav button[aria-label="Settings"]').closest('[data-nav-bubble]').id = 'settings-orb-t1b'`);

    const mouse = async (x, y, type = 'mouseMoved') => { await page.send('Input.dispatchMouseEvent', { type, x: Math.round(x), y: Math.round(y), button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1, pointerType: 'mouse' }); };
    const rect = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const escape = async () => {
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(800);
    };
    const press = async (x, y) => { await mouse(x, y); await sleep(150); await mouse(x, y, 'mousePressed'); await mouse(x, y, 'mouseReleased'); await sleep(1200); };
    const onTop = (sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return e.contains(t); })()`);

    for (const [w, h, dpr, shoot] of SIZES) {
        // ⚠️ At 1024x700 the Settings orb's centre is below the screen's foot: open it at a taller
        // size first and keep it open through the resize.
        const tall = h < 760;
        if (tall) await page.setViewport(w, 900, dpr);
        else await page.setViewport(w, h, dpr);
        await mouse(w / 2, h / 2);
        await sleep(1200);
        await page.evaluate('document.activeElement?.blur?.()');
        // Open Settings: a press on its orb.
        const s = await rect('#settings-orb-t1b button');
        await mouse(s.x + s.w / 2, s.y + s.h / 2);
        await sleep(500);
        const s2 = await rect('#settings-orb-t1b button');
        await press(s2.x + s2.w / 2, s2.y + s2.h / 2);
        if (tall) { await page.setViewport(w, h, dpr); await mouse(w / 2, h / 2); await sleep(1200); }
        const open = await page.evaluate(`!!document.querySelector('[data-settings-tab]')`);
        const win = await page.evaluate(`(() => { const e = document.querySelector('[data-gi-modal][data-beside-nav]'); return e ? { left: e.style.left, right: e.style.right } : null; })()`);
        const panel = !open ? null : await page.evaluate(`(() => { const p = document.querySelector('[data-beside-nav] .max-w-3xl'); const r = p.getBoundingClientRect(); const box = document.querySelector('[data-beside-nav]').getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), winLeft: Math.round(box.left), winRight: Math.round(box.right), gapL: Math.round(r.left - box.left), gapR: Math.round(box.right - r.right) }; })()`);
        const fits = !!panel && panel.left >= panel.winLeft && panel.right <= panel.winRight && panel.top >= 0 && panel.bottom <= h;
        // Hover the Encyclopedia orb at rest, then follow it out.
        await page.evaluate('document.activeElement?.blur?.()');
        const rest = await rect('#encyclopedia-bubble-target button');
        const y = rest.y + rest.h / 2;
        await mouse(rest.x + rest.w * 0.6, y);
        await sleep(500);
        const out = await rect('#encyclopedia-bubble-target button');
        let fell = null;
        for (let x = rest.x + rest.w * 0.6; x <= out.x + out.w / 2; x += 4) {
            await mouse(x, y);
            await sleep(30);
            const now = await rect('#encyclopedia-bubble-target button');
            if (Math.abs(now.x - out.x) > 1) { fell = Math.round(x); break; }
        }
        await sleep(300);
        const orbTop = await onTop('#encyclopedia-bubble-target button');
        const name = await rect('#encyclopedia-bubble-target [data-nav-name]');
        const winLeft = await page.evaluate(`(() => { const e = document.querySelector('[data-beside-nav]'); return e ? e.getBoundingClientRect().left : null; })()`);
        const nameTop = !!name && winLeft != null && name.x + name.w <= winLeft;
        const settingsOrb = s;
        if (shoot) {
            const d = await page.send('Page.captureScreenshot', { format: 'png' });
            writeFileSync(path.join(here, `t1b_settings_orb_name_${w}x${h}@${dpr}.png`), Buffer.from(d.data, 'base64'));
        }
        const now = await rect('#encyclopedia-bubble-target button');
        await press(now.x + now.w / 2, y);
        const after = await page.evaluate(`({ settings: !!document.querySelector('[data-settings-tab]'), encyclopedia: document.querySelector('#encyclopedia-bubble-target').getAttribute('data-nav-bubble') })`);
        report.push({ size: `${w}x${h}@${dpr}`, settingsOrb, settingsOpened: open, nameRight: name && Math.round(name.x + name.w), winLeft, win, panel, panelFits: fits, rest: Math.round(rest.x), out: Math.round(out.x), fellBackAt: fell, orbOnTop: orbTop, nameOnTop: nameTop, afterPress: after });
        // Close the Encyclopedia again.
        await escape();
        if (await page.evaluate(`!!document.querySelector('[data-settings-tab]')`)) await escape();
    }
} finally {
    await chrome.close();
}
console.log(JSON.stringify(report, null, 1));
