// node docs/active/research/b1202/capture_game.mjs
// An event lands, its arrival banner shows; the event leaves and that same banner now says so.
// Own dev server and headless Chrome; both stop at the end.
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(here, { recursive: true });
const W = 1600;
const H = 1000;
const server = await startDevServer({ port: 5497 });
const chrome = await launchChrome({ width: W, height: H });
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

    const landed = await page.evaluate(`(async () => {
        const R = await import('/src/config/registries/eventRegistry.js');
        const C = await import('/src/systems/events/EventClock.js');
        const E = await import('/src/systems/board/EventTokens.js');
        const B = await import('/src/systems/notifications/banners.js');
        window.__t = { R, C, E, B };
        const ev = R.allEvents().find(e => e.kind === 'buff') || R.allEvents()[0];
        const r = C.landNow(ev.id);
        return { id: ev?.id, ok: !!r };
    })()`);
    console.log('landed', JSON.stringify(landed));
    await sleep(1500);
    const shot = async (name) => {
        const d = await page.send('Page.captureScreenshot', { format: 'png' });
        writeFileSync(path.join(here, name + '.png'), Buffer.from(d.data, 'base64'));
    };
    const banners = () => page.evaluate('JSON.stringify(window.__t.B.getAll().map(b => ({ id: b.id, kind: b.kind, title: b.title, line: b.line, subjects: b.subjects })))');
    console.log('before', await banners());
    await shot('1_arrival');
    await page.evaluate(`(async () => {
        const BS = await import('/src/systems/board/BoardState.js');
        const t = window.__t;
        const tok = BS.tokens().find(x => t.E.isEventNode(x) || t.E.isEventBuff(x));
        return t.E.leave(tok, t.E.ENDED.TIME_UP);
    })()`);
    await sleep(1200);
    console.log('after', await banners());
    await shot('2_left');
} catch (e) { console.error(e); }
finally { await chrome.close(); await server.close(); }
