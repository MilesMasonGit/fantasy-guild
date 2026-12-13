// Tests: the item registry mocked out, with the kill records. See registryManager.js.
import { vi } from 'vitest';

export const RegistryManager = { recordItemGain: vi.fn(), recordKill: vi.fn(), recordEnemyKill: vi.fn() };
