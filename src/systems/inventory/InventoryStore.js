import { GameState } from '../../state/GameState.js';
import { logger } from '../../utils/Logger.js';
import { BANK_STARTING_SLOTS } from '../../config/guildUpgrades.js';

/**
 * InventoryStore: the Bank's raw state, every item kept as `{ quantity, dur }`.
 *
 * ⚠️ `dur` is an inert saved field (always null), kept and normalized on purpose so saves keep
 * their shape and load.
 */
export const InventoryStore = {
    /**
     * Fill in a missing inventory and normalise every item to `{ quantity, dur }`: a bare number or
     * a `qty` field is converted, anything else dropped.
     */
    init() {
        if (!GameState.state || !GameState.state.inventory) {
            if (GameState.state) {
                GameState.state.inventory = {
                    items: {},      
                    maxSlots: BANK_STARTING_SLOTS,
                    groupOrder: ['default-loot'],
                    groupDefs: {
                        'default-loot': { title: 'Loot', id: 'default-loot', orderedItems: [] }
                    },
                    itemOverrides: {}
                };
            }
        }

        const inv = GameState.state.inventory;
        if (!inv.groupOrder) inv.groupOrder = ['default-loot'];
        if (!inv.groupDefs) {
            inv.groupDefs = {
                'default-loot': { title: 'Loot', id: 'default-loot', orderedItems: [] }
            };
        }
        if (!inv.itemOverrides) inv.itemOverrides = {};
        // Groups double as the Bank's tabs. GuildUpgradeManager.recompute() owns
        // the authoritative `maxTabs` and pads the group list to match on every
        // load/purchase.
        if (inv.maxTabs === undefined || inv.maxTabs < 1) inv.maxTabs = 1;
        if (inv.maxSlots === undefined) inv.maxSlots = BANK_STARTING_SLOTS;

        const items = inv.items;
        if (items) {
            for (const [key, val] of Object.entries(items)) {
                if (typeof val === 'number') {
                    items[key] = { quantity: isNaN(val) ? 0 : val, dur: null };
                } else if (val && typeof val === 'object') {
                    if (val.qty !== undefined) {
                        val.quantity = val.qty;
                        delete val.qty;
                    }
                    if (val.quantity === undefined || isNaN(val.quantity)) {
                        val.quantity = 0;
                    }
                    if (val.dur === undefined) val.dur = null;
                } else {
                    delete items[key];
                }
            }
        }
        
        logger.info('InventoryStore', 'Normalized inventory state rehydrated successfully.');
    },

    getItems() {
        return GameState.inventory.items;
    },

    /** A raw entry, `{ quantity, dur }`, or null. */
    getEntry(itemId) {
        return GameState.inventory.items[itemId] || null;
    },

    /** Write an entry; a quantity of 0 or less deletes it. */
    setEntry(itemId, entry) {
        if (entry.quantity <= 0) {
            delete GameState.inventory.items[itemId];
        } else {
            GameState.inventory.items[itemId] = entry;
        }
    },

    deleteEntry(itemId) {
        delete GameState.inventory.items[itemId];
    }
};
