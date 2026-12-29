import { X } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';

const useIsomorphicLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

type ModalSize = 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<ModalSize, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
};

// Tracks stacked modals so Escape only closes the topmost modal and scroll lock
// compensates exact scrollbar width with zero layout shift on open/close.
const openModalStack: string[] = [];
let savedHtmlOverflow: string | null = null;
let savedBodyOverflow: string | null = null;
let savedBodyPaddingRight: string | null = null;

interface AppModalProps {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    size?: ModalSize;
    headerIcon?: ReactNode;
    footer?: ReactNode;
    closeOnBackdrop?: boolean;
    closeOnEscape?: boolean;
    children: ReactNode;
}

export function AppModal({
    open,
    onClose,
    title,
    subtitle,
    size = 'md',
    headerIcon,
    footer,
    closeOnBackdrop = false,
    closeOnEscape = true,
    children,
}: AppModalProps) {
    const modalId = useId();
    const { mounted, isVisible } = useAnimatedPresence(open, 200);
    const [staticPulseKey, setStaticPulseKey] = useState(0);
    const [isPulsing, setIsPulsing] = useState(false);
    const startedOnBackdropRef = useRef(false);
    const pulseTimerRef = useRef<number | null>(null);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    // Lock root scroll synchronously for the full mounted lifecycle (including close animation)
    // and compensate exact scrollbar width so page content & fixed headers never shift.
    useIsomorphicLayoutEffect(() => {
        if (!mounted || typeof document === 'undefined') return;

        if (openModalStack.length === 0) {
            const docEl = document.documentElement;
            const sbw = Math.max(0, window.innerWidth - docEl.clientWidth);
            savedHtmlOverflow = docEl.style.overflow;
            savedBodyOverflow = document.body.style.overflow;
            savedBodyPaddingRight = document.body.style.paddingRight;

            const currentBodyPr = Number.parseFloat(window.getComputedStyle(document.body).paddingRight) || 0;
            docEl.style.setProperty('--spmb-scrollbar-comp', `${sbw}px`);
            docEl.setAttribute('data-modal-open', 'true');
            docEl.style.overflow = 'hidden';
            document.body.style.overflow = 'hidden';
            if (sbw > 0) {
                document.body.style.paddingRight = `${currentBodyPr + sbw}px`;
            }
        }
        openModalStack.push(modalId);

        return () => {
            const idx = openModalStack.lastIndexOf(modalId);
            if (idx !== -1) openModalStack.splice(idx, 1);
            if (openModalStack.length === 0) {
                const docEl = document.documentElement;
                docEl.removeAttribute('data-modal-open');
                docEl.style.removeProperty('--spmb-scrollbar-comp');
                if (savedHtmlOverflow !== null) {
                    docEl.style.overflow = savedHtmlOverflow;
                    savedHtmlOverflow = null;
                }
                if (savedBodyOverflow !== null) {
                    document.body.style.overflow = savedBodyOverflow;
                    savedBodyOverflow = null;
                }
                if (savedBodyPaddingRight !== null) {
                    document.body.style.paddingRight = savedBodyPaddingRight;
                    savedBodyPaddingRight = null;
                }
            }
        };
    }, [mounted, modalId]);

    useEffect(() => {
        if (!mounted || !open || !closeOnEscape) return;

        function handleKeyDown(event: KeyboardEvent) {
            if (event.key !== 'Escape' || event.defaultPrevented) return;
            // Let nested popovers (CustomSelect / DateInput) consume Escape first
            if (document.querySelector('[data-spmb-popover="open"]')) return;
            // Only the topmost modal responds to Escape
            if (openModalStack[openModalStack.length - 1] !== modalId) return;
            onCloseRef.current();
        }

        window.addEventListener('keydown', handleKeyDown);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [mounted, open, closeOnEscape, modalId]);

    useEffect(() => {
        return () => {
            if (pulseTimerRef.current) {
                window.clearTimeout(pulseTimerRef.current);
            }
        };
    }, []);

    function triggerStaticPulse() {
        if (pulseTimerRef.current) {
            window.clearTimeout(pulseTimerRef.current);
        }
        setStaticPulseKey((k) => k + 1);
        setIsPulsing(true);
        pulseTimerRef.current = window.setTimeout(() => {
            setIsPulsing(false);
            pulseTimerRef.current = null;
        }, 230);
    }

    if (!mounted || typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`fixed inset-0 z-50 flex items-end justify-center p-0 backdrop-blur-[2px] transition-opacity duration-200 ease-out sm:items-center sm:p-4 ${
                isVisible ? 'bg-black/55 opacity-100' : 'bg-black/0 opacity-0'
            }`}
            onMouseDown={(event) => {
                startedOnBackdropRef.current = event.target === event.currentTarget;
                if (!closeOnBackdrop && event.target === event.currentTarget) {
                    triggerStaticPulse();
                }
            }}
            onClick={(event) => {
                const clickedBackdrop = event.target === event.currentTarget && startedOnBackdropRef.current;
                startedOnBackdropRef.current = false;
                if (closeOnBackdrop && clickedBackdrop) {
                    onClose();
                }
            }}
        >
            <div
                data-static-pulse={staticPulseKey}
                className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-t-[10px] bg-[var(--surface-card)] text-[var(--text-primary)] shadow-2xl transition-all duration-200 ease-out sm:rounded-[5px] ${SIZE_CLASSES[size]} ${
                    isVisible
                        ? 'translate-y-0 scale-100 opacity-100'
                        : 'translate-y-6 scale-[0.96] opacity-0 sm:translate-y-3'
                } ${isPulsing ? 'spmb-modal-static-pulse' : ''}`}
            >
                <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[var(--border-default)] px-5 py-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                        {headerIcon && <span className="shrink-0">{headerIcon}</span>}
                        <div className="min-w-0">
                            <h5 className="m-0 truncate text-[16px] font-semibold text-[var(--text-heading)]">
                                {title}
                            </h5>
                            {subtitle && <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">{subtitle}</p>}
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup dialog"
                        className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-[4px] text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[#fe5d70] dark:hover:bg-white/10"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>

                {footer && (
                    <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-5 py-3.5">
                        {footer}
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
}
