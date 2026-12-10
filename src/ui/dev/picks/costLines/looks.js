// The three looks of the two cost lines, for the pick page only. Nothing here is wired into a
// game screen. Each state is a few colours; `lookCss` turns them into rules keyed by data
// attributes, so the shared item bar (`EntityRibbon`) is used untouched.

/** The owner's two greys (tailwind.css), applied as a filter over a coloured bar. */
const GREY_OFF = 'var(--grey-off)';
const GREY_REST = 'var(--grey-rest)';

/**
 * One state of one line: `bg` the bar, `edge` a coloured stripe down the left (or null), `line`
 * the outline colour (drawn inside the bar so the bar keeps its size), `name` and `count` the
 * text colours, `filter` a grey laid over the whole bar.
 */
const state = (bg, line, name, count, { edge = null, ring = false, filter = 'none' } = {}) => ({ bg, line, name, count, edge, ring, filter });

export const LOOKS = {
    A: {
        title: 'A. Tinted bar, soft shades',
        item: {
            ok: state('#16301f', '#2e7a4a', '#e7f7ec', '#7be0a0'),
            short: state('#36181a', '#8f3a3d', '#fbe9e9', '#ff8a8a')
        },
        skill: {
            met: state('#14274d', '#3b6fd0', '#eaf1ff', '#7fb2ff'),
            unmet: state('#14274d', '#3b6fd0', '#eaf1ff', '#7fb2ff', { filter: GREY_OFF })
        },
        under: { cls: 'ui-text-small', colour: 'rgba(255,255,255,0.55)', tinted: false, indent: false }
    },
    B: {
        title: 'B. Plain bar, coloured edge, bright shades',
        item: {
            ok: state('#181412', 'rgba(255,255,255,0.10)', '#f8fafc', '#3ec46d', { edge: '#3ec46d' }),
            short: state('#181412', 'rgba(255,255,255,0.10)', '#f8fafc', '#ff5a5f', { edge: '#e5484d' })
        },
        skill: {
            met: state('#181412', 'rgba(255,255,255,0.10)', '#f8fafc', '#3b9eff', { edge: '#2f8cff' }),
            unmet: state('#181412', 'rgba(255,255,255,0.10)', '#f8fafc', '#3b9eff', { edge: '#2f8cff', filter: GREY_REST })
        },
        under: { cls: 'ui-text-body', colour: 'rgba(255,255,255,0.6)', tinted: true, indent: false }
    },
    C: {
        title: 'C. Dark bar, full outline, the kit colours',
        item: {
            ok: state('#0e1d14', '#09b554', '#f8fafc', '#2fd37a', { ring: true }),
            short: state('#220e13', '#ff2d55', '#f8fafc', '#ff4d6d', { ring: true })
        },
        skill: {
            met: state('#0e1730', '#4d7cff', '#f8fafc', '#6f9bff', { ring: true }),
            unmet: state('#0e1730', '#4d7cff', '#f8fafc', '#6f9bff', { ring: true, filter: GREY_OFF })
        },
        under: { cls: 'ui-text-small', colour: 'rgba(255,255,255,0.7)', tinted: false, indent: true }
    }
};

/** The colour an under-line takes in the looks that tint it (B): the bar's own colour, softened. */
export const underTint = (look, line, key) => LOOKS[look][line][key].count;

/** The rules for every look, written once into the page. */
export function lookCss() {
    const out = [];
    for (const [letter, look] of Object.entries(LOOKS)) {
        for (const line of ['item', 'skill']) {
            for (const [key, s] of Object.entries(look[line])) {
                const sel = `[data-cl="${letter}-${line}-${key}"]`;
                const shadows = [];
                if (s.edge) shadows.push(`inset 4px 0 0 0 ${s.edge}`);
                if (s.ring) shadows.push(`inset 0 0 0 1px ${s.line}`);
                out.push(`${sel}{background:${s.bg} !important;border-color:${s.line} !important;box-shadow:${shadows.join(',') || 'none'};filter:${s.filter};}`);
                out.push(`${sel} [data-item-bar-name]{color:${s.name} !important;}`);
                out.push(`${sel} [data-item-bar-count],${sel} [data-item-bar-count-exact]{color:${s.count} !important;}`);
            }
        }
    }
    return out.join('\n');
}
