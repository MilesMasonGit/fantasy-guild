// the eye-check scene for settling with no arrival fight: every open ring-1 place's price met, to settle from the World Map
// ⚠️ QA BUILDS ONLY, and temporary: wired to a QA panel button for the owner's look, then deleted.

import * as World from '../../systems/world/World.js';
import { CELL_STATE } from '../../systems/world/frontier.js';
import { InventoryManager } from '../../systems/inventory/InventoryManager.js';
import * as HeroManager from '../../systems/hero/HeroManager.js';
import { addXP, getSkillLevel } from '../../systems/hero/SkillSystem.js';
import { xpForLevel } from '../../utils/XPCurve.js';
import { getCoins, addCoins } from '../../systems/inventory/Coins.js';

/**
 * Puts in place what every ring-1 place on the frontier asks (a place a Guild Hall star still locks
 * is left out): the items short added to the Bank, the coins short to the purse, and each skill
 * level asked raised on the first hero through ordinary XP. Nothing is settled: the player presses
 * Settle on the World Map, so the whole ceremony plays. ⚠️ Changes the game, like Spawn Party.
 *
 * @returns {{ok: boolean, error?: string, places?: number}}
 */
export function setUpSettleScene() {
    const world = World.currentWorld();
    if (!world) return { ok: false, error: 'This game has no world map' };
    const states = World.cellStatesNow(world);
    const open = world.cells.filter(c => c.ring === 1 && states.get(c.id) === CELL_STATE.FRONTIER && !World.ringLockOf(c));
    if (!open.length) return { ok: false, error: 'No ring-1 place is left to settle' };
    const hero = (HeroManager.getAllHeroes() || []).find(h => !h.isVillager);
    if (!hero) return { ok: false, error: 'Recruit a hero first: a place asks for skill levels' };
    const items = new Map();
    const skills = new Map();
    let coins = 0;
    for (const cell of open) {
        const price = World.priceOf(cell);
        for (const { itemId, need } of price.items) items.set(itemId, (items.get(itemId) || 0) + need);
        for (const { skill, level } of cell.requires?.skills || []) skills.set(skill, Math.max(skills.get(skill) || 0, level));
        coins += price.coins?.need || 0;
    }
    for (const [itemId, need] of items) {
        const short = need - InventoryManager.getItemCount(itemId);
        if (short > 0) InventoryManager.addItem(itemId, short);
    }
    if (coins > getCoins()) addCoins(coins - getCoins());
    for (const [skill, level] of skills) {
        const now = getSkillLevel(hero.id, skill);
        if (now === null || now >= level) continue;
        addXP(hero.id, skill, Math.max(1, xpForLevel(level) - (hero.skills[skill]?.xp || 0)));
    }
    return { ok: true, places: open.length };
}
