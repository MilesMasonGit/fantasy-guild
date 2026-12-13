/**
 * A splash's number block sized and its lines placed on whole screen pixels, measured once as it
 * appears: a flex centre or a -50% puts text half a pixel off whenever a width is odd or a text
 * width fractional, and a pixel font drawn half a pixel off is drawn soft.
 *
 * `el` is the block, already on the page; `fit` its screen pixels per CSS pixel (the mat's fit, or
 * 1 off the mat); `column` says its children are lines one over another (the crit word over its
 * number), each then put at a whole-pixel left from the block's. The block's width becomes its
 * widest line rounded up to a whole screen pixel.
 * @returns {{ w: number, h: number, dx: number, dy: number }} its size, and the shift that puts
 *          its middle on its point, all in CSS pixels and each a whole number of screen pixels
 */
export function placeSplashLines(el, fit = 1, column = false) {
    return placeSplashBatch([{ el, fit, column }])[0];
}

/**
 * {@link placeSplashLines} for several blocks at once: every block's lines are measured before any
 * block is written, then every block is sized, then every height is read. One block is placed
 * exactly as {@link placeSplashLines} places it.
 * ⚠️ A read after a write lays the page out again: block by block, each splash of a frame would pay
 * a layout of its own. Here the first read pays the frame's layout and the height reads only lay out
 * the blocks just sized.
 * @param {Array<{ el: HTMLElement, fit?: number, column?: boolean }>} items
 * @returns {Array<{ w: number, h: number, dx: number, dy: number }>} each block's, in order
 */
export function placeSplashBatch(items) {
    const widths = items.map(({ el, column }) => (column
        ? [...el.children].map(c => c.getBoundingClientRect().width)
        : [el.getBoundingClientRect().width]));
    const sized = items.map(({ el, fit, column }, i) => {
        const k = fit > 0 ? fit : 1;
        const W = Math.ceil(Math.max(0, ...widths[i]));
        if (column) {
            [...el.children].forEach((c, n) => {
                c.style.marginLeft = `${Math.round((W - widths[i][n]) / 2) / k}px`;
            });
        }
        el.style.width = `${W / k}px`;
        return { W, k };
    });
    return items.map(({ el }, i) => {
        const { W, k } = sized[i];
        const H = Math.round(el.getBoundingClientRect().height);
        return { w: W / k, h: H / k, dx: -Math.round(W / 2) / k, dy: -Math.round(H / 2) / k };
    });
}
