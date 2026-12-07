import { ringShifts } from '../../utils/spriteFx.js';

const COPY_STYLE = Object.freeze({
    position: 'absolute',
    width: '100%',
    height: '100%',
    // ⚠️ Inherited, not repeated: a sheet's frame step writes only the ring's own
    // `background-position`, so the copies follow every frame with no write of their own.
    backgroundImage: 'inherit',
    backgroundSize: 'inherit',
    backgroundPosition: 'inherit',
    backgroundRepeat: 'inherit',
    imageRendering: 'inherit',
    pointerEvents: 'none'
});

/**
 * The copies that thicken an outline layer (`ringShifts`): children of the ring's own element,
 * each drawn one art pixel (`unit` CSS px) out. Nothing for a one-pixel outline.
 */
export function RingCopies({ thick, unit }) {
    if (!(unit > 0)) return null;
    return ringShifts(thick).map(([dx, dy]) => (
        <span
            key={`${dx},${dy}`}
            aria-hidden="true"
            data-ring-copy=""
            style={{ ...COPY_STYLE, left: dx * unit, top: dy * unit }}
        />
    ));
}
