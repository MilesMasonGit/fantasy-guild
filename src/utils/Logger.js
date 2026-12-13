/** Logging with levels and module prefixes. Everything except `error` is a no-op in production. */

class Logger {
    constructor() {
        this.isDevelopment = import.meta.env?.DEV ?? true;

        // Lower number = less important.
        this.levels = {
            debug: 0,
            info: 1,
            warn: 2,
            error: 3
        };

        this.minLevel = this.levels.debug;

        // Empty logs every module.
        this.moduleFilter = new Set();
    }

    _shouldLog(level, module) {
        if (!this.isDevelopment) return false;

        if (this.levels[level] < this.minLevel) return false;

        if (this.moduleFilter.size > 0 && !this.moduleFilter.has(module)) {
            return false;
        }

        return true;
    }

    _format(module, ...args) {
        return [`[${module}]`, ...args];
    }

    debug(module, ...args) {
        if (this._shouldLog('debug', module)) {
            console.log(...this._format(module, ...args));
        }
    }

    info(module, ...args) {
        if (this._shouldLog('info', module)) {
            console.info(...this._format(module, ...args));
        }
    }

    warn(module, ...args) {
        if (this._shouldLog('warn', module)) {
            console.warn(...this._format(module, ...args));
        }
    }

    /** Always logged, even in production. */
    error(module, ...args) {
        console.error(...this._format(module, ...args));
    }

    /** @param {string} level - 'debug', 'info', 'warn' or 'error' */
    setLevel(level) {
        if (this.levels[level] !== undefined) {
            this.minLevel = this.levels[level];
        }
    }

    /** Log only these modules. */
    filterModules(...modules) {
        this.moduleFilter = new Set(modules);
    }

    clearFilter() {
        this.moduleFilter.clear();
    }

    isDev() {
        return this.isDevelopment;
    }
}

export const logger = new Logger();

export { Logger };
