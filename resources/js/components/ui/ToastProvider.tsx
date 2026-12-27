import { router } from '@inertiajs/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import type { ToastPayload, ToastVariant } from '../../types/spmb';

interface ToastRecord {
    id: number;
    type: ToastVariant;
    title: string;
    message: string;
    duration: number;
    phase: 'entering' | 'entered' | 'exiting';
    paused: boolean;
}

interface ToastContextValue {
    show: (payload: string | ToastPayload) => void;
    success: (message: string, title?: string) => void;
    error: (message: string, title?: string) => void;
    warning: (message: string, title?: string) => void;
    info: (message: string, title?: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_META: Record<
    ToastVariant,
    {
        defaultTitle: string;
        accent: string;
        iconBg: string;
        Icon: typeof CheckCircle2;
    }
> = {
    success: {
        defaultTitle: 'Berhasil',
        accent: '#0ac282',
        iconBg: 'bg-[#0ac282]/15 text-[#0ac282]',
        Icon: CheckCircle2,
    },
    error: {
        defaultTitle: 'Terjadi Kesalahan',
        accent: '#fe5d70',
        iconBg: 'bg-[#fe5d70]/15 text-[#fe5d70]',
        Icon: AlertCircle,
    },
    warning: {
        defaultTitle: 'Perhatian',
        accent: '#fe9365',
        iconBg: 'bg-[#fe9365]/15 text-[#fe9365]',
        Icon: AlertTriangle,
    },
    info: {
        defaultTitle: 'Informasi',
        accent: '#01a9ac',
        iconBg: 'bg-[#01a9ac]/15 text-[#01a9ac]',
        Icon: Info,
    },
};

function parseFlashToast(raw: unknown): ToastPayload | null {
    if (typeof raw === 'string' && raw.trim().length > 0) {
        return { type: 'success', message: raw.trim() };
    }
    if (raw && typeof raw === 'object' && 'message' in raw) {
        const obj = raw as Partial<ToastPayload>;
        if (typeof obj.message === 'string' && obj.message.trim().length > 0) {
            return {
                type:
                    obj.type === 'error' || obj.type === 'warning' || obj.type === 'info' || obj.type === 'success'
                        ? obj.type
                        : 'success',
                title: typeof obj.title === 'string' ? obj.title : undefined,
                message: obj.message.trim(),
                duration: typeof obj.duration === 'number' ? obj.duration : undefined,
            };
        }
    }
    return null;
}

export function ToastProvider({ initialFlash, children }: { initialFlash?: unknown; children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastRecord[]>([]);
    const nextIdRef = useRef(1);
    const timersRef = useRef<Map<number, number>>(new Map());
    const lastFlashSigRef = useRef<string | null>(null);

    const dismiss = useCallback((id: number) => {
        const existingTimer = timersRef.current.get(id);
        if (existingTimer) {
            window.clearTimeout(existingTimer);
            timersRef.current.delete(id);
        }

        setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, phase: 'exiting' } : t)));
        window.setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 220);
    }, []);

    const scheduleAutoDismiss = useCallback(
        (id: number, duration: number) => {
            const existing = timersRef.current.get(id);
            if (existing) window.clearTimeout(existing);
            const handle = window.setTimeout(() => {
                dismiss(id);
            }, duration);
            timersRef.current.set(id, handle);
        },
        [dismiss],
    );

    const show = useCallback(
        (input: string | ToastPayload) => {
            const normalized: ToastPayload = typeof input === 'string' ? { message: input, type: 'success' } : input;
            const type: ToastVariant = normalized.type ?? 'success';
            const meta = VARIANT_META[type];
            const id = nextIdRef.current++;
            const duration = normalized.duration ?? 4500;

            const record: ToastRecord = {
                id,
                type,
                title: normalized.title?.trim() || meta.defaultTitle,
                message: normalized.message,
                duration,
                phase: 'entering',
                paused: false,
            };

            setToasts((prev) => [record, ...prev].slice(0, 4));

            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => {
                    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, phase: 'entered' } : t)));
                });
            });

            scheduleAutoDismiss(id, duration);
        },
        [scheduleAutoDismiss],
    );

    const emitFromFlash = useCallback(
        (rawFlash: unknown) => {
            const parsed = parseFlashToast(rawFlash);
            if (!parsed) return;
            const sig = `${parsed.type}:${parsed.title ?? ''}:${parsed.message}:${Date.now() >> 8}`;
            if (lastFlashSigRef.current === sig) return;
            lastFlashSigRef.current = sig;
            show(parsed);
        },
        [show],
    );

    useEffect(() => {
        if (initialFlash !== undefined) {
            emitFromFlash(initialFlash);
        }
    }, [initialFlash, emitFromFlash]);

    useEffect(() => {
        const removeListener = router.on('flash', (event) => {
            const flashData = event.detail.flash as Record<string, unknown> | undefined;
            if (flashData?.toast) {
                emitFromFlash(flashData.toast);
            }
        });
        return () => {
            removeListener();
            for (const timer of timersRef.current.values()) {
                window.clearTimeout(timer);
            }
            timersRef.current.clear();
        };
    }, [emitFromFlash]);

    const contextValue: ToastContextValue = {
        show,
        success: (message, title) => show({ type: 'success', message, title }),
        error: (message, title) => show({ type: 'error', message, title }),
        warning: (message, title) => show({ type: 'warning', message, title }),
        info: (message, title) => show({ type: 'info', message, title }),
    };

    return (
        <ToastContext.Provider value={contextValue}>
            {children}
            {typeof document !== 'undefined' &&
                toasts.length > 0 &&
                createPortal(
                    <div
                        aria-live="polite"
                        aria-label="Notifikasi"
                        className="pointer-events-none fixed inset-x-3 top-3 z-[90] flex flex-col gap-2.5 sm:inset-x-auto sm:top-4 sm:right-4 sm:w-[370px]"
                    >
                        {toasts.map((toast) => {
                            const meta = VARIANT_META[toast.type];
                            const Icon = meta.Icon;
                            const isVisible = toast.phase === 'entered';
                            return (
                                <div
                                    key={toast.id}
                                    role="status"
                                    onMouseEnter={() => {
                                        const handle = timersRef.current.get(toast.id);
                                        if (handle) {
                                            window.clearTimeout(handle);
                                            timersRef.current.delete(toast.id);
                                        }
                                        setToasts((prev) =>
                                            prev.map((t) => (t.id === toast.id ? { ...t, paused: true } : t)),
                                        );
                                    }}
                                    onMouseLeave={() => {
                                        setToasts((prev) =>
                                            prev.map((t) => (t.id === toast.id ? { ...t, paused: false } : t)),
                                        );
                                        scheduleAutoDismiss(toast.id, 2200);
                                    }}
                                    style={{
                                        boxShadow: '0 10px 30px rgba(0, 0, 0, 0.16)',
                                        borderLeftColor: meta.accent,
                                    }}
                                    className={`pointer-events-auto relative overflow-hidden rounded-[5px] border border-[var(--border-default)] border-l-[4px] bg-[var(--surface-card)] text-[var(--text-primary)] transition-all duration-200 ease-out ${
                                        isVisible
                                            ? 'translate-x-0 translate-y-0 scale-100 opacity-100'
                                            : 'translate-x-6 -translate-y-1 scale-[0.97] opacity-0'
                                    }`}
                                >
                                    <div className="flex items-start gap-3 px-4 py-3.5">
                                        <span
                                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.iconBg}`}
                                        >
                                            <Icon className="h-4 w-4" />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[13px] font-bold text-[var(--text-heading)]">
                                                {toast.title}
                                            </div>
                                            <p className="mt-0.5 mb-0 text-[12.5px] leading-relaxed text-[var(--text-primary)]">
                                                {toast.message}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => dismiss(toast.id)}
                                            aria-label="Tutup notifikasi"
                                            className="flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[#fe5d70] dark:hover:bg-white/10"
                                        >
                                            <X className="h-4 w-4" />
                                        </button>
                                    </div>
                                    <div className="h-[3px] w-full bg-black/5 dark:bg-white/5">
                                        <div
                                            className="spmb-progress-bar h-full"
                                            style={{
                                                backgroundColor: meta.accent,
                                                animationDuration: `${toast.duration}ms`,
                                                animationPlayState: toast.paused ? 'paused' : 'running',
                                            }}
                                        />
                                    </div>
                                </div>
                            );
                        })}
                    </div>,
                    document.body,
                )}
        </ToastContext.Provider>
    );
}

export function useToast(): ToastContextValue {
    const ctx = useContext(ToastContext);
    if (!ctx) {
        throw new Error('useToast must be used within ToastProvider');
    }
    return ctx;
}
