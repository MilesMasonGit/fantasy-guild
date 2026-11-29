// Landmarks: the endgame sites, which the Starter Camp puts down

import { isLandmarkType } from '../../config/registries/tokenRegistry.js';

/**
 * A landmark is a Token whose type is marked `landmark` in the CMS: one of the endgame sites, one
 * per skill, standing in the Starter Camp from the first minute. It counts toward the Token cap like
 * any placed Token (`MatCap`), is never pushed by an arrival (`MatPlacement`) and cannot be
 * demolished (`Demolition.canDemolish`). The player may move it, as every Token (`Movable`).
 *
 * The one exception is the owner laying out the Starter Camp: the dev layout tool
 * ({@link setLayoutEditing}) lets landmarks, and the Tokens the camp laid, be taken off the mat
 * while it is on (`LeaveMatControl`'s Remove now). Never saved.
 */

let layoutEditing = false;
const layoutListeners = new Set();

/** Whether `instance` is a landmark. */
export function isLandmark(instance) {
    return isLandmarkType(instance?.typeId);
}

/** Dev only (the QA panel's Starter Camp tools): let the owner remove landmarks and the camp's Tokens. */
export function setLayoutEditing(on) {
    const next = !!on;
    if (next === layoutEditing) return;
    layoutEditing = next;
    for (const listener of layoutListeners) listener();
}

/** Whether the dev layout tool is on. */
export function isLayoutEditing() {
    return layoutEditing;
}

/**
 * Be told when the dev layout tool is switched on or off. Returns the unsubscribe. A Token's card
 * shows its Remove now button only while it is on (`LeaveMatControl`), so it needs telling.
 */
export function onLayoutEditingChange(listener) {
    layoutListeners.add(listener);
    return () => layoutListeners.delete(listener);
}
