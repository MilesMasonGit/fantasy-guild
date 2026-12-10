// node pk_capture.mjs [url]
// Brief 1210 Q2 and Q3 (T-935, T-936, T-934) in the running game. A new guild; on its mat a
// Workbench, a Field and a shrine with nothing chosen (their icon Pick bubbles), the Workbench's
// bubble clicked (the card opens on its recipe list, the panel beside it), the station with the most
// recipes with a hero high enough to run many, a recipe with one output and one with several picked,
// a locked recipe picked, the drag marks over a Pick bubble, and loot hovered with its title.
// Writes the shots and pk_report.json beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5412/'] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { shots: {} };

const chrome = await launchChrome({ width: W, height: H });
try {
    const page = await chrome.newPage();
    await page.setViewport(W, H);
    await page.navigate(url);
    await page.waitFor('!!window.Game', { timeoutMs: 180000 });
    await sleep(2500);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'NEW GAME')?.click(); })()`);
    await sleep(2000);
    await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase().endsWith('BEGIN'))?.click(); })()`);
    await page.waitFor(`document.querySelectorAll('[data-token-id]').length > 0`, { timeoutMs: 90000 });
    await sleep(3000);
    for (let i = 0; i < 3; i++) {
        await page.evaluate(`(() => { [...document.querySelectorAll('button')].find(b => b.textContent.trim().toUpperCase() === 'CLOSE')?.click(); })()`);
        await sleep(500);
    }

    const mods = `const B = await import('/src/systems/board/BoardState.js');
        const P = await import('/src/systems/board/Placement.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const S = await import('/src/systems/board/SpriteLayer.js');
        const SR = await import('/src/systems/board/StationRecipe.js');
        const RL = await import('/src/systems/board/RecipeList.js');
        const TC = await import('/src/config/registries/tokenConstants.js');
        const G = (await import('/src/state/GameState.js')).GameState;`;

    report.scene = await page.evaluate(`(async () => {
        ${mods}
        const list = [...B.tokens()];
        const hall = list.find(t => t.typeId === 'token_guild_hall') || list[0];
        const all = Object.values(R.getAllTokenTypes());
        const spots = [];
        for (let r = 260; r <= 760; r += 100) for (let a = 9; a <= 15; a++) spots.push([Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.62)]);
        const free = (typeId) => {
            const inst = B.createTokenInstance(typeId, R.tokenStartingUses(typeId));
            for (const [dx, dy] of spots) { const r = P.placeTokenAt(inst, { x: hall.x + dx, y: hall.y + dy }); if (r.success) return inst; }
            return null;
        };
        const pool = (d) => SR.poolFor(d);
        const faith = (d) => pool(d).some(r => r.skill === 'faith');
        const plain = (d) => !d.foundation && !d.isHideout && pool(d).length && !faith(d) && !TC.fieldOf(d);
        const bench = all.find(d => plain(d) && d.id.includes('workbench')) || all.find(plain);
        const field = all.find(d => TC.fieldOf(d) && pool(d).length);
        const shrine = all.find(faith);
        // The station with the most recipes, for the long list.
        const many = all.filter(d => plain(d) && d.id !== bench?.id).sort((a, b) => pool(b).length - pool(a).length)[0];
        const outsOf = (r) => (r.outputs || []).filter(o => (o.itemId || o.tokenId) && !o.currency).length;
        const multi = all.find(d => plain(d) && d.id !== bench?.id && pool(d).some(r => outsOf(r) > 1));
        const multiRecipe = multi ? pool(multi).find(r => outsOf(r) > 1) : null;
        const out = { multiType: multi?.id, multiRecipe: multiRecipe?.id, multiSkill: multi ? RL.listSkillOf(multi) : null, multiLevel: multiRecipe ? SR.recipeLevel(multiRecipe) : null, hall: hall.id, benchType: bench?.id, fieldType: field?.id, shrineType: shrine?.id, manyType: many?.id, manyCount: many ? pool(many).length : 0 };
        out.bench = bench && free(bench.id)?.id;
        out.field = field && free(field.id)?.id;
        out.shrine = shrine && free(shrine.id)?.id;
        out.many = many && free(many.id)?.id;
        out.multi = multi && multi.id !== many?.id ? free(multi.id)?.id : (multi ? out.many : null);
        // A hero high enough in the long list's skill to run most of it, so a few stay locked above.
        const skill = many ? RL.listSkillOf(many) : null;
        const levels = many ? pool(many).map(r => SR.recipeLevel(r)).sort((a, b) => a - b) : [];
        const hero = G.state.heroes[0];
        out.skill = skill;
        if (hero && skill) {
            const lvl = levels[Math.max(0, levels.length - 4)] || 1;
            hero.skills = { ...hero.skills, [skill]: { ...(hero.skills?.[skill] || {}), level: lvl, xp: 0 } };
            out.heroLevel = lvl;
        }
        // A second hero who can run the several-output recipe.
        const h2 = G.state.heroes[1] || hero;
        if (h2 && out.multiSkill) h2.skills = { ...h2.skills, [out.multiSkill]: { ...(h2.skills?.[out.multiSkill] || {}), level: Math.max(out.multiLevel || 1, h2.skills?.[out.multiSkill]?.level || 0), xp: 0 } };
        out.ok = !!(out.bench && out.field && out.shrine && out.many);
        return out;
    })()`);
    console.log('scene', JSON.stringify(report.scene));
    if (!report.scene?.ok) throw new Error('scene not set');
    const { bench, field, shrine, many, hall } = report.scene;
    await sleep(2500);

    const mouse = (x, y) => page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, pointerType: 'mouse' });
    const click = async (x, y) => {
        await mouse(x, y);
        await sleep(80);
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
        await sleep(500);
    };
    const box = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
    const tokenBox = async (id) => (await box(`[data-token-art][data-token-id="${id}"]`)) || box(`[data-token-id="${id}"]`);
    const centre = (b) => ({ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) });
    const tokenPoint = async (id) => {
        const b = await tokenBox(id);
        return page.evaluate(`(() => {
            const b = ${JSON.stringify(b)};
            for (const fy of [0.5, 0.6, 0.7, 0.4, 0.8]) for (const fx of [0.5, 0.65, 0.35, 0.75, 0.25]) {
                const x = Math.round(b.x + b.width * fx), y = Math.round(b.y + b.height * fy);
                if (document.elementFromPoint(x, y)?.closest('[data-token-hit]')?.getAttribute('data-token-hit') === '${id}') return { x, y };
            }
            return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height * 0.6) };
        })()`);
    };
    const rightClick = async (id) => {
        const p = await tokenPoint(id);
        await mouse(p.x, p.y);
        await sleep(80);
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', ...p, button: 'right', clickCount: 1 });
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...p, button: 'right', clickCount: 1 });
        await sleep(900);
    };
    const away = async () => { await mouse(W - 30, Math.round(H * 0.55)); await sleep(800); };
    const shot = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots[name] = c;
        console.log('shot', name);
    };
    const around = async (b, name, w = 360, h = 300) => {
        await shot({ x: b.x + b.width / 2 - w / 2, y: b.y + b.height / 2 - h / 2 - 50, width: w, height: h }, name);
    };
    const cardShot = async (name) => {
        const b = await box('[data-token-card-popup]');
        if (!b) { report[name] = 'no card'; return; }
        await shot({ x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 }, name);
        report[name] = await page.evaluate(`(() => {
            const card = document.querySelector('[data-token-card]');
            const panel = card?.querySelector('[data-recipe-panel]');
            return {
                view: card?.dataset.cardView, width: card?.offsetWidth,
                rows: [...(card?.querySelectorAll('[data-recipe-row]') || [])].map(r => r.textContent).slice(0, 40),
                panel: panel ? { id: panel.dataset.recipePanel, locked: !!panel.dataset.recipePanelLocked, text: panel.textContent } : null,
                arrows: card ? card.querySelectorAll('[data-recipe-column] [data-scroll-arrow]').length : 0
            };
        })()`);
    };
    const closeCard = async () => {
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(300);
        await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await page.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        await sleep(500);
    };

    await away();
    await shot({ x: 0, y: 0, width: W, height: H }, 'scene_full');

    // 1. The icon Pick bubbles at rest.
    report.picks = {};
    for (const [what, id] of [['workbench', bench], ['field', field], ['shrine', shrine]]) {
        await around(await tokenBox(id), `pick_${what}`);
        report.picks[what] = await page.evaluate(`(() => { const p = document.querySelector('[data-token-speech="${id}"] [data-pick]'); return p ? { skill: p.dataset.pick, text: p.textContent, img: !!p.querySelector('img'), label: p.getAttribute('aria-label') } : null; })()`);
    }

    // 2. The Workbench's bubble clicked: the card opens on its recipe list.
    const pb = await box(`[data-token-speech="${bench}"] [data-pick]`);
    await click(centre(pb).x, centre(pb).y);
    await sleep(700);
    await cardShot('card_from_bubble');
    await shot({ x: 0, y: 0, width: W, height: H }, 'card_from_bubble_full');
    // Pick the second row: the panel follows.
    const rows = await page.evaluate(`[...document.querySelectorAll('[data-token-card] [data-recipe-row]')].map(r => r.dataset.recipeRow)`);
    if (rows.length > 1) {
        await click(...Object.values(centre(await box(`[data-recipe-row="${rows[1]}"]`))));
        await sleep(400);
        await cardShot('card_second_row_picked');
    }
    await closeCard();
    await away();

    // 3. The station with many recipes: its card on the list, a one-output, a several-output and a locked recipe.
    await page.evaluate(`(async () => { const { requestRecipeList } = await import('/src/ui/components/board/recipeFlip.js'); requestRecipeList('${many}'); })()`);
    await rightClick(many);
    await cardShot('many_list');
    const kinds = await page.evaluate(`(async () => {
        const SR = await import('/src/systems/board/StationRecipe.js');
        const R = await import('/src/config/registries/tokenRegistry.js');
        const def = R.getTokenType('${report.scene.manyType}');
        const rows = [...document.querySelectorAll('[data-token-card] [data-recipe-row]')];
        const ids = rows.filter(r => !r.dataset.recipeLocked).map(r => r.dataset.recipeRow);
        const locked = rows.filter(r => r.dataset.recipeLocked).map(r => r.dataset.recipeRow);
        const outs = (id) => (SR.poolFor(def).find(r => r.id === id)?.outputs || []).filter(o => (o.itemId || o.tokenId) && !o.currency).length;
        return { single: ids.find(id => outs(id) === 1) || null, locked: locked[0] || null };
    })()`);
    report.kinds = kinds;
    const pickAndShoot = async (id, name) => {
        await page.evaluate(`document.querySelector('[data-recipe-row="${id}"]')?.scrollIntoView({ block: 'center' })`);
        await sleep(300);
        await click(...Object.values(centre(await box(`[data-recipe-row="${id}"]`))));
        await sleep(400);
        await mouse(W - 30, 40);
        await sleep(300);
        await cardShot(name);
    };
    for (const [what, id] of [['single_output', kinds.single], ['locked_recipe', kinds.locked]]) {
        if (!id) { report[`many_${what}`] = 'none in this station'; continue; }
        await pickAndShoot(id, `many_${what}`);
    }
    // The arrows: scroll the list down one press.
    const arrow = await box('[data-token-card] [data-recipe-column] [data-scroll-arrow="down"]');
    report.listArrows = !!arrow;
    if (arrow) {
        await click(centre(arrow).x, centre(arrow).y);
        await sleep(500);
        await mouse(W - 30, 40);
        await cardShot('many_scrolled');
    }
    await closeCard();
    await away();
    // A recipe with several outputs, in its own station's card.
    const { multi, multiRecipe } = report.scene;
    if (multi && multiRecipe) {
        await page.evaluate(`(async () => { const { requestRecipeList } = await import('/src/ui/components/board/recipeFlip.js'); requestRecipeList('${multi}'); })()`);
        const xb = await tokenBox(multi);
        await rightClick(multi);
        report.multiCard = await page.evaluate(`(() => { const c = document.querySelector('[data-token-card]'); return c ? { view: c.dataset.cardView, rows: [...c.querySelectorAll('[data-recipe-row]')].map(r => r.dataset.recipeRow) } : null; })()`);
        report.multiBox = xb;
        if (report.multiCard?.rows?.includes(multiRecipe)) await pickAndShoot(multiRecipe, 'several_outputs');
        else await shot({ x: xb.x - 300, y: xb.y - 400, width: 800, height: 700 }, 'several_outputs_debug');
    }
    await closeCard();
    await away();

    // 4. Drag marks over a Token wearing its icon Pick bubble stand above it.
    await sleep(1500);
    const heroEl = await box('[data-board-hero]');
    const sb = await tokenBox(bench);
    if (heroEl && sb) {
        const hx = Math.round(heroEl.x + heroEl.width / 2), hy = Math.round(heroEl.y + heroEl.height * 0.6);
        const tx = Math.round(sb.x + sb.width / 2), ty = Math.round(sb.y + sb.height * 0.55);
        await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: hx, y: hy, button: 'none' });
        await sleep(100);
        await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: hx, y: hy, button: 'left', clickCount: 1 });
        for (let i = 1; i <= 20; i++) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(hx + (tx - hx) * i / 20), y: Math.round(hy + (ty - hy) * i / 20), button: 'left', buttons: 1 });
            await sleep(40);
        }
        await sleep(900);
        report.drag = await page.evaluate(`(() => {
            const s = document.querySelector('[data-token-speech="${bench}"]')?.getBoundingClientRect();
            const m = document.querySelector('[data-order-aim="${bench}"] > div')?.getBoundingClientRect();
            return { marksBottom: m ? m.bottom : null, speechTop: s ? s.top : null, clear: !!(m && s && m.bottom <= s.top) };
        })()`);
        await around(sb, 'drag_marks_over_pick', 380, 360);
        for (let i = 19; i >= 0; i--) {
            await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(hx + (tx - hx) * i / 20), y: Math.round(hy + (ty - hy) * i / 20), button: 'left', buttons: 1 });
            await sleep(15);
        }
        await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: hx, y: hy, button: 'left', clickCount: 1 });
    }
    await away();

    // 5. Loot hovered: its small plain title above it after the hover moment.
    const lootId = await page.evaluate(`(async () => {
        ${mods}
        const hall = B.getTokenById('${hall}');
        const toks = B.tokens();
        let at = null;
        for (let r = 200; r <= 700 && !at; r += 60) for (let a = 0; a < 16 && !at; a++) {
            const p = { x: hall.x + Math.round(Math.cos(a / 16 * 2 * Math.PI) * r), y: hall.y - Math.abs(Math.round(Math.sin(a / 16 * 2 * Math.PI) * r * 0.5)) };
            if (toks.every(t => Math.hypot(t.x - p.x, t.y - p.y) > 150)) at = p;
        }
        return S.addSprite('item', 'item_copper_ore', 3, { centre: at || { x: hall.x + 260, y: hall.y + 40 } })?.id ?? null;
    })()`);
    await sleep(2500);
    const lb = await box(`[data-loot-id="${lootId}"]`);
    if (lb) {
        await mouse(centre(lb).x, centre(lb).y);
        await sleep(1000);
        await around(lb, 'loot_title', 260, 200);
        report.lootTitle = await page.evaluate(`(() => {
            const n = document.querySelector('[data-loot-id="${lootId}"] [data-loot-name]');
            if (!n) return null;
            const cs = getComputedStyle(n);
            const r = n.getBoundingClientRect();
            const pile = document.querySelector('[data-loot-id="${lootId}"]').getBoundingClientRect();
            return { text: n.textContent, fontSize: cs.fontSize, color: cs.color, shadow: cs.textShadow.slice(0, 60), above: r.bottom <= pile.top + 1 };
        })()`);
        report.tokenNameFont = await page.evaluate(`(() => { const s = document.createElement('span'); s.className = 'ui-text-name'; document.body.appendChild(s); const f = getComputedStyle(s).fontSize; s.remove(); return f; })()`);
    }
    await away();
    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    await page.close();
} finally {
    writeFileSync(path.join(here, 'pk_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
