import { describe, it, expect } from 'vitest';
import { itemTipFacts } from '../ui/components/drawer/ItemTip.jsx';
import { itemInfoFacts, PLACES_ON_HOVER } from '../ui/components/drawer/ItemInfo.jsx';
import { getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { neededToolOf, toolMeets, toolOf } from '../config/registries/toolKinds.js';

const tool = (kind, tier, extra) => ({ id: `t_${kind}_${tier}`, equipSlot: 'hand', tool: { kind, tier }, ...extra });

describe('a tool\'s Used in line names the nodes it works', () => {
    it('lists the same nodes the work check lets it work, the first few on hover and all in the drawer', () => {
        const pick = tool('pickaxe', 1);
        const works = [...new Set(Object.values(getAllTokenTypes()).filter(d => { const n = neededToolOf(d); return n && toolMeets(toolOf(pick), n); }).map(d => d.name))];
        const line = (full) => itemInfoFacts(pick, { full }).used.find(l => l.kind === 'used-at')?.text;
        if (works.length === 0) expect(line(false)).toBeUndefined();
        else {
            expect(line(false)).toMatch(/^Used in Mining at: /);
            expect(line(false)).toContain(works[0]);
            if (works.length > PLACES_ON_HOVER) expect(line(false)).toContain(`and ${works.length - PLACES_ON_HOVER} more`);
            for (const name of works) expect(line(true)).toContain(name);
            expect(line(true)).not.toMatch(/ more$/);
        }
    });

    it('says nothing for an item that is not a tool', () => {
        expect(itemInfoFacts({ id: 'x', equipSlot: 'food' }).used.some(l => l.kind === 'used-at')).toBe(false);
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
