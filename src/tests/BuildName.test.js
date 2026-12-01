// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';
import React from 'react';
import { render, cleanup } from '@testing-library/react';
import { stampedBuildName, versionLine } from '../config/buildName.js';
import { SettingsModal } from '../ui/modals/SettingsModal.jsx';

/** Settings names the build: stamped from FG_BUILD_NAME at build time, "dev build" otherwise. */

describe('the name stamped into a build', () => {
    it('is the named folder, else "dev build", and nothing in a ship build', () => {
        expect(stampedBuildName('2026-11-29-features', 'production')).toBe('2026-11-29-features');
        expect(stampedBuildName('  2026-11-29-features ', 'production')).toBe('2026-11-29-features');
        expect(stampedBuildName(undefined, 'production')).toBe('dev build');
        expect(stampedBuildName('', 'development')).toBe('dev build');
        expect(stampedBuildName('2026-11-29-features', 'ship')).toBe('');
    });

    it('reads as the version, a dot, then the name', () => {
        expect(versionLine('0.8.1', '2026-11-29-features')).toBe('v0.8.1 · 2026-11-29-features');
        expect(versionLine('0.8.1', '')).toBe('v0.8.1');
    });
});

describe('the Settings window shows it', () => {
    afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
    const line = () => document.querySelector('[data-build-line]').textContent;

    it('the stamped name beside the version', () => {
        vi.stubGlobal('__APP_VERSION__', '0.8.1');
        vi.stubGlobal('__BUILD_NAME__', '2026-11-29-features');
        render(React.createElement(SettingsModal, { isOpen: true, onClose: () => {} }));
        expect(line()).toBe('v0.8.1 · 2026-11-29-features');
    });

    it('"dev build" when nothing was stamped', () => {
        vi.stubGlobal('__APP_VERSION__', '0.8.1');
        render(React.createElement(SettingsModal, { isOpen: true, onClose: () => {} }));
        expect(line()).toBe('v0.8.1 · dev build');
    });
});
