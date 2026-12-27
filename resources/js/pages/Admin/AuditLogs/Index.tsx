import { Head, router } from '@inertiajs/react';
import { History, Loader2, RotateCcw, Search, ShieldAlert, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { FormEvent, KeyboardEvent } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { AppModal } from '../../../components/ui/AppModal';
import { useConfirm } from '../../../components/ui/ConfirmDialog';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { DateInput } from '../../../components/ui/DateInput';
import { NumericInput } from '../../../components/ui/NumericInput';
import { CustomCheckbox } from '../../../components/ui/CustomCheckbox';
import { usePermission } from '../../../hooks/usePermission';
import { useDateFormat } from '../../../lib/datetime';
import type { PaginatedData } from '../../../types/spmb';

interface AuditLogRow {
    id: number;
    actor_name: string;
    actor_email: string | null;
    action: string;
    entity_type: string;
    entity_id: string | null;
    description: string | null;
    ip_address: string | null;
    created_at: string;
}

interface EntityOption {
    value: string;
    label: string;
}

interface AuditLogsIndexProps {
    logs: PaginatedData<AuditLogRow>;
    entityOptions: EntityOption[];
    filters: {
        search: string;
        entity: string;
        date_from: string;
        date_to: string;
        per_page: number;
    };
}

type PurgeMode = 'older_than_days' | 'before_date' | 'filtered' | 'all';

const DAY_PRESETS = [7, 30, 60, 90, 180, 365] as const;

function actionBadgeColor(action: string): string {
    const lower = action.toLowerCase();
    if (lower.includes('delete') || lower.includes('purge') || lower.includes('reject') || lower.includes('withdraw')) {
        return 'bg-[#fe5d70]';
    }
    if (
        lower.includes('create') ||
        lower.includes('approve') ||
        lower.includes('verify') ||
        lower.includes('finalize') ||
        lower.includes('submit')
    ) {
        return 'bg-[#0ac282]';
    }
    if (lower.startsWith('auth.') || lower.includes('login') || lower.includes('logout')) {
        return 'bg-[#01a9ac]';
    }
    return 'bg-[#404E67]';
}

export default function AuditLogsIndex({ logs, entityOptions, filters }: AuditLogsIndexProps) {
    const { can } = usePermission();
    const confirm = useConfirm();
    const { formatDateTime } = useDateFormat();
    const canDelete = can('audit.delete');

    const [search, setSearch] = useState(filters.search);
    const [entity, setEntity] = useState(filters.entity);
    const [dateFrom, setDateFrom] = useState(filters.date_from);
    const [dateTo, setDateTo] = useState(filters.date_to);
    const [perPage, setPerPage] = useState(filters.per_page || logs.per_page || 25);
    const [loading, setLoading] = useState(false);

    const [selectedIds, setSelectedIds] = useState<number[]>([]);
    const [bulkBusy, setBulkBusy] = useState(false);

    const [purgeOpen, setPurgeOpen] = useState(false);
    const [purgeMode, setPurgeMode] = useState<PurgeMode>('older_than_days');
    const [purgeDays, setPurgeDays] = useState('30');
    const [purgeBeforeDate, setPurgeBeforeDate] = useState('');
    const [purgeConfirmText, setPurgeConfirmText] = useState('');
    const [purgeError, setPurgeError] = useState<string | null>(null);
    const [purgeBusy, setPurgeBusy] = useState(false);

    const isFirstSearchMount = useRef(true);
    const rows = logs.data;

    const entityLabelMap = useMemo(() => {
        const map = new Map<string, string>();
        for (const opt of entityOptions) {
            map.set(opt.value, opt.label);
        }
        return map;
    }, [entityOptions]);

    useEffect(() => {
        setSearch(filters.search);
        setEntity(filters.entity);
        setDateFrom(filters.date_from);
        setDateTo(filters.date_to);
        setPerPage(filters.per_page || logs.per_page || 25);
    }, [filters.search, filters.entity, filters.date_from, filters.date_to, filters.per_page, logs.per_page]);

    // Drop stale selections when page or dataset changes
    useEffect(() => {
        const validSet = new Set(rows.map((r) => r.id));
        setSelectedIds((prev) => prev.filter((id) => validSet.has(id)));
    }, [rows]);

    const hasActiveFilter = Boolean(search.trim() || entity || dateFrom || dateTo);

    function visit(overrides?: {
        search?: string;
        entity?: string;
        date_from?: string;
        date_to?: string;
        per_page?: number;
        page?: number;
    }) {
        const nextSearch = (overrides?.search ?? search).trim();
        const nextEntity = overrides?.entity ?? entity;
        const nextFrom = overrides?.date_from ?? dateFrom;
        const nextTo = overrides?.date_to ?? dateTo;
        const nextPerPage = overrides?.per_page ?? perPage;
        const nextPage = overrides?.page ?? 1;

        router.get(
            '/admin/audit-logs',
            {
                search: nextSearch || undefined,
                entity: nextEntity || undefined,
                date_from: nextFrom || undefined,
                date_to: nextTo || undefined,
                per_page: nextPerPage !== 25 ? nextPerPage : undefined,
                page: nextPage > 1 ? nextPage : undefined,
            },
            {
                preserveState: true,
                preserveScroll: true,
                replace: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    }

    // Automatic debounced search (no manual Filter button)
    useEffect(() => {
        if (isFirstSearchMount.current) {
            isFirstSearchMount.current = false;
            return;
        }
        if (search.trim() === filters.search.trim()) {
            return;
        }
        const timer = window.setTimeout(() => {
            visit({ search, page: 1 });
        }, 350);
        return () => window.clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.key === 'Enter') {
            event.preventDefault();
            visit({ search, page: 1 });
        }
    }

    function resetFilters() {
        setSearch('');
        setEntity('');
        setDateFrom('');
        setDateTo('');
        visit({ search: '', entity: '', date_from: '', date_to: '', page: 1 });
    }

    const selectedOnPageCount = rows.filter((r) => selectedIds.includes(r.id)).length;
    const allOnPageSelected = rows.length > 0 && selectedOnPageCount === rows.length;
    const someOnPageSelected = selectedOnPageCount > 0 && !allOnPageSelected;

    function toggleSelectAll(checked: boolean) {
        if (checked) {
            setSelectedIds(rows.map((r) => r.id));
        } else {
            setSelectedIds([]);
        }
    }

    function toggleRow(id: number, checked: boolean) {
        setSelectedIds((prev) => {
            if (checked) {
                return prev.includes(id) ? prev : [...prev, id];
            }
            return prev.filter((item) => item !== id);
        });
    }

    async function handleDeleteSingle(log: AuditLogRow) {
        const ok = await confirm({
            title: 'Hapus Catatan Riwayat',
            message: `Hapus catatan aktivitas "${log.action}" (${log.entity_type}${log.entity_id ? ` #${log.entity_id}` : ''})? Ringkasan penghapusan tetap dicatat untuk jejak keamanan.`,
            confirmLabel: 'Ya, Hapus',
            variant: 'danger',
        });
        if (!ok) return;

        router.delete(`/admin/audit-logs/${log.id}`, {
            preserveScroll: true,
            preserveState: true,
            onStart: () => setLoading(true),
            onFinish: () => setLoading(false),
        });
    }

    async function handleBulkDelete() {
        if (selectedIds.length === 0) return;
        const ok = await confirm({
            title: 'Hapus Catatan Terpilih',
            message: `Hapus ${selectedIds.length} catatan riwayat aktivitas yang dipilih? Ringkasan penghapusan tetap dicatat untuk jejak keamanan.`,
            confirmLabel: `Hapus ${selectedIds.length} Catatan`,
            variant: 'danger',
        });
        if (!ok) return;

        setBulkBusy(true);
        router.post(
            '/admin/audit-logs/bulk-delete',
            { ids: selectedIds },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => setSelectedIds([]),
                onFinish: () => setBulkBusy(false),
            },
        );
    }

    function openPurgeModal() {
        setPurgeMode(hasActiveFilter ? 'filtered' : 'older_than_days');
        setPurgeDays('30');
        setPurgeBeforeDate('');
        setPurgeConfirmText('');
        setPurgeError(null);
        setPurgeOpen(true);
    }

    async function handlePurgeSubmit(event: FormEvent) {
        event.preventDefault();
        setPurgeError(null);

        if (purgeMode === 'older_than_days') {
            const parsed = Number.parseInt(purgeDays, 10);
            if (!purgeDays.trim() || Number.isNaN(parsed) || parsed < 1 || parsed > 3650) {
                setPurgeError('Masukkan jumlah hari antara 1 sampai 3650.');
                return;
            }
        } else if (purgeMode === 'before_date') {
            if (!purgeBeforeDate) {
                setPurgeError('Pilih tanggal batas pembersihan terlebih dahulu.');
                return;
            }
        } else if (purgeMode === 'filtered') {
            if (!hasActiveFilter) {
                setPurgeError('Terapkan minimal satu filter pada tabel sebelum memakai mode ini.');
                return;
            }
        } else if (purgeMode === 'all') {
            if (purgeConfirmText.trim() !== 'HAPUS') {
                setPurgeError('Ketik kata HAPUS dengan huruf kapital untuk mengonfirmasi.');
                return;
            }
        }

        const confirmMessage =
            purgeMode === 'older_than_days'
                ? `Hapus seluruh catatan riwayat yang lebih lama dari ${purgeDays} hari? Ringkasan pembersihan tetap dicatat.`
                : purgeMode === 'before_date'
                  ? `Hapus seluruh catatan riwayat sebelum tanggal ${purgeBeforeDate}? Ringkasan pembersihan tetap dicatat.`
                  : purgeMode === 'filtered'
                    ? 'Hapus seluruh catatan riwayat yang cocok dengan filter aktif saat ini? Ringkasan pembersihan tetap dicatat.'
                    : 'Kosongkan SELURUH riwayat aktivitas sistem? Satu catatan ringkasan baru akan tetap disimpan demi jejak keamanan.';

        const ok = await confirm({
            title: purgeMode === 'all' ? 'Kosongkan Seluruh Riwayat' : 'Konfirmasi Bersihkan Riwayat',
            message: confirmMessage,
            confirmLabel: purgeMode === 'all' ? 'Ya, Kosongkan Semua' : 'Ya, Bersihkan Log',
            variant: 'danger',
        });
        if (!ok) return;

        setPurgeBusy(true);
        router.post(
            '/admin/audit-logs/purge',
            {
                mode: purgeMode,
                days: purgeMode === 'older_than_days' ? Number.parseInt(purgeDays, 10) : null,
                before_date: purgeMode === 'before_date' ? purgeBeforeDate : null,
                search: purgeMode === 'filtered' ? search.trim() || null : null,
                entity: purgeMode === 'filtered' ? entity || null : null,
                date_from: purgeMode === 'filtered' ? dateFrom || null : null,
                date_to: purgeMode === 'filtered' ? dateTo || null : null,
                confirm_text: purgeMode === 'all' ? purgeConfirmText.trim() : null,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setPurgeOpen(false);
                    setSelectedIds([]);
                },
                onError: (errs) => {
                    const first = Object.values(errs)[0];
                    setPurgeError(typeof first === 'string' ? first : 'Gagal membersihkan riwayat aktivitas.');
                },
                onFinish: () => setPurgeBusy(false),
            },
        );
    }

    const totalCols = canDelete ? 8 : 6;

    return (
        <>
            <Head title="Riwayat Aktivitas" />
            <PageHeader
                title="Riwayat Aktivitas Sistem"
                description="Catatan aktivitas autentikasi, verifikasi pendaftaran, seleksi, dan perubahan pengaturan"
                icon={<History className="h-6 w-6" />}
                iconBgClass="bg-[#fe5d70]"
                breadcrumbs={[{ label: 'Pengaturan & Akses' }, { label: 'Riwayat Aktivitas' }]}
                actions={
                    canDelete ? (
                        <button
                            type="button"
                            onClick={openPurgeModal}
                            className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#fe5d70] px-3.5 py-2 text-[12.5px] font-semibold text-white transition-opacity hover:opacity-90"
                        >
                            <Trash2 className="h-4 w-4" />
                            <span>Bersihkan Log</span>
                        </button>
                    ) : undefined
                }
            />

            <AdmintyCard
                title={`Riwayat Aktivitas (${logs.total.toLocaleString('id-ID')} catatan)`}
                subtitle="Filter berjalan otomatis saat kata kunci, entitas, atau tanggal diubah"
                noPadding
            >
                {/* Responsive Auto-Filter Strip (no manual Filter button) */}
                <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3.5 sm:px-5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-12">
                        <div className="relative sm:col-span-2 lg:col-span-4">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder="Cari aksi, keterangan, aktor, atau IP..."
                                className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-14 pl-8 text-[12.5px] text-[var(--text-primary)] outline-none focus:border-[#01a9ac]"
                            />
                            <div className="absolute top-1/2 right-2 flex -translate-y-1/2 items-center gap-1">
                                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin text-[#01a9ac]" />}
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearch('');
                                            visit({ search: '', page: 1 });
                                        }}
                                        aria-label="Hapus kata kunci"
                                        className="cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[#fe5d70]"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                        </div>

                        <div className="lg:col-span-3">
                            <CustomSelect
                                size="sm"
                                value={entity}
                                onChange={(next) => {
                                    setEntity(next);
                                    visit({ entity: next, page: 1 });
                                }}
                                options={[{ value: '', label: 'Semua Entitas' }, ...entityOptions]}
                                ariaLabel="Filter entitas"
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <DateInput
                                value={dateFrom}
                                onChange={(next) => {
                                    setDateFrom(next);
                                    visit({ date_from: next, page: 1 });
                                }}
                                placeholder="Dari tanggal"
                                ariaLabel="Dari tanggal"
                                className="min-h-[36px] text-[12px]"
                            />
                        </div>

                        <div className="lg:col-span-2">
                            <DateInput
                                value={dateTo}
                                onChange={(next) => {
                                    setDateTo(next);
                                    visit({ date_to: next, page: 1 });
                                }}
                                placeholder="Sampai tanggal"
                                ariaLabel="Sampai tanggal"
                                className="min-h-[36px] text-[12px]"
                            />
                        </div>

                        <div className="flex items-center sm:col-span-2 lg:col-span-1 lg:justify-end">
                            {hasActiveFilter && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] transition-colors hover:border-[#fe5d70] hover:text-[#fe5d70] lg:w-auto"
                                    title="Reset semua filter"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span className="lg:hidden">Reset Filter</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Bulk Selection Action Bar */}
                {canDelete && selectedIds.length > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#fe5d70]/30 bg-[#fe5d70]/10 px-4 py-2.5 text-[12.5px] sm:px-5">
                        <span className="font-semibold text-[var(--text-heading)]">
                            {selectedIds.length} catatan dipilih pada halaman ini
                        </span>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={bulkBusy}
                                onClick={() => setSelectedIds([])}
                                className="min-h-[34px] cursor-pointer rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-3 py-1 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[#01a9ac]"
                            >
                                Batal Pilih
                            </button>
                            <button
                                type="button"
                                disabled={bulkBusy}
                                onClick={handleBulkDelete}
                                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-[2px] bg-[#fe5d70] px-3 py-1 text-[12px] font-semibold text-white hover:opacity-90 disabled:opacity-60"
                            >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span>{bulkBusy ? 'Menghapus...' : `Hapus Terpilih (${selectedIds.length})`}</span>
                            </button>
                        </div>
                    </div>
                )}

                <div className={`overflow-x-auto transition-opacity duration-150 ${loading ? 'opacity-65' : ''}`}>
                    <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
                        <thead>
                            <tr className="border-b border-[var(--border-table)] text-[var(--text-heading)]">
                                {canDelete && (
                                    <th className="w-[46px] py-2.5 pr-1 pl-3 text-center sm:pl-4">
                                        <CustomCheckbox
                                            checked={allOnPageSelected}
                                            indeterminate={someOnPageSelected}
                                            onChange={toggleSelectAll}
                                            disabled={rows.length === 0}
                                            variant="danger"
                                            ariaLabel="Pilih semua baris di halaman ini"
                                        />
                                    </th>
                                )}
                                <th className={`py-3 pr-3 font-semibold ${canDelete ? 'pl-2' : 'pl-5'}`}>Waktu</th>
                                <th className="px-3 py-3 font-semibold">Aktor</th>
                                <th className="px-3 py-3 font-semibold">Aksi</th>
                                <th className="px-3 py-3 font-semibold">Entitas</th>
                                <th className="px-3 py-3 font-semibold">Keterangan</th>
                                <th className={`py-3 pl-3 text-right font-semibold ${canDelete ? 'pr-3' : 'pr-5'}`}>
                                    IP
                                </th>
                                {canDelete && (
                                    <th className="w-[64px] py-3 pr-4 pl-2 text-right font-semibold">Aksi</th>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--border-default)]">
                            {rows.length === 0 ? (
                                <tr>
                                    <td
                                        colSpan={totalCols}
                                        className="px-5 py-10 text-center text-[13px] text-[var(--text-muted)]"
                                    >
                                        Tidak ada catatan riwayat aktivitas yang cocok.
                                    </td>
                                </tr>
                            ) : (
                                rows.map((log) => {
                                    const checked = selectedIds.includes(log.id);
                                    return (
                                        <tr
                                            key={log.id}
                                            className={`transition-colors ${
                                                checked
                                                    ? 'bg-[#fe5d70]/[0.06] dark:bg-[#fe5d70]/[0.1]'
                                                    : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                                            }`}
                                        >
                                            {canDelete && (
                                                <td className="py-2.5 pr-1 pl-3 text-center sm:pl-4">
                                                    <CustomCheckbox
                                                        checked={checked}
                                                        onChange={(val) => toggleRow(log.id, val)}
                                                        variant="danger"
                                                        ariaLabel={`Pilih log #${log.id}`}
                                                    />
                                                </td>
                                            )}
                                            <td
                                                className={`py-3 pr-3 text-[12px] whitespace-nowrap text-[var(--text-muted)] ${
                                                    canDelete ? 'pl-2' : 'pl-5'
                                                }`}
                                            >
                                                {formatDateTime(log.created_at)}
                                            </td>
                                            <td className="px-3 py-3">
                                                <div className="font-semibold text-[var(--text-heading)]">
                                                    {log.actor_name}
                                                </div>
                                                {log.actor_email && (
                                                    <div className="text-[11px] text-[var(--text-muted)]">
                                                        {log.actor_email}
                                                    </div>
                                                )}
                                            </td>
                                            <td className="px-3 py-3">
                                                <span
                                                    className={`inline-block rounded-[4px] px-2 py-0.5 text-[11px] font-semibold text-white ${actionBadgeColor(
                                                        log.action,
                                                    )}`}
                                                >
                                                    {log.action}
                                                </span>
                                            </td>
                                            <td className="px-3 py-3 text-[12px] text-[var(--text-muted)]">
                                                <div className="font-medium text-[var(--text-primary)]">
                                                    {entityLabelMap.get(log.entity_type) ?? log.entity_type}
                                                </div>
                                                <div className="font-mono text-[11px] opacity-80">
                                                    {log.entity_type}
                                                    {log.entity_id ? ` #${log.entity_id}` : ''}
                                                </div>
                                            </td>
                                            <td className="max-w-[320px] px-3 py-3 text-[13px] break-words">
                                                {log.description || '—'}
                                            </td>
                                            <td
                                                className={`py-3 pl-3 text-right font-mono text-[12px] whitespace-nowrap text-[var(--text-muted)] ${
                                                    canDelete ? 'pr-3' : 'pr-5'
                                                }`}
                                            >
                                                {log.ip_address || '—'}
                                            </td>
                                            {canDelete && (
                                                <td className="py-3 pr-4 pl-2 text-right">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteSingle(log)}
                                                        title="Hapus catatan ini"
                                                        aria-label={`Hapus catatan #${log.id}`}
                                                        className="inline-flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-[3px] border border-[#fe5d70]/45 text-[#fe5d70] transition-colors hover:bg-[#fe5d70] hover:text-white"
                                                    >
                                                        <Trash2 className="h-3.5 w-3.5" />
                                                    </button>
                                                </td>
                                            )}
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>

                <DataPagination
                    meta={{
                        current_page: logs.current_page,
                        last_page: logs.last_page,
                        per_page: perPage,
                        total: logs.total,
                        from: logs.from,
                        to: logs.to,
                    }}
                    loading={loading}
                    itemLabel="catatan"
                    onPageChange={(page) => visit({ page })}
                    onPerPageChange={(nextPerPage) => {
                        setPerPage(nextPerPage);
                        visit({ per_page: nextPerPage, page: 1 });
                    }}
                />
            </AdmintyCard>

            {/* Modal Bersihkan Riwayat Aktivitas */}
            <AppModal
                open={purgeOpen}
                onClose={() => !purgeBusy && setPurgeOpen(false)}
                title="Bersihkan Riwayat Aktivitas"
                subtitle="Hapus catatan log lama atau sesuai kriteria secara terkendali"
                size="md"
                headerIcon={
                    <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#fe5d70]/15 text-[#fe5d70]">
                        <ShieldAlert className="h-4 w-4" />
                    </span>
                }
            >
                <form onSubmit={handlePurgeSubmit} noValidate className="space-y-4">
                    <div>
                        <label className="mb-1.5 block text-[13px] font-semibold">Metode Pembersihan</label>
                        <CustomSelect
                            value={purgeMode}
                            onChange={(val) => {
                                setPurgeMode(val as PurgeMode);
                                setPurgeError(null);
                            }}
                            options={[
                                {
                                    value: 'older_than_days',
                                    label: 'Lebih lama dari X hari',
                                    description: 'Cocok untuk retensi berkala (mis. > 30 atau 90 hari)',
                                },
                                {
                                    value: 'before_date',
                                    label: 'Sebelum tanggal tertentu',
                                    description: 'Menghapus seluruh catatan sebelum tanggal pilihan',
                                },
                                {
                                    value: 'filtered',
                                    label: 'Sesuai filter aktif saat ini',
                                    description: 'Menghapus log yang cocok dengan pencarian/entitas/tanggal aktif',
                                },
                                {
                                    value: 'all',
                                    label: 'Kosongkan seluruh riwayat',
                                    description: 'Memerlukan konfirmasi ketik kata HAPUS',
                                },
                            ]}
                        />
                    </div>

                    {purgeMode === 'older_than_days' && (
                        <div className="space-y-2.5">
                            <label className="block text-[13px] font-semibold">
                                Simpan riwayat selama (hari terakhir)
                            </label>
                            <div className="flex flex-wrap gap-1.5">
                                {DAY_PRESETS.map((d) => {
                                    const active = purgeDays === String(d);
                                    return (
                                        <button
                                            key={d}
                                            type="button"
                                            onClick={() => setPurgeDays(String(d))}
                                            className={`cursor-pointer rounded-[3px] border px-2.5 py-1 text-[12px] font-semibold transition-colors ${
                                                active
                                                    ? 'border-[#01a9ac] bg-[#01a9ac] text-white'
                                                    : 'border-[var(--border-default)] bg-[var(--surface-card)] hover:border-[#01a9ac]'
                                            }`}
                                        >
                                            {d} hari
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="flex items-center gap-2 pt-1">
                                <NumericInput
                                    value={purgeDays}
                                    onChange={setPurgeDays}
                                    maxLength={4}
                                    placeholder="30"
                                    ariaLabel="Jumlah hari retensi kustom"
                                    className="w-[110px] rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-3 py-2 text-center font-mono text-[13px] font-semibold outline-none focus:border-[#01a9ac]"
                                />
                                <span className="text-[12.5px] text-[var(--text-muted)]">
                                    hari (hapus catatan lebih lama dari batas ini, 1–3650)
                                </span>
                            </div>
                        </div>
                    )}

                    {purgeMode === 'before_date' && (
                        <div>
                            <label className="mb-1.5 block text-[13px] font-semibold">
                                Hapus catatan sebelum tanggal
                            </label>
                            <DateInput
                                value={purgeBeforeDate}
                                onChange={setPurgeBeforeDate}
                                placeholder="Pilih tanggal batas..."
                                ariaLabel="Tanggal batas pembersihan"
                            />
                        </div>
                    )}

                    {purgeMode === 'filtered' && (
                        <div className="rounded-[4px] border border-[var(--border-default)] bg-[var(--surface-canvas)] p-3.5 text-[12.5px]">
                            {hasActiveFilter ? (
                                <ul className="m-0 list-disc space-y-1 pl-4 text-[var(--text-primary)]">
                                    {search.trim() && (
                                        <li>
                                            Kata kunci: <strong>{search.trim()}</strong>
                                        </li>
                                    )}
                                    {entity && (
                                        <li>
                                            Entitas: <strong>{entityLabelMap.get(entity) ?? entity}</strong>
                                        </li>
                                    )}
                                    {dateFrom && (
                                        <li>
                                            Dari tanggal: <strong>{dateFrom}</strong>
                                        </li>
                                    )}
                                    {dateTo && (
                                        <li>
                                            Sampai tanggal: <strong>{dateTo}</strong>
                                        </li>
                                    )}
                                </ul>
                            ) : (
                                <p className="m-0 text-[#fe5d70]">
                                    Belum ada filter aktif. Tutup modal ini lalu isi pencarian, entitas, atau rentang
                                    tanggal terlebih dahulu.
                                </p>
                            )}
                        </div>
                    )}

                    {purgeMode === 'all' && (
                        <div>
                            <label className="mb-1.5 block text-[13px] font-semibold">
                                Ketik{' '}
                                <code className="rounded bg-[#fe5d70]/15 px-1.5 py-0.5 text-[#fe5d70]">HAPUS</code>{' '}
                                untuk mengonfirmasi pengosongan
                            </label>
                            <input
                                type="text"
                                value={purgeConfirmText}
                                onChange={(e) => setPurgeConfirmText(e.target.value)}
                                placeholder="HAPUS"
                                className="w-full rounded-[2px] border border-[#fe5d70]/55 bg-[var(--surface-input)] px-3 py-2 font-mono text-[13px] font-bold tracking-wider uppercase outline-none focus:border-[#fe5d70]"
                            />
                        </div>
                    )}

                    <div className="rounded-[4px] border-l-4 border-[#01a9ac] bg-[#01a9ac]/10 px-3.5 py-2.5 text-[12px] text-[var(--text-primary)]">
                        Tindakan pembersihan tetap mencatat <strong>1 entri ringkasan baru</strong> (pelaku, waktu,
                        kriteria, dan jumlah baris terhapus) demi akuntabilitas keamanan sistem.
                    </div>

                    {purgeError && <p className="m-0 text-[12px] font-medium text-[#fe5d70]">{purgeError}</p>}

                    <div className="flex flex-col-reverse gap-2 border-t border-[var(--border-default)] pt-4 sm:flex-row sm:justify-end">
                        <button
                            type="button"
                            disabled={purgeBusy}
                            onClick={() => setPurgeOpen(false)}
                            className="min-h-[38px] cursor-pointer rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-4 py-2 text-[13px] font-semibold hover:border-[#01a9ac]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={
                                purgeBusy ||
                                (purgeMode === 'all' && purgeConfirmText.trim() !== 'HAPUS') ||
                                (purgeMode === 'filtered' && !hasActiveFilter)
                            }
                            className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-[2px] bg-[#fe5d70] px-5 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Trash2 className="h-4 w-4" />
                            <span>{purgeBusy ? 'Membersihkan...' : 'Bersihkan Riwayat'}</span>
                        </button>
                    </div>
                </form>
            </AppModal>
        </>
    );
}
