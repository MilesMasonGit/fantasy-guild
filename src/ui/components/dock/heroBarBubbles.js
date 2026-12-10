import { useSyncExternalStore } from 'react';
import { subscribeLevelUps } from '../board/levelUpFeed.js';
import { pushUnlockBanners } from './levelUpBanners.js';

/**
 * The hero bar's level-up bubble. Unlike the number floating over the hero on the mat (gone in
 * about 30 s) it stays until the player has opened it, so after a long AFK session the bar shows
 * every level gained. One bubble per hero, one entry per skill, worded with the level it reached
 * ("52 Mining, 30 Smithing"): a later level-up of the same skill rewrites its entry and moves it
 * last. What the levels unlocked rises as banners from the hero (`levelUpBanners.js`); the bubble's
 * magnifying glass brings them back up ({@link openHeroBubble}).
 * UI memory only: never saved, emptied when a game is started or loaded (a page reload, as
 * "Load as I left it" does, starts it empty).
 */

/** How long a cleared bubble takes to fade before it goes. */
export const BAR_BUBBLE_FADE_MS = 250;

/** One skill's words: the level reached and the skill. */
export const barLevelUpText = (skillName, level) => `${level} ${skillName}`;

/** The bubble's words: every skill's, oldest first ("52 Mining, 30 Smithing"). */
export const barBubbleText = (list) => list.map(b => b.text).join(', ');

/**
 * Add a level-up to one hero's list (oldest first). A skill already up moves to the newest place
 * with its new level.
 *
 * @returns a new list; the input is untouched
 */
export function addLevelUp(list, { skillName, newLevel }) {
    const key = `level:${skillName}`;
    return [...list.filter(b => b.key !== key), { key, text: barLevelUpText(skillName, newLevel) }];
}

const NONE = Object.freeze([]);
let byHero = new Map();
/** The heroes whose bubble has been opened: their banners are up until the next click. */
let opened = new Set();
const listeners = new Set();
let version = 0;

function emit() {
    version++;
    for (const l of listeners) l();
}

/** Every change to anyone's bubble, for what stands over them (the hero banners). */
export function subscribeHeroBarBubbles(listener) {
    return subscribe(listener);
}

export const heroBarBubblesVersion = () => version;

/** One hero's level-ups, oldest first (the same array until it changes). */
export function bubblesOf(heroId) {
    return byHero.get(heroId) || NONE;
}

/** Whether a hero's bubble has been opened. */
export const isHeroBubbleOpen = (heroId) => opened.has(heroId);

/** Mark a hero's bubble opened (its banners brought up). */
export function openHeroBubble(heroId) {
    if (!byHero.has(heroId) || opened.has(heroId)) return;
    opened = new Set(opened).add(heroId);
    emit();
}

/** Clear one hero's bubble. */
export function clearHeroBubbles(heroId) {
    if (!byHero.has(heroId) && !opened.has(heroId)) return;
    byHero = new Map(byHero);
    byHero.delete(heroId);
    if (opened.has(heroId)) {
        opened = new Set(opened);
        opened.delete(heroId);
    }
    emit();
}

/** Clear everyone's. */
export function clearAllHeroBubbles() {
    if (byHero.size === 0 && opened.size === 0) return;
    byHero = new Map();
    opened = new Set();
    emit();
}

function subscribe(listener) {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

/** One hero's level-ups and whether the bubble is open, re-rendering only when that hero's change. */
export function useHeroBarBubbles(heroId) {
    return useSyncExternalStore(subscribe, () => bubblesOf(heroId), () => NONE);
}

export function useHeroBubbleOpen(heroId) {
    return useSyncExternalStore(subscribe, () => opened.has(heroId), () => false);
}

/**
 * Level-ups as they come. Live and short catch-ups raise their unlocks' banners as news; a catch-up
 * whose summary shows ("While you were away" tells them) puts them straight into the hero's list,
 * for the glass to bring up.
 */
function addLevelUps(rows, { catchUp = null } = {}) {
    const silent = !!catchUp?.show;
    byHero = new Map(byHero);
    for (const { heroId, skillId, skillName, oldLevel, newLevel } of rows) {
        pushUnlockBanners({ heroId, skillId, oldLevel, newLevel }, { silent });
        byHero.set(heroId, addLevelUp(byHero.get(heroId) || NONE, { skillName, newLevel }));
    }
    emit();
}

// A catch-up's level-ups too (a silent one's: a background tab plays its hours in them).
const off = subscribeLevelUps({ onLevelUps: addLevelUps, onReset: clearAllHeroBubbles });

if (import.meta.hot) import.meta.hot.dispose(off);
