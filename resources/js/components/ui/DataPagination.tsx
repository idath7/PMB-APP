import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { useMemo } from 'react';
import { RowsPerPageSelect } from './RowsPerPageSelect';

export interface PaginationMeta {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    from: number | null;
    to: number | null;
}

interface DataPaginationProps {
    meta: PaginationMeta;
    onPageChange: (page: number) => void;
    onPerPageChange: (perPage: number) => void;
    loading?: boolean;
    itemLabel?: string;
    className?: string;
}

function buildPageWindow(current: number, last: number): Array<number | 'ellipsis'> {
    if (last <= 7) {
        return Array.from({ length: last }, (_, idx) => idx + 1);
    }

    const pages = new Set<number>([1, last, current, current - 1, current + 1]);
    if (current <= 3) {
        pages.add(2);
        pages.add(3);
        pages.add(4);
    }
    if (current >= last - 2) {
        pages.add(last - 1);
        pages.add(last - 2);
        pages.add(last - 3);
    }

    const sorted = Array.from(pages)
        .filter((p) => p >= 1 && p <= last)
        .sort((a, b) => a - b);

    const out: Array<number | 'ellipsis'> = [];
    for (let i = 0; i < sorted.length; i++) {
        if (i > 0 && sorted[i] - sorted[i - 1] > 1) {
            out.push('ellipsis');
        }
        out.push(sorted[i]);
    }
    return out;
}

/**
 * Reusable Adminty-styled pagination bar with preset + custom rows-per-page selector.
 * Works for both server-side Laravel Paginator responses and client-side sliced tables,
 * and stays compact without horizontal overflow on 360px–430px mobile screens.
 */
export function DataPagination({
    meta,
    onPageChange,
    onPerPageChange,
    loading = false,
    itemLabel = 'data',
    className = '',
}: DataPaginationProps) {
    const safeLastPage = Math.max(1, meta.last_page || 1);
    const safeCurrent = Math.min(Math.max(1, meta.current_page || 1), safeLastPage);
    const from = meta.total === 0 ? 0 : (meta.from ?? (safeCurrent - 1) * meta.per_page + 1);
    const to = meta.total === 0 ? 0 : (meta.to ?? Math.min(safeCurrent * meta.per_page, meta.total));

    const pageItems = useMemo(() => buildPageWindow(safeCurrent, safeLastPage), [safeCurrent, safeLastPage]);

    const goTo = (page: number) => {
        if (loading) return;
        const clamped = Math.min(Math.max(1, page), safeLastPage);
        if (clamped !== safeCurrent) {
            onPageChange(clamped);
        }
    };

    const navBtnClass =
        'inline-flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-[3px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2 text-[12px] font-semibold text-[var(--text-primary)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac] disabled:cursor-not-allowed disabled:opacity-45';

    return (
        <div
            className={`flex flex-col gap-3 border-t border-[var(--border-default)] bg-[var(--surface-card-footer)] px-4 py-3.5 sm:px-5 lg:flex-row lg:items-center lg:justify-between ${className}`}
        >
            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
                <RowsPerPageSelect value={meta.per_page} onChange={onPerPageChange} disabled={loading} />
                <div className="text-[12px] text-[var(--text-muted)]">
                    {meta.total === 0 ? (
                        <span>Tidak ada {itemLabel}</span>
                    ) : (
                        <span>
                            Menampilkan{' '}
                            <strong className="font-semibold text-[var(--text-heading)]">
                                {from.toLocaleString('id-ID')}–{to.toLocaleString('id-ID')}
                            </strong>{' '}
                            dari{' '}
                            <strong className="font-semibold text-[var(--text-heading)]">
                                {meta.total.toLocaleString('id-ID')}
                            </strong>{' '}
                            {itemLabel}
                        </span>
                    )}
                </div>
            </div>

            {meta.total > 0 && (
                <nav
                    aria-label="Navigasi halaman tabel"
                    className="flex flex-wrap items-center justify-between gap-1.5 sm:justify-end"
                >
                    <div className="flex items-center gap-1.5 sm:hidden">
                        <button
                            type="button"
                            disabled={loading || safeCurrent <= 1}
                            onClick={() => goTo(safeCurrent - 1)}
                            className={navBtnClass}
                            aria-label="Halaman sebelumnya"
                        >
                            <ChevronLeft className="h-4 w-4" />
                            <span className="ml-0.5 pr-1">Prev</span>
                        </button>
                        <span className="px-2 text-[12px] font-semibold text-[var(--text-heading)]">
                            Hal. {safeCurrent} / {safeLastPage}
                        </span>
                        <button
                            type="button"
                            disabled={loading || safeCurrent >= safeLastPage}
                            onClick={() => goTo(safeCurrent + 1)}
                            className={navBtnClass}
                            aria-label="Halaman berikutnya"
                        >
                            <span className="mr-0.5 pl-1">Next</span>
                            <ChevronRight className="h-4 w-4" />
                        </button>
                    </div>

                    <div className="hidden items-center gap-1 sm:flex">
                        <button
                            type="button"
                            disabled={loading || safeCurrent <= 1}
                            onClick={() => goTo(1)}
                            className={navBtnClass}
                            title="Halaman pertama"
                            aria-label="Halaman pertama"
                        >
                            <ChevronsLeft className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            disabled={loading || safeCurrent <= 1}
                            onClick={() => goTo(safeCurrent - 1)}
                            className={navBtnClass}
                            title="Halaman sebelumnya"
                            aria-label="Halaman sebelumnya"
                        >
                            <ChevronLeft className="h-4 w-4" />
                        </button>

                        {pageItems.map((item, idx) =>
                            item === 'ellipsis' ? (
                                <span
                                    key={`gap-${idx}`}
                                    className="inline-flex h-9 min-w-[28px] items-center justify-center text-[12px] text-[var(--text-muted)]"
                                >
                                    …
                                </span>
                            ) : (
                                <button
                                    key={item}
                                    type="button"
                                    disabled={loading}
                                    aria-current={item === safeCurrent ? 'page' : undefined}
                                    onClick={() => goTo(item)}
                                    className={`inline-flex h-9 min-w-[36px] cursor-pointer items-center justify-center rounded-[3px] border px-2.5 text-[12px] font-semibold transition-colors disabled:cursor-not-allowed ${
                                        item === safeCurrent
                                            ? 'border-[#01a9ac] bg-[#01a9ac] text-white'
                                            : 'border-[var(--border-default)] bg-[var(--surface-card)] text-[var(--text-primary)] hover:border-[#01a9ac] hover:text-[#01a9ac]'
                                    }`}
                                >
                                    {item}
                                </button>
                            ),
                        )}

                        <button
                            type="button"
                            disabled={loading || safeCurrent >= safeLastPage}
                            onClick={() => goTo(safeCurrent + 1)}
                            className={navBtnClass}
                            title="Halaman berikutnya"
                            aria-label="Halaman berikutnya"
                        >
                            <ChevronRight className="h-4 w-4" />
                        </button>
                        <button
                            type="button"
                            disabled={loading || safeCurrent >= safeLastPage}
                            onClick={() => goTo(safeLastPage)}
                            className={navBtnClass}
                            title="Halaman terakhir"
                            aria-label="Halaman terakhir"
                        >
                            <ChevronsRight className="h-4 w-4" />
                        </button>
                    </div>
                </nav>
            )}
        </div>
    );
}
