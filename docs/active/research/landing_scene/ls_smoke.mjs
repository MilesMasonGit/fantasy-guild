// A first look: the title with the live mat behind it, its summary and a screenshot.
//     node ls_smoke.mjs http://localhost:5917/ <out folder> [name]
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const base = process.argv[2] || 'http://localhost:5917/';
const out = path.resolve(process.argv[3] || '.');
const name = process.argv[4] || 'smoke';
mkdirSync(out, { recursive: true });
const chrome = await launchChrome({ width: 1920, height: 1080 });
try {
    const page = await chrome.newPage();
    const logs = [];
    await page.send('Runtime.enable');
    page.on('Runtime.exceptionThrown', (e) => logs.push('EXC ' + (e.exceptionDetails?.exception?.description || e.exceptionDetails?.text)));
    page.on('Runtime.consoleAPICalled', (e) => { if (e.type === 'error' || e.type === 'warning') logs.push(e.type + ' ' + e.args.map(a => a.value ?? a.description).join(' ').slice(0, 300)); });
    await page.setViewport(1920, 1080);
    await page.navigate(base);
    await page.waitFor(`!!document.querySelector('[data-landing-frame]')`, { timeoutMs: 180000 });
    await page.waitFor(`document.querySelector('[data-landing-frame]')?.style.opacity === '1'`, { timeoutMs: 180000 });
    await sleep(4000);
    const info = await page.evaluate(`(() => {
        const f = document.querySelector('[data-landing-frame]');
        const s = f.contentWindow.__landingScene;
        return { summary: s.summary, buildMs: s.buildMs, refused: s.refusedWrites, ticks: s.ticks(), paused: s.paused(),
            tokens: f.contentDocument.querySelectorAll('[data-token-id]').length };
    })()`);
    console.log(JSON.stringify(info, null, 1));
    const shot = await page.send('Page.captureScreenshot', { format: 'png' });
    writeFileSync(path.join(out, `${name}.png`), Buffer.from(shot.data, 'base64'));
    console.log(logs.slice(0, 30).join('\n'));
} finally {
    await chrome.close();
}
