import { describe, it, expect } from 'vitest';
import { summonLook, BORROWED_LOOK } from '../config/registries/summonLook.js';
import { registerTokenTypes, getTokenType, tokenSpritePath } from '../config/registries/tokenRegistry.js';
import { rehydrateHero } from '../systems/hero/logic/HeroRehydration.js';
import { summonFindings } from '../systems/core/summonRule.js';
import { resolveSpritePath } from '../utils/AssetManager.js';

/**
 * A summon is drawn as its enemy until its own sprite is drawn (T-768): every place a summon's art
 * is drawn reads `summonLook`, through `tokenSpritePath` (its Token art: a recipe's output, the
 * Encyclopedia) or the Summoned worker's record (its figure on the mat, the hero bar, its icon).
 * Every Token here is a fixture: no summon ships yet.
 */

const UNDRAWN = 'e_t768_not_drawn_yet';

registerTokenTypes({
    t768_slime: {
        id: 't768_slime', name: 'Fixture Slime', tokenType: 'enemy', rarity: 'common', theme: 'fixture',
        sprite: 'e_slime_green_smol', enemy: { level: 1, style: 'melee' },
        config: { skill: '', skillRequired: 1, cycleTimeMs: 5000, xp: 0, inputs: [], outputs: [] }
    },
    t768_rock: {
        id: 't768_rock', name: 'Fixture Rock', tokenType: 'resource', rarity: 'common', theme: 'fixture',
        sprite: 'e_cow', config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 1000, xp: 1, inputs: [], outputs: [] }
    },
    /** Its sprite names a file the owner has not drawn yet. */
    t768_mote: {
        id: 't768_mote', name: 'Summoned Fixture Mote', rarity: 'common', theme: 'fixture', sprite: UNDRAWN,
        summon: { of: 't768_slime', skills: { mining: 10 } }
    },
    /** No sprite at all. */
    t768_bare: {
        id: 't768_bare', name: 'Summoned Bare Mote', rarity: 'common', theme: 'fixture',
        summon: { of: 't768_slime', skills: { mining: 10 } }
    },
    /** Drawn: its own art wins. */
    t768_drawn: {
        id: 't768_drawn', name: 'Summoned Drawn Mote', rarity: 'common', theme: 'fixture', sprite: 'e_bee',
        summon: { of: 't768_slime', skills: { mining: 10 } }
    },
    t768_lost: {
        id: 't768_lost', name: 'Summoned Lost Mote', rarity: 'common', theme: 'fixture', sprite: UNDRAWN,
        summon: { of: 't768_no_such_enemy', skills: { mining: 10 } }
    },
    t768_rocky: {
        id: 't768_rocky', name: 'Summoned Rocky Mote', rarity: 'common', theme: 'fixture', sprite: UNDRAWN,
        summon: { of: 't768_rock', skills: { mining: 10 } }
    }
});

const record = (typeId, extra = {}) => ({
    id: `summon_${typeId}`, name: typeId, status: 'idle', skills: {}, statuses: [], equipment: [],
    summon: { typeId, circleId: 'c1', charges: 3 }, ...extra
});

describe('a summon is drawn as its enemy until its own sprite is drawn', () => {
    it('the fixture art is what the test says: the enemy is drawn, the summon is not', () => {
        expect(resolveSpritePath('e_slime_green_smol')).toBeTruthy();
        expect(resolveSpritePath('e_bee')).toBeTruthy();
        expect(resolveSpritePath(UNDRAWN)).toBeNull();
    });

    it('a summon whose sprite is not drawn borrows its enemy\'s, wearing the borrowed look', () => {
        expect(summonLook(getTokenType('t768_mote'), getTokenType))
            .toEqual({ sprite: 'e_slime_green_smol', borrowed: true, look: BORROWED_LOOK });
        expect(summonLook(getTokenType('t768_bare'), getTokenType).sprite).toBe('e_slime_green_smol');
    });

    it('a summon with its own sprite keeps it', () => {
        expect(summonLook(getTokenType('t768_drawn'), getTokenType))
            .toEqual({ sprite: 'e_bee', borrowed: false, look: null });
        expect(tokenSpritePath('t768_drawn')).toBe(`/${resolveSpritePath('e_bee')}`);
    });

    it('its Token art (a recipe output, the Encyclopedia) is the enemy\'s', () => {
        expect(tokenSpritePath('t768_mote')).toBe(`/${resolveSpritePath('e_slime_green_smol')}`);
        expect(tokenSpritePath('t768_bare')).toBe(`/${resolveSpritePath('e_slime_green_smol')}`);
    });

    it('an enemy and a plain Token are drawn as before', () => {
        expect(summonLook(getTokenType('t768_slime'), getTokenType)).toBeNull();
        expect(tokenSpritePath('t768_slime')).toBe(`/${resolveSpritePath('e_slime_green_smol')}`);
        expect(tokenSpritePath('t768_rock')).toBe(`/${resolveSpritePath('e_cow')}`);
    });

    it('an unknown or non-enemy `summon.of` draws nothing, as before, and the audit names it', () => {
        expect(summonLook(getTokenType('t768_lost'), getTokenType)).toEqual({ sprite: null, borrowed: false, look: null });
        expect(tokenSpritePath('t768_lost')).toBeNull();
        expect(summonLook(getTokenType('t768_rocky'), getTokenType).sprite).toBeNull();
        const tokens = { t768_lost: getTokenType('t768_lost'), t768_rocky: getTokenType('t768_rocky'), t768_rock: getTokenType('t768_rock') };
        const messages = summonFindings({ tokens }).map(f => `${f.entityId}: ${f.message}`);
        expect(messages).toContain('t768_lost: is a Summoned worker named a recolour of "t768_no_such_enemy", which is not an enemy');
        expect(messages).toContain('t768_rocky: is a Summoned worker named a recolour of "t768_rock", which is not an enemy');
    });

    it('a Summoned worker\'s figure and icon are its kind\'s look, refreshed from content on load', () => {
        const mote = record('t768_mote', { spriteId: UNDRAWN, icon: UNDRAWN });
        rehydrateHero(mote);
        expect(mote.spriteId).toBe('e_slime_green_smol');
        expect(mote.icon).toBe('e_slime_green_smol');

        // Saved while borrowing; the owner has since drawn its own art.
        const drawn = record('t768_drawn', { spriteId: 'e_slime_green_smol', icon: 'e_slime_green_smol' });
        rehydrateHero(drawn);
        expect(drawn.spriteId).toBe('e_bee');
        expect(drawn.icon).toBe('e_bee');
    });

    it('a Summoned worker with nothing to draw gets the default figure, as before', () => {
        const lost = record('t768_lost', { spriteId: UNDRAWN });
        rehydrateHero(lost);
        expect(lost.spriteId).toBe('hn_recruit_por');
        expect(lost.icon).toBe('hn_recruit_icon_por');
    });

    it('a hero is left alone', () => {
        const hero = { id: 'h1', name: 'Hero', spriteId: 'hm_fighter_por', icon: 'hm_fighter_por', skills: {}, equipment: [] };
        rehydrateHero(hero);
        expect(hero.spriteId).toBe('hm_fighter_por');
        expect(hero.icon).toBe('hm_fighter_por');
    });
});
