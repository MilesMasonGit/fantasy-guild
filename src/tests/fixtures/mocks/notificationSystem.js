// Tests: the alert queue mocked out, as `vi.mock(path, () => import(this file))`. Each test file
// loads its own copy, so the vi.fns are fresh per file. The export list matches the inline mocks
// it replaces exactly: a name left out still throws when game code reaches for it.
import { vi } from 'vitest';

export const notify = vi.fn();
export const warning = vi.fn();
export const info = vi.fn();
export const success = vi.fn();
export const error = vi.fn();
export const getQueue = vi.fn(() => []);
