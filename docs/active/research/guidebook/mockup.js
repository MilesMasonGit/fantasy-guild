// The Guidebook's three looks, drawn into the running game's page for the screenshot page only
// (brief 1050 L2): nothing under src/ or data/ changes. Evaluated by capture_guidebook.mjs.
// window.__gb.draw(look) draws look 'A', 'B' or 'C' opened on The Bank; window.__gb.clear().
(() => {
    const TOPICS = [
        'Getting started', 'Heroes and orders', 'The mat, reach and moving', 'Gathering', 'Making',
        'Fields and farming', 'Fishing', 'Combat', 'Drinks, potions and effects', 'Gear and tools',
        'Coins and selling', 'The Bank', 'The Guild Hall and stars', 'The Atlas and settling places',
        'Events', 'Mastery and Science', 'The Encyclopedia', 'Time away'
    ];
    const OPEN = 'The Bank';
    // The planning agent's draft page (docs/active/limes_help_pages.md), as a stand-in for L3's words.
    const PAGE = [
        ['p', 'All your heroes\' loot lands in the Bank.'],
        ['li', '<b>One slot per kind</b> of item; a stack has no limit.'],
        ['li', '<b>Tabs</b>: each tab holds 64 kinds. The <b>Bank Tabs</b> star increases the number of tabs.'],
        ['li', '<b>Bank full</b>: new kinds stay on the mat as loot until there is room.'],
        ['li', '<b>Search</b> finds an item across every tab. <b>Sort</b> orders the tab.'],
        ['li', '<b>Click an item</b> for its full info, with <b>Sell</b> and, for some items, <b>Use</b>.'],
        ['li', '<b>Equip or carry</b>: drag an item onto a hero in the hero bar.'],
        ['p', 'Recipes and crops consume their items straight from the Bank, then from loot on the mat.']
    ];
    const LIMES = '/assets/enemies/slime/e_slurm.png';
    const GOLD = '#fbbf24';
    const CREAM = '#f8fafc';
    const INK = '#14290a';
    const px = 'image-rendering:pixelated';

    const el = (html) => { const d = document.createElement('div'); d.innerHTML = html.trim(); return d.firstChild; };
    const pageHtml = (ink, accent, li) => PAGE.map(([k, t]) => (k === 'p'
        ? `<p class="ui-text-body" style="margin:0 0 14px;color:${ink};line-height:1.5">${t}</p>`
        : `<div class="ui-text-body" style="display:flex;gap:10px;margin:0 0 10px;color:${ink};line-height:1.5"><span style="color:${accent};flex:none">${li}</span><span>${t}</span></div>`)).join('');
    const closeX = (c) => `<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;color:${c};font:bold 22px monospace">X</div>`;
    const navRight = () => document.querySelector('nav')?.getBoundingClientRect().right ?? 150;
    const limesRect = () => document.querySelector('[data-limes-sprite]')?.getBoundingClientRect();

    // A: a book window in the middle of the screen, over a dimmed game; topics down the left.
    function lookA() {
        const W = 1120, H = 740;
        const list = TOPICS.map(t => (t === OPEN
            ? `<div class="ui-text-body font-bold" style="padding:5px 12px;background:${GOLD};color:#1a1206">${t}</div>`
            : `<div class="ui-text-body" style="padding:5px 12px;color:${CREAM}">${t}</div>`)).join('');
        return el(`<div data-gb style="position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center">
          <div style="width:${W}px;height:${H}px;background:#2a1d0a;border:4px solid #c8952a;box-shadow:8px 8px 0 #000;display:flex;flex-direction:column">
            <div style="display:flex;align-items:center;gap:12px;padding:8px 14px;border-bottom:4px solid #c8952a;background:#3a2810">
              <img src="${LIMES}" style="width:64px;height:64px;margin:-14px 0 -12px;${px}">
              <span class="ui-text-title font-bold" style="color:${GOLD};letter-spacing:.12em;flex:1">GUIDEBOOK</span>${closeX(CREAM)}
            </div>
            <div style="flex:1;display:flex;min-height:0">
              <div style="width:330px;border-right:4px solid #c8952a;overflow:hidden;padding:8px 0;background:#22180a">${list}</div>
              <div style="flex:1;padding:22px 30px;overflow:hidden">
                <div class="ui-text-title font-bold" style="color:${GOLD};margin-bottom:16px">${OPEN}</div>${pageHtml(CREAM, GOLD, '-')}
              </div>
            </div>
          </div></div>`);
    }

    // B: a tall drawer beside the navigation bar, from Limes's side; the game stays in view.
    function lookB() {
        const left = Math.round(navRight());
        const foot = 70;
        const list = TOPICS.map(t => (t === OPEN
            ? `<div class="ui-text-small font-bold" style="padding:6px 10px;border-left:4px solid ${GOLD};background:rgba(251,191,36,.18);color:${GOLD}">${t}</div>`
            : `<div class="ui-text-small" style="padding:6px 10px 6px 14px;color:#d6d3d1">${t}</div>`)).join('');
        return el(`<div data-gb style="position:fixed;left:${left}px;top:0;bottom:${foot}px;width:760px;z-index:99999;background:#1a1d24;border-right:4px solid #c8952a;box-shadow:8px 0 0 rgba(0,0,0,.6);display:flex;flex-direction:column">
            <div style="display:flex;align-items:center;gap:12px;padding:10px 14px;border-bottom:2px solid rgba(255,255,255,.15)">
              <span class="ui-text-title font-bold" style="color:${CREAM};letter-spacing:.12em;flex:1">GUIDEBOOK</span>${closeX(CREAM)}
            </div>
            <div style="flex:1;display:flex;min-height:0">
              <div style="width:250px;border-right:2px solid rgba(255,255,255,.15);padding:6px 0;overflow:hidden">${list}</div>
              <div style="flex:1;padding:20px 24px;overflow:hidden">
                <div class="ui-text-title font-bold" style="color:${GOLD};margin-bottom:14px">${OPEN}</div>${pageHtml(CREAM, GOLD, '-')}
              </div>
            </div></div>`);
    }

    // C: Limes's own green speech window, rising from him; topics as tabs across the top.
    function lookC() {
        const r = limesRect();
        const W = 1040, H = 700;
        const left = Math.round(navRight() - 20);
        const bottom = Math.round(r ? window.innerHeight - (r.top + r.height * 0.1) + 18 : 200);
        const chips = TOPICS.map(t => (t === OPEN
            ? `<span class="ui-text-small font-bold" style="padding:4px 10px;background:#166534;color:#ecfccb;border:2px solid #14290a">${t}</span>`
            : `<span class="ui-text-small" style="padding:4px 10px;background:rgba(255,255,255,.45);color:${INK};border:2px solid #166534">${t}</span>`)).join('');
        return el(`<div data-gb style="position:fixed;left:${left}px;bottom:${bottom}px;width:${W}px;height:${H}px;z-index:99999">
            <div style="position:absolute;inset:0;background:linear-gradient(#ecfccb,#a3e635);border:4px solid #166534;box-shadow:8px 8px 0 #000;display:flex;flex-direction:column;padding:14px 20px;gap:12px">
              <div style="display:flex;align-items:center;gap:10px">
                <span class="ui-text-title font-bold" style="color:${INK};letter-spacing:.12em;flex:1">LIMES'S GUIDEBOOK</span>${closeX(INK)}
              </div>
              <div style="display:flex;flex-wrap:wrap;gap:6px">${chips}</div>
              <div style="flex:1;min-height:0;overflow:hidden;background:rgba(255,255,255,.35);border:2px solid #166534;padding:16px 20px">
                <div class="ui-text-title font-bold" style="color:${INK};margin-bottom:12px">${OPEN}</div>${pageHtml(INK, '#166534', '*')}
              </div>
            </div>
            <div style="position:absolute;left:18px;bottom:-22px;width:0;height:0;border-left:14px solid transparent;border-right:14px solid transparent;border-top:22px solid #166534"></div>
            <div style="position:absolute;left:22px;bottom:-15px;width:0;height:0;border-left:10px solid transparent;border-right:10px solid transparent;border-top:16px solid #a3e635"></div>
          </div>`);
    }

    const LOOKS = { A: lookA, B: lookB, C: lookC };
    window.__gb = {
        draw(look) { this.clear(); document.body.appendChild(LOOKS[look]()); return true; },
        clear() { document.querySelectorAll('[data-gb]').forEach(n => n.remove()); }
    };
    return 'guidebook mockup ready';
})();
