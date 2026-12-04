// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { KIT_CURRENT, kitPanelView } from './fixtures/combatKit.js';
import { FightPanelView } from '../ui/components/combat/FightPanel.jsx';

/**
 * The fight window under Berserk (brief 1130 S3.1): the hero's resistances tooltip ends with what a
 * Berserk hero takes, after the resistances themselves; without Berserk it reads as before.
 */

afterEach(cleanup);

const hover = (el) => fireEvent.pointerEnter(el, { clientX: 10, clientY: 10, pointerType: 'mouse', buttons: 0 });

function resistsTip(takenLines) {
    const view = kitPanelView();
    view.hero = { ...view.hero, takenLines };
    const root = render(React.createElement(FightPanelView, {
        view, fights: { current: KIT_CURRENT, last: null }, onClose: () => {},
        logOpen: false, onToggleLog: () => {}, tab: 'current', onTab: () => {}
    })).container;
    const value = root.querySelector('[data-fight-stat="resists"] [data-fight-side="hero"] .cursor-help');
    expect(value).not.toBeNull();
    hover(value);
    return document.body.textContent;
}

describe('the resistances tooltip of a Berserk hero', () => {
    it('says hits on them deal twice the damage', () => {
        expect(resistsTip(['Berserk: hits on Aela deal twice the damage'])).toContain('Berserk: hits on Aela deal twice the damage');
    });

    it('says nothing of it without Berserk', () => {
        expect(resistsTip(undefined)).not.toContain('Berserk');
    });
});
