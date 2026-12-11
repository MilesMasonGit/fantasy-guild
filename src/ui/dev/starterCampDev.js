// The QA panel's Starter Camp tools: open the start ground, save the live mat to the CMS.
// ⚠️ QA BUILDS ONLY: reached from `TestDashboard`, which a ship build drops (`QA_TOOLS`).

import * as StarterCamp from '../../systems/atlas/StarterCamp.js';
import * as Atlas from '../../systems/atlas/Atlas.js';

/**
 * Open the start ground empty, to lay a Starter Camp out on: a new Region on it, with nothing but
 * the Guild Hall, which the guild travels to (saving, as travel does). The game's Bank goes with the
 * guild; the camp's Bank is what the Bank holds when the mat is saved.
 *
 * @returns {{ok: boolean, message: string, regionId?: string}}
 */
export function openStartGround() {
    const region = Atlas.createStartGroundRegion();
    if (!region) return { ok: false, message: 'No game is running' };
    const moved = Atlas.travel(region.id);
    if (!moved.success) return { ok: false, message: `Could not go to the start ground: ${moved.reason}` };
    return {
        ok: true,
        regionId: region.id,
        message: 'The start ground is open, empty but for the Guild Hall. Place the Tokens, set the Bank, then press Save camp to CMS.'
    };
}

/** Where the CMS runs when started with `npm --prefix cms run dev`. */
export const DEFAULT_CMS_URL = 'http://localhost:5174';

/** The CMS route that keeps a saved camp for its Starter Camp page (`cms/vite-plugin-cms-api.js`). */
const ROUTE = '/api/starter-camp';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Save the live mat as the Starter Camp: post it (`StarterCamp.campFromLiveMat`) to the CMS, which
 * keeps it until its Starter Camp page takes it into the workspace. Nothing is written to `data/`:
 * that is Sync to Game's job, after the owner has reviewed it.
 *
 * @param {object} options
 * @param {string} options.cmsUrl where the CMS runs
 * @param {string} [options.savedAt] when, as an ISO time
 * @param {typeof fetch} [options.fetchFn]
 * @returns {Promise<{ok: boolean, message: string}>}
 */
export async function saveLiveMatToCms({ cmsUrl = DEFAULT_CMS_URL, savedAt = null, fetchFn = fetch } = {}) {
    const { camp, skipped } = StarterCamp.campFromLiveMat({ savedAt });
    const base = String(cmsUrl || DEFAULT_CMS_URL).trim().replace(/\/+$/, '');
    let res;
    try {
        res = await fetchFn(`${base}${ROUTE}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ camp })
        });
    } catch {
        return { ok: false, message: `Could not reach the CMS at ${base}. Start it (npm --prefix cms run dev) and press again.` };
    }
    if (!res?.ok) {
        const body = await res?.json?.().catch(() => null);
        return { ok: false, message: `The CMS refused it: ${body?.error || `error ${res?.status}`}` };
    }
    const left = skipped.spawned ? `${plural(skipped.spawned, 'spawned Token')} (the camp's spawners make them)` : '';
    const onGround = StarterCamp.isOnStartGround(camp);
    const offGround = onGround ? '' : ' This mat is not the start ground, so a new game grows a ground of its own round the camp: Open the start ground to lay it out there.';
    return {
        ok: true,
        message: `Saved ${plural(camp.tokens.length, 'Token')}, the Guild Hall and ${plural(Object.keys(camp.bank).length, 'Bank item')}` +
            `${onGround ? ', laid out on the start ground,' : ''} to the CMS${left ? `, leaving out ${left}` : ''}.${offGround}` +
            ' Open its Starter Camp page to review it, then Sync to Game.'
    };
}
