// In-page mock-up of the hover moment's looks, evaluated in the running game by capture_game.mjs.
// It draws over a real Token without touching src/: the Token's art box is cloned in place and
// raised, and the strip, the name, the ground mark and the P3 bubble preview are plain elements in
// the mat's own scaled box, sized in mat units, so they scale with the mat exactly as the game's do.
// Everything it adds carries data-hv and goes with hv.clear().
(() => {
    const GEAR = '/assets/ui/u_gear.png';
    const OUT = [[-1, 0], [1, 0], [0, -1], [0, 1]];
    const hv = {};
    let zTop = 0;
    let zBadges = 0;

    const add = (parent, tag, style = {}, attrs = {}) => {
        const el = document.createElement(tag);
        el.setAttribute('data-hv', '');
        Object.assign(el.style, style);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        parent.appendChild(el);
        return el;
    };

    hv.setZ = (top, badges) => { zTop = top; zBadges = badges; };

    /** What we need to know about Token `id` on the mat, in mat units. */
    hv.measure = (id) => {
        const art = document.querySelector(`[data-token-art][data-token-id="${id}"]`);
        const overlay = document.querySelector(`[data-token-overlay="${id}"]`);
        if (!art) return null;
        const img = art.querySelector('img');
        const box = art.offsetWidth;
        const fit = art.getBoundingClientRect().width / box;
        const artPx = img ? img.offsetWidth : box;
        const natural = img?.naturalWidth || 64;
        // The art's drawn rows (its first and last opaque row), so the strip stands on the picture,
        // not on the empty rows above it.
        let opTop = 0;
        let opBot = natural;
        if (img?.complete && img.naturalWidth) {
            const c = document.createElement('canvas');
            c.width = img.naturalWidth;
            c.height = img.naturalHeight;
            const g = c.getContext('2d');
            g.drawImage(img, 0, 0);
            const d = g.getImageData(0, 0, c.width, c.height).data;
            const rowHas = (y) => { for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 40) return true; return false; };
            while (opTop < c.height - 1 && !rowHas(opTop)) opTop++;
            opBot = c.height;
            while (opBot > opTop + 1 && !rowHas(opBot - 1)) opBot--;
        }
        const u = artPx / natural;
        const left = parseFloat(art.style.left);
        const top = parseFloat(art.style.top);
        const artBoxTop = top + (box - artPx) / 2;
        return {
            art, overlay, parent: art.parentElement, left, top, box, fit, artPx, u,
            cx: left + box / 2, cy: top + box / 2,
            drawnTop: artBoxTop + opTop * u, drawnFoot: artBoxTop + opBot * u
        };
    };

    /** A badge's art: the gear (gold outline while a pick is missing) or a sprite, `s` mat units across. */
    const badgeArt = (parent, src, s, alertOutline, u) => {
        const wrap = add(parent, 'div', { position: 'relative', width: `${s}px`, height: `${s}px`, flex: '0 0 auto' });
        if (alertOutline) {
            for (const [dx, dy] of OUT) {
                add(wrap, 'span', {
                    position: 'absolute', left: `${dx * u}px`, top: `${dy * u}px`, width: `${s}px`, height: `${s}px`,
                    maskImage: `url("${src}")`, WebkitMaskImage: `url("${src}")`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%',
                    imageRendering: 'pixelated'
                }, { class: 'gi-gear-alert' });
            }
        }
        add(wrap, 'img', { position: 'relative', width: `${s}px`, height: `${s}px`, imageRendering: 'pixelated', display: 'block' }, { src });
        return wrap;
    };

    /**
     * Draw look `look` on Token `id`.
     * opts: { lifted, badges: [{src, alert}], name, nameBelowY (mat units from the Token's centre, or
     * null for under the art), bubbleSrc, liftFrac (0..1 for in-between frames), hideToday }
     */
    hv.draw = (id, look, opts) => {
        const m = hv.measure(id);
        if (!m) return 'no token';
        const { u, artPx, cx, cy, parent } = m;
        const L = LOOKS[look];
        const lifted = !!opts.lifted;
        const rise = lifted ? Math.round(L.rise * (opts.liftFrac ?? 1)) * u : 0;
        const artTop = m.drawnTop - rise;
        const artFoot = m.drawnFoot;

        if (opts.hideToday && m.overlay) {
            for (const el of m.overlay.querySelectorAll('[data-token-name], [data-bubble-row="centre"], [data-recipe-bubble], [data-fish-bubble]')) {
                el.setAttribute('data-hv-hidden', el.style.visibility || '');
                el.style.visibility = 'hidden';
            }
        }

        // The lift: the art box cloned in place, raised and frontmost among the Tokens (heroes stay above).
        if (rise > 0) {
            if (L.ground === 'ellipse') {
                // A stepped dark ellipse under the foot, in whole art pixels.
                const w = Math.round(artPx * 0.7 / u) * u;
                const rows = [[0.55, 0], [0.85, 1], [1, 2], [0.85, 3], [0.55, 4]];
                const g = add(parent, 'div', { position: 'absolute', left: `${cx - w / 2}px`, top: `${artFoot - 3 * u}px`, width: `${w}px`, height: `${5 * u}px`, zIndex: String(zTop - 1), pointerEvents: 'none' });
                for (const [f, r] of rows) {
                    const rw = Math.round(w * f / u / 2) * u * 2;
                    add(g, 'div', { position: 'absolute', left: `${(w - rw) / 2}px`, top: `${r * u}px`, width: `${rw}px`, height: `${u}px`, background: 'rgba(0,0,0,0.38)' });
                }
            }
            const clone = m.art.cloneNode(true);
            clone.setAttribute('data-hv', '');
            clone.removeAttribute('data-token-id');
            clone.style.top = `${m.top - rise}px`;
            clone.style.zIndex = String(zTop);
            clone.style.transition = 'none';
            if (L.ground === 'silhouette' || L.ground === 'carried') {
                const sh = m.art.cloneNode(true);
                sh.setAttribute('data-hv', '');
                sh.removeAttribute('data-token-id');
                const dx = L.ground === 'carried' ? 2 * u : 0;
                const dy = L.ground === 'carried' ? 2 * u - rise : 0;
                sh.style.left = `${m.left + dx}px`;
                sh.style.top = `${m.top + dy}px`;
                sh.style.zIndex = String(zTop - 1);
                sh.style.transition = 'none';
                sh.style.filter = L.ground === 'carried' ? 'brightness(0)' : 'brightness(0) opacity(0.4)';
                if (L.ground === 'silhouette') {
                    // Squashed flat onto the ground: the bottom third of the art, as a footprint.
                    sh.style.clipPath = `inset(${m.box / 2 + artPx * 0.28}px 0 0 0)`;
                }
                parent.appendChild(sh);
            }
            parent.appendChild(clone);
            m.art.style.visibility = 'hidden';
            m.art.setAttribute('data-hv-art', '');
        }

        // The strip (and the P3 bubble preview under it), standing on the art's top edge.
        const s = 16 * u;   // a badge: a 16 px icon at the art's scale, the gear at the "!" size
        const badges = opts.badges || [];
        let stackTop = artTop;
        const bubble = opts.bubbleSrc ? L.bubble : null;
        if (bubble === 'separate') {
            const b = hv.bubble(parent, opts.bubbleSrc, cx, artTop, u);
            stackTop = b;
        }
        if (badges.length) {
            if (L.strip === 'chips') {
                const pad = 2 * u;
                const gap = 1 * u;
                const w = badges.length * (s + 2 * pad) + (badges.length - 1) * gap;
                const h = s + 2 * pad;
                const top = stackTop - h - L.stripGap * u;
                const row = add(parent, 'div', { position: 'absolute', left: `${Math.round(cx - w / 2)}px`, top: `${top}px`, display: 'flex', gap: `${gap}px`, zIndex: String(zBadges), pointerEvents: 'none' });
                for (const b of badges) {
                    const chip = add(row, 'div', {
                        padding: `${pad - u}px`, background: 'rgba(12,10,8,0.82)', border: `${u}px solid rgba(255,255,255,0.18)`,
                        boxShadow: `${u}px ${u}px 0 #000`
                    });
                    badgeArt(chip, b.src, s, b.alert, u);
                }
            } else if (L.strip === 'plate') {
                // One speech frame: the badges on its top row and, with a drop, the drop under a
                // faint line, its tail on the art (the game's own SpeechFrame, copied from a bubble).
                const gap = 2 * u;
                const withDrop = bubble === 'merged';
                const top = hv.bubble(parent, withDrop ? opts.bubbleSrc : null, cx, artTop - L.stripGap * u, u, (content) => {
                    content.style.flexDirection = 'column';
                    content.style.alignItems = 'center';
                    content.style.gap = `${gap}px`;
                    const icons = document.createElement('div');
                    Object.assign(icons.style, { display: 'flex', gap: `${gap}px` });
                    for (const b of badges) badgeArt(icons, b.src, s, b.alert, u);
                    content.prepend(icons);
                    if (withDrop) {
                        const line = document.createElement('div');
                        Object.assign(line.style, { alignSelf: 'stretch', height: `${u}px`, background: 'rgba(255,255,255,0.18)' });
                        icons.after(line);
                    }
                }, !withDrop);
                stackTop = top;
            } else if (L.strip === 'bare') {
                const gap = 2 * u;
                const w = badges.length * s + (badges.length - 1) * gap;
                const top = stackTop - s - L.stripGap * u;
                const row = add(parent, 'div', { position: 'absolute', left: `${Math.round(cx - w / 2)}px`, top: `${top}px`, display: 'flex', gap: `${gap}px`, zIndex: String(zBadges), pointerEvents: 'none', filter: `drop-shadow(${u}px 0 0 #000) drop-shadow(-${u}px 0 0 #000) drop-shadow(0 ${u}px 0 #000) drop-shadow(0 -${u}px 0 #000) drop-shadow(${u}px ${u}px 0 #000)` });
                for (const b of badges) badgeArt(row, b.src, s, b.alert, u);
                stackTop = top;
            }
        }

        // The name, below the art (or below the worked Token's bar).
        if (opts.name) {
            const y = opts.nameBelowY != null ? cy + opts.nameBelowY : artFoot - 2 * u;
            const wrap = add(parent, 'div', { position: 'absolute', left: `${cx - 200}px`, width: '400px', top: `${y + L.nameGap * u}px`, display: 'flex', justifyContent: 'center', zIndex: String(zBadges), pointerEvents: 'none' });
            const span = add(wrap, 'span', {}, { class: L.nameClass, 'data-text': opts.name });
            span.textContent = opts.name;
        }
        return 'ok';
    };

    /** The game's speech bubble with one sprite, its tail on `artTop` (a copy of SpriteBubble's frame). Returns its top. */
    hv.bubble = (parent, src, cx, artTop, u, fill = null, noTail = false) => {
        const tpl = hv.bubbleTemplate;
        if (!tpl) return artTop;
        const holder = add(parent, 'div', { position: 'absolute', left: `${cx - 200}px`, width: '400px', top: `${artTop}px`, height: '0', zIndex: String(zBadges), pointerEvents: 'none' });
        holder.innerHTML = tpl;
        const inner = holder.firstElementChild;
        inner.removeAttribute('data-fish-bubble');
        inner.style.left = '0';
        inner.style.width = '400px';
        inner.style.top = `${-hv.bubbleDrop}px`;
        const imgs = [...inner.querySelectorAll('img[data-bubble-sprite]')];
        imgs.forEach((img, i) => { if (i > 0 || !src) img.remove(); else img.src = src; });
        if (fill) {
            const content = (imgs[0]?.parentElement) || inner.querySelector('span.flex');
            fill(content);
        }
        if (noTail) {
            // The frame alone: the tail is the frame's last child picture.
            inner.querySelector('[data-speech-tail]')?.remove();
            inner.style.top = `${-2 * u}px`;
        }
        const r = inner.getBoundingClientRect();
        const pr = parent.getBoundingClientRect();
        const fit = pr.width / parent.offsetWidth;
        return (r.top - pr.top) / fit;
    };

    hv.clear = () => {
        for (const el of document.querySelectorAll('[data-hv]')) el.remove();
        for (const el of document.querySelectorAll('[data-hv-art]')) { el.style.visibility = 'visible'; el.removeAttribute('data-hv-art'); }
        for (const el of document.querySelectorAll('[data-hv-hidden]')) { el.style.visibility = el.getAttribute('data-hv-hidden'); el.removeAttribute('data-hv-hidden'); }
    };

    const LOOKS = {
        // A: a small hop, a stepped shadow left on the ground; the badges as chips; the name on its strip.
        A: { rise: 2, ground: 'ellipse', strip: 'chips', stripGap: 1, bubble: 'separate', nameClass: 'ui-text-name gi-name-backing gi-name-shimmer font-bold text-white leading-tight tracking-tight', nameGap: 2 },
        // B: a full lift, its footprint dark on the ground; one chamfer plate that is also the drop bubble.
        B: { rise: 4, ground: 'silhouette', strip: 'plate', stripGap: 0, bubble: 'merged', nameClass: 'ui-text-name font-bold text-white leading-tight tracking-tight', nameGap: 3 },
        // C: the carried Token's look, small: a black copy 2 art px down-right; bare icons over the bubble.
        C: { rise: 3, ground: 'carried', strip: 'bare', stripGap: 1, bubble: 'separate', nameClass: 'ui-text-name gi-name-backing font-bold text-white leading-tight tracking-tight', nameGap: 4 }
    };
    hv.LOOKS = LOOKS;
    window.__hv = hv;
    return 'loaded';
})();
