/**
 * Pub/sub for game events. Engine listeners always run (some drive rules); `UI_LISTENER` ones are
 * skipped while the bus is quiet (a catch-up).
 */

/**
 * `subscribe`'s third argument for a listener that only draws or tells the player. A quiet bus
 * (a catch-up) skips these; every subscription under `src/ui` passes it
 * (`UiListenersTagged.test.js`).
 */
export const UI_LISTENER = Object.freeze({ ui: true });

class EventBusClass {
    constructor() {
        /** @type {Map<string, Set<Function>>} every listener, in subscription order */
        this.subscribers = new Map();
        /** @type {Map<string, Set<Function>>} the untagged (engine) listeners only, same order */
        this.engineSubscribers = new Map();
        this.quiet = false;
        /** @type {Set<string>} events a quiet bus still delivers to everyone */
        this.quietExcept = new Set();
        this.eventLog = [];
        this.logEnabled = false;
    }

    /**
     * @param {{ui?: boolean}} [options] - `UI_LISTENER` for a listener a quiet bus skips
     * @returns {Function} unsubscribe
     */
    subscribe(eventName, callback, { ui = false } = {}) {
        if (!this.subscribers.has(eventName)) {
            this.subscribers.set(eventName, new Set());
        }
        this.subscribers.get(eventName).add(callback);
        if (!ui) {
            if (!this.engineSubscribers.has(eventName)) {
                this.engineSubscribers.set(eventName, new Set());
            }
            this.engineSubscribers.get(eventName).add(callback);
        }

        return () => this.unsubscribe(eventName, callback);
    }

    unsubscribe(eventName, callback) {
        const subs = this.subscribers.get(eventName);
        if (subs) {
            subs.delete(callback);
        }
        this.engineSubscribers.get(eventName)?.delete(callback);
    }

    /**
     * Quiet: skip every `UI_LISTENER` listener, except on the events in `except`. For a catch-up,
     * where hours of game play in seconds with nothing on screen to update.
     * @param {boolean} on
     * @param {{except?: string[]}} [options]
     */
    setQuiet(on, { except = [] } = {}) {
        this.quiet = !!on;
        this.quietExcept = new Set(on ? except : []);
    }

    /** @returns {boolean} */
    isQuiet() {
        return this.quiet;
    }

    /** A listener that throws is logged and the rest still run. */
    publish(eventName, payload = {}) {
        if (this.logEnabled) {
            this.eventLog.push({
                time: Date.now(),
                event: eventName,
                payload
            });
            if (this.eventLog.length > 100) {
                this.eventLog.shift();
            }
        }

        const subs = this.quiet && !this.quietExcept.has(eventName)
            ? this.engineSubscribers.get(eventName)
            : this.subscribers.get(eventName);
        if (subs) {
            subs.forEach(callback => {
                try {
                    callback(payload);
                } catch (error) {
                    console.error(`EventBus: Error in subscriber for "${eventName}"`, error);
                }
            });
        }
    }

    hasSubscribers(eventName) {
        const subs = this.subscribers.get(eventName);
        return subs ? subs.size > 0 : false;
    }

    getSubscriberCount(eventName) {
        const subs = this.subscribers.get(eventName);
        return subs ? subs.size : 0;
    }

    /** For tests. */
    clear() {
        this.subscribers.clear();
        this.engineSubscribers.clear();
        this.eventLog = [];
    }

    /**
     * Keep the last 100 events published, for debugging.
     *
     * ⚠️ No code calls this, and that is deliberate: it is a console affordance.
     * `main.jsx` puts the engine on `window.Game`, so `Game.EventBus.setLogging(true)`
     * then `Game.EventBus.getEventLog()` shows what actually fired. Do not delete these as dead code.
     *
     * @param {boolean} enabled
     */
    setLogging(enabled) {
        this.logEnabled = enabled;
        if (!enabled) {
            this.eventLog = [];
        }
    }

    getEventLog(count = 50) {
        return this.eventLog.slice(-count);
    }
}

export const EventBus = new EventBusClass();
