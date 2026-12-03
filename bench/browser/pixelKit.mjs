// bench:crisp's pixel kit for pictures that move or sit anywhere (brief 1080): is a picture drawn
// pixel for texel, every texel the same whole number of DEVICE pixels, wherever it stands?
//
// Each picture judged is swapped, in place, for a coded picture of its own natural size: every
// texel says where it is in its 64 × 64 cell (red = 4·(x mod 64) + 2, green = 4·(y mod 64) + 2) and
// the blue says which picture it is. A hero's sheet (8 × 3 cells of 64) is coded cell by cell, so
// whichever frame shows reads as one cell. A canvas is coded the same way over its whole backing
// store. The screenshot (device pixels, so 125 % is judged as the screen shows it) is then read
// along every row and column inside the picture: a run of one texel bounded by its two neighbours
// (either way round: a picture drawn mirrored counts down) must be exactly the picture's step, its
// drawn width in device pixels over its natural width. A colour no texel has (not 2 mod 4) is a
// blend: the picture was resampled, not drawn pixel for texel.
// Verdicts: `exact` (every bounded run the step, under 2 % blended), `uneven` (a run thin or thick:
// a step that is not whole cannot be anything else), `blended` (2 % or more blended), `unseen`.

/** Pictures judged per screenshot: blue values 8, 10 … 254. */
export const CODED_BATCH = 120;

/**
 * In the page: swap the pictures `selector` finds under `scope` (from `from`, `CODED_BATCH` of them)
 * for coded ones, and resolve to their boxes (CSS px) once decoded. Canvases are coded over their
 * backing store. The originals are kept for `CODED_OFF`.
 */
export const CODED_ON = ({ scope = 'body', selector = 'img', from = 0, canvases = false, plain = false } = {}) => `(async () => {
    const root = document.querySelector(${JSON.stringify(scope)});
    if (!root) return { total: 0, boxes: [] };
    const fill = (d, w, h, b) => {
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const q = (y * w + x) * 4; d[q] = 4 * (x % 64) + 2; d[q + 1] = 4 * (y % 64) + 2; d[q + 2] = b; d[q + 3] = 255; }
    };
    const picture = (w, h, b) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h;
        const g = c.getContext('2d'); const d = g.createImageData(w, h); fill(d.data, w, h, b); g.putImageData(d, 0, 0);
        return c.toDataURL('image/png');
    };
    // The batch before this one goes back first: blue values are reused batch to batch.
    ${CODED_OFF};
    // plain: filters, opacity and blend modes off in the scope, so a picture's coded colours reach the
    // screen as they are (a greyed Atlas tile, a dimmed star). It judges where texels land, not the look.
    if (${plain}) {
        const st = document.createElement('style');
        st.id = 'coded-plain';
        st.textContent = ${JSON.stringify(`${scope}, ${scope} * { filter: none !important; mix-blend-mode: normal !important; } ${scope} img, ${scope} canvas { opacity: 1 !important; }`)};
        document.head.appendChild(st);
    }
    const shown = (el) => { const r = el.getBoundingClientRect(); const c = getComputedStyle(el); return r.width > 0 && r.height > 0 && c.visibility !== 'hidden' && Number(c.opacity) > 0; };
    const all = [...root.querySelectorAll(${JSON.stringify(selector)})].filter(el => shown(el)
        && (el.tagName === 'IMG' ? el.naturalWidth > 0 && !el.hasAttribute('data-sprite-shadow') : ${canvases ? 'el.tagName === \'CANVAS\' && el.width > 0' : 'false'}));
    const batch = all.slice(${from}, ${from} + ${CODED_BATCH});
    batch.forEach((el, k) => {
        const b = 8 + 2 * k;
        if (el.tagName === 'IMG') {
            window.__codedWas.push({ el, src: el.getAttribute('src'), srcset: el.getAttribute('srcset') });
            el.removeAttribute('srcset');
            el.setAttribute('src', picture(el.naturalWidth, el.naturalHeight, b));
        } else {
            // ⚠️ Read and written with getImageData / putImageData only, as the game paints its own
            // canvases: drawing the canvas into another made Chrome move it to the graphics card,
            // and an accelerated canvas puts what is drawn after it on layers of its own.
            const g = el.getContext('2d');
            window.__codedWas.push({ el, pixels: g.getImageData(0, 0, el.width, el.height) });
            const d = g.createImageData(el.width, el.height); fill(d.data, el.width, el.height, b); g.putImageData(d, 0, 0);
        }
        el.setAttribute('data-coded', String(b));
    });
    await Promise.all(batch.map(el => (el.decode ? el.decode().catch(() => null) : null)));
    await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
    return {
        total: all.length,
        dpr: devicePixelRatio,
        boxes: batch.map(el => {
            const r = el.getBoundingClientRect();
            const nw = el.tagName === 'IMG' ? el.naturalWidth : el.width;
            return { b: Number(el.dataset.coded), kind: el.tagName.toLowerCase(), left: r.left, top: r.top, width: r.width, height: r.height, nw, nh: el.tagName === 'IMG' ? el.naturalHeight : el.height };
        })
    };
})()`;

/** In the page: every coded picture back as it was. */
export const CODED_OFF = `(() => {
    for (const w of (window.__codedWas || [])) {
        if (w.pixels) w.el.getContext('2d').putImageData(w.pixels, 0, 0);
        else { w.el.setAttribute('src', w.src); if (w.srcset) w.el.setAttribute('srcset', w.srcset); }
        w.el.removeAttribute('data-coded');
    }
    window.__codedWas = [];
    document.getElementById('coded-plain')?.remove();
    return true;
})()`;

/** In the page: where every coded picture is now (CSS px), for pictures that move. */
export const CODED_BOXES = `[...document.querySelectorAll('[data-coded]')].map(el => {
    const r = el.getBoundingClientRect();
    const img = el.tagName === 'IMG';
    return { b: Number(el.dataset.coded), kind: el.tagName.toLowerCase(), left: r.left, top: r.top, width: r.width, height: r.height, nw: img ? el.naturalWidth : el.width, nh: img ? el.naturalHeight : el.height };
})`;

/**
 * How coded picture `box.b` is drawn on a screenshot (`{ raw, width, height, x0?, y0? }`, RGBA, device
 * px; a clip carries its corner). `box` is in CSS px; `dpr` turns it into device px; `margin` widens
 * the scan for a picture that moved since its box was read. Returns
 * `{ verdict, step, runs, faults, blendShare, pixels }`: `step` the device px per texel asked for,
 * `runs` how many bounded texel runs were read, `faults` how many were not the step.
 */
export function judgeCoded(shot, box, { dpr = 1, margin = 0 } = {}) {
    const ox = shot.x0 || 0, oy = shot.y0 || 0;
    const step = (box.width * dpr) / box.nw;
    const whole = Math.abs(step - Math.round(step)) < 0.01 ? Math.round(step) : null;
    const x0 = Math.max(0, Math.floor(box.left * dpr - margin) - ox), x1 = Math.min(shot.width - 1, Math.ceil((box.left + box.width) * dpr + margin) - ox);
    const y0 = Math.max(0, Math.floor(box.top * dpr - margin) - oy), y1 = Math.min(shot.height - 1, Math.ceil((box.top + box.height) * dpr + margin) - oy);
    if (x1 < x0 || y1 < y0) return { verdict: 'unseen', step, runs: 0, faults: 0, blendShare: 0, pixels: 0 };
    const W = x1 - x0 + 1, H = y1 - y0 + 1;
    const grid = new Array(W * H).fill(null);
    // A blend counts only inside the box as read: in the margin round it, art or ground whose blue
    // happens to be this picture's would read as one.
    const bx0 = box.left * dpr - ox, bx1 = (box.left + box.width) * dpr - ox, by0 = box.top * dpr - oy, by1 = (box.top + box.height) * dpr - oy;
    let clean = 0, blend = 0;
    for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
            const p = (y * shot.width + x) * 4;
            if (shot.raw[p + 2] !== box.b) continue;
            const r = shot.raw[p], g = shot.raw[p + 1];
            if ((r - 2) % 4 || (g - 2) % 4) {
                if (x >= bx0 && x < bx1 && y >= by0 && y < by1) blend++;
                continue;
            }
            clean++;
            grid[(y - y0) * W + (x - x0)] = { tx: (r - 2) / 4, ty: (g - 2) / 4 };
        }
    }
    const pixels = clean + blend;
    if (pixels < 64) return { verdict: 'unseen', step, runs: 0, faults: 0, blendShare: 0, pixels };
    const blendShare = blend / pixels;
    const cell = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? undefined : grid[y * W + x]);
    const near = (a, b, along) => b && (along === 'x' ? b.ty === a.ty && Math.abs(b.tx - a.tx) <= 2 : b.tx === a.tx && Math.abs(b.ty - a.ty) <= 2);
    // A pixel is trusted when its four neighbours are this picture too, one texel step apart at most
    // two (a dropped texel between): what is drawn over the picture never reads as a run.
    const trusted = (x, y) => {
        const v = cell(x, y);
        if (!v) return null;
        for (const [dx, dy, along] of [[-1, 0, 'x'], [1, 0, 'x'], [0, -1, 'y'], [0, 1, 'y']]) {
            const n = cell(x + dx, y + dy);
            if (n === undefined) continue;
            if (!near(v, n, along)) return null;
        }
        return v;
    };
    let runs = 0, faults = 0;
    const want = whole ?? step;
    const lengths = new Map();
    const line = (n, get, key) => {
        // Runs of one texel along the line: [texel, length], null between.
        const seq = [];
        let cur = null;
        for (let i = 0; i < n; i++) {
            const v = get(i);
            const t = v ? v[key] : null;
            if (cur && t !== null && t === cur[0]) { cur[1]++; continue; }
            if (cur) seq.push(cur);
            cur = t === null ? null : [t, 1];
            if (t === null) seq.push(null);
        }
        if (cur) seq.push(cur);
        for (let i = 1; i < seq.length - 1; i++) {
            const [a, m, b] = [seq[i - 1], seq[i], seq[i + 1]];
            if (!a || !m || !b) continue;
            const dir = m[0] - a[0];
            // Bounded by its own neighbours, the same way on both sides (a mirrored picture counts down).
            if (Math.abs(dir) !== 1 || b[0] - m[0] !== dir) continue;
            runs++;
            lengths.set(m[1], (lengths.get(m[1]) || 0) + 1);
            if (m[1] !== want) faults++;
        }
    };
    for (let y = 0; y < H; y++) line(W, (i) => trusted(i, y), 'tx');
    for (let x = 0; x < W; x++) line(H, (i) => trusted(x, i), 'ty');
    const verdict = blendShare >= 0.02 ? 'blended' : runs < 4 ? 'unseen' : faults ? 'uneven' : 'exact';
    return { verdict, step: +step.toFixed(3), runs, faults, blendShare: +blendShare.toFixed(3), pixels, lengths: Object.fromEntries([...lengths].sort((p, q) => p[0] - q[0])) };
}

/** Verdicts of many judgements, counted: `{ judged, exact, uneven, blended, unseen }`. */
export function tally(verdicts) {
    const out = { judged: 0, exact: 0, uneven: 0, blended: 0, unseen: 0 };
    for (const v of verdicts) { out[v.verdict]++; if (v.verdict !== 'unseen') out.judged++; }
    return out;
}
