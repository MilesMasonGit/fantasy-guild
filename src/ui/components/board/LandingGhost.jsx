import { memo, useLayoutEffect, useRef } from 'react';
import { useActiveDrag } from '../../dnd/DndKit.jsx';
import { DRAG_KIND } from '../../dnd/dragConstants.js';
import { matW } from '../../../config/matGeometry.js';
import { matRectForDrag } from './matPoint.js';
import { useTokenDragLanding } from './MatRings.jsx';
import { createGhostSnap } from './ghostSnap.js';
import { forgetLanding } from './dragLanding.js';

/**
 * The Token in the hand is drawn where it would really land (`useTokenDragLanding`): on the cursor
 * while there is room there, on the nudged spot beside a crowd, and on the last legal spot when
 * none is in reach (a Dock over dry land). The cursor itself stays free. Nothing is drawn here: the
 * drag library's ghost is moved, straight on its element, onto the landing (`ghostSnap.js`).
 * An enemy in a fight is never lifted (`DRAG_KIND.UNMOVABLE`): its ghost stays on the cursor.
 */
export const LandingGhost = memo(function LandingGhost({ matRef }) {
    const { isDragging, activePayload } = useActiveDrag();
    if (!isDragging || activePayload?.kind !== DRAG_KIND.TOKEN) return null;
    return <GhostOnLanding session={activePayload} matRef={matRef} />;
});

// The box round the ghost's picture in the drag overlay (`DndKit.jsx`): moving it leaves the
// pickup flight, played on the element inside it, to play on from the landing.
const SELECTOR = '[data-carried-ghost]';

function GhostOnLanding({ session, matRef }) {
    const landing = useTokenDragLanding(matRef);
    const snapRef = useRef(null);

    useLayoutEffect(() => {
        const snap = createGhostSnap(SELECTOR);
        snapRef.current = snap;
        return () => {
            snap.stop();
            snapRef.current = null;
            forgetLanding();
        };
    }, [session]);

    useLayoutEffect(() => {
        const el = matRef?.current || null;
        const rect = landing && !landing.free && el ? matRectForDrag(el, session) : null;
        const s = rect ? rect.width / matW() : 0;
        snapRef.current?.stand(rect ? { x: rect.left + landing.x * s, y: rect.top + landing.y * s } : null);
    }, [landing, session, matRef]);

    return null;
}
