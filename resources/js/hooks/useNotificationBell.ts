import { useCallback, useEffect, useRef, useState } from 'react';
import { useToast } from '../components/ui/ToastProvider';
import type { AppNotificationItem, ToastVariant } from '../types/spmb';

export type NotificationAudience = 'admin' | 'applicant';
export type NotificationConnectionMode = 'live' | 'polling' | 'connecting';

export const NOTIFICATIONS_SYNC_EVENT = 'spmb:notifications-sync';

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

export async function notificationRequest<T>(
    url: string,
    method: 'GET' | 'POST' | 'DELETE',
    body?: unknown,
): Promise<T | null> {
    const headers: Record<string, string> = {
        Accept: 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
    };
    if (method !== 'GET') {
        const token = getXsrfToken();
        if (token) {
            headers['X-XSRF-TOKEN'] = token;
        }
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
        }
    }

    const init: RequestInit = {
        method,
        credentials: 'same-origin',
        headers,
    };
    if (method !== 'GET' && body !== undefined) {
        init.body = JSON.stringify(body);
    }

    const res = await fetch(url, init);

    if (!res.ok) {
        return null;
    }

    return (await res.json()) as T;
}

export function playSoftNotificationChime(): void {
    if (typeof window === 'undefined') return;
    try {
        const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;

        const playTone = (freq: number, start: number, duration: number, peak: number) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, start);
            gain.gain.setValueAtTime(0.0001, start);
            gain.gain.exponentialRampToValueAtTime(peak, start + 0.02);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(start);
            osc.stop(start + duration + 0.02);
        };

        playTone(659.25, now, 0.16, 0.06);
        playTone(880.0, now + 0.1, 0.22, 0.05);

        window.setTimeout(() => {
            void ctx.close().catch(() => {});
        }, 500);
    } catch {
        // Ignore audio autoplay blocks cleanly.
    }
}

function severityToToastVariant(severity: AppNotificationItem['severity']): ToastVariant {
    if (severity === 'danger') return 'error';
    if (severity === 'warning') return 'warning';
    if (severity === 'success') return 'success';
    return 'info';
}

function readStoredBool(key: string): boolean {
    if (typeof window === 'undefined') return false;
    try {
        return window.localStorage.getItem(key) === '1';
    } catch {
        return false;
    }
}

function writeStoredBool(key: string, val: boolean): void {
    if (typeof window === 'undefined') return;
    try {
        window.localStorage.setItem(key, val ? '1' : '0');
    } catch {
        // Ignore storage quota issues.
    }
}

export function dispatchNotificationsSync(unreadCount?: number): void {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_SYNC_EVENT, { detail: { unreadCount } }));
}

interface FeedResponse {
    unread_count: number;
    latest_id: number;
    mode: string;
    poll_interval_secs: number;
    items: AppNotificationItem[];
}

interface MutateResponse {
    ok: boolean;
    unread_count: number;
    affected?: number;
}

export function useNotificationBell(audience: NotificationAudience, initialUnread: number, enabled: boolean) {
    const basePath = audience === 'admin' ? '/admin/notifications' : '/portal/notifications';
    const soundKey = `spmb_notif_sound_${audience}`;
    const desktopKey = `spmb_notif_desktop_${audience}`;
    const toast = useToast();

    const [unreadCount, setUnreadCount] = useState<number>(initialUnread);
    const [items, setItems] = useState<AppNotificationItem[]>([]);
    const [loading, setLoading] = useState(false);
    const [connectionMode, setConnectionMode] = useState<NotificationConnectionMode>('connecting');
    const [pulseKey, setPulseKey] = useState(0);
    const [soundEnabled, setSoundEnabled] = useState<boolean>(() => readStoredBool(soundKey));
    const [desktopEnabled, setDesktopEnabled] = useState<boolean>(() => readStoredBool(desktopKey));
    const [desktopSupported, setDesktopSupported] = useState(false);

    const soundRef = useRef(soundEnabled);
    const desktopRef = useRef(desktopEnabled);
    const toastRef = useRef(toast);
    const knownMaxIdRef = useRef<number>(0);

    useEffect(() => {
        soundRef.current = soundEnabled;
    }, [soundEnabled]);
    useEffect(() => {
        desktopRef.current = desktopEnabled;
    }, [desktopEnabled]);
    useEffect(() => {
        toastRef.current = toast;
    }, [toast]);
    useEffect(() => {
        setUnreadCount(initialUnread);
    }, [initialUnread]);
    useEffect(() => {
        setDesktopSupported(typeof window !== 'undefined' && 'Notification' in window);
    }, []);

    const announceIncoming = useCallback((incoming: AppNotificationItem[]) => {
        if (incoming.length === 0) return;
        setPulseKey((k) => k + 1);

        const latest = incoming[incoming.length - 1];
        toastRef.current.show({
            type: severityToToastVariant(latest.severity),
            title: latest.title,
            message: latest.body,
            duration: 6000,
        });

        if (soundRef.current) {
            playSoftNotificationChime();
        }

        if (
            desktopRef.current &&
            typeof window !== 'undefined' &&
            'Notification' in window &&
            Notification.permission === 'granted' &&
            document.hidden
        ) {
            try {
                const n = new Notification(latest.title, {
                    body: latest.body,
                    tag: `spmb-notif-${latest.id}`,
                });
                n.onclick = () => {
                    window.focus();
                    if (latest.action_url) {
                        window.location.href = latest.action_url;
                    }
                    n.close();
                };
            } catch {
                // Ignore Notification errors on restricted browsers.
            }
        }
    }, []);

    const refresh = useCallback(
        async (unreadOnly = false) => {
            if (!enabled) return;
            setLoading(true);
            try {
                const qs = unreadOnly ? '?limit=15&unread_only=true' : '?limit=15';
                const data = await notificationRequest<FeedResponse>(`${basePath}/feed${qs}`, 'GET');
                if (!data) return;

                setUnreadCount(data.unread_count);
                setItems(data.items);
                if (data.latest_id > knownMaxIdRef.current) {
                    knownMaxIdRef.current = data.latest_id;
                }
            } finally {
                setLoading(false);
            }
        },
        [basePath, enabled],
    );

    const markRead = useCallback(
        async (id: number) => {
            const target = items.find((i) => i.id === id);
            if (target && target.is_read) return;

            setItems((prev) => prev.map((item) => (item.id === id ? { ...item, is_read: true } : item)));
            setUnreadCount((prev) => Math.max(0, prev - 1));

            const data = await notificationRequest<MutateResponse>(`${basePath}/${id}/read`, 'POST');
            if (data) {
                setUnreadCount(data.unread_count);
                dispatchNotificationsSync(data.unread_count);
            }
        },
        [basePath, items],
    );

    const markAllRead = useCallback(async () => {
        setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
        setUnreadCount(0);

        const data = await notificationRequest<MutateResponse>(`${basePath}/read-all`, 'POST');
        if (data) {
            setUnreadCount(data.unread_count);
            dispatchNotificationsSync(data.unread_count);
        }
    }, [basePath]);

    const deleteOne = useCallback(
        async (id: number) => {
            const removed = items.find((i) => i.id === id);
            setItems((prev) => prev.filter((item) => item.id !== id));
            if (removed && !removed.is_read) {
                setUnreadCount((prev) => Math.max(0, prev - 1));
            }

            const data = await notificationRequest<MutateResponse>(`${basePath}/${id}`, 'DELETE');
            if (data) {
                setUnreadCount(data.unread_count);
                dispatchNotificationsSync(data.unread_count);
            }
        },
        [basePath, items],
    );

    const toggleSound = useCallback(() => {
        setSoundEnabled((prev) => {
            const next = !prev;
            writeStoredBool(soundKey, next);
            if (next) {
                playSoftNotificationChime();
            }
            return next;
        });
    }, [soundKey]);

    const toggleDesktop = useCallback(async () => {
        if (typeof window === 'undefined' || !('Notification' in window)) return;
        if (desktopEnabled) {
            setDesktopEnabled(false);
            writeStoredBool(desktopKey, false);
            return;
        }
        let perm = Notification.permission;
        if (perm === 'default') {
            perm = await Notification.requestPermission();
        }
        if (perm === 'granted') {
            setDesktopEnabled(true);
            writeStoredBool(desktopKey, true);
            toastRef.current.success('Notifikasi desktop browser aktif.');
        } else {
            setDesktopEnabled(false);
            writeStoredBool(desktopKey, false);
            toastRef.current.warning('Izin notifikasi browser ditolak. Aktifkan melalui pengaturan situs browser.');
        }
    }, [desktopEnabled, desktopKey]);

    // Cross-component sync (e.g., from /admin/notifications full page mutations)
    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return;
        const onSync = (ev: Event) => {
            const detail = (ev as CustomEvent<{ unreadCount?: number }>).detail;
            if (typeof detail?.unreadCount === 'number') {
                setUnreadCount(detail.unreadCount);
            }
            void refresh();
        };
        window.addEventListener(NOTIFICATIONS_SYNC_EVENT, onSync);
        return () => window.removeEventListener(NOTIFICATIONS_SYNC_EVENT, onSync);
    }, [enabled, refresh]);

    // Realtime SSE connection with exponential backoff + automatic polling fallback
    useEffect(() => {
        if (!enabled || typeof window === 'undefined') return;

        let disposed = false;
        let source: EventSource | null = null;
        let retryTimer: number | null = null;
        let pollTimer: number | null = null;
        let retryMs = 3000;
        let pollIntervalMs = 8000;

        const clearTimers = () => {
            if (retryTimer) {
                window.clearTimeout(retryTimer);
                retryTimer = null;
            }
            if (pollTimer) {
                window.clearInterval(pollTimer);
                pollTimer = null;
            }
        };

        const runPollTick = async () => {
            if (disposed || document.hidden) return;
            const data = await notificationRequest<FeedResponse>(`${basePath}/feed?limit=15`, 'GET');
            if (disposed || !data) return;

            pollIntervalMs = Math.max(4000, (data.poll_interval_secs || 5) * 1000);
            const prevMax = knownMaxIdRef.current;
            setUnreadCount(data.unread_count);
            setItems(data.items);

            if (prevMax > 0 && data.latest_id > prevMax) {
                const newcomers = data.items.filter((it) => it.id > prevMax && !it.is_read).reverse();
                announceIncoming(newcomers);
            }
            if (data.latest_id > knownMaxIdRef.current) {
                knownMaxIdRef.current = data.latest_id;
            }
        };

        const startPolling = () => {
            if (pollTimer || disposed) return;
            setConnectionMode('polling');
            pollTimer = window.setInterval(() => {
                void runPollTick();
            }, pollIntervalMs);
        };

        const connectStream = () => {
            if (disposed) return;
            if (typeof EventSource === 'undefined') {
                startPolling();
                return;
            }

            try {
                source = new EventSource(`${basePath}/stream`, { withCredentials: true });
            } catch {
                startPolling();
                return;
            }

            source.addEventListener('sync', (ev) => {
                if (disposed) return;
                retryMs = 3000;
                if (pollTimer) {
                    window.clearInterval(pollTimer);
                    pollTimer = null;
                }
                setConnectionMode('live');
                try {
                    const payload = JSON.parse((ev as MessageEvent<string>).data) as {
                        unread_count: number;
                        latest_id: number;
                    };
                    setUnreadCount(payload.unread_count);
                    if (payload.latest_id > knownMaxIdRef.current) {
                        knownMaxIdRef.current = payload.latest_id;
                    }
                } catch {
                    // Ignore malformed frame.
                }
            });

            source.addEventListener('notification', (ev) => {
                if (disposed) return;
                retryMs = 3000;
                setConnectionMode('live');
                try {
                    const payload = JSON.parse((ev as MessageEvent<string>).data) as {
                        unread_count: number;
                        latest_id: number;
                        items: AppNotificationItem[];
                    };
                    setUnreadCount(payload.unread_count);
                    if (payload.latest_id > knownMaxIdRef.current) {
                        knownMaxIdRef.current = payload.latest_id;
                    }
                    if (Array.isArray(payload.items) && payload.items.length > 0) {
                        const incomingDesc = [...payload.items].reverse();
                        setItems((prev) => {
                            const existingIds = new Set(prev.map((x) => x.id));
                            const fresh = incomingDesc.filter((x) => !existingIds.has(x.id));
                            return [...fresh, ...prev].slice(0, 20);
                        });
                        announceIncoming(payload.items);
                    }
                } catch {
                    // Ignore malformed frame.
                }
            });

            source.onerror = () => {
                if (disposed) return;
                if (source) {
                    source.close();
                    source = null;
                }
                startPolling();
                retryTimer = window.setTimeout(() => {
                    if (!disposed && !document.hidden) {
                        connectStream();
                    }
                }, retryMs);
                retryMs = Math.min(retryMs * 2, 60000);
            };
        };

        const handleVisibility = () => {
            if (disposed) return;
            if (!document.hidden) {
                void runPollTick();
                if (!source) {
                    connectStream();
                }
            }
        };

        // Initial seed fetch so latest_id watermark is known before first live push.
        void runPollTick().then(() => {
            if (!disposed) {
                connectStream();
            }
        });

        document.addEventListener('visibilitychange', handleVisibility);

        return () => {
            disposed = true;
            document.removeEventListener('visibilitychange', handleVisibility);
            clearTimers();
            if (source) {
                source.close();
                source = null;
            }
        };
    }, [announceIncoming, basePath, enabled]);

    return {
        unreadCount,
        items,
        loading,
        connectionMode,
        pulseKey,
        soundEnabled,
        desktopEnabled,
        desktopSupported,
        refresh,
        markRead,
        markAllRead,
        deleteOne,
        toggleSound,
        toggleDesktop,
    };
}
