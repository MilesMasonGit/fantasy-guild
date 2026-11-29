// In-page helpers for capture.mjs: clone the open Token card, lay clones out on a stage, and move
// or restyle the clones' own elements for each proposal and background treatment. Evaluated in the
// game page; touches nothing but the clones and the stage.
(() => {
    const store = (window.__store = window.__store || {});
    const ART_PX = 256;
    const SECTION = 'px-2 py-1.5 flex flex-col gap-1 border-t-2 border-white/15 first:border-t-0';
    const HEADING = 'ui-text-small font-bold gi-caps tracking-wider text-gi-muted';

    const el = (tag, cls, text, style) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        if (text != null) e.textContent = text;
        if (style) Object.assign(e.style, style);
        return e;
    };
    const kids = (panel) => [...panel.children];
    const blockOf = (e) => e.getAttribute('data-card-block');
    const firstBlock = (panel, name) => kids(panel).find(e => blockOf(e) === name) || null;

    window.__prep = async () => {
        const PB = await import('/src/ui/components/base/panelBackdrop.js');
        window.__backdropSvg = PB.backdropSvg;
        window.__panelBase = PB.PANEL_BASE;
        try {
            const R = await import('/src/config/registries/tokenRegistry.js');
            const SL = await import('/src/config/registries/summonLook.js');
            const A = await import('/src/utils/AssetManager.js');
            const def = R.getTokenType('qa_summoned_slime');
            const look = SL.summonLook(def, R.getTokenType);
            const src = (look && (look.sprite || look.path || look.src)) || null;
            window.__summonSrc = '/' + String(A.resolveSpritePath(src || R.getTokenType('token_small_slime')) || '').replace(/^\/+/, '');
            window.__summonLook = look;
        } catch (e) {
            window.__summonSrc = null;
            window.__summonErr = String(e);
        }
        return { summon: window.__summonSrc, look: window.__summonLook || null, err: window.__summonErr || null };
    };

    window.__grab = (kind) => {
        const f = document.querySelector('[data-token-card-popup] [data-pixel-frame]');
        if (!f) return { found: false };
        const card = f.querySelector('[data-token-card]');
        const panel = card.querySelector('[data-card-panel]');
        const list = card.querySelector('[data-scroll-list]');
        store[kind] = f.cloneNode(true);
        if (panel && card.getAttribute('data-card-art') === 'none' && !window.__plainBg) window.__plainBg = getComputedStyle(panel).backgroundColor;
        return {
            found: true,
            name: card.querySelector('header h3')?.textContent || '',
            view: card.getAttribute('data-card-view'),
            art: card.getAttribute('data-card-art'),
            artSrc: card.querySelector('[data-card-art-img]')?.getAttribute('src') || null,
            height: Math.round(card.getBoundingClientRect().height),
            natural: list ? list.scrollHeight : Math.round(card.getBoundingClientRect().height),
            blocks: panel ? kids(panel).map(e => blockOf(e) || e.tagName.toLowerCase()) : []
        };
    };

    /** Lifts the card's height cap and its scroll arrows, so a clone shows the whole card. */
    function unlock(clone) {
        const card = clone.querySelector('[data-token-card]');
        card.classList.remove('max-h-[75vh]');
        card.style.maxHeight = 'none';
        const list = clone.querySelector('[data-scroll-list]');
        if (list) { list.style.maxHeight = 'none'; list.style.overflow = 'visible'; }
        clone.querySelectorAll('[data-scroll-arrow]').forEach(b => b.remove());
        // Shut every Rare Loot and collapsed list, as a card opens.
        return card;
    }

    const parts = (clone) => {
        const card = clone.querySelector('[data-token-card]');
        return {
            card,
            list: card.querySelector('[data-scroll-list]'),
            header: card.querySelector('header[data-card-block="name"]'),
            panel: card.querySelector('[data-card-panel]'),
            gap: card.querySelector('[data-card-art-gap]'),
            artWin: card.querySelector('[data-card-art-window]')
        };
    };

    function reorder(panel, names) {
        const all = kids(panel);
        const used = new Set();
        const out = [];
        for (const n of names) for (const e of all) if (!used.has(e) && blockOf(e) === n) { out.push(e); used.add(e); }
        for (const e of all) if (!used.has(e)) out.push(e);
        out.forEach(e => panel.append(e));
    }

    const setHeading = (section, text) => {
        const h = section?.querySelector('span.gi-caps');
        if (h) h.textContent = text;
    };

    /** What the card is, read from its blocks. */
    function kindOf(panel, header) {
        const has = (n) => !!firstBlock(panel, n);
        const name = header?.querySelector('h3')?.textContent || '';
        if (has('fight')) return 'enemy';
        if (has('theft')) return 'hideout';
        if (has('study')) return 'lab';
        if (/circle/i.test(name)) return 'circle';
        if (has('recipe') && firstBlock(panel, 'recipe').querySelector('[data-card-change-recipe]')) return 'station';
        return 'node';
    }

    const choiceWord = (panel, kind) => {
        if (kind === 'circle') return 'Calls';
        const label = firstBlock(panel, 'recipe')?.querySelector('[data-card-change-recipe]')?.textContent || '';
        if (/build/i.test(label)) return 'Builds';
        if (/crop/i.test(label)) return 'Crop';
        return 'Recipe';
    };

    /** A summon as the target selector draws a target: its art, name, and what it works. */
    function callRow() {
        const row = el('span', 'flex items-center gap-2 min-w-0');
        row.setAttribute('data-p6-call', '');
        const box = el('span', 'w-8 h-8 shrink-0 flex items-center justify-center bg-black border border-white/10');
        if (window.__summonSrc) box.append(el('img', null, null, { width: '28px', height: '28px', imageRendering: 'pixelated', objectFit: 'contain' }));
        if (window.__summonSrc) box.firstChild.src = window.__summonSrc;
        const words = el('span', 'flex flex-col min-w-0 leading-tight');
        words.append(el('span', 'ui-text-body font-bold text-white truncate', 'Summoned Small Slime'));
        words.append(el('span', 'ui-text-small text-gi-muted', 'Farming 10 · Preservation · +3 charges a cycle'));
        row.append(box, words);
        return row;
    }

    /** Rare Loot out of a Hideout's Steals into its own section, as every other card has it. */
    function rareOut(panel) {
        const steals = firstBlock(panel, 'steals');
        const rare = steals?.querySelector('[data-card-rare]');
        if (!rare) return;
        const sec = el('section', SECTION);
        sec.setAttribute('data-card-block', 'rare');
        sec.append(rare);
        steals.after(sec);
    }

    function addChoiceHeading(panel, kind) {
        const face = firstBlock(panel, 'recipe');
        if (!face || face.querySelector('[data-p6-heading]')) return;
        const h = el('span', HEADING, choiceWord(panel, kind));
        h.setAttribute('data-p6-heading', '');
        face.prepend(h);
    }

    function addCall(panel, slot) {
        if (slot === 'face') {
            const face = firstBlock(panel, 'recipe');
            const name = face?.querySelector('[data-card-recipe-link]') || face?.querySelector('span.ui-text-body');
            // The summon's row stands for the recipe's name: the recipe is named after it.
            if (name) { name.after(callRow()); name.remove(); }
            return;
        }
        // Its own section after what it spends.
        const sec = el('section', SECTION);
        sec.setAttribute('data-card-block', 'makes');
        sec.append(el('span', HEADING, 'Calls'), callRow());
        (firstBlock(panel, 'requires') || firstBlock(panel, 'recipe')).after(sec);
    }

    /** The stat block's cells on one line with no captions; the hover still names them. */
    function stripStats(stats) {
        const grid = stats?.querySelector('div.grid');
        if (!grid) return null;
        grid.style.display = 'flex';
        grid.style.flexWrap = 'wrap';
        grid.style.gap = '2px 14px';
        grid.querySelectorAll(':scope > div > span.gi-caps').forEach(c => c.remove());
        return grid;
    }

    const ORDER_A = ['problem', 'stats', 'recipe', 'theft', 'study', 'fight', 'requires', 'makes', 'drops', 'steals', 'rare', 'bonus', 'fish', 'catch', 'second', 'second-requires', 'second-makes', 'mastery', 'lifecycle', 'support', 'more'];

    const TF = {
        A(clone) {
            const { panel, header } = parts(clone);
            const kind = kindOf(panel, header);
            addChoiceHeading(panel, kind);
            if (kind === 'circle') addCall(panel, 'face');
            if (kind === 'hideout') { setHeading(firstBlock(panel, 'steals'), 'Loot, each theft'); rareOut(panel); }
            reorder(panel, ORDER_A);
        },
        B(clone) {
            const { panel, header } = parts(clone);
            const kind = kindOf(panel, header);
            addChoiceHeading(panel, kind);
            if (kind === 'hideout') { setHeading(firstBlock(panel, 'steals'), 'Steals, each theft'); rareOut(panel); }
            stripStats(firstBlock(panel, 'stats'));
            const req = firstBlock(panel, 'requires');
            if (kind === 'circle') { setHeading(req, 'Spends'); addCall(panel, 'face'); }
            else if (req && kind === 'station') setHeading(req, 'Uses');
            const makes = firstBlock(panel, 'makes');
            if (makes && kind !== 'circle' && kind !== 'node') setHeading(makes, 'Makes');
            // In and out read as one: no rule between them.
            if (req && makes) { makes.style.borderTopWidth = '0'; makes.style.paddingTop = '0'; }
            reorder(panel, ['problem', 'recipe', 'theft', 'study', 'stats', 'fight', 'fish', 'catch', 'requires', 'makes', 'drops', 'steals', 'rare', 'bonus', 'second', 'second-requires', 'second-makes', 'mastery', 'lifecycle', 'support', 'more']);
        },
        C(clone) {
            const { panel, header, gap } = parts(clone);
            const kind = kindOf(panel, header);
            addChoiceHeading(panel, kind);
            if (kind === 'circle') addCall(panel, 'face');
            if (kind === 'hideout') { setHeading(firstBlock(panel, 'steals'), 'Loot, each theft'); rareOut(panel); }
            if (gap) gap.style.height = '48px';
            // The stats ride in the name band.
            const stats = firstBlock(panel, 'stats');
            const grid = stripStats(stats);
            const hp = stats?.querySelector('[data-card-hp-fill]')?.closest('div.flex');
            const band = el('div', null, null, { background: 'rgba(0,0,0,0.8)', padding: '0 8px 4px', borderBottom: '2px solid rgba(255,255,255,0.3)', display: 'flex', flexDirection: 'column', gap: '3px' });
            band.setAttribute('data-p6-band', '');
            if (hp) band.append(hp);
            if (grid) band.append(grid);
            if (band.children.length) {
                header.style.borderBottomWidth = '0';
                header.after(band);
            }
            // Only the effect badges are left in the panel's first section.
            if (stats && !stats.querySelector('[data-badge-key], button, [data-effect-badge], img')) stats.remove();
            // The choice's Change on its heading line.
            for (const name of ['recipe', 'theft', 'study']) {
                const face = firstBlock(panel, name);
                const btn = face?.querySelector('button.ui-frame-chamfer');
                const h = face?.querySelector('span.gi-caps');
                if (!btn || !h) continue;
                const row = el('div', null, null, { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' });
                h.before(row);
                row.append(h, btn);
                btn.style.padding = '0 8px';
            }
            reorder(panel, ORDER_A);
        },
        noart(clone) {
            const { panel, gap, artWin } = parts(clone);
            gap?.remove();
            artWin?.remove();
            panel.className = panel.className.replace(/bg-\S+/g, '');
            panel.style.background = window.__plainBg || window.__panelBase;
        },
        scene(clone, src, gapPx = 96) {
            TF.noart(clone);
            const { card, header, panel } = parts(clone);
            const win = el('div', 'overflow-hidden absolute inset-0');
            win.setAttribute('data-card-art-window', '');
            const img = el('img', 'absolute select-none pointer-events-none', null, { maxWidth: 'none', imageRendering: 'pixelated' });
            img.setAttribute('data-card-art-img', '');
            img.src = src;
            win.append(img);
            card.prepend(win);
            const gap = el('div', 'shrink-0', null, { height: `${gapPx}px` });
            gap.setAttribute('data-card-art-gap', '');
            const band = header.nextElementSibling?.hasAttribute('data-p6-band') ? header.nextElementSibling : header;
            band.after(gap);
            panel.style.background = 'rgba(0,0,0,0.7)';
        },
        strip(clone, src, tone, gapPx = 40) {
            TF.bands(clone, tone, null);
            const { card, header } = parts(clone);
            const win = el('div', 'overflow-hidden absolute', null, { left: '0', right: '0', top: '0' });
            win.setAttribute('data-card-art-window', '');
            win.setAttribute('data-p6-strip', String(gapPx));
            const img = el('img', 'absolute select-none pointer-events-none', null, { maxWidth: 'none', imageRendering: 'pixelated' });
            img.setAttribute('data-card-art-img', '');
            img.src = src;
            win.append(img);
            card.prepend(win);
            const gap = el('div', 'shrink-0', null, { height: `${gapPx}px`, borderBottom: '2px solid rgba(0,0,0,0.9)' });
            gap.setAttribute('data-card-art-gap', '');
            header.after(gap);
        },
        bands(clone, tone, icon) {
            TF.noart(clone);
            const { card, panel, header } = parts(clone);
            const svg = window.__backdropSvg(tone).replace(/#/g, '%23').replace(/</g, '%3C').replace(/>/g, '%3E');
            Object.assign(card.style, { backgroundImage: `url("data:image/svg+xml,${svg}")`, backgroundSize: '100% 100%', backgroundRepeat: 'no-repeat', imageRendering: 'pixelated' });
            panel.style.background = 'transparent';
            if (icon) {
                const mark = el('img', 'absolute pointer-events-none select-none', null, { width: '96px', height: '96px', right: '6px', top: '50px', opacity: '0.16', imageRendering: 'pixelated' });
                mark.setAttribute('data-p6-watermark', '');
                mark.src = icon;
                card.prepend(mark);
            }
            header.style.position = 'relative';
        },
        rename(clone, name) {
            const h = parts(clone).header?.querySelector('h3');
            if (h) h.textContent = name;
        },
        skillIcon(clone, src) {
            clone.querySelectorAll('[data-card-skill] img').forEach(i => { i.src = src; });
        },
        shut(clone) {
            clone.querySelectorAll('[data-card-rare-list]').forEach(e => e.remove());
        }
    };

    window.__fixArt = () => {
        for (const win of document.querySelectorAll('#__stage [data-card-art-window]')) {
            const img = win.querySelector('img');
            const card = win.closest('[data-token-card]');
            if (win.hasAttribute('data-p6-strip')) {
                const header = card.querySelector('header[data-card-block="name"]');
                win.style.height = `${header.offsetHeight + Number(win.getAttribute('data-p6-strip'))}px`;
            }
            const w = win.offsetWidth;
            const h = win.offsetHeight;
            const scale = Math.max(2, Math.ceil(Math.max(w, h) / ART_PX));
            const px = ART_PX * scale;
            Object.assign(img.style, { width: `${px}px`, height: `${px}px`, left: `${Math.round((w - px) / 2)}px`, top: `${Math.round((h - px) / 2)}px` });
            img.setAttribute('data-card-art-scale', String(scale));
        }
    };

    window.__measure = () => [...document.querySelectorAll('#__stage [data-p6-col]')].map(c => ({
        label: c.getAttribute('data-p6-col'),
        height: c.querySelector('[data-token-card]')?.offsetHeight ?? null
    }));

    window.__unstage = () => document.getElementById('__stage')?.remove();

    const fitText = (h) => `${h} px tall; it scrolls in a window under ${Math.ceil(h / 0.75)} px`;

    window.__compose = (spec) => {
        window.__unstage();
        const stage = el('div', null, null, {
            position: 'fixed', left: '0', top: '0', zIndex: '2147483000', background: '#14110e', padding: '24px 28px 28px',
            display: 'flex', flexDirection: 'column', gap: '18px', width: 'max-content', imageRendering: 'pixelated'
        });
        stage.id = '__stage';
        document.body.append(stage);
        const title = el('div', 'ui-text-title font-bold text-white', spec.title);
        stage.append(title);
        if (spec.sub) stage.append(el('div', 'ui-text-body text-gi-muted', spec.sub, { maxWidth: `${Math.max(900, (spec.rows?.[0]?.length || 5) * 356 - 40)}px` }));
        if (spec.html) {
            const box = el('div', 'ui-text-body text-gi-text', null, { width: `${spec.width || 1760}px` });
            box.innerHTML = spec.html;
            stage.append(box);
        }
        for (const row of spec.rows || []) {
            const r = el('div', null, null, { display: 'flex', gap: '24px', alignItems: 'flex-start' });
            stage.append(r);
            for (const c of row) {
                const col = el('div', null, null, { display: 'flex', flexDirection: 'column', gap: '8px', width: '332px' });
                col.setAttribute('data-p6-col', c.label);
                r.append(col);
                col.append(el('div', 'ui-text-title font-bold', c.label, { color: c.labelColour || 'var(--color-ui-gold)' }));
                if (c.sub) col.append(el('div', 'ui-text-small text-gi-muted', c.sub, { width: '320px' }));
                const holder = el('div', null, null, { padding: '0 6px 6px 0' });
                col.append(holder);
                const src = store[c.kind];
                if (!src) { holder.append(el('div', 'ui-text-body', `(no ${c.kind} card)`, { color: 'var(--color-ui-red)' })); continue; }
                const clone = src.cloneNode(true);
                unlock(clone);
                holder.append(clone);
                TF.shut(clone);
                for (const t of c.tf || []) {
                    const [name, ...args] = Array.isArray(t) ? t : [t];
                    TF[name]?.(clone, ...args);
                }
                const h = clone.querySelector('[data-token-card]').offsetHeight;
                if (spec.crop) { holder.style.height = `${spec.crop}px`; holder.style.overflow = 'hidden'; }
                const note = (c.note || '').replace('{h}', String(h)).replace('{fit}', fitText(h));
                if (note) col.append(el('div', 'ui-text-small text-gi-text', note, { width: '320px' }));
            }
        }
        return { ok: true, width: Math.ceil(stage.offsetWidth), height: Math.ceil(stage.offsetHeight) };
    };
})();
