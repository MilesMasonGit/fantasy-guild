// node hz_capture.mjs [url] [only]
// Brief 1200 H1 and H2 (T-937, T-938, T-940) in the running game: hero banners rising from the
// hero bar over their hero (middle, both ends nudged in, two at once), the guild and event banners
// at the top centre, a frame strip of a rise and a sink, the level-up bubble (single and stacked,
// opened) and each unlock banner. Writes the shots and hz_report.json beside this file.
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchChrome, sleep } from '../../../../bench/browser/cdp.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [url = 'http://localhost:5413/', only = ''] = process.argv.slice(2);
const W = 1920;
const H = 1080;
const report = { shots: {}, read: {} };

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

    const mods = `const BN = await import('/src/systems/notifications/banners.js');
        const HM = await import('/src/systems/hero/HeroManager.js');
        const G = (await import('/src/state/GameState.js')).GameState;
        const Game = window.Game;`;
    const pub = (expr) => page.evaluate(`(async () => { ${mods} ${expr} })()`);

    report.scene = await pub(`
        if (G.progress) G.progress.rosterLimit = Math.max(7, G.progress.rosterLimit || 0);
        while (G.heroes.length < 7) { if (!HM.createHero({}, true)) break; }
        const EB = await import('/src/systems/core/EventBus.js');
        const EE = await import('/src/systems/core/engineEvents.js');
        EB.EventBus.publish(EE.ENGINE_EVENTS.HEROES_UPDATED, { source: 'qa' });
        await new Promise(r => setTimeout(r, 1500));
        return { heroes: G.heroes.map(h => ({ id: h.id, name: h.name })) };
    `);
    console.log('scene', JSON.stringify(report.scene));
    const heroes = report.scene.heroes;
    await sleep(1500);

    const shot = async (clip, name) => {
        const c = { x: Math.max(0, Math.round(clip.x)), y: Math.max(0, Math.round(clip.y)), width: Math.round(clip.width), height: Math.round(clip.height), scale: 1 };
        const d = await page.send('Page.captureScreenshot', { format: 'png', clip: c });
        writeFileSync(path.join(here, `${name}.png`), Buffer.from(d.data, 'base64'));
        report.shots[name] = c;
        console.log('shot', name);
    };
    const full = (name) => shot({ x: 0, y: 0, width: W, height: H }, name);
    const lower = (name) => shot({ x: 0, y: H - 560, width: W, height: 560 }, name);
    const away = async () => { await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: W / 2, y: 300, button: 'none' }); await sleep(200); };
    const read = () => page.evaluate(`(() => ({
        columns: [...document.querySelectorAll('[data-hero-banners]')].map(e => { const r = e.getBoundingClientRect(); return { hero: e.getAttribute('data-hero-banners'), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), banners: [...e.querySelectorAll('[data-banner]')].map(b => b.getAttribute('data-banner') + ':' + b.textContent.trim()) }; }),
        slots: [...document.querySelectorAll('[data-dock-hero]')].map(e => { const r = e.getBoundingClientRect(); return { hero: e.getAttribute('data-dock-hero'), centre: Math.round(r.left + r.width / 2) }; }),
        top: [...document.querySelectorAll('[data-banners="top"] [data-banner]')].map(b => { const r = b.getBoundingClientRect(); return { kind: b.getAttribute('data-banner'), left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), text: b.textContent.trim() }; }),
        bubbles: [...document.querySelectorAll('[data-bar-bubble]')].map(b => ({ hero: b.closest('[data-dock-hero]')?.getAttribute('data-dock-hero'), text: b.textContent.trim(), open: b.getAttribute('data-bar-bubble-open'), glass: !!b.querySelector('[data-bar-bubble-glass]') }))
    }))()`);
    const face = "{ kind: 'src', src: '/' + String((await import('/src/utils/AssetManager.js')).resolveSpritePath('hn_recruit_por') || '').replace(/^\\//, '') }";
    const knock = (heroId, name) => pub(`return BN.push({ kind: 'knockout', parts: { heroes: [${JSON.stringify(name)}], lost: ['Copper Ore'] }, sprite: ${face}, subjects: [{ type: 'hero', id: ${JSON.stringify(heroId)} }] });`);
    const reset = async () => { await pub(`BN.reset();`); await sleep(500); };

    if (!only || only === 'h1') {
        const mid = heroes[3];
        await knock(mid.id, mid.name);
        await sleep(700);
        report.read.middle = await read();
        await lower('h1_1_middle_hero');
        await reset();

        await knock(heroes[2].id, heroes[2].name);
        await pub(`BN.push({ kind: 'hero', parts: { heroes: [${JSON.stringify(heroes[3].name)}] }, subjects: [{ type: 'hero', id: ${JSON.stringify(heroes[3].id)} }] });`);
        await sleep(700);
        report.read.two = await read();
        await lower('h1_3_two_heroes_at_once');
        await reset();

        await pub(`BN.push({ kind: 'settled', parts: { places: ['Mossy Hollow'] }, sprite: null });
            BN.push({ kind: 'event', groupKey: 'event:x', parts: { name: 'Wandering Merchant', kind: 'node', leavesMs: 600000 }, sprite: null, subjects: [] });`);
        await sleep(700);
        report.read.top = await read();
        await shot({ x: 0, y: 0, width: W, height: 360 }, 'h1_4_guild_and_event_top_centre');
        await sleep(5500);
        report.read.topAfter = await read();
        await shot({ x: 0, y: 0, width: W, height: 360 }, 'h1_5_top_centre_after_6s_gone');
        await reset();

        // A frame strip: the rise, then the sink.
        await knock(heroes[3].id, heroes[3].name);
        for (const ms of [40, 120, 200, 320, 500]) {
            await sleep(ms === 40 ? 40 : 80);
            await shot({ x: 560, y: H - 520, width: 800, height: 520 }, `h1_6_rise_${String(ms).padStart(3, '0')}`);
        }
        await sleep(4500);
        await page.waitFor(`!document.querySelector('[data-hero-banners] [data-banner]') || !!document.querySelector('[data-banner-leaving]')`, { timeoutMs: 3000, intervalMs: 10 });
        for (const ms of [0, 80, 160, 240]) {
            await shot({ x: 560, y: H - 520, width: 800, height: 520 }, `h1_7_sink_${String(ms).padStart(3, '0')}`);
            await sleep(60);
        }
        await sleep(500);
        report.read.sunk = await read();
        await reset();
    }


    if (!only || only === 'h2' || only === 'h1' || only === 'ends') {
        // Both ends nudged: a window narrow enough that the bar reaches the screen's sides.
        await page.setViewport(1100, 800);
        await sleep(1200);
        report.read.knockIds = [await knock(heroes[0].id, heroes[0].name), await knock(heroes[6].id, heroes[6].name)];
        await sleep(800);
        report.read.endsNarrow = await read();
        report.read.endsStore = await pub(`return BN.getAll().map(b => [b.kind, b.heroId, b.up]);`);
        report.read.endsDom = await page.evaluate(`(() => { const l = document.querySelector('[data-hero-banner-layer]'); return { layer: !!l, html: l ? l.outerHTML.slice(0, 600) : null, err: [...document.querySelectorAll('[data-error-corner]')].map(e => e.textContent.slice(0, 200)) }; })()`);
        await shot({ x: 0, y: 300, width: 1100, height: 500 }, 'h1_2_both_ends_nudged');
        await reset();
        await page.setViewport(W, H);
        await sleep(1500);
    }

    if (!only || only === 'h2') {
        const box = (sel) => page.evaluate(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; })()`);
        const clickOn = async (sel) => { const b = await box(sel); if (!b) throw new Error('no ' + sel); await page.click(Math.round(b.x + b.width / 2), Math.round(b.y + b.height / 2)); await sleep(400); };
        const hero = heroes[3];
        // A level-up of one hero that unlocks a recipe, a task and gear: the lowest such level of any skill.
        report.read.levelUp = await pub(`
            const SK = await import('/src/systems/hero/SkillSystem.js');
            const XP = await import('/src/utils/XPCurve.js');
            const LU = await import('/src/ui/components/dock/levelUnlocks.js');
            const h = G.heroes.find(x => x.id === ${JSON.stringify(hero.id)});
            let best = null;
            for (const [skill, s] of Object.entries(h.skills || {})) {
                for (let to = s.level + 1; to <= 99; to++) {
                    const u = LU.levelUpUnlockRows(h.id, skill, s.level, to);
                    const kinds = (u.recipes.length > 0) + (u.tokens.length > 0) + (u.gear.length > 0);
                    const n = u.recipes.length + u.tokens.length + u.gear.length;
                    if (!kinds || n > 6) continue;
                    if (!best || kinds > best.kinds || (kinds === best.kinds && to - s.level < best.to - best.from)) best = { skill, from: s.level, to, kinds, n };
                    if (kinds === 3) break;
                }
            }
            if (!best) return { ok: false };
            SK.addXP(h.id, best.skill, XP.xpForLevel(best.to) - h.skills[best.skill].xp);
            return { ok: true, ...best };
        `);
        console.log('levelUp', JSON.stringify(report.read.levelUp));
        await sleep(900);
        report.read.unlocks = await read();
        await lower('h2_1_unlock_banners_risen');
        await sleep(6000);
        await shot({ x: 760, y: H - 380, width: 600, height: 380 }, 'h2_2_bubble_single');
        report.read.single = await read();

        // A second skill: the bubble stacks.
        report.read.second = await pub(`
            const SK = await import('/src/systems/hero/SkillSystem.js');
            const XP = await import('/src/utils/XPCurve.js');
            const h = G.heroes.find(x => x.id === ${JSON.stringify(hero.id)});
            const skill = Object.keys(h.skills).find(k => k !== ${JSON.stringify(report.read.levelUp?.skill || '')});
            const to = h.skills[skill].level + 3;
            SK.addXP(h.id, skill, XP.xpForLevel(to) - h.skills[skill].xp);
            return { skill, to };
        `);
        await sleep(6500);
        await shot({ x: 760, y: H - 380, width: 600, height: 380 }, 'h2_3_bubble_stacked');
        report.read.stacked = await read();

        // The glass: banners back up, then cleared.
        await clickOn(`[data-bar-bubbles="${hero.id}"] [data-bar-bubble]`);
        await sleep(700);
        report.read.opened = await read();
        await lower('h2_4_glass_brings_them_back');
        for (const kind of ['unlockRecipe', 'unlockTask', 'unlockGear']) {
            const b = await box(`[data-hero-banners] [data-banner="${kind}"]`);
            if (b) await shot({ x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 }, `h2_6_${kind}`);
        }
        await clickOn(`[data-bar-bubbles="${hero.id}"] [data-bar-bubble]`);
        await sleep(800);
        report.read.cleared = await read();
        await lower('h2_5_second_click_clears');

        // Gear: the lowest level of any skill that unlocks an item to equip, on another hero.
        report.read.gearLevel = await pub(`
            const SK = await import('/src/systems/hero/SkillSystem.js');
            const XP = await import('/src/utils/XPCurve.js');
            const LU = await import('/src/ui/components/dock/levelUnlocks.js');
            const h = G.heroes.find(x => x.id === ${JSON.stringify(heroes[5].id)});
            let best = null;
            for (const [skill, s] of Object.entries(h.skills || {})) {
                for (let to = s.level + 1; to <= 99; to++) {
                    const u = LU.levelUpUnlockRows(h.id, skill, to - 1, to);
                    if (u.gear.length) { if (!best || to < best.to) best = { skill, from: to - 1, to, n: u.recipes.length + u.tokens.length + u.gear.length }; break; }
                }
            }
            if (!best) return { ok: false };
            h.skills[best.skill].level = best.from; h.skills[best.skill].xp = XP.xpForLevel(best.from);
            SK.addXP(h.id, best.skill, XP.xpForLevel(best.to) - h.skills[best.skill].xp);
            return { ok: true, ...best };
        `);
        console.log('gear', JSON.stringify(report.read.gearLevel));
        await sleep(900);
        report.read.gear = await read();
        {
            const b = await box(`[data-hero-banners] [data-banner="unlockGear"]`);
            if (b) await shot({ x: b.x - 8, y: b.y - 8, width: b.width + 16, height: b.height + 16 }, 'h2_6_unlockGear');
        }
        await lower('h2_8_gear_level_up');
        await reset();

        // A real lost fight (the QA panel's Knock out a hero).
        report.read.ko = await pub(`const Q = await import('/src/ui/dev/qaTools.js'); return Q.knockOutAHero();`);
        await sleep(800);
        report.read.koRead = await read();
        await lower('h2_7_lost_fight_rises_from_its_hero');
    }

    if (page.consoleErrors?.length) report.consoleErrors = page.consoleErrors.slice(0, 20);
    await page.close();
} finally {
    writeFileSync(path.join(here, 'hz_report.json'), JSON.stringify(report, null, 1));
    await chrome.close();
}
