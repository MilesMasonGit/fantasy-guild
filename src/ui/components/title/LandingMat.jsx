import { useEffect, useState } from 'react';
import { DeckDndProvider } from '../../dnd/DndKit.jsx';
import { Board } from '../board/Board.jsx';
import { useMatSize } from '../../hooks/useMatSize.js';

/**
 * The zoom that makes a `natW` × `natH` mat cover a `vw` × `vh` screen, in the steps the mat zooms
 * by (hundredths, rounded up so no edge shows).
 */
export function coverZoom(vw, vh, natW, natH) {
    if (!vw || !vh || !natW || !natH) return 1;
    return Math.ceil(Math.max(vw / natW, vh / natH) * 100) / 100;
}

function useViewport() {
    const read = () => ({ width: window.innerWidth || 0, height: window.innerHeight || 0 });
    const [size, setSize] = useState(read);
    useEffect(() => {
        const onResize = () => setSize(read());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);
    return size;
}

/**
 * The live mat behind the title, drawn by the game's own `Board` and filling the screen edge to
 * edge. `Board` fits the mat inside its box, so the box is made the size the mat covers the
 * screen at, centred and cropped. Nothing here answers the pointer: the frame it is shown in
 * takes none (`LandingSceneLayer.jsx`).
 */
export function LandingMat() {
    const view = useViewport();
    const mat = useMatSize();
    const zoom = coverZoom(view.width, view.height, mat.w, mat.h);
    // ⚠️ One pixel over: the fit rounds its zoom down to the hundredth, and a box of exactly the
    // zoomed size can measure a hair under it.
    const width = Math.ceil(mat.w * zoom) + 1;
    const height = Math.ceil(mat.h * zoom) + 1;
    return (
        <DeckDndProvider>
            <div data-landing-mat className="fixed inset-0 overflow-hidden bg-[#0a0a0a]">
                {/* `Board` fits the mat to its box padding and all, the padding left to overhang. */}
                <div
                    className="absolute"
                    style={{
                        width,
                        height,
                        left: Math.round((view.width - width) / 2),
                        top: Math.round((view.height - height) / 2)
                    }}
                >
                    <Board />
                </div>
            </div>
        </DeckDndProvider>
    );
}
