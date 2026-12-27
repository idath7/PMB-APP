import { router } from '@inertiajs/react';
import { AlertCircle, AlertTriangle, Info, ShieldCheck } from 'lucide-react';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import type { SweetAlertPayload } from '../../types/spmb';

interface SweetAlertContextValue {
    fire: (payload: SweetAlertPayload) => void;
}

const SweetAlertContext = createContext<SweetAlertContextValue | null>(null);

function parseSweetAlertFlash(raw: unknown): SweetAlertPayload | null {
    if (!raw || typeof raw !== 'object') return null;
    const obj = raw as Partial<SweetAlertPayload>;
    if (typeof obj.title !== 'string' || typeof obj.message !== 'string') return null;
    return {
        icon:
            obj.icon === 'info' || obj.icon === 'warning' || obj.icon === 'error' || obj.icon === 'success'
                ? obj.icon
                : 'success',
        title: obj.title,
        message: obj.message,
        badge: typeof obj.badge === 'string' ? obj.badge : undefined,
        confirmLabel: typeof obj.confirmLabel === 'string' ? obj.confirmLabel : undefined,
        timer: typeof obj.timer === 'number' ? obj.timer : 2800,
    };
}

export function SweetAlertProvider({ initialFlash, children }: { initialFlash?: unknown; children: ReactNode }) {
    const [active, setActive] = useState<SweetAlertPayload | null>(null);
    const [open, setOpen] = useState(false);
    const [paused, setPaused] = useState(false);
    const [isPulsing, setIsPulsing] = useState(false);
    const timerRef = useRef<number | null>(null);
    const pulseTimerRef = useRef<number | null>(null);
    const lastSigRef = useRef<string | null>(null);

    const { mounted, isVisible } = useAnimatedPresence(open, 220);

    const close = useCallback(() => {
        if (timerRef.current) {
            window.clearTimeout(timerRef.current);
            timerRef.current = null;
        }
        setOpen(false);
    }, []);

    const fire = useCallback(
        (payload: SweetAlertPayload) => {
            if (timerRef.current) {
                window.clearTimeout(timerRef.current);
                timerRef.current = null;
            }
            setPaused(false);
            setActive(payload);
            setOpen(true);

            const duration = payload.timer ?? 2800;
            if (duration > 0) {
                timerRef.current = window.setTimeout(() => {
                    close();
                }, duration);
            }
        },
        [close],
    );

    const emitFromFlash = useCallback(
        (rawFlash: unknown) => {
            const parsed = parseSweetAlertFlash(rawFlash);
            if (!parsed) return;
            const sig = `${parsed.title}:${parsed.message}:${Date.now() >> 9}`;
            if (lastSigRef.current === sig) return;
            lastSigRef.current = sig;
            fire(parsed);
        },
        [fire],
    );

    useEffect(() => {
        if (initialFlash !== undefined) {
            emitFromFlash(initialFlash);
        }
    }, [initialFlash, emitFromFlash]);

    useEffect(() => {
        const removeListener = router.on('flash', (event) => {
            const flashData = event.detail.flash as Record<string, unknown> | undefined;
            if (flashData?.sweet_alert) {
                emitFromFlash(flashData.sweet_alert);
            }
        });
        return () => {
            removeListener();
            if (timerRef.current) {
                window.clearTimeout(timerRef.current);
            }
            if (pulseTimerRef.current) {
                window.clearTimeout(pulseTimerRef.current);
            }
        };
    }, [emitFromFlash]);

    useEffect(() => {
        if (!open) return;
        function onKey(event: KeyboardEvent) {
            if (event.key === 'Escape' || event.key === 'Enter') {
                close();
            }
        }
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [open, close]);

    const icon = active?.icon ?? 'success';
    const accent =
        icon === 'error' ? '#fe5d70' : icon === 'warning' ? '#fe9365' : icon === 'info' ? '#01a9ac' : '#0ac282';

    return (
        <SweetAlertContext.Provider value={{ fire }}>
            {children}
            {mounted &&
                active &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="alertdialog"
                        aria-modal="true"
                        aria-label={active.title}
                        onMouseDown={(event) => {
                            if (event.target === event.currentTarget) {
                                if (pulseTimerRef.current) {
                                    window.clearTimeout(pulseTimerRef.current);
                                }
                                setIsPulsing(true);
                                pulseTimerRef.current = window.setTimeout(() => {
                                    setIsPulsing(false);
                                    pulseTimerRef.current = null;
                                }, 230);
                            }
                        }}
                        className={`fixed inset-0 z-[95] flex items-center justify-center p-4 backdrop-blur-[3px] transition-opacity duration-200 ease-out ${
                            isVisible ? 'bg-black/55 opacity-100' : 'bg-black/0 opacity-0'
                        }`}
                    >
                        <div
                            onMouseEnter={() => {
                                setPaused(true);
                                if (timerRef.current) {
                                    window.clearTimeout(timerRef.current);
                                    timerRef.current = null;
                                }
                            }}
                            onMouseLeave={() => {
                                setPaused(false);
                                if ((active.timer ?? 2800) > 0 && open) {
                                    timerRef.current = window.setTimeout(close, 1600);
                                }
                            }}
                            className={`w-full max-w-[400px] overflow-hidden rounded-[8px] bg-[var(--surface-card)] text-center text-[var(--text-primary)] shadow-2xl transition-all duration-200 ease-out ${
                                isVisible
                                    ? 'translate-y-0 scale-100 opacity-100'
                                    : 'translate-y-3 scale-[0.9] opacity-0'
                            } ${isPulsing ? 'spmb-modal-static-pulse' : ''}`}
                        >
                            <div className="px-7 pt-8 pb-6">
                                {/* Animated SweetAlert Icon */}
                                <div className="relative mx-auto mb-5 flex h-20 w-20 items-center justify-center">
                                    <span
                                        className="spmb-swal-halo absolute inset-0 rounded-full"
                                        style={{ backgroundColor: `${accent}28` }}
                                    />
                                    <span
                                        className="relative flex h-20 w-20 items-center justify-center rounded-full border-[3px]"
                                        style={{
                                            borderColor: accent,
                                            backgroundColor: `${accent}14`,
                                        }}
                                    >
                                        {icon === 'success' ? (
                                            <svg
                                                viewBox="0 0 52 52"
                                                className="h-11 w-11"
                                                fill="none"
                                                aria-hidden="true"
                                            >
                                                <path
                                                    d="M14 27.5 L22.5 36 L38.5 18"
                                                    stroke="#0ac282"
                                                    strokeWidth="4.2"
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    className="spmb-swal-check"
                                                />
                                            </svg>
                                        ) : icon === 'warning' ? (
                                            <AlertTriangle className="h-10 w-10 text-[#fe9365]" />
                                        ) : icon === 'error' ? (
                                            <AlertCircle className="h-10 w-10 text-[#fe5d70]" />
                                        ) : (
                                            <Info className="h-10 w-10 text-[#01a9ac]" />
                                        )}
                                    </span>
                                </div>

                                {active.badge && (
                                    <div className="mb-2.5 inline-flex items-center gap-1.5 rounded-full bg-[#01a9ac]/12 px-3 py-1 text-[11px] font-bold text-[#01a9ac]">
                                        <ShieldCheck className="h-3.5 w-3.5" />
                                        <span>{active.badge}</span>
                                    </div>
                                )}

                                <h3 className="m-0 text-[20px] font-bold text-[var(--text-heading)]">{active.title}</h3>
                                <p className="mt-2 mb-0 text-[13.5px] leading-relaxed text-[var(--text-muted)]">
                                    {active.message}
                                </p>

                                <div className="mt-6">
                                    <button
                                        type="button"
                                        autoFocus
                                        onClick={close}
                                        style={{ backgroundColor: accent }}
                                        className="min-h-[40px] min-w-[140px] cursor-pointer rounded-[4px] px-6 py-2 text-[13px] font-semibold text-white shadow-sm transition-opacity hover:opacity-90"
                                    >
                                        {active.confirmLabel ?? 'Lanjutkan'}
                                    </button>
                                </div>
                            </div>

                            {(active.timer ?? 2800) > 0 && (
                                <div className="h-[4px] w-full bg-black/5 dark:bg-white/5">
                                    <div
                                        key={`${active.title}-${active.message}`}
                                        className="spmb-progress-bar h-full"
                                        style={{
                                            backgroundColor: accent,
                                            animationDuration: `${active.timer ?? 2800}ms`,
                                            animationPlayState: paused ? 'paused' : 'running',
                                        }}
                                    />
                                </div>
                            )}
                        </div>
                    </div>,
                    document.body,
                )}
        </SweetAlertContext.Provider>
    );
}

export function useSweetAlert(): SweetAlertContextValue {
    const ctx = useContext(SweetAlertContext);
    if (!ctx) {
        throw new Error('useSweetAlert must be used within SweetAlertProvider');
    }
    return ctx;
}
