import { BANNER_KINDS, bannerText } from './bannerKinds.js';

/**
 * The banners: what the player must not miss. Every banner is in one list, newest first.
 *
 * Two places show them. A banner about a hero (`aboutHero` kinds: a level-up's unlocks, a fight
 * lost, a hero joining) rises over that hero in the hero bar, stays up for {@link UP_MS} (longer
 * while hovered, {@link hold}) and sinks back, staying in the list as that hero's: the hero's
 * level-up bubble brings them all up again ({@link recallHero}) and clears them
 * ({@link clearHero}). Any other banner sits at the top centre: a milestone (a place settled, an
 * event arriving) leaves the list once its time is up, with no history; a problem stays until
 * clicked or until its owner finds it fixed ({@link revise}).
 *
 * Two banners from one moment share a `groupKey` and are always one banner; a lasting condition
 * (`mergeShown`, the Bank full) folds into the one in the list. A merge raises the banner again.
 *
 * The sound a banner makes as it is raised is a hook ({@link setOnShow}).
 */

/** How long a banner stays up by itself before it sinks back or leaves. */
export const UP_MS = 5000;
/** How long a banner stays up once the pointer leaves it. */
export const LINGER_MS = 1500;

let nextId = 1;
/** Every banner in the list, newest first. */
let shown = [];
let version = 0;
const listeners = new Set();
let onShow = null;
let timer = null;
/** `getView`'s last answer, kept while the list is the same. */
let view = null;

/** Called with each banner as it is raised (not for one put back silently). */
export function setOnShow(fn) {
    onShow = fn || null;
}

function emit() {
    version++;
    schedule();
    for (const fn of [...listeners]) fn();
}

export function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}

export function getVersion() {
    return version;
}

const subjectKey = (s) => `${s.type}:${s.id}`;

function unionSubjects(a = [], b = []) {
    const seen = new Map();
    for (const s of [...a, ...b]) if (s && s.id != null) seen.set(subjectKey(s), s);
    return [...seen.values()];
}

/** The hero a banner rises from: its first hero subject, for a kind about a hero. */
function heroOfBanner(kind, subjects) {
    if (!BANNER_KINDS[kind]?.aboutHero) return null;
    return subjects.find(s => s?.type === 'hero')?.id ?? null;
}

/**
 * Whether a banner leaves by itself once its time is up: a hero's sinks back, a milestone at the
 * top centre goes; a problem there stays until clicked or fixed.
 */
const timed = (b) => b.heroId != null || b.tone !== 'problem';

/**
 * `quiet`: put back, not news. A hero's waits sunk in that hero's list; any other is up at once,
 * without its sound.
 */
function build({ kind, parts = {}, groupKey = null, sprite = null, subjects = [] }, quiet = false, now = Date.now()) {
    const def = BANNER_KINDS[kind];
    const who = unionSubjects(subjects);
    const heroId = heroOfBanner(kind, who);
    const b = {
        id: nextId++,
        kind,
        tone: def.tone,
        parts,
        groupKey,
        sprite,
        subjects: who,
        heroId,
        quiet,
        up: !(quiet && heroId != null),
        upUntil: null,
        held: false,
        recalled: false,
        ...bannerText(kind, parts)
    };
    if (b.up && timed(b)) b.upUntil = now + UP_MS;
    return b;
}

function mergeInto(old, incoming, now) {
    const def = BANNER_KINDS[old.kind];
    const parts = def.merge ? def.merge(old.parts, incoming.parts || {}) : { ...old.parts, ...(incoming.parts || {}) };
    const subjects = unionSubjects(old.subjects, incoming.subjects);
    return {
        ...old,
        parts,
        subjects,
        heroId: old.heroId ?? heroOfBanner(old.kind, subjects),
        up: true,
        upUntil: timed(old) && !old.recalled ? now + UP_MS : old.upUntil,
        ...bannerText(old.kind, parts)
    };
}

const isProblem = (b) => BANNER_KINDS[b.kind]?.tone === 'problem';

function show(b, silent = false) {
    shown = [b, ...shown];
    if (!silent) onShow?.(b);
}

/** What time is up at `now`: a hero's banner sinks, any other leaves. */
function expire(now) {
    let changed = false;
    const next = [];
    for (const b of shown) {
        if (!b.up || b.held || b.recalled || b.upUntil == null || b.upUntil > now) {
            next.push(b);
            continue;
        }
        changed = true;
        if (b.heroId != null) next.push({ ...b, up: false, upUntil: null });
    }
    if (!changed) return;
    shown = next;
    emit();
}

/** One timer for the next banner whose time runs out. */
function schedule() {
    if (timer) clearTimeout(timer);
    timer = null;
    let due = Infinity;
    for (const b of shown) {
        if (b.up && !b.held && !b.recalled && b.upUntil != null && b.upUntil < due) due = b.upUntil;
    }
    if (due === Infinity || typeof setTimeout === 'undefined') return;
    timer = setTimeout(() => {
        timer = null;
        expire(Date.now());
    }, Math.max(0, due - Date.now()));
    // A headless run never waits on a banner.
    timer?.unref?.();
}

/**
 * Raise a banner, or fold it into one it belongs with.
 * @param {{kind: string, parts?: object, groupKey?: string, sprite?: object,
 *   subjects?: {type: 'hero'|'token', id: string}[]}} input
 * @param {{silent?: boolean, mute?: boolean}} [options] `silent`: no sound; a hero's banner goes
 *   straight into that hero's list without rising (a banner put back, or news the summary already
 *   told). `mute`: no sound, but raised as news (one of several raised at once, the first sounding)
 * @returns {number|null} the id of the banner that now says it
 */
export function push(input, { silent = false, mute = false } = {}) {
    const def = BANNER_KINDS[input?.kind];
    if (!def) return null;
    const now = Date.now();

    const sameGroup = (b) => input.groupKey != null && b.groupKey === input.groupKey;
    const target = shown.find(sameGroup) || (def.mergeShown ? shown.find(b => b.kind === input.kind) : null);

    if (target) {
        const next = mergeInto(target, input, now);
        if (silent && !target.up) {
            next.up = false;
            next.upUntil = null;
        }
        shown = shown.map(b => (b === target ? next : b));
        emit();
        return next.id;
    }

    const b = build(input, silent, now);
    show(b, silent || mute);
    emit();
    return b.id;
}

/** A click: the banner goes. */
export function dismiss(id) {
    const before = shown.length;
    shown = shown.filter(b => b.id !== id);
    if (shown.length !== before) emit();
}

/**
 * The pointer on a banner (`on`) keeps it up; off it, the banner stays {@link LINGER_MS} more
 * (or what was left of its time, if longer).
 */
export function hold(id, on) {
    const target = shown.find(b => b.id === id);
    if (!target || target.held === !!on) return;
    const next = { ...target, held: !!on };
    if (!on && next.up && timed(next)) next.upUntil = Math.max(next.upUntil ?? 0, Date.now() + LINGER_MS);
    shown = shown.map(b => (b === target ? next : b));
    emit();
}

/** Every banner of one hero, newest first, up or sunk. */
export function heroBanners(heroId) {
    return shown.filter(b => b.heroId != null && b.heroId === heroId);
}

/** Bring every banner of `heroId` back up, to stay until {@link clearHero}. @returns how many */
export function recallHero(heroId) {
    let n = 0;
    shown = shown.map(b => {
        if (b.heroId == null || b.heroId !== heroId) return b;
        n++;
        return { ...b, up: true, recalled: true, upUntil: null };
    });
    if (n) emit();
    return n;
}

/** Clear every banner of `heroId`, up or sunk. */
export function clearHero(heroId) {
    const before = shown.length;
    shown = shown.filter(b => b.heroId == null || b.heroId !== heroId);
    if (shown.length !== before) emit();
}

/**
 * Take back the banner of `groupKey` as if it had been clicked: an event's, once its Token has
 * left the mat. Nothing when there is none.
 */
export function withdraw(groupKey) {
    if (groupKey == null) return;
    const before = shown.length;
    shown = shown.filter(b => b.groupKey !== groupKey);
    if (shown.length !== before) emit();
}

/**
 * Turn the banner of `groupKey` into another kind in place, keeping its spot in the list: an
 * event's arrival banner, still up when its Token leaves, says so instead. Its subjects go, since
 * there is nothing left to point to. Nothing when there is none.
 * @returns {boolean} whether there was one
 */
export function convert(groupKey, { kind, parts = {}, groupKey: nextKey = groupKey } = {}) {
    const def = BANNER_KINDS[kind];
    const target = groupKey != null && def ? shown.find(b => b.groupKey === groupKey) : null;
    if (!target) return false;
    const next = { ...target, kind, tone: def.tone, parts, groupKey: nextKey, subjects: [], ...bannerText(kind, parts) };
    shown = shown.map(b => (b === target ? next : b));
    emit();
    return true;
}

/** Whether any banner of `kind` is up. */
export function hasKind(kind) {
    return shown.some(b => b.kind === kind);
}

/**
 * Rewrite every banner of `kind` from what still stands: `fn(parts)` returns the parts to keep
 * (the same object when nothing changed), or null when nothing is left to say, and that banner
 * goes as if clicked.
 */
export function revise(kind, fn) {
    let changed = false;
    const next = [];
    for (const b of shown) {
        if (b.kind !== kind) {
            next.push(b);
            continue;
        }
        const parts = fn(b.parts);
        if (parts === b.parts) {
            next.push(b);
            continue;
        }
        changed = true;
        if (parts != null) next.push({ ...b, parts, ...bannerText(kind, parts) });
    }
    if (!changed) return;
    shown = next;
    emit();
}

/**
 * What is on screen: `shown` every banner in the list (newest first), `top` those up at the top
 * centre, `heroes` each hero's banners up (by hero id, newest first), and whether a problem is
 * among them all. The same object until the list changes.
 */
export function getView() {
    if (view?.of === shown) return view;
    const top = [];
    const heroes = new Map();
    for (const b of shown) {
        if (b.heroId == null) top.push(b);
        else if (b.up) heroes.set(b.heroId, [...(heroes.get(b.heroId) || []), b]);
    }
    view = { of: shown, shown, top, heroes, problem: shown.some(isProblem) };
    return view;
}

/** Every banner up (tests and the dev page). */
export function getAll() {
    return [...shown];
}

const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

/**
 * The unclicked banners a save keeps (kinds marked `kept`), oldest first:
 * `[{ kind, parts, sprite, subjects }]`, copies. A banner's `groupKey` is not kept: it joins
 * banners of one moment, and a later run's keys start again.
 */
export function serializeKept() {
    return [...shown].reverse()
        .filter(b => BANNER_KINDS[b.kind]?.kept)
        .map(b => JSON.parse(JSON.stringify({ kind: b.kind, parts: b.parts, sprite: b.sprite, subjects: b.subjects })));
}

/**
 * Put a save's kept banners back, silently, in the order they stood. Malformed
 * entries are skipped: a banner is never a reason for a load to fail.
 */
export function restore(list) {
    if (!Array.isArray(list)) return;
    for (const entry of list) {
        if (!isPlainObject(entry) || !BANNER_KINDS[entry.kind]?.kept) continue;
        let b;
        try {
            b = build({
                kind: entry.kind,
                parts: isPlainObject(entry.parts) ? entry.parts : {},
                sprite: isPlainObject(entry.sprite) ? entry.sprite : null,
                subjects: Array.isArray(entry.subjects) ? entry.subjects.filter(isPlainObject) : []
            }, true);
        } catch {
            continue;
        }
        show(b, true);
    }
    emit();
}

/** Forget every banner (a new game or another save loaded). */
export function reset() {
    shown = [];
    emit();
}
