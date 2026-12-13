// Tests: a seeded `Math.random` (mulberry32) that counts its draws, as the bench's prelude does.

/**
 * A fresh stream for one test file: `seeded` draws from `stream.state` and counts into
 * `stream.draws`; a test rewinds it by setting both fields.
 */
export function countedRandom() {
    const stream = { state: 1, draws: 0 };
    function seeded() {
        stream.draws++;
        stream.state = (stream.state + 0x6D2B79F5) | 0;
        let t = stream.state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    return { stream, seeded };
}
