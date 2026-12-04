// The QA panel's Scrolls, chest and Thorns section: scenes for work specials, the Treasure Chest and Thorns.
// ⚠️ QA BUILDS ONLY, and temporary: TestDashboard renders this behind `QA_TOOLS && …`; deleted with
// `qaSpecialsScene.js` once the specials are looked at.

import { useState } from 'react';
import {
    giveWorkScrolls, giveChests, placeHardVein, placeTestVein, setUpHeroThornsScene, setUpEnemyThornsScene
} from './qaSpecialsScene.js';

const labelClass = 'ui-text-title font-bold uppercase tracking-wider text-gi-muted mb-1';
const buttonClass = 'px-2 py-1 rounded bg-gi-primary/10 hover:bg-gi-primary/20 border border-gi-primary/40 text-xs font-bold transition-colors';

const BUTTONS = [
    { id: 'scrolls', label: 'Give work scrolls', run: giveWorkScrolls, said: 'Five test scrolls (Overreach, Refine, Golden Touch, Treasure Find, Swift Feet), 3 Mining Treasure Chests and a pickaxe if none is held are in the Bank: equip a scroll on a hero from the Bank, then send them to a vein' },
    { id: 'chests', label: 'Give a Mining Treasure Chest', run: giveChests, said: 'Three Test Mining Treasure Chests are in the Bank: open them with Use' },
    { id: 'hard-vein', label: 'Place a hard vein', run: placeHardVein, said: 'An Iron Ore Vein needing Mining 20: a hero at Mining 10 or more can work it only with the Scroll of Overreach' },
    { id: 'test-vein', label: 'Place an easy test vein', run: placeTestVein, said: 'A QA Test Vein (Mining 1) giving Test Ore: with Refine it comes as Copper Ingots, with Golden Touch as coins, with Treasure Find a chest drops' },
    { id: 'hero-thorns', label: 'Thorns on the hero', run: setUpHeroThornsScene, said: 'A QA Thorn Hero with a Test Elixir of Thorns (Thorns 3) at a QA Thorn Dummy: each hit on them pricks the Dummy' },
    { id: 'enemy-thorns', label: 'Thorns on the enemy', run: setUpEnemyThornsScene, said: 'A QA Pricked Hero at a QA Thorn Dummy with Thorns 3: each hit the hero lands pricks the hero back' }
];

export function QaSpecialsDevSection() {
    const [status, setStatus] = useState('');
    return (
        <div className="mb-3 pb-3 border-b border-gi-border space-y-2" data-testid="qa-specials-scene">
            <div className={labelClass}>Scrolls, chest and Thorns</div>
            <div className="grid grid-cols-2 gap-1">
                {BUTTONS.map(b => (
                    <button
                        key={b.id}
                        type="button"
                        data-qa-specials-button={b.id}
                        className={buttonClass}
                        onClick={() => {
                            const r = b.run();
                            setStatus(r.ok ? b.said : r.error);
                        }}
                    >
                        {b.label}
                    </button>
                ))}
            </div>
            {status && <div className="ui-text-body text-gi-muted" data-qa-specials-status>{status}</div>}
        </div>
    );
}
