// Captures the reason bubbles (brief 1160 P2) from a running dev server, at 1600 x 1000:
// node rb_capture.mjs <url> <outDir>
// A new game in a throwaway headless Chrome profile (no save slot of anyone's is touched): a station
// out of inputs (gold), a vein with no pickaxe in hand (red) with its hero standing at it, a hero
// with no task (gold Idle), and the hero bar's hover line and the card's line in both tones.
import { writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const [url = 'http://localhost:5395', out = '.'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const W = 1600;
const H = 1000;

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game');
    await sleep(3000);
    const shot = async (name) => writeFileSync(path.join(out, name), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
    const ev = (js) => page.evaluate(js);
    const clickText = (t) => ev(`(() => { const b = [...document.querySelectorAll('button')].find(b => b.innerText.trim().toUpperCase() === ${JSON.stringify(t)}); if (!b) return false; b.click(); return true; })()`);
    const centre = (sel) => ev(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x + r.width / 2), y: Math.round(r.y + r.height / 2) }; })()`);
    const away = async () => { await page.mouse('mouseMoved', W / 2, 8); await sleep(300); };

    if (!(await clickText('NEW GAME'))) throw new Error('no New Game button');
    await sleep(2000);
    if (!(await clickText('BEGIN'))) throw new Error('no Begin button');
    await sleep(6000);
    // Skip whatever tutorial dialog stands in front.
    for (let i = 0; i < 4; i++) { await page.key('Escape'); await sleep(200); }
    await clickText('CLOSE');
    await sleep(300);

    // A second hero, so one can stand idle while the other works.
    console.log('coins:', await ev(`(() => { for (const id of ['item_coins', 'item_coin', 'coins', 'coin']) { try { if (window.Game.InventoryManager.addItem(id, 10000)) return id; } catch { /* not this one */ } } return null; })()`));
    await ev(`window.Game.InventoryManager.addItem('item_oak_wood', 500)`);
    // Two more heroes: one for each stuck Token, one to stand idle.
    for (let i = 0; i < 2; i++) console.log('roster:', await ev(`JSON.stringify(window.Game.GuildUpgradeManager.purchase('roster_size'))`));
    console.log('heroes:', await ev(`JSON.stringify(window.Game.HeroManager.getAllHeroes().map(h => ({ id: h.id, name: h.name, eq: h.equipment })))`));

    // Lay the scene in the mat's middle: a Shrimp Market (needs Raw Shrimp) and a Copper Ore Vein
    // (needs a Pickaxe in hand), each a hero's order; the third point is a spot for an idle hero.
    const setup = await ev(`(() => {
        const G = window.Game;
        const heroes = G.HeroManager.getAllHeroes();
        // No shrimp in the Bank.
        const shrimp = G.InventoryManager.getItemCount('item_raw_shrimp');
        if (shrimp) G.InventoryManager.removeItem('item_raw_shrimp', shrimp);
        const toks = G.BoardState.tokens();
        const xs = toks.map(t => t.x), ys = toks.map(t => t.y);
        const mid = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
        const put = (typeId, p) => { const inst = G.BoardState.createTokenInstance(typeId, null); return G.BoardPlacement.placeTokenAt(inst, p).success ? inst : null; };
        const market = put('token_shrimp_market', { x: mid.x - 260, y: mid.y });
        const vein = put('token_copper_ore_vein', { x: mid.x + 260, y: mid.y });
        return JSON.stringify({ mid, market: market && { id: market.id, x: market.x, y: market.y }, vein: vein && { id: vein.id, x: vein.x, y: vein.y }, count: toks.length });
    })()`);
    console.log('setup:', setup);
    const scene = JSON.parse(setup);
    if (!scene.market || !scene.vein) throw new Error('could not lay the scene');
    await ev(`window.__rb = ${setup}`);
    const order = await ev(`(() => {
        const G = window.Game;
        const [a, b] = G.HeroManager.getAllHeroes();
        // The miner takes up a pickaxe to be let onto the vein; it is taken from them once they work.
        G.InventoryManager.addItem('item_copper_pickaxe', 1);
        const eq = G.EquipmentManager.equipItem(a.id, 'item_copper_pickaxe');
        const ra = { eq, order: G.Orders.orderAt(a.id, { x: window.__rb.vein.x, y: window.__rb.vein.y }) };
        // The trader knows Commerce, as their first skill stands (a test of the bubble, not the skill).
        const rec = b && G.GameState.state.heroes.find(x => x.id === b.id);
        if (rec) rec.skills.commerce = { ...Object.values(rec.skills)[0] };
        const rb = b ? G.Orders.orderAt(b.id, { x: window.__rb.market.x, y: window.__rb.market.y }) : null;
        return JSON.stringify({ ra, rb, a: a.id, b: b?.id });
    })()`);
    console.log('orders:', order);
    await sleep(8000);
    console.log('pickaxe taken:', await ev(`(() => {
        const G = window.Game;
        const [a] = G.HeroManager.getAllHeroes();
        const worked = G.BoardState.workerOf(window.__rb.vein.id);
        const slots = (G.HeroManager.getHero?.(a.id) || a).equipment || [];
        const out = [];
        slots.forEach((it, i) => { const id = typeof it === 'string' ? it : it?.itemId; if (id && /pickaxe/.test(id)) out.push(G.EquipmentManager.unequipItem(a.id, i)); });
        const n = G.InventoryManager.getItemCount('item_copper_pickaxe');
        if (n) G.InventoryManager.removeItem('item_copper_pickaxe', n);
        return JSON.stringify({ worked, out, slots });
    })()`));
    await sleep(9000);
    console.log('alerts:', await ev(`JSON.stringify(['market','vein'].map(k => { const t = window.Game.BoardState.getTokenById(window.__rb[k].id); return [k, t?.alert, window.Game.BoardState.workerOf(t?.id)]; }))`));
    const reasons = () => ev(`JSON.stringify([...document.querySelectorAll('[data-problem-mark]')].map(n => [n.getAttribute('data-problem-mark'), n.textContent, n.getAttribute('data-speech-tone')]))`);
    const heroLines = () => ev(`JSON.stringify([...document.querySelectorAll('[data-hero-bubble-stack]')].map(s => [s.getAttribute('data-hero-bubble-stack'), [...s.querySelectorAll('[data-hero-bubble]')].map(n => n.textContent + ' (' + n.getAttribute('data-speech-tone') + ')')]))`);
    console.log('reasons:', await reasons());
    console.log('hero lines:', await heroLines());
    await away();
    await shot('rb_01_market_gold_vein_red_heroes_at_them.png');

    // A close look at each.
    const zoomOn = async (id, name) => {
        const c = await centre(`[data-token-art][data-token-id="${id}"]`);
        if (!c) { console.log('no art for', id); return; }
        const clip = { x: Math.max(0, c.x - 220), y: Math.max(0, c.y - 240), width: 440, height: 380, scale: 1 };
        writeFileSync(path.join(out, name), Buffer.from((await page.send('Page.captureScreenshot', { format: 'png', clip })).data, 'base64'));
    };
    await zoomOn(scene.market.id, 'rb_02_station_out_of_inputs_gold.png');
    await zoomOn(scene.vein.id, 'rb_03_vein_no_pickaxe_red_hero_silent.png');

    // The hero bar: hover each hero's figure for their line.
    const figures = await ev(`JSON.stringify([...document.querySelectorAll('[data-dock-hero]')].map(n => n.getAttribute('data-dock-hero')))`);
    console.log('dock figures:', figures);
    for (const [i, id] of JSON.parse(figures || '[]').entries()) {
        const c = await centre(`[data-dock-hero="${id}"]`);
        if (!c) continue;
        await page.mouse('mouseMoved', c.x, c.y);
        await sleep(800);
        console.log('hover line', id, await ev(`JSON.stringify([...document.querySelectorAll('[data-dock-status-bubble]')].map(n => n.textContent + ' ' + (n.getAttribute('data-speech-tone') || '')))`));
        await shot(`rb_05_hero_bar_hover_${i + 1}.png`);
    }
    await away();

    // The card's line: open each Token's card.
    for (const [k, name] of [['market', 'rb_06_card_line_gold.png'], ['vein', 'rb_07_card_line_red.png']]) {
        const c = await centre(`[data-token-art][data-token-id="${scene[k].id}"]`);
        // A right click opens a Token's card.
        await page.mouse('mouseMoved', c.x, c.y);
        await page.mouse('mousePressed', c.x, c.y, { button: 'right', buttons: 2, clickCount: 1 });
        await page.mouse('mouseReleased', c.x, c.y, { button: 'right', buttons: 0, clickCount: 1 });
        await sleep(1200);
        console.log('card', k, await ev(`document.querySelectorAll('[data-card-block]').length`), await ev(`JSON.stringify([...document.querySelectorAll('[data-card-block="problem"]')].map(n => n.textContent + ' ' + (n.querySelector('span')?.style.color || '')))`));
        await away();
        await shot(name);
        await page.key('Escape');
        await sleep(600);
    }

    // The hero who works the vein walks away (a spot beside it): now they say it themselves.
    await ev(`(() => { const G = window.Game; const [a] = G.HeroManager.getAllHeroes(); return JSON.stringify(G.Orders.orderAt(a.id, { x: window.__rb.vein.x + 200, y: window.__rb.vein.y + 160 })); })()`);
    await sleep(5000);
    console.log('after the hero leaves the vein:', await heroLines(), await reasons());
    await away();
    await shot('rb_04_hero_at_a_spot_idle_gold.png');


} finally {
    await chrome.close();
}
