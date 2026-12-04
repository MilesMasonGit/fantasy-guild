// @vitest-environment jsdom
import { describe, it, expect, afterEach, vi } from 'vitest';

/**
 * The Mat Tuner stores every row once it has been opened, touched or not, so a dev device that ever
 * opened it holds an old mat width (11 or 12 steps) and the old shape (13/24). Those numbers are read
 * as the old untouched defaults, not choices: the device gets the game's 13 × 6.5 mat, not 12 steps
 * at the old shape. Any other stored width or shape is still a choice and is kept.
 */

const TUNING_KEY = 'tabletop_guild_mat_tuning';

async function loadWith(stored) {
    vi.resetModules();
    vi.stubEnv('DEV', true);
    vi.stubEnv('MODE', 'development');
    localStorage.setItem(TUNING_KEY, JSON.stringify(stored));
    return {
        tuning: await import('../config/matTuning.js'),
        geometry: await import('../config/matGeometry.js')
    };
}

afterEach(() => {
    localStorage.clear();
    vi.unstubAllEnvs();
    vi.resetModules();
});

describe('a dev device that stored an old mat width', () => {
    it('a stored 11 steps loads as the game’s 13: 2080 × 1040', async () => {
        const { tuning, geometry } = await loadWith({ matSteps: 11, reach: 240 });
        expect(geometry.matSteps()).toBe(13);
        expect([geometry.matW(), geometry.matH()]).toEqual([2080, 1040]);
        expect(tuning.isMatTuned()).toBe(false);
    });

    it('a stored 12 steps at the 12-step shape (the panel opened before 13) loads as the game’s 13 × 6.5', async () => {
        // Exactly what the panel wrote: every row, as JSON keeps the shape 13/24.
        const stored = JSON.parse(JSON.stringify({ reach: 240, walkSpeed: 120, matSteps: 12, matAspect: 13 / 24, tokenCap: 0 }));
        const { tuning, geometry } = await loadWith(stored);
        expect(geometry.matSteps()).toBe(13);
        expect(geometry.matAspect()).toBe(1 / 2);
        expect([geometry.matW(), geometry.matH()]).toEqual([2080, 1040]);
        expect(tuning.isMatTuned()).toBe(false);
    });

    it('any other stored width is a choice, and stays', async () => {
        const { geometry } = await loadWith({ matSteps: 14 });
        expect(geometry.matSteps()).toBe(14);
        expect(geometry.matH()).toBe(Math.round(14 * 160 / 2));
    });

    it('any other stored shape is a choice, and stays', async () => {
        const { geometry } = await loadWith({ matSteps: 12, matAspect: 0.6 });
        expect(geometry.matSteps()).toBe(13);
        expect(geometry.matAspect()).toBe(0.6);
    });
});
