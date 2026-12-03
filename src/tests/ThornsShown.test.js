// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import './fixtures/testTokens.js';
import { GameState } from '../state/GameState.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS, NO_LISTENER } from '../systems/core/engineEvents.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as Placement from '../systems/board/Placement.js';
import * as Orders from '../systems/board/Orders.js';
import * as BoardRunner from '../systems/board/BoardRunner.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as LoadoutMoments from '../systems/board/LoadoutMoments.js';
import * as SpriteLayer from '../systems/board/SpriteLayer.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as TriggerSystem from '../systems/board/TriggerSystem.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import * as Flags from '../systems/board/Flags.js';
import * as LiveEffects from '../systems/effects/LiveEffects.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { LootSystem } from '../systems/combat/LootSystem.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import { ModifierAggregator } from '../systems/effects/ModifierAggregator.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { registerTokenTypes, tokenStartingUses } from '../config/registries/tokenRegistry.js';
import { registerItems, getItem } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { ROLE } from '../config/registries/roleRegistry.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { registerStatusFixtures, VENOM } from './fixtures/statusEffects.js';
import { startFightWatch, resetFightWatch, fightsOf, subscribeMoments, statusIcon, MOMENT } from '../ui/components/combat/fightWatch.js';
import { fightPanelView, statusesView } from '../ui/components/combat/fightView.js';
import { FightEffects } from '../ui/components/combat/FightPanel.jsx';
import { FightTabView } from '../ui/components/combat/FightTab.jsx';
import { buildFloat, floatPoint } from '../ui/components/board/fx/fightFloats.js';
import { LANDED_TONE, landedToneName, landedIcon } from '../ui/components/combat/hitLook.js';
import { itemTipFacts } from '../ui/components/drawer/ItemTip.jsx';
import { t } from '../i18n/index.js';

/**
 * Thorns seen: "Thorns N" in the fight window's status row on either side (its strength, not its
 * stacks), each prick a log line and a splash on the striker in its own tone with a thorn, on the
 * mat, in the window and on the minimised pane; and nothing of it in a fight without Thorns.
 */

vi.mock('../systems/core/NotificationSystem.js', () => ({
    notify: vi.fn(), warning: vi.fn(), info: vi.fn(), success: vi.fn(), error: vi.fn(),
    getQueue: vi.fn(() => []), dismissAll: vi.fn(), setQuiet: vi.fn()
}));
vi.mock('../systems/progression/RegistryManager.js', () => ({
    RegistryManager: { recordItemGain: vi.fn() }
}));

const THORNS = 'tsh_thorns';

const fightStart = (id, scale, role = ROLE.ACTOR, event = 'COMBAT_ENGAGED') => ({
    ...makeStatement(KEYWORD.APPLIES), id, chargeDelta: 0,
    when: { event, scope: 'self' },
    target: { role },
    payload: { effectId: THORNS, scale, chance: 100 }
});

registerEffects({
    [THORNS]: {
        id: THORNS, name: 'Thorns', status: { stacks: 3, ticks: 0 },
        statements: [{ ...makeStatement(KEYWORD.PROVIDES), id: 'stm_tsh_thorns', to: null, payload: { type: EFFECT_TYPES.THORNS, bucket: 'flat', value: 1 } }]
    },
    tsh_bramble_mail: { id: 'tsh_bramble_mail', name: 'Bramble Mail', statements: [fightStart('stm_tsh_mail', 2)] },
    tsh_thorny_hide: { id: 'tsh_thorny_hide', name: 'Thorny Hide', statements: [fightStart('stm_tsh_hide', 3, ROLE.OPPONENT, 'SELF_COMBAT_ENGAGED')] },
    tsh_venom_coat: {
        id: 'tsh_venom_coat', name: 'Venom Coat', statements: [{
            ...makeStatement(KEYWORD.APPLIES), id: 'stm_tsh_venom', chargeDelta: 0,
            when: { event: 'COMBAT_ENGAGED', scope: 'self' }, target: { role: ROLE.ACTOR },
            payload: { effectId: VENOM, scale: 2, chance: 100 }
        }]
    }
});

const enemyType = (id, effects) => ({
    id, name: id === 'tsh_thorny' ? 'Bramble Imp' : 'Straw Dummy', tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 50, sprite: 's_occult',
    enemy: { level: 1, style: 'magic', hp: 500, hit: 2 },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] },
    effects: effects.map(effectId => ({ effectId, scale: 1 }))
});

registerTokenTypes({
    tsh_dummy: enemyType('tsh_dummy', []),
    tsh_thorny: enemyType('tsh_thorny', ['tsh_thorny_hide'])
});

registerItems({
    tsh_mail: { id: 'tsh_mail', name: 'Bramble Mail', type: 'armor', equipSlot: 'chest', stackable: true, effects: [{ effectId: 'tsh_bramble_mail', scale: 1 }] },
    tsh_venom_item: { id: 'tsh_venom_item', name: 'Venom Coat', type: 'armor', equipSlot: 'chest', stackable: true, effects: [{ effectId: 'tsh_venom_coat', scale: 1 }] }
});

const AT = { x: 400, y: 300 };
const h = React.createElement;

function makeHero() {
    const hero = generateHero({ name: 'Bram' });
    hero.id = 'tsh_hero';
    hero.status = 'idle';
    hero.skills.melee = { level: 99, xp: 0 };
    hero.hp = { current: 400, max: 400 };
    hero.aggregator = new ModifierAggregator(hero.id);
    GameState.state.heroes.push(hero);
    return hero;
}

/** The hero sent at a fresh enemy of `typeId`, ticked until the fight has engaged. */
function engage(hero, typeId) {
    const enemy = BoardState.createTokenInstance(typeId, tokenStartingUses(typeId));
    Placement.placeTokenAt(enemy, AT);
    TileModifiers.rebuildAround([enemy]);
    Orders.orderAt(hero.id, AT);
    for (let i = 0; i < 50 && !BoardCombat.getFight(enemy.id)?.combat; i++) BoardRunner.tick(100);
    expect(BoardCombat.getFight(enemy.id)?.combat).toBeTruthy();
    return enemy;
}

/** Run the fight until `done(seen)` or `ms`, recording its Thorns events and its moments. */
function play(done, ms = 120_000) {
    const seen = { thorns: [], moments: [] };
    const offs = [
        EventBus.subscribe(ENGINE_EVENTS.COMBAT_THORNS, (p) => seen.thorns.push(p)),
        subscribeMoments((m) => seen.moments.push(m))
    ];
    for (let t = 0; t < ms && !done(seen); t += 100) {
        LiveEffects.tick(100, TriggerSystem.fireLiveStatement);
        BoardRunner.tick(100);
    }
    offs.forEach(off => off());
    return seen;
}

const both = (seen) => seen.thorns.some(p => p.on === 'hero') && seen.thorns.some(p => p.on === 'enemy');

/** A fight where the hero wears Bramble Mail (Thorns 2) against a Bramble Imp (Thorns 3). */
function thornyFight() {
    const hero = makeHero();
    InventoryManager.addItem('tsh_mail', 1);
    expect(EquipmentManager.equipItem(hero.id, 'tsh_mail').success).toBe(true);
    const enemy = engage(hero, 'tsh_thorny');
    const seen = play(both);
    expect(both(seen)).toBe(true);
    return { hero, enemy, seen };
}

let stopWatch = () => {};

beforeEach(() => {
    GameState.initNew();
    InventoryManager.init();
    SpriteLayer.init();
    LootSystem.init();
    BoardCombat.init();
    BoardCombat.clearAll();
    TileModifiers.clearAll();
    TriggerSystem.init();
    LoadoutMoments.init();
    Flags.init();
    registerStatusFixtures();
    LiveEffects.resetClock();
    resetFightWatch();
    stopWatch = startFightWatch();
});

afterEach(() => {
    stopWatch();
    resetFightWatch();
    cleanup();
    LoadoutMoments.teardown();
    TriggerSystem.teardown();
    Flags.teardown();
    LiveEffects.setFightCheck(null);
});

describe('the status row: Thorns N on either side', () => {
    it('⭐ the hero\'s Thorns 2 and the enemy\'s Thorns 3, the number its strength', () => {
        const { hero } = thornyFight();
        const view = fightPanelView(hero.id, fightsOf(hero.id));
        expect(view.hero.statuses).toEqual([expect.objectContaining({ id: THORNS, name: 'Thorns', strength: 2, icon: 'thorn' })]);
        expect(view.enemy.statuses).toEqual([expect.objectContaining({ id: THORNS, name: 'Thorns', strength: 3, icon: 'thorn' })]);
        const { container } = render(h(FightEffects, { view }));
        for (const [who, n] of [['hero', 2], ['enemy', 3]]) {
            const row = container.querySelector(`[data-fight-effects="${who}"] [data-fight-status="${THORNS}"]`);
            expect(row.textContent).toBe(`Thorns${n}`);
            expect(row.querySelector('[data-fight-status-count]').getAttribute('data-fight-status-count')).toBe('strength');
            expect(row.querySelector('[data-glyph="thorn"], img')).not.toBeNull();
        }
    });

    it('strength, not stacks: two landings of 2 and 3 show Thorns 5, never ×2', () => {
        const hero = makeHero();
        LiveEffects.setFightCheck(() => true);
        const bearer = LiveEffects.heroBearer(hero);
        LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 2 });
        LiveEffects.applyTo(bearer, { effectId: THORNS, scale: 3 });
        const [row] = statusesView(hero);
        expect(row).toMatchObject({ stacks: 2, strength: 5 });
        const { container } = render(h(FightEffects, { view: { hero: { name: 'Bram', statuses: [row], buffs: [] }, enemy: { name: 'Imp', statuses: [], buffs: [] } } }));
        expect(container.querySelector(`[data-fight-status="${THORNS}"]`).textContent).toBe('Thorns5');
        expect(container.textContent).not.toContain('×');
    });

    it('any other status keeps its stacks: Venom ×2, no strength', () => {
        const hero = makeHero();
        LiveEffects.setFightCheck(() => true);
        const bearer = LiveEffects.heroBearer(hero);
        LiveEffects.applyTo(bearer, { effectId: VENOM });
        LiveEffects.applyTo(bearer, { effectId: VENOM });
        const [row] = statusesView(hero);
        expect(row).toMatchObject({ stacks: 2, strength: null, icon: 'drop' });
        const { container } = render(h(FightEffects, { view: { hero: { name: 'Bram', statuses: [row], buffs: [] }, enemy: { name: 'Imp', statuses: [], buffs: [] } } }));
        const shown = container.querySelector(`[data-fight-status="${VENOM}"]`);
        expect(shown.textContent).toBe('Venom×2');
        expect(shown.querySelector('[data-fight-status-count]').getAttribute('data-fight-status-count')).toBe('stacks');
    });
});

describe('the log: each prick a line, on the striker', () => {
    it('⭐ names whose Thorns and whom they hurt, with the damage the engine dealt', () => {
        const { hero, seen } = thornyFight();
        const record = fightsOf(hero.id).current;
        const lines = record.log.filter(l => l.key === 'thorns');
        expect(lines).toHaveLength(seen.thorns.length);
        const onHero = lines.find(l => l.vars.who === 'Bram');
        expect(onHero).toMatchObject({ icon: 'thorn', tone: 'hurt', amount: '−3', vars: { bearer: 'Bramble Imp', who: 'Bram' } });
        const onEnemy = lines.find(l => l.vars.who === 'Bramble Imp');
        expect(onEnemy).toMatchObject({ icon: 'thorn', tone: 'hurt', amount: '−2', vars: { bearer: 'Bram', who: 'Bramble Imp' } });
        expect(t('fight.log.thorns', onHero.vars)).toBe('Bramble Imp\'s Thorns hurt Bram');
        expect(t('fight.log.thorns', onEnemy.vars)).toBe('Bram\'s Thorns hurt Bramble Imp');
        // Each line follows the hit that pricked it.
        const i = record.log.indexOf(onHero);
        expect(['heroHits', 'heroCrits']).toContain(record.log[i - 1].key);
    });

    it('the window\'s health follows the prick', () => {
        const { hero, enemy, seen } = thornyFight();
        const record = fightsOf(hero.id).current;
        const last = seen.thorns.at(-1);
        if (last.on === 'hero') expect(record.hp.hero.cur).toBe(Math.max(0, last.heroHpRemaining));
        else expect(record.hp.enemy.cur).toBe(BoardCombat.getFight(enemy.id).combat.enemyHp.current);
    });
});

describe('the splash: on the striker, in the Thorns tone with its thorn', () => {
    it('⭐ a Thorns moment for every prick, on the side hurt, by its status, with its damage', () => {
        const { seen } = thornyFight();
        const pricks = seen.moments.filter(m => m.kind === MOMENT.THORNS);
        expect(pricks).toHaveLength(seen.thorns.length);
        expect(pricks.find(m => m.on === 'hero')).toMatchObject({ by: 'status', amount: 3, tone: 'thorns' });
        expect(pricks.find(m => m.on === 'enemy')).toMatchObject({ by: 'status', amount: 2, tone: 'thorns' });
    });

    it('⭐ on the mat: over the striker\'s middle, the Thorns tone and a thorn', () => {
        const { hero, enemy, seen } = thornyFight();
        const onHero = seen.moments.find(m => m.kind === MOMENT.THORNS && m.on === 'hero');
        const onEnemy = seen.moments.find(m => m.kind === MOMENT.THORNS && m.on === 'enemy');
        const body = HeroMotion.bodyView(hero.id);
        const token = BoardState.getTokenById(enemy.id);
        expect(floatPoint(onHero)).toEqual({ x: body.x, y: body.y });
        expect(floatPoint(onEnemy)).toEqual({ x: token.x, y: token.y });
        for (const m of [onHero, onEnemy]) {
            const el = buildFloat(m);
            expect(el.getAttribute('data-fight-float')).toBe(MOMENT.THORNS);
            expect(el.getAttribute('data-fight-float-on')).toBe(m.on);
            expect(el.className).toContain(LANDED_TONE.thorns.cls);
            expect(el.querySelector('[data-glyph="thorn"]')).not.toBeNull();
            expect(el.textContent).toBe(String(m.amount));
        }
    });

    it('⭐ on the minimised pane: over the striker\'s face, the same tone and thorn', () => {
        const m = { heroId: 'tsh_hero', instanceId: 'e1', kind: MOMENT.THORNS, on: 'hero', by: 'status', amount: 3, tone: 'thorns', n: 1 };
        const { container } = render(h(FightTabView, {
            heroId: 'tsh_hero',
            tab: { heroName: 'Bram', enemyName: 'Bramble Imp', typeId: null, hero: { cur: 30, max: 40 }, enemy: { cur: 20, max: 20 }, outcome: null, live: true },
            still: null, landed: { hero: m, enemy: null, move: null }, onOpen: () => {}
        }));
        const splash = container.querySelector('[data-fight-landed="hero"]');
        expect(splash.getAttribute('data-fight-landed-kind')).toBe(MOMENT.THORNS);
        expect(splash.getAttribute('data-fight-splash-tone')).toBe('thorns');
        expect(splash.querySelector('[data-fight-landed-icon="thorn"]')).not.toBeNull();
        expect(splash.querySelector('[data-fight-landed-number]').textContent).toBe('3');
        expect(splash.querySelector('[data-fight-landed-number]').style.color).toBe(LANDED_TONE.thorns.css);
        expect(container.querySelector('[data-fight-landed="enemy"]')).toBeNull();
    });

    it('the tone and glyph by kind alone, and the status row\'s thorn', () => {
        expect(landedToneName({ kind: MOMENT.THORNS, on: 'enemy' })).toBe('thorns');
        expect(landedToneName({ kind: MOMENT.THORNS, on: 'hero' })).toBe('thorns');
        expect(landedIcon({ kind: MOMENT.THORNS })).toBe('thorn');
        expect(statusIcon(THORNS)).toBe('thorn');
    });
});

describe('nothing shown without Thorns', () => {
    it('⭐ a fight with none: no row, no line, no splash', () => {
        const hero = makeHero();
        const enemy = engage(hero, 'tsh_dummy');
        const seen = play((s) => s.moments.filter(m => m.by === 'enemy').length >= 5 && s.moments.filter(m => m.by === 'hero').length >= 5);
        expect(seen.thorns).toEqual([]);
        expect(seen.moments.some(m => m.kind === MOMENT.THORNS || m.tone === 'thorns')).toBe(false);
        const record = fightsOf(hero.id).current ?? fightsOf(hero.id).last;
        expect(record.log.some(l => l.key === 'thorns' || l.icon === 'thorn')).toBe(false);
        const view = fightPanelView(hero.id, fightsOf(hero.id));
        expect([...view.hero.statuses, ...view.enemy.statuses]).toEqual([]);
        expect(BoardState.getTokenById(enemy.id)).toBeTruthy();
    });

    it('the fight watch hears the Thorns moment (no longer kept unheard)', () => {
        expect(NO_LISTENER).not.toHaveProperty(ENGINE_EVENTS.COMBAT_THORNS);
    });
});

describe('the item line', () => {
    it('⭐ an item that gives Thorns names it with its strength: Thorns 2', () => {
        const { effects } = itemTipFacts(getItem('tsh_mail'));
        const read = (row) => row.lines.map(segs => segs.map(s => s.text ?? s).join(''));
        expect(read(effects.rows[0])).toEqual(['When this hero\'s fight starts: applies Thorns 2 to the hero.']);
        expect(effects.rows[1]).toMatchObject({ id: THORNS, title: 'Thorns 2', applied: true });
        expect(read(effects.rows[1])).toEqual(['Attackers take 2 damage each hit.']);
    });

    it('any other status is named as before, its title its numeral', () => {
        const { effects } = itemTipFacts(getItem('tsh_venom_item'));
        const read = (row) => row.lines.map(segs => segs.map(s => s.text ?? s).join(''));
        expect(read(effects.rows[0])).toEqual(['When this hero\'s fight starts: applies Venom to the hero.']);
        expect(effects.rows[1]).toMatchObject({ id: VENOM, title: 'Venom II', applied: true });
    });
});
