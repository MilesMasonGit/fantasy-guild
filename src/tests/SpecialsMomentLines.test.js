// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import './fixtures/testTokens.js';
import { registerItems, getItem } from '../config/registries/itemRegistry.js';
import { registerEffects } from '../config/registries/effectRegistry.js';
import { KEYWORD, makeStatement } from '../systems/effects/statements.js';
import { EFFECT_TYPES } from '../systems/effects/constants.js';
import { itemInfoFacts, ItemInfo } from '../ui/components/drawer/ItemInfo.jsx';

/**
 * An effect with a moment of its own sits under its moment line (TERMS.md, "Effect lines"): on an
 * item, "Used on hit" right above "Hero heals 20% of the damage dealt.", "Used on defeat" above
 * "Gives the guild 5 coins.". An effect with no moment of its own (Berserk) has none. The line shows
 * wherever an item's effect lines are drawn (the Bank's tooltip, the Item drawer, the Encyclopedia).
 */

afterEach(cleanup);

const provides = (type, value, category) => ({
    ...makeStatement(KEYWORD.PROVIDES), to: null,
    payload: { type, bucket: 'flat', value, ...(category ? { category } : {}) }
});
const forTheFight = (effectId) => ({
    ...makeStatement(KEYWORD.APPLIES),
    when: { event: 'COMBAT_ENGAGED', scope: 'self' },
    target: { role: 'actor' },
    payload: { effectId, scale: 1, durationMs: 0, forFight: true, chance: 100 }
});

registerEffects({
    ml_blood: { id: 'ml_blood', name: 'Bloodthirst', statements: [provides(EFFECT_TYPES.VAMPIRIC, 20)] },
    ml_fx_blood: { id: 'ml_fx_blood', name: 'Elixir of Blood', statements: [forTheFight('ml_blood')] },
    ml_fingers: { id: 'ml_fingers', name: 'Light Fingers', statements: [provides(EFFECT_TYPES.PICKPOCKET, 10)] },
    ml_bounty: { id: 'ml_bounty', name: 'Bounty', statements: [provides(EFFECT_TYPES.BOUNTY, 5)] },
    ml_fx_bounty: { id: 'ml_fx_bounty', name: 'Scroll of Bounties', statements: [forTheFight('ml_bounty')] },
    ml_rage: { id: 'ml_rage', name: 'Rage', statements: [provides(EFFECT_TYPES.BERSERK, 1)] },
    ml_fx_rage: { id: 'ml_fx_rage', name: 'Elixir of Rage', statements: [forTheFight('ml_rage')] }
});
registerItems({
    ml_blood_elixir: { id: 'ml_blood_elixir', name: 'Elixir of Blood', type: 'potion', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'ml_fx_blood' }] },
    ml_gloves: { id: 'ml_gloves', name: 'Thief Gloves', type: 'armor', equipSlot: 'gloves', stackable: true, effects: [{ effectId: 'ml_fingers' }] },
    ml_bounty_scroll: { id: 'ml_bounty_scroll', name: 'Scroll of Bounties', type: 'scroll', equipSlot: 'scroll', stackable: true, effects: [{ effectId: 'ml_fx_bounty' }] },
    ml_rage_elixir: { id: 'ml_rage_elixir', name: 'Elixir of Rage', type: 'potion', equipSlot: 'consumable', stackable: true, effects: [{ effectId: 'ml_fx_rage' }] }
});

const text = (segments) => segments.map(s => s.text).join('');
const linesOf = (id) => itemInfoFacts(getItem(id)).effects.flatMap(row => row.lines.map(text));

describe('⭐ a moment line above an effect that has a moment of its own', () => {
    it('Vampiric on an elixir: "Used on hit", then its line', () => {
        const lines = linesOf('ml_blood_elixir');
        const at = lines.indexOf('Hero heals 20% of the damage dealt.');
        expect(at).toBeGreaterThan(0);
        expect(lines[at - 1]).toBe('Used on hit');
    });

    it('Pickpocket on gloves: "Used on hit", then its line', () => {
        expect(linesOf('ml_gloves')).toEqual(['Used on hit', '10% chance hero takes an item from the enemy\'s loot.']);
    });

    it('Bounty Hunter on a combat scroll: "Used on defeat", then its line', () => {
        const lines = linesOf('ml_bounty_scroll');
        const at = lines.indexOf('Gives the guild 5 coins.');
        expect(at).toBeGreaterThan(0);
        expect(lines[at - 1]).toBe('Used on defeat');
    });

    it('Berserk has no moment of its own: no moment line', () => {
        const lines = linesOf('ml_rage_elixir');
        expect(lines).toContain('Hero deals and takes twice the damage.');
        expect(lines.some(l => l.startsWith('Used on'))).toBe(false);
    });

    it('drawn where an item\'s effect lines are, in that order', () => {
        const root = render(React.createElement(ItemInfo, { item: getItem('ml_bounty_scroll') })).container;
        const drawn = [...root.querySelectorAll('[data-item-info-effect]')].map(e => e.textContent);
        const at = drawn.indexOf('Gives the guild 5 coins.');
        expect(at).toBeGreaterThan(0);
        expect(drawn[at - 1]).toBe('Used on defeat');
    });
});
