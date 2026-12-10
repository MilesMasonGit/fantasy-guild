// node aw_capture.mjs <url> <outDir>
// "While you were away" in three columns and Settings' Save, Main menu and Quit (brief 1190), with
// headless Chrome at 1366 x 768 (and the full summary at 1920 x 1080 too), from a New Game. Time
// away is played for real through `Game.CatchUp.run` (what a load does), except `full`, a made-up
// result with every section, published the way the catch-up publishes its end:
//   aw_short.png          a real 20 minutes away
//   aw_long.png           a real 8 hours away, after a cow is set before a hero and an event lands
//   aw_long_tip.png       the same, an item hovered: its name and amount only
//   aw_full_<w>.png       the made-up result: items, level-ups and fights by hero, ongoing and past events
//   aw_past24.png         a real 30 hours away: a full ring reading 24h, the 6h skipped under it
//   aw_settings.png       Settings with Save, Main menu and Quit
//   aw_settings_saved.png after Save: "Saved"
//   aw_title.png          the title after Main menu, the game saved
// It prints what it checked as JSON.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [url, out] = process.argv.slice(2);
if (!url || !out) throw new Error('usage: node aw_capture.mjs <url> <outDir>');
mkdirSync(out, { recursive: true });

const HOUR = 3600 * 1000;
const shot = async (page) => (await page.send('Page.captureScreenshot', { format: 'png' })).data;
const centreOf = (page, sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left + r.width / 2), Math.round(r.top + r.height / 2)]; })()`);

/** What the summary shows: each column's sections and rows, the ring, the hero groups. */
const read = (page) => page.evaluate(`(() => {
    const p = document.querySelector('[data-catch-up-summary]');
    if (!p) return null;
    const r = p.getBoundingClientRect();
    const col = (id) => {
        const c = document.querySelector('[data-summary-column="' + id + '"]');
        return c && [...c.querySelectorAll('[data-summary-section]')].map(s => ({
            section: s.querySelector('[data-summary-heading]')?.textContent,
            groups: [...s.querySelectorAll('[data-summary-hero-head]')].map(h => h.textContent),
            rows: [...s.querySelectorAll('[data-item-bar]')].map(b => (b.querySelector('[data-item-bar-name]')?.textContent || '') + ' ' + (b.querySelector('[data-item-bar-count]')?.textContent || '')),
            empty: s.querySelector('[data-summary-empty]')?.textContent || null
        }));
    };
    return {
        panel: { width: Math.round(r.width), height: Math.round(r.height), fits: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight },
        ring: { time: document.querySelector('[data-summary-away]')?.textContent, fraction: document.querySelector('[data-summary-ring]')?.getAttribute('data-summary-ring'),
            dropped: document.querySelector('[data-summary-dropped]')?.textContent || null },
        items: col('items'), heroes: col('heroes'), events: col('events')
    };
})()`);

/** Return to the Guild, confirmed; then the banners it lets through are clicked away. */
const returnToGuild = async (page) => {
    let c = await centreOf(page, '[data-summary-close]');
    await page.click(c[0], c[1]);
    await sleep(250);
    c = await centreOf(page, '[data-summary-confirm-yes]');
    await page.click(c[0], c[1]);
    await sleep(1200);
    await page.evaluate(`document.querySelectorAll('[data-banner]').forEach(b => b.click())`);
    await sleep(500);
};

/** Play `ms` of time away for real, as a load does, and wait for the summary. */
const away = async (page, ms) => {
    await page.evaluate(`(window.__aw = window.Game.CatchUp.run({ savedAt: Date.now() - ${ms} }).then(r => ({ awayMs: r.awayMs, simulatedMs: r.simulatedMs, droppedMs: r.droppedMs, show: r.show })), true)`);
    await page.waitFor(`!!document.querySelector('[data-catch-up-summary]')`, { timeoutMs: 590000 });
    await sleep(1500);
    await page.mouse('mouseMoved', 2, 2);
    return page.evaluate('window.__aw', { timeoutMs: 590000 });
};

/** A made-up result with every section, from the game's own heroes, items and enemies. */
const FULL = `(() => {
    const G = window.Game;
    const heroes = G.HeroManager.getAllHeroes().slice(0, 3);
    const [a, b = a, c = b] = heroes;
    const result = {
        awayMs: 9 * 3600e3 + 25 * 60e3, simulatedMs: 9 * 3600e3 + 25 * 60e3, droppedMs: 0, steps: 1, wallMs: 1, show: true,
        summary: {
            items: {
                gained: { item_copper_ore: 240, item_oak_wood: 1310, item_redberry: 86, item_bones: 12, item_coal: 40 },
                spent: { item_coal: 64, item_copper_ore: 0 },
                net: { item_copper_ore: 240, item_oak_wood: 1310, item_redberry: 86, item_bones: 12, item_coal: -24 },
                floor: {}
            },
            levelUps: [
                { heroId: a.id, heroName: a.name, skillId: 'mining', skillName: 'Mining', from: 4, to: 7 },
                { heroId: a.id, heroName: a.name, skillId: 'melee', skillName: 'Melee', from: 2, to: 3 },
                { heroId: b.id, heroName: b.name, skillId: 'forestry', skillName: 'Forestry', from: 6, to: 9 }
            ],
            depleted: { total: 2, byType: { token_copper_ore_vein: 2 } },
            wounded: [],
            broken: [],
            fightsWon: { total: 14, byEnemy: { token_wolf: 9, token_goblin: 5 },
                byHero: [
                    { heroId: a.id, heroName: a.name, byEnemy: { token_wolf: 6, token_goblin: 2 } },
                    { heroId: (c || b).id, heroName: (c || b).name, byEnemy: { token_wolf: 3, token_goblin: 3 } }
                ] },
            combat: { food: {}, elixirs: {}, poisons: {}, ammo: {}, drops: {} },
            events: [
                { instanceId: 'aw_e1', typeId: 'token_copper_comet', name: 'Copper Comet', landed: true, ended: 'time_up' },
                { instanceId: 'aw_e2', typeId: 'token_copper_comet', name: 'Copper Comet', landed: true, ended: 'time_up' },
                { instanceId: 'aw_e3', typeId: 'token_copper_comet', name: 'Copper Comet', landed: true, ended: 'time_up' },
                { instanceId: 'aw_e4', typeId: 'token_fish_shoal', name: 'Fish Shoal', landed: true, ended: 'demolished' },
                { instanceId: 'aw_e5', typeId: 'token_berry_thicket', name: 'Berry Thicket', landed: true, ended: null }
            ],
            news: {
                recipes: [], finds: [{ itemId: 'item_bones', count: 12 }], bankFull: [], stackFull: [], mastery: [],
                knockouts: [{ heroId: (c || b).id, heroName: (c || b).name, times: 1, lost: [] }]
            }
        }
    };
    G.EventBus.publish('catch_up_finished', result);
    return heroes.map(h => h.name);
})()`;

const log = {};
const chrome = await launchChrome({ width: 1366, height: 768 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1366, 768);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 120000 });
    await sleep(2500);
    // New Game, then on the new-game screen Limes's lessons off (his talk covers the nav) and Begin.
    const clicked = await page.evaluate(`(async () => {
        const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === 'NEW GAME');
        if (!b) return false;
        b.click();
        await new Promise(r => setTimeout(r, 1500));
        const sw = document.querySelector('[data-new-game-lessons] button[role=switch], button[role=switch]');
        if (sw && sw.getAttribute('aria-checked') !== 'false') sw.click();
        await new Promise(r => setTimeout(r, 300));
        document.querySelector('[data-new-game-begin]')?.click();
        return true;
    })()`);
    if (!clicked) throw new Error('no New Game button');
    await page.waitFor(`!!document.querySelector('[data-board-origin]')`, { timeoutMs: 60000 });
    await sleep(5000);
    await page.evaluate(`document.querySelectorAll('[data-banner]').forEach(b => b.click()); document.querySelector('[data-limes-close]')?.click(); true`);
    await sleep(500);
    log.slot = await page.evaluate(`window.Game.SaveManager.getCurrentSlot()`);
    const file = (name) => path.join(out, `${name}.png`);
    const save = async (name) => writeFileSync(file(name), Buffer.from(await shot(page), 'base64'));

    // AW_SETTINGS_ONLY=1 skips the time away and takes only the Settings shots.
    if (!process.env.AW_SETTINGS_ONLY) {
    // 1. A short absence.
    log.shortRun = await away(page, 20 * 60 * 1000);
    log.short = await read(page);
    await save('aw_short');
    await returnToGuild(page);

    // 2. A long absence: a cow set before the first hero, an event landed, then 8 hours.
    log.setup = await page.evaluate(`(() => {
        const G = window.Game;
        const [heroId, pt] = G.BoardState.heroesOnBoard()[0] || [G.HeroManager.getAllHeroes()[0]?.id, null];
        const at = pt ? { x: Math.round(pt.x + 140), y: Math.round(pt.y) } : { x: 400, y: 300 };
        const cow = G.BoardState.createTokenInstance('token_cow');
        const placed = G.BoardPlacement.placeTokenAt(cow, at);
        const ordered = G.Orders.orderAt(heroId, { x: cow.x, y: cow.y });
        const landed = G.EventClock.landNow('event_berry_thicket');
        return { heroId, placed: !!placed, cowAt: [cow.x, cow.y], ordered, landed: !!landed };
    })()`);
    log.longRun = await away(page, 8 * HOUR);
    log.long = await read(page);
    await save('aw_long');
    const row = await centreOf(page, '[data-summary-section="items"] [data-item-bar]');
    if (row) {
        await page.mouse('mouseMoved', row[0] - 40, row[1]);
        await page.mouse('mouseMoved', row[0], row[1]);
        await sleep(600);
        log.longTip = await page.evaluate(`(() => { const t = document.querySelector('[data-tip-layer]'); return t ? { text: t.textContent, itemTip: t.getAttribute('data-item-tip-layer') } : null; })()`);
        await save('aw_long_tip');
        await page.mouse('mouseMoved', 2, 2);
    }
    await returnToGuild(page);

    // 3. The made-up summary with every section.
    log.fullHeroes = await page.evaluate(FULL);
    await page.waitFor(`!!document.querySelector('[data-catch-up-summary]')`, { timeoutMs: 10000 });
    await sleep(1500);
    log.full = await read(page);
    await save('aw_full_1366');
    await page.setViewport(1920, 1080);
    await sleep(1000);
    await save('aw_full_1920');
    await page.setViewport(1366, 768);
    await sleep(800);
    await returnToGuild(page);

    // 4. Past 24 hours, played for real.
    log.past24Run = await away(page, 30 * HOUR);
    log.past24 = await read(page);
    await save('aw_past24');
    await returnToGuild(page);
    }

    // 5. Settings: Save, then Main menu.
    let c;
    log.summaryStillOpen = await page.evaluate(`!!document.querySelector('[data-catch-up-summary]')`);
    c = await centreOf(page, 'button[aria-label="Settings"]');
    log.settingsOpened = !!c;
    if (c) await page.click(c[0], c[1]);
    await page.waitFor(`!!document.querySelector('[data-settings-save]')`, { timeoutMs: 10000 });
    await sleep(800);
    log.settingsButtons = await page.evaluate(`['save', 'main-menu', 'quit'].map(n => document.querySelector('[data-settings-' + n + ']')?.textContent)`);
    await save('aw_settings');
    const slotKey = `tabletop_guild_slot_${log.slot}`;
    const before = await page.evaluate(`JSON.parse(localStorage.getItem('${slotKey}') || 'null')?.savedAt ?? null`);
    c = await centreOf(page, '[data-settings-save]');
    await page.click(c[0], c[1]);
    await sleep(600);
    log.saveSays = await page.evaluate(`document.querySelector('[data-settings-save]')?.textContent`);
    const afterSave = await page.evaluate(`JSON.parse(localStorage.getItem('${slotKey}') || 'null')?.savedAt ?? null`);
    await save('aw_settings_saved');
    await sleep(2600);
    const navs = page.navigations;
    c = await centreOf(page, '[data-settings-main-menu]');
    await page.click(c[0], c[1]);
    await sleep(8000);
    log.afterMenuDom = await page.evaluate(`({ board: !!document.querySelector('[data-board-origin]'), slots: document.querySelectorAll('[data-save-slot]').length, buttons: [...document.querySelectorAll('button')].slice(0, 8).map(b => b.innerText.trim()) })`);
    log.navsAfterMenu = page.navigations - navs;
    await sleep(2500);
    const afterMenu = await page.evaluate(`JSON.parse(localStorage.getItem('${slotKey}') || 'null')?.savedAt ?? null`);
    log.saves = { before, afterSave, afterMenu, reloaded: page.navigations > navs };
    log.titleSlot = await page.evaluate(`document.querySelector('[data-save-slot="${log.slot + 1}"]')?.textContent?.replace(/\\s+/g, ' ').trim() || null`);
    await save('aw_title');
    log.consoleErrors = page.consoleErrors;
} finally {
    await chrome.close();
}
console.log(JSON.stringify(log, null, 2));
