// The two greys as built (brief 1170 O5, T-917), beside the pick (option B):
//   node gb_capture_greys.mjs [url] [outDir]
// The same cases as the pick page (`../greys_pops/gy_capture_greys.mjs`), each shot in the game as
// built and in full colour (the two greys switched off by a <style>); the picked option B's cells
// come from the pick page's saved shots. Saves every cell's 1x shot in `src/` and the page as
// `greys_built.png`.
import path from 'node:path';
import { readFileSync } from 'node:fs';
import { open, newGame, clearBanners, setLook, grab, saver, drawPage, sleep } from './gb_lib.mjs';

const [url = 'http://localhost:5393/', out = path.dirname(new URL(import.meta.url).pathname).replace(/^\/([A-Z]:)/, '$1')] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const save = saver(path.join(out, 'src'));

const PICKED = path.join(out, '..', 'greys_pops', 'src');
const OPTIONS = { B: { name: 'Picked: option B', short: 'Warm rest, cold off' } };
const LOOKS = [
    { key: 'colour', name: 'Full colour', say: 'Nothing greyed, for reference', css: ':root { --grey-rest: none !important; --grey-off: none !important; }' },
    { key: 'B', name: 'Picked: B', say: 'Option B from the pick page (a style over the old build)', picked: true },
    { key: 'built', name: 'Built', say: 'The game as built: the two shared greys', css: '' }
];

const CASES = [
    { key: 'resting_vein', name: 'Resting vein', grey: 'rest' },
    { key: 'limping_hero', name: 'Limping hero', grey: 'rest' },
    { key: 'locked_star', name: 'Locked Hall star', grey: 'off' },
    { key: 'shop_row', name: 'Shop: can\'t afford', grey: 'off' },
    { key: 'demolish', name: 'Demolish: protected', grey: 'off' },
    { key: 'unmet_item', name: 'Unmet item (sword)', grey: 'off' },
    { key: 'far_place', name: 'Far map place', grey: 'off' }
];

const rectOf = (page, sel) => page.evaluate(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
/** A clip of size w x h centred on a rect's middle (whole pixels). */
const around = (r, w, h, dy = 0) => ({ x: Math.round(r.x + r.w / 2 - w / 2), y: Math.round(r.y + r.h / 2 - h / 2 + dy), w, h });
const away = async (page) => { await page.mouse('mouseMoved', 1900, 1070); await sleep(400); };

/** The hero panel closed if a banner or the knock-out opened it. */
async function closeHeroPanel(page) {
    for (let i = 0; i < 4; i++) {
        const r = await rectOf(page, '[data-hero-panel-close]');
        if (!r) break;
        await page.click(r.x + r.w / 2, r.y + r.h / 2);
        await sleep(700);
    }
}

const shots = {};   // case -> look -> b64
async function shootAllLooks(page, caseKey, clip) {
    shots[caseKey] = {};
    for (const look of LOOKS) {
        if (look.picked) {
            shots[caseKey][look.key] = readFileSync(path.join(PICKED, `greys_${caseKey}_B.png`)).toString('base64');
            continue;
        }
        await setLook(page, look.css);
        await sleep(350);
        const b = await grab(page, clip);
        shots[caseKey][look.key] = b;
        save(`greys_${caseKey}_${look.key}`, b);
    }
    await setLook(page, '');
}

const PAGE_ONLY = process.argv.includes('--page');
const { chrome, page } = await open(url);
const log = {};
try {
  if (PAGE_ONLY) {
    // Only the page again, from the saved shots.
    for (const c of CASES) {
        shots[c.key] = {};
        for (const look of LOOKS) shots[c.key][look.key] = readFileSync(look.picked ? path.join(PICKED, `greys_${c.key}_B.png`) : path.join(out, 'src', `greys_${c.key}_${look.key}.png`)).toString('base64');
    }
  } else {
    await newGame(page, url);

    // The scene: a copper vein out of charges (resting, its own art greyed), the hero sent to a
    // bush and knocked out on the way (limping home), then the game loop stopped so both hold.
    log.scene = await page.evaluate(`(async () => {
        const BS = Game.BoardState;
        const tokens = Object.values(Game.GameState.state.board.tokens);
        const veins = tokens.filter(t => t.typeId === 'token_copper_ore_vein').sort((a, b) => b.y - a.y);
        const vein = veins[0];
        const BE = await import('/src/systems/board/boardEvents.js');
        vein.usesRemaining = 0;
        Game.EventBus.publish(BE.BOARD_EVENTS.TOKEN_CHARGES_CHANGED, { instanceId: vein.id, delta: -3, remaining: 0, typeId: vein.typeId });
        const hero = Game.GameState.state.heroes[0];
        const bush = tokens.filter(t => t.typeId === 'token_redberry_bush').sort((a, b) => b.y - a.y)[0];
        const order = Game.Flags.orderToken(hero.id, bush);
        window.__gy = { vein: vein.id, veinOther: veins[1]?.id, hero: hero.id, bush: bush.id };
        return { vein: vein.id, order };
    })()`);
    await sleep(9000);
    log.knock = await page.evaluate(`(async () => (await import('/src/ui/dev/qaTools.js')).knockOutAHero())()`);
    await page.waitFor(`!!document.querySelector('[data-hero-limp="true"]')`, { timeoutMs: 10000 });
    await sleep(900);
    await page.evaluate('Game.GameLoop.stop(); true');
    await closeHeroPanel(page);
    await clearBanners(page);
    await closeHeroPanel(page);
    await away(page);

    // An unmet item: an Iron Sword (Melee 20) equipped while the hero is raised to Melee 20, then the
    // level put back to 1, so the slot shows the sword worn below its level, as the game draws it.
    log.unmet = await page.evaluate(`(async () => {
        const XP = await import('/src/utils/XPCurve.js');
        const E = await import('/src/systems/core/engineEvents.js');
        const h = Game.GameState.state.heroes[0];
        const old = JSON.stringify(h.skills.melee);
        Game.InventoryManager.addItem('item_mythril_pickaxe', 1);
        Game.EquipmentManager.equipItem(h.id, 'item_mythril_pickaxe');
        Game.InventoryManager.addItem('item_iron_sword', 1);
        h.skills.melee = { level: 20, xp: XP.xpForLevel(20) };
        const r = Game.EquipmentManager.equipItem(h.id, 'item_iron_sword');
        h.skills.melee = JSON.parse(old);
        Game.EventBus.publish(E.ENGINE_EVENTS.HEROES_UPDATED, { source: 'dev' });
        return r;
    })()`);
    await sleep(600);
    await closeHeroPanel(page);
    await clearBanners(page);
    await closeHeroPanel(page);
    await away(page);

    // 1. The mat: the resting vein, the limping hero.
    const tokRect = (id) => rectOf(page, `[data-token-id="${id}"]`);
    const veinR = await tokRect(log.scene.vein);
    const heroR = await rectOf(page, '[data-hero-limp="true"]');
    log.rects = { veinR, heroR };
    await shootAllLooks(page, 'resting_vein', around(veinR, 170, 150, 10));
    await shootAllLooks(page, 'limping_hero', around(heroR, 170, 150, -5));

    // 2. Demolish mode: the other copper vein (protected, as every Token is in a new game).
    const veinOtherR = await page.evaluate(`(() => { const e = document.querySelector('[data-token-id="' + window.__gy.veinOther + '"]'); const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    log.protectedCount = await page.evaluate(`(async () => { const M = await import('/src/ui/hooks/useMapMode.js'); M.setMapMode('demolish'); await new Promise(r => setTimeout(r, 800)); return document.querySelectorAll('[data-token-protected="true"]').length; })()`);
    await away(page);
    await shootAllLooks(page, 'demolish', around(veinOtherR, 170, 150, 10));
    await page.evaluate(`(async () => { const M = await import('/src/ui/hooks/useMapMode.js'); M.setMapMode(null); return true; })()`);
    await sleep(500);

    const orb = async (label) => {
        const r = await rectOf(page, `button[aria-label="${label}"]`);
        await page.click(r.x + r.w / 2, r.y + r.h / 2);
        await sleep(2500);
        await away(page);
    };

    // 3. The Guild Hall: a locked star (Far Horizons) beside an open one.
    await orb('Guild Hall');
    const starR = await page.evaluate(`(() => {
        const locked = [...document.querySelectorAll('.gi-star-img.gi-grey-off')].map(e => e.getBoundingClientRect())
            .filter(r => r.x > 150 && r.x < 1700 && r.y > 150 && r.y < 900 && r.width < 40);
        locked.sort((a, b) => Math.abs(a.x - 400) + Math.abs(a.y - 380) - (Math.abs(b.x - 400) + Math.abs(b.y - 380)));
        const r = locked[0]; return { x: r.x, y: r.y, w: r.width, h: r.height };
    })()`);
    await shootAllLooks(page, 'locked_star', around(starR, 170, 150, 22));
    await orb('Guild Hall');

    // 4. The Shop: the first row the guild can't afford.
    await orb('Shop');
    const shopR = await rectOf(page, '[data-shop-art].gi-grey-off');
    await shootAllLooks(page, 'shop_row', around(shopR, 170, 150, 10));
    await page.evaluate(`(() => { document.querySelector('button[aria-label="Close Shop"]')?.click(); return true; })()`);
    await sleep(1200);

    // 5. The hero panel: the sword worn below its level, beside the pickaxe (in colour).
    const barR = await page.evaluate(`(() => { const n = [...document.querySelectorAll('*')].find(e => e.childElementCount === 0 && e.textContent.trim().toUpperCase() === 'ULFRIC' && e.getBoundingClientRect().y > 950); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    const heroName = await page.evaluate('Game.GameState.state.heroes[0].name');
    log.heroName = heroName;
    const barR2 = barR || await page.evaluate(`(() => { const n = [...document.querySelectorAll('*')].find(e => e.childElementCount === 0 && e.textContent.trim().toUpperCase() === ${JSON.stringify(heroName.toUpperCase())} && e.getBoundingClientRect().y > 950); const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })()`);
    await page.click(barR2.x + barR2.w / 2, barR2.y + 50);
    await sleep(2000);
    await away(page);
    const unmetR = await rectOf(page, '[data-equip-unmet]');
    log.unmetR = unmetR;
    await shootAllLooks(page, 'unmet_item', around(unmetR, 170, 150, 0));
    await closeHeroPanel(page);

    // 6. The Atlas: a ring-2 place (far: black and white today) beside the lit ones.
    await orb('Atlas');
    const farR = await page.evaluate(`(() => {
        const t = [...document.querySelectorAll('[data-world-tile][data-world-look="grey"]')].map(e => e.getBoundingClientRect())
            .filter(r => r.x > 300 && r.x < 1300 && r.y > 100 && r.y < 900);
        t.sort((a, b) => Math.abs(a.x + a.width / 2 - 600) + Math.abs(a.y + a.height / 2 - 470) - (Math.abs(b.x + b.width / 2 - 600) + Math.abs(b.y + b.height / 2 - 470)));
        const r = t[0]; return { x: r.x, y: r.y, w: r.width, h: r.height };
    })()`);
    await shootAllLooks(page, 'far_place', around(farR, 170, 150, 0));
  }

    // ---- The page ----
    const COL_W = 192, PATCH_W = 170, PATCH_H = 150, ZOOM = 3, Z_W = 64, Z_H = 50;
    const LABEL_W = 230, TOP = 150, ROW_H = PATCH_H + Z_H * ZOOM + 46, GAP = 14;
    const width = LABEL_W + CASES.length * (COL_W + GAP) + 10;
    const height = TOP + LOOKS.length * (ROW_H + 18) + 70;
    const items = [];
    items.push({ kind: 'text', text: 'The two greys as built, beside the pick (option B)', x: 20, y: 16, size: 30, bold: true, colour: '#ffe9a8' });
    items.push({ kind: 'text', text: 'Lighter grey = resting or recovering (it comes back).   Darker grey = can\'t be used now.\nEach cell: the real game at real size, and under it the middle 3x bigger. The job area\'s grey is not part of this page.', x: 20, y: 56, size: 17, colour: '#d8d0c0' });
    CASES.forEach((c, i) => {
        const x = LABEL_W + i * (COL_W + GAP);
        items.push({ kind: 'text', text: c.name, x, y: TOP - 50, size: 16, bold: true });
        items.push({ kind: 'text', text: c.grey === 'rest' ? 'gets: resting grey' : 'gets: can\'t-use grey', x, y: TOP - 28, size: 14, colour: c.grey === 'rest' ? '#a7d8ff' : '#ffb3a7' });
    });
    LOOKS.forEach((look, r) => {
        const y = TOP + r * (ROW_H + 18);
        const isOpt = !!OPTIONS[look.key] || look.key === 'built';
        items.push({ kind: 'rect', x: 8, y: y - 8, w: width - 16, h: ROW_H + 6, colour: isOpt ? '#2a2219' : '#1d1813' });
        items.push({ kind: 'text', text: look.name, x: 20, y, size: isOpt ? 26 : 20, bold: true, colour: isOpt ? '#ffe9a8' : '#f5f0e6' });
        if (OPTIONS[look.key]) items.push({ kind: 'text', text: OPTIONS[look.key].short, x: 20, y: y + 34, size: 15, bold: true, colour: '#f5f0e6' });
        if (look.key === 'built') items.push({ kind: 'text', text: 'Warm rest, cold off', x: 20, y: y + 34, size: 15, bold: true, colour: '#f5f0e6' });
        const sayWords = look.say.split(' ');
        const lines = [];
        let line = '';
        for (const w of sayWords) { if ((line + ' ' + w).trim().length > 24) { lines.push(line.trim()); line = w; } else line += ' ' + w; }
        lines.push(line.trim());
        items.push({ kind: 'text', text: lines.join('\n'), x: 20, y: y + (isOpt || look.key === 'built' ? 64 : 32), size: 14, colour: '#cfc6b4' });
        CASES.forEach((c, i) => {
            const x = LABEL_W + i * (COL_W + GAP);
            const b64 = shots[c.key][look.key];
            items.push({ kind: 'img', b64, x: x + (COL_W - PATCH_W) / 2, y });
            items.push({ kind: 'img', b64, x, y: y + PATCH_H + 6, k: ZOOM, sx: (PATCH_W - Z_W) / 2, sy: (PATCH_H - Z_H) / 2, sw: Z_W, sh: Z_H });
        });
    });
    items.push({ kind: 'text', text: 'How each was reached: a new game; a copper vein run out of charges; the hero knocked out on the way to a bush and the game paused while they limp home; Demolish mode with no Construction hero (every Token protected);\nthe Guild Hall\'s Far Horizons star (locked); the Shop\'s first row the guild cannot pay for; an Iron Sword worn below its level (equipped at Melee 20, then the level put back); a ring-2 place in the Atlas.', x: 20, y: height - 56, size: 13, colour: '#9c9484' });
    const pageB64 = await drawPage(page, { width, height, items });
    saver(out)('greys_built', pageB64);
    console.log(JSON.stringify(log, null, 1));
    console.log('page', width, 'x', height);
} finally {
    await chrome.close();
}
