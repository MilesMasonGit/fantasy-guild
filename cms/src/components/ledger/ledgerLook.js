/** The Ledger pages' shared colours and the hub scope, kept out of the component files. */

export const SEVERITY_COLOR = { block: 'var(--color-error)', warn: 'var(--color-warning)', info: 'var(--color-text-muted)' };

/** One colour per tier, the Starter Camp first; an entry with no tier is grey. */
const TIER_COLORS = ['#4ade80', '#60a5fa', '#c084fc', '#fb923c', '#f87171', '#facc15'];
export const tierColor = (tier) => (Number.isInteger(tier) ? TIER_COLORS[tier % TIER_COLORS.length] : '#6b7280');

/** What a hub narrows the problems list to: the item and every entry that spends it. */
export function hubScope(hub) {
  return { key: hub.key, name: hub.name, keys: new Set([hub.key, ...hub.consumers]) };
}
