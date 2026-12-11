// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { GameState } from '../state/GameState.js';
import { registerTokenTypes } from '../config/registries/tokenRegistry.js';
import { artRadiusOf } from '../config/matGeometry.js';
import * as MatFx from '../ui/components/board/fx/matFx.js';
import { buildFloat } from '../ui/components/board/fx/fightFloats.js';
import { MOMENT } from '../ui/components/combat/fightWatch.js';
import { LANDED_TONE } from '../ui/components/combat/hitLook.js';
import { GREY_REST, GREY_OFF } from '../ui/utils/greys.js';
import { LOOK_FILTER, CELL_LOOK, HALF_COLOUR } from '../ui/components/atlas/worldMapLayout.js';
import { setDrawingPaused } from '../ui/components/board/frameClock.js';
import { placeAt, clearMat } from './fixtures/mat.js';

/**
 * The two greys and the pops' family (owner's picks, 6 Dec: greys option B, "warm rest, cold off";
 * pops option B, "one size, drop shadow", with its shadowed edge on every pop).
 */

const SRC = path.resolve(__dirname, '..');
const read = (f) => readFileSync(path.join(SRC, f), 'utf8');
const CSS = read('tailwind.css');
/** One CSS rule's body, by its exact selector line. */
const rule = (selector) => {
    const at = CSS.indexOf(`${selector} {`);
    expect(at, selector).toBeGreaterThan(-1);
    return CSS.slice(at, CSS.indexOf('}', at));
};

describe('the two greys', () => {
    it('are defined once: the warm rest grey and the darker cold off grey, filters only', () => {
        expect(CSS).toContain('--grey-rest: grayscale(0.8) sepia(0.35) brightness(0.9);');
        expect(CSS).toContain('--grey-off: grayscale(1) sepia(0.6) hue-rotate(170deg) saturate(1.4) brightness(0.55);');
        expect(GREY_REST).toBe('var(--grey-rest)');
        expect(GREY_OFF).toBe('var(--grey-off)');
        expect(rule('.gi-grey-rest')).toMatch(/filter: var\(--grey-rest\);\s*$/);
        expect(rule('.gi-grey-off')).toMatch(/filter: var\(--grey-off\);\s*$/);
    });

    it('a resting Token wears the rest grey, a Token Demolish cannot take the off grey; neither fades', () => {
        const resting = rule('.gi-token-resting');
        const protectedToken = rule('.gi-token-protected');
        expect(resting).toContain('filter: var(--grey-rest);');
        expect(protectedToken).toContain('filter: var(--grey-off);');
        expect(resting).not.toContain('opacity');
        expect(protectedToken).not.toContain('opacity');
    });

    it('a map place the guild cannot settle yet wears the off grey; one it can settle now, half colour', () => {
        expect(LOOK_FILTER[CELL_LOOK.GREY]).toBe(GREY_OFF);
        expect(LOOK_FILTER[CELL_LOOK.READY]).toBe(HALF_COLOUR);
        expect(HALF_COLOUR).toMatch(/^saturate\(0\.\d+\)$/);
        expect(Object.keys(LOOK_FILTER).sort()).toEqual([CELL_LOOK.GREY, CELL_LOOK.READY, CELL_LOOK.SETTLED].sort());
    });

    // Each place the two greys replaced: it names the shared grey and greys by nothing of its own.
    const PLACES = [
        { file: 'ui/components/board/MatHero.jsx', grey: 'GREY_REST', what: 'a limping hero' },
        { file: 'ui/components/atlas/worldMapLayout.js', grey: 'GREY_OFF', what: 'a far map place' },
        { file: 'ui/components/board/GuildHallBoard.jsx', grey: "state === 'locked' && 'gi-grey-off'", what: 'a locked star' },
        { file: 'ui/components/drawer/ShopPanel.jsx', grey: "!ok && 'gi-grey-off'", what: 'a Shop row the guild cannot pay for' },
        { file: 'ui/components/dock/DockEquipmentGrid.jsx', grey: "unmet && 'gi-grey-off'", what: 'an item worn below its level' }
    ];
    for (const p of PLACES) {
        it(`⭐ ${p.what} uses the shared grey and no grey of its own`, () => {
            const src = read(p.file);
            expect(src).toContain(p.grey);
            expect(src).not.toMatch(/grayscale|sepia\(|LIMP_FILTER/);
        });
    }

    it('the locked star keeps its off grey under the pointer, outlined white', () => {
        const hovered = rule('.gi-star-btn:focus-visible .gi-star-img.gi-grey-off');
        expect(hovered).toMatch(/filter: var\(--grey-off\)\s+drop-shadow/);
    });

    it('nothing in the Shop row, the star or the worn item fades instead', () => {
        expect(read('ui/components/drawer/ShopPanel.jsx')).not.toContain("!ok && 'opacity-");
        expect(read('ui/components/board/GuildHallBoard.jsx')).not.toContain("'locked' && 'opacity-");
        expect(read('ui/components/dock/DockEquipmentGrid.jsx')).not.toContain("unmet && 'opacity-");
    });
});

describe('the pops: one family', () => {
    const POP = rule('.gi-pop');
    const EDGE = rule('.gi-pop, .gi-pop *');

    it('one font size, an art pixel a font pixel; a crit\'s number twice that', () => {
        expect(POP).toContain('font-size: calc(var(--fx-scale, 1) * 16px);');
        expect(POP).toContain('--pop-ap: calc(var(--fx-scale, 1) * 2px);');
        expect(rule('.gi-pop-big')).toContain('font-size: calc(var(--fx-scale, 1) * 32px);');
    });

    it('⭐ every pop and everything in it wears the edge: one art pixel all round and one more below, hard', () => {
        expect(EDGE).toContain('!important');
        const copies = EDGE.replace(/^[^{]*\{\s*text-shadow:/, '').replace(/!important;?/, '').split(',').map(s => s.trim()).filter(Boolean);
        expect(copies).toHaveLength(11);
        expect(copies.every(c => c.endsWith(' 0 #000'))).toBe(true);
        // The eight round it, then three under it two art pixels down.
        expect(copies.filter(c => c.includes('* 2)'))).toHaveLength(3);
    });

    it('the brighter gold for Crit!, Rare! and Giant!, one green for a gain', () => {
        expect(CSS).toContain('--color-pop-gold: #ffd84a;');
        expect(CSS).toContain('--color-pop-green: #6ee7b7;');
        expect(rule('.gi-pop-gold')).toContain('color: var(--color-pop-gold);');
        expect(rule('.gi-pop-green')).toContain('color: var(--color-pop-green);');
    });

    it('no pop keeps a size, edge or colour of its own', () => {
        expect(CSS).not.toMatch(/\.gi-fx-number|\.gi-ff-(white|red|green|thorns)|\.gi-ff-crit-(word|number)\s*\{|\.gi-fight-float-miss\s*\{/);
        expect(rule('.gi-fight-float')).not.toMatch(/font-size|text-shadow|color/);
    });

    const classes = (el) => el.className.split(' ');
    const fight = (m) => buildFloat({ instanceId: 'e', heroId: 'h', by: 'hero', ...m });

    it('⭐ each fight splash is a pop: white on an enemy, red on a hero, green for a heal; only a crit\'s number big', () => {
        const kinds = [
            [{ kind: MOMENT.HIT, on: 'enemy', amount: 7 }, 'gi-pop-white'],
            [{ kind: MOMENT.HIT, on: 'hero', amount: 7 }, 'gi-pop-red'],
            [{ kind: MOMENT.MISS, on: 'enemy', amount: null }, 'gi-pop-white'],
            [{ kind: MOMENT.HEAL, on: 'hero', amount: 4 }, 'gi-pop-green'],
            [{ kind: MOMENT.TICK, on: 'enemy', amount: 2, statusId: 'status_venom' }, 'gi-pop-red'],
            [{ kind: MOMENT.THORNS, on: 'hero', amount: 2, tone: 'thorns' }, 'gi-pop-red'],
            [{ kind: MOMENT.CRIT, on: 'enemy', amount: 18 }, 'gi-pop-white']
        ];
        for (const [m, colour] of kinds) {
            const el = fight(m);
            expect(classes(el), m.kind).toContain('gi-pop');
            expect(classes(el), m.kind).toContain(colour);
            const big = [...el.querySelectorAll('.gi-pop-big')];
            expect(big.map(b => b.className), m.kind).toEqual(m.kind === MOMENT.CRIT ? ['gi-ff-crit-number gi-pop-big'] : []);
        }
        const crit = fight({ kind: MOMENT.CRIT, on: 'hero', amount: 9 });
        expect(crit.querySelector('.gi-ff-crit-word').className).toContain('gi-pop-gold');
        // A heal's drops are the pops' green too.
        expect(LANDED_TONE.green.popCss).toBe('var(--color-pop-green)');
    });

    describe('work pops', () => {
        registerTokenTypes({
            gp_vein: {
                id: 'gp_vein', name: 'GP Vein', tokenType: 'resource', rarity: 'common', theme: 'fixture', uses: null,
                sprite: 't_ore_vein_copper', requiresHero: true,
                config: { skill: 'mining', skillRequired: 1, cycleTimeMs: 10000, xp: 10, inputs: [], outputs: [] }
            }
        });
        let host;
        let frames;
        let restoreFrames;
        let restoreAnimate;
        const frame = () => {
            const due = [...frames.values()];
            frames.clear();
            for (const cb of due) cb(performance.now());
        };
        beforeEach(() => {
            const proto = window.Element.prototype;
            const had = Object.prototype.hasOwnProperty.call(proto, 'animate');
            const original = proto.animate;
            proto.animate = function animate() {
                return { el: this, onfinish: null, oncancel: null, cancel() {}, finish() {} };
            };
            restoreAnimate = () => { if (had) proto.animate = original; else delete proto.animate; };
            setDrawingPaused(true);
            frames = new Map();
            let next = 0;
            const { requestAnimationFrame: raf, cancelAnimationFrame: caf } = globalThis;
            globalThis.requestAnimationFrame = (cb) => { frames.set(++next, cb); return next; };
            globalThis.cancelAnimationFrame = (id) => { frames.delete(id); };
            restoreFrames = () => { globalThis.requestAnimationFrame = raf; globalThis.cancelAnimationFrame = caf; };
            setDrawingPaused(false);
            GameState.initNew();
            clearMat();
            host = document.createElement('div');
            document.body.appendChild(host);
            MatFx.attachFxHost(host, 2, 1, 1);
        });
        afterEach(() => {
            frame();
            setDrawingPaused(true);
            restoreFrames();
            setDrawingPaused(false);
            MatFx.attachFxHost(null);
            host.remove();
            restoreAnimate();
        });

        it('⭐ +1 green, Rare! and Giant! gold, all one size', () => {
            const vein = placeAt('gp_vein', 400, 400);
            const made = [['+1', 'gain', 'gi-pop-green'], ['Rare!', 'rare', 'gi-pop-gold'], ['Giant!', 'giant', 'gi-pop-gold'], ['Echo!', 'gain', 'gi-pop-green']];
            for (const [text, tone, colour] of made) {
                const el = MatFx.floatNumber(vein.id, text, tone).el;
                expect(classes(el)).toEqual(['gi-pop', colour]);
            }
        });

        it('⭐ reads no size as it is played; the next frame stands its foot on the Token\'s top, on whole pixels', () => {
            const vein = placeAt('gp_vein', 400.4, 400.6);
            const spy = vi.spyOn(window.Element.prototype, 'getBoundingClientRect').mockImplementation(function rect() {
                return { x: 0, y: 0, top: 0, left: 0, right: 21.3, bottom: 16, width: 21.3, height: 16 };
            });
            try {
                const el = MatFx.floatNumber(vein.id, '+1', 'gain').el;
                expect(spy).not.toHaveBeenCalled();
                expect(el.style.translate).toBe('');
                expect(el.style.left).toBe('400px');
                expect(el.style.top).toBe(`${Math.round(400.6 - artRadiusOf('gp_vein'))}px`);
                frame();
                expect(el.style.width).toBe('22px');
                expect(el.style.translate).toBe('-11px -16px');
            } finally {
                spy.mockRestore();
            }
        });
    });
});
