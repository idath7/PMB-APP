import { Head, router, usePage } from '@inertiajs/react';
import { CheckCircle2, RotateCcw, Search, UserCheck, X, XCircle } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { AdmintyCard } from '../../../components/adminty/AdmintyCard';
import { PageHeader } from '../../../components/adminty/PageHeader';
import { CustomSelect } from '../../../components/ui/CustomSelect';
import { DataPagination } from '../../../components/ui/DataPagination';
import { useClientPagination } from '../../../hooks/useClientPagination';
import {
    readUrlEnumParam,
    readUrlIntParam,
    readUrlQueryParam,
    useLastViewQuerySync,
} from '../../../hooks/useLastViewQuery';
import { useDateFormat } from '../../../lib/datetime';
import type { SharedProps } from '../../../types/spmb';

interface ReregistrationRow {
    id: number;
    registration_id: number;
    registration_number: string | null;
    full_name: string;
    nisn: string | null;
    phone_wa: string | null;
    wave_name: string;
    track_name: string;
    accepted_major_id: number | null;
    accepted_major_code: string;
    accepted_major_name: string;
    status: string;
    applicant_note: string | null;
    confirmed_at: string | null;
    verified_at: string | null;
    admin_note: string | null;
}

interface ReregistrationsIndexProps {
    reregistrations: ReregistrationRow[];
}

export default function ReregistrationsIndex({ reregistrations }: ReregistrationsIndexProps) {
    const page = usePage<SharedProps>();
    const { formatDateTime } = useDateFormat();
    const [notes, setNotes] = useState<Record<number, string>>({});
    const [search, setSearch] = useState(() => readUrlQueryParam('q') ?? '');
    const [statusFilter, setStatusFilter] = useState<string>(() =>
        readUrlEnumParam('status', ['all', 'pending', 'confirmed', 'verified', 'withdrawn'] as const, 'all'),
    );

    const filteredRows = useMemo(() => {
        const needle = search.trim().toLowerCase();
        return reregistrations.filter((row) => {
            if (statusFilter !== 'all' && row.status !== statusFilter) return false;
            if (!needle) return true;
            return (
                row.full_name.toLowerCase().includes(needle) ||
                (row.registration_number ?? '').toLowerCase().includes(needle) ||
                (row.nisn ?? '').toLowerCase().includes(needle) ||
                row.accepted_major_name.toLowerCase().includes(needle) ||
                row.accepted_major_code.toLowerCase().includes(needle)
            );
        });
    }, [reregistrations, search, statusFilter]);

    const pagination = useClientPagination(filteredRows, 25, {
        initialPage: readUrlIntParam('page', 1, 1),
        initialPerPage: readUrlIntParam('per_page', 25, 10, 200),
    });
    const hasFilter = Boolean(search.trim() || statusFilter !== 'all');

    useEffect(() => {
        const nextQ = readUrlQueryParam('q') ?? '';
        const nextStatus = readUrlEnumParam(
            'status',
            ['all', 'pending', 'confirmed', 'verified', 'withdrawn'] as const,
            'all',
        );
        const nextPage = readUrlIntParam('page', 1, 1);
        setSearch((prev) => (prev === nextQ ? prev : nextQ));
        setStatusFilter((prev) => (prev === nextStatus ? prev : nextStatus));
        pagination.setPage(nextPage);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [page.url]);

    useLastViewQuerySync({
        status: statusFilter === 'all' ? null : statusFilter,
        q: search.trim() || null,
        page: pagination.meta.current_page > 1 ? pagination.meta.current_page : null,
        per_page: pagination.meta.per_page !== 25 ? pagination.meta.per_page : null,
    });

    function handleAction(id: number, action: 'verify' | 'withdraw') {
        router.put(
            `/admin/reregistrations/${id}/verify`,
            {
                action,
                admin_note: notes[id] || null,
            },
            { preserveScroll: true },
        );
    }

    return (
        <>
            <Head title="Daftar Ulang Calon Murid" />
            <PageHeader
                title="Verifikasi Daftar Ulang Calon Murid Diterima"
                description="Pantau konfirmasi kesediaan daftar ulang dan tetapkan status resmi Murid Baru Terdaftar."
                icon={<UserCheck className="h-6 w-6" />}
                iconBgClass="bg-[#01a9ac]"
                breadcrumbs={[{ label: 'Operasional SPMB' }, { label: 'Daftar Ulang' }]}
            />

            <AdmintyCard title={`Peserta Diterima & Status Daftar Ulang (${filteredRows.length})`} noPadding>
                <div className="border-y border-[var(--border-default)] bg-[var(--surface-canvas)]/70 px-4 py-3 sm:px-5">
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
                        <div className="relative sm:col-span-6 lg:col-span-7">
                            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => {
                                    setSearch(e.target.value);
                                    pagination.resetPage();
                                }}
                                placeholder="Cari nama, NISN, No. Daftar, atau jurusan..."
                                className="min-h-[36px] w-full rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] py-1.5 pr-8 pl-8 text-[12.5px] outline-none focus:border-[#01a9ac]"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        pagination.resetPage();
                                    }}
                                    aria-label="Hapus kata kunci"
                                    className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded p-0.5 text-[var(--text-muted)] hover:text-[#fe5d70]"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                        <div className="sm:col-span-4 lg:col-span-4">
                            <CustomSelect
                                size="sm"
                                value={statusFilter}
                                onChange={(val) => {
                                    setStatusFilter(val);
                                    pagination.resetPage();
                                }}
                                options={[
                                    { value: 'all', label: 'Semua Status' },
                                    { value: 'pending', label: 'Menunggu Konfirmasi' },
                                    { value: 'confirmed', label: 'Sudah Konfirmasi' },
                                    { value: 'verified', label: 'Daftar Ulang Sah' },
                                    { value: 'withdrawn', label: 'Mengundurkan Diri' },
                                ]}
                                ariaLabel="Filter status daftar ulang"
                            />
                        </div>
                        <div className="flex items-center sm:col-span-2 lg:col-span-1 sm:justify-end">
                            {hasFilter && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        setStatusFilter('all');
                                        pagination.resetPage();
                                    }}
                                    className="inline-flex min-h-[36px] w-full cursor-pointer items-center justify-center gap-1 rounded-[2px] border border-[var(--border-default)] bg-[var(--surface-card)] px-2.5 py-1.5 text-[12px] font-semibold text-[var(--text-muted)] hover:border-[#fe5d70] hover:text-[#fe5d70] sm:w-auto"
                                    title="Reset filter"
                                >
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    <span className="sm:hidden">Reset Filter</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {filteredRows.length === 0 ? (
                    <div className="px-6 py-10 text-center text-[13px] text-[var(--text-muted)]">
                        {reregistrations.length === 0
                            ? 'Belum ada peserta yang ditetapkan diterima. Jalankan Finalisasi Seleksi terlebih dahulu.'
                            : 'Tidak ada data daftar ulang yang cocok dengan filter.'}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[780px] border-collapse text-left text-[13px]">
                            <thead>
                                <tr className="border-b border-[var(--border-table)] bg-[var(--surface-canvas)] text-[var(--text-heading)]">
                                    <th className="py-3 pr-3 pl-5 font-semibold">Calon Murid</th>
                                    <th className="px-3 py-3 font-semibold">Jurusan Diterima</th>
                                    <th className="px-3 py-3 font-semibold">Konfirmasi Pendaftar</th>
                                    <th className="px-3 py-3 font-semibold">Status</th>
                                    <th className="py-3 pr-5 pl-3 text-right font-semibold">Verifikasi Panitia</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[var(--border-default)]">
                                {pagination.pageItems.map((row) => (
                                    <tr key={row.id}>
                                        <td className="py-3.5 pr-3 pl-5">
                                            <div className="font-mono text-[12px] font-bold text-[#01a9ac]">
                                                {row.registration_number || `#${row.registration_id}`}
                                            </div>
                                            <div className="font-semibold">{row.full_name}</div>
                                            <div className="text-[11px] text-[var(--text-muted)]">
                                                WA: {row.phone_wa || '—'} · {row.track_name}
                                            </div>
                                        </td>
                                        <td className="px-3 py-3.5">
                                            <span className="mr-1.5 rounded bg-[#404E67] px-2 py-0.5 text-[11px] font-bold text-white">
                                                {row.accepted_major_code}
                                            </span>
                                            <span className="font-semibold">{row.accepted_major_name}</span>
                                        </td>
                                        <td className="px-3 py-3.5 text-[12px]">
                                            {row.confirmed_at ? (
                                                <div>
                                                    <div className="font-semibold text-[#0ac282]">
                                                        Sudah Konfirmasi ({formatDateTime(row.confirmed_at)})
                                                    </div>
                                                    {row.applicant_note && (
                                                        <div className="text-[var(--text-muted)]">
                                                            “{row.applicant_note}”
                                                        </div>
                                                    )}
                                                </div>
                                            ) : (
                                                <span className="text-[var(--text-muted)]">
                                                    Menunggu konfirmasi siswa
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-3 py-3.5">
                                            <span
                                                className={`inline-block rounded-[4px] px-2.5 py-0.5 text-[11px] font-semibold text-white uppercase ${
                                                    row.status === 'verified'
                                                        ? 'bg-[#0ac282]'
                                                        : row.status === 'confirmed'
                                                          ? 'bg-[#01a9ac]'
                                                          : row.status === 'withdrawn'
                                                            ? 'bg-[#fe5d70]'
                                                            : 'bg-[#fe9365]'
                                                }`}
                                            >
                                                {row.status}
                                            </span>
                                        </td>
                                        <td className="py-3.5 pr-5 pl-3 text-right">
                                            {row.status !== 'verified' && row.status !== 'withdrawn' ? (
                                                <div className="flex flex-wrap items-center justify-end gap-2">
                                                    <input
                                                        type="text"
                                                        value={notes[row.id] ?? ''}
                                                        onChange={(e) =>
                                                            setNotes((prev) => ({
                                                                ...prev,
                                                                [row.id]: e.target.value,
                                                            }))
                                                        }
                                                        placeholder="Catatan panitia..."
                                                        className="w-36 rounded-[2px] border border-[var(--border-input)] bg-[var(--surface-input)] px-2 py-1 text-[11px]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAction(row.id, 'verify')}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#0ac282] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                                        <span>Sahkan Daftar Ulang</span>
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleAction(row.id, 'withdraw')}
                                                        className="inline-flex cursor-pointer items-center gap-1 rounded-[2px] bg-[#fe5d70] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
                                                    >
                                                        <XCircle className="h-3.5 w-3.5" />
                                                        <span>Mundur</span>
                                                    </button>
                                                </div>
                                            ) : (
                                                <span className="text-[12px] text-[var(--text-muted)]">
                                                    {row.admin_note || 'Selesai'}
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                <DataPagination
                    meta={pagination.meta}
                    itemLabel="peserta"
                    onPageChange={pagination.setPage}
                    onPerPageChange={pagination.setPerPage}
                />
            </AdmintyCard>
        </>
    );
}
