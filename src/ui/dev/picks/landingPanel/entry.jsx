// The pick page's own entry (dev server only, opened by hand): `?look=A&view=menu&save=1&credits=0`
// draws that look's panel over the still, at the window's size, for the capture script. Nothing
// here is part of the game.
import '../../../../tailwind.css';
import '../../../../styles/main.css';
import '../../../../styles/components.css';
import { createRoot } from 'react-dom/client';
import { SettingsManager } from '../../../../systems/core/SettingsManager.js';
import { LandingShot } from './Looks.jsx';

SettingsManager.init();
document.body.dataset.font = 'silkscreen';
document.body.dataset.allcaps = 'true';
SettingsManager.applyFontSizes();

const q = new URLSearchParams(location.search);
createRoot(document.getElementById('root')).render(
    <LandingShot
        look={q.get('look') || 'A'}
        view={q.get('view') || 'menu'}
        hasSave={q.get('save') !== '0'}
        credits={q.get('credits') === '1'}
    />
);
