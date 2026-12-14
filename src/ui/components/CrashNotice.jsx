import { useEffect, useState } from 'react';
import * as CrashLog from '../../systems/core/CrashLog.js';
import { saveAfterCrash, hasGameToSave, CRASH_SAVE } from '../../systems/core/crashSave.js';
import { KitButton, KIT_BUTTON_TONE } from './base/KitButton.jsx';
import { SaveFolderButton } from './title/SaveFolderButton.jsx';
import { t } from '../../i18n/index.js';

const SAVE_TEXT = {
    [CRASH_SAVE.SAVED]: 'crashLog.saved',
    [CRASH_SAVE.REFUSED]: 'crashLog.notSaved',
    [CRASH_SAVE.FAILED]: 'crashLog.notSaved'
};

/**
 * The crash log's two notes, at the top of the screen over everything but the tooltip:
 * - a crash in this launch: says a crash report was written, and offers to save when a game is
 *   open (`saveAfterCrash`, which refuses a game that fails the save check);
 * - at launch, a crash recorded since the player was last told: says so and where, with the saves
 *   folder button in the desktop build.
 * Rendered beside the app's root boundary, not inside it, so it shows when the whole UI crashed.
 */
export function CrashNotice() {
    const [crash, setCrash] = useState(() => CrashLog.sessionCrash());
    const [saveState, setSaveState] = useState(null);
    const [lastLaunch, setLastLaunch] = useState(null);

    useEffect(() => CrashLog.onCrash((entry) => {
        setCrash(entry);
        setSaveState(null);
    }), []);

    useEffect(() => {
        let live = true;
        CrashLog.unseenCrashes().then((found) => {
            if (!live || !found) return;
            // Told once: the note does not come back at the next launch for the same crashes.
            CrashLog.markSeen(found.newest);
            setLastLaunch(found);
        });
        return () => { live = false; };
    }, []);

    if (crash) {
        const canSave = saveState === null || saveState === 'saving' || saveState === CRASH_SAVE.FAILED;
        return (
            <Note testId="crash-notice-now" text={t('crashLog.crashed')} onClose={() => setCrash(null)}>
                {hasGameToSave() && canSave && (
                    <KitButton
                        data-crash-save
                        disabled={saveState === 'saving'}
                        onClick={async () => {
                            setSaveState('saving');
                            setSaveState(await saveAfterCrash());
                        }}
                        buttonClassName="py-1 px-3 text-xs"
                    >
                        {t('crashLog.save')}
                    </KitButton>
                )}
                {SAVE_TEXT[saveState] && (
                    <span data-crash-save-result={saveState} className="text-xs text-gi-muted">{t(SAVE_TEXT[saveState])}</span>
                )}
            </Note>
        );
    }
    if (lastLaunch) {
        return (
            <Note
                testId="crash-notice-last-launch"
                text={t(lastLaunch.inFolder ? 'crashLog.lastLaunchFolder' : 'crashLog.lastLaunchBrowser')}
                onClose={() => setLastLaunch(null)}
            >
                <SaveFolderButton />
            </Note>
        );
    }
    return null;
}

function Note({ testId, text, onClose, children }) {
    return (
        <div
            data-testid={testId}
            role="status"
            className="fixed top-3 left-1/2 -translate-x-1/2 z-(--z-crash-notice) pointer-events-auto max-w-[min(36rem,calc(100vw-2rem))] flex flex-wrap items-center gap-3 px-4 py-2 rounded-lg bg-gi-surface/95 border border-gi-danger/60 text-gi-text"
        >
            <span className="text-sm">{text}</span>
            {children}
            <KitButton tone={KIT_BUTTON_TONE.PLAIN} data-crash-dismiss onClick={onClose} buttonClassName="py-1 px-3 text-xs">
                {t('crashLog.dismiss')}
            </KitButton>
        </div>
    );
}
