// Loot's extra effects, each behind one switch. All off: they look wrong and cost frames; they
// are kept so a better look can be built on them later. The hop itself, its
// ground shadow, the slide onto a pile and the flight to the Bank are not here: those always play.

/** White afterimages trailing loot as it hops out of its Token (`lootArc.playLootArc`). */
export const LOOT_HOP_AFTERIMAGES = false;

/** A rare find's gold flash and flickering star once it has landed (`fx/rareTwinkle.js`). */
export const LOOT_RARE_TWINKLE = false;

/** Loot joining a pile dissolves (half its pixels, a quarter, gone) as it lands on it (`lootArc.playAbsorptionSlide`). */
export const LOOT_PILE_DISSOLVE = false;

/** The pile loot joins brightens for a moment (`SpriteLayerView`). */
export const LOOT_PILE_PULSE = false;

/**
 * Collected loot's flight: the 2 px trail behind the item and the four-pixel plink where it lands
 * (`ParticleOverlay`).
 */
export const LOOT_FLIGHT_SPARKLES = false;
