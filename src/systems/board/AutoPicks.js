// a Hideout or Laboratory with nothing ever picked takes the only target in its reach by itself

import * as Hideouts from './Hideouts.js';
import * as Laboratories from './Laboratories.js';
import * as Demolition from './Demolition.js';
import * as Hand from './Hand.js';

/**
 * The target selector's auto-pick. A Hideout (its camp) or a Laboratory (its kind) that has never
 * had a pick written takes the one option in its reach as soon as it is the only one, through the
 * station's own writer (`Hideouts.setTarget`, `Laboratories.setStudyKind`), so the pick is saved,
 * caught up and read exactly as the player's own. A second option arriving later changes nothing:
 * the station has a pick now.
 *
 * ⚠️ Only a station whose pick field was never written is touched. A kept pick that fails for now
 * (its camp dragged away, its kind's Tokens resting, above the Laboratory's level) is the player's
 * or an earlier auto-pick's, and stays until the player picks again.
 *
 * Nothing is picked while the station or any option is in the player's hand: a Hideout carried past
 * a camp, or a camp carried past a Hideout, picks only once it is put down.
 *
 * Run once a tick, before Flags (`BoardRunner.tick`), so a hero sent to a station that picked this
 * tick claims it the same tick, live and in a catch-up alike.
 */

/** Whether a station is one the auto-pick may write: on the mat as itself, not carried, not a demolition job. */
const mayPick = (station) => !Hand.isInHand(station.id) && !Demolition.isMarked(station);

/** The Hideout's only camp in reach, or null (none, several, or one being carried). */
function onlyCamp(hideout) {
    const camps = Hideouts.campsInReach(hideout);
    return camps.length === 1 && !Hand.isInHand(camps[0].id) ? camps[0] : null;
}

/** The Laboratory's only kind it may study in reach, or null (none, several, or a Token of it being carried). */
function onlyKind(lab) {
    const kinds = Laboratories.candidatesOf(lab).filter(c => c.refusal === null);
    if (kinds.length !== 1) return null;
    return kinds[0].tokens.some(t => Hand.isInHand(t.id)) ? null : kinds[0].kind;
}

/**
 * Give every Hideout and Laboratory that has never picked the one option in its reach.
 * @returns {number} how many stations picked
 */
export function tick() {
    let picked = 0;
    for (const hideout of Hideouts.hideoutsOnMat()) {
        if (typeof hideout.stealFrom === 'string' || !mayPick(hideout)) continue;
        const camp = onlyCamp(hideout);
        if (camp && Hideouts.setTarget(hideout, camp.id)) picked++;
    }
    for (const lab of Laboratories.laboratoriesOnMat()) {
        if ((typeof lab.studyKind === 'string' && lab.studyKind) || !mayPick(lab)) continue;
        const kind = onlyKind(lab);
        if (kind && Laboratories.setStudyKind(lab, kind)) picked++;
    }
    return picked;
}
