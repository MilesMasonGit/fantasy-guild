// @vitest-environment jsdom
// The title screen: the game's name heads the menu panel over the live mat, and the panel's Load
// shows the three save slots in the kit, the slot stats as Lucide marks; load, delete and its
// confirm and the slot messages keep working; the owner's logo replaces the name once its file
// exists. The title's picture frame (`TitleScreen`) keeps its painting stand-in.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { SlotSelectionModal } from '../ui/modals/SlotSelectionModal.jsx';
import { TitleScreen } from '../ui/components/title/TitleScreen.jsx';
import { LANDING_PANEL } from '../ui/components/title/LandingPanel.jsx';
import { SaveManager } from '../systems/core/SaveManager.js';
import * as NotificationSystem from '../systems/core/NotificationSystem.js';
import {
    TITLE_LOGO_SRC, TITLE_PAINTING_SRC, TITLE_BANNER, coverScale, fitScale
} from '../ui/components/title/titleArt.js';
import { areaBannerSrc } from '../config/areaBanners.js';
import { slotAway } from '../ui/components/title/slotAway.js';
import { AWAY_REPLACES_LAST_SAVED, SLOT_RING } from '../ui/modals/SlotSelectionModal.jsx';
import { CATCH_UP } from '../config/loopConstants.js';
import { GAME_VERSION } from '../state/StateSchema.js';

const h = React.createElement;
const HOUR = 60 * 60 * 1000;

const slotSave = (heroes, savedAt) => JSON.stringify({
    version: GAME_VERSION, savedAt, state: { heroes: Array.from({ length: heroes }, (_, i) => ({ id: `h${i}` })), meta: { totalPlaytime: 2 * HOUR + 5 * 60 * 1000 } }
});

const row = (n) => document.querySelector(`[data-save-slot="${n}"]`);
/** The title opens on its menu; the slots are behind its Load. */
const openSlots = (props = {}) => {
    const out = render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {}, ...props }));
    fireEvent.click(document.querySelector('button[data-landing-item="load"]'));
    return out;
};
const EMOJI = /\p{Extended_Pictographic}/u;

function plantSlots() {
    localStorage.setItem('tabletop_guild_slot_0', slotSave(3, Date.now() - 3 * HOUR));
    localStorage.setItem('tabletop_guild_slot_2', '{"version":"0.8.1", "savedAt": 12'); // cut off mid-write
    localStorage.setItem('tabletop_guild_last_slot', '0');
}

beforeEach(() => {
    localStorage.clear();
    NotificationSystem.dismissAll();
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('the slots', () => {
    it('shows a filled, an empty and a damaged slot for what each holds', () => {
        plantSlots();
        openSlots();
        expect(row(1).getAttribute('data-slot-state')).toBe('filled');
        expect(row(2).getAttribute('data-slot-state')).toBe('empty');
        expect(row(3).getAttribute('data-slot-state')).toBe('damaged');
        expect(row(1).textContent).toContain('Last played');
        expect(row(2).textContent).toContain('New game');
        expect(row(3).textContent).toContain('damaged');
    });

    it('a filled slot\'s stats are Lucide marks with their values, and no emoji shows anywhere', () => {
        plantSlots();
        openSlots();
        const stat = (name) => row(1).querySelector(`[data-slot-stat="${name}"]`);
        expect(stat('heroes').textContent.trim()).toBe('3');
        expect(stat('playtime').textContent.trim()).toBe('2h 5m');
        for (const name of ['heroes', 'playtime']) {
            expect(stat(name).querySelector('svg.lucide'), name).not.toBeNull();
        }
        expect(document.body.textContent).not.toMatch(EMOJI);
    });

    it('Load hands the slot to the game; New Game opens the new-game screen, whose Begin hands it over', () => {
        plantSlots();
        const onSelect = vi.fn();
        openSlots({ onSelect });
        fireEvent.click([...row(1).querySelectorAll('button')].find(b => b.textContent.includes('Load')));
        fireEvent.click([...row(2).querySelectorAll('button')].find(b => b.textContent.includes('New game')));
        expect(onSelect.mock.calls.map(c => c[0])).toEqual([0]);
        expect(document.querySelector('[data-new-game-screen="2"]')).not.toBeNull();
        fireEvent.click(document.querySelector('button[data-new-game-begin]'));
        expect(onSelect.mock.calls.map(c => c[0])).toEqual([0, 1]);
        expect(onSelect.mock.calls[1][1].setup).toMatchObject({ guildName: 'The Guild', worldSeed: expect.any(Number) });
    });

    it('a slot shows the name of its Guild, with the slot number beside it; a save from before names shows the number', () => {
        plantSlots();
        const named = JSON.parse(slotSave(1, Date.now()));
        named.state.meta.guildName = 'The Lantern Company';
        localStorage.setItem('tabletop_guild_slot_1', JSON.stringify(named));
        openSlots();
        expect(row(2).querySelector('[data-slot-guild-name]').textContent).toBe('The Lantern Company');
        expect(row(2).textContent).toContain('Slot 2');
        expect(row(1).querySelector('[data-slot-guild-name]')).toBeNull();
        expect(row(1).textContent).toContain('Slot 1');
    });

    it('delete asks first; Cancel keeps the save, Confirm removes it and says so', () => {
        plantSlots();
        openSlots();
        fireEvent.click(row(1).querySelector('[data-slot-delete]'));
        expect(row(1).textContent).toContain('Delete forever?');
        fireEvent.click([...row(1).querySelectorAll('button')].find(b => b.textContent.includes('Cancel')));
        expect(row(1).textContent).not.toContain('Delete forever?');
        expect(localStorage.getItem('tabletop_guild_slot_0')).not.toBeNull();

        fireEvent.click(row(1).querySelector('[data-slot-delete]'));
        fireEvent.click([...row(1).querySelectorAll('button')].find(b => b.textContent.includes('Confirm')));
        expect(localStorage.getItem('tabletop_guild_slot_0')).toBeNull();
        expect(row(1).getAttribute('data-slot-state')).toBe('empty');
        expect(document.querySelector('[data-slot-message]').textContent).toBe('Slot 1 deleted');
    });

    it('a damaged slot can be deleted, which frees it', () => {
        plantSlots();
        openSlots();
        fireEvent.click(row(3).querySelector('[data-slot-delete]'));
        fireEvent.click([...row(3).querySelectorAll('button')].find(b => b.textContent.includes('Confirm')));
        expect(localStorage.getItem('tabletop_guild_slot_2')).toBeNull();
        expect(row(3).getAttribute('data-slot-state')).toBe('empty');
    });

    it('a refused load\'s message shows red under the slots', () => {
        openSlots();
        act(() => { NotificationSystem.notify('This save appears to be damaged and could not be loaded.', 'error'); });
        const line = document.querySelector('[data-slot-message]');
        expect(line.textContent).toContain('damaged');
        expect(line.className).toContain('text-red-400');
    });

    it('a slot whose save cannot be parsed reads as damaged, not empty', () => {
        localStorage.setItem('tabletop_guild_slot_1', 'not json');
        expect(SaveManager.getSlotInfo(1)).toMatchObject({ slotIndex: 1, damaged: true });
        expect(SaveManager.getSlotInfo(0)).toBeNull();
    });
});

describe('the title', () => {
    const fakeImages = (sizes) => class FakeImage {
        set src(v) {
            this._src = v;
            const size = sizes[v];
            if (size) {
                [this.naturalWidth, this.naturalHeight] = size;
                queueMicrotask(() => this.onload?.());
            } else {
                queueMicrotask(() => this.onerror?.());
            }
        }
        get src() { return this._src; }
    };

    it('the game\'s name heads the panel in the font\'s largest step, with no picture over the live mat', () => {
        render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {} }));
        const name = document.querySelector('[data-title-name]');
        expect(name.getAttribute('data-title-name')).toBe('text');
        expect(name.textContent).toBe('Tabletop Guild');
        expect(name.className).toContain('text-2xl');
        expect(name.closest('[data-landing-panel]')).not.toBeNull();
        expect(document.querySelector('[data-title-picture]')).toBeNull();
    });

    it('the owner\'s logo replaces the name once its file loads, at a whole multiple, in the same box', async () => {
        vi.stubGlobal('Image', fakeImages({ [TITLE_LOGO_SRC]: [200, 60] }));
        render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {} }));
        await act(async () => { await Promise.resolve(); });
        const name = document.querySelector('[data-title-name]');
        expect(name.getAttribute('data-title-name')).toBe('logo');
        const logo = name.querySelector('img');
        expect(logo.getAttribute('src')).toBe(TITLE_LOGO_SRC);
        expect(parseInt(logo.style.width) % 200).toBe(0);
        expect(parseInt(logo.style.height)).toBeLessThanOrEqual(LANDING_PANEL.logoHeightPx);
        expect(name.closest('[data-landing-logo]').style.height).toBe(`${LANDING_PANEL.logoHeightPx}px`);
    });

    it('a missing logo keeps the name', async () => {
        class MissingImage { set src(v) { queueMicrotask(() => this.onerror?.()); } }
        vi.stubGlobal('Image', MissingImage);
        render(h(SlotSelectionModal, { isOpen: true, onSelect: () => {} }));
        await act(async () => { await Promise.resolve(); });
        expect(document.querySelector('[data-title-name]').getAttribute('data-title-name')).toBe('text');
    });

    it('the title\'s picture frame: the banner stand-in, and the owner\'s painting once its file loads', async () => {
        render(h(TitleScreen, {}));
        expect(document.querySelector('[data-title-picture]').getAttribute('data-title-picture')).toBe(areaBannerSrc(TITLE_BANNER));
        cleanup();
        vi.stubGlobal('Image', fakeImages({ [TITLE_PAINTING_SRC]: [480, 270] }));
        render(h(TitleScreen, {}));
        await act(async () => { await Promise.resolve(); });
        expect(document.querySelector('[data-title-picture]').getAttribute('data-title-picture')).toBe(TITLE_PAINTING_SRC);
    });
});

describe('whole-pixel scales', () => {
    it('cover grows by whole steps, shrinks a picture bigger than the box', () => {
        expect(coverScale({ width: 256, height: 256 }, { width: 1366, height: 768 })).toBe(6);
        expect(coverScale({ width: 256, height: 256 }, { width: 1920, height: 1080 })).toBe(8);
        expect(coverScale({ width: 256, height: 256 }, { width: 256, height: 100 })).toBe(1);
        expect(coverScale({ width: 3840, height: 2160 }, { width: 1920, height: 1080 })).toBe(0.5);
    });

    it('fit is the largest whole multiple inside the box, at least 1', () => {
        expect(fitScale({ width: 200, height: 60 }, { width: 672, height: 240 })).toBe(3);
        expect(fitScale({ width: 900, height: 60 }, { width: 672, height: 240 })).toBe(1);
    });
});

describe('each slot shows the time away it has built up, as the away summary\'s ring did', () => {
    const MIN = 60 * 1000;
    const now = 1_800_000_000_000;
    const info = (ago) => ({ slotIndex: 0, lastSavedAt: now - ago });
    const ringOf = (n) => row(n).querySelector('[data-away-ring]');

    it('the time a load would catch up, in the summary\'s words, and the ring\'s fill of the 24 h limit', () => {
        expect(slotAway(info(45 * MIN + 30 * 1000), now)).toEqual({ ms: 45 * MIN + 30 * 1000, fraction: 45.5 / 1440, text: '45m 30s' });
        expect(slotAway(info(3 * HOUR + 12 * MIN), now)).toMatchObject({ fraction: 192 / 1440, text: '3h 12m' });
        expect(slotAway(info(12 * HOUR), now)).toMatchObject({ fraction: 0.5, text: '12h' });
        expect(slotAway(info(24 * HOUR), now)).toMatchObject({ fraction: 1, text: '24h' });
    });

    it('past the 24 hours a load plays: a full ring and 24h, never days', () => {
        expect(CATCH_UP.CAP_MS).toBe(24 * HOUR);
        for (const ago of [24 * HOUR + MIN, 30 * HOUR, 40 * 24 * HOUR]) {
            expect(slotAway(info(ago), now)).toEqual({ ms: 24 * HOUR, fraction: 1, text: '24h' });
        }
    });

    it('played moments ago (under a minute, which a load does not catch up), or a save time ahead of the clock: <1m', () => {
        expect(slotAway(info(20 * 1000), now)).toMatchObject({ fraction: 20 / 86400, text: '<1m' });
        expect(slotAway(info(0), now)).toMatchObject({ fraction: 0, text: '<1m' });
        expect(slotAway(info(-5 * MIN), now)).toMatchObject({ ms: 0, fraction: 0, text: '<1m' });
        expect(slotAway(info(MIN), now).text).toBe('1m');
    });

    it('nothing for an empty or damaged slot, or one with no save time', () => {
        expect(slotAway(null, now)).toBeNull();
        expect(slotAway({ slotIndex: 2, damaged: true }, now)).toBeNull();
        expect(slotAway({ slotIndex: 0, lastSavedAt: null }, now)).toBeNull();
    });

    it('on the screen: each used slot leads with the ring, which replaces last saved, whose time moves to its tip; none on empty or damaged slots', () => {
        expect(AWAY_REPLACES_LAST_SAVED).toBe(true);
        plantSlots();
        localStorage.setItem('tabletop_guild_slot_1', slotSave(1, Date.now() - 30 * HOUR));
        openSlots();
        const ring = ringOf(1);
        expect(row(1).firstElementChild).toBe(ring);
        expect(ring.querySelector('[data-away-ring-time]').textContent).toBe('3h');
        expect(Number(ring.getAttribute('data-away-ring'))).toBeCloseTo(3 / 24, 3);
        expect(ring.getAttribute('data-tip')).toBe('Time away, played when you load, up to 24 h (last saved 3 hours ago)');
        expect(ring.getAttribute('role')).toBe('img');
        expect(row(1).querySelector('[data-slot-stat="saved"]')).toBeNull();
        expect(row(1).querySelector('[data-slot-stat="away"]')).toBeNull();
        expect(ringOf(2).querySelector('[data-away-ring-time]').textContent).toBe('24h');
        expect(ringOf(2).getAttribute('data-away-ring')).toBe('1');
        localStorage.removeItem('tabletop_guild_slot_1');
        cleanup();
        openSlots();
        expect(ringOf(2)).toBeNull();
        expect(ringOf(3)).toBeNull();
        expect(row(2).querySelector('[data-slot-stat]')).toBeNull();
        expect(row(3).querySelector('[data-slot-stat]')).toBeNull();
    });

    it('the ring is drawn in whole pixels, and fills its share of the round', () => {
        expect(Number.isInteger(SLOT_RING.SIZE) && Number.isInteger(SLOT_RING.STROKE)).toBe(true);
        localStorage.setItem('tabletop_guild_slot_0', slotSave(1, Date.now() - 6 * HOUR));
        localStorage.setItem('tabletop_guild_slot_1', slotSave(1, Date.now() - 3 * HOUR - 12 * MIN - 5000));
        openSlots();
        // Hours over minutes, so a two-part time fits inside the small ring.
        expect([...ringOf(2).querySelectorAll('[data-away-ring-time] > span')].map(p => p.textContent)).toEqual(['3h', '12m']);
        const ring = ringOf(1);
        expect(ring.style.width).toBe(`${SLOT_RING.SIZE}px`);
        expect(ring.style.height).toBe(`${SLOT_RING.SIZE}px`);
        const fill = ring.querySelector('[data-away-ring-fill]');
        const round = Number(fill.getAttribute('stroke-dasharray'));
        expect(1 - Number(fill.getAttribute('stroke-dashoffset')) / round).toBeCloseTo(0.25, 3);
    });
});
