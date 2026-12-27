import { Head, router } from '@inertiajs/react';
import {
    AlertCircle,
    AlertTriangle,
    Bell,
    CheckCheck,
    CheckCircle2,
    ExternalLink,
    Info,
    RotateCcw,
    Search,
    Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomCheckbox } from '../../../components/ui/CustomCheckbox';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { useToast } from '../../../components/ui/ToastProvider';
import { dispatchNotificationsSync, notificationRequest } from '../../../hooks/useNotificationBell';
import { useDateFormat } from '../../../lib/datetime';
import type { AppNotificationItem, PaginatedData } from '../../../types/spmb';

interface CategoryOption {
    value: string;
    label: string;
}

interface NotificationsIndexProps {
    notifications: PaginatedData<AppNotificationItem>;
    unreadCount: number;
    categoryOptions: CategoryOption[];
    filters: {
        status: string;
        category: string;
        search: string;
        per_page: number;
    };
}

interface MutateResponse {
    ok: boolean;
    unread_count: number;
    affected?: number;
}

function severityMeta(severity: AppNotificationItem['severity']) {
    switch (severity) {
        case 'success':
            return {
                badge: 'bg-[#0ac282]/15 text-[#0ac282]',
                label: 'Berhasil',
                Icon: CheckCircle2,
            };
        case 'warning':
            return {
                badge: 'bg-[#fe9365]/15 text-[#fe9365]',
                label: 'Perhatian',
                Icon: AlertTriangle,
            };
        case 'danger':
            return {
                badge: 'bg-[#fe5d70]/15 text-[#fe5d70]',
                label: 'Penting',
                Icon: AlertCircle,
            };
        default:
            return {
                badge: 'bg-[#01a9ac]/15 text-[#01a9ac]',
                label: 'Informasi',
                Icon: Info,
            };
    }
}

export default function NotificationsIndex({
    notifications,
    unreadCount,
    categoryOptions,
    filters,
}: NotificationsIndexProps) {
    const confirm = useConfirm();
    const toast = useToast();
    const { formatDateTime } = useDateFormat();

    const [search, setSearch] = useState(filters.search || '');
    const [status, setStatus] = useState(filters.status || 'all');
    const [category, setCategory] = useState(filters.category || '');
    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);

    const searchTimerRef = useRef<number | null>(null);
    const didMountRef = useRef(false);

    const categoryLabelMap = useMemo(() => {
        const map: Record<string, string> = {};
        for (const opt of categoryOptions) {
            map[opt.value] = opt.label;
        }
        return map;
    }, [categoryOptions]);

    useEffect(() => {
        setSearch(filters.search || '');
        setStatus(filters.status || 'all');
        setCategory(filters.category || '');
        setSelectedIds([]);
    }, [filters.search, filters.status, filters.category, notifications.current_page]);

    const applyFilters = (next: {
        search?: string;
        status?: string;
        category?: string;
        per_page?: number;
        page?: number;
    }) => {
        const params: Record<string, string | number> = {};
        const s = (next.search ?? search).trim();
        const st = next.status ?? status;
        const cat = next.category ?? category;
        const pp = next.per_page ?? filters.per_page;
        const pg = next.page ?? 1;

        if (s) params.search = s;
        if (st && st !== 'all') params.status = st;
        if (cat) params.category = cat;
        if (pp && pp !== 20) params.per_page = pp;
        if (pg > 1) params.page = pg;

        router.get('/admin/notifications', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    useEffect(() => {
        if (!didMountRef.current) {
            didMountRef.current = true;
            return;
        }
        if (searchTimerRef.current) {
            window.clearTimeout(searchTimerRef.current);
        }
        searchTimerRef.current = window.setTimeout(() => {
            applyFilters({ search, page: 1 });
        }, 350);

        return () => {
            if (searchTimerRef.current) {
                window.clearTimeout(searchTimerRef.current);
            }
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const pageIds = notifications.data.map((n) => n.id);
    const allChecked = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    const someChecked = selectedIds.length > 0 && !allChecked;

    const toggleAll = (checked: boolean) => {
        setSelectedIds(checked ? pageIds : []);
    };

    const toggleOne = (id: number, checked: boolean) => {
        setSelectedIds((prev) => (checked ? Array.from(new Set([...prev, id])) : prev.filter((x) => x !== id)));
    };

    const reloadPage = (nextUnread?: number) => {
        dispatchNotificationsSync(nextUnread);
        router.reload({ only: ['notifications', 'unreadCount', 'notificationsSummary'] });
    };

    const handleMarkRead = async (item: AppNotificationItem, navigate = false) => {
        setBusy(true);
        try {
            if (!item.is_read) {
                const res = await notificationRequest<MutateResponse>(`/admin/notifications/${item.id}/read`, 'POST');
                if (navigate && item.action_url) {
                    dispatchNotificationsSync(res?.unread_count);
                    router.visit(item.action_url);
                    return;
                }
                reloadPage(res?.unread_count);
                return;
            }
            if (navigate && item.action_url) {
                router.visit(item.action_url);
            }
        } finally {
            setBusy(false);
        }
    };

    const handleMarkAllRead = async () => {
        setBusy(true);
        try {
            const res = await notificationRequest<MutateResponse>('/admin/notifications/read-all', 'POST');
            if (res) {
                toast.success('Semua notifikasi telah ditandai dibaca.');
                reloadPage(res.unread_count);
            }
        } finally {
            setBusy(false);
        }
    };

    const handleBulkRead = async () => {
        if (selectedIds.length === 0) return;
        setBusy(true);
        try {
            const res = await notificationRequest<MutateResponse>('/admin/notifications/bulk-read', 'POST', {
                ids: selectedIds,
            });
            if (res) {
                toast.success(`${res.affected ?? 0} notifikasi ditandai sudah dibaca.`);
                setSelectedIds([]);
                reloadPage(res.unread_count);
            }
        } finally {
            setBusy(false);
        }
    };

    const handleDeleteOne = async (item: AppNotificationItem) => {
        const ok = await confirm({
            title: 'Hapus Notifikasi?',
            message: `Notifikasi "${item.title}" akan dihapus dari kotak masuk Anda.`,
            confirmLabel: 'Hapus',
            cancelLabel: 'Batal',
            variant: 'danger',
        });
        if (!ok) return;

        setBusy(true);
        try {
            const res = await notificationRequest<MutateResponse>(`/admin/notifications/${item.id}`, 'DELETE');
            if (res) {
                toast.success('Notifikasi dihapus.');
                setSelectedIds((prev) => prev.filter((id) => id !== item.id));
                reloadPage(res.unread_count);
            }
        } finally {
            setBusy(false);
        }
    };

    const handleBulkDelete = async (readOnly: boolean) => {
        const ok = await confirm({
            title: readOnly ? 'Bersihkan Notifikasi Sudah Dibaca?' : 'Hapus Notifikasi Terpilih?',
            message: readOnly
                ? 'Seluruh notifikasi yang sudah dibaca pada kotak masuk Anda akan dihapus permanen.'
                : `Sebanyak ${selectedIds.length} notifikasi terpilih akan dihapus permanen.`,
            confirmLabel: readOnly ? 'Bersihkan' : 'Hapus Terpilih',
            cancelLabel: 'Batal',
            variant: 'danger',
        });
        if (!ok) return;

        setBusy(true);
        try {
            const res = await notificationRequest<MutateResponse>('/admin/notifications/bulk-delete', 'POST', {
                ids: readOnly ? [] : selectedIds,
                read_only: readOnly,
            });
            if (res) {
                toast.success(`${res.affected ?? 0} notifikasi berhasil dihapus.`);
                setSelectedIds([]);
                reloadPage(res.unread_count);
            }
        } finally {
            setBusy(false);
        }
    };

    const resetFilters = () => {
        setSearch('');
        setStatus('all');
        setCategory('');
        router.get('/admin/notifications', {}, { preserveScroll: true, replace: true });
    };

    const statusOptions = [
        { value: 'all', label: 'Semua Status' },
        { value: 'unread', label: `Belum Dibaca (${unreadCount})` },
        { value: 'read', label: 'Sudah Dibaca' },
    ];

    const categorySelectOptions = [
        { value: '', label: 'Semua Kategori' },
        ...categoryOptions.map((c) => ({ value: c.value, label: c.label })),
    ];

    return (
        <>
            <Head title="Pusat Notifikasi" />

            <div className="space-y-5">
                <PageHeader
                    title="Pusat Notifikasi"
                    description="Pantau pemberitahuan pendaftar baru, bukti pembayaran, daftar ulang, dan peringatan layanan secara otomatis."
                    icon={<Bell className="h-5 w-5" />}
                    breadcrumbs={[{ label: 'Panel Panitia', href: '/admin' }, { label: 'Pusat Notifikasi' }]}
                    actions={
                        <div className="flex flex-wrap items-center gap-2">
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleMarkAllRead()}
                                    className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#01a9ac] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#018e91] disabled:opacity-60"
                                >
                                    <CheckCheck className="h-4 w-4" />
                                    <span>Tandai Semua Dibaca</span>
                                </button>
                            )}
                            <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleBulkDelete(true)}
                                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-[2px] border border-[#fe5d70]/50 bg-[var(--surface-card)] px-3 text-[12.5px] font-semibold text-[#fe5d70] transition-colors hover:bg-[#fe5d70] hover:text-white disabled:opacity-60"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>Bersihkan Sudah Dibaca</span>
                            </button>
                        </div>
                    }
                />

                <AdmintyCard noPadding>
                    {/* Filter Bar (auto-filter, zero manual Apply button) */}
                    <div className="flex flex-col gap-3 border-b border-[var(--border-default)] p-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
                            <div className="relative">
                                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
                                <input
                                    type="text"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Cari judul atau isi notifikasi..."
                                    className="h-[38px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] pr-3 pl-9 text-[13px] text-[var(--text-primary)] outline-none focus:border-[#01a9ac]"
                                />
                            </div>
                            <CustomSelect
                                value={status}
                                onChange={(val) => {
                                    setStatus(val);
                                    applyFilters({ status: val, page: 1 });
                                }}
                                options={statusOptions}
                                placeholder="Status"
                            />
                            <CustomSelect
                                value={category}
                                onChange={(val) => {
                                    setCategory(val);
                                    applyFilters({ category: val, page: 1 });
                                }}
                                options={categorySelectOptions}
                                placeholder="Kategori"
                            />
                        </div>

                        {(search || status !== 'all' || category) && (
                            <button
                                type="button"
                                onClick={resetFilters}
                                className="inline-flex h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[2px] border border-[var(--border-default)] px-3 text-[12px] font-semibold text-[var(--text-muted)] transition-colors hover:border-[#01a9ac] hover:text-[#01a9ac]"
                            >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Reset</span>
                            </button>
                        )}
                    </div>

                    {/* Bulk Selection Bar */}
                    {selectedIds.length > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-default)] bg-[#01a9ac]/10 px-4 py-2.5 text-[12.5px]">
                            <span className="font-semibold text-[var(--text-heading)]">
                                {selectedIds.length} notifikasi dipilih
                            </span>
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleBulkRead()}
                                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#0ac282] px-3 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                >
                                    <CheckCheck className="h-3.5 w-3.5" />
                                    <span>Tandai Dibaca</span>
                                </button>
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleBulkDelete(false)}
                                    className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#fe5d70] px-3 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                    <span>Hapus Terpilih</span>
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Responsive Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-default)] bg-[var(--surface-table-header)] text-[11.5px] font-bold tracking-wide text-[var(--text-muted)] uppercase">
                                    <th className="w-12 px-4 py-3 text-center">
                                        <CustomCheckbox
                                            checked={allChecked}
                                            indeterminate={someChecked}
                                            onChange={toggleAll}
                                            ariaLabel="Pilih semua notifikasi pada halaman ini"
                                        />
                                    </th>
                                    <th className="px-4 py-3">Notifikasi</th>
                                    <th className="w-40 px-4 py-3">Kategori</th>
                                    <th className="w-44 px-4 py-3">Waktu</th>
                                    <th className="w-32 px-4 py-3 text-right">Aksi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-default)]">
                                {notifications.data.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-4 py-14 text-center">
                                            <Bell className="mx-auto mb-2.5 h-8 w-8 text-[var(--text-muted)] opacity-45" />
                                            <p className="m-0 text-[14px] font-semibold text-[var(--text-heading)]">
                                                Belum ada notifikasi yang sesuai
                                            </p>
                                            <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-muted)]">
                                                Pemberitahuan baru dari pendaftar, pembayaran, dan layanan akan tampil
                                                di sini.
                                            </p>
                                        </td>
                                    </tr>
                                ) : (
                                    notifications.data.map((item) => {
                                        const meta = severityMeta(item.severity);
                                        const Icon = meta.Icon;
                                        const isSelected = selectedIds.includes(item.id);
                                        return (
                                            <tr
                                                key={item.id}
                                                className={`transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03] ${
                                                    !item.is_read ? 'bg-[#01a9ac]/[0.04] dark:bg-[#01a9ac]/[0.08]' : ''
                                                }`}
                                            >
                                                <td className="px-4 py-3 text-center align-top">
                                                    <CustomCheckbox
                                                        checked={isSelected}
                                                        onChange={(checked) => toggleOne(item.id, checked)}
                                                        ariaLabel={`Pilih notifikasi ${item.title}`}
                                                    />
                                                </td>
                                                <td className="px-4 py-3 align-top">
                                                    <div className="flex items-start gap-3">
                                                        <span
                                                            className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[4px] ${meta.badge}`}
                                                        >
                                                            <Icon className="h-4 w-4" />
                                                        </span>
                                                        <div className="min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <span
                                                                    className={`text-[13px] ${
                                                                        !item.is_read
                                                                            ? 'font-bold text-[var(--text-heading)]'
                                                                            : 'font-semibold text-[var(--text-primary)]'
                                                                    }`}
                                                                >
                                                                    {item.title}
                                                                </span>
                                                                {!item.is_read && (
                                                                    <span className="inline-flex items-center rounded-[2px] bg-[#01a9ac] px-1.5 py-0.5 text-[10px] font-bold text-white">
                                                                        Baru
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <p className="mt-1 mb-0 text-[12px] leading-relaxed text-[var(--text-muted)]">
                                                                {item.body}
                                                            </p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-4 py-3 align-top">
                                                    <span className="inline-flex rounded-[2px] bg-black/[0.05] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] dark:bg-white/[0.08]">
                                                        {categoryLabelMap[item.category] ?? item.category}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3 align-top text-[12px] text-[var(--text-muted)]">
                                                    {formatDateTime(item.created_at)}
                                                </td>
                                                <td className="px-4 py-3 text-right align-top">
                                                    <div className="inline-flex items-center gap-1">
                                                        {item.action_url && (
                                                            <button
                                                                type="button"
                                                                onClick={() => void handleMarkRead(item, true)}
                                                                title="Buka halaman terkait"
                                                                aria-label="Buka halaman terkait"
                                                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] text-[#01a9ac] transition-colors hover:border-[#01a9ac] hover:bg-[#01a9ac]/10"
                                                            >
                                                                <ExternalLink className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        {!item.is_read && (
                                                            <button
                                                                type="button"
                                                                disabled={busy}
                                                                onClick={() => void handleMarkRead(item, false)}
                                                                title="Tandai dibaca"
                                                                aria-label="Tandai dibaca"
                                                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] text-[#0ac282] transition-colors hover:border-[#0ac282] hover:bg-[#0ac282]/10"
                                                            >
                                                                <CheckCheck className="h-3.5 w-3.5" />
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            disabled={busy}
                                                            onClick={() => void handleDeleteOne(item)}
                                                            title="Hapus notifikasi"
                                                            aria-label="Hapus notifikasi"
                                                            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border-default)] text-[#fe5d70] transition-colors hover:border-[#fe5d70] hover:bg-[#fe5d70]/10"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>

                    <DataPagination
                        meta={{
                            current_page: notifications.current_page,
                            last_page: notifications.last_page,
                            per_page: notifications.per_page,
                            total: notifications.total,
                            from: notifications.from,
                            to: notifications.to,
                        }}
                        itemLabel="notifikasi"
                        onPageChange={(page) => applyFilters({ page })}
                        onPerPageChange={(per_page) => applyFilters({ per_page, page: 1 })}
                    />
                </AdmintyCard>
            </div>
        </>
    );
}
