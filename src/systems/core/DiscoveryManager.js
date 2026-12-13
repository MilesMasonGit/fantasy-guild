import { GameState } from '../../state/GameState.js';
import { EventBus } from '../core/EventBus.js';
import { logger } from '../../utils/Logger.js';
import { getTokenType } from '../../config/registries/tokenRegistry.js';
import { ENGINE_EVENTS } from './engineEvents.js';

/**
 * Records an enemy as encountered (`collection.discoveredEnemies`) at its fight's first swing, either
 * side's, and announces `ENEMY_DISCOVERED` (nothing listens). Enemies only.
 */
export const DiscoveryManager = {
    initialized: false,

    init() {
        if (this.initialized) return;

        EventBus.subscribe(ENGINE_EVENTS.COMBAT_HERO_ATTACK, (data) => {
            if (data.enemyId) {
                this.discoverEnemy(data.enemyId);
            }
        });

        EventBus.subscribe(ENGINE_EVENTS.COMBAT_ENEMY_ATTACK, (data) => {
            if (data.enemyId) {
                this.discoverEnemy(data.enemyId);
            }
        });

        this.initialized = true;
        logger.info('DiscoveryManager', 'Discovery Manager initialized');
    },


    discoverEnemy(enemyId) {
        if (!GameState.state) return;

        const collection = GameState.state.collection;
        if (!collection) return;

        if (!collection.discoveredEnemies[enemyId]) {
            collection.discoveredEnemies[enemyId] = true;

            // An enemy id IS a Token id, so the name comes from the Token registry.
            const template = getTokenType(enemyId);
            const enemyName = template?.name || enemyId;

            EventBus.publish(ENGINE_EVENTS.ENEMY_DISCOVERED, { enemyId, enemyName });
            logger.info('DiscoveryManager', `Encountered new enemy: ${enemyId}`);
        }
    },

};
