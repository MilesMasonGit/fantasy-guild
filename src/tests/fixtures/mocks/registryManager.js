// Tests: the item registry mocked out, as `vi.mock(path, () => import(this file))`. Each test file
// loads its own copy, so the vi.fn is fresh per file. Only `recordItemGain`, as the inline mock
// it replaces: calling any other method still fails.
import { vi } from 'vitest';

export const RegistryManager = { recordItemGain: vi.fn() };
