// node docs/active/research/mat_width/w13_oldsave.mjs
// Brief 1070 W0, the 13-step mat: makes a real save on the 12-step mat (run on the code before the
// change), for the re-centring's tests and the old-save eye-check. A dev server of this checkout on
// its own port, headless Chrome, a new guild by real clicks; then the QA panel's own helpers and the
// engine: a party, one place of each kind settled, the guild travels to one with sea (it opens
// grown, its fishing spots out), heroes ordered onto Tokens and a spot at both places, loot on the
// floor, an event landed, time run. Writes w13_old12_save.json (the slot as stored) and a shot of
// the place at 1920 x 1017. Stops the server and Chrome after.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';
import { startDevServer } from '../../../../bench/browser/servers.mjs';
import { newGuild } from '../../../../bench/browser/movingCases.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const server = await startDevServer();
const chrome = await launchChrome({ width: 1920, height: 1017 });
try {
    const page = await chrome.newPage();
    await page.setViewport(1920, 1017, 1);
    await newGuild(page, server.url);
    for (let i = 0; i < 3; i++) {
        await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
        await sleep(300);
    }
    const made = await page.evaluate(`(async () => {
        const G = window.Game;
        const qa = await import('/src/ui/dev/qaTools.js');
        const World = await import('/src/systems/world/World.js');
        const Settling = await import('/src/systems/world/Settling.js');
        const Limes = await import('/src/systems/quests/LimesGuide.js');
        const { worldTables } = await import('/src/config/registries/worldTablesRegistry.js');
        const { getTokenType } = await import('/src/config/registries/tokenRegistry.js');
        const log = [];
        Limes.setLessons(false);
        qa.spawnParty();
        const heroes = G.HeroManager.getAllHeroes().filter(h => !h.isVillager);
        log.push('heroes ' + heroes.length);
        const run = (ms) => { for (let t = 0; t < ms; t += 100) G.GameLoop.runHandlers(100); };
        const tokens = () => G.BoardState.tokens();
        const kindOf = (t) => getTokenType(t.typeId)?.kind || getTokenType(t.typeId)?.category || '';
        const isEnemy = (t) => G.Camps.isEnemyCamp ? (getTokenType(t.typeId)?.isEnemy || /enemy/i.test(kindOf(t))) : false;

        // At the Starter Camp: two heroes onto camp Tokens, one onto a spot, Limes moved.
        const camp = tokens().filter(t => !/guild_hall/.test(t.typeId));
        const orders = [];
        for (let i = 0; i < 2 && i < camp.length; i++) orders.push(G.Orders.orderAt(heroes[i].id, { x: camp[i].x, y: camp[i].y }));
        orders.push(G.Orders.orderAt(heroes[2].id, { x: 420, y: 760 }));
        log.push('camp orders ' + JSON.stringify(orders.map(o => [o.success, o.order, o.reason || ''])));
        Limes.setLimesSpot({ x: 300, y: 220 });
        run(20000);

        // One place of each kind, nearest the Hall first, written for free.
        const world = World.currentWorld();
        const tables = worldTables();
        const open = (cell) => !Settling.regionIdOfCell(cell.id);
        const strict = world.cells.filter(c => c.ring >= 1 && !c.wild && open(c)).sort((a, b) => a.ring - b.ring);
        const written = [];
        for (const kit of tables.kits) {
            const cell = strict.find(c => c.kit === kit.id);
            if (!cell) continue;
            const w = Settling.writePlace(cell, { cellId: cell.id, save: false });
            if (w.success) written.push({ kit: kit.id, id: w.region.id, name: w.region.flavourName, sea: /2/.test(w.region.terrain?.fine?.runs?.replace(/(.)(..)/g, '$1') || ''), fine: !!w.region.terrain?.fine });
        }
        log.push('written ' + JSON.stringify(written));
        const target = written.find(w => w.sea) || written[0];
        const travel = G.Atlas.travel(target.id, { save: false });
        log.push('travel ' + JSON.stringify(travel));
        run(2000);

        // At the place: a node, an enemy, a fishing spot if any, and a spot order.
        const here = tokens().filter(t => !/guild_hall/.test(t.typeId));
        const byType = {};
        for (const t of here) byType[t.typeId] = (byType[t.typeId] || 0) + 1;
        log.push('place tokens ' + JSON.stringify(byType));
        const tried = [];
        let h = 0;
        for (const t of here) {
            if (h >= 3) break;
            const r = G.Orders.orderAt(heroes[h].id, { x: t.x, y: t.y });
            tried.push([t.typeId, r.success, r.order, r.reason || '']);
            if (r.success && r.order === 'token') h++;
        }
        const spot = G.Orders.orderAt(heroes[3].id, { x: 1500, y: 300 });
        tried.push(['spot', spot.success, spot.order]);
        log.push('place orders ' + JSON.stringify(tried));
        qa.dropAndSay('item_apple', 7);
        const events = G.EventClock.fittingEvents ? G.EventClock.fittingEvents() : [];
        log.push('events fitting ' + events.length);
        if (events.length) log.push('landed ' + JSON.stringify(G.EventClock.landNow(events[0].id)));
        run(25000);
        qa.dropAndSay('item_apple', 3);
        run(1000);

        G.SaveManager.save(false);
        const slot = G.SaveManager.getCurrentSlot();
        const raw = localStorage.getItem('tabletop_guild_slot_' + slot);
        return { log, slot, raw, active: G.Atlas.activeRegionId() };
    })()`, { timeoutMs: 600000 });
    console.log(made.log.join('\n'));
    console.log('slot', made.slot, 'active', made.active, 'bytes', made.raw?.length);
    fs.writeFileSync(path.join(here, 'w13_old12_save.json'), made.raw);
    await sleep(2500);
    await page.mouse('mouseMoved', 960, 600);
    await sleep(800);
    const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(here, 'w13_old12_before_1920x1017.png'), Buffer.from(data, 'base64'));
    if (page.consoleErrors.length) console.log('page errors:', page.consoleErrors.slice(0, 5));
} finally {
    await chrome.close();
    await server.close();
}
process.exit(0);
