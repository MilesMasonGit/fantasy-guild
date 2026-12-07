// Shared by the side-kit capture: starts a new guild in headless Chrome on a dev server, unlocks
// three more Bank tabs and fills the Bank so its grid scrolls, and opens each side screen through
// the game's own nav bubbles (the Guidebook through its store, as a click on Limes does; the Hall
// with its Bunk Beds star picked so its sheet shows).
import { writeFileSync, mkdtempSync, existsSync, readFileSync, rmSync } from 'node:fs';
import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { findChrome, killTree, Cdp, Page, sleep } from '../../../../bench/browser/cdp.mjs';

// The smallest screen the game supports: the Bank grid, the Shop row and the Encyclopedia list
// all overflow here, so the scrolling shows.
export const W = 1366;
export const H = 768;

/**
 * Headless Chrome as the bench's launcher starts it, but without its --hide-scrollbars: the Bank's
 * grid scrolls by the browser's own scrollbar, and the page must show it.
 */
async function launchShowingScrollbars() {
    const profileDir = mkdtempSync(path.join(os.tmpdir(), 'kp-side-kit-'));
    const child = spawn(findChrome(), [
        `--user-data-dir=${profileDir}`, '--remote-debugging-port=0', '--headless=new',
        `--window-size=${W},${H}`, '--force-device-scale-factor=1', '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--disable-component-update', '--disable-sync', '--mute-audio', 'about:blank'
    ], { stdio: 'ignore', windowsHide: true });
    const portFile = path.join(profileDir, 'DevToolsActivePort');
    let wsUrl = null;
    for (let t = 0; t < 300 && !wsUrl; t++) {
        if (existsSync(portFile)) {
            const [port, wsPath] = readFileSync(portFile, 'utf8').split('\n').map(s => s.trim());
            if (port && wsPath) wsUrl = `ws://127.0.0.1:${port}${wsPath}`;
        }
        if (!wsUrl) await sleep(100);
    }
    if (!wsUrl) { killTree(child.pid); throw new Error('Chrome did not start'); }
    const cdp = await Cdp.connect(wsUrl);
    return {
        async newPage() {
            const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
            const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
            const page = new Page(cdp, targetId, sessionId);
            await page.send('Page.enable');
            await page.send('Runtime.enable');
            return page;
        },
        async close() {
            try { await cdp.send('Browser.close', {}, undefined, 5000); } catch { /* killed below */ }
            cdp.close();
            await sleep(1000);
            killTree(child.pid);
            await sleep(500);
            try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* a temp folder */ }
        }
    };
}

const park = (page) => page.mouse('mouseMoved', 700, 2);

export async function startGame(url) {
    const chrome = await launchShowingScrollbars();
    try {
        return { chrome, page: await newGame(chrome, url) };
    } catch (e) {
        await chrome.close();
        throw e;
    }
}

async function newGame(chrome, url) {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    const clickText = (txt, ends = false) => page.evaluate(`(() => { const b = [...document.querySelectorAll('button')].find(b => { const s = b.textContent.trim().toUpperCase(); return ${ends} ? s.endsWith('${txt}') : s === '${txt}'; }); b?.click(); return !!b; })()`);
    await clickText('NEW GAME');
    await sleep(2000);
    await clickText('BEGIN', true);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(2500);
    await clickText('CLOSE');
    await sleep(600);
    await page.evaluate(`(async () => {
        const Q = await import('/src/ui/dev/qaTools.js');
        const { GuildUpgradeManager } = await import('/src/systems/progression/GuildUpgradeManager.js');
        GuildUpgradeManager.getRanks().bank_tabs = 3;
        GuildUpgradeManager.recompute();
        Q.devFillBank();
        Q.giveAndSay('item_coins', 12345);
    })()`);
    await sleep(800);
    await park(page);
    return page;
}

const BUBBLE = { bank: 'bank-bubble-target', shop: 'shop-bubble-target', atlas: 'atlas-bubble-target', encyclopedia: 'encyclopedia-bubble-target', hall: 'guild-bubble-target' };

export async function closeAll(page) {
    await page.evaluate(`(async () => {
        const G = await import('/src/ui/components/limes/guidebookStore.js');
        G.closeGuidebook();
        for (const x of document.querySelectorAll('[data-close-x]')) x.click();
    })()`);
    await sleep(700);
    await page.key('Escape');
    await sleep(500);
}

export async function openScreen(page, which) {
    await closeAll(page);
    if (which === 'guidebook') {
        await page.evaluate(`(async () => { const G = await import('/src/ui/components/limes/guidebookStore.js'); G.openGuidebook(); })()`);
    } else {
        // A real click at the orb's centre: the bubble ignores clicks outside its circle.
        const r = await page.evaluate(`(() => { const r = document.querySelector('#${BUBBLE[which]} button').getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
        await page.click(Math.round(r.x), Math.round(r.y));
    }
    await sleep(1500);
    if (which === 'hall') {
        await page.evaluate(`document.getElementById('guild-roster-upgrade-node')?.click()`);
        await sleep(1200);
    }
    if (which === 'encyclopedia') {
        // One kind tab on, and a search long enough to list more than the page holds.
        await page.evaluate(`(() => {
            document.querySelector('[data-codex-chip]')?.click();
            const i = document.querySelector('[data-codex-search]');
            const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
            set.call(i, 'o');
            i.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await sleep(900);
        await page.evaluate(`document.activeElement?.blur()`);
        await sleep(300);
    }
    await park(page);
    await sleep(500);
}

export async function shot(page, file, clip = { x: 0, y: 0, width: W, height: H }) {
    const d = await page.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale: 1 } });
    writeFileSync(file, Buffer.from(d.data, 'base64'));
}
