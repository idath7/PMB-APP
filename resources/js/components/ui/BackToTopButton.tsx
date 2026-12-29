import { ArrowUp } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

interface BackToTopButtonProps {
    threshold?: number;
}

/**
 * Floating "Back to Top" button with subtle circular scroll-progress ring.
 * - Uses passive scroll listener + rAF batching for 60fps scroll performance
 * - Hidden on print and automatically reveals after scrolling past threshold
 */
export function BackToTopButton({ threshold = 280 }: BackToTopButtonProps) {
    const [visible, setVisible] = useState(false);
    const [progress, setProgress] = useState(0);
    const gradId = useId();

    useEffect(() => {
        if (typeof window === 'undefined') return;
        let rafId: number | null = null;

        const update = () => {
            rafId = null;
            const scrollY = window.scrollY || document.documentElement.scrollTop || 0;
            const docHeight = document.documentElement.scrollHeight - window.innerHeight;
            const ratio = docHeight > 0 ? Math.min(1, Math.max(0, scrollY / docHeight)) : 0;

            setVisible(scrollY >= threshold);
            setProgress(ratio);
        };

        const onScroll = () => {
            if (rafId !== null) return;
            rafId = window.requestAnimationFrame(update);
        };

        update();
        window.addEventListener('scroll', onScroll, { passive: true });
        window.addEventListener('resize', onScroll, { passive: true });
        return () => {
            window.removeEventListener('scroll', onScroll);
            window.removeEventListener('resize', onScroll);
            if (rafId !== null) window.cancelAnimationFrame(rafId);
        };
    }, [threshold]);

    function scrollToTop() {
        if (typeof window === 'undefined') return;
        const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({
            top: 0,
            behavior: prefersReduced ? 'auto' : 'smooth',
        });
    }

    const radius = 20;
    const circumference = 2 * Math.PI * radius;
    const dashOffset = circumference * (1 - progress);

    return (
        <button
            type="button"
            onClick={scrollToTop}
            aria-label="Kembali ke atas"
            title="Kembali ke atas"
            tabIndex={visible ? 0 : -1}
            aria-hidden={!visible}
            className={`spmb-back-to-top spmb-fixed-right group fixed right-4 bottom-5 z-30 flex h-[46px] w-[46px] cursor-pointer items-center justify-center rounded-full border border-[var(--border-default)] bg-[var(--surface-card)]/95 text-[#01a9ac] shadow-lg backdrop-blur-md transition-[transform,opacity,background-color,color,border-color,box-shadow] duration-300 ease-out hover:-translate-y-0.5 hover:border-[#01a9ac] hover:bg-[#01a9ac] hover:text-white hover:shadow-xl sm:right-6 sm:bottom-6 sm:h-[50px] sm:w-[50px] print:hidden ${
                visible ? 'translate-y-0 scale-100 opacity-100' : 'pointer-events-none translate-y-3 scale-90 opacity-0'
            }`}
        >
            {/* Circular Scroll Progress Ring */}
            <svg
                className="pointer-events-none absolute inset-0 h-full w-full -rotate-90"
                viewBox="0 0 46 46"
                aria-hidden="true"
            >
                <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#01a9ac" />
                        <stop offset="100%" stopColor="#0ac282" />
                    </linearGradient>
                </defs>
                <circle
                    cx="23"
                    cy="23"
                    r={radius}
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    className="opacity-15 group-hover:opacity-25"
                />
                <circle
                    cx="23"
                    cy="23"
                    r={radius}
                    fill="none"
                    stroke={`url(#${gradId})`}
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={dashOffset}
                    className="transition-[stroke-dashoffset] duration-100 ease-out group-hover:stroke-white"
                />
            </svg>

            <ArrowUp
                className="relative h-4 w-4 transition-transform duration-200 group-hover:-translate-y-0.5 sm:h-[18px] sm:w-[18px]"
                strokeWidth={2.4}
            />
        </button>
    );
}
