// Proves the closing and right-click rules (brief 1180 K2) by driving the real game with real input
// (mouse and keys through the browser), in a throwaway headless Chrome profile (no save slot of
// anyone's is touched): node sx_capture.mjs <url> <outDir>
// Writes sx_report.json (each rule, what was pressed and what happened) and three screenshots.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [url = 'http://localhost:5403', out = '.'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const W = 1920;
const H = 1080;
const J = JSON.stringify;
const report = { url, at: new Date().toISOString(), screens: [], escapeOrder: [], small: [], rightClick: [], settle: null, errors: [] };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game');
    await sleep(3000);
    const ev = (js) => page.evaluate(js);
    const shot = async (name) => writeFileSync(path.join(out, name), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    const exists = (sel) => ev(`!!document.querySelector(${J(sel)})`);
    const centre = (sel) => ev(`(() => { const e = document.querySelector(${J(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`);
    const at = async (sel) => {
        const c = await centre(sel);
        if (!c) throw new Error(`nothing at ${sel}`);
        return c;
    };
    const click = async (sel) => { const c = await at(sel); await page.click(c.x, c.y); await sleep(700); };
    const rightAt = async (x, y) => {
        await page.mouse('mouseMoved', x, y);
        await page.mouse('mousePressed', x, y, { button: 'right', buttons: 2, clickCount: 1 });
        await page.mouse('mouseReleased', x, y, { button: 'right', buttons: 0, clickCount: 1 });
        await sleep(700);
    };
    const rightClick = async (sel) => { const c = await at(sel); await rightAt(c.x, c.y); };
    const esc = async () => { await page.key('Escape'); await sleep(700); };
    const away = async () => { await page.mouse('mouseMoved', W - 4, 4); await sleep(300); };
    /**
     * A point with nothing to press under it, outside what `insideJs` (an expression for an array of
     * elements) names: no Token, hero, button, nav, drawer, card or panel.
     */
    const barePoint = (insideJs = '[]') => ev(`(() => {
        const inside = (${insideJs}).filter(Boolean);
        const avoid = '[data-token-id],[data-board-hero],[data-dock-hero],button,a,input,[role=button],[data-item-stub],nav,[data-item-drawer],[data-side-drawer],[data-hero-panel],[data-token-card-popup],[data-close-x],[data-limes-sprite],[data-mat-controls],[data-fight-tab]';
        for (let y = 70; y < ${H} - 8; y += 31) for (let x = 180; x < ${W} - 180; x += 37) {
            const el = document.elementFromPoint(x, y);
            if (!el) continue;
            if (inside.some(i => i === el || i.contains(el))) continue;
            if (el.closest(avoid)) continue;
            const attrs = [...el.attributes].filter(a => a.name.startsWith('data-')).map(a => a.name).slice(0, 2).join(',');
            return { x, y, what: el.tagName.toLowerCase() + (attrs ? '[' + attrs + ']' : '') };
        }
        return null;
    })()`);
    const pressBare = async (insideJs) => {
        const p = await barePoint(insideJs);
        if (!p) throw new Error('no bare point');
        await page.click(p.x, p.y);
        await sleep(700);
        return p;
    };
    const step = async (name, fn) => {
        try { await fn(); } catch (e) { report.errors.push(`${name}: ${e.message}`); console.log('ERROR', name, e.message); }
    };

    if (!(await ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === 'NEW GAME'); if (!b) return false; b.click(); return true; })()`))) throw new Error('no New Game button');
    await sleep(1500);
    // The new-game screen: Limes's lessons off (his talk would cover the nav), then Begin.
    await ev(`(() => { const box = document.querySelector('[data-new-game-lessons]'); const sw = box?.querySelector('input,button,[role=switch]') || box; if (sw && (sw.checked !== false)) sw.click(); return true; })()`);
    await sleep(300);
    await click('[data-new-game-begin]');
    await sleep(6000);
    // Limes's first lesson talks over the nav: close his bubble so it covers nothing.
    if (await exists('[data-limes-close]')) await click('[data-limes-close]');
    // The set-up: a hero (the first one the Guild Hall hires), a sword on them, a little ore in the Bank.
    console.log('hire:', await ev(`JSON.stringify(window.Game.GuildUpgradeManager.purchase('roster_size'))`));
    await sleep(1500);
    const hero = await ev(`(() => {
        const G = window.Game;
        const h = G.HeroManager.getAllHeroes()[0];
        if (!h) return null;
        G.InventoryManager.addItem('item_copper_sword', 1);
        G.InventoryManager.addItem('item_copper_ore', 30);
        const r = G.EquipmentManager.equipItem(h.id, 'item_copper_sword');
        return { id: h.id, name: h.name, equipped: r.success };
    })()`);
    console.log('hero', hero);
    const worn = () => ev(`window.Game.HeroManager.getHero(${J(hero.id)}).equipment.includes('item_copper_sword')`);
    // Equipping opens the hero panel: close it, so each rule starts from the bare mat.
    await sleep(800);
    if (await exists('[data-hero-drawer-state="open"]')) await click('[data-hero-panel-close]');
    const wear = () => ev(`(() => { const G = window.Game; if (!G.HeroManager.getHero(${J(hero.id)}).equipment.includes('item_copper_sword')) { if (G.InventoryManager.getItemCount('item_copper_sword') < 1) G.InventoryManager.addItem('item_copper_sword', 1); G.EquipmentManager.equipItem(${J(hero.id)}, 'item_copper_sword'); } return true; })()`);

    // 1. Every big screen and window: a press outside never closes it; Escape does.
    const SCREENS = [
        { name: 'Guild Hall', open: '#guild-bubble-target button', isOpen: `!!document.querySelector('[data-hall-close]')`, inside: `[document.querySelector('[data-hall-sky-view]')]`, x: '[data-hall-close]' },
        { name: 'Bank', open: '#bank-bubble-target button', isOpen: `!!document.querySelector('[data-bank-list]')`, inside: `[document.querySelector('[data-dnd-surface="drawer"]')]` },
        { name: 'Shop', open: '#shop-bubble-target button', isOpen: `document.querySelector('[data-shop-drawer]')?.getAttribute('data-shop-drawer-state') === 'open'`, inside: `[document.querySelector('[data-shop-drawer]')]` },
        { name: 'Atlas', open: '#atlas-bubble-target button', isOpen: `!!document.querySelector('[data-world-panel]')`, inside: `[document.querySelector('[data-world-page]')]` },
        { name: 'Encyclopedia', open: '#encyclopedia-bubble-target button', isOpen: `!!document.querySelector('[data-encyclopedia]')`, inside: `[document.querySelector('[data-codex-book]')]` },
        { name: 'Guidebook', open: '[data-limes-sprite]', isOpen: `!!document.querySelector('[data-guidebook]')`, inside: `[document.querySelector('[data-guidebook] section')]` },
        { name: 'Settings (window)', open: 'nav button[aria-label="Settings"]', isOpen: `!!document.querySelector('[data-settings-tab]')`, inside: `[document.querySelector('[data-settings-tab]')?.closest('.transform')]` }
    ];
    for (const s of SCREENS) {
        await step(s.name, async () => {
            await click(s.open);
            await sleep(600);
            const row = { screen: s.name, opened: await ev(s.isOpen), hasX: s.x ? await exists(s.x) : await ev(`!!document.querySelector('[data-close-x]')`) };
            if (s.name === 'Guild Hall') { await away(); await shot('closing_01_hall_sky_x.png'); }
            const p = await pressBare(s.inside);
            row.outsidePress = p.what;
            row.openAfterOutsidePress = await ev(s.isOpen);
            await esc();
            row.openAfterEscape = await ev(s.isOpen);
            if (s.x) {
                await click(s.open);
                await sleep(600);
                await click(s.x);
                row.openAfterX = await ev(s.isOpen);
            }
            row.pass = row.opened && row.openAfterOutsidePress && !row.openAfterEscape && (s.x ? !row.openAfterX : true);
            report.screens.push(row);
            console.log(row);
        });
    }

    // 2. Escape closes the topmost first: Settings over the Atlas.
    await step('escape order: Settings over the Atlas', async () => {
        await click('#atlas-bubble-target button');
        await click('nav button[aria-label="Settings"]');
        const both = { settings: await exists('[data-settings-tab]'), atlas: await exists('[data-world-panel]') };
        await esc();
        const first = { settings: await exists('[data-settings-tab]'), atlas: await exists('[data-world-panel]') };
        await esc();
        const second = { settings: await exists('[data-settings-tab]'), atlas: await exists('[data-world-panel]') };
        const row = { case: 'Settings over the Atlas', open: both, afterFirstEscape: first, afterSecondEscape: second, pass: both.settings && both.atlas && !first.settings && first.atlas && !second.atlas };
        report.escapeOrder.push(row);
        console.log(row);
    });

    // 3. Small floating things: a press outside closes them, Escape too.
    const tokenHit = () => ev(`(() => {
        for (const el of document.querySelectorAll('[data-token-hit]')) {
            const r = el.getBoundingClientRect();
            const x = Math.round(r.x + r.width / 2), y = Math.round(r.y + r.height / 2);
            if (r.width < 8 || x < 200 || y < 120 || x > ${W} - 420 || y > ${H} - 260) continue;
            const top = document.elementFromPoint(x, y);
            if (top && top.closest('[data-token-id]')) return { x, y, id: top.closest('[data-token-id]').getAttribute('data-token-id') };
        }
        return null;
    })()`);
    await step('Token card', async () => {
        const t = await tokenHit();
        if (!t) throw new Error('no Token on the mat to right-click');
        await rightAt(t.x, t.y);
        const opened = await exists('[data-token-card-popup]');
        const p = await pressBare(`[document.querySelector('[data-token-card-popup]')]`);
        const afterOutside = await exists('[data-token-card-popup]');
        await rightAt(t.x, t.y);
        const reopened = await exists('[data-token-card-popup]');
        await esc();
        const afterEscape = await exists('[data-token-card-popup]');
        const row = { thing: 'Token card (right-click a Token)', opened, outsidePress: p.what, openAfterOutsidePress: afterOutside, reopened, openAfterEscape: afterEscape, pass: opened && !afterOutside && reopened && !afterEscape };
        report.small.push(row);
        console.log(row);
    });
    const panelOpen = () => exists('[data-hero-drawer-state="open"]');
    await step('hero panel', async () => {
        await click(`[data-dock-hero="${hero.id}"]`);
        const opened = await panelOpen();
        const p = await pressBare(`[document.querySelector('[data-hero-panel]')]`);
        const afterOutside = await panelOpen();
        await rightClick(`[data-dock-hero="${hero.id}"]`);
        const byRightClick = await panelOpen();
        await esc();
        const afterEscape = await panelOpen();
        const row = { thing: 'hero panel (click, then right-click a hero on the bar)', opened, outsidePress: p.what, openAfterOutsidePress: afterOutside, openedByRightClick: byRightClick, openAfterEscape: afterEscape, pass: opened && !afterOutside && byRightClick && !afterEscape };
        report.small.push(row);
        console.log(row);
    });
    await step('menu', async () => {
        await click('[data-mat-controls-button]');
        const opened = await exists('[data-mat-controls-panel]');
        const p = await pressBare(`[document.querySelector('[data-mat-controls]')]`);
        const afterOutside = await exists('[data-mat-controls-panel]');
        await click('[data-mat-controls-button]');
        const reopened = await exists('[data-mat-controls-panel]');
        await esc();
        const afterEscape = await exists('[data-mat-controls-panel]');
        const row = { thing: 'menu (the mat Controls)', opened, outsidePress: p.what, openAfterOutsidePress: afterOutside, reopened, openAfterEscape: afterEscape, pass: opened && !afterOutside && reopened && !afterEscape };
        report.small.push(row);
        console.log(row);
    });

    // 4. Right-click opens the item's drawer; it no longer takes the item off.
    const slotSel = '[data-equip-slot]:has(.ui-loadout-item)';
    const drawerShows = () => ev(`document.querySelector('[data-item-drawer]')?.getAttribute('data-item-drawer') || null`);
    const alone = () => exists('[data-item-drawer-alone]');
    await step('hero slot, Bank closed', async () => {
        await wear();
        await click(`[data-dock-hero="${hero.id}"]`);
        await rightClick(slotSel);
        await sleep(400);
        const row = { thing: 'hero slot, Bank closed', drawerShows: await drawerShows(), alone: await alone(), unequipButton: await exists('[data-item-drawer-unequip]'), hasX: await exists('[data-item-drawer-close]'), stillWorn: await worn() };
        await away();
        await shot('closing_03_slot_drawer_bank_closed.png');
        // Escape closes the drawer first, the hero panel on the next press.
        await esc();
        row.afterFirstEscape = { drawer: await alone(), panel: await panelOpen() };
        await esc();
        row.afterSecondEscape = { panel: await panelOpen() };
        row.pass = row.drawerShows === 'item_copper_sword' && row.alone && row.unequipButton && row.hasX && row.stillWorn && !row.afterFirstEscape.drawer && row.afterFirstEscape.panel && !row.afterSecondEscape.panel;
        report.rightClick.push(row);
        console.log(row);
    });
    await step('the drawer on its own: a press outside closes it', async () => {
        await click(`[data-dock-hero="${hero.id}"]`);
        await rightClick(slotSel);
        const opened = await alone();
        const p = await pressBare(`[document.querySelector('[data-item-drawer]'), document.querySelector('[data-hero-panel]')]`);
        const row = { thing: 'item drawer on its own', opened, outsidePress: p.what, openAfterOutsidePress: await alone(), pass: opened && !(await alone()) };
        report.small.push(row);
        console.log(row);
        if (await panelOpen()) await esc();
    });
    await step('Unequip in the drawer', async () => {
        await wear();
        await click(`[data-dock-hero="${hero.id}"]`);
        await rightClick(slotSel);
        await click('[data-item-drawer-unequip]');
        const row = { thing: "the drawer's Unequip button", wornAfter: await worn(), buttonGone: !(await exists('[data-item-drawer-unequip]')), inBank: await ev(`window.Game.InventoryManager.getItemCount('item_copper_sword')`) };
        row.pass = !row.wornAfter && row.buttonGone && row.inBank >= 1;
        report.rightClick.push(row);
        console.log(row);
        await esc();
        await esc();
    });
    await step('drag the item off the panel', async () => {
        await wear();
        await click(`[data-dock-hero="${hero.id}"]`);
        const from = await at(slotSel);
        const to = await barePoint(`[document.querySelector('[data-hero-panel]')]`);
        if (!to) throw new Error('no bare point to drop on');
        await page.mouse('mouseMoved', from.x, from.y);
        await page.mouse('mousePressed', from.x, from.y, { button: 'left', buttons: 1, clickCount: 1 });
        for (let i = 1; i <= 12; i++) {
            await page.mouse('mouseMoved', Math.round(from.x + (to.x - from.x) * i / 12), Math.round(from.y + (to.y - from.y) * i / 12), { buttons: 1 });
            await sleep(30);
        }
        await sleep(150);
        await page.mouse('mouseReleased', to.x, to.y, { button: 'left', buttons: 0, clickCount: 1 });
        await sleep(800);
        const row = { thing: 'dragged off the hero panel, let go on bare mat', droppedOn: to.what, wornAfter: await worn(), pass: !(await worn()) };
        report.rightClick.push(row);
        console.log(row);
        if (await panelOpen()) await esc();
    });
    await step('right-click no longer unequips; Bank open', async () => {
        await wear();
        await sleep(800);
        // Equipping opened the panel under the Bank to come: close it, so the panel opens over the Bank.
        if (await panelOpen()) await click('[data-hero-panel-close]');
        await click('#bank-bubble-target button');
        await click(`[data-dock-hero="${hero.id}"]`);
        await rightClick(slotSel);
        const row = { thing: 'hero slot, Bank open', drawerShows: await drawerShows(), alone: await alone(), unequipButton: await exists('[data-item-drawer-unequip]'), stillWorn: await worn() };
        row.pass = row.drawerShows === 'item_copper_sword' && !row.alone && row.unequipButton && row.stillWorn;
        report.rightClick.push(row);
        console.log(row);
        await esc();
        // A tile whose middle is not under the nav or the hero bar drawn over the Bank.
        const tileId = await ev(`(() => { for (const b of document.querySelectorAll('button[data-bank-item]')) { const r = b.getBoundingClientRect(); const t = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); if (t && b.contains(t) && b.getAttribute('data-bank-item') !== 'item_copper_sword') return b.getAttribute('data-bank-item'); } return null; })()`);
        await rightClick(`button[data-bank-item="${tileId}"]`);
        const tile = { thing: 'Bank tile', tile: tileId, drawerShows: await drawerShows() };
        tile.pass = !!tileId && tile.drawerShows === tileId;
        report.rightClick.push(tile);
        console.log(tile);
        await esc();
    });
    // Recorded, not judged: the hero panel opened first, then the Bank (dressing a hero). Escape
    // goes by what opened last, so it closes the Bank, though the panel is drawn over it.
    await step('Escape order: hero panel opened before the Bank', async () => {
        await click(`[data-dock-hero="${hero.id}"]`);
        await click('#bank-bubble-target button');
        const before = { panel: await panelOpen(), bank: await exists('[data-bank-list]') };
        await esc();
        const after = { panel: await panelOpen(), bank: await exists('[data-bank-list]') };
        report.escapeOrder.push({ case: 'hero panel opened, then the Bank (recorded, not judged)', before, afterFirstEscape: after });
        console.log('panel then Bank:', before, after);
        if (await panelOpen()) await esc();
        if (await exists('[data-bank-list]')) await esc();
    });
    await step('loot row', async () => {
        let found = null;
        const tokens = await ev(`[...document.querySelectorAll('[data-token-hit]')].map(el => { const r = el.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2), w: r.width }; }).filter(p => p.w >= 8 && p.x > 200 && p.y > 120 && p.x < ${W} - 420 && p.y < ${H} - 260)`);
        for (const t of tokens) {
            await rightAt(t.x, t.y);
            if (await exists('[data-card-loot-row]')) { found = t; break; }
        }
        if (!found) throw new Error('no Token with a Loot row');
        const item = await ev(`document.querySelector('[data-card-loot-row]').getAttribute('data-card-loot-row')`);
        await rightClick('[data-card-loot-row]');
        const row = { thing: "a card's loot row", item, drawerShows: await drawerShows(), alone: await alone(), cardStillOpen: await exists('[data-token-card-popup]') };
        await esc();
        row.afterFirstEscape = { drawer: await alone(), card: await exists('[data-token-card-popup]') };
        await esc();
        row.afterSecondEscape = { card: await exists('[data-token-card-popup]') };
        row.pass = row.drawerShows === item && row.alone && row.cardStillOpen && !row.afterFirstEscape.drawer && row.afterFirstEscape.card && !row.afterSecondEscape.card;
        report.rightClick.push(row);
        console.log(row);
    });

    // 5. Settling asks first: Cancel leaves everything; Confirm settles.
    await step('settle', async () => {
        await ev(`import('/src/tests/fixtures/worldQa.js').then(m => JSON.stringify(m.meetFrontierPrices()))`);
        const cell = await ev(`(() => { const w = window.Game.World; const s = w.cellStatesNow(); const c = w.currentWorld().cells.find(c => s.get(c.id) === 'frontier' && !w.ringLockOf(c)); return c ? c.id : null; })()`);
        if (!cell) throw new Error('no frontier place without a star lock');
        await click('#atlas-bubble-target button');
        await sleep(800);
        await click(`[data-world-cell="${cell}"]`);
        await sleep(800);
        const before = await ev(`window.Game.World.activeCellId()`);
        await click(`[data-world-settle="${cell}"]`);
        const asked = await exists(`[data-world-settle-confirm="${cell}"]`);
        const words = await ev(`document.querySelector('[data-world-settle-confirm]')?.textContent || ''`);
        await away();
        await shot('closing_02_settle_confirm.png');
        await click(`[data-world-settle-no="${cell}"]`);
        const afterCancel = { asked: await exists('[data-world-settle-confirm]'), active: await ev(`window.Game.World.activeCellId()`), atlasOpen: await exists('[data-world-panel]') };
        await click(`[data-world-settle="${cell}"]`);
        await click(`[data-world-settle-yes="${cell}"]`);
        await sleep(1500);
        const afterConfirm = { active: await ev(`window.Game.World.activeCellId()`), atlasOpen: await exists('[data-world-panel]') };
        report.settle = { cell, before, asked, words, afterCancel, afterConfirm, pass: asked && afterCancel.active === before && afterCancel.atlasOpen && !afterCancel.asked && afterConfirm.active === cell };
        console.log(report.settle);
    });
} finally {
    writeFileSync(path.join(out, 'sx_report.json'), JSON.stringify(report, null, 2));
    await chrome.close();
}
