import { useEffect, useRef } from 'react';
import { startLandingScene, stopLandingScene } from './landingSceneHost.js';

/**
 * Behind the title: the live mat (`landingSceneHost.js`), over the dark the title had before, and
 * dimmed a little so the title's windows stay the thing to read. Until the mat is drawn, and if it
 * never is, only the dark shows. Mounted by the slot screen beneath its title, so it stays put
 * while the new-game screen comes and goes.
 */
export function LandingSceneLayer() {
    const boxRef = useRef(null);
    useEffect(() => {
        const frame = startLandingScene(boxRef.current);
        return () => { stopLandingScene(frame); };
    }, []);
    return (
        <div data-landing-scene aria-hidden="true" className="fixed inset-0 z-(--z-modal) bg-[#0a0a0a] pointer-events-none select-none">
            <div ref={boxRef} className="absolute inset-0" />
            <div className="absolute inset-0 bg-black/25" />
        </div>
    );
}
