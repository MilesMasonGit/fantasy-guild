// The drag bench's pure parts: options, the per-kind summary and the failure grouping. Unit-tested
// in src/tests/BenchDrag.test.js.

import { quantile } from '../lib/stats.mjs';
import { parseSlowdownTarget } from './slowdown.mjs';
import { ENVELOPE_SCENE, ENVELOPE_SCENE_NAMES } from './drawLib.mjs';

/** Drag kinds, in run order, and what each needs open. */
export const KINDS = [
    { id: 'dockHero', label: 'hero dock → mat', needs: 'mat' },
    { id: 'flag', label: 'flag → mat', needs: 'mat' },
    { id: 'token', label: 'Token → mat', needs: 'mat' },
    { id: 'shop', label: 'Shop row → mat', needs: 'shop' },
    { id: 'equip', label: 'Bank item → dock hero', needs: 'bank' }
];

export const EXIT = { OK: 0, BELOW_100: 1, BENCH_FAILED: 3 };

export function parseArgs(argv) {
    const args = { n: 50, build: 'perf', buildFirst: true, cpu: 1, overlays: true, kinds: null, port: null, board: 'S2', slowdownTarget: null };
    for (const a of argv) {
        const [key, ...rest] = a.replace(/^--/, '').split('=');
        const value = rest.join('=');
        switch (key) {
            case 'n': {
                const n = Math.floor(Number(value));
                if (!(n >= 1)) throw new Error('--n needs a whole number of drags per kind, e.g. --n=20');
                args.n = n;
                break;
            }
            case 'dev': args.build = 'dev'; break;
            case 'no-build': args.buildFirst = false; break;
            case 'cpu': {
                const c = Number(value);
                if (!(c >= 1)) throw new Error('--cpu needs a slowdown rate ≥ 1');
                args.cpu = c;
                break;
            }
            case 'slowdown-target': args.slowdownTarget = parseSlowdownTarget(value); break;
            case 'no-overlays': args.overlays = false; break;
            case 'kinds': {
                const ids = value.split(',').map(s => s.trim()).filter(Boolean);
                const bad = ids.filter(id => !KINDS.some(k => k.id === id));
                if (bad.length) throw new Error(`unknown kind ${bad.join(', ')}; known: ${KINDS.map(k => k.id).join(', ')}`);
                args.kinds = ids;
                break;
            }
            case 'board': {
                const envelope = ENVELOPE_SCENE.test(value.toLowerCase());
                if (!envelope && !['S2', 'S3', 'camp128'].includes(value)) throw new Error(`--board is S2 (realistic, the default), S3 (torture), camp128 or ${ENVELOPE_SCENE_NAMES}`);
                args.board = envelope ? value.toLowerCase() : value;
                break;
            }
            case 'port': args.port = Math.floor(Number(value)) || null; break;
            default: throw new Error(`unknown option --${key} (see bench/README.md)`);
        }
    }
    return args;
}

/**
 * Why one attempt failed, as a short cause plus what was under the pointer at the press. The
 * grouping key: the same blocker failing the same way is one line in the report.
 */
export function failureCause(a) {
    if (a.skipped) return `skipped: ${a.skipped}`;
    if (a.error) return `bench error: ${a.error}`;
    const why = pressTakenBy(a) ?? flagPressWhy(a);
    const tail = why ? ` · ${why}` : '';
    if (!a.pickedUp) return `never picked up · under the pointer: ${a.under?.identity ?? '?'}${tail}`;
    if (a.wrongThing) return `picked up the wrong thing (${String(a.inHand).split(' ')[0]}) · under the pointer: ${a.under?.identity ?? '?'}${tail}`;
    if (a.stuck) return 'picked up, but the drag never ended';
    const room = roomNote(a.target);
    const refusal = (a.notes || []).find(n => /^(warning|error)/.test(n));
    if (refusal) return `dropped, refused by the game: ${refusal.replace(/^\w+: /, '')}${room}`;
    if (a.dropSound === 'unassign') {
        const other = a.underTarget?.droppables?.length ? ` · other drop targets there: ${a.underTarget.droppables.slice(0, 3).join(', ')}` : '';
        return `dropped, no target took it · under the drop point: ${a.underTarget?.identity ?? '?'}${other}${room}`;
    }
    return `dropped, state not as intended: ${a.detail ?? '?'}${a.dropSound ? ` (drop sound ${a.dropSound})` : ''}${room}`;
}

/**
 * For a drop that puts a Token down: whether the game had room for it at the target, at the pick
 * (`target.room`) and just before the release (`target.roomAtRelease`), both `dragKit.roomAt`.
 * Empty when neither was read (another kind, or a build that cannot be asked).
 */
export function roomNote(target) {
    // A grouping key: how far a drop would be nudged stays in the JSON (`nudge`), not in the line.
    const said = (r) => (r == null ? '?' : r.fits ? 'room' : 'no room');
    if (target?.room == null && target?.roomAtRelease == null) return '';
    return ` · at the aim: ${said(target.room)} at the pick, ${said(target.roomAtRelease)} at the release`;
}

/**
 * What took the press, when it is not what the bench read under the pointer just before it
 * (`a.pressedOn`, the element the browser hit at the press, `dragKit`'s probe): something that rose
 * or slid over the source in between, such as a banner. Null when the press found what the read
 * did, or the flag itself; then the reading at the press ({@link flagPressWhy}) stands.
 */
export function pressTakenBy(a) {
    const on = a.pressedOn;
    if (!on || on === a.under?.identity) return null;
    if (a.source?.heroId != null && on === `[data-flag=${a.source.heroId}]`) return null;
    return `the press landed on ${on} instead`;
}

/** A hero figure takes a press where its art's alpha is at least this (`alphaHitTest.js`). */
export const SOLID_ALPHA = 25;

/**
 * Why a press on a flag did not pick that flag up, from what was there at the press
 * (`a.under.press`) and at the pick (`a.source.scene.atPick`), both `dragKit.pressScene`: what
 * changed between the two (a hero walked over it, a Token arrived or is still sliding in), the
 * flags letting the pointer through to a Token, or, when nothing explains it, a game fault.
 * Null for a drag that pressed no flag.
 */
export function flagPressWhy(a) {
    const at = a.under?.press;
    if (!at) return null;
    const pick = a.source?.scene?.atPick;
    const solid = (h) => h.alpha >= SOLID_ALPHA;
    const over = (at.others || []).filter(h => solid(h) && (at.flagZ == null || h.z > at.flagZ));
    if (over.length) {
        const h = over[0];
        const before = pick?.others?.some(o => o.id === h.id && solid(o));
        return `hero ${h.id} drawn solid over the flag there${before ? '' : ', not at the pick'}`;
    }
    const tok = at.engineToken;
    if (tok && !(at.drawnTokens || []).includes(tok)) return `the game has Token ${tok} there, drawn elsewhere (sliding, walking or arriving)`;
    if (tok) return `on Token ${tok}'s body${at.flagYields ? ', the flags letting the pointer through' : ''}${pick?.engineToken === tok ? '' : ', not there at the pick'}`;
    if (at.flagYields) return 'the flags letting the pointer through, no Token there: a game fault';
    if (!at.flagOnTop) return 'something else on top of the flag there';
    if (at.own) return `the flag on top, its own hero ${solid(at.own) ? 'solid' : 'see-through'} there: a game fault`;
    return 'the flag on top, nothing over it: a game fault';
}

/** The three phases of a drag whose frames are timed (`dragKit.mjs`, `dragFrames`). */
export const PHASES = ['pickup', 'carry', 'drop'];

/** A frame longer than this is a visible hitch: a missed frame at 60 Hz. */
export const STALL_MS = 16.7;

/**
 * Per phase, over every drag that has that phase's frames: the longest frame of all, the median
 * of each drag's longest frame, how many frames ran over {@link STALL_MS} out of how many, and in
 * how many drags.
 */
export function stallSummary(attempts) {
    const out = {};
    for (const phase of PHASES) {
        const per = attempts.map(a => a.frames?.[phase]).filter(Boolean);
        const maxes = per.map(p => p.maxMs).sort((x, y) => x - y);
        out[phase] = {
            drags: per.length,
            frames: per.reduce((s, p) => s + p.frames, 0),
            worstMs: maxes.length ? maxes[maxes.length - 1] : null,
            medianMaxMs: maxes.length ? quantile(maxes, 0.5) : null,
            over16: per.reduce((s, p) => s + p.over16, 0),
            dragsWithStall: per.filter(p => p.over16 > 0).length
        };
    }
    return out;
}

/** One phase's two report cells: `worst / median-of-longest ms` and `over / frames (drags)`. */
export function stallCells(phase) {
    if (!phase?.drags) return ['—', '—'];
    const ms = (v) => (Number.isFinite(v) ? v.toFixed(0) : '—');
    return [`${ms(phase.worstMs)} / ${ms(phase.medianMaxMs)}`, `${phase.over16} / ${phase.frames} (${phase.dragsWithStall})`];
}

/** Per kind: attempts, successes, %, pickup delay p50/p95, frame stalls per phase, and grouped failure causes. */
export function summarise(attempts) {
    const tried = attempts.filter(a => !a.skipped);
    const ok = tried.filter(a => a.ok);
    const delays = tried.map(a => a.pressToStartMs).filter(Number.isFinite).sort((x, y) => x - y);
    const fromThreshold = tried.map(a => a.thresholdToStartMs).filter(Number.isFinite).sort((x, y) => x - y);
    const causes = new Map();
    for (const a of attempts) {
        if (a.ok) continue;
        const c = failureCause(a);
        const entry = causes.get(c) || { cause: c, count: 0, example: null };
        entry.count++;
        if (!entry.example) entry.example = { source: a.source, under: a.under, pressedOn: a.pressedOn, inHand: a.inHand, notes: a.notes, detail: a.detail };
        causes.set(c, entry);
    }
    return {
        attempts: tried.length,
        skipped: attempts.length - tried.length,
        successes: ok.length,
        successPct: tried.length ? Math.round((1000 * ok.length) / tried.length) / 10 : null,
        pickupP50: delays.length ? quantile(delays, 0.5) : null,
        pickupP95: delays.length ? quantile(delays, 0.95) : null,
        thresholdP50: fromThreshold.length ? quantile(fromThreshold, 0.5) : null,
        thresholdP95: fromThreshold.length ? quantile(fromThreshold, 0.95) : null,
        stalls: stallSummary(tried),
        failures: [...causes.values()].sort((a, b) => b.count - a.count)
    };
}

/** Exit 1 when any kind (in any pass) is below 100 %, or had nothing it could try. */
export function exitCode(summaries, benchFailed = false) {
    if (benchFailed) return EXIT.BENCH_FAILED;
    const below = Object.values(summaries).some(s => s.attempts === 0 || s.successes < s.attempts);
    return below ? EXIT.BELOW_100 : EXIT.OK;
}

/**
 * The pointer path of one drag: a few steps under the 8 px activation distance, one past it,
 * then eased steps to the target and a short wiggle there (dnd-kit hit-tests on pointer moves).
 */
export function dragPath(from, to, steps = 10) {
    const pts = [];
    const dx = to.x - from.x, dy = to.y - from.y;
    const len = Math.hypot(dx, dy) || 1;
    const ux = dx / len, uy = dy / len;
    pts.push({ x: from.x + ux * 3, y: from.y + uy * 3 });
    pts.push({ x: from.x + ux * 12, y: from.y + uy * 12 });
    for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const e = t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2;
        pts.push({ x: from.x + dx * e, y: from.y + dy * e });
    }
    pts.push({ x: to.x + 2, y: to.y + 1 });
    pts.push({ x: to.x, y: to.y });
    return pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }));
}
