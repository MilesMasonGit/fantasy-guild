// The QA panel's Science section: the Laboratory eye-check scene, and a kind's mastery level set by hand.
// ⚠️ QA BUILDS ONLY, and temporary: TestDashboard renders this behind `QA_TOOLS && …`; deleted with
// `scienceScene.js` once the Science eye-check is accepted.

import { useState } from 'react';
import { setUpScienceScene, masteryKindsOnMat, setMasteryLevel } from './scienceScene.js';

const labelClass = 'ui-text-title font-bold uppercase tracking-wider text-gi-muted mb-1';
const buttonClass = 'px-2 py-1 rounded bg-gi-primary/10 hover:bg-gi-primary/20 border border-gi-primary/40 text-xs font-bold transition-colors';

export function ScienceDevSection() {
    const [status, setStatus] = useState('');
    const [kinds, setKinds] = useState(() => masteryKindsOnMat());
    const [kind, setKind] = useState('');
    const [level, setLevel] = useState(25);
    const picked = kinds.some(k => k.kind === kind) ? kind : (kinds[0]?.kind || '');
    return (
        <div className="mb-3 pb-3 border-b border-gi-border space-y-2" data-testid="qa-science">
            <div className={labelClass}>Science</div>
            <button
                type="button"
                data-qa-science-scene
                className={buttonClass}
                onClick={() => {
                    const r = setUpScienceScene();
                    setKinds(masteryKindsOnMat());
                    setStatus(r.ok
                        ? 'A QA Laboratory with a QA Scientist on it and a QA University beside it, two QA Oaks and a Wolf in reach, one QA Oak far off. Click the Laboratory\'s gear and pick QA Oak Tree or Wolf'
                        : r.error);
                }}
            >
                Laboratory scene: study an Oak or a Wolf
            </button>
            <div className="flex items-center gap-1 flex-wrap" data-qa-mastery>
                <select
                    data-qa-mastery-kind
                    value={picked}
                    onFocus={() => setKinds(masteryKindsOnMat())}
                    onChange={(e) => setKind(e.target.value)}
                    className="text-xs bg-black/40 border border-gi-border rounded px-1 py-0.5 max-w-40"
                >
                    {!kinds.length && <option value="">No node or enemy on the mat</option>}
                    {kinds.map(k => <option key={k.kind} value={k.kind}>{k.name} ({k.level})</option>)}
                </select>
                <input
                    type="number"
                    data-qa-mastery-level
                    min={1}
                    max={99}
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                    className="w-14 text-xs bg-black/40 border border-gi-border rounded px-1 py-0.5"
                />
                <button
                    type="button"
                    data-qa-mastery-set
                    className={buttonClass}
                    disabled={!picked}
                    onClick={() => {
                        const r = setMasteryLevel(picked, level);
                        setKinds(masteryKindsOnMat());
                        setStatus(r.ok ? `Mastery level ${r.level} on every Token of that kind` : r.error);
                    }}
                >
                    Set mastery level
                </button>
            </div>
            {status && <div className="ui-text-body text-gi-muted" data-qa-science-status>{status}</div>}
        </div>
    );
}
