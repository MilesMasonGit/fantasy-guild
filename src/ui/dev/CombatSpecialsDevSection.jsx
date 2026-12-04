// The QA panel's Combat specials section: the eye-check scenes for the combat specials (brief 1130 S3).
// ⚠️ QA BUILDS ONLY, and temporary: TestDashboard renders this behind `QA_TOOLS && …`; deleted with
// `combatSpecialsScene.js` once the specials are looked at.

import { useState } from 'react';
import {
    setUpBerserkScene, setUpEdgeScene, setUpVampiricScene, setUpPickpocketScene, setUpBountyScene, setUpAntivenomScene
} from './combatSpecialsScene.js';

const labelClass = 'ui-text-title font-bold uppercase tracking-wider text-gi-muted mb-1';
const buttonClass = 'px-2 py-1 rounded bg-gi-primary/10 hover:bg-gi-primary/20 border border-gi-primary/40 text-xs font-bold transition-colors';

const SCENES = [
    { id: 'berserk', label: 'Berserk', run: setUpBerserkScene, said: 'A QA Berserker with a Test Elixir of Rage at a QA Sparring Post: their hits and the Post\'s hits on them are twice as hard' },
    { id: 'edge', label: 'Elemental Edge', run: setUpEdgeScene, said: 'A QA Flame Blade with a Test Elixir of Flame at a QA Ice Golem that shrugs off Slash: every hit is Fire, and Weak!' },
    { id: 'vampiric', label: 'Vampiric', run: setUpVampiricScene, said: 'A QA Leech at half health with a Test Elixir of Blood: each hit heals them half of what it took' },
    { id: 'pickpocket', label: 'Pickpocket', run: setUpPickpocketScene, said: 'A QA Pickpocket with a Test Elixir of Fingers at a QA Goblin Hoard: some hits pop out Bones or Hide beside it' },
    { id: 'bounty', label: 'Bounty Hunter', run: setUpBountyScene, said: 'A QA Bounty Hunter with a Test Scroll of Bounties at a QA Weak Camp: each kill drops 7 coins, 5 of them the bounty' },
    { id: 'antivenom', label: 'Antivenom', run: setUpAntivenomScene, said: 'A QA hero with a Test Antivenom at a QA Spider: every Bite lands, its Venom never does' }
];

export function CombatSpecialsDevSection() {
    const [status, setStatus] = useState('');
    return (
        <div className="mb-3 pb-3 border-b border-gi-border space-y-2" data-testid="qa-combat-specials">
            <div className={labelClass}>Combat specials</div>
            <div className="grid grid-cols-2 gap-1">
                {SCENES.map(s => (
                    <button
                        key={s.id}
                        type="button"
                        data-qa-special-scene={s.id}
                        className={buttonClass}
                        onClick={() => {
                            const r = s.run();
                            setStatus(r.ok ? s.said : r.error);
                        }}
                    >
                        {s.label}
                    </button>
                ))}
            </div>
            {status && <div className="ui-text-body text-gi-muted" data-qa-special-status>{status}</div>}
        </div>
    );
}
