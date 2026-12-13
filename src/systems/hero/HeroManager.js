import * as Lifecycle from './logic/HeroLifecycle.js';
import * as Lookup from './logic/HeroLookup.js';
import * as Roster from './logic/HeroRoster.js';
import * as State from './logic/HeroState.js';
import * as Rehydration from './logic/HeroRehydration.js';

export const createHero = Lifecycle.createHero;
export const addHero = Lifecycle.addHero;
export const getRosterLimit = Lifecycle.getRosterLimit;
export const isRosterFull = Lifecycle.isRosterFull;

export const getHero = Lookup.getHero;
export const getAllHeroes = Lookup.getAllHeroes;
export const getHeroesByStatus = Lookup.getHeroesByStatus;

export const reorderHero = Roster.reorderHero;

export const setHeroStatus = State.setHeroStatus;
export const updateHeroProfile = State.updateHeroProfile;

export const modifyHeroHp = State.modifyHeroHp;

export const rehydrateHero = Rehydration.rehydrateHero;
export const updateHeroFromSkills = Rehydration.updateHeroFromSkills;

export const HeroManager = {
    createHero,
    addHero,
    getRosterLimit,
    isRosterFull,
    getHero,
    getAllHeroes,
    getHeroesByStatus,
    reorderHero,
    setHeroStatus,
    updateHeroProfile,
    modifyHeroHp,
    rehydrateHero,
    updateHeroFromSkills
};
