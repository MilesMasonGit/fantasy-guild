// ⚠️ QA BUILDS ONLY: reached from `TestDashboard`, which a ship build drops (`QA_TOOLS`).
import { writesFiles, detectInvoke } from '../../systems/core/CrashLog.js';

/** An uncaught page error, a moment later, as a crash would throw it. */
export function forcePageError() {
    setTimeout(() => {
        throw new Error('A test crash, forced from the QA panel');
    }, 0);
}

/** Whether there is a desktop shell to panic. */
export const canPanicShell = writesFiles;

/** A panic in the desktop shell (`crashes.rs` `crash_test_panic`); false when there is no shell. */
export async function forceShellPanic() {
    const invoke = detectInvoke();
    if (!invoke) return false;
    await invoke('crash_test_panic');
    return true;
}
