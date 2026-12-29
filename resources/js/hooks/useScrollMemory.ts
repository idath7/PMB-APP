import { useEffect, useRef } from 'react';

const SCROLL_STORAGE_KEY = 'spmb:scroll-memory:v1';
const MAX_SCROLL_ENTRIES = 30;
const MIN_RECORD_SCROLL_Y = 48;

interface ScrollRecord {
    y: number;
    t: number;
}

type ScrollMemoryMap = Record<string, ScrollRecord>;

function readScrollMap(): ScrollMemoryMap {
    if (typeof window === 'undefined') return {};
    try {
        const raw = window.sessionStorage.getItem(SCROLL_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object') return {};
        return parsed as ScrollMemoryMap;
    } catch {
        return {};
    }
}

function writeScrollMap(map: ScrollMemoryMap): void {
    if (typeof window === 'undefined') return;
    try {
        const entries = Object.entries(map)
            .sort((a, b) => (b[1]?.t ?? 0) - (a[1]?.t ?? 0))
            .slice(0, MAX_SCROLL_ENTRIES);
        window.sessionStorage.setItem(SCROLL_STORAGE_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {
        // Ignore quota / private browsing errors cleanly.
    }
}

function saveScrollPosition(key: string, y: number): void {
    const map = readScrollMap();
    if (y < MIN_RECORD_SCROLL_Y) {
        if (key in map) {
            delete map[key];
            writeScrollMap(map);
        }
        return;
    }
    map[key] = { y: Math.round(y), t: Date.now() };
    writeScrollMap(map);
}

export function clearScrollMemory(): void {
    if (typeof window === 'undefined') return;
    try {
        window.sessionStorage.removeItem(SCROLL_STORAGE_KEY);
    } catch {
        // Ignore storage errors.
    }
}

/**
 * Remembers and gently restores vertical scroll position per page URL in `sessionStorage`.
 * Skips restoration when an explicit `#hash` anchor is present or if the user scrolls manually.
 */
export function useScrollMemory(routeKey: string, enabled = true): void {
    const activeKeyRef = useRef(routeKey);

    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return;

        activeKeyRef.current = routeKey;
        let userInteracted = false;

        function markUserInteracted() {
            userInteracted = true;
        }

        // Restore saved scroll position if present and no URL hash anchor is active.
        let rafId: number | null = null;
        let settleTimer: number | null = null;
        if (!window.location.hash) {
            const saved = readScrollMap()[routeKey];
            if (saved && saved.y >= MIN_RECORD_SCROLL_Y) {
                const targetY = saved.y;
                rafId = window.requestAnimationFrame(() => {
                    if (!userInteracted) {
                        window.scrollTo({ top: targetY, behavior: 'auto' });
                    }
                    settleTimer = window.setTimeout(() => {
                        if (!userInteracted && Math.abs(window.scrollY - targetY) > 60) {
                            const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
                            if (maxScroll >= MIN_RECORD_SCROLL_Y) {
                                window.scrollTo({ top: Math.min(targetY, maxScroll), behavior: 'auto' });
                            }
                        }
                    }, 100);
                });
            }
        }

        let saveTimer: number | null = null;
        function handleScroll() {
            if (saveTimer !== null) {
                window.clearTimeout(saveTimer);
            }
            saveTimer = window.setTimeout(() => {
                saveTimer = null;
                saveScrollPosition(activeKeyRef.current, window.scrollY);
            }, 180);
        }

        window.addEventListener('wheel', markUserInteracted, { passive: true });
        window.addEventListener('touchstart', markUserInteracted, { passive: true });
        window.addEventListener('keydown', markUserInteracted, { passive: true });
        window.addEventListener('scroll', handleScroll, { passive: true });

        return () => {
            if (rafId !== null) window.cancelAnimationFrame(rafId);
            if (settleTimer !== null) window.clearTimeout(settleTimer);
            if (saveTimer !== null) window.clearTimeout(saveTimer);
            saveScrollPosition(activeKeyRef.current, window.scrollY);
            window.removeEventListener('wheel', markUserInteracted);
            window.removeEventListener('touchstart', markUserInteracted);
            window.removeEventListener('keydown', markUserInteracted);
            window.removeEventListener('scroll', handleScroll);
        };
    }, [routeKey, enabled]);
}
