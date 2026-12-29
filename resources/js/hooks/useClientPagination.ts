import { useEffect, useMemo, useState } from 'react';
import type { PaginationMeta } from '../components/ui/DataPagination';

interface UseClientPaginationOptions {
    initialPage?: number;
    initialPerPage?: number;
}

export function useClientPagination<T>(items: T[], defaultPerPage = 25, options?: UseClientPaginationOptions) {
    const [page, setPage] = useState(Math.max(1, options?.initialPage ?? 1));
    const [perPage, setPerPage] = useState(Math.max(1, options?.initialPerPage ?? defaultPerPage));

    const total = items.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const safePage = Math.min(page, lastPage);

    useEffect(() => {
        if (page > lastPage) {
            setPage(lastPage);
        }
    }, [page, lastPage]);

    const pageItems = useMemo(() => {
        const start = (safePage - 1) * perPage;
        return items.slice(start, start + perPage);
    }, [items, safePage, perPage]);

    const meta: PaginationMeta = useMemo(
        () => ({
            current_page: safePage,
            last_page: lastPage,
            per_page: perPage,
            total,
            from: total === 0 ? null : (safePage - 1) * perPage + 1,
            to: total === 0 ? null : Math.min(safePage * perPage, total),
        }),
        [safePage, lastPage, perPage, total],
    );

    return {
        pageItems,
        meta,
        setPage,
        setPerPage: (next: number) => {
            setPerPage(next);
            setPage(1);
        },
        resetPage: () => setPage(1),
    };
}
