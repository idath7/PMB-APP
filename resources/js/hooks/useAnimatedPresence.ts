import { useEffect, useState } from 'react';

export type PresenceState = 'entering' | 'entered' | 'exiting';

/**
 * Manages mount/unmount lifecycle with smooth CSS enter and exit transitions.
 */
export function useAnimatedPresence(open: boolean, exitDurationMs = 200) {
    const [mounted, setMounted] = useState(open);
    const [state, setState] = useState<PresenceState>(open ? 'entering' : 'exiting');

    useEffect(() => {
        if (open) {
            setMounted(true);
            setState('entering');
            let raf2 = 0;
            const raf1 = window.requestAnimationFrame(() => {
                raf2 = window.requestAnimationFrame(() => {
                    setState('entered');
                });
            });
            return () => {
                window.cancelAnimationFrame(raf1);
                if (raf2) window.cancelAnimationFrame(raf2);
            };
        }

        if (!mounted) {
            return;
        }

        setState('exiting');
        const timer = window.setTimeout(() => {
            setMounted(false);
        }, exitDurationMs);

        return () => window.clearTimeout(timer);
    }, [open, exitDurationMs, mounted]);

    return {
        mounted,
        state,
        isVisible: state === 'entered',
    };
}
