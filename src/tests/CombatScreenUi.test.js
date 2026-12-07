// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GameState } from '../state/GameState.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { CombatKit } from './fixtures/CombatKit.jsx';
import { KIT_CURRENT, KIT_LAST, kitPanelView } from './fixtures/combatKit.js';
import { FightPanelView, EnemyInspectPanel } from '../ui/components/combat/FightPanel.jsx';
import { buildFloat } from '../ui/components/board/fx/fightFloats.js';
import { MOMENT, statusIcon } from '../ui/components/combat/fightWatch.js';
import { enemyInspectView } from '../ui/components/combat/fightView.js';
import { plateUnit } from '../ui/components/board/matMarks.js';
import { MAT_BAR, CHIP, CHIP_PX, fightBarShift, fightButtonPlace } from '../ui/components/board/healthBar.js';
import { panelPlace } from '../ui/components/combat/FightPanelPopup.jsx';
import { t } from '../i18n/index.js';
import { lengthText } from '../utils/Formatters.js';

/**
 * The combat screen's pieces drawn (brief 220, C6b; owner's picks 2026-10-24/25): the floats' look,
 * the fight panel (the versus card, the log closed until asked for, This fight / Last fight), the
 * window on an enemy at rest, the fight button's place between the two bars, the panel's
 * place beside it, and the style sheet's entry drawn by the real components.
 */

const HERE = path.dirname(fileURLToPath(import.meta.url));
const q = (root, sel) => root.querySelector(sel);
const text = (el) => el?.textContent.replace(/\s+/g, ' ').trim();
/** An element's words as read: each leaf's text, joined by a space. */
const words = (el) => [...el.querySelectorAll('*')].filter(n => !n.children.length).map(n => n.textContent.trim()).filter(Boolean).join(' ');

afterEach(() => cleanup());

describe('floats: what each says and its colour', () => {
    const float = (m) => buildFloat({ heroId: 'h', instanceId: 'e', ...m });

    it('a hit: white on the enemy, red on the hero, the number alone', () => {
        const onEnemy = float({ kind: MOMENT.HIT, on: 'enemy', amount: 4 });
        expect(onEnemy.className).toContain('gi-pop-white');
        expect(onEnemy.textContent).toBe('4');
        const onHero = float({ kind: MOMENT.HIT, on: 'hero', amount: 1 });
        expect(onHero.className).toContain('gi-pop-red');
        expect(onHero.className).not.toContain('gi-pop-white');
    });

    it('a crit: a gold "Crit!" over a big number, in the side\'s colour', () => {
        const el = float({ kind: MOMENT.CRIT, on: 'enemy', amount: 8 });
        expect(el.className).toContain('gi-fight-float-crit');
        expect(q(el, '.gi-ff-crit-word').textContent).toBe(t('fight.float.crit'));
        expect(q(el, '.gi-ff-crit-number').textContent).toBe('8');
        expect(float({ kind: MOMENT.CRIT, on: 'hero', amount: 4 }).className).toContain('gi-pop-red');
    });

    it('a miss says Miss; a heal is green with its plus', () => {
        expect(float({ kind: MOMENT.MISS, on: 'hero', amount: null }).textContent).toBe('Miss');
        const heal = float({ kind: MOMENT.HEAL, on: 'hero', amount: 5 });
        expect(heal.className).toContain('gi-pop-green');
        expect(heal.textContent).toBe('+5');
    });

    it('⭐ venom and burn ticks are red with a drop or a flame (no colour of their own)', () => {
        const poison = float({ kind: MOMENT.TICK, on: 'hero', amount: 2, statusId: 'effect_venom' });
        expect(poison.className).toContain('gi-pop-red');
        expect(q(poison, '[data-glyph="drop"]')).not.toBeNull();
        expect(poison.textContent).toBe('2');
        const burn = float({ kind: MOMENT.TICK, on: 'enemy', amount: 1, statusId: 'effect_burn' });
        expect(burn.className).toContain('gi-pop-red');
        expect(q(burn, '[data-glyph="flame"]')).not.toBeNull();
        expect(statusIcon('qa_fx_burn')).toBe('flame');
        expect(statusIcon('effect_venom')).toBe('drop');
        // Sunder wears a cracked shield, Thorns a thorn.
        expect(statusIcon('effect_sunder')).toBe('sunder');
        expect(statusIcon('effect_thorns_status')).toBe('thorn');
    });

    it('a Thorns prick is red with a thorn, on either side (its own tone, the kit\'s red)', () => {
        for (const on of ['hero', 'enemy']) {
            const el = float({ kind: MOMENT.THORNS, on, amount: 3, tone: 'thorns' });
            expect(el.className).toContain('gi-pop-red');
            expect(el.getAttribute('data-fight-float-tone')).toBe('thorns');
            expect(q(el, '[data-glyph="thorn"]')).not.toBeNull();
            expect(el.textContent).toBe('3');
        }
    });

    it('⭐ fewer floats on the mat: a hit is its number alone, no type glyph, Weak! or Resisted; a move alone does not float', () => {
        const plain = float({ kind: MOMENT.HIT, on: 'enemy', amount: 2, types: ['slash'], verdict: 'weak' });
        expect(plain.querySelector('[data-fight-float-type], .gi-ff-weak-word, .gi-ff-resisted-word, img')).toBeNull();
        expect(plain.textContent).toBe('2');
        const resisted = float({ kind: MOMENT.CRIT, on: 'hero', amount: 0, types: ['crush'], verdict: 'resisted', move: 'Peck' });
        expect(q(resisted, '.gi-ff-crit-word').textContent).toBe(t('fight.float.crit'));
        expect(q(resisted, '.gi-ff-crit-number').textContent).toBe('0');
        expect(resisted.querySelector('.gi-ff-resisted-word, .gi-ff-move-word')).toBeNull();
        expect(resisted.className).toContain('gi-pop-red');
        expect(float({ kind: MOMENT.MOVE, on: 'enemy', amount: null, move: 'Flutter' })).toBeNull();
    });

    it('a miss is in its side\'s colour: white on the enemy, red on the hero', () => {
        expect(float({ kind: MOMENT.MISS, on: 'enemy', amount: null }).className).toContain('gi-pop-white');
        expect(float({ kind: MOMENT.MISS, on: 'hero', amount: null }).className).toContain('gi-pop-red');
    });

    it('starts hidden: it shows only while it rises', () => {
        expect(float({ kind: MOMENT.HIT, on: 'enemy', amount: 3 }).style.visibility).toBe('hidden');
    });
});

describe('the fight panel', () => {
    const kit = () => render(React.createElement(CombatKit)).container;
    const panels = (root) => root.querySelectorAll('[data-fight-panel]');

    // The fight window's stat block (owner, 2026-11-05: picture B's shared column): one row a stat,
    // its icon in the middle, the hero's value on the left and the enemy's on the right.
    it('⭐ the stat block reads across: one row a stat, its icon in a shared middle column, hero left, enemy right', () => {
        const panel = panels(kit())[0];
        const card = q(panel, '[data-fight-card]');
        const rows = [...card.children];
        expect(rows.map(r => r.getAttribute('data-fight-stat'))).toEqual(['style', 'hit', 'attackEvery', 'resists']);
        for (const row of rows) {
            // Three cells in one grid row: the hero's value, the icon, the enemy's value.
            expect(row.className).toContain('grid-cols-[1fr_20px_1fr]');
            expect([...row.children].map(c => c.getAttribute('data-fight-side') || (c.hasAttribute('data-fight-row-icon') ? 'icon' : null)))
                .toEqual(['hero', 'icon', 'enemy']);
            expect(row.children[1].querySelector('img')).not.toBeNull();
        }
        expect(q(card, '[data-fight-row-icon="style"] [data-glyph="fight"]')).not.toBeNull();
        expect(q(card, '[data-fight-row-icon="hit"] [data-glyph="hit"]')).not.toBeNull();
        expect(q(card, '[data-fight-row-icon="attackEvery"] [data-glyph="clock"]')).not.toBeNull();
        expect(q(card, '[data-fight-row-icon="resists"] [data-glyph="shield"]')).not.toBeNull();
        // No captions: the icon names the row.
        expect(card.textContent).not.toMatch(/Hit|Attacks|Resist|Melee/);
    });

    it('the style row: both sides show their own combat style’s icon by a plain level, the same style or not', () => {
        const draw = (view) => render(React.createElement(FightPanelView, {
            view, fights: { current: KIT_CURRENT, last: null }, onClose: () => {},
            logOpen: false, onToggleLog: () => {}, tab: 'current', onTab: () => {}
        })).container;
        const styleIcons = (root, side) => [...root.querySelectorAll(`[data-fight-stat="style"] [data-fight-side="${side}"] img`)];
        const base = kitPanelView();
        const same = draw(base);
        expect(styleIcons(same, 'hero')).toHaveLength(1);
        expect(styleIcons(same, 'enemy')).toHaveLength(1);
        expect(q(same, '[data-fight-row-icon="style"] [data-glyph="fight"]')).not.toBeNull();
        cleanup();
        const other = draw({ ...base, enemy: { ...base.enemy, style: 'ranged' } });
        expect(q(other, '[data-fight-stat="style"] [data-fight-side="hero"] [data-fight-style]').getAttribute('data-fight-style')).toBe(base.hero.style);
        expect(q(other, '[data-fight-stat="style"] [data-fight-side="enemy"] [data-fight-style]').getAttribute('data-fight-style')).toBe('ranged');
        expect(styleIcons(other, 'hero')).toHaveLength(1);
        expect(styleIcons(other, 'enemy')).toHaveLength(1);
        expect(styleIcons(other, 'hero')[0].getAttribute('src')).not.toBe(styleIcons(other, 'enemy')[0].getAttribute('src'));
        expect(q(other, '[data-fight-stat="style"]').textContent).not.toContain('/99');
    });

    it('the stat block values: style and level, hit with its type, how often each attacks, resistances; health over each fighter', () => {
        const panel = panels(kit())[0];
        const stat = (who, id) => text(q(panel, `[data-fight-stat="${id}"] [data-fight-side="${who}"]`));
        expect(stat('hero', 'style')).toBe('20');
        expect(stat('enemy', 'style')).toBe('20');
        expect(stat('hero', 'hit')).toBe('4');
        expect(stat('enemy', 'hit')).toBe('3');
        expect([...panel.querySelectorAll('[data-fight-stat="hit"] [data-fight-hit-type]')].map(e => e.getAttribute('data-fight-hit-type'))).toEqual(['slash', 'crush']);
        expect(stat('hero', 'resists')).toBe('25%');
        expect(stat('enemy', 'resists')).toBe('50%−25%');
        expect([...panel.querySelectorAll('[data-fight-side="enemy"] [data-fight-resist]')].map(e => e.getAttribute('data-fight-resist'))).toEqual(['fire', 'slash']);
        expect(stat('hero', 'attackEvery')).toBe('3s');
        expect(stat('enemy', 'attackEvery')).toBe('4s');
        expect(text(q(panel, '[data-fight-hp="hero"]'))).toBe('17/30');
        expect(text(q(panel, '[data-fight-hp="enemy"]'))).toBe('24/40');
        expect(text(q(panel, '[data-fight-title]'))).toBe('Aela vs Goblin Warlord');
        // The hero's elixirs with the fights each has left; statuses with stacks in two columns; the enemy's kinds.
        expect(text(q(panel, '[data-fight-elixir="item_elixir_of_valor"]'))).toBe('7');
        expect(text(q(panel, '[data-fight-elixir="item_elixir_of_ironskin"]'))).toBe('3');
        // An elixir hovers with its item's full tooltip, its fights left under it.
        expect(q(panel, '[data-fight-elixir="item_elixir_of_valor"]').getAttribute('data-item-tip')).toBe('item_elixir_of_valor');
        expect(q(panel, '[data-fight-elixir="item_elixir_of_valor"]').getAttribute('data-item-note')).toBe(t('fight.tip.elixir', { item: 'Elixir of Valor', count: 7 }));
        expect(words(q(panel, '[data-fight-effects="hero"] [data-fight-status="effect_venom"]'))).toBe('Venom ×2');
        expect(words(q(panel, '[data-fight-effects="enemy"]'))).toBe('On Goblin Warlord None');
        expect([...panel.querySelectorAll('[data-fight-kind]')].map(text)).toEqual(['Brute', 'Armoured']);
        // An enemy without moves has its one plain Strike as its attack.
        expect([...panel.querySelectorAll('[data-fight-move]')].map(e => e.getAttribute('data-fight-move'))).toEqual(['Strike']);
    });

    it('the battle: the hero on the left, the enemy on the right, both at twice their art, whole pixels', () => {
        const panel = panels(kit())[0];
        const arena = q(panel, '[data-fight-arena]');
        const hero = q(arena, '[data-fight-fighter="hero"]');
        const enemy = q(arena, '[data-fight-fighter="enemy"]');
        expect(hero.style.width).toBe('128px');
        expect(parseFloat(hero.style.left)).toBeLessThan(parseFloat(enemy.style.left));
        for (const v of [hero.style.left, enemy.style.left, enemy.style.width]) expect(Number.isInteger(parseFloat(v))).toBe(true);
        // A Goblin has no animation sheet: it stands still.
        expect(enemy.getAttribute('data-fight-enemy-moves')).toBe('false');
    });

    it('⭐ the log is closed until asked for, then holds this fight and the last one', () => {
        const root = kit();
        const panel = panels(root)[0];
        expect(q(panel, '[data-fight-log]').getAttribute('data-fight-log')).toBe('closed');
        expect(q(panel, '[data-fight-log-line]')).toBeNull();
        expect(text(q(panel, '[data-fight-log-toggle]'))).toBe(t('fight.window.log'));

        act(() => { fireEvent.click(q(panel, '[data-fight-log-toggle]')); });
        expect(q(panel, '[data-fight-log]').getAttribute('data-fight-log')).toBe('open');
        expect(q(panel, '[data-fight-log-tab="this"]').getAttribute('aria-selected')).toBe('true');
        // The whole fight, newest first.
        const lines = [...panel.querySelectorAll('[data-fight-log-line]')];
        expect(lines).toHaveLength(KIT_CURRENT.log.length);
        expect(words(lines[0])).toBe('Venom hurts Aela −2');
        expect(words(lines.at(-1))).toBe('Aela drinks Elixir of Valor');

        act(() => { fireEvent.click(q(panel, '[data-fight-log-tab="last"]')); });
        const last = [...panel.querySelectorAll('[data-fight-log-line]')];
        expect(last).toHaveLength(KIT_LAST.log.length);
        expect(words(last[0])).toBe('Aela defeats Goblin Warlord');
        // The log opens with its first real event, not a result line.
        expect(q(panel, '[data-fight-log-heading]')).toBeNull();

        act(() => { fireEvent.click(q(panel, '[data-fight-log-toggle]')); });
        expect(q(panel, '[data-fight-log-line]')).toBeNull();
    });

    it('with no fight before this one, the last tab says so', () => {
        const root = render(React.createElement(FightPanelView, {
            view: kitPanelView(), fights: { current: KIT_CURRENT, last: null }, onClose: () => {},
            logOpen: true, onToggleLog: () => {}, tab: 'last', onTab: () => {}
        })).container;
        expect(text(q(root, '[data-fight-log-empty]'))).toBe(t('fight.panel.noLastFight'));
        expect(q(root, '[data-fight-log-line]')).toBeNull();
    });
});

describe('the fight window on an enemy at rest (from its card)', () => {
    registerTokenTypes({
        cs_ui_brute: {
            id: 'cs_ui_brute', name: 'Card Brute', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 5, sprite: 's_crime',
            enemy: { level: 20, style: 'melee', kinds: ['effect_brute', 'effect_nimble'] },
            config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0 }
        }
    });

    it('⭐ shows its kinds before the guild has ever fought it', () => {
        GameState.initNew();
        expect(GameState.state.collection.discoveredEnemies.cs_ui_brute).toBeUndefined();
        expect(enemyInspectView('cs_ui_brute').enemy.kinds.map(k => k.id)).toEqual(['effect_brute', 'effect_nimble']);
        const root = render(React.createElement(EnemyInspectPanel, { typeId: 'cs_ui_brute', onClose: () => {} })).container;
        expect(q(root, '[data-fight-kinds="unknown"]')).toBeNull();
        expect([...root.querySelectorAll('[data-fight-kind]')].map(e => e.getAttribute('data-fight-kind'))).toEqual(['effect_brute', 'effect_nimble']);
    });

    it('⭐ its side filled in, with no hero and no log', () => {
        GameState.initNew();
        const root = render(React.createElement(EnemyInspectPanel, { typeId: 'cs_ui_brute', onClose: () => {} })).container;
        expect(q(root, '[data-fight-inspect]').getAttribute('data-fight-inspect')).toBe('cs_ui_brute');
        expect(text(q(root, '[data-fight-title]'))).toBe('Card Brute');
        // The battle: the enemy and its bar, no hero.
        expect(q(root, '[data-fight-fighter="enemy"]')).not.toBeNull();
        expect(q(root, '[data-fight-fighter="hero"]')).toBeNull();
        expect(q(root, '[data-fight-hp="hero"]')).toBeNull();
        expect(q(root, '[data-fight-hp="enemy"]')).not.toBeNull();
        // The stat block: the enemy's side filled, the hero's empty.
        const rows = [...root.querySelectorAll('[data-fight-stat]')];
        expect(rows.map(r => r.getAttribute('data-fight-stat'))).toEqual(['style', 'hit', 'attackEvery', 'resists']);
        for (const row of rows) {
            expect(text(q(row, '[data-fight-side="hero"]'))).toBe('');
            expect(q(row, '[data-fight-side="enemy"]').children.length).toBeGreaterThan(0);
        }
        expect(text(q(root, '[data-fight-stat="attackEvery"] [data-fight-side="enemy"]'))).toBe(lengthText(4000));
        expect(q(root, '[data-fight-moves]')).not.toBeNull();
        // No log, no elixirs, no effects, no minimize: only the close X.
        expect(q(root, '[data-fight-log]')).toBeNull();
        expect(q(root, '[data-fight-log-toggle]')).toBeNull();
        expect(q(root, '[data-fight-elixirs]')).toBeNull();
        expect(q(root, '[data-fight-effects]')).toBeNull();
        expect(q(root, '[data-fight-minimize]')).toBeNull();
        expect(q(root, '[data-fight-close]')).not.toBeNull();
    });

    // Brute's Damage +33 % on the level's hit of 2, rolled each hit: no floor of one above the level.
    it("its numbers are the level table's and the kinds' (level 20 Brute: 40 HP, hits 2 × 4/3 every 4s)", () => {
        GameState.initNew();
        const { enemy } = enemyInspectView('cs_ui_brute');
        expect(enemy).toMatchObject({ level: 20, style: 'melee', hp: { cur: 40, max: 40 }, hitType: 'crush', resists: [], attackEveryMs: 4000 });
        expect(enemy.hit).toBeCloseTo(8 / 3, 9);
    });

    it('is no window for a Token that is no enemy', () => {
        expect(enemyInspectView('no_such_token')).toBeNull();
    });
});

describe('where the fight button and the panel stand', () => {
    it('⭐ the button stands halfway between the fighters, its middle on the lower bar\'s middle', () => {
        const fit = 0.9;
        const u = plateUnit(fit);
        const at = { heroX: 900, enemyX: 800, heroArtTop: 436, enemyBoxTop: 436, u, fit };
        const p = fightButtonPlace(at);
        expect(p.size).toBe(CHIP_PX * u);
        expect(p.left + p.size / 2).toBeCloseTo(850, 0);
        const barMid = 436 - (MAT_BAR.GAP + MAT_BAR.H / 2) * u;
        expect(p.top + p.size / 2).toBeCloseTo(barMid, 0);
        // A boss's bar rides higher: the button stays on the hero's line.
        const boss = fightButtonPlace({ ...at, enemyBoxTop: 380 });
        expect(boss.top).toBe(p.top);
        // On whole screen pixels.
        expect(Math.abs(p.left * fit - Math.round(p.left * fit))).toBeLessThan(1e-9);
    });

    it('⭐ bars move outward only as far as the button needs, a gap clear of it', () => {
        const u = 1;
        const need = (MAT_BAR.W / 2 + CHIP.GAP + CHIP_PX / 2) * u;
        expect(fightBarShift(2 * need + 40, u)).toBe(0);
        expect(fightBarShift(-(2 * need + 40), u)).toBe(0);
        expect(fightBarShift(96, u)).toBe(need - 48);
        // At the shift, each bar's inner edge is exactly the gap from the button.
        const apart = 96;
        const barInner = apart / 2 + fightBarShift(apart, u) - MAT_BAR.W / 2;
        expect(barInner).toBeCloseTo(CHIP_PX / 2 + CHIP.GAP, 9);
    });

    it('the panel opens beside the fight on the side away from it, inside the window', () => {
        const chip = { left: 500, top: 400, right: 532, bottom: 432 };
        expect(panelPlace(chip, -1, 316, 400, 1920, 1080).left).toBe(500 - 10 - 316);
        expect(panelPlace(chip, 1, 316, 400, 1920, 1080).left).toBe(532 + 10);
        // No room on the asked side: the other one.
        expect(panelPlace({ ...chip, left: 100, right: 132 }, -1, 316, 400, 1920, 1080).left).toBe(142);
        // Never off the bottom of the window.
        expect(panelPlace({ ...chip, top: 1000, bottom: 1032 }, 1, 316, 400, 1920, 1080).top).toBe(1080 - 12 - 400);
    });
});

describe('the combat screen as a whole', () => {
    it('is drawn by the real components', () => {
        const root = render(React.createElement(CombatKit)).container;
        expect(root.querySelectorAll('[data-kit-combat="mat"] [data-health-bar]')).toHaveLength(2);
        expect(root.querySelectorAll('[data-kit-float]')).toHaveLength(9);
        expect(root.querySelectorAll('[data-fight-panel]')).toHaveLength(2);
    });

    it('every line of the log and the screen has its words in the strings file', () => {
        const src = ['ui/components/combat/fightWatch.js', 'ui/components/combat/FightPanel.jsx', 'ui/components/combat/fightView.js',
            'ui/components/board/callouts.js', 'ui/components/board/FightLayer.jsx',
            'ui/components/board/fx/fightFloats.js', 'ui/components/hud/CatchUpOverlay.jsx']
            .map(f => readFileSync(path.join(HERE, '..', f), 'utf8')).join('\n');
        const keys = new Set([...src.matchAll(/t\('((?:fight|catchUp)\.[\w.]+)'/g)].map(m => m[1]));
        for (const m of src.matchAll(/key: '(\w+)'/g)) keys.add(`fight.log.${m[1]}`);
        for (const m of src.matchAll(/key: (\w+) \? '(\w+)' : '(\w+)'/g)) { keys.add(`fight.log.${m[2]}`); keys.add(`fight.log.${m[3]}`); }
        expect(keys.size).toBeGreaterThan(30);
        for (const key of keys) expect(t(key, { count: 2 }), key).not.toBe(key);
    });
});
