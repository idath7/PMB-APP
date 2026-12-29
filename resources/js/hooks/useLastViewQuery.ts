import { useEffect, useRef, useState } from 'react';
import type { RecentViewItem } from '../types/spmb';
import { clearScrollMemory } from './useScrollMemory';

export type LastViewAudience = 'admin' | 'applicant';

export const LAST_VIEW_SYNC_EVENT = 'spmb:last-view-sync';

export interface LastViewSyncPayload {
    lastViewUrl: string | null;
    lastWorkingView: RecentViewItem | null;
    recentViews: RecentViewItem[];
}

function getXsrfToken(): string | null {
    if (typeof document === 'undefined') return null;
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    if (!match) return null;
    try {
        return decodeURIComponent(match[1]);
    } catch {
        return match[1];
    }
}

function endpointForAudience(audience: LastViewAudience): string {
    return audience === 'admin' ? '/admin/preferences/last-view' : '/preferences/last-view';
}

export function normalizeBasePath(urlOrPath: string): string {
    const path = (urlOrPath.split('?')[0] ?? urlOrPath).trim();
    if (path.length > 1) {
        return path.replace(/\/+$/, '');
    }
    return path || '/';
}

/**
 * Reads a single query parameter from the current browser URL (SSR-safe).
 */
export function readUrlQueryParam(key: string): string | null {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const val = params.get(key);
    return val !== null && val.trim() !== '' ? val.trim() : null;
}

/**
 * Reads a query parameter and constrains it to a known whitelist of string keys.
 */
export function readUrlEnumParam<T extends string>(key: string, allowed: readonly T[], fallback: T): T {
    const raw = readUrlQueryParam(key);
    if (raw && (allowed as readonly string[]).includes(raw)) {
        return raw as T;
    }
    return fallback;
}

/**
 * Reads a positive integer query parameter (e.g., `page`, `per_page`, `track`, `role`, `step`).
 */
export function readUrlIntParam(key: string, fallback: number, min = 1, max = Number.MAX_SAFE_INTEGER): number {
    const raw = readUrlQueryParam(key);
    if (!raw) return fallback;
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < min || parsed > max) {
        return fallback;
    }
    return parsed;
}

export async function syncLastViewToServer(
    url: string,
    audience: LastViewAudience = 'admin',
): Promise<LastViewSyncPayload | null> {
    if (typeof window === 'undefined' || !url.startsWith('/')) return null;

    const headers: Record<string, string> = {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };
    const token = getXsrfToken();
    if (token) {
        headers['X-XSRF-TOKEN'] = token;
    }

    try {
        const res = await fetch(endpointForAudience(audience), {
            method: 'PUT',
            credentials: 'same-origin',
            keepalive: true,
            headers,
            body: JSON.stringify({ url }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
            lastViewUrl?: string | null;
            lastWorkingView?: RecentViewItem | null;
            recentViews?: RecentViewItem[];
        };
        const payload: LastViewSyncPayload = {
            lastViewUrl: data.lastViewUrl ?? null,
            lastWorkingView: data.lastWorkingView ?? null,
            recentViews: Array.isArray(data.recentViews) ? data.recentViews : [],
        };
        window.dispatchEvent(new CustomEvent<LastViewSyncPayload>(LAST_VIEW_SYNC_EVENT, { detail: payload }));
        return payload;
    } catch {
        return null;
    }
}

export async function clearLastViewOnServer(audience: LastViewAudience = 'admin'): Promise<LastViewSyncPayload | null> {
    if (typeof window === 'undefined') return null;

    const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };
    const token = getXsrfToken();
    if (token) {
        headers['X-XSRF-TOKEN'] = token;
    }

    try {
        const res = await fetch(endpointForAudience(audience), {
            method: 'DELETE',
            credentials: 'same-origin',
            headers,
        });
        if (!res.ok) return null;
        clearScrollMemory();
        const payload: LastViewSyncPayload = {
            lastViewUrl: null,
            lastWorkingView: null,
            recentViews: [],
        };
        window.dispatchEvent(new CustomEvent<LastViewSyncPayload>(LAST_VIEW_SYNC_EVENT, { detail: payload }));
        return payload;
    } catch {
        return null;
    }
}

interface UseLastViewQuerySyncOptions {
    audience?: LastViewAudience;
    debounceMs?: number;
    enabled?: boolean;
}

/**
 * Synchronizes client-side tab, step, selection, or filter state with the browser URL
 * (`history.replaceState`, preserving Inertia history state and unmanaged query params)
 * and persists the canonical URL to server `session lastview` with debouncing and `pagehide` flush.
 */
export function useLastViewQuerySync(
    managedParams: Record<string, string | number | null | undefined>,
    options: UseLastViewQuerySyncOptions = {},
): void {
    const { audience = 'admin', debounceMs = 350, enabled = true } = options;
    const isInitialRenderRef = useRef(true);
    const pendingUrlRef = useRef<string | null>(null);
    const lastSyncedUrlRef = useRef<string | null>(null);
    const timerRef = useRef<number | null>(null);

    const serializedParams = JSON.stringify(managedParams);

    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return;

        const parsedParams = JSON.parse(serializedParams) as Record<string, string | number | null | undefined>;
        const currentPathname = normalizeBasePath(window.location.pathname);
        const searchParams = new URLSearchParams(window.location.search);

        for (const [key, value] of Object.entries(parsedParams)) {
            if (value === null || value === undefined || String(value).trim() === '') {
                searchParams.delete(key);
            } else {
                searchParams.set(key, String(value).trim());
            }
        }

        const qs = searchParams.toString();
        const nextUrl = qs ? `${currentPathname}?${qs}` : currentPathname;
        const currentUrl = `${currentPathname}${window.location.search}`;

        if (isInitialRenderRef.current) {
            isInitialRenderRef.current = false;
            lastSyncedUrlRef.current = currentUrl;
            // Only normalize browser URL on initial mount if a non-default query is explicitly produced.
            if (nextUrl === currentUrl) {
                return;
            }
        }

        if (nextUrl !== currentUrl) {
            try {
                window.history.replaceState(window.history.state, '', nextUrl);
            } catch {
                // Ignore history errors in restricted browser frames.
            }
        }

        if (nextUrl === lastSyncedUrlRef.current) {
            return;
        }

        pendingUrlRef.current = nextUrl;

        if (timerRef.current !== null) {
            window.clearTimeout(timerRef.current);
        }

        timerRef.current = window.setTimeout(() => {
            timerRef.current = null;
            const urlToSend = pendingUrlRef.current;
            if (!urlToSend || urlToSend === lastSyncedUrlRef.current) return;
            pendingUrlRef.current = null;
            lastSyncedUrlRef.current = urlToSend;
            void syncLastViewToServer(urlToSend, audience);
        }, debounceMs);
    }, [serializedParams, audience, debounceMs, enabled]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        function flushPending() {
            if (timerRef.current !== null) {
                window.clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            const urlToSend = pendingUrlRef.current;
            if (urlToSend && urlToSend !== lastSyncedUrlRef.current) {
                pendingUrlRef.current = null;
                lastSyncedUrlRef.current = urlToSend;
                void syncLastViewToServer(urlToSend, audience);
            }
        }

        window.addEventListener('pagehide', flushPending);
        return () => {
            window.removeEventListener('pagehide', flushPending);
            flushPending();
        };
    }, [audience]);
}

/**
 * Keeps Inertia-shared `lastViewUrl`, `lastWorkingView`, and `recentViews` synced in real time
 * with client-side tab/step updates and history clear actions.
 */
export function useSyncedLastViewState(
    initialLastViewUrl: string | null | undefined,
    initialLastWorkingView: RecentViewItem | null | undefined,
    initialRecentViews: RecentViewItem[] | undefined,
): LastViewSyncPayload {
    const [state, setState] = useState<LastViewSyncPayload>({
        lastViewUrl: initialLastViewUrl ?? null,
        lastWorkingView: initialLastWorkingView ?? null,
        recentViews: initialRecentViews ?? [],
    });

    const recentKey = JSON.stringify(initialRecentViews ?? []);
    const workingKey = JSON.stringify(initialLastWorkingView ?? null);

    useEffect(() => {
        setState({
            lastViewUrl: initialLastViewUrl ?? null,
            lastWorkingView: initialLastWorkingView ?? null,
            recentViews: initialRecentViews ?? [],
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialLastViewUrl, workingKey, recentKey]);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        function handleSync(event: Event) {
            const custom = event as CustomEvent<LastViewSyncPayload>;
            if (custom.detail) {
                setState(custom.detail);
            }
        }

        window.addEventListener(LAST_VIEW_SYNC_EVENT, handleSync);
        return () => window.removeEventListener(LAST_VIEW_SYNC_EVENT, handleSync);
    }, []);

    return state;
}

/**
 * Returns the most recent saved URL (including query/tab/filter params) for a given base path.
 */
export function findSavedUrlForBasePath(recentViews: RecentViewItem[], basePath: string): string | null {
    const target = normalizeBasePath(basePath);
    const found = recentViews.find((item) => normalizeBasePath(item.base_path) === target);
    return found?.url ?? null;
}

/**
 * Pure offline Indonesian relative time label for Unix epoch seconds.
 */
export function formatRelativeVisitedAt(visitedAtSecs: number): string {
    if (!visitedAtSecs || visitedAtSecs <= 0) return 'Baru saja';
    const diffSecs = Math.max(0, Math.floor(Date.now() / 1000) - visitedAtSecs);
    if (diffSecs < 45) return 'Baru saja';
    const mins = Math.floor(diffSecs / 60);
    if (mins < 60) return `${mins} menit lalu`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours} jam lalu`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'Kemarin';
    if (days < 7) return `${days} hari lalu`;
    const weeks = Math.floor(days / 7);
    if (weeks < 5) return `${weeks} minggu lalu`;
    return `${Math.floor(days / 30)} bulan lalu`;
}
