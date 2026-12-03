// what a loadout slot says on hover about the dose its hero has under way

import { t } from '../../../i18n/index.js';

/**
 * A carried item's hover in the loadout grid: its name, and while a dose of it is under way
 * (`ConsumptionSystem.doseLeftOf`: a drink, a work potion or a scroll's cycles, an elixir or a
 * combat scroll's fights) how many it has left.
 */
export function slotDoseTip(name, left) {
    if (!left || !(left.count > 0)) return name;
    const key = left.unit === 'fight' ? 'equipment.doseLeft.fight' : 'equipment.doseLeft.cycle';
    return t(key, { item: name, count: left.count });
}
