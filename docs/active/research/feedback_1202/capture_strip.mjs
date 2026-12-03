// node capture_strip.mjs <url>
// The running game (a dev server's): the Token cards' status strips. An Oak Forest's card (its
// spawn count and the strip for the next one), an Oak Stump's card twice some seconds apart (its
// regrowing bar moving), and an Oak Tree's (ready: no strip). The Stump is put down beside the
// Forest from the page; nothing under src/ or data/ changes, and it is gone on reload.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5371/'] = process.argv.slice(2);
const W = 1600;
const H = 1000;

const chrome = await launchChrome({ width: W, height: H });
const report = {};
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clicked = await page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true; })()`);
    if (!clicked) throw new Error('no New Game button');
    await sleep(2000);
    await page.evaluate(`(() => {
        const sw = [...document.querySelectorAll('[role="switch"], button[aria-pressed], input[type="checkbox"]')].find(e => /limes/i.test(e.closest('div')?.textContent || ''));
        if (sw && (sw.getAttribute('aria-checked') === 'true' || sw.getAttribute('aria-pressed') === 'true' || sw.checked)) sw.click();
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'));
        b?.click();
    })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(3000);

    // The starting Oak Forest and its trees: one felled (used up, it becomes a Stump tied to its
    // Forest on the next tick), one taken off the mat so the Forest has room for its next, and the
    // Forest's spawn clock set back so that next one is a few seconds away when the card opens.
    report.scene = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        const list = [...B.tokens()];
        const forest = list.find(t => t.typeId === 'token_oak_forest');
        if (!forest) return { ok: false, types: list.map(t => t.typeId) };
        const trees = list.filter(t => t.typeId === 'token_oak_tree' && t.tether === forest.id);
        if (trees.length < 3) return { ok: false, trees: trees.length };
        trees[0].usesRemaining = 0;
        B.removeToken(trees[1].id);
        forest.clocks = { ...(forest.clocks || {}), spawnMs: 0 };
        return { ok: true, forestId: forest.id, felledId: trees[0].id, treeId: trees[2].id };
    })()`);
    await sleep(1500);
    report.scene.stumpId = await page.evaluate(`(async () => {
        const B = await import('/src/systems/board/BoardState.js');
        return [...B.tokens()].find(t => t.typeId === 'token_oak_stump')?.id || null;
    })()`);
    console.log('scene', report.scene);
    if (!report.scene?.ok || !report.scene.stumpId) throw new Error('scene failed: ' + JSON.stringify(report.scene));
    // Let the Stump's clock run a little so its bar has started.
    await sleep(2000);

    const grab = async (clip, name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 } });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        console.log('saved', name);
    };
    const close = () => page.evaluate(`(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); })()`);
    const open = async (id) => {
        await close();
        await sleep(300);
        await page.evaluate(`(() => {
            const el = document.querySelector('[data-token-id="${id}"]');
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const at = { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2, button: 0, pointerId: 1, isPrimary: true };
            el.dispatchEvent(new PointerEvent('pointerdown', at));
            el.dispatchEvent(new PointerEvent('pointerup', at));
            el.dispatchEvent(new MouseEvent('click', at));
            return true;
        })()`);
        await sleep(900);
        if (!(await page.evaluate(`!!document.querySelector('[data-token-card]')`))) {
            await page.evaluate(`(() => { const el = document.querySelector('[data-token-id="${id}"]'); el?.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 10, clientY: 10 })); })()`);
            await sleep(900);
        }
    };
    const shot = async (name) => {
        const info = await page.evaluate(`(() => {
            const c = document.querySelector('[data-token-card]');
            if (!c) return null;
            const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; };
            const frame = c.parentElement || c;
            return {
                frame: box(frame),
                blocks: [...c.querySelectorAll('[data-card-block]')].map(b => b.getAttribute('data-card-block')),
                strips: [...c.querySelectorAll('[data-card-strip]')].map(s => ({ kind: s.getAttribute('data-card-strip'), state: s.getAttribute('data-card-strip-state'), text: s.textContent, width: s.querySelector('[data-card-strip-fill]')?.style.width })),
                events: [...c.querySelectorAll('[data-card-life]')].map(l => l.textContent)
            };
        })()`);
        report[name] = info;
        console.log(name, JSON.stringify(info));
        if (info?.frame) await grab({ x: info.frame.x - 12, y: info.frame.y - 12, width: info.frame.width + 24, height: info.frame.height + 24 }, name);
    };

    await open(report.scene.forestId);
    await shot('strip_forest');
    await open(report.scene.stumpId);
    await shot('strip_stump_a');
    await sleep(5000);
    await shot('strip_stump_b');
    await open(report.scene.treeId);
    await shot('strip_tree_ready');
    await close();
} finally {
    writeFileSync(path.join(here, 'strip_report.json'), JSON.stringify(report, null, 2));
    await chrome.close();
}
