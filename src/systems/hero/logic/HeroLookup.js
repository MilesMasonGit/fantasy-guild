import { GameState } from '../../../state/GameState.js';
import { rehydrateHero } from './HeroRehydration.js';

/** A hero by id, or null (O(N) across the roster). */
export function getHero(heroId) {
    if (!GameState.heroes) return null;

    const hero = GameState.heroes.find(h => h.id === heroId) || null;

    // Failsafe: Rehydrate if aggregator was lost (e.g. from state mutation)
    if (hero && !hero.aggregator) {
        rehydrateHero(hero);
    }
    
    return hero;
}

export function getAllHeroes() {
    return GameState.heroes;
}

export function getHeroesByStatus(status) {
    return GameState.heroes.filter(h => h.status === status);
}
