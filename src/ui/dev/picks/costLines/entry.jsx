// The pick page's own entry (dev server only, opened by hand): `?look=A&line=item` draws that
// look's panels at real size, for the capture script. Nothing here is part of the game.
import '../../../../tailwind.css';
import '../../../../styles/main.css';
import '../../../../styles/components.css';
import { createRoot } from 'react-dom/client';
import { SettingsManager } from '../../../../systems/core/SettingsManager.js';
import { AtlasPanel, TokenPanel } from './Panels.jsx';
import { lookCss } from './looks.js';

SettingsManager.init();
document.body.dataset.font = 'silkscreen';
document.body.dataset.allcaps = 'true';
SettingsManager.applyFontSizes();

const q = new URLSearchParams(location.search);
const look = q.get('look') || 'A';
const line = q.get('line') || 'item';

const Shot = () => (
    <div data-cl-shot className="inline-flex items-start gap-4 p-4" style={{ background: '#0b0c10' }}>
        <style>{lookCss()}</style>
        {line === 'item' ? (
            <>
                <AtlasPanel look={look} line="item" />
                <TokenPanel look={look} line="item" />
            </>
        ) : (
            <>
                <AtlasPanel look={look} line="skill" withUnder={false} />
                <AtlasPanel look={look} line="skill" withUnder />
                <TokenPanel look={look} line="skill" withUnder={false} />
                <TokenPanel look={look} line="skill" withUnder />
            </>
        )}
    </div>
);

createRoot(document.getElementById('root')).render(<Shot />);
