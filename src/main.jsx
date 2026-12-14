import './tailwind.css';
import './styles/main.css';
import './styles/components.css';

import { createRoot } from 'react-dom/client';
import ReactRoot from './ui/ReactRoot.jsx';
import { ErrorBoundary } from './ui/components/base/ErrorBoundary.jsx';
import { installDrawingPause } from './ui/drawingPause.js';

import { EngineBootstrap } from './systems/core/EngineBootstrap.js';
import * as EventClock from './systems/events/EventClock.js';
import { EventBus } from './systems/core/EventBus.js';
import { SaveManager } from './systems/core/SaveManager.js';
import { SettingsManager } from './systems/core/SettingsManager.js';
import { preloadGameArt } from './systems/core/AssetPreloader.js';
import { loadSpriteFxManifest } from './ui/utils/spriteFx.js';
import { logger } from './utils/Logger.js';
import { ENGINE_EVENTS } from './systems/core/engineEvents.js';
import { installCrashLog } from './systems/core/CrashLog.js';
import { CrashNotice } from './ui/components/CrashNotice.jsx';

// As the page loads, so a crash while booting is caught too.
installCrashLog();
// The crash file's latest engine events (`EventBus.recentEvents`). Off in the tests and the bench.
EventBus.setCrashRing(true);

/**
 * Boot timings for the perf harness (`__perf.report().boot`): `performance.mark`s named
 * `fg:boot:<step>`, in milliseconds since the navigation started.
 */
const bootMark = (step) => performance.mark(`fg:boot:${step}`);

document.addEventListener('DOMContentLoaded', async () => {
    bootMark('pageReady');
    const app = document.getElementById('app');
    if (!app) {
        console.error('Critical Error: #app element not found');
        return;
    }

    logger.info('main', 'Tabletop Guild Initializing...');

    // No browser context menu: the game is a desktop app. Text fields keep theirs.
    document.addEventListener('contextmenu', (e) => {
        if (e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
        e.preventDefault();
    });

    // Art preload runs concurrently with engine setup; the React mount below
    // gates on the critical subset so first paint never shows sprite pop-in.
    const artReady = preloadGameArt();
    // Which sprites have a generated hard shadow and outlines
    // (`scripts/spriteFx.mjs`). A small file; failure only means no effects.
    const fxReady = loadSpriteFxManifest();

    // SettingsManager must load stored settings BEFORE SaveManager reads the
    // autosave interval from it.
    SettingsManager.init();
    bootMark('settings');
    SaveManager.init();
    // The desktop build's save files, read before the slot screen shows them.
    const savesReady = SaveManager.loadSaveFiles();

    // The engine as one object, for the console (`window.Game`, dev builds). The UI imports
    // the engine's modules itself.
    const engine = EngineBootstrap.getEngine();

    if (import.meta.env.DEV) {
        window.Game = engine;
        window.GameState = engine.GameState;
        logger.debug('main', 'DEBUG: window.Game and window.GameState exposed.');
    }

    const fontPref = SettingsManager.get('ui.fontFamily') || 'silkscreen';
    document.body.dataset.font = fontPref;
    const allCapsPref = SettingsManager.get('ui.allCaps') !== false;
    document.body.dataset.allcaps = allCapsPref ? 'true' : 'false';
    SettingsManager.applyFontSizes();
    EventBus.subscribe(ENGINE_EVENTS.SETTINGS_UPDATED, (s) => {
        if (s.ui?.fontFamily) document.body.dataset.font = s.ui.fontFamily;
        if (s.ui && s.ui.allCaps !== undefined) {
            document.body.dataset.allcaps = s.ui.allCaps ? 'true' : 'false';
        }
        if (s.ui?.fontSizes) {
            SettingsManager.applyFontSizes(s.ui.fontSizes);
        }
    });

    EngineBootstrap.init();
    // Events land in the game; the engine leaves them off for the tests and the bench.
    EventClock.setEnabled(true);
    bootMark('engineInit');

    // A hidden or minimised window stops drawing the mat; the game keeps ticking.
    installDrawingPause();

    await Promise.all([artReady, fxReady, savesReady]);
    bootMark('artReady');
    const reactRootEl = document.getElementById('react-root');
    if (reactRootEl) {
        const root = createRoot(reactRootEl);
        // The last-resort boundary: everything that matters has its own named boundary inside
        // ReactRoot; this one catches whatever isn't under a named surface.
        root.render(
            <>
                <ErrorBoundary label="App">
                    <ReactRoot />
                </ErrorBoundary>
                <CrashNotice />
            </>
        );
        bootMark('reactMounted');
        logger.info('main', 'React UI Engine online.');
    }

    // Perf harness: `window.__perf`, the Perf HUD and
    // `?stress=<name>`. Dev and perf builds only — a normal production build drops this line
    // and the whole of src/ui/dev/perf with it.
    if (import.meta.env.DEV || import.meta.env.MODE === 'perf') {
        import('./ui/dev/perf/perfHarness.js').then(m => m.installPerf());
    }

    const splash = document.getElementById('boot-splash');
    if (splash) {
        splash.style.opacity = '0';
        setTimeout(() => {
            splash.remove();
            bootMark('splashGone');
        }, 350);
    }

    logger.info('main', 'Bootstrap complete. Waiting for user interaction.');
});
