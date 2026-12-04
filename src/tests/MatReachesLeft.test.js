import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { SRC, codeOf } from './fixtures/sourceScan.js';

/**
 * ⭐ **The playmat reaches left** (playmat declutter §13) and the Controls strip sits under it.
 * Layout only, so read from the source; the gaps themselves were measured in the running game
 * (1500 x 1000: 8 px each side; 1920 x 1080: 26 px each side). On the 13-step mat the column reaches
 * on to the resting orbs' drawn edge (`MAT_COLUMN_REACH_CLS`, whose numbers `MatEdgesLineUp.test.js`
 * holds): 20 px of wood each side at 1920 x 1017 and 1920 x 1080.
 */

const read = (path) => codeOf(fs.readFileSync(`${SRC}/${path}`, 'utf8'));

describe('⭐ the mat column reaches under the bubble menu', () => {
    it('the column takes back the menu\'s reach on its side, so the mat centres between the resting orbs and the far edge', () => {
        const root = read('ui/ReactRoot.jsx');
        expect(root).toMatch(/'flex-1 min-w-0 relative flex flex-col overflow-y-clip', MAT_COLUMN_REACH_CLS\[menuRight \? 'right' : 'left'\]/);
        // The padding it takes back is the bubbles' column's own; the menu's box lets the pointer through to the mat under it.
        const menu = read('ui/components/nav/BubbleMenu.jsx');
        expect(menu).toMatch(/'pointer-events-none relative shrink-0 flex flex-col items-center gap-4 py-6 px-3 /);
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
        // On the left it starts with the column, so the Controls can reach the mat's edge however near it comes.
        expect(foot).toMatch(/^data-screen-foot className=\{cn\('relative shrink-0 flex items-end', menuRight && 'mr-3'\)\}/);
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
