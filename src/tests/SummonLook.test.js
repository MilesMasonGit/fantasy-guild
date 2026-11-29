// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { DndContext } from '@dnd-kit/core';
import { summonLook, BORROWED_LOOK } from '../config/registries/summonLook.js';
import { SUMMON_LOOK, summonLookPath } from '../config/spriteFx.js';
import { setSpriteFxManifest, restingOutline, assetKey } from '../ui/utils/spriteFx.js';
import { MatHero } from '../ui/components/board/MatHero.jsx';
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
const SLIME = 'assets/enemies/slime/e_slime_green_smol.png';
/** The slime's art in the summons' look: the generated copy (`scripts/spriteFx.mjs`). */
const SPECTRAL_SLIME = `_gen/sprite-fx/summon-spectral/${SLIME}`;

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

    it('a summon whose sprite is not drawn borrows its enemy\'s, recoloured in the summons\' look', () => {
        expect(BORROWED_LOOK).toBe(SUMMON_LOOK.name);
        expect(resolveSpritePath('e_slime_green_smol')).toBe(SLIME);
        expect(summonLookPath(SLIME)).toBe(SPECTRAL_SLIME);
        expect(summonLook(getTokenType('t768_mote'), getTokenType))
            .toEqual({ sprite: SPECTRAL_SLIME, borrowed: true, look: 'spectral' });
        expect(summonLook(getTokenType('t768_bare'), getTokenType).sprite).toBe(SPECTRAL_SLIME);
        // Its path is drawn as it is, and wears the ring at rest, outlined from the slime's own art.
        expect(resolveSpritePath(SPECTRAL_SLIME)).toBe(SPECTRAL_SLIME);
        expect(resolveSpritePath({ spriteId: SPECTRAL_SLIME })).toBe(SPECTRAL_SLIME);
        expect(restingOutline(`/${SPECTRAL_SLIME}`)).toBe('summon');
        expect(assetKey(`/${SPECTRAL_SLIME}`)).toBe(SLIME);
    });

    it('a borrowed sprite the generator makes no copy of (a sheet) is drawn as it is', () => {
        expect(summonLookPath('assets/enemies/animal/e_cow_sheet.png')).toBeNull();
        expect(summonLookPath('assets/items/i_test.png')).toBeNull();
    });

    it('a summon with its own sprite keeps it', () => {
        expect(summonLook(getTokenType('t768_drawn'), getTokenType))
            .toEqual({ sprite: 'e_bee', borrowed: false, look: null });
        expect(tokenSpritePath('t768_drawn')).toBe(`/${resolveSpritePath('e_bee')}`);
        expect(restingOutline(tokenSpritePath('t768_drawn'))).toBeNull();
    });

    it('its Token art (a recipe output, the Encyclopedia) is the enemy\'s, in the look', () => {
        expect(tokenSpritePath('t768_mote')).toBe(`/${SPECTRAL_SLIME}`);
        expect(tokenSpritePath('t768_bare')).toBe(`/${SPECTRAL_SLIME}`);
    });

    it('an enemy and a plain Token are drawn as before', () => {
        expect(summonLook(getTokenType('t768_slime'), getTokenType)).toBeNull();
        expect(tokenSpritePath('t768_slime')).toBe(`/${resolveSpritePath('e_slime_green_smol')}`);
        expect(tokenSpritePath('t768_rock')).toBe(`/${resolveSpritePath('e_cow')}`);
        expect(restingOutline(tokenSpritePath('t768_slime'))).toBeNull();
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
        expect(mote.spriteId).toBe(SPECTRAL_SLIME);
        expect(mote.icon).toBe(SPECTRAL_SLIME);

        // Saved while borrowing; the owner has since drawn its own art.
        const drawn = record('t768_drawn', { spriteId: SPECTRAL_SLIME, icon: SPECTRAL_SLIME });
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

describe('a borrowing summon on the mat wears its ring at rest', () => {
    const h = React.createElement;
    afterEach(() => { cleanup(); setSpriteFxManifest(null); });
    const manifest = (summon) => setSpriteFxManifest({
        sprites: {
            [SLIME]: { w: 64, h: 64, outlined: true, ...(summon ? { summon: true } : {}) },
            [resolveSpritePath('e_bee')]: { w: 64, h: 64, outlined: true }
        }
    });
    const draw = (sprite, outline = null) => render(h(DndContext, null,
        h(MatHero, { heroId: 'm1', name: 'm1', sprite, left: 0, top: 0, outline }))).container;
    const rings = (c) => [...c.querySelectorAll('[data-sprite-ring]')].map(e => [e.getAttribute('data-sprite-ring'), e.style.backgroundImage]);

    it('the tinted picture is drawn, with the pale blue ring under it', () => {
        manifest(true);
        const c = draw(SPECTRAL_SLIME);
        expect(c.querySelector('[data-board-hero="m1"] img').getAttribute('src')).toBe(SPECTRAL_SLIME);
        expect(rings(c)).toEqual([['summon', `url("/_gen/sprite-fx/ol-summon/${SLIME}")`]]);
    });

    it('hover\'s white outline replaces the ring while hovered', () => {
        manifest(true);
        expect(rings(draw(SPECTRAL_SLIME, 'hover'))).toEqual([['hover', `url("/_gen/sprite-fx/ol-hover/${SLIME}")`]]);
    });

    it('no ring where the generator made none, and none on a summon with its own art or an enemy\'s', () => {
        manifest(false);
        expect(rings(draw(SPECTRAL_SLIME))).toEqual([]);
        cleanup();
        manifest(true);
        expect(rings(draw('e_bee'))).toEqual([]);
        cleanup();
        expect(rings(draw(SLIME))).toEqual([]);
    });
});
