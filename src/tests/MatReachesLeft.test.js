import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { SRC, codeOf } from './fixtures/sourceScan.js';

/**
 * ⭐ **The playmat reaches left** (playmat declutter §13) and the Controls strip sits under it.
 * Layout only, so read from the source; the gaps themselves were measured in the running game
 * (1500 x 1000: 8 px each side; 1920 x 1080: 26 px each side).
 */

const read = (path) => codeOf(fs.readFileSync(`${SRC}/${path}`, 'utf8'));

describe('⭐ the mat column reaches under the bubbles\' inner padding', () => {
    it('the column takes back the bubbles\' 12 px padding on their side, so the mat centres between the bubbles and the far edge', () => {
        const root = read('ui/ReactRoot.jsx');
        expect(root).toMatch(/'flex-1 min-w-0 relative flex flex-col overflow-y-clip', menuRight \? '-mr-3' : '-ml-3'/);
        // The padding it takes back is the bubbles' column's own.
        const menu = read('ui/components/nav/BubbleMenu.jsx');
        expect(menu).toMatch(/'pointer-events-auto relative shrink-0 flex flex-col items-center gap-4 py-6 px-3 /);
    });

    it('⭐ the world camera\'s box may shrink below the mat: the mat no longer props it open past the screen\'s edge', () => {
        const camera = read('ui/components/atlas/WorldCamera.jsx');
        expect(camera).toMatch(/data-world-camera=\{phase\}\s*className="flex-1 flex min-w-0 min-h-0 relative"/);
    });
});

describe('⭐ the Controls sit under the mat at the left, in the hero bar\'s row (brief 1060 M1)', () => {
    it('the screen\'s foot is one row: the Controls first, then the hero bar in the rest of it', () => {
        const root = read('ui/ReactRoot.jsx');
        const foot = root.slice(root.indexOf('data-screen-foot'));
        expect(foot).toMatch(/^data-screen-foot className=\{cn\('relative shrink-0 flex items-end', menuRight \? 'mr-3' : 'ml-3'\)\}/);
        expect(foot.indexOf('<MatControls')).toBeGreaterThan(-1);
        expect(foot.indexOf('<MatControls')).toBeLessThan(foot.indexOf('<BottomHeroDock'));
        // The hero bar takes what the Controls leave.
        expect(foot.slice(foot.indexOf('<MatControls'), foot.indexOf('<BottomHeroDock'))).toMatch(/<div className="flex-1 min-w-0">/);
        expect([...root.matchAll(/<MatControls\b/g)]).toHaveLength(1);
    });

    it('⭐ they hide under every screen the hero bar\'s bubbles open over the mat: the Bank, the Shop, the Guild Hall, the World Map and the Encyclopedia', () => {
        const root = read('ui/ReactRoot.jsx');
        const away = root.match(/<MatControls away=\{([^}]*)\} \/>/)[1].split('||').map(s => s.trim());
        expect(away.sort()).toEqual(['isAtlasOpen', 'isBankOpen', 'isEncyclopediaOpen', 'isGuildView', 'isShopOpen']);
    });
});
