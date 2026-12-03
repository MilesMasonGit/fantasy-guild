import { useEffect } from 'react';
import { useGuidebook } from '../components/limes/guidebookStore.js';

/**
 * One window over the screen at a time: the Guidebook opening (the nav Limes, while Settings is
 * up) closes Settings. Settings opening closes the Guidebook in `useUIModals`.
 * @param {{ isOpen: boolean, close: () => void }} settings  `ui.settings`
 */
export function useGuidebookReplacesSettings(settings) {
    const { open } = useGuidebook();
    const { close } = settings;
    useEffect(() => {
        if (open) close();
    }, [open, close]);
}
