// the mastery dial's pixels: a round ring of gold filling clockwise from the top as a kind nears its next level

/** The dial's size in art pixels; drawn at 2x, so 52 screen pixels across. */
export const DIAL_ART = 26;

/** Screen pixels per art pixel. */
export const DIAL_SCALE = 2;

/** The dial's colours, by part. */
export const DIAL_COLOUR = Object.freeze({
    edge: '#000000',
    track: '#2a2420',
    trough: '#0d0a08',
    gold: '#fbbf24',
    goldLight: '#fde68a',
    goldDark: '#b7791f'
});

/** How far round the ring is lit, 0 to 1: the XP into this level of the level's XP, all of it once mastered. */
export function dialProgress({ intoLevel, levelXp, mastered } = {}) {
    if (mastered) return 1;
    const need = Number(levelXp) || 0;
    if (!(need > 0)) return 0;
    return Math.max(0, Math.min(1, (Number(intoLevel) || 0) / need));
}

const memo = new Map();

/**
 * The dial at `progress` (0 to 1) as runs of art pixels, `{ x, y, w, colour }`, row by row: an outer
 * black edge, the ring (gold where lit, lighter at the top and darker at the foot, the dark track
 * elsewhere), an inner black edge and the dark middle the level is written on. Lit by whole art
 * pixels, so a pixel is gold once the progress reaches its angle.
 */
export function dialRuns(progress) {
    const p = Math.max(0, Math.min(1, Number(progress) || 0));
    const key = Math.round(p * 1000);
    if (memo.has(key)) return memo.get(key);
    const c = (DIAL_ART - 1) / 2;
    const runs = [];
    for (let y = 0; y < DIAL_ART; y++) {
        let run = null;
        for (let x = 0; x < DIAL_ART; x++) {
            const dx = x - c;
            const dy = y - c;
            const r = Math.hypot(dx, dy);
            let colour = null;
            if (r <= 12.9 && r > 11.6) colour = DIAL_COLOUR.edge;
            else if (r <= 11.6 && r > 8.1) {
                let a = Math.atan2(dx, -dy) / (2 * Math.PI);
                if (a < 0) a += 1;
                const lit = p >= 1 || a < p;
                colour = lit ? (dy < -4 ? DIAL_COLOUR.goldLight : dy > 5 ? DIAL_COLOUR.goldDark : DIAL_COLOUR.gold) : DIAL_COLOUR.track;
            } else if (r <= 8.1 && r > 7) colour = DIAL_COLOUR.edge;
            else if (r <= 7) colour = DIAL_COLOUR.trough;
            if (run && run.colour === colour) { run.w++; continue; }
            if (run && run.colour) runs.push(run);
            run = { x, y, w: 1, colour };
        }
        if (run && run.colour) runs.push(run);
    }
    const frozen = Object.freeze(runs);
    if (memo.size > 1100) memo.clear();
    memo.set(key, frozen);
    return frozen;
}

/** How many of the ring's art pixels are lit gold at `progress`. */
export function litPixels(progress) {
    const gold = new Set([DIAL_COLOUR.gold, DIAL_COLOUR.goldLight, DIAL_COLOUR.goldDark]);
    return dialRuns(progress).reduce((n, run) => n + (gold.has(run.colour) ? run.w : 0), 0);
}
