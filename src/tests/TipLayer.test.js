// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import React from 'react';
import { render, cleanup, fireEvent } from '@testing-library/react';
import { TipLayer, tipOwner } from '../ui/components/base/Tooltip.jsx';

/**
 * A plain element's one-line tip (`data-tip`), where a browser `title` used to be: the game's
 * tooltip box, at once on hover, gone on a press until the pointer moves on.
 */

const h = React.createElement;
afterEach(cleanup);

const shown = () => document.querySelector('[data-tip-layer]');

function mount() {
    return render(h(React.Fragment, null,
        h(TipLayer),
        h('button', { 'data-tip': 'Look it up in the Encyclopedia', 'aria-label': 'Look it up' }, h('span', { 'data-inner': '' }, 'book')),
        h('div', { 'data-tip': 'The ribbon says this' },
            h('span', { 'data-tip': '', 'data-stopper': '' }, 'badge'),
            h('span', { 'data-plain': '' }, 'text')),
        h('p', { 'data-none': '' }, 'no tip')));
}

describe('the data-tip layer', () => {
    it('shows the game tooltip at once over an element with a data-tip, or anything inside it', () => {
        const { container } = mount();
        expect(shown()).toBeNull();
        fireEvent.pointerOver(container.querySelector('[data-inner]'));
        expect(shown()).not.toBeNull();
        expect(shown().getAttribute('role')).toBe('tooltip');
        expect(shown().hasAttribute('data-tooltip')).toBe(true);
        expect(shown().textContent).toBe('Look it up in the Encyclopedia');
        fireEvent.pointerOver(container.querySelector('[data-none]'));
        expect(shown()).toBeNull();
    });

    it('an empty data-tip keeps an outer tip off its element', () => {
        const { container } = mount();
        fireEvent.pointerOver(container.querySelector('[data-plain]'));
        expect(shown().textContent).toBe('The ribbon says this');
        fireEvent.pointerOver(container.querySelector('[data-stopper]'));
        expect(shown()).toBeNull();
        expect(tipOwner(container.querySelector('[data-stopper]'))).toBeNull();
    });

    it('a press hides it until the pointer reaches another element', () => {
        const { container } = mount();
        const inner = container.querySelector('[data-inner]');
        fireEvent.pointerOver(inner);
        fireEvent.pointerDown(inner);
        expect(shown()).toBeNull();
        fireEvent.pointerMove(inner);
        expect(shown()).toBeNull();
        fireEvent.pointerOver(container.querySelector('[data-plain]'));
        expect(shown().textContent).toBe('The ribbon says this');
    });

    it('never for touch, nor while a button is held', () => {
        const { container } = mount();
        fireEvent.pointerOver(container.querySelector('[data-inner]'), { pointerType: 'touch' });
        expect(shown()).toBeNull();
        fireEvent.pointerMove(container.querySelector('[data-inner]'), { buttons: 1 });
        expect(shown()).toBeNull();
    });

    it('goes with its element once the pointer moves on', () => {
        function Gone({ on }) { return h(React.Fragment, null, on ? h('button', { 'data-tip': 'Soon gone', 'data-gone': '' }, 'x') : null, h('p', { 'data-under': '' }, 'under')); }
        const view = render(h(React.Fragment, null, h(TipLayer), h(Gone, { on: true })));
        fireEvent.pointerOver(view.container.querySelector('[data-gone]'));
        expect(shown().textContent).toBe('Soon gone');
        view.rerender(h(React.Fragment, null, h(TipLayer), h(Gone, { on: false })));
        fireEvent.pointerMove(view.container.querySelector('[data-under]'));
        expect(shown()).toBeNull();
    });
});
