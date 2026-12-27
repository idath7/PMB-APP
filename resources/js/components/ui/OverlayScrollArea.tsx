import { useCallback, useEffect, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent, ReactNode } from 'react';

interface OverlayScrollAreaProps {
    children: ReactNode;
    className?: string;
    contentClassName?: string;
    tone?: 'dark' | 'light';
    idleHideMs?: number;
    as?: 'div' | 'nav';
}

interface ThumbMetrics {
    scrollable: boolean;
    height: number;
    top: number;
}

/**
 * Adminty-style slim overlay vertical scrollbar:
 * - Zero layout shift (floats on the right edge without reducing menu width)
 * - Auto-hides smoothly when idle and reveals gracefully on hover, scroll, or drag
 */
export function OverlayScrollArea({
    children,
    className = '',
    contentClassName = '',
    tone = 'dark',
    idleHideMs = 950,
    as = 'div',
}: OverlayScrollAreaProps) {
    const viewportRef = useRef<HTMLDivElement | null>(null);
    const contentRef = useRef<HTMLDivElement | null>(null);
    const hideTimerRef = useRef<number | null>(null);
    const hoveringRef = useRef(false);
    const draggingRef = useRef(false);
    const dragStartYRef = useRef(0);
    const dragStartScrollTopRef = useRef(0);

    const [metrics, setMetrics] = useState<ThumbMetrics>({ scrollable: false, height: 0, top: 0 });
    const [active, setActive] = useState(false);
    const [dragging, setDragging] = useState(false);

    const computeMetrics = useCallback(() => {
        const el = viewportRef.current;
        if (!el) return;
        const { clientHeight, scrollHeight, scrollTop } = el;
        if (scrollHeight <= clientHeight + 2) {
            setMetrics((prev) => (prev.scrollable ? { scrollable: false, height: 0, top: 0 } : prev));
            return;
        }
        const trackPadding = 6;
        const trackHeight = Math.max(24, clientHeight - trackPadding * 2);
        const ratio = clientHeight / scrollHeight;
        const thumbHeight = Math.max(32, Math.round(trackHeight * ratio));
        const maxScroll = scrollHeight - clientHeight;
        const maxThumbTop = Math.max(0, trackHeight - thumbHeight);
        const top = trackPadding + (maxScroll > 0 ? (scrollTop / maxScroll) * maxThumbTop : 0);

        setMetrics({
            scrollable: true,
            height: thumbHeight,
            top,
        });
    }, []);

    const scheduleAutoHide = useCallback(() => {
        if (hideTimerRef.current) {
            window.clearTimeout(hideTimerRef.current);
        }
        hideTimerRef.current = window.setTimeout(() => {
            if (!hoveringRef.current && !draggingRef.current) {
                setActive(false);
            }
        }, idleHideMs);
    }, [idleHideMs]);

    const revealTemporarily = useCallback(() => {
        setActive(true);
        scheduleAutoHide();
    }, [scheduleAutoHide]);

    useEffect(() => {
        computeMetrics();
        const viewport = viewportRef.current;
        const content = contentRef.current;
        if (!viewport) return;

        const ro = new ResizeObserver(() => {
            computeMetrics();
        });
        ro.observe(viewport);
        if (content) ro.observe(content);

        const onWindowResize = () => computeMetrics();
        window.addEventListener('resize', onWindowResize);
        return () => {
            ro.disconnect();
            window.removeEventListener('resize', onWindowResize);
            if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
        };
    }, [computeMetrics]);

    function handleScroll() {
        computeMetrics();
        revealTemporarily();
    }

    function handlePointerEnter() {
        hoveringRef.current = true;
        computeMetrics();
        setActive(true);
        if (hideTimerRef.current) {
            window.clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
        }
    }

    function handlePointerLeave() {
        hoveringRef.current = false;
        if (!draggingRef.current) {
            scheduleAutoHide();
        }
    }

    function handleThumbPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
        event.preventDefault();
        event.stopPropagation();
        const el = viewportRef.current;
        if (!el) return;

        draggingRef.current = true;
        setDragging(true);
        setActive(true);
        dragStartYRef.current = event.clientY;
        dragStartScrollTopRef.current = el.scrollTop;

        const onPointerMove = (moveEvent: PointerEvent) => {
            const current = viewportRef.current;
            if (!current) return;
            const trackHeight = Math.max(24, current.clientHeight - 12);
            const maxThumbTravel = Math.max(1, trackHeight - metrics.height);
            const maxScroll = Math.max(1, current.scrollHeight - current.clientHeight);
            const deltaY = moveEvent.clientY - dragStartYRef.current;
            current.scrollTop = dragStartScrollTopRef.current + (deltaY / maxThumbTravel) * maxScroll;
        };

        const onPointerUp = () => {
            draggingRef.current = false;
            setDragging(false);
            window.removeEventListener('pointermove', onPointerMove);
            window.removeEventListener('pointerup', onPointerUp);
            if (!hoveringRef.current) {
                scheduleAutoHide();
            }
        };

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
    }

    const thumbColor =
        tone === 'light'
            ? dragging
                ? 'bg-[#404E67]/55'
                : 'bg-[#404E67]/25 hover:bg-[#404E67]/45'
            : dragging
              ? 'bg-white/50'
              : 'bg-white/25 hover:bg-white/40';

    const showThumb = metrics.scrollable && (active || dragging);
    const InnerTag = as;

    return (
        <div
            className={`relative min-h-0 flex-1 overflow-hidden ${className}`}
            onPointerEnter={handlePointerEnter}
            onPointerLeave={handlePointerLeave}
        >
            <div
                ref={viewportRef}
                onScroll={handleScroll}
                className="spmb-no-native-scrollbar h-full w-full overflow-y-auto overscroll-contain"
            >
                <InnerTag ref={contentRef as never} className={contentClassName}>
                    {children}
                </InnerTag>
            </div>

            {/* Slim Floating Overlay Rail (10px hit target, 4px rounded thumb — 0px menu displacement) */}
            <div
                aria-hidden="true"
                className={`pointer-events-none absolute top-0 right-0 bottom-0 z-20 w-[10px] transition-opacity duration-300 ease-out ${
                    showThumb ? 'opacity-100' : 'opacity-0'
                }`}
            >
                {metrics.scrollable && (
                    <div
                        onPointerDown={handleThumbPointerDown}
                        style={{
                            height: `${metrics.height}px`,
                            transform: `translate3d(0, ${metrics.top}px, 0)`,
                        }}
                        className={`pointer-events-auto mx-auto w-[4px] cursor-grab rounded-full transition-[background-color,width] duration-200 ease-out active:cursor-grabbing ${
                            dragging ? 'w-[5px]' : ''
                        } ${thumbColor}`}
                    />
                )}
            </div>
        </div>
    );
}
