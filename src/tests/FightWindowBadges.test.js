// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import { EngineBootstrap } from '../systems/core/EngineBootstrap.js';
import { GameLoop } from '../systems/core/GameLoop.js';
import { SaveManager } from '../systems/core/SaveManager.js';
import { GameState } from '../state/GameState.js';
import { InventoryManager } from '../systems/inventory/InventoryManager.js';
import * as TileModifiers from '../systems/board/TileModifiers.js';
import * as BoardCombat from '../systems/board/BoardCombat.js';
import * as HeroMotion from '../systems/board/HeroMotion.js';
import { AudioSystem } from '../systems/core/AudioSystem.js';
import { EventBus } from '../systems/core/EventBus.js';
import { ENGINE_EVENTS } from '../systems/core/engineEvents.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { registerItems } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { registerSkillPerks } from '../config/registries/perkRegistry.js';
import { makeStatement, KEYWORD } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import * as HeroManager from '../systems/hero/HeroManager.js';
import * as EquipmentManager from '../systems/equipment/EquipmentManager.js';
import { generateHero } from '../systems/hero/HeroGenerator.js';
import { TRICK } from '../systems/combat/CombatTricks.js';
import { getPaletteEntry } from '../config/registries/modifierPalette.js';
import { activePoisonsOf, activeElixirsOf, fightTricksOf, heroSide, TRICK_STATE } from '../ui/components/combat/fightView.js';
import { Elixirs, FightEffects } from '../ui/components/combat/FightPanel.jsx';
import { t } from '../i18n/index.js';

const h = React.createElement;
import { xpForLevel } from '../utils/XPCurve.js';
import { resetMatTuning } from '../config/matTuning.js';
import * as fixtures from '../../bench/fixtures.mjs';

/**
 * The fight window's poisons and tricks (brief 950 F3): a poison sits in the elixir row with the
 * attacks it has left, counting down to gone; each combat trick the hero holds has a badge, ready,
 * spent this fight (Last Stand, once a fight) or waiting for its dodge (Crit After Dodge).
 */

class SilentAudio {
    constructor() { this.paused = true; this.currentTime = 0; }
    play() { return Promise.resolve(); }
    pause() {}
    addEventListener() {}
    removeEventListener() {}
}

const trick = (id, name, type, value, category) => ({
    id, name,
    statements: [{ ...makeStatement(KEYWORD.PROVIDES), to: null, payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) } }]
});
registerEffects({
    fw_second_wind: trick('fw_second_wind', 'Second Wind', EFFECT_TYPES.KILL_HEAL, 3, 'melee'),
    fw_unbreakable: trick('fw_unbreakable', 'Unbreakable', EFFECT_TYPES.LAST_STAND, 100, 'melee'),
    fw_twin_shot: trick('fw_twin_shot', 'Twin Shot', EFFECT_TYPES.TWIN_STRIKE, 100, 'ranged'),
    fw_shadowstep: trick('fw_shadowstep', 'Shadowstep', EFFECT_TYPES.DODGE_CRIT, 100, 'stealth'),
    fw_coat: trick('fw_coat', 'Coat', EFFECT_TYPES.DAMAGE, 1),
    fw_poison_rule: {
        id: 'fw_poison_rule', name: 'Poison rule',
        statements: [{ ...makeStatement(KEYWORD.APPLIES), when: { event: 'COMBAT_ENGAGED', scope: 'self' }, payload: { effectId: 'fw_coat', scale: 1, durationMs: 0, forAttacks: 5, chance: 100 } }]
    }
});
const PERKS = {
    melee: { perks: [{ level: 75, effectId: 'fw_second_wind' }, { level: 99, effectId: 'fw_unbreakable' }] },
    ranged: { perks: [{ level: 99, effectId: 'fw_twin_shot' }] },
    magic: { perks: [] },
    stealth: { perks: [{ level: 99, effectId: 'fw_shadowstep' }] }
};
const NO_PERKS = { melee: { perks: [] }, ranged: { perks: [] }, magic: { perks: [] }, stealth: { perks: [] } };

registerItems({
    fw_sword: { id: 'fw_sword', name: 'Sword', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['melee'], damage: 3 },
    fw_bow: { id: 'fw_bow', name: 'Bow', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['ranged'], damage: 1 },
    fw_arrow: { id: 'fw_arrow', name: 'Arrow', equipSlot: 'consumable', stackable: true, arrow: { damage: 1, damageType: 'stab' } },
    fw_dagger: { id: 'fw_dagger', name: 'Dagger', type: 'weapon', equipSlot: 'hand', stackable: true, styles: ['stealth'], damage: 2, speed: 'fast' },
    fw_poison: { id: 'fw_poison', name: 'Venom Vial', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'fw_poison_rule' }] }
});
const enemy = (id, stats) => ({
    id, name: id, tokenType: 'enemy', rarity: 'common', theme: 'fixture', uses: 1, sprite: 's_crime', requiresHero: true,
    enemy: { level: 1, style: 'ranged', ...stats },
    config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
});
registerTokenTypes({
    // Never falls; every landed blow would defeat a hero of 10 health.
    fw_brute: enemy('fw_brute', { hp: 1000000, hit: 50, accuracy: 30 }),
    // Never falls; misses often and hits for 1.
    fw_clumsy: enemy('fw_clumsy', { hp: 1000000, hit: 1, accuracy: -40 }),
    fw_post: enemy('fw_post', { hp: 1000000, hit: 0 })
});

const realRandom = Math.random;
const stream = { state: 1 };
function seeded() {
    stream.state = (stream.state + 0x6D2B79F5) | 0;
    let x = stream.state;
    x = Math.imul(x ^ (x >>> 15), x | 1);
    x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

let made = 0;
function fighter(name, { level = 99, hp = 5000 } = {}) {
    const hero = generateHero({ name });
    hero.id = `hero_fw_${made++}`;
    for (const skill of ['melee', 'ranged', 'magic', 'stealth']) hero.skills[skill] = { level, xp: xpForLevel(level) };
    GameState.state.progress.rosterLimit = Math.max(GameState.state.progress.rosterLimit || 0, GameState.state.heroes.length + 1);
    expect(HeroManager.addHero(hero)).toBeTruthy();
    HeroManager.updateHeroFromSkills(hero);
    hero.hp = { current: hp, max: hp };
    return hero;
}
const equip = (hero, itemId, n = 1) => {
    InventoryManager.addItem(itemId, n);
    const res = EquipmentManager.equipItem(hero.id, itemId);
    expect(res.success, res.error).toBe(true);
};
let nextX = 300;
function sendAt(hero, typeId) {
    const target = fixtures.placeAt(typeId, nextX, 500);
    nextX += 600;
    expect(fixtures.orderAt(hero.id, { x: target.x, y: target.y }).success).toBe(true);
    TileModifiers.rebuildAll();
    return target;
}
const tick = () => GameLoop.runHandlers(100);
const live = (hero) => HeroManager.getHero(hero.id);
const until = (cond, max = 4000) => {
    for (let i = 0; i < max && !cond(); i++) tick();
    expect(cond()).toBe(true);
};

let swings;
let off = null;

beforeAll(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.stubGlobal('Audio', SilentAudio);
    Math.random = seeded;
    HeroMotion.setRandomForTests(seeded);
    SettingsManager.init();
    EngineBootstrap.init();
    AudioSystem.init();
    GameLoop.stop();
});
beforeEach(() => {
    registerSkillPerks(PERKS);
    stream.state = 7;
    resetMatTuning();
    GameState.initNew();
    BoardCombat.clearAll();
    InventoryManager.init();
    GameState.state.inventory.maxSlots = 64;
    nextX = 300;
    swings = [];
    off = EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (p) => swings.push(p));
});
afterEach(() => {
    off?.();
    cleanup();
    SaveManager.currentSlot = null;
    if (SaveManager.autoSaveTimer) clearInterval(SaveManager.autoSaveTimer);
    SaveManager.autoSaveTimer = null;
    GameLoop.stop();
    localStorage.clear();
});
afterAll(() => {
    registerSkillPerks(NO_PERKS);
    Math.random = realRandom;
    HeroMotion.setRandomForTests();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetMatTuning();
});

const attacksBy = (hero) => swings.filter(s => s.heroId === hero.id && !s.twin).length;

describe('a poison in the elixir row', () => {
    it('taken for 5 attacks: shows 5, then 4 after a swing, and is gone at 0', () => {
        const hero = fighter('Sly', { level: 20 });
        equip(hero, 'fw_dagger');
        equip(hero, 'fw_poison', 3);
        sendAt(hero, 'fw_post');
        until(() => BoardCombat.tradingBlows(hero.id) && activePoisonsOf(live(hero)).length > 0);
        expect(activePoisonsOf(live(hero))).toEqual([{ itemId: 'fw_poison', name: 'Venom Vial', count: 5 }]);
        // It is a poison, not an elixir: the elixirs alone stay empty.
        expect(activeElixirsOf(live(hero))).toEqual([]);
        expect(heroSide(live(hero)).poisons).toEqual([{ itemId: 'fw_poison', name: 'Venom Vial', count: 5 }]);

        const before = attacksBy(hero);
        until(() => attacksBy(hero) === before + 1);
        expect(activePoisonsOf(live(hero)).map(p => p.count)).toEqual([4]);

        until(() => attacksBy(hero) === before + 5);
        expect(live(hero).poisonAttacks.fw_poison).toBe(0);
        expect(activePoisonsOf(live(hero))).toEqual([]);
    });

    it('drawn in the row: its icon, its count and "attacks left"', () => {
        const { container } = render(h(Elixirs, { elixirs: [], poisons: [{ itemId: 'fw_poison', name: 'Venom Vial', count: 4 }] }));
        expect(container.querySelector('[data-fight-elixirs]').getAttribute('data-fight-elixirs')).toBe('some');
        expect(container.querySelector('[data-fight-poison="fw_poison"] [data-fight-poison-count]').textContent).toBe('4');
        expect(container.textContent).toContain(t('fight.window.attacksLeft'));
        expect(container.textContent).not.toContain(t('fight.window.fightsLeft'));
    });

    it('a hero whose weapon is not Stealth works none in a fight: theirs wait, off the row', () => {
        const hero = fighter('Bram', { level: 20 });
        equip(hero, 'fw_sword');
        equip(hero, 'fw_poison', 3);
        // Out of a fight: none left is off the row, attacks left wait in it.
        hero.poisonAttacks = { fw_poison: 0 };
        expect(activePoisonsOf(live(hero))).toEqual([]);
        hero.poisonAttacks = { fw_poison: 3 };
        expect(activePoisonsOf(live(hero)).map(p => p.count)).toEqual([3]);
        sendAt(hero, 'fw_post');
        until(() => BoardCombat.tradingBlows(hero.id));
        expect(activePoisonsOf(live(hero))).toEqual([]);
    });
});

describe('a badge per trick held', () => {
    it('Last Stand reads ready, then spent once it fires, and ready again in the next fight', () => {
        const hero = fighter('Dain', { hp: 10 });
        equip(hero, 'fw_sword');
        sendAt(hero, 'fw_brute');
        const lastStand = () => fightTricksOf(live(hero)).find(x => x.trick === TRICK.LAST_STAND);
        until(() => BoardCombat.tradingBlows(hero.id));
        expect(lastStand()).toMatchObject({ name: 'Unbreakable', state: TRICK_STATE.READY, tip: 'once' });
        expect(lastStand().explains).toEqual([expect.stringContaining(getPaletteEntry(EFFECT_TYPES.LAST_STAND).explains)]);

        until(() => live(hero).hp.current === 1);
        expect(lastStand()).toMatchObject({ state: TRICK_STATE.SPENT, tip: 'spent' });

        BoardCombat.endFightOfHero(hero.id);
        expect(lastStand().state).toBe(TRICK_STATE.READY);
        until(() => BoardCombat.tradingBlows(hero.id));
        expect(lastStand().state).toBe(TRICK_STATE.READY);
    });

    it('a Melee 99 hero holds Second Wind and Unbreakable; with a bow, only Twin Shot', () => {
        const melee = fighter('Edda');
        equip(melee, 'fw_sword');
        expect(fightTricksOf(live(melee)).map(x => [x.name, x.state])).toEqual([['Second Wind', 'ready'], ['Unbreakable', 'ready']]);
        const ranged = fighter('Cara');
        equip(ranged, 'fw_bow');
        equip(ranged, 'fw_arrow', 50);
        expect(fightTricksOf(live(ranged)).map(x => [x.name, x.state, x.tip])).toEqual([['Twin Shot', 'ready', 'every']]);
    });

    it('Shadowstep waits for a dodge, then reads ready until the sure crit lands', () => {
        const hero = fighter('Nyx');
        equip(hero, 'fw_dagger');
        const sure = () => fightTricksOf(live(hero)).find(x => x.trick === TRICK.DODGE_CRIT);
        expect(sure()).toMatchObject({ name: 'Shadowstep', state: TRICK_STATE.WAITING, tip: 'dodge' });
        sendAt(hero, 'fw_clumsy');
        until(() => sure().state === TRICK_STATE.READY);
        expect(sure().tip).toBe('sureCrit');
    });

    it('drawn on the hero\'s column: the trick\'s name and its badge', () => {
        const side = (name, extra) => ({ name, statuses: [], buffs: [], tricks: [], ...extra });
        const view = {
            hero: side('Dain', { tricks: [{ trick: TRICK.LAST_STAND, type: EFFECT_TYPES.LAST_STAND, name: 'Unbreakable', state: 'spent', tip: 'spent', explains: [] }] }),
            enemy: side('Brute')
        };
        const { container } = render(h(FightEffects, { view }));
        const row = container.querySelector('[data-fight-trick="lastStand"]');
        expect(row.getAttribute('data-fight-trick-state')).toBe('spent');
        expect(row.textContent).toContain('Unbreakable');
        expect(row.querySelector('[data-fight-trick-badge]').textContent).toBe(t('fight.window.trick.spent'));
        expect(container.querySelector('[data-fight-effects="hero"]').textContent).not.toContain(t('fight.window.none'));
    });
});

describe('a hero with neither', () => {
    it('shows the row and the column as before', () => {
        const hero = fighter('Plain', { level: 20 });
        equip(hero, 'fw_sword');
        sendAt(hero, 'fw_post');
        until(() => BoardCombat.tradingBlows(hero.id));
        const side = heroSide(live(hero));
        expect(side.poisons).toEqual([]);
        expect(side.tricks).toEqual([]);
        const { container } = render(h(Elixirs, { elixirs: side.elixirs, poisons: side.poisons }));
        expect(container.textContent).toBe(t('fight.window.noElixirs'));
        const effects = render(h(FightEffects, { view: { hero: { ...side, statuses: [], buffs: [] }, enemy: { name: 'Post', statuses: [], buffs: [] } } }));
        expect(effects.container.querySelector('[data-fight-effects="hero"]').textContent).toContain(t('fight.window.none'));
        expect(effects.container.querySelector('[data-fight-trick]')).toBeNull();
    });
});
