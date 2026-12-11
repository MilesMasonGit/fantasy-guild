import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { countShort, countFull, copiesText, haveNeedText } from '../utils/Formatters.js';

describe('the counts rule: the shared formatter', () => {
    it('short form for tiles, badges and pills', () => {
        expect(countShort(0)).toBe('0');
        expect(countShort(999)).toBe('999');
        expect(countShort(1000)).toBe('1k');
        expect(countShort(1234)).toBe('1.2k');
        expect(countShort(12345)).toBe('12.3k');
        expect(countShort(999999)).toBe('999.9k');
        expect(countShort(1000000)).toBe('1m');
        expect(countShort(-1234)).toBe('-1.2k');
        expect(countShort(undefined)).toBe('0');
    });

    it('full form with commas where there is room', () => {
        expect(countFull(0)).toBe('0');
        expect(countFull(999)).toBe('999');
        expect(countFull(1000)).toBe('1,000');
        expect(countFull(1234)).toBe('1,234');
        expect(countFull(12345)).toBe('12,345');
        expect(countFull(999999)).toBe('999,999');
        expect(countFull(1000000)).toBe('1,000,000');
        expect(countFull(-1234)).toBe('-1,234');
    });

    it('copies are always x then the number', () => {
        expect(copiesText(3)).toBe('×3');
        expect(copiesText(1234)).toBe('×1,234');
        expect(copiesText(1234, true)).toBe('×1.2k');
    });

    it('have and need are always have/need', () => {
        expect(haveNeedText(3, 5)).toBe('3/5');
        expect(haveNeedText(1234, 5000)).toBe('1,234/5,000');
        expect(haveNeedText(1234, 5000, true)).toBe('1.2k/5k');
    });
});

const read = (p) => readFileSync(new URL(`../ui/components/${p}`, import.meta.url), 'utf8');

describe('the counts rule: every screen uses it', () => {
    const routed = {
        'drawer/BankTab.jsx': 'countShort',
        'dock/DockEquipmentGrid.jsx': 'countShort',
        'drawer/ItemInfo.jsx': 'countFull',
        'drawer/ItemDrawer.jsx': 'countFull',
        'drawer/ItemUseControl.jsx': 'countFull',
        'drawer/SellSelectedPopup.jsx': 'countFull',
        'drawer/ShopPanel.jsx': 'haveNeedText',
        'drawer/GuildUpgradeInspection.jsx': 'countFull',
        'atlas/WorldPrice.jsx': 'countFull',
        'base/CostLine.jsx': 'countShort',
        'board/RecipeList.jsx': 'haveNeedText',
        'board/TokenCard.jsx': 'countFull',
        'board/MatCoinCount.jsx': 'countFull',
        'base/coinsText.js': 'countFull',
        'base/EntityRibbon.jsx': 'copiesText',
        'hud/CatchUpOverlay.jsx': 'countFull',
        'hud/catchUpSummary.js': 'awayText',
        'notifications/stubText.js': 'countShort',
        'dock/dockEquip.js': 'countFull',
        'encyclopedia/encyclopediaChart.js': 'copiesText',
        'encyclopedia/EncyclopediaChartView.jsx': 'countFull',
        'encyclopedia/EncyclopediaScreen.jsx': 'countFull'
    };
    for (const [file, fn] of Object.entries(routed)) {
        it(`${file} routes through ${fn} and keeps no local number formatting`, () => {
            const src = read(file);
            expect(src).toContain(fn);
            expect(src).not.toMatch(/\.toLocaleString\(/);
            expect(src).not.toContain('formatCompact');
        });
    }
});
