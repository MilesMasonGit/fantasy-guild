// @vitest-environment jsdom
// Limes, the guide's framework: one Limes, in the navigation bar. Hovering him shows the open
// screen's tip (Settings can turn the tips off); a step opens his bubble by itself and only
// collapses to "…"; a click on him opens or shrinks it; a step's target wears the gold outline.
// No Limes on the mat or on any screen. Not a Token: never on the board.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent, act } from '@testing-library/react';
import { GameState } from '../state/GameState.js';
import { INITIAL_STATE, GAME_VERSION } from '../state/StateSchema.js';
import { migrateState } from '../systems/core/SaveMigration.js';
import { SettingsManager } from '../systems/core/SettingsManager.js';
import * as BoardState from '../systems/board/BoardState.js';
import * as LimesGuide from '../systems/quests/LimesGuide.js';
import { LIMES_TEXT, LIMES_SPOTS } from '../systems/quests/limesText.js';
import { NavLimes, LIMES_TIPS_SETTING } from '../ui/components/limes/NavLimes.jsx';
import { limesTipSpot, limesTipWords, navTipPlace, LIMES_SRC } from '../ui/components/limes/limesTips.js';
import {
    getLimes, resetLimes, clickLimes, openLimesStep, closeLimesStep, limesNext, limesClose, limesConversation
} from '../ui/components/limes/limesStore.js';
import { limesTargetSelector, applyLimesMark, watchLimesMark, LIMES_TARGET, LIMES_MARK_ATTR } from '../ui/components/limes/limesMark.js';
import { LIMES_INK, LIMES_FILL_TOP, LIMES_FILL_FOOT } from '../ui/components/board/speechTone.js';
import { BubbleMenu } from '../ui/components/nav/BubbleMenu.jsx';
import { LimesTargetMark } from '../ui/components/limes/LimesTargetMark.jsx';
import { openFightPanel, resetFightPanels } from '../ui/components/combat/fightPanelStore.js';
import { getAllTokenTypes } from '../config/registries/tokenRegistry.js';
import { skillOfType } from '../systems/board/supportLinks.js';
import { GuildUpgradeInspection } from '../ui/components/drawer/GuildUpgradeInspection.jsx';
import { getUpgradeDef } from '../config/guildUpgrades.js';
import { TokenCard } from '../ui/components/board/TokenCard.jsx';
import { FightPanelView } from '../ui/components/combat/FightPanel.jsx';
import { KIT_FIGHTS, kitPanelView } from './fixtures/combatKit.js';
import { EncyclopediaScreen } from '../ui/components/encyclopedia/EncyclopediaScreen.jsx';
import { ShopPanel } from '../ui/components/drawer/ShopPanel.jsx';
import { DeckDndProvider } from '../ui/dnd/DndKit.jsx';
import { GUILD_HALL_TYPE } from '../systems/atlas/StarterCamp.js';

const h = React.createElement;
const q = (sel) => document.querySelector(sel);
const NAV_UI = { nav: { isActive: () => false, toggle: () => {} } };

beforeEach(() => {
    GameState.initNew();
    resetLimes();
    resetFightPanels();
    SettingsManager.set(LIMES_TIPS_SETTING, true);
});
afterEach(() => {
    cleanup();
    resetLimes();
    resetFightPanels();
});

describe('what Limes says (the store)', () => {
    it('a step opens by itself and stays: Close and a click only collapse it to "…", a click opens it again', () => {
        expect(clickLimes()).toBe(false);
        expect(limesConversation()).toBeNull();
        openLimesStep({ id: 'lesson_1', lines: ['One', 'Two'] });
        expect(limesConversation()).toMatchObject({ kind: 'step', lines: ['One', 'Two'], index: 0, collapsed: false });
        limesNext();
        limesNext();
        expect(limesConversation().index).toBe(1);
        limesClose();
        expect(limesConversation()).toMatchObject({ kind: 'step', collapsed: true });
        expect(clickLimes()).toBe(true);
        expect(limesConversation()).toMatchObject({ kind: 'step', collapsed: false, index: 1 });
        closeLimesStep('another');
        expect(getLimes().step).not.toBeNull();
        closeLimesStep('lesson_1');
        expect(limesConversation()).toBeNull();
    });

    it('a step with an onClose (a big moment) is ended by its Close, which calls it', () => {
        let heard = 0;
        openLimesStep({ id: 'm', lines: ['Hooray'], onClose: () => { heard += 1; } });
        limesClose();
        expect(getLimes().step).toBeNull();
        expect(heard).toBe(1);
    });

    it('every word is in the one words file: a tip for each screen and the mat, the buttons; no mat talk', () => {
        expect(LIMES_TEXT.talk).toBeUndefined();
        expect(LIMES_SPOTS).toEqual(['mat', 'bank', 'shop', 'shopCarry', 'worldMap', 'guildHall', 'hallStar', 'heroDrawer', 'tokenCard', 'fight', 'encyclopedia', 'settings']);
        for (const spot of LIMES_SPOTS) expect(LIMES_TEXT.blurbs[spot].length).toBeGreaterThan(10);
        expect(typeof LIMES_TEXT.skillTips).toBe('object');
        expect(LIMES_TEXT.buttons).toMatchObject({ next: 'Next', close: 'Close', more: '…' });
    });
});

describe('which tip the nav Limes gives (pure)', () => {
    const skilled = Object.values(getAllTokenTypes()).find(d => d.config?.skill);

    it('the open screen\'s, most specific first; the mat\'s with none open', () => {
        expect(limesTipSpot({})).toEqual({ spot: 'mat', skill: null });
        expect(limesTipSpot({ bank: true }).spot).toBe('bank');
        expect(limesTipSpot({ shop: true }).spot).toBe('shop');
        expect(limesTipSpot({ worldMap: true }).spot).toBe('worldMap');
        expect(limesTipSpot({ encyclopedia: true }).spot).toBe('encyclopedia');
        expect(limesTipSpot({ guildHall: true }).spot).toBe('guildHall');
        expect(limesTipSpot({ guildHall: true, star: 'roster_size' }).spot).toBe('hallStar');
        expect(limesTipSpot({ bank: true, heroId: 'h1' }).spot).toBe('heroDrawer');
        expect(limesTipSpot({ bank: true, heroId: 'h1', tokenType: skilled.id }).spot).toBe('tokenCard');
        expect(limesTipSpot({ tokenType: skilled.id, fight: true }).spot).toBe('fight');
        expect(limesTipSpot({ shop: true, shopCarry: true }).spot).toBe('shopCarry');
        expect(limesTipSpot({ bank: true, settings: true }).spot).toBe('settings');
    });

    it('a card\'s tip carries its skill, and falls back to the card\'s words while that skill has none', () => {
        const tip = limesTipSpot({ tokenType: skilled.id });
        expect(tip).toEqual({ spot: 'tokenCard', skill: skillOfType(skilled) });
        expect(tip.skill).toBe(skilled.config.skill);
        expect(limesTipWords(tip)).toBe(LIMES_TEXT.skillTips[tip.skill] || LIMES_TEXT.blurbs.tokenCard);
    });

    it('on the mat alone, the lesson step\'s line, else the general tip; a screen\'s tip whatever the step', () => {
        const step = { lines: ['First', 'Second'], index: 1 };
        expect(limesTipWords({ spot: 'mat' }, step)).toBe('Second');
        expect(limesTipWords({ spot: 'mat' }, null)).toBe(LIMES_TEXT.blurbs.mat);
        expect(limesTipWords({ spot: 'bank' }, step)).toBe(LIMES_TEXT.blurbs.bank);
    });

    it('the bubble sits over Limes\'s head, reaching toward the mat, its tail on his mat side, never off the window', () => {
        const head = { x: 75, half: 80, top: 700, bottom: 835 };
        const left = navTipPlace(head, 300, 100, 1920, 1080, 'left');
        expect(left.above).toBe(true);
        expect(left.top + 100).toBeLessThan(700);
        // Clear of the round buttons above him: the box starts past his middle.
        expect(left.left).toBeGreaterThan(75);
        expect(left.left + left.tail).toBe(135);
        const right = navTipPlace({ ...head, x: 1845 }, 300, 100, 1920, 1080, 'right');
        expect(right.left + 300).toBeLessThan(1845);
        expect(right.left + right.tail).toBe(1785);
        const noRoom = navTipPlace({ x: 75, half: 80, top: 20, bottom: 150 }, 300, 100, 1920, 1080, 'left');
        expect(noRoom.above).toBe(false);
        expect(noRoom.top).toBeGreaterThanOrEqual(150);
    });
});

describe('the nav Limes (drawn)', () => {
    const mount = (screens = {}) => render(h(NavLimes, { screens, side: 'left' }));
    const sprite = () => q('[data-limes-sprite]');
    const words = () => q('[data-nav-limes-bubble] [data-limes-words]')?.textContent ?? null;

    it('is Limes\'s own sprite; hovering him shows the open screen\'s tip in his green, and it follows the screen', () => {
        const { rerender } = mount();
        expect(sprite().querySelector('img').getAttribute('src')).toBe(LIMES_SRC);
        expect(q('[data-nav-limes-bubble]')).toBeNull();
        fireEvent.pointerEnter(sprite());
        expect(words()).toBe(LIMES_TEXT.blurbs.mat);
        expect(q('[data-nav-limes-bubble="tip"] [data-speech-tone]').getAttribute('data-speech-tone')).toBe('limes');
        rerender(h(NavLimes, { screens: { bank: true } }));
        expect(words()).toBe(LIMES_TEXT.blurbs.bank);
        rerender(h(NavLimes, { screens: { shop: true } }));
        expect(words()).toBe(LIMES_TEXT.blurbs.shop);
        rerender(h(NavLimes, { screens: { tokenType: GUILD_HALL_TYPE } }));
        expect(words()).toBe(LIMES_TEXT.blurbs.tokenCard);
        fireEvent.pointerLeave(sprite());
        expect(q('[data-nav-limes-bubble]')).toBeNull();
    });

    it('an open fight window gives the fight\'s tip', () => {
        mount({ bank: true });
        act(() => openFightPanel('hero_1'));
        fireEvent.pointerEnter(sprite());
        expect(words()).toBe(LIMES_TEXT.blurbs.fight);
    });

    it('the Settings switch turns the tips off; a step still speaks', () => {
        SettingsManager.set(LIMES_TIPS_SETTING, false);
        mount();
        fireEvent.pointerEnter(sprite());
        expect(q('[data-nav-limes-bubble]')).toBeNull();
        act(() => openLimesStep({ id: 'st', lines: ['Buy a Foundation'] }));
        expect(words()).toBe('Buy a Foundation');
    });

    it('a step\'s bubble has Next and Close; Close shrinks it to "…", a click on Limes opens it again', () => {
        mount();
        act(() => openLimesStep({ id: 'x', lines: ['Hello', 'Again'] }));
        expect(q('[data-nav-limes-bubble="step"] [data-limes-bubble="step"]')).not.toBeNull();
        fireEvent.click(q('button[data-limes-next]'));
        expect(words()).toBe('Again');
        fireEvent.click(q('button[data-limes-close]'));
        expect(q('[data-limes-bubble="collapsed"]').textContent).toBe('…');
        fireEvent.click(sprite());
        expect(words()).toBe('Again');
        fireEvent.click(q('button[data-limes-close]'));
        // Shrunk, a hover on the mat alone shows the step's line as the tip.
        fireEvent.pointerEnter(sprite());
        expect(q('[data-nav-limes-bubble="tip"]')).not.toBeNull();
        expect(words()).toBe('Again');
    });

    it('is a nav orb above Settings: the same size as the others, tucked at rest and popping out on hover like them', () => {
        render(h(BubbleMenu, { ui: NAV_UI, side: 'left', limesScreens: {} }));
        const limes = q('nav [data-nav-limes]');
        expect(limes).not.toBeNull();
        expect(limes.getAttribute('data-nav-bubble')).toBe('tucked');
        const slide = limes.querySelector('[data-bubble-slide]');
        const other = q('#bank-bubble-target [data-bubble-slide]');
        expect(slide.className).toBe(other.className);
        expect(limes.querySelector('button').className).toBe(q('#bank-bubble-target button').className);
        const order = [...q('nav').children];
        const settings = order.findIndex(el => el.querySelector('button[aria-label="Settings"]'));
        expect(order.indexOf(limes)).toBe(settings - 1);
    });
});

describe('no Limes on the mat or on any screen', () => {
    const noop = () => {};
    const none = () => expect(document.querySelectorAll('[data-limes-blurb], [data-limes]')).toHaveLength(0);

    it('the Upgrade drawer, the Token card, the fight window, the Encyclopedia and the Shop have none', () => {
        render(h(GuildUpgradeInspection, { upgradeDef: getUpgradeDef('roster_size'), onClose: noop }));
        none();
        cleanup();
        render(h(TokenCard, { typeId: GUILD_HALL_TYPE, onClose: noop }));
        expect(q('[data-token-card]')).not.toBeNull();
        none();
        cleanup();
        render(h(FightPanelView, { view: kitPanelView(), fights: KIT_FIGHTS, onClose: noop, onDragStart: noop, logOpen: false, onToggleLog: noop, tab: 'last', onTab: noop }));
        none();
        cleanup();
        render(h(EncyclopediaScreen, { onClose: noop }));
        none();
        cleanup();
        render(h(DeckDndProvider, null, h(ShopPanel, { isOpen: true, onClose: noop })));
        none();
    });
});

describe('what the save keeps of Limes', () => {
    it('the lessons switch is saved in the guide section, and nothing on the board', () => {
        const tokensBefore = BoardState.tokens().length;
        LimesGuide.setLimesSpot({ x: 400.4, y: 300.6 });
        LimesGuide.setLessons(false);
        const saved = GameState.serialize().state;
        expect(saved.guide).toEqual({ limesSpot: { x: 400, y: 301 }, lessons: false, progress: null });
        expect(BoardState.tokens().length).toBe(tokensBefore);
        LimesGuide.setLimesSpot(null);
        expect(LimesGuide.limesSpot()).toBeNull();
    });

    it('a save from before Limes loads with the lessons switch on and no lessons to give', () => {
        const old = structuredClone(INITIAL_STATE);
        delete old.guide;
        const migrated = migrateState(old, GAME_VERSION);
        expect(migrated.guide).toEqual({ limesSpot: null, lessons: true, progress: null });
    });
});

describe('the gold outline on a step\'s target', () => {
    it('finds a Token, a type, a nav bubble, a Bank item and a Hall star', () => {
        expect(limesTargetSelector({ kind: LIMES_TARGET.TOKEN, id: 't1' })).toBe('[data-token-art="true"][data-token-id="t1"]');
        expect(limesTargetSelector({ kind: LIMES_TARGET.TOKEN_TYPE, id: 'token_guild_hall' })).toBe('[data-token-art="true"][data-token-type="token_guild_hall"]');
        expect(limesTargetSelector({ kind: LIMES_TARGET.NAV, id: 'bank' })).toBe('[id="bank-bubble-target"] [data-bubble-slide] > button');
        expect(limesTargetSelector({ kind: LIMES_TARGET.BANK_ITEM, id: 'item_oak_wood' })).toBe('[data-bank-item="item_oak_wood"]');
        expect(limesTargetSelector({ kind: LIMES_TARGET.HALL_STAR, id: 'roster_size' })).toBe('[data-hall-node="roster_size"]');
        expect(limesTargetSelector({ kind: 'nope', id: 'x' })).toBeNull();
        expect(limesTargetSelector(null)).toBeNull();
    });

    it('a nav bubble a step names is found in the bar, and stays popped out while outlined', () => {
        render(h(BubbleMenu, { ui: NAV_UI, side: 'left', limesScreens: {} }));
        applyLimesMark(limesTargetSelector({ kind: LIMES_TARGET.NAV, id: 'bank' }));
        const marked = document.querySelectorAll(`[${LIMES_MARK_ATTR}="target"]`);
        expect(marked).toHaveLength(1);
        expect(marked[0].closest('#bank-bubble-target')).not.toBeNull();
        expect(marked[0].closest('[data-bubble-slide]').className).toContain('has-[[data-limes-mark]]:translate-x-0');
        applyLimesMark(null);
    });

    it('marks what the step names, unmarks what it no longer names, and leaves any other mark alone', () => {
        document.body.innerHTML = '<div data-bank-item="a"></div><div data-bank-item="b"></div><img data-limes-mark="glow">';
        applyLimesMark('[data-bank-item="a"]');
        expect(q('[data-bank-item="a"]').getAttribute(LIMES_MARK_ATTR)).toBe('target');
        applyLimesMark('[data-bank-item="b"]');
        expect(q('[data-bank-item="a"]').hasAttribute(LIMES_MARK_ATTR)).toBe(false);
        expect(q('[data-bank-item="b"]').getAttribute(LIMES_MARK_ATTR)).toBe('target');
        applyLimesMark(null);
        expect(document.querySelectorAll(`[${LIMES_MARK_ATTR}="target"]`)).toHaveLength(0);
        expect(q('img').getAttribute(LIMES_MARK_ATTR)).toBe('glow');
        document.body.innerHTML = '';
    });

    it('hides while the step\'s bubble is shrunk to "…" and comes back when it is opened again', () => {
        document.body.innerHTML = '<div data-bank-item="a"></div>';
        const item = document.querySelector('[data-bank-item="a"]');
        render(h(LimesTargetMark));
        act(() => openLimesStep({ id: 'st', lines: ['Find it'], target: { kind: LIMES_TARGET.BANK_ITEM, id: 'a' } }));
        expect(item.getAttribute(LIMES_MARK_ATTR)).toBe('target');
        act(() => limesClose());
        expect(item.hasAttribute(LIMES_MARK_ATTR)).toBe(false);
        act(() => { clickLimes(); });
        expect(item.getAttribute(LIMES_MARK_ATTR)).toBe('target');
        act(() => closeLimesStep('st'));
        expect(item.hasAttribute(LIMES_MARK_ATTR)).toBe(false);
    });
    it('ends with its step: a re-mark already queued for the next frame does not put it back', async () => {
        document.body.innerHTML = '<div data-bank-item="a"></div>';
        const stop = watchLimesMark({ kind: LIMES_TARGET.BANK_ITEM, id: 'a' });
        expect(q('[data-bank-item="a"]').getAttribute(LIMES_MARK_ATTR)).toBe('target');
        document.body.appendChild(document.createElement('span'));
        await Promise.resolve();
        stop();
        await new Promise(r => setTimeout(r, 60));
        expect(q('[data-bank-item="a"]').hasAttribute(LIMES_MARK_ATTR)).toBe(false);
        document.body.innerHTML = '';
    });
});

describe('Limes\'s green bubble reads clearly', () => {
    const lum = (hex) => {
        const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
            .map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    const contrast = (a, b) => {
        const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
        return (hi + 0.05) / (lo + 0.05);
    };
    it('its dark words keep at least 7:1 against both ends of the lime gradient', () => {
        expect(contrast(LIMES_INK, LIMES_FILL_TOP)).toBeGreaterThan(7);
        expect(contrast(LIMES_INK, LIMES_FILL_FOOT)).toBeGreaterThan(7);
    });
});
