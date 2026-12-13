import { TimeManager } from './TimeManager.js';
import { EventBus } from './EventBus.js';
import { logger } from '../../utils/Logger.js';
import { TICK_INTERVAL_MS } from '../../config/loopConstants.js';
import { ENGINE_EVENTS } from './engineEvents.js';

/** Calls the registered tick handlers in priority order, every tick. */
class GameLoopClass {
    constructor() {
        this.tickInterval = TICK_INTERVAL_MS;
        this.isRunning = false;
        this.tickCount = 0;
        this.intervalId = null;

        /** @type {Array<{name: string, handler: Function, priority: number}>} */
        this.tickHandlers = [];
    }

    start() {
        if (this.isRunning) {
            console.warn('GameLoop: Already running');
            return;
        }

        this.isRunning = true;
        TimeManager.init();

        this.intervalId = setInterval(() => this.tick(), this.tickInterval);

        logger.info('GameLoop', `Started (${1000 / this.tickInterval} ticks/second)`);
    }

    stop() {
        if (!this.isRunning) return;

        this.isRunning = false;
        if (this.intervalId) {
            clearInterval(this.intervalId);
            this.intervalId = null;
        }

        logger.info('GameLoop', 'Stopped');
    }

    tick() {
        if (!this.isRunning) return;

        // Clamped to MAX_TICK_DELTA_MS.
        const delta = TimeManager.update();

        // Time the clamp refused to deliver is caught up (`CatchUp`) rather than
        // discarded. Published, not called, so the clock keeps no dependency on the
        // catch-up. Fires only after a real gap (a sleep, a suspend, a throttled timer).
        const overflow = TimeManager.consumeOverflow();
        if (overflow > 0) {
            EventBus.publish(ENGINE_EVENTS.TIME_OVERFLOW, { overflowMs: overflow, deltaMs: delta });
            // A long gap pauses the loop to catch up, and that catch-up plays this tick's time too.
            if (!this.isRunning) return;
        }

        this.runHandlers(delta);
    }

    /**
     * Run every registered tick handler once with an explicit `delta`, and
     * count it as a tick. This is the body of `tick()` minus the wall clock:
     * `tick()` measures the delta, this delivers it. Exposed so a catch-up
     * can feed the same handlers synthetic deltas.
     * @param {number} delta - Milliseconds of game time this step represents
     */
    runHandlers(delta) {
        this.tickCount++;

        for (const { name, handler } of this.tickHandlers) {
            try {
                handler(delta, this.tickCount);
            } catch (error) {
                console.error(`GameLoop: Error in tick handler "${name}"`, error);
            }
        }
    }

    /**
     * @param {Function} handler - `(deltaMs, tickCount)`
     * @param {number} priority - lower runs earlier
     */
    onTick(name, handler, priority = 100) {
        this.tickHandlers.push({ name, handler, priority });
        this.tickHandlers.sort((a, b) => a.priority - b.priority);
    }

    offTick(name) {
        this.tickHandlers = this.tickHandlers.filter(h => h.name !== name);
    }

    getTickCount() {
        return this.tickCount;
    }

    getIsRunning() {
        return this.isRunning;
    }
}

export const GameLoop = new GameLoopClass();
