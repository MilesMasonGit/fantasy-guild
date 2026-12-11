// The title's live mat: a page of its own, shown in a frame behind the title (`landingSceneHost.js`).
// ⚠️ The guard must stay the first import: it refuses storage writes before any module can make one.
// ⚠️ No JSX in this file: the build would put React's JSX import ahead of the guard, and with it
// the whole of the game's shared code (`scripts/landingGuardFirst.mjs` fails the build if so).
import { refusedWrites } from './landingGuard.js';

import './tailwind.css';
import './styles/main.css';
import './styles/components.css';

import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { SettingsManager } from './systems/core/SettingsManager.js';
import { EngineBootstrap } from './systems/core/EngineBootstrap.js';
import { preloadGameArt } from './systems/core/AssetPreloader.js';
import { loadSpriteFxManifest } from './ui/utils/spriteFx.js';
import { installDrawingPause, WINDOW_MINIMISED_EVENT } from './ui/drawingPause.js';
import { LandingMat } from './ui/components/title/LandingMat.jsx';
import { LANDING_READY_EVENT } from './ui/components/title/landingSceneHost.js';
import { buildSceneInSteps, startScene, stopScene, setScenePaused, isScenePaused, sceneTicks, sceneHeroes } from './systems/landing/LandingScene.js';

/**
 * A copy of the whole game, apart from the player's: this page loads every module afresh, so the
 * scene's `GameState`, loop and stores are its own, and all of it goes when the title removes the
 * frame. No `SaveManager.init`, no save files, no sound, no events: only the engine's rules, the
 * scene's throwaway game and the mat drawing it.
 */
/**
 * Wait for the next turn of the event loop. A message, not a timer: a hidden page's timers are
 * slowed to one a second, and the mat would take minutes to make.
 */
function nextTurn() {
    return new Promise((resolve) => {
        const channel = new MessageChannel();
        channel.port1.onmessage = () => {
            channel.port1.close();
            resolve();
        };
        channel.port2.postMessage(null);
    });
}

async function boot() {
    const artReady = preloadGameArt();
    const fxReady = loadSpriteFxManifest();

    SettingsManager.init();
    document.body.dataset.font = SettingsManager.get('ui.fontFamily') || 'silkscreen';
    document.body.dataset.allcaps = SettingsManager.get('ui.allCaps') !== false ? 'true' : 'false';
    EngineBootstrap.init();

    // Hidden or minimised, the mat stops drawing (as the game's does) and the scene stops playing.
    installDrawingPause();
    let minimised = false;
    const quiet = () => setScenePaused(document.hidden || minimised);
    document.addEventListener('visibilitychange', quiet);
    window.addEventListener(WINDOW_MINIMISED_EVENT, (e) => {
        minimised = e.detail === true;
        quiet();
    });

    // Made in steps, the title's page drawing and answering clicks between them: one page, one thread.
    const started = performance.now();
    const summary = await buildSceneInSteps(undefined, nextTurn);
    const buildMs = Math.round(performance.now() - started);

    await Promise.all([artReady, fxReady]);
    const root = createRoot(document.getElementById('landing-root'));
    root.render(createElement(LandingMat));
    quiet();
    startScene();

    // What the page made and refused, for the checks run on it (nothing reads it in play).
    window.__landingScene = {
        summary, buildMs, refusedWrites,
        paused: isScenePaused, ticks: sceneTicks, heroes: sceneHeroes,
        stop: () => {
            stopScene();
            root.unmount();
        }
    };
    // Two frames: the first lays the mat out, the second has it painted.
    requestAnimationFrame(() => requestAnimationFrame(() => {
        window.frameElement?.dispatchEvent(new Event(LANDING_READY_EVENT));
    }));
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
