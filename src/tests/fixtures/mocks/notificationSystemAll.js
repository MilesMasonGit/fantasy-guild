// Tests: the alert queue mocked out, with `setQuiet` and `dismissAll`. See notificationSystem.js.
import { vi } from 'vitest';

export const notify = vi.fn();
export const warning = vi.fn();
export const info = vi.fn();
export const success = vi.fn();
export const error = vi.fn();
export const getQueue = vi.fn(() => []);
export const dismissAll = vi.fn();
export const setQuiet = vi.fn();
