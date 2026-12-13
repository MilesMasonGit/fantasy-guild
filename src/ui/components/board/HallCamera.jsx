import { useRef } from 'react';
import { createPortal } from 'react-dom';
import { phaseAfter, useCameraGlide, useCameraPhase } from '../../hooks/useCameraGlide.js';

/** Where the camera is: on the mat, gliding up to the Hall's sky, on the sky, or gliding back down. */
export const CAMERA = Object.freeze({ MAT: 'mat', TO_SKY: 'to-sky', SKY: 'sky', TO_MAT: 'to-mat' });
const PLACES = Object.freeze({ near: CAMERA.MAT, toFar: CAMERA.TO_SKY, far: CAMERA.SKY, toNear: CAMERA.TO_MAT });

/** Where the camera heads when the Hall opens (`open`) or closes; `still` is reduced motion. */
export const cameraAfter = (phase, open, still) => phaseAfter(PLACES, phase, open, still);

/** The sky lies one column height above the mat. */
const columnHeight = (camera) => camera.offsetHeight;

/**
 * The camera over the mat's column: the Guild Hall's night sky lies above the wood table, one
 * column height up. Opening the Hall glides the camera up from the mat to the sky and closing
 * glides it back down. Two layers move, by the same compositor transform from the same frame:
 * this wrapper (the mat, and the Hall's screen laid above it) and the backdrop under the whole
 * screen (the sky over the wood), so the nav stays put over a world that moves. No layout and no
 * React render while they move: the mat is neither redrawn nor measured again. A click or a key
 * finishes a glide; reduced motion swaps at once.
 *
 * At rest each side is drawn as it is without the camera. On the mat nothing of the Hall is
 * mounted, styled or listening. On the sky the mat is gone, nothing is moved or promoted, and the
 * Hall's screen and its sky sit where they always have; they stay mounted through the arrival,
 * so the sky's drift runs on unbroken.
 *
 * @param {object} props
 * @param {boolean} props.open  whether the Hall screen is open
 * @param {boolean} [props.away]  another view replaced the Hall: no glide back to the mat
 * @param {React.ReactNode} props.sky  the Hall's sky, laid under the whole screen
 * @param {React.ReactNode} props.hall  the Hall's screen, laid over the column
 * @param {object} [props.table]  the wood's background style, as `tableAnchor` draws it
 * @param {{ current: HTMLElement | null }} [props.tableAnchor]  the element the wood is drawn on,
 *   as tall as this column; the moving backdrop is laid in it, under the nav and this column
 * @param {React.ReactNode} props.children  what lies on the mat's part of the table
 */
export const HallCamera = ({ open, away = false, sky, hall, table, tableAnchor, children }) => {
    const cameraRef = useRef(null);
    const tableRef = useRef(null);
    const [phase, setPhase] = useCameraPhase(PLACES, open, away);
    const { gliding, finish } = useCameraGlide({
        places: PLACES, phase, setPhase, cameraRef, layerRef: tableRef, farBelow: false, lengthOf: columnHeight
    });

    const skySide = phase !== CAMERA.MAT;
    const matSide = phase !== CAMERA.SKY;
    // Mid-glide the camera and the backdrop hold where the glide starts until the animation takes
    // over in the same frame; turning back, the animation in effect still holds them.
    const up = phase === CAMERA.TO_MAT;
    const tableHost = skySide ? tableAnchor?.current : null;
    return (
        <>
            {/* ⚠️ Clipped: the moved backdrop would otherwise make its host scrollable, and focus
                landing on the mat below would scroll the whole screen away. */}
            {tableHost && createPortal(
                <div aria-hidden="true" data-hall-backdrop className="absolute inset-0 overflow-clip pointer-events-none">
                    <div
                        ref={tableRef}
                        data-hall-table
                        className="absolute inset-x-0"
                        style={gliding
                            ? { top: '-100%', height: '200%', transform: up ? 'translateY(50%)' : 'translateY(0px)', willChange: 'transform' }
                            : { top: 0, height: '100%' }}
                    >
                        <div className="absolute inset-x-0" style={{ top: 0, height: gliding ? '50%' : '100%' }}>
                            {sky}
                        </div>
                        {gliding && (
                            <div
                                data-hall-wood
                                className="absolute inset-x-0"
                                style={{ ...table, backgroundPosition: '0px 0px', top: '50%', height: '50%' }}
                            />
                        )}
                    </div>
                </div>,
                tableHost
            )}
            <div
                ref={cameraRef}
                data-hall-camera={phase}
                className="flex-1 min-h-0 flex flex-col relative"
                style={gliding ? { transform: up ? 'translateY(100%)' : 'translateY(0px)', willChange: 'transform' } : undefined}
            >
                {/* The mat first: mid-glide both sides are laid, and code that looks up the board
                    by its marker (`data-board-origin`, which the upgrade web carries too) finds the mat. */}
                {matSide && children}
                {/* ⚠️ Clipped up and down to its own box: the chart is taller than the screen, and
                    mid-glide its overflow would draw over the mat. Sideways it runs on under the nav. */}
                {skySide && (
                    <div
                        data-hall-stage
                        className="absolute inset-x-0 flex overflow-y-clip overflow-x-visible"
                        style={{ top: gliding ? '-100%' : 0, height: '100%' }}
                    >
                        {hall}
                    </div>
                )}
            </div>
            {/* Over the moving camera, which is a stacking context of its own while it moves: a
                local layer of the column's, not a screen-level one. */}
            {gliding && (
                <div aria-hidden="true" data-hall-skip className="absolute inset-0 z-20 pointer-events-auto" onPointerDown={finish} />
            )}
        </>
    );
};
