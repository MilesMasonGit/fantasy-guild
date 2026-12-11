import { describe, it, expect } from 'vitest';
import { itemTipFacts } from '../ui/components/drawer/ItemTip.jsx';
import { itemInfoFacts } from '../ui/components/drawer/ItemInfo.jsx';
import { getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { neededToolOf, toolMeets, toolOf } from '../config/registries/toolKinds.js';

const tool = (kind, tier, extra) => ({ id: `t_${kind}_${tier}`, equipSlot: 'hand', tool: { kind, tier }, ...extra });

describe('a tool names the skill of the nodes it works, and no list of them', () => {
    it('its type word reads the skill the work check lets it work; no Used in line', () => {
        const pick = tool('pickaxe', 1);
        const works = Object.values(getAllTokenTypes()).filter(d => { const n = neededToolOf(d); return n && toolMeets(toolOf(pick), n); });
        const facts = itemInfoFacts(pick);
        if (works.length) expect(facts.type).toBe('Tier 1 Mining tool');
        expect(facts.used.some(l => /Used in/.test(l.text))).toBe(false);
    });

    it('says nothing for an item that is not a tool', () => {
        expect(itemInfoFacts({ id: 'x', equipSlot: 'food' }).used).toEqual([]);
    });

    it('keeps the break chance line', () => {
        expect(itemTipFacts(tool('pickaxe', 1, { breakChance: 1 })).breaks).toBe('1% chance to break each cycle');
    });
});

describe('only food heals', () => {
    it('shows Restores for food', () => {
        expect(itemTipFacts({ id: 'f', equipSlot: 'food', restoreAmount: 5 }).restores).toBe(5);
    });
    it.each(['drink', 'consumable'])('shows nothing for %s', (slot) => {
        expect(itemTipFacts({ id: 'd', equipSlot: slot, restoreAmount: 5 }).restores).toBeNull();
    });
});
