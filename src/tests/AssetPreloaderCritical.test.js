import { describe, it, expect, vi, afterEach } from 'vitest';
import { preloadGameArt } from '../systems/core/AssetPreloader.js';
import { logger } from '../utils/Logger.js';

class LoadsAtOnce {
    set src(v) { this._src = v; queueMicrotask(() => this.onload?.()); }
    get src() { return this._src; }
}

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('the art that holds the first screen', () => {
    it('includes the UI icons and frames in assets/ui, beside the mat, Tokens and heroes', async () => {
        const manifest = [
            'assets/playmat/mat.png', 'assets/tokens/t.png', 'assets/heroes/h.png',
            'assets/ui/u_lock.png', 'assets/ui/u_frame_chamfer.png',
            'assets/items/i.png', 'assets/enemies/e.png'
        ];
        vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => manifest }));
        vi.stubGlobal('Image', LoadsAtOnce);
        const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
        await preloadGameArt();
        const line = info.mock.calls.map(c => c[1]).find(m => /Critical art ready/.test(m));
        expect(line).toMatch(/\(5 gated, 2 warming\)/);
    });
});
