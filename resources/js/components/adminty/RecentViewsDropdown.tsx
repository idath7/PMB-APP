import { Link } from '@inertiajs/react';
import { ArrowUpRight, Clock, History, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useAnimatedPresence } from '../../hooks/useAnimatedPresence';
import { clearLastViewOnServer, formatRelativeVisitedAt } from '../../hooks/useLastViewQuery';
import type { RecentViewItem } from '../../types/spmb';

interface RecentViewsDropdownProps {
    recentViews: RecentViewItem[];
    currentFullUrl: string;
    externalCloseSignal?: number;
    onOpenChange?: (open: boolean) => void;
}

export function RecentViewsDropdown({
    recentViews,
    currentFullUrl,
    externalCloseSignal = 0,
    onOpenChange,
}: RecentViewsDropdownProps) {
    const [open, setOpen] = useState(false);
    const [clearing, setClearing] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const presence = useAnimatedPresence(open, 200);

    const visibleItems = recentViews.slice(0, 5);

    useEffect(() => {
        if (externalCloseSignal > 0) {
            setOpen(false);
        }
    }, [externalCloseSignal]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    function toggleOpen() {
        const next = !open;
        setOpen(next);
        onOpenChange?.(next);
    }

    async function handleClear() {
        setClearing(true);
        try {
            await clearLastViewOnServer('admin');
            setOpen(false);
        } finally {
            setClearing(false);
        }
    }

    return (
        <div ref={containerRef} className="relative">
            <button
                type="button"
                onClick={toggleOpen}
                aria-label="Halaman Terakhir Dilihat"
                aria-expanded={open}
                title="Halaman Terakhir Dilihat"
                className={`relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-[4px] border transition-colors ${
                    open
                        ? 'border-[#01a9ac] bg-[#01a9ac]/10 text-[#01a9ac]'
                        : 'border-[var(--border-default)] hover:border-[#01a9ac] hover:text-[#01a9ac]'
                }`}
            >
                <History className="h-4 w-4" strokeWidth={1.8} />
                {visibleItems.length > 0 && (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#01a9ac] px-1 text-[9.5px] leading-none font-bold text-white">
                        {visibleItems.length}
                    </span>
                )}
            </button>

            {presence.mounted && (
                <div
                    className={`absolute top-[46px] right-0 z-50 w-[310px] max-w-[calc(100vw-24px)] origin-top-right overflow-hidden rounded-[5px] border border-[var(--border-default)] bg-[var(--surface-dropdown)] text-[var(--text-primary)] transition-all duration-200 ease-in-out ${
                        presence.isVisible
                            ? 'translate-y-0 scale-100 opacity-100'
                            : '-translate-y-2 scale-[0.97] opacity-0'
                    }`}
                    style={{ boxShadow: 'var(--shadow-dropdown)' }}
                >
                    <div className="flex items-center justify-between border-b border-[var(--border-default)] px-3.5 py-2.5">
                        <div className="flex items-center gap-2">
                            <Clock className="h-3.5 w-3.5 text-[#01a9ac]" />
                            <span className="text-[12.5px] font-bold text-[var(--text-heading)]">Terakhir Dilihat</span>
                        </div>
                        {visibleItems.length > 0 && (
                            <button
                                type="button"
                                disabled={clearing}
                                onClick={() => void handleClear()}
                                className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-muted)] transition-colors hover:bg-[#fe5d70]/10 hover:text-[#fe5d70] disabled:opacity-50"
                            >
                                <Trash2 className="h-3 w-3" />
                                <span>{clearing ? 'Membersihkan...' : 'Bersihkan'}</span>
                            </button>
                        )}
                    </div>

                    {visibleItems.length === 0 ? (
                        <div className="px-4 py-6 text-center text-[12px] text-[var(--text-muted)]">
                            Belum ada riwayat halaman yang tersimpan.
                        </div>
                    ) : (
                        <ul className="m-0 max-h-[300px] list-none divide-y divide-[var(--border-default)]/60 overflow-y-auto p-0">
                            {visibleItems.map((item) => {
                                const isCurrent = item.url === currentFullUrl;
                                return (
                                    <li key={`${item.base_path}:${item.url}`}>
                                        <Link
                                            href={item.url}
                                            onClick={() => setOpen(false)}
                                            className={`group flex items-start justify-between gap-2.5 px-3.5 py-2.5 transition-colors ${
                                                isCurrent
                                                    ? 'bg-[#01a9ac]/8'
                                                    : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                                            }`}
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-1.5">
                                                    <span
                                                        className={`truncate text-[12.5px] font-semibold ${
                                                            isCurrent
                                                                ? 'text-[#01a9ac]'
                                                                : 'text-[var(--text-heading)] group-hover:text-[#01a9ac]'
                                                        }`}
                                                    >
                                                        {item.label}
                                                    </span>
                                                    {isCurrent && (
                                                        <span className="shrink-0 rounded-full bg-[#01a9ac]/15 px-1.5 py-0.5 text-[9.5px] font-bold text-[#01a9ac]">
                                                            Aktif
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                                                    <span className="truncate">{item.section}</span>
                                                    <span>·</span>
                                                    <span className="shrink-0">
                                                        {formatRelativeVisitedAt(item.visited_at)}
                                                    </span>
                                                </div>
                                            </div>
                                            <ArrowUpRight className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#01a9ac]" />
                                        </Link>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </div>
            )}
        </div>
    );
}
