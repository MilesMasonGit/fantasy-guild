// a Laboratory's study: the mastery XP it gives the studied kind, and an older save's pick of one Token read as its kind

import { masteryXpPerStudy } from '../../config/registries/masteryLadderRegistry.js';
import { EventBus } from '../core/EventBus.js';
import { ENGINE_EVENTS } from '../core/engineEvents.js';
import { BOARD_EVENTS } from './boardEvents.js';
import * as BoardState from './BoardState.js';
import * as Laboratories from './Laboratories.js';
import * as Mastery from '../progression/Mastery.js';

/**
 * The write side of a Laboratory (`Laboratories.js` reads): what a finished study cycle does, from
 * `BoardRunner.completeCycle`, with the study the resolver handed it (`io.study`: `{ nodeId, kind }`).
 * The studied kind gains the ladder file's mastery XP a study (`Mastery.addXp`), a ladder step
 * reached putting its buff on every Token of the kind; said as `BOARD_EVENTS.STUDIED`. A failed
 * cycle learns nothing; an Echo learns once more. The studied Token is never touched.
 */

/** A finished study's mastery XP to its kind, and its word. Returns the kind's standing after it. */
export function land(lab, study, heroId = null) {
    if (!study?.kind) return null;
    const result = Mastery.addXp(study.kind, masteryXpPerStudy(), { heroId, instanceId: lab?.id ?? null });
    if (!result) return null;
    EventBus.publish(BOARD_EVENTS.STUDIED, {
        instanceId: lab.id, typeId: lab.typeId, nodeId: study.nodeId, kind: study.kind,
        kindName: Mastery.kindName(study.kind), gained: result.gained, xp: result.xp, level: result.level, heroId: heroId || null
    });
    return result;
}

/**
 * A save from before Laboratories picked a kind holds the id of one Token (`studies`): it becomes
 * that Token's kind while the Token is on the mat, else nothing chosen.
 * @returns {number} how many Laboratories were read so
 */
export function adoptOlderPicks() {
    let changed = 0;
    for (const lab of Laboratories.laboratoriesOnMat()) {
        if (!('studies' in lab)) continue;
        const token = typeof lab.studies === 'string' ? BoardState.getTokenById(lab.studies) : null;
        const kind = token ? Mastery.kindOf(token) : null;
        if (typeof lab.studyKind !== 'string' && kind) lab.studyKind = kind;
        delete lab.studies;
        changed++;
    }
    return changed;
}

let unsubscribers = [];

/** Read older picks on each load; `init` is idempotent across reloads and tests. */
export function init() {
    teardown();
    unsubscribers.push(EventBus.subscribe(ENGINE_EVENTS.GAME_LOADED, () => adoptOlderPicks()));
}

export function teardown() {
    for (const off of unsubscribers) off();
    unsubscribers = [];
}
